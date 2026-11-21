// Records golden trajectories of real corpus apps in the official WeChat developer-tool
// simulator.
//
//   node tools/corpus/record.cjs --app <name> [--script <path>] [--out <dir>]
//                                [--source <dir>] [--appid-file <path>] [--lib 3.7.12]
//                                [--cli /path/to/cli] [--dry-run] [--keep-temp]
//
// <name> is a corpus checkout under .scratch/corpus/<name> produced by
// research/usage/fetch.cjs (a "/" in the repo name becomes "__"; pass --source when the
// miniprogram is not at the checkout root). The app is copied to a temp directory
// (mkdtemp + cpSync excluding .git|node_modules|.scratch, like tools/devtools/run.cjs),
// never run from the checkout. The AppID is read at run time from --appid-file (default
// <repo>/.scratch/appid) and written only into the temp copy's project.config.json; it
// is never logged, recorded, or committed, and the temp copy is deleted afterwards. A
// log-only proxy over wx is injected so it is installed before app.js runs: a require
// of the generated __corpus_probe.js is prepended to the temp copy's app.js. The proxy
// is strictly pass-through (every wx.* property behaves exactly as without it); it only
// records call names and serialisable arguments into a buffer the recorder drains.
//
// The script in fixtures/corpus/<app>/script.json is executed step by step. Each step
// records the page stack, the current page's data (serialisable parts only, truncated
// to 64K JSON characters), a screenshot (mp.screenshot()) and every wx.* call made
// since the previous capture. Unknown or failed steps are recorded in the trace as step
// errors and never abort the run. Output: fixtures/corpus/<app>/trace.json plus
// startup.png and step-NNN.png next to it.
//
// STATUS: pending first live validation. Everything that does not need the simulator
// (CLI parsing, script.json validation, the wx.* proxy source, temp-copy construction,
// the trace shape) is exercised offline (require this file as a module, or --dry-run
// with a synthetic app); the automator-driven path has not been run against a live
// simulator yet.
//
// script.json schema (a bare array of steps is also accepted):
//
// {
//   "app": "wechat-miniprogram__weui-miniprogram",  // optional; must match --app when present
//   "exclusions": [                                  // nondeterministic paths that
//     "steps.3.data.timestamp"                       // tools/corpus/compare.cjs ignores
//   ],                                               // ("*" wildcard matches one segment)
//   "steps": [
//     { "type": "navigate", "url": "/pages/index/index",
//       "method": "navigateTo" },                    // method: navigateTo (default) |
//                                                    // redirectTo | reLaunch | switchTab
//     { "type": "tap", "selector": ".item" },        // automator element tap on the current page
//     { "type": "input", "selector": "#query", "value": "hello" },
//     { "type": "waitUntil",                         // JS expression polled in the app
//       "condition": "getCurrentPages().slice(-1)[0].data.loaded === true",
//       "timeout": 10000 },                          // context until truthy or timeout (ms)
//     { "type": "screenshot" },                      // explicit extra capture point
//     { "type": "evaluate",                          // probe an expression; the serialisable
//       "expression": "getApp().globalData.count",   // result is recorded as step.result
//       "label": "count" },
//     { "type": "note", "text": "skipped pages/login: needs a live backend" }
//   ]
// }
//
// Recording notes: automation-driven interactions (navigate/tap/input through the
// automator protocol) may bypass the injected proxy, which records the calls made by
// app code; wx lookups from waitUntil/evaluate expressions are visible to the proxy and
// appear in the drained calls. After a tap that changes routes, add a waitUntil step for
// the target page before comparing its state.
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const DATA_LIMIT = 65536; // 64K JSON characters for page data and evaluate results
const STEP_TYPES = ["navigate", "tap", "input", "waitUntil", "screenshot", "evaluate", "note"];
const NAVIGATE_METHODS = ["navigateTo", "redirectTo", "reLaunch", "switchTab"];
const PROXY_MODES = ["proxy", "partial", "inplace", "missing"];
const DEFAULT_TIMEOUT = 10000;

// Shared serialisation source, injected verbatim both into the probe file and into the
// snapshot function evaluated in the app, so recorded shapes agree everywhere. Kept as
// a string because mp.evaluate serialises the function body it is given.
// Interprets a small expression AST inside the app context. The app has no Function
// constructor or eval on 3.7.12, so expressions cannot be compiled there; the Node
// side parses them (parseExprSource) and this interpreter walks the AST instead.
const EVAL_HELPERS = `\
function __corpusEvalAst(node) {
  var root = typeof globalThis === "object" && globalThis ? globalThis : this;
  function fail(message) { throw new Error("corpus expression: " + message); }
  function readMember(object, key) {
    if (object === null || object === undefined) fail("member " + String(key) + " of " + String(object));
    return object[key];
  }
  function evaluate(n) {
    if (!n || typeof n !== "object") fail("bad node");
    if (n.t === "lit") return n.v;
    if (n.t === "id") {
      if (n.n === "undefined") return undefined;
      if (n.n === "NaN") return NaN;
      return root[n.n];
    }
    if (n.t === "mem") return readMember(evaluate(n.o), n.c ? evaluate(n.p) : n.p);
    if (n.t === "obj") {
      var object = {};
      for (var p = 0; p < n.p.length; p++) object[n.p[p][0]] = evaluate(n.p[p][1]);
      return object;
    }
    if (n.t === "arr") {
      var array = [];
      for (var q = 0; q < n.a.length; q++) array.push(evaluate(n.a[q]));
      return array;
    }
    if (n.t === "un") return !evaluate(n.e);
    if (n.t === "bin") {
      var left = evaluate(n.l);
      if (n.op === "&&") return left ? evaluate(n.r) : left;
      if (n.op === "||") return left ? left : evaluate(n.r);
      var right = evaluate(n.r);
      if (n.op === "===") return left === right;
      if (n.op === "!==") return left !== right;
      if (n.op === "==") return left == right;
      if (n.op === "!=") return left != right;
      if (n.op === ">") return left > right;
      if (n.op === ">=") return left >= right;
      if (n.op === "<") return left < right;
      if (n.op === "<=") return left <= right;
      fail("unknown operator " + n.op);
    }
    if (n.t === "call") {
      var args = [];
      for (var i = 0; i < n.a.length; i++) args.push(evaluate(n.a[i]));
      if (n.c.t === "mem") {
        var self = evaluate(n.c.o);
        var fn = readMember(self, n.c.c ? evaluate(n.c.p) : n.c.p);
        if (typeof fn !== "function") fail("not a function: " + String(n.c.c ? n.c.p : n.c.p));
        return fn.apply(self, args);
      }
      var callee = evaluate(n.c);
      if (typeof callee !== "function") fail("not a function: " + (n.c.n || "?"));
      return callee.apply(undefined, args);
    }
    fail("unknown node " + n.t);
  }
  return evaluate(node);
}
`;

