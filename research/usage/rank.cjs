// Aggregates the per-repo scans (research/usage/raw/*.json) into research/usage/ranking.json:
// APIs, components and framework features ranked by number of projects using them, then
// by total usage count. Also writes the markdown REPORT.md.
//
//   node research/usage/rank.cjs
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const rawDir = path.join(root, "research/usage/raw");
const rankingPath = path.join(root, "research/usage/ranking.json");
const reportPath = path.join(root, "research/usage/REPORT.md");

const files = fs.readdirSync(rawDir).filter((name) => name.endsWith(".json") && name !== "__self__.json");
const scans = files.map((name) => JSON.parse(fs.readFileSync(path.join(rawDir, name), "utf8")));
const self = JSON.parse(fs.readFileSync(path.join(rawDir, "__self__.json"), "utf8"));
const { makeJudge, suiteApiKeys, suiteComponentKeys } = require("./coverage-rules.cjs");

// ---------------------------------------------------------------- API ranking
// wrapper aliases fold Taro.*/uni.* corpus calls into the wx.* member they execute
// on WeChat; only entries carrying verified file/line evidence are folded.
const aliases = JSON.parse(fs.readFileSync(path.join(root, "research/usage/aliases.json"), "utf8"));
const wrapperToWx = new Map(aliases.wrappers.map((entry) => [entry.from, entry.to.replace(/^wx\./, "")]));

const apiProjects = new Map();
const apiCalls = new Map();
const nonSurfaceProjects = new Map();
const nonSurfaceCalls = new Map();
for (const scan of scans) {
  for (const [name, count] of Object.entries(scan.wxApi || {})) {
    apiProjects.set(name, (apiProjects.get(name) || 0) + 1);
    apiCalls.set(name, (apiCalls.get(name) || 0) + count);
  }
  for (const [name, count] of Object.entries(scan.wxApiNonSurface || {})) {
    nonSurfaceProjects.set(name, (nonSurfaceProjects.get(name) || 0) + 1);
    nonSurfaceCalls.set(name, (nonSurfaceCalls.get(name) || 0) + count);
  }
  // Fold verified wrapper calls per project.
  const folded = new Map();
  for (const [name, count] of Object.entries(scan.otherApi || {})) {
    const target = wrapperToWx.get(name);
    if (target && count > 0) folded.set(target, (folded.get(target) || 0) + count);
  }
  for (const [name, count] of folded) {
    apiProjects.set(name, (apiProjects.get(name) || 0) + 1);
    apiCalls.set(name, (apiCalls.get(name) || 0) + count);
  }
}
const apiRanking = [...apiProjects.entries()]
  .map(([name, projects]) => ({ name, projects, calls: apiCalls.get(name) || 0 }))
  .sort((a, b) => b.projects - a.projects || b.calls - a.calls || a.name.localeCompare(b.name));
const nonSurfaceRanking = [...nonSurfaceProjects.entries()]
  .map(([name, projects]) => ({ name, projects, calls: nonSurfaceCalls.get(name) || 0 }))
  .sort((a, b) => b.projects - a.projects || b.calls - a.calls || a.name.localeCompare(b.name));

// ----------------------------------------------------------- component ranking
const compProjects = new Map();
const compUses = new Map();
const customProjects = new Map();
const customUses = new Map();
for (const scan of scans) {
  for (const [tag, count] of Object.entries(scan.builtinComponents || {})) {
    compProjects.set(tag, (compProjects.get(tag) || 0) + 1);
    compUses.set(tag, (compUses.get(tag) || 0) + count);
  }
  for (const [tag, count] of Object.entries(scan.customComponents || {})) {
    customProjects.set(tag, (customProjects.get(tag) || 0) + 1);
    customUses.set(tag, (customUses.get(tag) || 0) + count);
  }
}
const componentRanking = [...compProjects.entries()]
  .map(([name, projects]) => ({ name, projects, uses: compUses.get(name) || 0 }))
  .sort((a, b) => b.projects - a.projects || b.uses - a.uses || a.name.localeCompare(b.name));
const customComponentRanking = [...customProjects.entries()]
  .map(([name, projects]) => ({ name, projects, uses: customUses.get(name) || 0 }))
  .sort((a, b) => b.projects - a.projects || b.uses - a.uses || a.name.localeCompare(b.name));

