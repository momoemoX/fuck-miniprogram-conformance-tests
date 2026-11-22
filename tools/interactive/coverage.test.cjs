const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeJudge, computeWeightedCoverage } = require('../../research/usage/coverage-rules.cjs');

test('Web UI stays in the denominator while proprietary capabilities are excluded', () => {
  const judge = makeJudge();
  for (const api of ['previewImage', 'previewMedia', 'chooseImage', 'chooseMedia', 'chooseVideo', 'chooseMessageFile', 'saveImageToPhotosAlbum', 'chooseLocation', 'choosePoi', 'openLocation', 'openDocument', 'showModal', 'showActionSheet', 'showToast', 'showLoading']) {
    assert.equal(judge.api(api).outcome, 'interactive-e2e', api);
  }
  for (const api of ['requestPayment', 'cloud', 'login', 'getUserProfile', 'scanCode', 'makePhoneCall', 'vibrateShort', 'requestSubscribeMessage']) {
    assert.equal(judge.api(api).outcome, 'excluded-platform', api);
  }
  assert.equal(judge.component('picker').outcome, 'interactive-e2e');
  const result = computeWeightedCoverage({ api: [
    { name: 'previewImage', calls: 80 }, { name: 'requestPayment', calls: 20 },
  ] }, {});
  assert.equal(result.overall.totalWeight, 80);
  assert.equal(result.overall.coveredWeight, 0);
});

test('A partial, failed, stale or duplicated E2E report cannot claim a feature', () => {
  const { loadCases, suiteDigest } = require('./catalog.cjs');
  const cases = loadCases();
  const required = cases.filter(c => c.features.api.includes('previewImage'));
  assert.ok(required.length >= 3);
  const ranking = { api: [{ name: 'previewImage', calls: 80 }] };
  const report = { layer: 'interactive-e2e', suiteDigest: suiteDigest(), report: { results: required.map(c => ({ id: c.id, status: 'PASS' })) } };
  const covered = value => computeWeightedCoverage(ranking, {}, { interactiveReport: value }).overall.coveredWeight;
  assert.equal(covered(report), 80);
  const partial = structuredClone(report);
  partial.report.results.pop();
  assert.equal(covered(partial), 0);
  const failed = structuredClone(report);
  failed.report.results[0].status = 'FAIL';
  assert.equal(covered(failed), 0);
  assert.equal(covered({ ...report, suiteDigest: 'old' }), 0);
  const duplicate = structuredClone(report);
  duplicate.report.results.push(duplicate.report.results[0]);
  assert.equal(covered(duplicate), 0);
});

test('Static visuals require every reference for the component to pass', () => {
  const manifest = require('../../fixtures/visual/manifest.json').references;
  const results = Object.entries(manifest).filter(([key]) => key === 'scroll-view' || key.startsWith('state.scroll-view.')).map(([key]) => ({ id: 'visual.' + key, status: 'PASS' }));
  assert.ok(results.length);
  const ranking = { components: [{ name: 'scroll-view', uses: 10, suiteUses: true }] };
  const good = computeWeightedCoverage(ranking, null, { visualReport: { results } });
  assert.equal(good.dimensions.visual.coveredWeight, 10);
  results[0].status = 'FAIL';
  assert.equal(computeWeightedCoverage(ranking, null, { visualReport: { results } }).dimensions.visual.coveredWeight, 0);
});