const CAPTURE_HELPERS = `\
function __corpusTag(value) {
  if (value === undefined) return "[undefined]";
  if (typeof value === "function") return "[function " + (value.name || "anonymous") + "]";
  if (typeof value === "symbol") return "[symbol]";
  if (typeof value === "bigint") return "[bigint " + String(value) + "]";
  return null;
}
function __corpusClone(value, depth, seen) {
  var tagged = __corpusTag(value);
  if (tagged !== null) return tagged;
  if (value === null || typeof value !== "object") return value;
  if (depth >= 5) return "[depth limit]";
  for (var s = 0; s < seen.length; s++) if (seen[s] === value) return "[circular]";
  seen.push(value);
  try {
    if (Array.isArray(value)) {
      var n = Math.min(value.length, 100);
      var list = [];
      for (var i = 0; i < n; i++) list.push(__corpusClone(value[i], depth + 1, seen));
      if (value.length > n) list.push("[array truncated, length " + value.length + "]");
      return list;
    }
    if (typeof Map !== "undefined" && value instanceof Map) return "[map size " + value.size + "]";
    if (typeof Set !== "undefined" && value instanceof Set) return "[set size " + value.size + "]";
    if (value instanceof Date) return "[date " + value.toISOString() + "]";
    if (value instanceof RegExp) return "[regexp " + String(value) + "]";
    if (value instanceof Error) return "[error " + (value.message || String(value)) + "]";
    var out = {};
    var keys = Object.keys(value);
    var kn = Math.min(keys.length, 100);
    for (var k = 0; k < kn; k++) {
      try { out[keys[k]] = __corpusClone(value[keys[k]], depth + 1, seen); }
      catch (e) { out[keys[k]] = "[throws]"; }
    }
    if (keys.length > kn) out["[keys truncated, count " + keys.length + "]"] = kn;
    return out;
  } finally {
    seen.pop();
  }
}
function __corpusJson(value) {
  try {
    var text = JSON.stringify(value);
    return text === undefined ? '"[undefined]"' : text;
  } catch (e) {
    return '"[unserializable]"';
  }
}
`;

