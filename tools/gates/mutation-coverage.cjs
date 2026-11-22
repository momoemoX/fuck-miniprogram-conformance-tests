// Mutation-corpus ledger and static validator.
//
//   node tools/gates/mutation-coverage.cjs [--quiet]
//
// Every case in fixtures/reference.js must be accounted for exactly once: either it has
// tools/gates/mutations/<id>.json, or it is listed in research/quality/unmutable.json
// with a reason why no single-file fixture change can flip it. That turns "case has no
// mutation" from a silent gap into a reviewed decision, and it keeps the 283-case
// backfill from drifting as cases are added.
//
// The same pass validates every mutation file with the rules the gate applies at run
// time: file/find/why present, find !== replace, target outside cases/ and tools/, the
// target exists, and the find snippet occurs exactly once.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const mutationsDir = path.join(root, "tools/gates/mutations");
const unmutablePath = path.join(root, "research/quality/unmutable.json");
const quiet = process.argv.includes("--quiet");

const reference = require(path.join(root, "fixtures/reference.js"));
const { PROFILES } = require(path.join(root, "tools/profiles/build.cjs"));
const caseIds = Object.keys(reference);
const problems = [];

const mutationFiles = fs.readdirSync(mutationsDir).filter((name) => name.endsWith(".json"));
const mutated = new Set();
for (const name of mutationFiles) {
  const id = name.replace(/\.json$/, "");
  if (!Object.prototype.hasOwnProperty.call(reference, id)) {
    problems.push(id + ": mutation file has no matching case in fixtures/reference.js");
    continue;
  }
  mutated.add(id);
  let mutation;
  try {
    mutation = JSON.parse(fs.readFileSync(path.join(mutationsDir, name), "utf8"));
  } catch (error) {
    problems.push(id + ": not valid JSON (" + error.message + ")");
    continue;
  }
  const missingField = ["file", "find", "why"].find(
    (field) => typeof mutation[field] !== "string" || !mutation[field],
  );
  if (missingField) {
    problems.push(id + ": field '" + missingField + "' must be a non-empty string");
    continue;
  }
  if (typeof mutation.replace !== "string") {
    problems.push(id + ": field 'replace' must be a string");
    continue;
  }
  if (mutation.find === mutation.replace) {
    problems.push(id + ": find and replace are identical");
    continue;
  }
  const normalized = mutation.file.replace(/\\/g, "/");
  if (normalized.startsWith("cases/") || normalized.startsWith("tools/")) {
    problems.push(id + ": targets test code (" + mutation.file + ")");
    continue;
  }
  const target = path.join(root, mutation.file);
  if (!fs.existsSync(target)) {
    problems.push(id + ": target file " + mutation.file + " does not exist");
    continue;
  }
  // A profile-scoped mutation targets a value the profile rewrites (app.json tabBar.custom),
  // so validate against the same in-memory transformation the profile build applies.
  let content;
  if (mutation.profile && PROFILES[mutation.profile] && normalized === "app.json") {
    const appJson = JSON.parse(fs.readFileSync(target, "utf8"));
    PROFILES[mutation.profile].patch(appJson);
    content = JSON.stringify(appJson, null, 2) + "\n";
  } else {
    content = fs.readFileSync(target, "utf8");
  }
  const occurrences = content.split(mutation.find).length - 1;
  if (occurrences !== 1) {
    problems.push(
      id + ": find snippet occurs " + occurrences + " times in " + mutation.file + " (must be exactly 1)",
    );
  }
}

let unmutable = [];
if (fs.existsSync(unmutablePath)) {
  const registry = JSON.parse(fs.readFileSync(unmutablePath, "utf8"));
  unmutable = registry.cases || [];
}
const unmutableIds = new Set();
for (const entry of unmutable) {
  if (!entry || !entry.id || !entry.reason) {
    problems.push("unmutable.json: every entry needs id and reason");
    continue;
  }
  if (!Object.prototype.hasOwnProperty.call(reference, entry.id)) {
    problems.push(entry.id + ": listed as unmutable but not a case in fixtures/reference.js");
    continue;
  }
  if (unmutableIds.has(entry.id)) problems.push(entry.id + ": listed twice in unmutable.json");
  unmutableIds.add(entry.id);
  if (mutated.has(entry.id)) {
    problems.push(entry.id + ": has both a mutation file and an unmutable entry");
  }
}

const strictIds = require('../../cases/interactive-errors').STRICT_IDS;
const contractLedger = JSON.parse(fs.readFileSync(unmutablePath, 'utf8')).contractCases || [];
const contractIds = new Set();
for (const entry of contractLedger) {
  if (!strictIds.includes(entry.id) || !entry.reason || contractIds.has(entry.id)) {
    problems.push('Invalid or duplicate strict contract ledger entry: ' + entry.id);
  }
  contractIds.add(entry.id);
}
for (const id of strictIds) if (!contractIds.has(id)) problems.push(id + ': strict Web contract has no mutation disposition');

const unaccounted = caseIds.filter((id) => !mutated.has(id) && !unmutableIds.has(id));
for (const id of unaccounted) {
  problems.push(id + ": neither a mutation file nor an unmutable entry");
}

if (problems.length) {
  for (const problem of problems) console.error("mutation-coverage: " + problem);
  console.error(
    "mutation-coverage: " + problems.length + " problem(s) across " + caseIds.length + " cases",
  );
  process.exit(1);
}

const percent = ((mutated.size / caseIds.length) * 100).toFixed(0);
if (!quiet) {
  console.log(
    "Verified " +
      mutationFiles.length +
      " mutation files and " +
      unmutable.length +
      " reviewed unmutable cases: " +
      mutated.size +
      "/" +
      caseIds.length +
      " cases have a mutation (" +
      percent +
      "%), 0 unaccounted; " + contractIds.size + " strict Web contracts separately reviewed.",
  );
}
