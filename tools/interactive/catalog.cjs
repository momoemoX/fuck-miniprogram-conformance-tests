const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const root = path.resolve(__dirname, "../..");
const caseDir = path.join(root, "interactive/cases");
function loadCases() {
  const cases = fs
    .readdirSync(caseDir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .flatMap((f) => JSON.parse(fs.readFileSync(path.join(caseDir, f), "utf8")));
  const seen = new Set();
  for (const c of cases) {
    if (!/^interactive\.[\w.-]+$/.test(c.id) || seen.has(c.id))
      throw new Error("Invalid or duplicate interactive id: " + c.id);
    seen.add(c.id);
    if (
      !["A", "B", "C", "D"].includes(c.group) ||
      !c.given ||
      !c.when ||
      !c.then ||
      !c.steps.length
    )
      throw new Error("Incomplete scenario: " + c.id);
    for (const kind of ["api", "components", "framework"])
      if (!Array.isArray(c.features[kind]))
        throw new Error("Missing feature mapping: " + c.id);
  }
  return cases;
}
function suiteDigest() {
  const hash = crypto.createHash("sha256").update(JSON.stringify(loadCases()));
  for (const file of [
    "pages/interactive/index.js",
    "pages/interactive/index.wxml",
    "pages/interactive/index.wxss",
    "pages/interactive/index.json",
    "tools/interactive/driver.mjs",
    "tools/interactive/run.mjs",
    "app.json",
  ]) {
    hash.update(fs.readFileSync(path.join(root, file)));
  }
  for (const file of fs
    .readdirSync(path.join(root, "interactive/assets"))
    .sort())
    hash.update(fs.readFileSync(path.join(root, "interactive/assets", file)));
  hash.update(fs.readFileSync(path.join(root, "fixtures/sample.mp4")));
  return hash.digest("hex");
}
module.exports = { loadCases, suiteDigest };