// The injected probe: installs a log-only proxy over the global wx object before
// app.js runs (this file is required from the first line of the temp copy's app.js).
// Recording must never change behaviour or throw: every failure degrades to a marker.
const PROBE_BODY = `\
(function () {
  var g = typeof globalThis === "object" && globalThis ? globalThis : this;
  if (!g || !g.wx || (typeof g.wx !== "object" && typeof g.wx !== "function")) {
    if (g) g.__corpusWxProxy = "missing";
    return;
  }
  var original = g.wx;
  var MAX_CALLS = 2000;
  var MAX_ARGS_CHARS = 8192;
  var MAX_TOTAL_CHARS = 1048576;
  var log = [];
  var totalChars = 0;
  var overflowed = false;
  var skipped = [];
  var wrappers = {};
  function serialize(args) {
    var list = [];
    for (var i = 0; i < args.length; i++) list.push(__corpusClone(args[i], 0, []));
    var text = __corpusJson(list);
    if (text.length > MAX_ARGS_CHARS) return { __corpusTruncated: true, json: text.slice(0, MAX_ARGS_CHARS) };
    return JSON.parse(text);
  }
  function record(name, args) {
    if (overflowed) return;
    try {
      if (log.length >= MAX_CALLS || totalChars >= MAX_TOTAL_CHARS) {
        log.push({ name: "__corpus_overflow__", args: [] });
        overflowed = true;
        return;
      }
      var serialized = serialize(args);
      totalChars += __corpusJson(serialized).length;
      log.push({ name: name, args: serialized });
    } catch (e) {
      log.push({ name: name, args: "[record failed]" });
    }
  }
  function wrapperFor(name, fn) {
    var cached = wrappers[name];
    if (cached && cached.fn === fn) return cached.wrapper;
    var wrapper = function () {
      record(name, arguments);
      return fn.apply(original, arguments);
    };
    try { Object.defineProperty(wrapper, "name", { value: name, configurable: true }); } catch (e) {}
    wrappers[name] = { fn: fn, wrapper: wrapper };
    return wrapper;
  }
  // A non-configurable, non-writable data property must be returned unchanged by the
  // get trap, so such functions cannot be wrapped without breaking the proxy.
  function unwrappable(desc) {
    return Boolean(desc && !desc.configurable && "value" in desc && desc.writable === false);
  }
  var mode = "inplace";
  // Pre-scan so the reported mode already reflects properties that cannot be wrapped.
  var names = Object.getOwnPropertyNames(original);
  for (var scan = 0; scan < names.length; scan++) {
    if (unwrappable(Object.getOwnPropertyDescriptor(original, names[scan]))) skipped.push(names[scan]);
  }
  try {
    var proxy = new Proxy(original, {
      get: function (target, prop) {
        if (prop === "__corpusOriginalWx") return target;
        var value = Reflect.get(target, prop, target);
        if (typeof value !== "function") return value;
        if (unwrappable(Object.getOwnPropertyDescriptor(target, prop))) {
          if (skipped.indexOf(prop) === -1) skipped.push(prop);
          return value;
        }
        return wrapperFor(prop, value);
      },
      set: function (target, prop, value) { return Reflect.set(target, prop, value); },
      has: function (target, prop) { return Reflect.has(target, prop); },
      deleteProperty: function (target, prop) { return Reflect.deleteProperty(target, prop); },
      ownKeys: function (target) { return Reflect.ownKeys(target); },
      getOwnPropertyDescriptor: function (target, prop) { return Reflect.getOwnPropertyDescriptor(target, prop); },
      defineProperty: function (target, prop, desc) { return Reflect.defineProperty(target, prop, desc); },
      getPrototypeOf: function (target) { return Reflect.getPrototypeOf(target); },
      setPrototypeOf: function (target, proto) { return Reflect.setPrototypeOf(target, proto); },
      isExtensible: function (target) { return Reflect.isExtensible(target); },
      preventExtensions: function (target) { return Reflect.preventExtensions(target); },
    });
    g.wx = proxy;
    mode = g.wx === proxy ? "proxy" : "inplace";
  } catch (e) {
    mode = "inplace";
  }
  if (mode === "inplace") {
    // The global binding could not be replaced; wrap the function properties in place
    // instead (still pass-through: each wrapper only records and then calls the
    // original with identical arguments).
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      var desc = Object.getOwnPropertyDescriptor(original, name);
      if (!desc || !("value" in desc) || typeof desc.value !== "function") continue;
      if (desc.configurable === false) {
        if (skipped.indexOf(name) === -1) skipped.push(name);
        continue;
      }
      try {
        Object.defineProperty(original, name, {
          value: wrapperFor(name, desc.value),
          writable: desc.writable,
          enumerable: desc.enumerable,
          configurable: desc.configurable,
        });
      } catch (e) {
        if (skipped.indexOf(name) === -1) skipped.push(name);
      }
    }
  }
  g.__corpusDrainWx = function () {
    var drained = log;
    log = [];
    totalChars = 0;
    overflowed = false;
    return drained;
  };
  // Reported dynamically: properties defined after installation may add skips.
  Object.defineProperty(g, "__corpusWxProxy", {
    get: function () { return skipped.length ? "partial" : mode; },
    configurable: true,
  });
  g.__corpusWxSkipped = skipped;
})();
`;

function buildProbeSource() {
  return (
    "// Generated by tools/corpus/record.cjs: log-only proxy over wx, installed before app.js runs.\n" +
    CAPTURE_HELPERS +
    PROBE_BODY
  );
}

// The snapshot function evaluated in the app after every step (mp.evaluate serialises
// this function's body, so the helpers travel with it). Returns the page stack, the
// current page's data (truncated to 64K JSON characters) and the wx.* calls drained
// from the probe buffer.
const SNAPSHOT_FN = new Function(
  CAPTURE_HELPERS +
    `\
function __corpusSnapshotState() {
  var g = typeof globalThis === "object" && globalThis ? globalThis : this;
  var pages = typeof getCurrentPages === "function" ? getCurrentPages() : [];
  var stack = [];
  for (var i = 0; i < pages.length; i++) {
    stack.push({
      route: pages[i].route,
      options: pages[i].options ? __corpusClone(pages[i].options, 0, []) : null,
    });
  }
  var top = pages.length ? pages[pages.length - 1] : null;
  var data = null;
  var truncated = false;
  if (top && top.data !== undefined && top.data !== null) {
    try {
      var text = __corpusJson(__corpusClone(top.data, 0, []));
      if (text.length > 65536) {
        truncated = true;
        data = { __corpusTruncated: true, json: text.slice(0, 65536) };
      } else {
        data = JSON.parse(text);
      }
    } catch (e) {
      data = { __corpusError: String((e && e.message) || e) };
    }
  }
  var calls = [];
  try { calls = g && typeof g.__corpusDrainWx === "function" ? g.__corpusDrainWx() : []; }
  catch (e) { calls = [{ name: "__corpus_drain_failed__", args: [] }]; }
  return { stack: stack, data: data, truncated: truncated, calls: calls };
}
return __corpusSnapshotState();`,
);

// Evaluates a script expression inside the app context. Built via new Function so the
// serialised body carries no Node-side closures.
const EVAL_FN = new Function("ast", EVAL_HELPERS + "\nreturn __corpusEvalAst(ast);");

