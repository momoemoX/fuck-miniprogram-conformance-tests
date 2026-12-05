// Shared usage classification and evidence-based coverage for the three suite layers.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const matrix = require(path.join(root, "fixtures/spec-matrix.json"));
const featureClauses = JSON.parse(
  fs.readFileSync(
    path.join(root, "research/usage/feature-clauses.json"),
    "utf8",
  ),
);

const clauseById = new Map();
const clauseTexts = [];
for (const domain of matrix.domains) {
  for (const clause of domain.clauses) {
    clauseById.set(clause.id, clause);
    clauseTexts.push([
      clause.id,
      (clause.id + " " + clause.title + " " + clause.contract).toLowerCase(),
    ]);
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
    if (wordRegex.test(text) || (needle.length >= 8 && looseRegex.test(text)))
      hits.push(id);
  }
  return hits;
}

function resolveOutcome(clauseIds) {
  if (!clauseIds.length) return "uncovered";
  const statuses = clauseIds.map((id) => (clauseById.get(id) || {}).status);
  if (statuses.some((status) => !status)) return "uncovered"; // unknown clause id is a data bug
  if (statuses.every((status) => status === "out-of-scope"))
    return "excluded-platform";
  return clauseIds.some((id) => clauseById.get(id).status === "covered")
    ? "covered"
    : "uncovered";
}

function directiveClause(name) {
  if (name.startsWith("capture-bind:") || name.startsWith("capture-catch:"))
    return ["EVT-01"];
  if (name.startsWith("mut-bind:")) return ["EVT-03"];
  if (name.startsWith("model:")) return ["WXML-06"];
  if (name.startsWith("mark:")) return ["EVT-02"];
  if (name.startsWith("generic:")) return ["COMP-05"];
  if (name === "data-*") return ["EVT-01"];
  if (
    name.startsWith("wx:if") ||
    name.startsWith("wx:elif") ||
    name.startsWith("wx:else") ||
    name === "hidden"
  )
    return ["WXML-01"];
  if (name.startsWith("wx:for") || name === "wx:key") return ["WXML-02"];
  if (name.startsWith("bind") || name.startsWith("catch")) return ["EVT-01"];
  return null;
}

// Explicit dispositions outrank the clause/policy judgement: a corpus artifact or a
// host-injected capability must not fall back to "uncovered" just because no clause
// mentions it. Out-of-scope dispositions reuse the existing excluded-platform outcome
// so resolveOutcome keeps a single meaning for "leaves the denominator".
const dispositions = JSON.parse(
  fs.readFileSync(path.join(root, "research/usage/dispositions.json"), "utf8"),
);
const DISPOSITION_OUTCOME = {
  "host-injected": "host-injected",
  "non-standard": "non-standard",
  "out-of-scope": "excluded-platform",
};
const dispositionByName = new Map();
for (const [section, outcome] of Object.entries(DISPOSITION_OUTCOME)) {
  for (const [name, entry] of Object.entries(dispositions[section] || {})) {
    dispositionByName.set(name, {
      outcome,
      disposition: section,
      capability: entry?.capability,
      clause: entry?.clause,
      reason: typeof entry === "string" ? entry : entry?.reason,
    });
  }
}

const policy = require("./coverage-policy.json");
function classify(kind, name, clauses) {
  const disposition = dispositionByName.get(name);
  if (disposition) return { ...disposition, clauses };
  for (const outcome of ["interactive-e2e", "excluded-platform"]) {
    if ((policy[outcome][kind] || []).includes(name))
      return { outcome, clauses };
  }
  return { outcome: resolveOutcome(clauses), clauses };
}

