// Acceptance gate for new cases.
//
//   node tools/gates/verify.cjs --ids case.a,case.b [--fixtures] [--mutation-only]
//                               [--batch] [--appid <appid>] [--skip-mutation]
//                               [--profile native-tabbar]
//
// For every id it checks:
//   1. Stability      three runs of run.cjs produce identical per-id results, all PASS.
//   2. Order safety   the third run prepends an extra existing case (component.instance-
//                     data, the first suite case) so the targets run in a changed
//                     context; results must stay identical.
//   3. Mutation       tools/gates/mutations/<id>.json is applied to a temporary project
//                     copy (never the checkout) and the suite is rerun for
//                     <sentinel>,<id>: the case must FAIL while the sentinel still
//                     passes, proving the mutation targets the behaviour under test
//                     without breaking the app.
//   4. Mapping        the id is claimed by a fixtures/spec-matrix.json clause that has
//                     non-empty sources.
//   5. Mutation file  has file/find/replace/why, find occurs exactly once in the target
//                     file, and the target file is a fixture/config, not test code
//                     (cases/ and tools/ are rejected).
//
// --mutation-only skips steps 1-2 (used by the mutation census over existing cases).
// --batch (only with --mutation-only) exists because a census over ~100 ids would
// launch the simulator once per id and take hours: it applies EVERY id's mutation into
// ONE temporary project copy and runs all ids plus the sentinel in a single simulator
// run. Verdict semantics for batch runs:
//   weak         the id still PASSes with all mutations applied, so its own mutation
//                changed nothing — definitively a weak case.
//   caught       the id FAILs under batch. Note a batch FAIL may in principle be
//                cross-contamination from another id's mutation; per-id isolation is
//                available by re-running the id without --batch (default mode).
//   inconclusive the mutation could not be applied, the batch run errored or was
//                interrupted, the sentinel did not pass, or the id is missing from the
//                results — nothing can be concluded for those ids.
// Every run reuses tools/devtools/run.cjs unchanged; mutated copies are handed to it
// through --project-root. Conclusions are written to .scratch/verify-<timestamp>.json,
// one entry per id, and the process exits non-zero when any id fails the gate (batch
// mode exits non-zero only when ids are inconclusive — weak/caught are census results).
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { spawn, spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..", "..");
const runScript = path.join(root, "tools/devtools/run.cjs");
const matrixPath = path.join(root, "fixtures/spec-matrix.json");
const mutationsDir = path.join(root, "tools/gates/mutations");
// A stable logic-layer case that every mutation run keeps as a canary: if it stops
// passing, the mutation broke the app instead of the behaviour under test.
const SENTINEL = "component.instance-data";

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
}

function fail(message) {
  console.error("verify: " + message);
  process.exit(1);
}

const idsOption = option("ids", null);
const wanted = idsOption
  ? String(idsOption)
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
  : null;
if (!wanted || !wanted.length) fail("pass --ids case.a,case.b (at least one id)");
const useFixtures = Boolean(option("fixtures", false));
const mutationOnly = Boolean(option("mutation-only", false));
const skipMutation = Boolean(option("skip-mutation", false));
const batch = Boolean(option("batch", false));
if (batch && !mutationOnly) fail("--batch is only meaningful together with --mutation-only");
if (batch && skipMutation) fail("--batch cannot be combined with --skip-mutation");

// Profile cases run against a derived app configuration (see tools/profiles/build.cjs).
// The profile copy replaces the checkout as the base for the baseline runs, for the
// mutation copies and for the static "snippet occurs once" check, so a mutation may
// target a value the profile rewrites (app.json tabBar.custom) without being present in
// the checkout in that form.
const profile = option("profile", null);
if (profile === true) fail("pass a profile name to --profile");
const profileRoot = profile
  ? require("../profiles/build.cjs").build(String(profile))
  : null;
const baseRoot = profileRoot || root;

