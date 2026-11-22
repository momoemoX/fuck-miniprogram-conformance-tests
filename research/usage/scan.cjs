// Static usage scanner for the usage corpus.
//
//   node research/usage/scan.cjs [--only name1,name2] [--self]
//
// Per corpus repo it walks the sparse checkout under .scratch/corpus/<name> and counts:
//   - wx.* member calls in JS/TS (including wx['x']) plus dotted chains (wx.cloud.callFunction)
//     and Taro.* / uni.* calls for compiled-framework sources;
//   - WXML component tags (builtin catalog tags vs custom), directives (wx:if, bind*, catch*,
//     mut-bind:, model:, mark:, generic:, data-*) and <wxs> usage — for uni-app/wepy sources the
//     template section of .vue/.wpy files plays the WXML role;
//   - Component()/Page()/Behavior()/App() option keys (top-level, with options.* expanded);
//   - app.json top-level keys and page/component json keys.
// Output: research/usage/raw/<name>.json (committed) — one file per repo.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const corpusPath = path.join(root, "research/usage/corpus.json");
const targetRoot = path.join(root, ".scratch/corpus");
const rawDir = path.join(root, "research/usage/raw");

const arg = (name, fallback) => {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
};
const only = arg("only", null);
const onlySet = only && only !== true ? new Set(String(only).split(",")) : null;
const selfMode = Boolean(arg("self", false));

const catalog = require(path.join(root, "fixtures/component-catalog.js"));
const apiSurface = require(path.join(root, "fixtures/api-surface.js"));
const BUILTIN_TAGS = new Set(Object.keys(catalog.components));
const WX_MEMBERS = new Set(apiSurface.Wx);
// WXML structural tags that are neither builtin components nor custom components.
const STRUCTURAL_TAGS = new Set([
  "block",
  "template",
  "import",
  "include",
  "wxs",
  "slot",
  "page-meta",
  "page-container",
  "navigation-bar",
  "root-portal",
  "official-account",
  "open-data",
  "web-view",
  "live-player",
  "live-pusher",
  "voip-room",
  "keyboard-accessory",
  "ad",
]);

// Standard HTML tags that appear in .vue web-docs/demo pages or rich-text strings,
// not Mini Program custom components.
const HTML_TAGS = new Set([
  "html", "head", "body", "meta", "link", "title", "style", "script",
  "div", "span", "p", "a", "i", "b", "u", "s", "em", "strong", "small", "sub", "sup",
  "ul", "ol", "li", "dl", "dt", "dd", "h1", "h2", "h3", "h4", "h5", "h6",
  "img", "br", "hr", "pre", "code", "blockquote", "q", "cite", "abbr", "time", "mark",
  "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption", "colgroup", "col",
  "section", "header", "footer", "nav", "article", "aside", "main", "figure", "figcaption",
  "fieldset", "legend", "select", "option", "optgroup", "datalist", "output", "details", "summary",
  "svg", "path", "circle", "rect", "line", "polygon", "polyline", "ellipse", "g", "defs", "use", "symbol",
  "iframe", "object", "embed", "source", "track", "picture", "noscript",
]);

const SKIP_DIRS = new Set([".git", ".scratch", "node_modules", "miniprogram_npm"]);
const JS_EXT = new Set(["js", "ts"]);
const TEMPLATE_EXT = new Set(["wxml", "vue", "wpy"]);

function walk(dir, files) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, files);
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function dirName(repo) {
  return repo.name.replace(/\//g, "__");
}

// Cheap comment removal; string literals are kept for wx['x'] detection, then stripped
// separately before matching dotted wx.x / Taro.x / uni.x so URLs like wx.qlogo.cn do not match.
function stripJsComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|\n)\s*\/\/[^\n]*/g, "$1");
}

