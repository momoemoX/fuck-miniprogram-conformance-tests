// Usage-frequency-weighted coverage of the suite.
//
//   node tools/usage-coverage.cjs [--json <out>]
//
// Reads research/usage/ranking.json (produced by research/usage/rank.cjs, which already
// annotates every entry with suiteUses and a covered/uncovered/excluded state using the
// shared research/usage/coverage-rules.cjs), re-scans this repository to confirm the
// annotation is current, and reports what share of real-world usage weight the suite
// covers. Excluded features (out-of-scope-only mappings) are removed from the denominator.
// Prints per-category weighted coverage, overall coverage, and the top uncovered features
// (the coverage backlog). Re-run after every case batch and record the overall number in the ledger.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const rankingPath = path.join(root, "research/usage/ranking.json");
const { scanRepo } = require(path.join(root, "research/usage/scan.cjs"));

const outIndex = process.argv.indexOf("--json");
const outPath = outIndex === -1 ? null : path.resolve(process.argv[outIndex + 1]);

if (!fs.existsSync(rankingPath)) {
  console.error("usage-coverage: research/usage/ranking.json missing — run node research/usage/rank.cjs first");
  process.exit(1);
}
const ranking = JSON.parse(fs.readFileSync(rankingPath, "utf8"));
const self = scanRepo({ name: "__self__", kind: "native", license: "MIT", commit: "workdir" }, root);

const { computeWeightedCoverage } = require(path.join(root, "research/usage/coverage-rules.cjs"));
const computed = computeWeightedCoverage(ranking, self);
const apiResult = computed.api;
const componentResult = computed.components;
const frameworkResult = computed.framework;
const totalWeight = computed.overall.totalWeight;
const totalCovered = computed.overall.coveredWeight;

const summary = {
  generatedAt: new Date().toISOString(),
  reposScanned: ranking.reposScanned,
  api: apiResult,
  components: componentResult,
  framework: frameworkResult,
  overall: {
    totalWeight,
    coveredWeight: totalCovered,
    weightedCoverage: totalWeight ? totalCovered / totalWeight : 0,
  },
};
const pct = (value) => Math.round(value * 1000) / 10;
console.log("usage-coverage: repos scanned " + summary.reposScanned);
console.log(
  "usage-coverage: API weighted coverage " +
    pct(apiResult.weightedCoverage) +
    "% (" +
    apiResult.featuresCovered +
    "/" +
    apiResult.featuresTotal +
    " features, " +
    apiResult.featuresExcluded +
    " excluded)",
);
console.log(
  "usage-coverage: component weighted coverage " +
    pct(componentResult.weightedCoverage) +
    "% (" +
    componentResult.featuresCovered +
    "/" +
    componentResult.featuresTotal +
    " features)",
);
console.log(
  "usage-coverage: framework weighted coverage " +
    pct(frameworkResult.weightedCoverage) +
    "% (" +
    frameworkResult.featuresCovered +
    "/" +
    frameworkResult.featuresTotal +
    " features)",
);
console.log("usage-coverage: OVERALL weighted coverage " + pct(summary.overall.weightedCoverage) + "%");
if (apiResult.staleAnnotations || componentResult.staleAnnotations || frameworkResult.staleAnnotations) {
  console.log(
    "usage-coverage: NOTE " +
      (apiResult.staleAnnotations + componentResult.staleAnnotations + frameworkResult.staleAnnotations) +
      " ranking annotations are stale — re-run node research/usage/rank.cjs",
  );
}
console.log("usage-coverage: top uncovered APIs: " + apiResult.uncovered.slice(0, 10).map((entry) => entry.name).join(", "));
console.log("usage-coverage: top uncovered components: " + componentResult.uncovered.slice(0, 10).map((entry) => entry.name).join(", "));
console.log("usage-coverage: top uncovered framework features: " + frameworkResult.uncovered.slice(0, 10).map((entry) => entry.name).join(", "));
if (outPath) fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + "\n");

// Maintain the  section of research/usage/REPORT.md between markers so the report
// always states the current weighted coverage.
const reportPath = path.join(root, "research/usage/REPORT.md");
if (fs.existsSync(reportPath)) {
  const topUncovered = (list, key, n) =>
    list
      .slice(0, n)
      .map((entry) => entry.name)
      .join(", ");
  const section = [
    "## Weighted coverage",
    "",
    "Recomputed " +
      summary.generatedAt +
      " by node tools/usage-coverage.cjs from ranking.json and a fresh scan of this repository.",
    "Weights are real corpus usage (API calls / component uses); state judgement comes from",
    "research/usage/coverage-rules.cjs with the curated research/usage/feature-clauses.json mapping.",
    "",
    "| Category | Weighted coverage | Features covered | Excluded (out-of-scope only) |",
    "| --- | ---: | ---: | ---: |",
    "| API | " + pct(apiResult.weightedCoverage) + "% | " + apiResult.featuresCovered + "/" + apiResult.featuresTotal + " | " + apiResult.featuresExcluded + " |",
    "| Components | " + pct(componentResult.weightedCoverage) + "% | " + componentResult.featuresCovered + "/" + componentResult.featuresTotal + " | " + componentResult.featuresExcluded + " |",
    "| Framework | " + pct(frameworkResult.weightedCoverage) + "% | " + frameworkResult.featuresCovered + "/" + frameworkResult.featuresTotal + " | " + frameworkResult.featuresExcluded + " |",
    "| **Overall** | **" + pct(summary.overall.weightedCoverage) + "%** | | |",
    "",
    "Known approximation: component coverage is judged at clause level, so touch-interaction",
    "contracts that share a covered clause (e.g. scroll-view in RENDER-01/RENDER-03) count as",
    "covered even when a dedicated interaction case is still pending.",
    "",
    "Top uncovered APIs: " + topUncovered(apiResult.uncovered, "name", 15) + "",
    "",
    "Top uncovered framework features: " + topUncovered(frameworkResult.uncovered, "name", 15) + "",
    "",
  ].join("\n");
  const startMarker = "## Weighted coverage";
  const report = fs.readFileSync(reportPath, "utf8");
  const startIndex = report.indexOf(startMarker);
  const base = startIndex === -1 ? report.replace(/## Weighted coverage[\s\S]*$/, "") : report.slice(0, startIndex);
  fs.writeFileSync(reportPath, base + section);
  console.log("usage-coverage: updated REPORT.md weighted-coverage section");
}
