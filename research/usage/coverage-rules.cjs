// Shared coverage judgement for the usage reports (used by rank.cjs and tools/usage-coverage.cjs).
//
// A feature counts as covered when the suite itself uses it AND it maps to at least one
// COVERED spec-matrix clause. Mapping comes from the curated research/usage/feature-clauses.json;
// unlisted features fall back to clause-text mention matching (word boundaries) for APIs and
// components, and to principled prefix rules for directives. A feature is "excluded" from the
// weighted denominator when its curated clause list is empty or every mapped clause is
// out-of-scope (device/commercial behaviour the suite cannot observe).
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const matrix = require(path.join(root, "fixtures/spec-matrix.json"));
const featureClauses = JSON.parse(
  fs.readFileSync(path.join(root, "research/usage/feature-clauses.json"), "utf8"),
);

const clauseById = new Map();
const clauseTexts = [];
for (const domain of matrix.domains) {
  for (const clause of domain.clauses) {
    clauseById.set(clause.id, clause);
    clauseTexts.push([clause.id, (clause.id + " " + clause.title + " " + clause.contract).toLowerCase()]);
  }
}

function clausesMentioning(text) {
  const needle = String(text).toLowerCase();
  if (!needle) return [];
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordRegex = new RegExp("(?<![\\w-])" + escaped + "(?![\\w-])");
  const looseRegex = new RegExp(escaped);
  const hits = [];
  for (const [id, text] of clauseTexts) {
    if (wordRegex.test(text) || (needle.length >= 8 && looseRegex.test(text))) hits.push(id);
  }
  return hits;
}

function resolveOutcome(clauseIds, curatedEmpty) {
  // curated empty list -> excluded (deliberately unobservable); nothing found at all -> uncovered
  if (!clauseIds.length) return curatedEmpty ? "excluded" : "uncovered";
  const statuses = clauseIds.map((id) => (clauseById.get(id) || {}).status);
  if (statuses.some((status) => !status)) return "uncovered"; // unknown clause id is a data bug
  if (statuses.every((status) => status === "out-of-scope")) return "excluded";
  return clauseIds.some((id) => clauseById.get(id).status === "covered") ? "covered" : "uncovered";
}

function directiveClause(name) {
  if (name.startsWith("capture-bind:") || name.startsWith("capture-catch:")) return ["EVT-01"];
  if (name.startsWith("mut-bind:")) return ["EVT-03"];
  if (name.startsWith("model:")) return ["WXML-06"];
  if (name.startsWith("mark:")) return ["EVT-02"];
  if (name.startsWith("generic:")) return ["COMP-05"];
  if (name === "data-*") return ["EVT-01"];
  if (name.startsWith("wx:if") || name.startsWith("wx:elif") || name.startsWith("wx:else") || name === "hidden")
    return ["WXML-01"];
  if (name.startsWith("wx:for") || name === "wx:key") return ["WXML-02"];
  if (name.startsWith("bind") || name.startsWith("catch")) return ["EVT-01", "RENDER-01"];
  return null;
}

function makeJudge(suiteUsage) {
  function api(name) {
    const curated = featureClauses.api[name];
    const curatedEmpty = curated !== undefined && curated.length === 0;
    const clauses = curated !== undefined ? curated : clausesMentioning(name);
    const outcome = resolveOutcome(clauses, curatedEmpty);
    return { outcome, clauses };
  }
  function component(name) {
    const curated = featureClauses.component[name];
    const curatedEmpty = curated !== undefined && curated.length === 0;
    const clauses = curated !== undefined ? curated : clausesMentioning(name);
    const outcome = resolveOutcome(clauses, curatedEmpty);
    return { outcome, clauses };
  }
  function framework(name, kind) {
    let clauses = featureClauses.framework[name];
    if (clauses === undefined) {
      if (kind === "directive") {
        const ruled = directiveClause(name);
        clauses = ruled !== null ? ruled : clausesMentioning(name.replace(/:.*/, ""));
      } else if (kind === "appJson" || kind === "pageJson") {
        clauses = clausesMentioning(name.split(".")[1]);
      } else if (kind === "frameworkOption") {
        clauses = clausesMentioning(name.split(".").pop());
      } else {
        clauses = clausesMentioning(name);
      }
    }
    const curatedEmpty = clauses !== undefined && featureClauses.framework[name] !== undefined && clauses.length === 0;
    return { outcome: resolveOutcome(clauses, curatedEmpty), clauses };
  }
  return { api, component, framework };
}