let appid = option("appid", null);
if (!appid || appid === true) {
  const appidPath = path.join(root, ".scratch/appid");
  if (fs.existsSync(appidPath)) {
    appid = fs.readFileSync(appidPath, "utf8").trim();
  }
}
if (!appid) fail("no AppID: pass --appid or put it in .scratch/appid");

// ---------------------------------------------------------------------------
// Static checks (mapping, sources, mutation file shape) — before any simulator run
// ---------------------------------------------------------------------------

const matrix = JSON.parse(fs.readFileSync(matrixPath, "utf8"));
const clauseFor = new Map();
for (const domain of matrix.domains) {
  for (const clause of domain.clauses) {
    for (const id of clause.cases || []) clauseFor.set(id, clause);
    for (const prefix of clause.casePrefixes || []) clauseFor.set("prefix:" + prefix, clause);
  }
}
function mappedClause(id) {
  if (clauseFor.has(id)) return clauseFor.get(id);
  for (const [key, clause] of clauseFor) {
    if (key.startsWith("prefix:") && id.startsWith(key.slice(7))) return clause;
  }
  return null;
}

function loadMutation(id) {
  const mutationPath = path.join(mutationsDir, id + ".json");
  if (!fs.existsSync(mutationPath)) return { error: "missing mutation file " + mutationPath };
  let mutation;
  try {
    mutation = JSON.parse(fs.readFileSync(mutationPath, "utf8"));
  } catch (error) {
    return { error: "mutation file is not valid JSON (" + error.message + ")" };
  }
  for (const field of ["file", "find", "why"]) {
    if (typeof mutation[field] !== "string" || !mutation[field]) {
      return { error: "mutation field '" + field + "' must be a non-empty string" };
    }
  }
  // An empty replacement is a legitimate deletion mutation.
  if (typeof mutation.replace !== "string") {
    return { error: "mutation field 'replace' must be a string" };
  }
  if (mutation.find === mutation.replace) return { error: "find and replace are identical" };
  const normalized = mutation.file.replace(/\\/g, "/");
  if (normalized.startsWith("cases/") || normalized.startsWith("tools/")) {
    return { error: "mutation targets test code (" + mutation.file + "); it must change a fixture or config" };
  }
  const target = path.join(baseRoot, mutation.file);
  if (!fs.existsSync(target)) return { error: "mutation target file " + mutation.file + " does not exist" };
  const content = fs.readFileSync(target, "utf8");
  const occurrences = content.split(mutation.find).length - 1;
  if (occurrences !== 1) {
    return {
      error:
        "mutation find snippet occurs " + occurrences + " times in " + mutation.file + " (must be exactly 1)",
    };
  }
  return { mutation };
}

const staticProblems = [];
for (const id of wanted) {
  const clause = mappedClause(id);
  if (!clause) staticProblems.push(id + ": not mapped to any spec-matrix clause");
  else if (!Array.isArray(clause.sources) || !clause.sources.length) {
    staticProblems.push(id + ": clause " + clause.id + " has no sources");
  }
  if (!skipMutation) {
    const loaded = loadMutation(id);
    if (loaded.error) staticProblems.push(id + ": " + loaded.error);
  }
}
if (staticProblems.length) {
  for (const problem of staticProblems) console.error("verify: static check failed — " + problem);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Fixture servers (only started when --fixtures and the port is free)
// ---------------------------------------------------------------------------

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port, timeout: 500 });
    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