// ------------------------------------------------------- framework features
const featureProjects = new Map();
const featureUses = new Map();
const featureKind = new Map();
function addFeature(name, kind, projects, uses) {
  if (!featureKind.has(name)) featureKind.set(name, kind);
  featureProjects.set(name, (featureProjects.get(name) || 0) + projects);
  featureUses.set(name, (featureUses.get(name) || 0) + uses);
}
for (const scan of scans) {
  for (const [name, count] of Object.entries(scan.directives || {})) {
    addFeature(name, "directive", 1, count);
  }
  for (const [name, count] of Object.entries(scan.wxssFeatures || {})) addFeature(name, "wxss", 1, count);
  if (scan.wxs && scan.wxs.tags > 0) addFeature("wxs", "language", 1, scan.wxs.tags);
  for (const [construct, info] of Object.entries(scan.frameworkOptions || {})) {
    for (const [option, count] of Object.entries(info.options || {})) {
      addFeature(construct + "." + option, "frameworkOption", 1, count);
    }
  }
  for (const [key, count] of Object.entries(scan.appJsonKeys || {})) {
    addFeature("appJson." + key, "appJson", 1, count);
  }
  for (const [key, count] of Object.entries(scan.pageJsonKeys || {})) {
    addFeature("pageJson." + key, "pageJson", 1, count);
  }
}
const frameworkRanking = [...featureProjects.entries()]
  .map(([name, projects]) => ({ name, kind: featureKind.get(name), projects, uses: featureUses.get(name) || 0 }))
  .sort((a, b) => b.projects - a.projects || b.uses - a.uses || a.name.localeCompare(b.name));

// ------------------------------------------------------------- suite coverage
const judge = makeJudge();
const suiteUsesApi = suiteApiKeys(self);
const suiteUsesComponent = suiteComponentKeys(self);
function suiteUsesFramework(name, kind) {
  if (kind === "wxss") return Boolean(self.wxssFeatures?.[name]);
  if (kind === "directive") return Boolean(self.directives && Object.prototype.hasOwnProperty.call(self.directives, name));
  if (kind === "appJson" || kind === "pageJson") {
    const short = name.split(".")[1];
    const bag = kind === "appJson" ? self.appJsonKeys : self.pageJsonKeys;
    return Boolean(bag && Object.prototype.hasOwnProperty.call(bag, short));
  }
  if (kind === "frameworkOption") {
    const dot = name.indexOf(".");
    const construct = name.slice(0, dot);
    const option = name.slice(dot + 1);
    return Boolean(
      self.frameworkOptions &&
        self.frameworkOptions[construct] &&
        self.frameworkOptions[construct].options &&
        Object.prototype.hasOwnProperty.call(self.frameworkOptions[construct].options, option),
    );
  }
  return name === "wxs" && self.wxs && self.wxs.tags > 0;
}

function decorate(list, judgeFn, usesFn) {
  return list.map((entry) => {
    const judgement = judgeFn(entry);
    const used = usesFn(entry);
    // covered = mapped to a covered clause AND the suite exercises it; excluded features
    // (out-of-scope-only) are removed from the weighted denominator.
    const state = judgement.outcome === "covered" ? (used ? "covered" : "uncovered") : judgement.outcome;
    return { ...entry, suiteUses: used, state };
  });
}

const apiRanked = decorate(apiRanking, (entry) => judge.api(entry.name), (entry) => suiteUsesApi(entry.name));
const componentRanked = decorate(componentRanking, (entry) => judge.component(entry.name), (entry) => suiteUsesComponent(entry.name));
const frameworkRanked = decorate(frameworkRanking, (entry) => judge.framework(entry.name, entry.kind), (entry) =>
  suiteUsesFramework(entry.name, entry.kind),
);

const ranking = {
  generatedAt: new Date().toISOString(),
  reposScanned: scans.length,
  api: apiRanked,
  nonSurfaceApi: nonSurfaceRanking,
  components: componentRanked,
  customComponents: customComponentRanking,
  framework: frameworkRanked,
};
fs.writeFileSync(rankingPath, JSON.stringify(ranking, null, 2) + "\n");

