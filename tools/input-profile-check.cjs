// Offline check that the interactive profile in pages/input/index.js still matches the
// values re-observed on the 3.7.12 simulator (fixtures/input-profile-3.7.12.json).
//
//   node tools/input-profile-check.cjs
//
// The page cannot be required (it calls Page()), so the expectation table is sliced out
// of the source and evaluated as a literal. Every observed id must be present with the
// same value, and every manual id must still be listed in the table, so a dropped or
// stale check shows up in CI instead of only when somebody opens the page.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const pagePath = path.join(root, "pages/input/index.js");
const evidencePath = path.join(root, "fixtures/input-profile-3.7.12.json");

function canonical(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  return (
    "{" +
    Object.keys(value)
      .sort()
      .map((key) => JSON.stringify(key) + ":" + canonical(value[key]))
      .join(",") +
    "}"
  );
}

function readExpected() {
  const source = fs.readFileSync(pagePath, "utf8");
  const marker = "const expected = {";
  const start = source.indexOf(marker);
  if (start === -1) throw new Error("pages/input/index.js has no 'const expected = {' table");
  const end = source.indexOf("\n};", start);
  if (end === -1) throw new Error("the expected table in pages/input/index.js is not closed by '};'");
  const literal = source.slice(start + "const expected = ".length, end + 2);
  return new Function("return " + literal)();
}

const expected = readExpected();
const evidence = JSON.parse(fs.readFileSync(evidencePath, "utf8"));
const observed = evidence.observed || {};
const manual = evidence.manual || {};
const problems = [];

for (const [id, value] of Object.entries(observed)) {
  if (!Object.prototype.hasOwnProperty.call(expected, id)) {
    problems.push(id + ": re-observed on " + evidence.sdk + " but missing from the page's expected table");
    continue;
  }
  if (canonical(expected[id]) !== canonical(value)) {
    problems.push(
      id + ": page expects " + canonical(expected[id]) + " but " + evidence.sdk + " produced " + canonical(value),
    );
  }
}
for (const id of Object.keys(manual)) {
  if (!Object.prototype.hasOwnProperty.call(expected, id)) {
    problems.push(id + ": listed as manual but missing from the page's expected table");
  }
}
const known = new Set([...Object.keys(observed), ...Object.keys(manual)]);
for (const id of Object.keys(expected)) {
  if (!known.has(id)) problems.push(id + ": expected by the page but neither observed nor listed as manual");
}

if (problems.length) {
  for (const problem of problems) console.error("input-profile: " + problem);
  process.exit(1);
}
console.log(
  "Verified pages/input/index.js against " +
    Object.keys(observed).length +
    " re-observed and " +
    Object.keys(manual).length +
    " manual checks (" +
    evidence.sdk +
    ", " +
    evidence.recordedAt +
    ").",
);