const spawnedServers = [];
async function ensureFixtureServers() {
  if (!useFixtures) return;
  if (!(await portOpen(8123))) {
    spawnedServers.push(spawn(process.execPath, ["tools/http-fixture.mjs"], { cwd: root, stdio: "ignore" }));
  }
  if (!(await portOpen(8124))) {
    spawnedServers.push(spawn(process.execPath, ["tools/socket/echo.cjs"], { cwd: root, stdio: "ignore" }));
  }
  for (let i = 0; i < 40; i += 1) {
    if ((await portOpen(8123)) && (await portOpen(8124))) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  fail("fixture servers did not come up on 127.0.0.1:8123/8124");
}

function stopFixtureServers() {
  for (const child of spawnedServers) {
    try {
      child.kill();
    } catch {
      /* already gone */
    }
  }
}

// ---------------------------------------------------------------------------
// Suite runs (always through tools/devtools/run.cjs, unchanged)
// ---------------------------------------------------------------------------

let runCounter = 0;
function runSuite({ ids, projectRoot, label, timeoutMs }) {
  runCounter += 1;
  const out = path.join(root, ".scratch", "verify-run-" + Date.now() + "-" + runCounter + ".json");
  const args = [runScript, "--appid", appid, "--out", out, "--ids", ids.join(",")];
  if (useFixtures) args.push("--fixtures");
  if (projectRoot) args.push("--project-root", projectRoot);
  // --profile only tags suite-config here: the project copy named by --project-root was
  // already built from the profile, and a mutation run must keep running that copy.
  if (profile) args.push("--profile", String(profile));
  console.log("verify: run " + runCounter + " (" + label + "): " + ids.join(","));
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    timeout: timeoutMs || 30 * 60 * 1000,
    maxBuffer: 128 * 1024 * 1024,
  });
  if (result.error) return { error: "run.cjs failed to start (" + result.error.message + ")" };
  if (!fs.existsSync(out)) {
    const stderr = String(result.stderr || "").split("\n").slice(-6).join("\n");
    return { error: "run.cjs produced no report (exit " + result.status + "): " + stderr };
  }
  const report = JSON.parse(fs.readFileSync(out, "utf8"));
  const results = new Map();
  for (const entry of report.report.results || []) results.set(entry.id, entry);
  return { report, results, interrupted: Boolean(report.report.interrupted), file: out };
}

function triple(entry) {
  return entry ? [entry.status, entry.expected, entry.actual].join("\u0000") : "missing";
}

function perIdDiffs(runs, ids) {
  const diffs = [];
  for (const id of ids) {
    const first = triple(runs[0].results.get(id));
    if (first === "missing") {
      diffs.push(id + ": missing from run 1 results");
      continue;
    }
    for (let i = 1; i < runs.length; i += 1) {
      if (triple(runs[i].results.get(id)) !== first) {
        diffs.push(id + ": run " + (i + 1) + " differs from run 1");
        break;
      }
    }
  }
  return diffs;
}

function makeTempProject() {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "mp-gate-mutated-"));
  fs.cpSync(baseRoot, project, {
    recursive: true,
    filter: (source) => !/[\\/](\.git|node_modules|\.scratch)$/.test(source),
  });
  return project;
}

function applyMutation(project, mutation) {
  const target = path.join(project, mutation.file);
  const content = fs.readFileSync(target, "utf8");
  if (content.split(mutation.find).length - 1 !== 1) {
    throw new Error("find snippet not unique in mutated copy of " + mutation.file);
  }
  fs.writeFileSync(target, content.replace(mutation.find, mutation.replace));
}

// ---------------------------------------------------------------------------
// Gate
// ---------------------------------------------------------------------------