// Node-side parser for the expression subset script.json may use. Keeping the grammar
// tiny is deliberate: conditions only need page-stack and data lookups, comparisons and
// boolean logic.
function tokenizeExpr(source) {
  const tokens = [];
  let index = 0;
  const isIdentStart = (ch) => /[A-Za-z_$]/.test(ch);
  const isIdentPart = (ch) => /[A-Za-z0-9_$]/.test(ch);
  while (index < source.length) {
    const ch = source[index];
    if (/\s/.test(ch)) {
      index += 1;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "-" && /[0-9]/.test(source[index + 1] || ""))) {
      const match = /^-?\d+(?:\.\d+)?/.exec(source.slice(index));
      tokens.push({ t: "num", v: Number(match[0]) });
      index += match[0].length;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let value = "";
      let cursor = index + 1;
      while (cursor < source.length && source[cursor] !== ch) {
        if (source[cursor] === "\\") {
          const esc = source[cursor + 1];
          value += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
          cursor += 2;
          continue;
        }
        value += source[cursor];
        cursor += 1;
      }
      if (source[cursor] !== ch) throw new Error("unterminated string in expression: " + source);
      tokens.push({ t: "str", v: value });
      index = cursor + 1;
      continue;
    }
    if (isIdentStart(ch)) {
      let cursor = index + 1;
      while (cursor < source.length && isIdentPart(source[cursor])) cursor += 1;
      tokens.push({ t: "id", v: source.slice(index, cursor) });
      index = cursor;
      continue;
    }
    const three = source.slice(index, index + 3);
    const two = source.slice(index, index + 2);
    if (["===", "!=="].includes(three)) {
      tokens.push({ t: "op", v: three });
      index += 3;
      continue;
    }
    if (["==", "!=", ">=", "<=", "&&", "||"].includes(two)) {
      tokens.push({ t: "op", v: two });
      index += 2;
      continue;
    }
    if ("()[].,!<>{}:".includes(ch)) {
      tokens.push({ t: "op", v: ch });
      index += 1;
      continue;
    }
    throw new Error("unsupported character " + JSON.stringify(ch) + " in expression: " + source);
  }
  return tokens;
}

function parseExprSource(source) {
  const tokens = tokenizeExpr(String(source));
  let cursor = 0;
  const peek = () => tokens[cursor];
  const eat = (value) => {
    const token = tokens[cursor];
    if (!token || token.v !== value) throw new Error("expected " + JSON.stringify(value) + " in expression: " + source);
    cursor += 1;
    return token;
  };
  const isOp = (value) => peek() && peek().t === "op" && peek().v === value;
  const binary = (level, operators, next) => () => {
    let left = next();
    while (peek() && peek().t === "op" && operators.includes(peek().v)) {
      const op = tokens[cursor].v;
      cursor += 1;
      left = { t: "bin", op: op, l: left, r: next() };
    }
    return left;
  };
  let parsePrimary;
  const parsePostfix = () => {
    let node = parsePrimary();
    for (;;) {
      if (isOp(".")) {
        cursor += 1;
        const name = tokens[cursor];
        if (!name || name.t !== "id") throw new Error("expected property name in expression: " + source);
        cursor += 1;
        node = { t: "mem", o: node, p: name.v, c: false };
        continue;
      }
      if (isOp("[")) {
        cursor += 1;
        const key = parseOr();
        eat("]");
        node = { t: "mem", o: node, p: key, c: true };
        continue;
      }
      if (isOp("(")) {
        cursor += 1;
        const args = [];
        if (!isOp(")")) {
          for (;;) {
            args.push(parseOr());
            if (isOp(",")) {
              cursor += 1;
              continue;
            }
            break;
          }
        }
        eat(")");
        node = { t: "call", c: node, a: args };
        continue;
      }
      break;
    }
    return node;
  };
  const parseUnary = () => {
    if (isOp("!")) {
      cursor += 1;
      return { t: "un", op: "!", e: parseUnary() };
    }
    return parsePostfix();
  };
  const parseRelational = binary(4, [">", ">=", "<", "<="], parseUnary);
  const parseEquality = binary(3, ["===", "!==", "==", "!="], parseRelational);
  const parseAnd = binary(2, ["&&"], parseEquality);
  const parseOr = binary(1, ["||"], parseAnd);
  parsePrimary = () => {
    const token = peek();
    if (!token) throw new Error("unexpected end of expression: " + source);
    if (token.t === "num") {
      cursor += 1;
      return { t: "lit", v: token.v };
    }
    if (token.t === "str") {
      cursor += 1;
      return { t: "lit", v: token.v };
    }
    if (token.t === "id") {
      cursor += 1;
      if (token.v === "true") return { t: "lit", v: true };
      if (token.v === "false") return { t: "lit", v: false };
      if (token.v === "null") return { t: "lit", v: null };
      return { t: "id", n: token.v };
    }
    if (isOp("(")) {
      cursor += 1;
      const node = parseOr();
      eat(")");
      return node;
    }
    if (isOp("{")) {
      cursor += 1;
      const pairs = [];
      if (!isOp("}")) {
        for (;;) {
          const key = peek();
          if (!key || (key.t !== "id" && key.t !== "str")) throw new Error("expected object key in expression: " + source);
          cursor += 1;
          eat(":");
          pairs.push([key.v, parseOr()]);
          if (isOp(",")) {
            cursor += 1;
            continue;
          }
          break;
        }
      }
      eat("}");
      return { t: "obj", p: pairs };
    }
    if (isOp("[")) {
      cursor += 1;
      const items = [];
      if (!isOp("]")) {
        for (;;) {
          items.push(parseOr());
          if (isOp(",")) {
            cursor += 1;
            continue;
          }
          break;
        }
      }
      eat("]");
      return { t: "arr", a: items };
    }
    throw new Error("unexpected token " + JSON.stringify(token.v) + " in expression: " + source);
  };
  const ast = parseOr();
  if (cursor !== tokens.length) throw new Error("trailing tokens in expression: " + source);
  return ast;
}

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
}