// ---------------------------------------------------------------- REPORT.md
const stateIcon = { covered: "✅", uncovered: "—", "excluded-platform": "⬜ excluded-platform", "interactive-e2e": "🖱 interactive-e2e" };
const section = (title, list, columns) => {
  const lines = [];
  lines.push("## " + title);
  lines.push("");
  lines.push(columns.header);
  lines.push(columns.divider);
  list.forEach((entry, index) => {
    lines.push(columns.row(index + 1, entry));
  });
  lines.push("");
  return lines;
};

const lines = [];
lines.push("# Usage Frequency Report");
lines.push("");
lines.push("Generated " + ranking.generatedAt + " from " + scans.length + " corpus repositories");
lines.push("(55-repo corpus, sparse-cloned at pinned commits by research/usage/fetch.cjs, scanned by");
lines.push("research/usage/scan.cjs).");
lines.push("");
lines.push("State legend: ✅ covered — the suite exercises the feature and it maps to a COVERED");
lines.push("clause · — uncovered — suite does not exercise it or its clauses are not covered yet ·");
lines.push("⬜ excluded-platform — proprietary platform/hardware capabilities are removed from the denominator.");
lines.push("🖱 interactive-e2e — Web UI stays in the denominator and needs all mapped Layer 3 scenarios to PASS.");
lines.push("Static API mentions never prove interactive coverage. See interactive/README.md and tools/usage-coverage.cjs.");
lines.push("");
lines.push(...section(
  "Top 100 APIs",
  apiRanked.slice(0, 100),
  {
    header: "| # | API | Projects | Calls | Suite uses | State |",
    divider: "| ---: | --- | ---: | ---: | :---: | :---: |",
    row: (i, e) => "| " + i + " | `" + e.name + "` | " + e.projects + " | " + e.calls + " | " + (e.suiteUses ? "yes" : "no") + " | " + stateIcon[e.state] + " |",
  },
));
lines.push(...section(
  "Top 30 builtin components",
  componentRanked.slice(0, 30),
  {
    header: "| # | Component | Projects | Uses | Suite uses | State |",
    divider: "| ---: | --- | ---: | ---: | :---: | :---: |",
    row: (i, e) => "| " + i + " | `" + e.name + "` | " + e.projects + " | " + e.uses + " | " + (e.suiteUses ? "yes" : "no") + " | " + stateIcon[e.state] + " |",
  },
));
lines.push(...section(
  "Top 50 framework features",
  frameworkRanked.slice(0, 50),
  {
    header: "| # | Feature | Kind | Projects | Uses | Suite uses | State |",
    divider: "| ---: | --- | :--- | ---: | ---: | :---: | :---: |",
    row: (i, e) => "| " + i + " | `" + e.name + "` | " + e.kind + " | " + e.projects + " | " + e.uses + " | " + (e.suiteUses ? "yes" : "no") + " | " + stateIcon[e.state] + " |",
  },
));
lines.push(...section(
  "Non-surface wx.* members (not part of the 505-member declaration surface)",
  nonSurfaceRanking.slice(0, 10),
  {
    header: "| # | Member | Projects | Calls |",
    divider: "| ---: | --- | ---: | ---: |",
    row: (i, e) => "| " + i + " | `" + e.name + "` | " + e.projects + " | " + e.calls + " |",
  },
));
lines.push(...section(
  "Top custom component tags (third-party libraries in the corpus)",
  customComponentRanking.slice(0, 20),
  {
    header: "| # | Tag | Projects | Uses |",
    divider: "| ---: | --- | ---: | ---: |",
    row: (i, e) => "| " + i + " | `" + e.name + "` | " + e.projects + " | " + e.uses + " |",
  },
));
lines.push("## Weighted coverage");
lines.push("");
lines.push("Run `node tools/usage-coverage.cjs` for the usage-frequency-weighted coverage numbers");
lines.push("recomputed from ranking.json + this repository's own scan.");
lines.push("");
fs.writeFileSync(reportPath, lines.join("\n") + "\n");

console.log(
  "rank: " +
    apiRanking.length +
    " APIs, " +
    componentRanking.length +
    " components, " +
    frameworkRanking.length +
    " framework features from " +
    scans.length +
    " scans",
);
console.log("rank: top5 api " + apiRanking.slice(0, 5).map((e) => e.name).join(","));
