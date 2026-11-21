// Compares two recorded corpus trajectories.
//
//   node tools/corpus/compare.cjs --baseline <dir> --candidate <dir> [--out report.json]
//                                 [--exclude path1,path2] [--max-paths 200]
//                                 [--shot-ratio 0.01] [--shot-blocks 0]
//
// Each directory holds a trace as recorded by tools/corpus/record.cjs: trace.json plus
// startup.png and step-NNN.png. The comparison reports page-stack diffs, page-data
// diffs (recursive, differing dot paths up to --max-paths), wx.* call sequence diffs
// (name + arguments), evaluate results, waitUntil outcomes, step errors, and screenshot
// diffs. Screenshot pixels go through the tools/visual comparator (readPlain +
// compare): differing share of drawn pixels must stay within --shot-ratio and 4x4
// local defect blocks within --shot-blocks. Two runs of the same script on the same
// simulator should be byte-identical apart from recorded nondeterminism.
//
// Exclusions hide known-nondeterministic fields such as timestamps or random values.
// A pattern is a dot path relative to the trace root ("steps.3.data.timestamp",
// "startup.data.ts"), matches its whole subtree, and "*" matches one segment
// ("steps.*.data.nonce"). Patterns from --exclude are combined with the `exclusions`
// declared inside both traces.
//
// Exit codes: 0 identical (beyond exclusions), 1 differences, 2 usage or unreadable
// input. The report (with --out) lists every remaining diff path plus everything the
// exclusions removed.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const BRIEF_LIMIT = 160;
const DEFAULT_MAX_PATHS = 200;
const DEFAULT_SHOT_RATIO = 0.01;
const DEFAULT_SHOT_BLOCKS = 0;

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
}

const USAGE =
  "usage: node tools/corpus/compare.cjs --baseline <dir> --candidate <dir> [--out report.json]\n" +
  "                                     [--exclude path1,path2] [--max-paths 200]\n" +
  "                                     [--shot-ratio 0.01] [--shot-blocks 0]";

function fail(message) {
  console.error("compare: " + message);
  process.exitCode = 2;
}

function brief(value) {
  const text = JSON.stringify(value === undefined ? null : value);
  if (text === undefined) return "undefined";
  return text.length <= BRIEF_LIMIT ? text : text.slice(0, BRIEF_LIMIT) + "...";
}

function kindOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "object") return "object";
  return "value";
}

function valuesEqual(a, b) {
  if (a === b) return true;
  return typeof a === "number" && typeof b === "number" && Number.isNaN(a) && Number.isNaN(b);
}

function joinPath(base, key) {
  return base ? base + "." + key : String(key);
}

// Recursive structural comparison collecting every differing path, including added and
// removed keys and array length changes. Stops collecting once `cap` entries are held.
function diffPaths(a, b, base, out, cap) {
  if (out.length >= cap) return;
  const typeA = kindOf(a);
  const typeB = kindOf(b);
  if (typeA !== typeB) {
    out.push({ path: base || "<root>", kind: "type", baseline: brief(a), candidate: brief(b) });
    return;
  }
  if (typeA === "object") {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of [...keys].sort()) {
      if (out.length >= cap) return;
      if (!(key in a)) out.push({ path: joinPath(base, key), kind: "added", baseline: null, candidate: brief(b[key]) });
      else if (!(key in b)) out.push({ path: joinPath(base, key), kind: "removed", baseline: brief(a[key]), candidate: null });
      else diffPaths(a[key], b[key], joinPath(base, key), out, cap);
    }
    return;
  }
  if (typeA === "array") {
    if (a.length !== b.length) {
      out.push({ path: base || "<root>", kind: "length", baseline: a.length, candidate: b.length });
    }
    const shared = Math.min(a.length, b.length);
    for (let index = 0; index < shared; index++) {
      if (out.length >= cap) return;
      diffPaths(a[index], b[index], joinPath(base, index), out, cap);
    }
    return;
  }
  if (!valuesEqual(a, b)) {
    out.push({ path: base || "<root>", kind: "changed", baseline: brief(a), candidate: brief(b) });
  }
}

function parsePatterns(rawList, warnings) {
  const patterns = [];
  for (const raw of rawList) {
    const text = String(raw).trim();
    if (!text) continue;
    const segments = text.split(".").map((segment) => segment.trim()).filter((segment) => segment.length);
    if (!segments.length) {
      warnings.push("ignored empty exclusion pattern");
      continue;
    }
    patterns.push({ raw: text, segments });
  }
  return patterns;
}

function isExcluded(segments, patterns) {
  return patterns.some((pattern) =>
    pattern.segments.length <= segments.length &&
    pattern.segments.every((segment, index) => segment === "*" || segment === segments[index]),
  );
}

let visualLib = null;
function loadVisual() {
  if (!visualLib) visualLib = require("../visual/lib.cjs");
  return visualLib;
}