const USAGE =
  "usage: node tools/corpus/record.cjs --app <name> [--script <path>] [--out <dir>]\n" +
  "                                   [--source <dir>] [--appid-file <path>]\n" +
  "                                   [--lib 3.7.12] [--cli <cli>] [--dry-run] [--keep-temp]";

// Validates fixtures/corpus/<app>/script.json and returns normalised steps.
function validateScript(script, expectedApp) {
  const errors = [];
  const warnings = [];
  const exclusions = [];
  let steps = [];
  if (Array.isArray(script)) {
    steps = script;
  } else if (script && typeof script === "object" && !Array.isArray(script)) {
    if (typeof script.app === "string") {
      if (expectedApp && script.app !== expectedApp) {
        errors.push("script.app " + JSON.stringify(script.app) + " does not match --app " + JSON.stringify(expectedApp));
      }
    } else if (script.app !== undefined) {
      errors.push("script.app must be a string when present");
    }
    if (script.exclusions !== undefined) {
      if (!Array.isArray(script.exclusions) || script.exclusions.some((entry) => typeof entry !== "string")) {
        errors.push("script.exclusions must be an array of path strings when present");
      } else {
        exclusions.push(...script.exclusions);
      }
    }
    if (script.settleMs !== undefined) {
      if (typeof script.settleMs !== "number" || !Number.isFinite(script.settleMs) || script.settleMs < 0 || script.settleMs > 5000) {
        errors.push("script.settleMs must be a number between 0 and 5000 when present");
      }
    }
    steps = script.steps;
    for (const key of Object.keys(script)) {
      if (!["app", "exclusions", "settleMs", "steps"].includes(key)) warnings.push("unknown top-level field " + JSON.stringify(key));
    }
  } else {
    errors.push("script must be an object with a steps array (or a bare array of steps)");
  }
  if (!Array.isArray(steps)) errors.push("script.steps must be an array");
  if (!errors.length && steps.length === 0) errors.push("script.steps must not be empty");
  const normalized = [];
  if (Array.isArray(steps)) {
    steps.forEach((step, index) => {
      const where = "steps[" + index + "]";
      if (!step || typeof step !== "object" || Array.isArray(step)) {
        errors.push(where + " must be an object");
        return;
      }
      const type = step.type;
      if (!STEP_TYPES.includes(type)) {
        errors.push(where + ".type must be one of " + STEP_TYPES.join(", ") + (type ? ", got " + JSON.stringify(type) : ""));
        return;
      }
      const entry = { type };
      if (type === "navigate") {
        if (typeof step.url !== "string" || !step.url.startsWith("/")) {
          errors.push(where + ".url must be a string starting with \"/\"");
        } else {
          entry.url = step.url;
        }
        const method = step.method === undefined ? "navigateTo" : step.method;
        if (!NAVIGATE_METHODS.includes(method)) {
          errors.push(where + ".method must be one of " + NAVIGATE_METHODS.join(", "));
        } else {
          entry.method = method;
        }
      } else if (type === "tap") {
        if (typeof step.selector !== "string" || !step.selector) errors.push(where + ".selector must be a non-empty string");
        else entry.selector = step.selector;
      } else if (type === "input") {
        if (typeof step.selector !== "string" || !step.selector) errors.push(where + ".selector must be a non-empty string");
        else entry.selector = step.selector;
        if (step.value === undefined || step.value === null) errors.push(where + ".value is required");
        else entry.value = String(step.value);
      } else if (type === "waitUntil") {
        if (typeof step.condition !== "string" || !step.condition) {
          errors.push(where + ".condition must be a non-empty JS expression string");
        } else {
          entry.condition = step.condition;
        }
        const timeout = step.timeout === undefined ? DEFAULT_TIMEOUT : step.timeout;
        if (typeof timeout !== "number" || !Number.isFinite(timeout) || timeout <= 0 || timeout > 60000) {
          errors.push(where + ".timeout must be a number in (0, 60000]");
        } else {
          entry.timeout = timeout;
        }
      } else if (type === "screenshot") {
        // no fields
      } else if (type === "evaluate") {
        if (typeof step.expression !== "string" || !step.expression) {
          errors.push(where + ".expression must be a non-empty JS expression string");
        } else {
          entry.expression = step.expression;
        }
        if (step.label !== undefined) {
          if (typeof step.label !== "string") errors.push(where + ".label must be a string when present");
          else entry.label = step.label;
        }
      } else if (type === "note") {
        if (typeof step.text !== "string" || !step.text) errors.push(where + ".text must be a non-empty string");
        else entry.text = step.text;
      }
      for (const key of Object.keys(step)) {
        const allowed = {
          navigate: ["type", "url", "method"],
          tap: ["type", "selector"],
          input: ["type", "selector", "value"],
          waitUntil: ["type", "condition", "timeout"],
          screenshot: ["type"],
          evaluate: ["type", "expression", "label"],
          note: ["type", "text"],
        }[type];
        if (allowed && !allowed.includes(key)) warnings.push(where + ": unknown field " + JSON.stringify(key));
      }
      if (entry.type) normalized.push(entry);
    });
  }
  return { ok: errors.length === 0, errors, warnings, steps: normalized, exclusions, settleMs: Number(script.settleMs) || 0 };
}

