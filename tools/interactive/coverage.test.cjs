const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  makeJudge,
  computeWeightedCoverage,
} = require("../../research/usage/coverage-rules.cjs");

test("Web UI stays in the denominator while proprietary capabilities are excluded", () => {
  const judge = makeJudge();
  for (const api of [
    "previewImage",
    "previewMedia",
    "chooseImage",
    "chooseMedia",
    "chooseVideo",
    "chooseMessageFile",
    "saveImageToPhotosAlbum",
    "chooseLocation",
    "choosePoi",
    "openLocation",
    "openDocument",
    "showModal",
    "showActionSheet",
    "showToast",
    "showLoading",
  ]) {
    assert.equal(judge.api(api).outcome, "interactive-e2e", api);
  }
  for (const api of [
    "requestPayment",
    "cloud",
    "login",
    "getUserProfile",
    "scanCode",
    "makePhoneCall",
    "vibrateShort",
    "requestSubscribeMessage",
  ]) {
    assert.equal(judge.api(api).outcome, "excluded-platform", api);
  }
  assert.equal(judge.component("picker").outcome, "interactive-e2e");
  const result = computeWeightedCoverage(
    {
      api: [
        { name: "previewImage", calls: 80 },
        { name: "requestPayment", calls: 20 },
      ],
    },
    {},
  );
  assert.equal(result.overall.totalWeight, 80);
  assert.equal(result.overall.coveredWeight, 0);
});

test("A partial, failed, stale or duplicated E2E report cannot claim a feature", () => {
  const { loadCases, suiteDigest } = require("./catalog.cjs");
  const cases = loadCases();
  const required = cases.filter((c) => c.features.api.includes("previewImage"));
  assert.ok(required.length >= 3);
  const ranking = { api: [{ name: "previewImage", calls: 80 }] };
  const report = {
    layer: "interactive-e2e",
    suiteDigest: suiteDigest(),
    report: { results: required.map((c) => ({ id: c.id, status: "PASS" })) },
  };
  const covered = (value) =>
    computeWeightedCoverage(ranking, {}, { interactiveReport: value }).overall
      .coveredWeight;
  assert.equal(covered(report), 80);
  const partial = structuredClone(report);
  partial.report.results.pop();
  assert.equal(covered(partial), 0);
  const failed = structuredClone(report);
  failed.report.results[0].status = "FAIL";
  assert.equal(covered(failed), 0);
  assert.equal(covered({ ...report, suiteDigest: "old" }), 0);
  const duplicate = structuredClone(report);
  duplicate.report.results.push(duplicate.report.results[0]);
  assert.equal(covered(duplicate), 0);
});

test("Static visuals require every reference for the component to pass", () => {
  const manifest = require("../../fixtures/visual/manifest.json").references;
  const results = Object.entries(manifest)
    .filter(
      ([key]) => key === "scroll-view" || key.startsWith("state.scroll-view."),
    )
    .map(([key]) => ({ id: "visual." + key, status: "PASS" }));
  assert.ok(results.length);
  const ranking = {
    components: [{ name: "scroll-view", uses: 10, suiteUses: true }],
  };
  const good = computeWeightedCoverage(ranking, null, {
    visualReport: { results },
  });
  assert.equal(good.dimensions.visual.coveredWeight, 10);
  results[0].status = "FAIL";
  assert.equal(
    computeWeightedCoverage(ranking, null, { visualReport: { results } })
      .dimensions.visual.coveredWeight,
    0,
  );
});

test("Fixed-position usage enters the corpus denominator and ignores commented styles", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { scanRepo } = require("../../research/usage/scan.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "usage-styles-"));
  try {
    fs.writeFileSync(
      path.join(dir, "page.wxss"),
      "/* .old { position: fixed } */\n.fixed { position: fixed; }",
    );
    fs.writeFileSync(
      path.join(dir, "page.wxml"),
      '<view style="position: fixed; top: 8px"/>',
    );
    const scan = scanRepo({ name: "styles" }, dir);
    assert.equal(scan.wxssFeatures["wxss.position.fixed"], 2);
    const summary = computeWeightedCoverage(
      { framework: [{ name: "wxss.position.fixed", kind: "wxss", uses: 2 }] },
      scan,
    );
    assert.equal(summary.overall.totalWeight, 2);
    assert.equal(summary.dimensions.interactive.totalWeight, 2);
    assert.equal(summary.overall.coveredWeight, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Passing E2E cannot hide a failed Layer 1 parameter contract", () => {
  const { loadCases, suiteDigest } = require("./catalog.cjs");
  const results = loadCases()
    .filter((c) => c.features.api.includes("saveImageToPhotosAlbum"))
    .map((c) => ({ id: c.id, status: "PASS" }));
  const interactiveReport = {
    layer: "interactive-e2e",
    suiteDigest: suiteDigest(),
    report: { results },
  };
  const ranking = { api: [{ name: "saveImageToPhotosAlbum", calls: 7 }] };
  assert.equal(
    computeWeightedCoverage(ranking, {}, { interactiveReport }).overall
      .coveredWeight,
    0,
  );
  const semanticReport = {
    report: {
      results: [
        { id: "web.save-image.empty-path", status: "PASS" },
        { id: "web.save-image.missing-file", status: "FAIL" },
      ],
    },
  };
  assert.equal(
    computeWeightedCoverage(ranking, {}, { interactiveReport, semanticReport })
      .overall.coveredWeight,
    0,
  );
  semanticReport.report.results[1].status = "PASS";
  assert.equal(
    computeWeightedCoverage(ranking, {}, { interactiveReport, semanticReport })
      .overall.coveredWeight,
    7,
  );
});

test("Web network and screen capabilities are not platform exclusions", () => {
  const judge = makeJudge();
  for (const name of [
    "getNetworkType",
    "onNetworkStatusChange",
    "setKeepScreenOn",
    "getPerformance",
  ]) {
    assert.notEqual(judge.api(name).outcome, "excluded-platform", name);
  }
});