const aliases = JSON.parse(fs.readFileSync(path.join(root, "research/usage/aliases.json"), "utf8"));
const suiteDynamic = new Set(aliases.suiteDynamic.map((entry) => entry.member));
// Suite usage: static wx.<member> occurrences plus string-parameterised helper call sites
// recorded in research/usage/aliases.json.
function suiteApiKeys(self) {
  return (name) =>
    Boolean(
      (self.wxApi && Object.prototype.hasOwnProperty.call(self.wxApi, name)) || suiteDynamic.has(name),
    );
}
function suiteComponentKeys(self) {
  return (name) =>
    Boolean(
      (self.builtinComponents && Object.prototype.hasOwnProperty.call(self.builtinComponents, name)) ||
        (self.customComponents && Object.prototype.hasOwnProperty.call(self.customComponents, name)),
    );
}

function suiteFrameworkKeys(self) {
  return (entry) => {
    const { name, kind } = entry;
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
    return name === "wxs" && Boolean(self.wxs && self.wxs.tags > 0);
  };
}

// Single source of truth for usage-frequency-weighted coverage (shared by
// tools/usage-coverage.cjs and tools/spec-matrix.cjs). Excludes out-of-scope-only
// features from the denominator and requires both suite usage and a COVERED clause.
function computeWeightedCoverage(ranking, self) {
  const judge = makeJudge();
  const usesApi = self ? suiteApiKeys(self) : null;
  const usesComp = self ? suiteComponentKeys(self) : null;
  const usesFw = self ? suiteFrameworkKeys(self) : null;

  function weighted(list, weightKey, judgeFn, usesFn) {
    let total = 0;
    let covered = 0;
    let excluded = 0;
    let featuresCovered = 0;
    let featuresExcluded = 0;
    const uncovered = [];
    let staleAnnotations = 0;
    for (const entry of list || []) {
      const weight = entry[weightKey] || 0;
      const usesNow = usesFn ? usesFn(entry) : Boolean(entry.suiteUses);
      if (usesFn && usesNow !== Boolean(entry.suiteUses)) staleAnnotations += 1;
      const { outcome } = judgeFn(entry);
      if (outcome === "excluded") {
        excluded += weight;
        featuresExcluded += 1;
        continue;
      }
      total += weight;
      if (outcome === "covered" && usesNow) {
        covered += weight;
        featuresCovered += 1;
      } else {
        uncovered.push(entry);
      }
    }
    return {
      totalWeight: total,
      coveredWeight: covered,
      excludedWeight: excluded,
      weightedCoverage: total ? covered / total : 0,
      featuresTotal: (list || []).length,
      featuresCovered,
      featuresExcluded,
      uncovered: uncovered.slice().sort((a, b) => (b[weightKey] || 0) - (a[weightKey] || 0)).slice(0, 25),
      staleAnnotations,
    };
  }

  const api = weighted(ranking.api, "calls", (e) => judge.api(e.name), usesApi ? (e) => usesApi(e.name) : null);
  const components = weighted(
    ranking.components,
    "uses",
    (e) => judge.component(e.name),
    usesComp ? (e) => usesComp(e.name) : null,
  );
  const framework = weighted(ranking.framework, "uses", (e) => judge.framework(e.name, e.kind), usesFw);
  const totalWeight = api.totalWeight + components.totalWeight + framework.totalWeight;
  const totalCovered = api.coveredWeight + components.coveredWeight + framework.coveredWeight;
  return {
    api,
    components,
    framework,
    overall: {
      totalWeight,
      coveredWeight: totalCovered,
      weightedCoverage: totalWeight ? totalCovered / totalWeight : 0,
    },
  };
}

module.exports = {
  makeJudge,
  clausesMentioning,
  suiteApiKeys,
  suiteComponentKeys,
  suiteFrameworkKeys,
  computeWeightedCoverage,
};