function stripJsStrings(source) {
  let out = "";
  let i = 0;
  const len = source.length;
  while (i < len) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += quote + quote;
      i += 1;
      while (i < len && source[i] !== quote) {
        if (source[i] === "\\") i += 2;
        else i += 1;
      }
      if (i < len) i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function countMatches(source, regex) {
  const counts = new Map();
  let match;
  while ((match = regex.exec(source)) !== null) {
    const key = match[1];
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

// Object-literal key extractor: returns the top-level keys of the object literal that
// starts at `start` (index of the '{'), expanding the `options` object one level deeper.
function topLevelKeys(source, start) {
  const keys = [];
  let depth = 0;
  let i = start;
  const len = source.length;
  while (i < len) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      i += 1;
      while (i < len && source[i] !== quote) {
        if (source[i] === "\\") i += 1;
        i += 1;
      }
      i += 1;
      continue;
    }
    if (ch === "{") {
      depth += 1;
      if (depth === 1) {
        // Parse keys at this depth.
        i += 1;
        while (i < len) {
          while (i < len && /[\s,]/.test(source[i])) i += 1;
          if (i >= len || source[i] === "}") break;
          // Spread: "...expr" — skip to next comma at this depth.
          if (source[i] === "." ) {
            i += 3;
            let d = 0;
            while (i < len) {
              const c = source[i];
              if (c === '"' || c === "'") {
                const q = c;
                i += 1;
                while (i < len && source[i] !== q) {
                  if (source[i] === "\\") i += 1;
                  i += 1;
                }
                i += 1;
                continue;
              }
              if (c === "{" || c === "(" || c === "[") d += 1;
              else if (c === "}" || c === ")" || c === "]") d -= 1;
              else if (c === "," && d === 0) break;
              i += 1;
            }
            continue;
          }
          let key = null;
          if (source[i] === '"' || source[i] === "'") {
            const q = source[i];
            i += 1;
            let str = "";
            while (i < len && source[i] !== q) {
              if (source[i] === "\\") {
                str += source[i + 1];
                i += 2;
              } else {
                str += source[i];
                i += 1;
              }
            }
            i += 1;
            key = str;
          } else {
            let j = i;
            while (j < len && /[\w$]/.test(source[j])) j += 1;
            if (j === i) break; // not an identifier — bail out of this level
            key = source.slice(i, j);
            i = j;
          }
          while (i < len && /\s/.test(source[i])) i += 1;
          const isKeyed = source[i] === ":";
          if (isKeyed) {
            i += 1;
            while (i < len && /\s/.test(source[i])) i += 1;
            keys.push(key);
            // options: { pureDataPattern, ... } — expand one more level.
            if (key === "options" && source[i] === "{") {
              let subDepth = 0;
              const subStart = i;
              let j = i;
              let guard = 0;
              while (j < len && guard < 1000000) {
                const c = source[j];
                if (c === '"' || c === "'") {
                  const q = c;
                  j += 1;
                  while (j < len && source[j] !== q) {
                    if (source[j] === "\\") j += 1;
                    j += 1;
                  }
                  j += 1;
                  continue;
                }
                if (c === "{") subDepth += 1;
                else if (c === "}") {
                  subDepth -= 1;
                  if (subDepth === 0) break;
                }
                j += 1;
                guard += 1;
              }
              const inner = topLevelKeys(source, subStart);
              for (const subKey of inner) keys.push("options." + subKey);
              i = j + 1;
            } else {
              // Skip the value (any depth) to the next comma at depth 1.
              let d = 0;
              while (i < len) {
                const c = source[i];
                if (c === '"' || c === "'") {
                  const q = c;
                  i += 1;
                  while (i < len && source[i] !== q) {
                    if (source[i] === "\\") i += 1;
                    i += 1;
                  }
                  i += 1;
                  continue;
                }
                if (c === "{" || c === "(" || c === "[") d += 1;
                else if (c === "}" || c === ")" || c === "]") {
                  if (d === 0) break;
                  d -= 1;
                } else if (c === "," && d === 0) break;
                i += 1;
              }
            }
          } else {
            // Shorthand member.
            keys.push(key);
          }
        }
        continue;
      }
      i += 1;
      continue;
    }
    if (ch === "}") {
      depth -= 1;
      if (depth <= 0) return keys;
    }
    i += 1;
  }
  return keys;
}

const CONSTRUCTS = ["Component", "Page", "Behavior", "App"];

function scanJs(source, bucket) {
  const stripped = stripJsComments(source);
  for (const match of stripped.matchAll(/\bwx\s*\[\s*['"]([A-Za-z_$][\w$-]*)['"]\s*\]/g)) {
    bucket.wxMember(match[1]);
  }
  const codeOnly = stripJsStrings(stripped);
  for (const match of codeOnly.matchAll(/(?<![\w$.])wx\s*\.\s*([A-Za-z_$][\w$]*)/g)) {
    bucket.wxMember(match[1]);
  }
  for (const match of codeOnly.matchAll(/(?<![\w$.])wx\s*\.\s*[A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*)+/g)) {
    bucket.wxChain(match[0].replace(/\s+/g, "").replace(/^wx\./, ""));
  }
  for (const prefix of ["Taro", "uni"]) {
    for (const match of codeOnly.matchAll(new RegExp("(?<![\\w$.])" + prefix + "\\s*\\.\\s*([A-Za-z_$][\\w$]*)", "g"))) {
      bucket.otherApi(prefix + "." + match[1]);
    }
  }
  for (const construct of CONSTRUCTS) {
    for (const match of stripped.matchAll(new RegExp("(?<![\\w$.])" + construct + "\\s*\\(\\s*\\{", "g"))) {
      const objectStart = match.index + match[0].length - 1;
      for (const key of topLevelKeys(stripped, objectStart)) {
        bucket.constructOption(construct, key);
      }
      bucket.constructCall(construct);
    }
  }
}

function normalizeDirective(name) {
  const normalized = name
    .replace(/^bind:/, "bind")
    .replace(/^catch:/, "catch");
  if (/^data-/.test(normalized)) return "data-*";
  // Keep the binding form verbatim (bindtap, catchtap, mut-bind:tap, capture-bind:touchstart);
  // aggregation by prefix happens at ranking time.
  if (/^(wx|model|mark|generic|mut-bind|capture-bind|capture-catch|bind|catch)[\w:-]*$/.test(normalized)) {
    return normalized;
  }
  return null;
}

function scanTemplate(source, bucket) {
  // Strip comments and inline <wxs> script bodies (keeping the opening <wxs ...> tag)
  // so JS comparisons or HTML inside comments/strings do not masquerade as tags.
  const cleaned = source
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/(<wxs\b[^>]*>)[\s\S]*?<\/wxs>/gi, "$1</wxs>");
  // Attributes inside opening tags only; also collect tag names from opening tags so
  // HTML snippets embedded inside attribute strings (e.g. rich-text nodes) are ignored.
  for (const open of cleaned.matchAll(/<([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^"'>])*>/g)) {
    const tagSource = open[0];
    const tag = open[1].toLowerCase();
    if (STRUCTURAL_TAGS.has(tag)) bucket.tag(tag);
    else if (BUILTIN_TAGS.has(tag)) bucket.builtinTag(tag);
    else if (!HTML_TAGS.has(tag)) bucket.customTag(tag);
    for (const attr of tagSource.matchAll(/\s([a-zA-Z][\w:.\\-]*)(?:\s*=)/g)) {
      const normalized = normalizeDirective(attr[1].replace(/\\$/, ""));
      if (normalized) bucket.directive(normalized);
    }
    if (/<wxs\b/.test(tagSource)) {
      bucket.wxsTag();
      if (/module\s*=/.test(tagSource)) bucket.wxsModule();
      if (/src\s*=/.test(tagSource)) bucket.wxsSrc();
    }
  }
  // WXS imports from JS-land appear in wxs files themselves; count module exports there.
}

const NON_PAGE_JSON = new Set([
  "package.json",
  "package-lock.json",
  "project.config.json",
  "project.private.config.json",
  "sitemap.json",
  "ext.json",
  "theme.json",
]);

function scanJsonFile(full, bucket) {
  const base = path.basename(full);
  if (NON_PAGE_JSON.has(base) || /^tsconfig/.test(base)) return;
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(full, "utf8"));
  } catch {
    return;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
  const isAppJson = base === "app.json";
  const isPageOrComponentJson = !isAppJson && fs.existsSync(full.replace(/\.json$/, ".wxml"));
  if (isAppJson) {
    for (const key of Object.keys(parsed)) bucket.appJsonKey(key);
  } else if (isPageOrComponentJson) {
    for (const key of Object.keys(parsed)) bucket.pageJsonKey(key);
  }
}

function scanStyleFeatures(files) {
  let fixed = 0;
  for (const file of files) {
    const ext = path.extname(file).slice(1);
    if (!['wxss', 'css', 'scss', 'less', 'sass', 'vue', 'wpy', 'wxml'].includes(ext)) continue;
    let source = fs.readFileSync(file, 'utf8');
    if (ext === 'vue' || ext === 'wpy') source = [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
    if (ext === 'wxml') source = [...source.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\bstyle\s*=\s*["']([^"']*)["']/g)].map(m => m[1]).join('\n');
    source = source.replace(/\/\*[\s\S]*?\*\//g, '');
    fixed += [...source.matchAll(/(?:^|[;{\s])position\s*:\s*fixed\b/gi)].length;
  }
  return fixed ? { 'wxss.position.fixed': fixed } : {};
}

function scanRepo(repo, repoDir) {
  const bucket = {
    files: { js: 0, template: 0, json: 0, wxs: 0 },
    _wx: new Map(),
    _wxFiles: new Map(),
    _nonSurfaceWx: new Map(),
    _nonSurfaceWxFiles: new Map(),
    _wxChains: new Map(),
    _otherApi: new Map(),
    _builtinTags: new Map(),
    _builtinTagFiles: new Map(),
    _customTags: new Map(),
    _structuralTags: new Map(),
    _directives: new Map(),
    _constructs: new Map(),
    _constructFiles: new Map(),
    _appJson: new Map(),
    _pageJson: new Map(),
    _wxs: { tags: 0, modules: 0, src: 0, files: 0 },
    wxMember(name) {
      const map = WX_MEMBERS.has(name) ? this._wx : this._nonSurfaceWx;
      const fileMap = WX_MEMBERS.has(name) ? this._wxFiles : this._nonSurfaceWxFiles;
      map.set(name, (map.get(name) || 0) + 1);
      fileMap.set(name, (fileMap.get(name) || 0) + 1);
    },
    wxChain(chain) {
      this._wxChains.set(chain, (this._wxChains.get(chain) || 0) + 1);
    },
    otherApi(name) {
      this._otherApi.set(name, (this._otherApi.get(name) || 0) + 1);
    },
    builtinTag(tag) {
      this._builtinTags.set(tag, (this._builtinTags.get(tag) || 0) + 1);
    },
    customTag(tag) {
      this._customTags.set(tag, (this._customTags.get(tag) || 0) + 1);
    },
    tag(tag) {
      this._structuralTags.set(tag, (this._structuralTags.get(tag) || 0) + 1);
    },
    directive(name) {
      this._directives.set(name, (this._directives.get(name) || 0) + 1);
    },
    constructOption(construct, key) {
      const inner = this._constructs.get(construct) || new Map();
      inner.set(key, (inner.get(key) || 0) + 1);
      this._constructs.set(construct, inner);
    },
    constructCall(construct) {
      this._constructFiles.set(construct, (this._constructFiles.get(construct) || 0) + 1);
    },
    appJsonKey(key) {
      this._appJson.set(key, (this._appJson.get(key) || 0) + 1);
    },
    pageJsonKey(key) {
      this._pageJson.set(key, (this._pageJson.get(key) || 0) + 1);
    },
    wxsTag() {
      this._wxs.tags += 1;
    },
    wxsModule() {
      this._wxs.modules += 1;
    },
    wxsSrc() {
      this._wxs.src += 1;
    },
  };

  const files = walk(repoDir, []);
  let currentTemplateFile = null;
  for (const full of files) {
    const ext = path.extname(full).slice(1);
    if (ext === "wxs") {
      bucket._wxs.files += 1;
      bucket.files.wxs += 1;
      continue;
    }
    if (ext === "json") {
      bucket.files.json += 1;
      scanJsonFile(full, bucket);
      continue;
    }
    if (JS_EXT.has(ext)) {
      if (full.endsWith(".d.ts")) continue;
      bucket.files.js += 1;
      scanJs(fs.readFileSync(full, "utf8"), bucket);
      continue;
    }
    if (TEMPLATE_EXT.has(ext)) {
      bucket.files.template += 1;
      let source = fs.readFileSync(full, "utf8");
      // For .vue/.wpy only the template section plays the WXML role.
      if (ext !== "wxml") {
        const template = source.match(/<template[^>]*>([\s\S]*?)<\/template>/);
        source = template ? template[1] : "";
      }
      scanTemplate(source, bucket);
      currentTemplateFile = full;
      continue;
    }
  }
  void currentTemplateFile;

  const toObj = (map) => Object.fromEntries([...map.entries()].sort((a, b) => b[1] - a[1]));
  return {
    name: repo.name,
    kind: repo.kind,
    license: repo.license,
    commit: repo.commit,
    filesScanned: files.length,
    fileCounts: bucket.files,
    wxApi: toObj(bucket._wx),
    wxApiFiles: toObj(bucket._wxFiles),
    wxApiNonSurface: toObj(bucket._nonSurfaceWx),
    wxApiNonSurfaceFiles: toObj(bucket._nonSurfaceWxFiles),
    wxApiChains: toObj(bucket._wxChains),
    otherApi: toObj(bucket._otherApi),
    builtinComponents: toObj(bucket._builtinTags),
    customComponents: toObj(bucket._customTags),
    structuralTags: toObj(bucket._structuralTags),
    directives: toObj(bucket._directives),
    frameworkOptions: Object.fromEntries(
      [...bucket._constructs.entries()]
        .sort()
        .map(([construct, inner]) => [construct, { calls: bucket._constructFiles.get(construct) || 0, options: toObj(inner) }]),
    ),
    appJsonKeys: toObj(bucket._appJson),
    pageJsonKeys: toObj(bucket._pageJson),
    wxs: bucket._wxs,
    wxssFeatures: scanStyleFeatures(files),
  };
}

function main() {
  fs.mkdirSync(rawDir, { recursive: true });
  if (selfMode) {
    const result = scanRepo({ name: "__self__", kind: "native", license: "MIT", commit: "workdir" }, root);
    fs.writeFileSync(path.join(rawDir, "__self__.json"), JSON.stringify(result, null, 2) + "\n");
    console.log("scan: wrote __self__.json (" + result.filesScanned + " files)");
    return;
  }
  const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
  const repos = corpus.repos.filter((repo) => !onlySet || onlySet.has(repo.name));
  let done = 0;
  const failures = [];
  for (const repo of repos) {
    const repoDir = path.join(targetRoot, dirName(repo));
    if (!fs.existsSync(path.join(repoDir, ".git"))) {
      failures.push(repo.name + " (not cloned)");
      continue;
    }
    try {
      const result = scanRepo(repo, repoDir);
      const output = path.join(rawDir, dirName(repo) + ".json");
      const record = arg('styles-only', false) && fs.existsSync(output)
        ? { ...JSON.parse(fs.readFileSync(output, 'utf8')), wxssFeatures: result.wxssFeatures }
        : result;
      fs.writeFileSync(output, JSON.stringify(record, null, 2) + "\n");
      done += 1;
      console.log("scan: " + repo.name + " (" + result.filesScanned + " files, " + Object.keys(result.wxApi).length + " wx APIs)");
    } catch (error) {
      failures.push(repo.name + " (" + error.message + ")");
    }
  }
  console.log("scan: " + done + "/" + repos.length + " repos scanned" + (failures.length ? " — FAILURES: " + failures.join("; ") : ""));
}

if (require.main === module) main();
module.exports = { scanRepo };