// Screenshot comparison through the visual comparator. Missing files or unreadable
// images are reported, not fatal: the trace contents still compare.
function compareScreenshots(baselineDir, candidateDir, baselineName, candidateName, limits) {
  if (baselineName === candidateName && baselineName === null) return { status: "same" };
  const baselineFile = baselineName && path.join(baselineDir, baselineName);
  const candidateFile = candidateName && path.join(candidateDir, candidateName);
  if (!baselineFile || !candidateFile || !fs.existsSync(baselineFile) || !fs.existsSync(candidateFile)) {
    return { status: "missing", baseline: baselineName || null, candidate: candidateName || null };
  }
  let lib;
  try {
    lib = loadVisual();
  } catch (error) {
    return { status: "error", reason: "visual comparator unavailable: " + String((error && error.message) || error) };
  }
  try {
    const result = lib.compare(lib.readPlain(baselineFile), lib.readPlain(candidateFile));
    const passed = result.ratio <= limits.ratio && result.blocks <= limits.blocks;
    return {
      status: passed ? "same" : "diff",
      ratio: Number(result.ratio.toFixed(4)),
      mismatched: result.mismatched,
      drawn: result.drawn,
      blocks: result.blocks,
      missing: result.missing,
    };
  } catch (error) {
    return { status: "error", reason: String((error && error.message) || error) };
  }
}

// Compares one recorded state (a step entry or the startup entry) under `prefix`.
// Returns the step's screenshot comparison result (or null).
function compareState(prefix, baseline, candidate, baselineDir, candidateDir, out, cap, limits) {
  diffPaths(baseline.pageStack, candidate.pageStack, joinPath(prefix, "pageStack"), out, cap);
  diffPaths(baseline.data, candidate.data, joinPath(prefix, "data"), out, cap);
  diffPaths(baseline.wxCalls, candidate.wxCalls, joinPath(prefix, "wxCalls"), out, cap);
  diffPaths(baseline.error === undefined ? null : baseline.error, candidate.error === undefined ? null : candidate.error, joinPath(prefix, "error"), out, cap);
  return compareScreenshots(baselineDir, candidateDir, baseline.screenshot || null, candidate.screenshot || null, limits);
}

function loadTrace(dir, label) {
  const tracePath = path.join(dir, "trace.json");
  if (!fs.existsSync(tracePath)) {
    fail(label + " trace not found: " + tracePath);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(tracePath, "utf8"));
  } catch (error) {
    fail(label + " trace does not parse: " + tracePath + " (" + error.message + ")");
    return null;
  }
}

