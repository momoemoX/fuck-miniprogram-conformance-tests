// Usage: node tools/usage-coverage.cjs [--write] [--json out.json] [--semantic-report core.json]
//        [--visual-report visual.json] [--interactive-report interactive.json]
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const { scanRepo } = require("../research/usage/scan.cjs");
const {
  computeWeightedCoverage,
} = require("../research/usage/coverage-rules.cjs");
function option(name) {
  const index = process.argv.indexOf("--" + name);
  if (index < 0) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--"))
    throw new Error("Missing value for --" + name);
  return path.resolve(value);
}
const readReport = (name) => {
  const file = option(name);
  return file ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined;
};
const evidence = {
  semanticReport: readReport("semantic-report"),
  visualReport: readReport("visual-report"),
  interactiveReport: readReport("interactive-report"),
};
const ranking = JSON.parse(
  fs.readFileSync(path.join(root, "research/usage/ranking.json"), "utf8"),
);
const self = scanRepo(
  { name: "__self__", kind: "native", license: "MIT", commit: "workdir" },
  root,
);
const summary = {
  generatedAt: new Date().toISOString(),
  reposScanned: ranking.reposScanned,
  ...computeWeightedCoverage(ranking, self, evidence),
};
const pct = (value) => Math.round(value * 1000) / 10;
console.log("usage-coverage: repos scanned " + summary.reposScanned);
for (const key of ["api", "components", "framework"]) {
  const category = summary[key];
  console.log(
    `usage-coverage: ${key} ${pct(category.weightedCoverage)}% (${category.featuresCovered}/${category.featuresInScope} in-scope features; ${category.featuresInteractive} interactive-e2e; ${category.featuresExcluded} excluded-platform; ${category.hostInjected.features} host-injected; ${category.nonStandard.features} non-standard; ${category.outOfScope.features} out-of-scope)`,
  );
}
for (const key of ["api", "components", "framework"]) {
  const category = summary[key];
  for (const [label, bucket] of [
    ["host-injected", category.hostInjected],
    ["non-standard", category.nonStandard],
    ["out-of-scope", category.outOfScope],
  ]) {
    if (!bucket.features) continue;
    console.log(
      `usage-coverage: ${key} ${label} ${bucket.features} feature(s), ${Math.round(bucket.weight * 10) / 10} usage weight (not in the in-scope denominator)`,
    );
  }
}
for (const [key, layer] of Object.entries(summary.dimensions)) {
  console.log(
    `usage-coverage: ${key} ${pct(layer.weightedCoverage)}% (${layer.coveredWeight}/${layer.totalWeight} usage weight; ${layer.evidence})`,
  );
}
console.log(
  "usage-coverage: OVERALL " +
    pct(summary.overall.weightedCoverage) +
    "% (each feature counted once; every required layer must pass)",
);
const totalWeight = summary.overall.totalWeight;
console.log(
  "usage-coverage: single cases costing the most weight (a case is only listed when it is the sole blocker of a feature):",
);
for (const loss of summary.overall.singleCaseLoss.slice(0, 5)) {
  console.log(
    `usage-coverage:   ${loss.case} (${loss.layer}) ${Math.round(loss.weight * 10) / 10} weight = ${pct(loss.weight / totalWeight)}% of the suite, blocks ${loss.features.length} feature(s): ${loss.features.slice(0, 6).join(", ")}${loss.features.length > 6 ? ", ..." : ""}`,
  );
}
const out = option("json");
if (out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(summary, null, 2) + "\n");
}
if (process.argv.includes("--write") && !Object.values(evidence).some(Boolean)) {
  const reportPath = path.join(root, "research/usage/REPORT.md");
  const report = fs.readFileSync(reportPath, "utf8");
  const start = report.indexOf("## Weighted coverage");
  const lines = [
    "## Weighted coverage",
    "",
    "Recomputed by `node tools/usage-coverage.cjs` from ranking.json and a fresh repository scan.",
    "Excluded-platform, out-of-scope, non-standard and host-injected features leave the in-scope denominator; host-injected capabilities are reported separately and never count as covered. `interactive-e2e` always stays in the denominator.",
    "Layer 1 is the suite baseline unless `--semantic-report` supplies candidate results. Layers 2 and 3 require candidate reports; missing evidence counts as uncovered.",
    "Interactive features require Layer 3 and their mapped Layer 1 parameter contracts; components with visual references additionally require every Layer 2 reference. Other features require Layer 1.",
    "",
    "| Category | Weighted coverage | Covered / in-scope features | interactive-e2e | excluded-platform | host-injected | non-standard | out-of-scope |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const key of ["api", "components", "framework"]) {
    const c = summary[key];
    lines.push(
      `| ${key} | ${pct(c.weightedCoverage)}% | ${c.featuresCovered}/${c.featuresInScope} | ${c.featuresInteractive} | ${c.featuresExcluded} | ${c.hostInjected.features} | ${c.nonStandard.features} | ${c.outOfScope.features} |`,
    );
  }
  lines.push(
    "",
    "| Dimension | Covered / required usage weight | Coverage | Evidence |",
    "| --- | ---: | ---: | --- |",
  );
  for (const [key, c] of Object.entries(summary.dimensions))
    lines.push(
      `| ${key} | ${c.coveredWeight}/${c.totalWeight} | ${pct(c.weightedCoverage)}% | ${c.evidence} |`,
    );
  lines.push(
    "",
    `**Overall: ${pct(summary.overall.weightedCoverage)}%.** Feature usage weight is counted once, and a feature needs every required layer to pass.`,
    "",
    "Run with `--semantic-report core.json --visual-report visual.json --interactive-report interactive.json --json coverage.json` to measure a Web candidate. Candidate runs do not overwrite this baseline report.",
    "",
    "Top uncovered APIs: " +
      summary.api.uncovered.map((e) => e.name).join(", "),
    "",
    "Three-dimensional coverage is not comparable with the historical semantic-only percentage.",
    "",
  );
  fs.writeFileSync(
    reportPath,
    (start < 0 ? report : report.slice(0, start)) + lines.join("\n"),
  );
}
