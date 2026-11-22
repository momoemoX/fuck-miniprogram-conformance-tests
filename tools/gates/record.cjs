// Merges verified case results from a suite report into the 3.7.12 observation record.
//
//   node tools/gates/record.cjs --report .scratch/run-X.json --ids case.a,case.b [--profile native-tabbar]
//
// Every requested id must exist in the report with status PASS, must not already be
// recorded (existing observations are never overwritten), and its expected/actual pair
// must be JSON that matches (same semantics as tools/reference.cjs). --profile records
// the app configuration the observation came from, so a case that only runs in a derived
// project copy (tools/profiles/build.cjs) carries that provenance with its baseline.
// On success the observations file is rewritten and fixtures/reference.js regenerated.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..", "..");
const observationsPath = path.join(root, "fixtures/devtools-3.7.12-observations.json");
const referenceScript = path.join(root, "tools/reference.cjs");

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
}

function fail(message) {
  console.error("record: " + message);
  process.exit(1);
}

// Same comparison rules as tools/reference.cjs and cases/report.js: arrays keep order,
// objects must have exactly the same key sets.
function matches(actual, expected) {
  if (actual === expected) return true;
  if (
    actual === null ||
    expected === null ||
    typeof actual !== "object" ||
    typeof expected !== "object"
  )
    return false;
  if (Array.isArray(actual) !== Array.isArray(expected)) return false;
  if (Array.isArray(expected) && actual.length !== expected.length) return false;
  const keys = Object.keys(expected);
  return (
    keys.length === Object.keys(actual).length &&
    keys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(actual, key) && matches(actual[key], expected[key]),
    )
  );
}

const reportPath = option("report", null);
const idsOption = option("ids", null);
if (!reportPath) fail("pass --report <run report JSON>");
const wanted = idsOption
  ? String(idsOption)
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
  : null;
if (!wanted || !wanted.length) fail("pass --ids case.a,case.b (at least one id)");
const profile = option("profile", null);

const report = JSON.parse(fs.readFileSync(path.resolve(reportPath), "utf8"));
const results = report && report.report && report.report.results;
if (!Array.isArray(results)) fail(reportPath + " has no report.results array");
if (report.report.interrupted) fail(reportPath + " is from an interrupted run; refusing to record");

const byId = new Map();
for (const entry of results) if (entry && entry.id) byId.set(entry.id, entry);

const errors = [];
const accepted = [];
for (const id of wanted) {
  const entry = byId.get(id);
  if (!entry) {
    errors.push(id + ": not found in report");
    continue;
  }
  if (entry.status !== "PASS") {
    errors.push(id + ": status is " + entry.status + ", only PASS results are recorded");
    continue;
  }
  try {
    const expected = JSON.parse(entry.expected);
    const actual = JSON.parse(entry.actual);
    if (!matches(actual, expected)) {
      errors.push(id + ": expected (" + entry.expected + ") !== actual (" + entry.actual + ")");
      continue;
    }
    accepted.push({
      id,
      status: "PASS",
      expected: JSON.stringify(expected),
      actual: JSON.stringify(actual),
      ...(profile && profile !== true ? { profile: String(profile) } : {}),
    });
  } catch (error) {
    errors.push(id + ": expected/actual are not JSON (" + error.message + ")");
  }
}
if (errors.length) {
  for (const error of errors) console.error("record: rejected " + error);
  process.exit(1);
}

const observations = JSON.parse(fs.readFileSync(observationsPath, "utf8"));
if ((observations.sdkVersion || "3.7.12") !== (report.sdk || "3.7.12")) {
  fail(
    "report sdk " + report.sdk + " does not match observations sdkVersion " + observations.sdkVersion,
  );
}
const existing = new Map(observations.results.map((entry) => [entry.id, entry]));
const conflicts = accepted.filter((entry) => existing.has(entry.id));
if (conflicts.length) {
  for (const entry of conflicts) {
    console.error("record: refusing to overwrite existing observation for " + entry.id);
  }
  process.exit(1);
}

const before = observations.results.length;
observations.results.push(...accepted);
fs.writeFileSync(observationsPath, JSON.stringify(observations, null, 2) + "\n");
console.log(
  "record: appended " +
    accepted.length +
    " observation(s) (" +
    before +
    " -> " +
    observations.results.length +
    "): " +
    accepted.map((entry) => entry.id).join(", "),
);

const reference = spawnSync(process.execPath, [referenceScript], { stdio: "inherit" });
process.exit(reference.status);