// Validates the trace shape before writing it. Offline-checkable without a simulator.
function validateTrace(trace) {
  const errors = [];
  if (!trace || typeof trace !== "object" || Array.isArray(trace)) return { ok: false, errors: ["trace must be an object"] };
  const state = (where, entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push(where + " must be an object");
      return;
    }
    if (!Array.isArray(entry.pageStack)) errors.push(where + ".pageStack must be an array");
    else if (entry.pageStack.some((item) => !item || typeof item.route !== "string")) {
      errors.push(where + ".pageStack entries must be {route, options}");
    }
    if (typeof entry.truncated !== "boolean") errors.push(where + ".truncated must be a boolean");
    if (!(entry.data === null || entry.data === undefined || typeof entry.data === "object")) {
      errors.push(where + ".data must be an object or null");
    }
    if (!Array.isArray(entry.wxCalls)) errors.push(where + ".wxCalls must be an array");
    else if (entry.wxCalls.some((call) => !call || typeof call.name !== "string")) {
      errors.push(where + ".wxCalls entries must be {name, args}");
    }
    if (entry.screenshot !== null && typeof entry.screenshot !== "string") {
      errors.push(where + ".screenshot must be a filename string or null");
    }
    if (entry.error !== null && typeof entry.error !== "string") errors.push(where + ".error must be a string or null");
  };
  if (trace.version !== 1) errors.push("trace.version must be 1");
  if (typeof trace.app !== "string" || !trace.app) errors.push("trace.app must be a non-empty string");
  if (typeof trace.libVersion !== "string" || !trace.libVersion) errors.push("trace.libVersion must be a string");
  if (trace.sdk !== null && typeof trace.sdk !== "string") errors.push("trace.sdk must be a string or null");
  if (trace.wxProxy !== null && !PROXY_MODES.includes(trace.wxProxy)) {
    errors.push("trace.wxProxy must be one of " + PROXY_MODES.join(", ") + " or null");
  }
  if (typeof trace.recordedAt !== "string" || Number.isNaN(Date.parse(trace.recordedAt))) {
    errors.push("trace.recordedAt must be an ISO date string");
  }
  if (!Array.isArray(trace.exclusions) || trace.exclusions.some((entry) => typeof entry !== "string")) {
    errors.push("trace.exclusions must be an array of strings");
  }
  if (!Array.isArray(trace.steps)) {
    errors.push("trace.steps must be an array");
  } else {
    trace.steps.forEach((step, index) => {
      if (!step || typeof step !== "object") {
        errors.push("steps[" + index + "] must be an object");
        return;
      }
      if (step.index !== index) errors.push("steps[" + index + "].index must be " + index);
      if (!STEP_TYPES.includes(step.type)) errors.push("steps[" + index + "].type must be one of " + STEP_TYPES.join(", "));
      if (step.args === undefined || typeof step.args !== "object" || Array.isArray(step.args)) {
        errors.push("steps[" + index + "].args must be an object");
      }
      state("steps[" + index + "]", step);
    });
  }
  state("startup", trace.startup);
  return { ok: errors.length === 0, errors };
}

// Copies the corpus app into a fresh temp project and injects the probe. The AppID is
// written only here (into the temp copy); callers delete the directory after the run.
function buildTempCopy({ source, appid, lib, probeSource }) {
  const configSource = path.join(source, "project.config.json");
  let config = {};
  if (fs.existsSync(configSource)) {
    try {
      config = JSON.parse(fs.readFileSync(configSource, "utf8"));
    } catch (error) {
      throw new Error("project.config.json does not parse: " + error.message);
    }
  }
  const miniprogramRoot = typeof config.miniprogramRoot === "string" && config.miniprogramRoot ? config.miniprogramRoot : "";
  const appJson = path.join(source, miniprogramRoot, "app.json");
  const appJs = path.join(source, miniprogramRoot, "app.js");
  if (!fs.existsSync(appJson)) {
    throw new Error("no app.json at " + appJson + " (pass --source pointing at the miniprogram root)");
  }
  if (!fs.existsSync(appJs)) {
    throw new Error("no app.js at " + appJs + " (pass --source pointing at the miniprogram root)");
  }
  const parsedAppJson = JSON.parse(fs.readFileSync(appJson, "utf8"));
  if (!Array.isArray(parsedAppJson.pages) || parsedAppJson.pages.length === 0) {
    throw new Error("app.json must list a non-empty pages array");
  }
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "mp-corpus-"));
  fs.cpSync(source, project, {
    recursive: true,
    filter: (entry) => !/[\\/](\.git|node_modules|\.scratch)$/.test(entry),
  });
  const configPath = path.join(project, "project.config.json");
  // The AppID lands in this temp copy only and is never logged; the checkout's own
  // project.config.json keeps touristappid untouched.
  const setting = { ...(config.setting || {}), urlCheck: false };
  fs.writeFileSync(configPath, JSON.stringify({ ...config, appid, libVersion: lib, setting }, null, 2));
  const targetAppDir = path.join(project, miniprogramRoot);
  const targetAppJs = path.join(targetAppDir, "app.js");
  const original = fs.readFileSync(targetAppJs, "utf8").replace(/^\uFEFF/, "");
  if (original.includes("__corpus_probe")) {
    throw new Error("the app's app.js already references __corpus_probe; refusing to double-inject");
  }
  fs.writeFileSync(
    targetAppJs,
    'require("./__corpus_probe.js"); // injected by tools/corpus/record.cjs: log-only wx proxy\n' + original,
  );
  fs.writeFileSync(path.join(targetAppDir, "__corpus_probe.js"), probeSource);
  // Older projects omit per-page .json files (valid at the time). Recent developer tools
  // only register a page that has one, so give such pages an empty config in the temp
  // copy; the checkout itself is never touched.
  let missingPageJson = 0;
  for (const page of parsedAppJson.pages) {
    const pageJson = path.join(targetAppDir, page + ".json");
    if (!fs.existsSync(pageJson)) {
      fs.mkdirSync(path.dirname(pageJson), { recursive: true });
      fs.writeFileSync(pageJson, "{}\n");
      missingPageJson += 1;
    }
  }
  return { project, miniprogramRoot, missingPageJson };
}