async function main() {
  // Fresh worktree checkouts have no .scratch directory yet; every report path below
  // lives under it, so create it before any run or write.
  fs.mkdirSync(path.join(root, ".scratch"), { recursive: true });
  await ensureFixtureServers();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(root, ".scratch", "verify-" + stamp + ".json");
  const verdicts = wanted.map((id) => ({ id }));
  let ok = true;

  if (!mutationOnly) {
    const run1 = runSuite({ ids: wanted, label: "stability 1/2", projectRoot: profileRoot });
    if (run1.error) fail(run1.error);
    const run2 = runSuite({ ids: wanted, label: "stability 2/2", projectRoot: profileRoot });
    if (run2.error) fail(run2.error);
    const run3 = runSuite({
      ids: [SENTINEL, ...wanted],
      label: "order shuffled (+" + SENTINEL + ")",
      projectRoot: profileRoot,
    });
    if (run3.error) fail(run3.error);
    for (const run of [run1, run2, run3]) {
      if (run.interrupted) fail("suite run was interrupted (" + run.file + "); fix stability first");
    }
    const stabilityDiffs = perIdDiffs([run1, run2], wanted);
    const orderDiffs = perIdDiffs([run1, run3], wanted);
    if (stabilityDiffs.length) ok = false;
    if (orderDiffs.length) ok = false;
    for (const diff of [...stabilityDiffs, ...orderDiffs]) console.error("verify: " + diff);
    for (const entry of verdicts) {
      const baseline = run1.results.get(entry.id);
      entry.stable = !stabilityDiffs.some((diff) => diff.startsWith(entry.id + ":"));
      entry.orderSafe = !orderDiffs.some((diff) => diff.startsWith(entry.id + ":"));
      entry.baselinePass = Boolean(baseline && baseline.status === "PASS");
      entry.baselineActual = baseline ? baseline.actual : null;
      if (!entry.stable || !entry.orderSafe || !entry.baselinePass) ok = false;
    }
  }

  if (!skipMutation) {
    if (batch) {
      // Apply every id's mutation into ONE temporary project copy, then observe all
      // ids plus the sentinel in a single simulator run. A PASS under batch proves the
      // id's mutation changed nothing (weak case); a FAIL only means "catches under
      // batch" and may in principle be cross-contamination — default mode isolates.
      const project = makeTempProject();
      const applied = new Map();
      let mutated;
      try {
        for (const entry of verdicts) {
          const { mutation, error } = loadMutation(entry.id);
          if (error) {
            applied.set(entry.id, error);
            continue;
          }
          try {
            applyMutation(project, mutation);
            applied.set(entry.id, null);
          } catch (error) {
            applied.set(entry.id, error.message);
          }
        }
        mutated = runSuite({
          ids: [SENTINEL, ...wanted],
          projectRoot: project,
          label: "batch mutation (" + verdicts.length + " ids)",
          timeoutMs: 60 * 60 * 1000,
        });
      } finally {
        fs.rmSync(project, { recursive: true, force: true });
      }
      const sentinelEntry = mutated && mutated.results ? mutated.results.get(SENTINEL) : null;
      const sentinelPass = Boolean(
        mutated && !mutated.error && !mutated.interrupted && sentinelEntry && sentinelEntry.status === "PASS",
      );
      for (const entry of verdicts) {
        const { mutation } = loadMutation(entry.id);
        const targetEntry = mutated && mutated.results ? mutated.results.get(entry.id) : null;
        entry.batch = {
          applied: applied.get(entry.id) === null,
          sentinel: sentinelEntry ? sentinelEntry.status : "missing",
          target: targetEntry ? targetEntry.status : "missing",
          why: mutation.why || null,
        };
        if (applied.get(entry.id) !== null) {
          entry.batch.verdict = "inconclusive";
          entry.batch.error = "mutation could not be applied: " + applied.get(entry.id);
        } else if (mutated && mutated.error) {
          entry.batch.verdict = "inconclusive";
          entry.batch.error = "batch run failed: " + mutated.error;
        } else if (mutated && mutated.interrupted) {
          entry.batch.verdict = "inconclusive";
          entry.batch.error = "batch run was interrupted (" + mutated.file + ")";
        } else if (!sentinelPass) {
          entry.batch.verdict = "inconclusive";
          entry.batch.error = "sentinel did not pass under batch; app-level breakage suspected";
        } else if (!targetEntry) {
          entry.batch.verdict = "inconclusive";
          entry.batch.error = "id missing from batch run results";
        } else {
          entry.batch.verdict = targetEntry.status === "PASS" ? "weak" : "caught";
        }
        entry.verdict = entry.batch.verdict;
        if (entry.batch.verdict === "inconclusive") {
          ok = false;
          console.error("verify: " + entry.id + " batch INCONCLUSIVE — " + entry.batch.error);
        } else {
          console.log(
            "verify: " +
              entry.id +
              " batch " +
              entry.batch.verdict.toUpperCase() +
              (entry.batch.verdict === "weak"
                ? " (PASS under batch: its mutation changed nothing)"
                : " (FAIL under batch: catches; may be cross-contamination, per-id isolation via default mode)"),
          );
        }
      }
    } else {
      for (const entry of verdicts) {
      const { mutation } = loadMutation(entry.id);
      const sentinelId = entry.id === SENTINEL ? "app.instance" : SENTINEL;
      const project = makeTempProject();
      let mutated;
      try {
        applyMutation(project, mutation);
        mutated = runSuite({ ids: [sentinelId, entry.id], projectRoot: project, label: "mutation" });
      } catch (error) {
        mutated = { error: error.message };
      } finally {
        fs.rmSync(project, { recursive: true, force: true });
      }
      if (mutated.error) {
        entry.mutation = { ok: false, error: mutated.error, why: mutation.why };
        console.error("verify: " + entry.id + " mutation run failed: " + mutated.error);
      } else if (mutated.interrupted) {
        entry.mutation = { ok: false, error: "mutated run was interrupted", why: mutation.why };
        console.error("verify: " + entry.id + " mutated run was interrupted");
      } else {
        const sentinelEntry = mutated.results.get(sentinelId);
        const targetEntry = mutated.results.get(entry.id);
        const sentinelPass = Boolean(sentinelEntry && sentinelEntry.status === "PASS");
        const targetFail = Boolean(targetEntry && targetEntry.status === "FAIL");
        entry.mutation = {
          ok: sentinelPass && targetFail,
          sentinel: sentinelEntry ? sentinelEntry.status : "missing",
          target: targetEntry ? targetEntry.status : "missing",
          mutatedActual: targetEntry ? targetEntry.actual : null,
          why: mutation.why,
        };
        console.error(
          "verify: " +
            entry.id +
            " mutation " +
            (sentinelPass && targetFail
              ? "caught (case FAILs, sentinel unaffected)"
              : "NOT caught (sentinel " +
                (sentinelEntry ? sentinelEntry.status : "missing") +
                ", target " +
                (targetEntry ? targetEntry.status : "missing") +
                ")"),
        );
      }
      if (!entry.mutation || !entry.mutation.ok) ok = false;
      }
    }
  }

  if (!batch) {
    for (const entry of verdicts) {
      const clause = mappedClause(entry.id);
      entry.matrixClause = clause ? clause.id : null;
      entry.hasSources = Boolean(clause && Array.isArray(clause.sources) && clause.sources.length);
      const staticOk = Boolean(clause && entry.hasSources);
      if (!staticOk) console.error("verify: " + entry.id + " is not mapped to a clause with sources");
      const stableOk = mutationOnly ? true : entry.stable && entry.orderSafe && entry.baselinePass;
      const mutationOk = skipMutation ? true : Boolean(entry.mutation && entry.mutation.ok);
      entry.verdict = staticOk && stableOk && mutationOk ? "pass" : "fail";
      if (entry.verdict !== "pass") ok = false;
    }
  }

  const summary = {
    timestamp: new Date().toISOString(),
    ids: wanted,
    mutationOnly,
    batch,
    ok,
    verdicts,
  };
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + "\n");
  if (batch) {
    const weak = verdicts.filter((entry) => entry.verdict === "weak");
    const caught = verdicts.filter((entry) => entry.verdict === "caught");
    const inconclusive = verdicts.filter((entry) => entry.verdict === "inconclusive");
    console.log(
      "verify: batch census " +
        weak.length +
        " weak, " +
        caught.length +
        " caught, " +
        inconclusive.length +
        " inconclusive -> " +
        outPath +
        " (batch FAILs may be cross-contamination; per-id isolation available without --batch)",
    );
  } else {
    console.log(
      "verify: " +
        verdicts.filter((entry) => entry.verdict === "pass").length +
        "/" +
        verdicts.length +
        " ids passed the gate -> " +
        outPath,
    );
  }
  stopFixtureServers();
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  stopFixtureServers();
  fail(error && error.stack ? error.stack : String(error));
});