function makeJudge() {
  function api(name) {
    const curated = featureClauses.api[name];
    const clauses = curated !== undefined ? curated : clausesMentioning(name);
    return classify("api", name, clauses);
  }
  function component(name) {
    const curated = featureClauses.component[name];
    const clauses = curated !== undefined ? curated : clausesMentioning(name);
    return classify("component", name, clauses);
  }
  function framework(name, kind) {
    let clauses = featureClauses.framework[name];
    if (clauses === undefined) {
      if (kind === "directive") {
        const ruled = directiveClause(name);
        clauses =
          ruled !== null ? ruled : clausesMentioning(name.replace(/:.*/, ""));
      } else if (kind === "appJson" || kind === "pageJson") {
        clauses = clausesMentioning(name.split(".")[1]);
      } else if (kind === "frameworkOption") {
        clauses = clausesMentioning(name.split(".").pop());
      } else {
        clauses = clausesMentioning(name);
      }
    }
    return classify("framework", name, clauses);
  }
  return { api, component, framework };
}

const aliases = JSON.parse(
  fs.readFileSync(path.join(root, "research/usage/aliases.json"), "utf8"),
);
const suiteDynamic = new Set(aliases.suiteDynamic.map((entry) => entry.member));
// Suite usage: static wx.<member> occurrences plus string-parameterised helper call sites
// recorded in research/usage/aliases.json.
function suiteApiKeys(self) {
  const interactive = new Set(
    require("../../tools/interactive/catalog.cjs")
      .loadCases()
      .flatMap((c) => c.features.api),
  );
  return (name) =>
    Boolean(
      (self.wxApi && Object.prototype.hasOwnProperty.call(self.wxApi, name)) ||
        suiteDynamic.has(name) ||
        interactive.has(name),
    );
}
function suiteComponentKeys(self) {
  return (name) =>
    Boolean(
      (self.builtinComponents &&
        Object.prototype.hasOwnProperty.call(self.builtinComponents, name)) ||
        (self.customComponents &&
          Object.prototype.hasOwnProperty.call(self.customComponents, name)),
    );
}

function suiteFrameworkKeys(self) {
  return (entry) => {
    const { name, kind } = entry;
    if (kind === "wxss") return Boolean(self.wxssFeatures?.[name]);
    if (kind === "directive")
      return Boolean(
        self.directives &&
          Object.prototype.hasOwnProperty.call(self.directives, name),
      );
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
          Object.prototype.hasOwnProperty.call(
            self.frameworkOptions[construct].options,
            option,
          ),
      );
    }
    return name === "wxs" && Boolean(self.wxs && self.wxs.tags > 0);
  };
}

function resultMap(report) {
  const list = report?.report?.results || report?.results || [];
  const map = new Map();
  for (const entry of list) {
    map.set(
      entry.id,
      map.has(entry.id) ? { id: entry.id, status: "DUPLICATE" } : entry,
    );
  }
  return map;
}