function readAppid(appidFile) {
  if (!fs.existsSync(appidFile)) throw new Error("appid file not found: " + appidFile + " (pass --appid-file)");
  const appid = fs.readFileSync(appidFile, "utf8").trim();
  if (!/^wx[0-9a-f]{16}$/.test(appid)) throw new Error("appid file " + appidFile + " does not contain a wx + 16 hex AppID");
  return appid;
}

function padStep(index) {
  return String(index).padStart(3, "0");
}

function capValue(value, limit) {
  if (value === undefined) return null;
  const text = JSON.stringify(value);
  if (text === undefined || text.length <= limit) return value === undefined ? null : value;
  return { __corpusTruncated: true, json: text.slice(0, limit) };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function evaluateExpr(mp, expression) {
  return mp.evaluate(EVAL_FN, parseExprSource(expression));
}

async function waitUntilExpr(mp, condition, timeout) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await mp.evaluate(EVAL_FN, parseExprSource(condition)).catch(() => null);
    if (value) return true;
    await sleep(100);
  }
  return false;
}

// Performs one script step. Returns extra fields to merge into the trace entry.
async function performAction(mp, step) {
  if (step.type === "navigate") {
    await mp[step.method](step.url);
    return {};
  }
  if (step.type === "tap" || step.type === "input") {
    const page = await mp.currentPage();
    const element = await page.$(step.selector);
    if (!element) throw new Error("no element " + step.selector);
    if (step.type === "tap") await element.tap();
    else await element.input(step.value);
    return {};
  }
  if (step.type === "waitUntil") {
    const met = await waitUntilExpr(mp, step.condition, step.timeout);
    if (!met) throw new Error("waitUntil condition not met within " + step.timeout + "ms");
    return { met };
  }
  if (step.type === "evaluate") {
    const result = await evaluateExpr(mp, step.expression);
    return { result: capValue(result === undefined ? null : result, DATA_LIMIT) };
  }
  return {}; // screenshot and note steps perform no action
}

// Captures stack/data/wx calls after an action and writes the screenshot.
async function captureState(mp, outDir, screenshotName) {
  const entry = { screenshot: null, pageStack: [], data: null, truncated: false, wxCalls: [] };
  try {
    const state = await mp.evaluate(SNAPSHOT_FN);
    entry.pageStack = state.stack || [];
    entry.data = state.data === undefined ? null : state.data;
    entry.truncated = Boolean(state.truncated);
    entry.wxCalls = state.calls || [];
  } catch (error) {
    entry.error = "snapshot failed: " + String((error && error.message) || error);
  }
  try {
    const data = await mp.screenshot();
    fs.writeFileSync(path.join(outDir, screenshotName + ".png"), Buffer.from(data, "base64"));
    entry.screenshot = screenshotName + ".png";
  } catch (error) {
    entry.error = entry.error || "screenshot failed: " + String((error && error.message) || error);
  }
  return entry;
}

// tools/corpus has no node_modules of its own; the automator lives in tools/devtools.
function loadAutomator() {
  const candidates = [
    "miniprogram-automator",
    path.join(__dirname, "..", "devtools", "node_modules", "miniprogram-automator"),
  ];
  for (const id of candidates) {
    try {
      return require(id);
    } catch (error) {
      if (error && error.code !== "MODULE_NOT_FOUND") throw error;
    }
  }
  throw new Error("miniprogram-automator is not installed: run npm ci --prefix tools/devtools");
}