function main() {
  if (Boolean(option("help", false))) {
    console.log(USAGE);
    return 0;
  }
  const baselineDir = option("baseline", null);
  const candidateDir = option("candidate", null);
  if (!baselineDir || !candidateDir || baselineDir === true || candidateDir === true) {
    fail("pass --baseline <dir> and --candidate <dir>\n" + USAGE);
    return 2;
  }
  const outPath = option("out", null);
  const maxPaths = Math.max(1, Number(option("max-paths", DEFAULT_MAX_PATHS)) || DEFAULT_MAX_PATHS);
  const limits = {
    ratio: option("shot-ratio", DEFAULT_SHOT_RATIO) === true ? DEFAULT_SHOT_RATIO : Number(option("shot-ratio", DEFAULT_SHOT_RATIO)),
    blocks: option("shot-blocks", DEFAULT_SHOT_BLOCKS) === true ? DEFAULT_SHOT_BLOCKS : Number(option("shot-blocks", DEFAULT_SHOT_BLOCKS)),
  };
  if (!Number.isFinite(limits.ratio) || limits.ratio < 0 || limits.ratio > 1) {
    fail("--shot-ratio must be a number in [0, 1]");
    return 2;
  }
  if (!Number.isFinite(limits.blocks) || limits.blocks < 0) {
    fail("--shot-blocks must be a non-negative number");
    return 2;
  }
  const baselineTrace = loadTrace(path.resolve(baselineDir), "baseline");
  const candidateTrace = loadTrace(path.resolve(candidateDir), "candidate");
  if (!baselineTrace || !candidateTrace) return 2;

  const warnings = [];
  const excludeArg = option("exclude", "");
  const rawPatterns = [];
  if (excludeArg && excludeArg !== true) rawPatterns.push(...String(excludeArg).split(","));
  for (const [label, trace] of [["baseline", baselineTrace], ["candidate", candidateTrace]]) {
    if (Array.isArray(trace.exclusions)) rawPatterns.push(...trace.exclusions);
    else warnings.push(label + " trace has no exclusions array");
  }
  const patterns = parsePatterns(rawPatterns, warnings);

  const diffs = [];
  const cap = maxPaths;
  const stepInfos = [];
  const baselineSteps = Array.isArray(baselineTrace.steps) ? baselineTrace.steps : [];
  const candidateSteps = Array.isArray(candidateTrace.steps) ? candidateTrace.steps : [];

  // Trace metadata (recordedAt and per-step screenshots aside, everything here must
  // match between two runs of the same script).
  for (const field of ["version", "app", "libVersion", "wxProxy", "sdk"]) {
    diffPaths(baselineTrace[field], candidateTrace[field], field, diffs, cap);
  }

  // Startup state, right after launch.
  const startupResult = compareState(
    "startup",
    baselineTrace.startup || {},
    candidateTrace.startup || {},
    path.resolve(baselineDir),
    path.resolve(candidateDir),
    diffs,
    cap,
    limits,
  );
  if (startupResult && startupResult.status !== "same" && diffs.length < cap) {
    diffs.push({ path: "startup.screenshot", kind: startupResult.status === "diff" ? "screenshot" : startupResult.status, baseline: startupResult });
  }

  if (baselineSteps.length !== candidateSteps.length) {
    if (diffs.length < cap) diffs.push({ path: "steps", kind: "length", baseline: baselineSteps.length, candidate: candidateSteps.length });
  }
  const shared = Math.min(baselineSteps.length, candidateSteps.length);
  for (let index = 0; index < shared; index++) {
    const baselineStep = baselineSteps[index];
    const candidateStep = candidateSteps[index];
    const prefix = "steps." + index;
    const before = diffs.length;
    diffPaths(baselineStep.type, candidateStep.type, joinPath(prefix, "type"), diffs, cap);
    diffPaths(baselineStep.args, candidateStep.args, joinPath(prefix, "args"), diffs, cap);
    if (baselineStep.type === "waitUntil" || candidateStep.type === "waitUntil") {
      diffPaths(baselineStep.met === undefined ? null : baselineStep.met, candidateStep.met === undefined ? null : candidateStep.met, joinPath(prefix, "met"), diffs, cap);
    }
    if (baselineStep.type === "evaluate" || candidateStep.type === "evaluate") {
      diffPaths(baselineStep.result === undefined ? null : baselineStep.result, candidateStep.result === undefined ? null : candidateStep.result, joinPath(prefix, "result"), diffs, cap);
    }
    if (baselineStep.type === "note" || candidateStep.type === "note") {
      diffPaths(baselineStep.note === undefined ? null : baselineStep.note, candidateStep.note === undefined ? null : candidateStep.note, joinPath(prefix, "note"), diffs, cap);
    }
    const shot = compareState(
      prefix,
      baselineStep,
      candidateStep,
      path.resolve(baselineDir),
      path.resolve(candidateDir),
      diffs,
      cap,
      limits,
    );
    if (shot && shot.status !== "same" && diffs.length < cap) {
      diffs.push({ path: prefix + ".screenshot", kind: shot.status === "diff" ? "screenshot" : shot.status, baseline: shot });
    }
    const stepDiffs = diffs.slice(before);
    stepInfos.push({
      index,
      type: baselineStep.type === candidateStep.type ? baselineStep.type : "type mismatch",
      verdict: stepDiffs.length ? "diff" : "same",
      diffs: stepDiffs.map((entry) => entry.path),
      screenshot: shot && shot.status !== "same" ? shot : null,
    });
  }

  // Apply exclusions: keep everything they did not match, count what they removed.
  const kept = [];
  const excluded = [];
  for (const entry of diffs) {
    const segments = String(entry.path).split(".");
    if (isExcluded(segments, patterns)) excluded.push(entry);
    else kept.push(entry);
  }

  const verdict = kept.length ? "diff" : "same";
  const report = {
    baseline: path.resolve(baselineDir),
    candidate: path.resolve(candidateDir),
    verdict,
    summary: {
      baselineSteps: baselineSteps.length,
      candidateSteps: candidateSteps.length,
      comparedSteps: shared,
      diffSteps: stepInfos.filter((step) => step.verdict !== "same").length,
      totalDiffs: kept.length,
      excludedDiffs: excluded.length,
      truncated: diffs.length >= cap,
      limits: { shotRatio: limits.ratio, shotBlocks: limits.blocks },
    },
    exclusions: patterns.map((pattern) => pattern.raw),
    diffs: kept,
    excludedDiffs: excluded,
    steps: stepInfos,
  };
  for (const warning of warnings) console.error("compare: warning: " + warning);

  if (outPath) {
    fs.writeFileSync(path.resolve(outPath), JSON.stringify(report, null, 2));
    console.log("compare: report written to " + path.resolve(outPath));
  }
  console.log(
    "compare: " +
      verdict.toUpperCase() +
      " — " +
      kept.length +
      " diff paths across " +
      report.summary.diffSteps +
      "/" +
      shared +
      " steps (excluded " +
      excluded.length +
      (report.summary.truncated ? ", diff list truncated at " + cap : "") +
      ")",
  );
  for (const entry of kept.slice(0, 15)) {
    console.log("  " + entry.kind + " " + entry.path + " baseline=" + brief(entry.baseline) + " candidate=" + brief(entry.candidate));
  }
  if (kept.length > 15) console.log("  ... " + (kept.length - 15) + " more (see --out report)");
  return kept.length ? 1 : 0;
}

if (require.main === module) {
  const code = main();
  process.exitCode = code === undefined ? process.exitCode : code;
} else {
  module.exports = { diffPaths, parsePatterns, isExcluded, compareScreenshots, brief, valuesEqual, kindOf };
}
