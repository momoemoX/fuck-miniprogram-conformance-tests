// Rebuilds research/quality/mutation-census.json from the gate reports under .scratch.
//
// The census answers one question per case: did the case ever fail while its own
// mutation was applied and the sentinel stayed green? Only mutation-only verdicts
// (caught / weak / inconclusive) say anything about that; a full-gate "pass" is a
// different claim and is recorded separately as "gate-pass" so the two never mix.
//
//   node tools/gates/mutation-census.cjs [--hours 24]
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "../..");
const scratch = path.join(root, ".scratch");

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf("--" + name);
  return index === -1 ? fallback : argv[index + 1];
};
// Default 0 keeps every report under .scratch, so the ledger only grows; a positive
// value narrows it to a recent window (useful right after a targeted campaign).
const hours = Number(option("hours", 0));

if (!fs.existsSync(scratch)) {
  console.error("No .scratch directory; run the gate first.");
  process.exit(2);
}

const reference = require(path.join(root, "fixtures/reference.js"));
const known = new Set(Object.keys(reference));
// A case that is registered as structurally unmutable has no mutation file, so a stale
// report that still mentions it must not reappear as a weak verdict.
const unmutableFile = path.join(root, "research/quality/unmutable.json");
const unmutable = new Set(
  fs.existsSync(unmutableFile)
    ? JSON.parse(fs.readFileSync(unmutableFile, "utf8")).cases.map((entry) => entry.id)
    : [],
);
// A weak verdict is allowed only when the case is registered as a negative assertion
// whose outcome no fixture change can flip; anything else is an unregistered gap.
const weakFile = path.join(root, "research/quality/weak-cases.json");
const knownWeak = new Set(
  fs.existsSync(weakFile)
    ? JSON.parse(fs.readFileSync(weakFile, "utf8")).map((entry) => entry.id)
    : [],
);
const latest = new Map();
let scanned = 0;

for (const name of fs.readdirSync(scratch)) {
  if (!/^verify-.*\.json$/.test(name)) continue;
  const file = path.join(scratch, name);
  if (hours > 0 && fs.statSync(file).mtimeMs < Date.now() - hours * 3600 * 1000) continue;
  let report;
  try {
    report = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    continue;
  }
  if (!Array.isArray(report.verdicts)) continue;
  scanned += 1;
  for (const entry of report.verdicts) {
    if (!entry || !entry.id || !known.has(entry.id)) continue;
    if (unmutable.has(entry.id)) continue;
    let label;
    if (report.mutationOnly && entry.batch) {
      // Batch reports already carry a per-case caught/weak/inconclusive verdict.
      label = entry.batch.verdict;
    } else if (report.mutationOnly) {
      // Isolated mutation runs record the outcome under entry.mutation; the top-level
      // verdict is only "pass"/"fail" and says nothing about why.
      if (!entry.mutation) continue;
      if (entry.mutation.error) label = "inconclusive";
      else label = entry.mutation.ok ? "caught" : "weak";
    } else {
      // A full gate passing means baseline, order and mutation all held — a stronger
      // claim than "caught", so it is kept under its own label.
      label = entry.verdict === "pass" ? "gate-pass" : "gate-fail";
    }
    if (!label) continue;
    const stamp = report.timestamp || new Date(fs.statSync(file).mtimeMs).toISOString();
    const previous = latest.get(entry.id);
    // Weak is never overwritten by an older run; the newest verdict wins otherwise.
    if (!previous || stamp >= previous.stamp) {
      latest.set(entry.id, { stamp, label, file: name });
    }
  }
}

const byVerdict = {};
const cases = [];
for (const id of Object.keys(reference)) {
  const entry = latest.get(id);
  if (!entry) continue;
  // A weak verdict on a registered negative assertion is expected, not a gap.
  const label = entry.label === "weak" && knownWeak.has(id) ? "weak-known" : entry.label;
  byVerdict[label] = (byVerdict[label] || 0) + 1;
  cases.push({ id, verdict: label, run: entry.stamp, report: entry.file });
}

const out = {
  generatedAt: new Date().toISOString(),
  windowHours: hours,
  method:
    "Mutation verdicts collected from .scratch/verify-*.json. caught = the case FAILed with its own mutation applied while the sentinel passed; weak = it still passed, so the injection missed the assertion; weak-known = the same, for a case registered in research/quality/weak-cases.json as a negative assertion that no fixture change can flip; inconclusive = the batch could not apply it, the run was interrupted, or the sentinel failed; gate-pass = an isolated full gate (stability + order + mutation) passed for that case.",
  scanned,
  summary: byVerdict,
  cases,
};
fs.writeFileSync(
  path.join(root, "research/quality/mutation-census.json"),
  JSON.stringify(out, null, 2) + "\n",
);

console.log("scanned " + scanned + (hours > 0 ? " reports from the last " + hours + "h" : " reports"));
for (const [label, count] of Object.entries(byVerdict).sort((a, b) => b[1] - a[1])) {
  console.log("  " + String(count).padStart(4) + "  " + label);
}
const weak = cases.filter((entry) => entry.verdict === "weak").map((entry) => entry.id);
if (weak.length) {
  console.error("unregistered weak: " + weak.join(", "));
  process.exitCode = 1;
}