async function recordRun(config) {
  const automator = loadAutomator(); // lazy: --dry-run never needs it
  const script = config.script;
  const probeSource = buildProbeSource();
  const { project } = buildTempCopy({ source: config.source, appid: config.appid, lib: config.lib, probeSource });
  const outDir = config.outDir;
  fs.mkdirSync(outDir, { recursive: true });
  let mp = null;
  try {
    mp = await automator.launch({ cliPath: config.cli, projectPath: project, timeout: 120000 });
    const systemInfo = await mp.systemInfo().catch(() => null);
    const trace = {
      version: 1,
      app: config.app,
      libVersion: config.lib,
      sdk: systemInfo && systemInfo.SDKVersion ? String(systemInfo.SDKVersion) : null,
      wxProxy: null,
      recordedAt: new Date().toISOString(),
      exclusions: script.exclusions,
      startup: null,
      steps: [],
    };
    trace.wxProxy = (await evaluateExpr(mp, "globalThis.__corpusWxProxy || null").catch(() => null)) || null;
    await waitUntilExpr(mp, "getCurrentPages().length > 0", DEFAULT_TIMEOUT);
    trace.startup = { index: -1, type: "startup", args: {}, error: null, ...(await captureState(mp, outDir, "startup")) };
    for (let index = 0; index < script.steps.length; index++) {
      const step = script.steps[index];
      const { type, ...args } = step;
      const entry = { index, type, args, error: null };
      try {
        Object.assign(entry, await performAction(mp, step));
      } catch (cause) {
        entry.error = String((cause && cause.message) || cause);
      }
      // Capture even after a failed step so the trace shows where the run stood; keep
      // the action error when the capture also failed.
      const actionError = entry.error;
      // Let CSS transitions settle so the captured frame is reproducible (script.settleMs).
      if (script.settleMs) await sleep(script.settleMs);
      Object.assign(entry, await captureState(mp, outDir, "step-" + padStep(index)));
      if (actionError) entry.error = entry.error ? actionError + " | " + entry.error : actionError;
      entry.pageStack = entry.pageStack || [];
      trace.steps.push(entry);
    }
    const shape = validateTrace(trace);
    if (!shape.ok) {
      console.error("record: trace shape problems (trace written anyway): " + shape.errors.join("; "));
    }
    const tracePath = path.join(outDir, "trace.json");
    fs.writeFileSync(tracePath, JSON.stringify(trace, null, 2));
    console.log(
      "record: " +
        trace.steps.length +
        " steps (" +
        trace.steps.filter((step) => step.error).length +
        " with step errors) -> " +
        tracePath,
    );
    return trace;
  } finally {
    if (mp) await mp.close().catch(() => {});
    if (!config.keepTemp) fs.rmSync(project, { recursive: true, force: true });
    else console.log("record: kept temp project at " + project);
  }
}

async function main() {
  if (Boolean(option("help", false))) {
    console.log(USAGE);
    return 0;
  }
  const app = option("app", null);
  if (!app || typeof app !== "string" || !/^[\w][\w.-]*$/.test(app)) {
    console.error("Pass --app <corpus name> (a checkout under .scratch/corpus, \"/\" becomes \"__\").\n" + USAGE);
    return 2;
  }
  const scriptPath = path.resolve(option("script", path.join(root, "fixtures/corpus", app, "script.json")));
  const outDir = path.resolve(option("out", path.join(root, "fixtures/corpus", app)));
  // --source may be relative to the corpus checkout (e.g. "dist", "example") or absolute.
  const sourceOption = option("source", null);
  const source = sourceOption
    ? path.resolve(path.join(root, ".scratch/corpus", app), sourceOption)
    : path.join(root, ".scratch/corpus", app);
  const appidFile = path.resolve(option("appid-file", path.join(root, ".scratch/appid")));
  const lib = option("lib", "3.7.12");
  const cli = option("cli", "/Applications/wechatwebdevtools.app/Contents/MacOS/cli");
  const dryRun = Boolean(option("dry-run", false));
  const keepTemp = Boolean(option("keep-temp", false));

  if (!fs.existsSync(scriptPath)) {
    console.error("record: script not found: " + scriptPath);
    return 2;
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(scriptPath, "utf8"));
  } catch (error) {
    console.error("record: script does not parse: " + error.message);
    return 2;
  }
  const script = validateScript(parsed, app);
  for (const warning of script.warnings) console.error("record: warning: " + warning);
  if (!script.ok) {
    console.error("record: script invalid:\n  " + script.errors.join("\n  "));
    return 2;
  }
  if (!fs.existsSync(source)) {
    console.error("record: corpus source not found: " + source + " (fetch it with node research/usage/fetch.cjs --only <name>)");
    return 2;
  }
  let appid;
  try {
    appid = readAppid(appidFile);
  } catch (error) {
    if (!dryRun) {
      console.error("record: " + error.message);
      return 2;
    }
    appid = "touristappid"; // dry-run placeholder: only the temp copy ever holds it
    console.error("record: warning: dry-run without an appid file; using the tourist placeholder");
  }

  console.log("record: app " + app + " | script " + scriptPath + " | source " + source + " | out " + outDir);
  console.log(
    "record: " + script.steps.length + " steps: " + script.steps.map((step) => step.type).join(", "),
  );
  if (dryRun) {
    const { project, miniprogramRoot } = buildTempCopy({
      source,
      appid,
      lib,
      probeSource: buildProbeSource(),
    });
    try {
      const injected = fs.readFileSync(path.join(project, miniprogramRoot, "app.js"), "utf8").split("\n")[0];
      console.log("record: dry-run OK; temp copy built at " + project + " (miniprogramRoot " + (miniprogramRoot || ".") + ")");
      console.log("record: injected first line: " + injected);
    } finally {
      if (!keepTemp) fs.rmSync(project, { recursive: true, force: true });
      else console.log("record: kept temp project at " + project);
    }
    return 0;
  }
  await recordRun({ app, script, source, appid, lib, cli, outDir, keepTemp });
  return 0;
}

if (require.main === module) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(error && error.stack ? error.stack : error);
      process.exitCode = 1;
    });
} else {
  // Required as a module: offline tests use the pure helpers.
  module.exports = {
    option,
    validateScript,
    validateTrace,
    buildProbeSource,
    buildTempCopy,
    readAppid,
    capValue,
    DATA_LIMIT,
    STEP_TYPES,
    NAVIGATE_METHODS,
    PROXY_MODES,
    DEFAULT_TIMEOUT,
    SNAPSHOT_FN,
    EVAL_FN,
    parseExprSource,
  };
}