function computeWeightedCoverage(ranking, self, evidence = {}) {
  const {
    loadCases,
    suiteDigest,
  } = require("../../tools/interactive/catalog.cjs");
  const interactiveCases = loadCases();
  const manifest = require("../../fixtures/visual/manifest.json").references;
  const judge = makeJudge();
  const interactive = resultMap(evidence.interactiveReport);
  const interactiveValid =
    evidence.interactiveReport?.layer === "interactive-e2e" &&
    evidence.interactiveReport?.suiteDigest === suiteDigest();
  const visual = resultMap(evidence.visualReport);
  const visualReportPresent = Boolean(evidence.visualReport);
  const semantic = evidence.semanticReport
    ? resultMap(evidence.semanticReport)
    : null;
  const dimensions = Object.fromEntries(
    ["semantic", "visual", "interactive"].map((key) => [
      key,
      {
        totalWeight: 0,
        coveredWeight: 0,
        evidence:
          key === "semantic"
            ? semantic
              ? "candidate-report"
              : "suite-baseline"
            : key === "visual"
              ? evidence.visualReport
                ? "candidate-report"
                : "missing-report"
              : interactiveValid
                ? "candidate-report"
                : "missing-or-stale-report",
      },
    ]),
  );
  function weighted(list, weightKey, kind, judgeFn, usesFn) {
    let total = 0,
      covered = 0,
      excluded = 0,
      featuresCovered = 0,
      featuresExcluded = 0,
      featuresInteractive = 0,
      hostInjectedWeight = 0,
      featuresHostInjected = 0,
      nonStandardWeight = 0,
      featuresNonStandard = 0,
      outOfScopeWeight = 0,
      featuresOutOfScope = 0,
      staleAnnotations = 0;
    const uncovered = [];
    const records = [];
    for (const entry of list || []) {
      const weight = entry[weightKey] || 0;
      const usesNow = usesFn ? usesFn(entry) : Boolean(entry.suiteUses);
      if (usesFn && usesNow !== Boolean(entry.suiteUses)) staleAnnotations += 1;
      const { outcome, clauses, disposition } = judgeFn(entry);
      // Host-injected and non-standard features are neither covered nor in the
      // in-scope denominator; they are reported in their own buckets.
      if (outcome === "host-injected") {
        hostInjectedWeight += weight;
        featuresHostInjected++;
        continue;
      }
      if (outcome === "non-standard") {
        nonStandardWeight += weight;
        featuresNonStandard++;
        continue;
      }
      if (outcome === "excluded-platform") {
        excluded += weight;
        featuresExcluded++;
        if (disposition === "out-of-scope") {
          outOfScopeWeight += weight;
          featuresOutOfScope++;
        }
        continue;
      }
      total += weight;
      const checks = {};
      const failing = { semantic: [], visual: [], interactive: [] };
      if (outcome === "interactive-e2e") {
        featuresInteractive++;
        const required = interactiveCases.filter((c) =>
          c.features[kind === "component" ? "components" : kind].includes(
            entry.name,
          ),
        );
        const failed = interactiveValid
          ? required.filter((c) => interactive.get(c.id)?.status !== "PASS")
          : [];
        checks.interactive =
          interactiveValid && required.length > 0 && failed.length === 0;
        failing.interactive.push(...failed.map((c) => c.id));
        const parameters =
          kind === "api" ? policy.parameterCases[entry.name] : null;
        if (parameters) {
          const missing = parameters.filter((id) =>
            semantic
              ? semantic.get(id)?.status !== "PASS"
              : !Object.hasOwn(require("../../fixtures/reference"), id),
          );
          checks.semantic = missing.length === 0;
          failing.semantic.push(...missing);
        }
      } else {
        const ids = [
          ...new Set(
            clauses.flatMap((id) => {
              const clause = clauseById.get(id);
              if (!clause || clause.status !== "covered") return [];
              return [
                ...(clause.cases || []),
                ...Object.keys(require("../../fixtures/reference")).filter(
                  (c) =>
                    (clause.casePrefixes || []).some((prefix) =>
                      c.startsWith(prefix),
                    ),
                ),
              ];
            }),
          ),
        ];
        const missing = semantic
          ? ids.filter((id) => semantic.get(id)?.status !== "PASS")
          : [];
        checks.semantic =
          outcome === "covered" &&
          usesNow &&
          (!semantic || (ids.length > 0 && missing.length === 0));
        if (outcome === "covered" && usesNow) failing.semantic.push(...missing);
      }
      if (kind === "component") {
        const refs = Object.keys(manifest).filter(
          (key) =>
            key === entry.name || key.startsWith("state." + entry.name + "."),
        );
        if (refs.length) {
          const failed = visualReportPresent
            ? refs.filter((key) => visual.get("visual." + key)?.status !== "PASS")
            : [];
          checks.visual = visualReportPresent && failed.length === 0;
          failing.visual.push(...failed.map((key) => "visual." + key));
        }
      }
      const blockers = [];
      for (const [layer, passed] of Object.entries(checks)) {
        dimensions[layer].totalWeight += weight;
        if (passed) dimensions[layer].coveredWeight += weight;
        else {
          const ids = [...new Set(failing[layer])];
          if (ids.length) for (const id of ids) blockers.push(layer + ":" + id);
          else blockers.push("scope");
        }
      }
      if (blockers.length === 0) {
        covered += weight;
        featuresCovered++;
      } else
        uncovered.push({
          ...entry,
          state: outcome === "interactive-e2e" ? outcome : "uncovered",
          missingLayers: Object.keys(checks).filter((key) => !checks[key]),
        });
      records.push({ name: entry.name, weight, blockers });
    }
    const singleCaseLoss = new Map();
    for (const record of records) {
      if (record.blockers.length !== 1) continue;
      const [blocker] = record.blockers;
      if (blocker === "scope") continue;
      const cut = blocker.indexOf(":");
      const current = singleCaseLoss.get(blocker) || {
        case: blocker.slice(cut + 1),
        layer: blocker.slice(0, cut),
        weight: 0,
        features: [],
      };
      current.weight += record.weight;
      current.features.push(record.name);
      singleCaseLoss.set(blocker, current);
    }
    return {
      totalWeight: total,
      coveredWeight: covered,
      excludedWeight: excluded,
      weightedCoverage: total ? covered / total : 0,
      featuresTotal: (list || []).length,
      featuresInScope:
        (list || []).length -
        featuresExcluded -
        featuresHostInjected -
        featuresNonStandard,
      featuresCovered,
      featuresExcluded,
      featuresInteractive,
      hostInjected: {
        features: featuresHostInjected,
        weight: hostInjectedWeight,
      },
      nonStandard: {
        features: featuresNonStandard,
        weight: nonStandardWeight,
      },
      outOfScope: {
        features: featuresOutOfScope,
        weight: outOfScopeWeight,
      },
      uncovered: uncovered
        .sort((a, b) => (b[weightKey] || 0) - (a[weightKey] || 0))
        .slice(0, 25),
      staleAnnotations,
      singleCaseLoss: [...singleCaseLoss.values()].sort(
        (a, b) => b.weight - a.weight,
      ),
    };
  }
  const usesApi = self ? suiteApiKeys(self) : null;
  const usesComp = self ? suiteComponentKeys(self) : null;
  const usesFw = self ? suiteFrameworkKeys(self) : null;
  const api = weighted(
    ranking.api,
    "calls",
    "api",
    (e) => judge.api(e.name),
    usesApi ? (e) => usesApi(e.name) : null,
  );
  const components = weighted(
    ranking.components,
    "uses",
    "component",
    (e) => judge.component(e.name),
    usesComp ? (e) => usesComp(e.name) : null,
  );
  const framework = weighted(
    ranking.framework,
    "uses",
    "framework",
    (e) => judge.framework(e.name, e.kind),
    usesFw,
  );
  for (const layer of Object.values(dimensions))
    layer.weightedCoverage = layer.totalWeight
      ? layer.coveredWeight / layer.totalWeight
      : 0;
  const totalWeight =
    api.totalWeight + components.totalWeight + framework.totalWeight;
  const coveredWeight =
    api.coveredWeight + components.coveredWeight + framework.coveredWeight;
  const lossByCase = new Map();
  for (const category of [api, components, framework]) {
    for (const entry of category.singleCaseLoss) {
      const key = entry.layer + ":" + entry.case;
      const current = lossByCase.get(key) || {
        case: entry.case,
        layer: entry.layer,
        weight: 0,
        features: [],
      };
      current.weight += entry.weight;
      for (const name of entry.features)
        if (!current.features.includes(name)) current.features.push(name);
      lossByCase.set(key, current);
    }
  }
  return {
    api,
    components,
    framework,
    dimensions,
    overall: {
      totalWeight,
      coveredWeight,
      weightedCoverage: totalWeight ? coveredWeight / totalWeight : 0,
      singleCaseLoss: [...lossByCase.values()]
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 10),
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
