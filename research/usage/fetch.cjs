// Clones the  usage corpus (research/usage/corpus.json) to .scratch/corpus/<name>
// at the pinned commit. Never committed; re-runnable (skips already-cloned commits).
//
//   node research/usage/fetch.cjs [--force] [--jobs 4] [--only name1,name2] [--full]
//
// Uses partial clone (blob:none) plus a sparse checkout limited to source files so
// asset-heavy repositories (game demos with hundreds of MB of media) cost little.
// --full fetches every blob (images, audio, fonts) for apps used by  recordings,
// whose simulator builds fail when a tabBar icon or page asset is missing.
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

const root = path.resolve(__dirname, "..", "..");
const corpusPath = path.join(root, "research/usage/corpus.json");
const targetRoot = path.join(root, ".scratch/corpus");

const arg = (name, fallback) => {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
};
const force = Boolean(arg("force", false));
const full = Boolean(arg("full", false));
const jobs = Math.max(1, Number(arg("jobs", 4)) || 4);
const only = arg("only", null);
const onlySet = only && only !== true ? new Set(String(only).split(",")) : null;

const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
const repos = corpus.repos.filter((repo) => !onlySet || onlySet.has(repo.name));
fs.mkdirSync(targetRoot, { recursive: true });

// Everything the scanner needs; binary media is deliberately excluded.
const SPARSE_PATTERNS = [
  "*.js",
  "*.ts",
  "*.wxml",
  "*.wxss",
  "*.wxs",
  "*.json",
  "*.vue",
  "*.wpy",
  "*.css",
  "*.less",
  "*.scss",
  "*.styl",
  "*.md",
  "*.html",
];

function run(dir, args, timeout = 600000) {
  return new Promise((resolve) => {
    execFile("git", args, { cwd: dir, timeout, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) =>
      resolve({ error, stdout: String(stdout), stderr: String(stderr) }),
    );
  });
}

function dirName(repo) {
  return repo.name.replace(/\//g, "__");
}

async function cloneRepo(repo) {
  const dir = path.join(targetRoot, dirName(repo));
  const statusPath = path.join(dir, ".clone-status.json");
  const result = { name: repo.name, dir: dirName(repo), commit: repo.commit, state: "skip" };
  if (!force && fs.existsSync(path.join(dir, ".git"))) {
    const head = await run(dir, ["rev-parse", "HEAD"], 20000);
    if (String(head.stdout).trim() === repo.commit) return result;
    result.state = "update";
  } else {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    result.state = "clone";
  }
  // Re-runs hit this path with an existing remote; baseline init then remove/add keeps
  // it idempotent (the remove fails harmlessly on a fresh clone).
  const reset = await run(dir, ["init", "."]);
  if (reset.error) {
    result.state = "fail";
    result.error = String(reset.error.message || reset.error) + " | " + reset.stderr.slice(-400);
    return result;
  }
  await run(dir, ["remote", "remove", "origin"]);
  const steps = [
    ["remote", "add", "origin", repo.url],
    ["config", "core.longpaths", "true"],
  ];
  if (!full) {
    steps.push(["sparse-checkout", "init", "--no-cone"]);
    steps.push(["sparse-checkout", "set", "--no-cone", ...SPARSE_PATTERNS]);
    steps.push(["-c", "protocol.version=2", "fetch", "--depth", "1", "--filter=blob:none", "origin", repo.commit]);
  } else {
    steps.push(["-c", "protocol.version=2", "fetch", "--depth", "1", "origin", repo.commit]);
  }
  steps.push(["checkout", "-f", "FETCH_HEAD"]);
  for (const step of steps) {
    const out = await run(dir, step);
    if (out.error) {
      result.state = "fail";
      result.error = String(out.error.message || out.error) + " | " + out.stderr.slice(-400);
      return result;
    }
  }
  result.state = result.state === "clone" ? "cloned" : "updated";
  return result;
}

async function main() {
  const results = [];
  let cursor = 0;
  async function worker() {
    while (cursor < repos.length) {
      const repo = repos[cursor];
      cursor += 1;
      const result = await cloneRepo(repo);
      results.push(result);
      console.log("fetch: " + result.state + " " + result.name + (result.error ? " — " + result.error.slice(0, 200) : ""));
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, repos.length) }, worker));

  // Post-clone survey: file counts per kind of interest, for the scanner and for
  // verifying each corpus entry really is miniprogram source.
  const survey = [];
  for (const result of results) {
    if (result.state === "fail") {
      survey.push({ name: result.name, state: result.state, error: result.error });
      continue;
    }
    const dir = path.join(targetRoot, result.dir);
    const counts = { js: 0, wxml: 0, wxss: 0, wxs: 0, json: 0, vue: 0, wpy: 0, appJson: 0 };
    const walk = (entry) => {
      const stat = fs.statSync(entry);
      if (stat.isDirectory()) {
        if ([".git", "node_modules", "dist", "unpackage"].includes(path.basename(entry))) return;
        for (const child of fs.readdirSync(entry)) walk(path.join(entry, child));
        return;
      }
      const ext = path.extname(entry).slice(1);
      if (counts[ext] !== undefined) counts[ext] += 1;
      if (path.basename(entry) === "app.json") counts.appJson += 1;
    };
    walk(dir);
    survey.push({ name: result.name, state: result.state, commit: result.commit, counts });
  }
  fs.writeFileSync(path.join(root, ".scratch/clone-status.json"), JSON.stringify(survey, null, 2) + "\n");
  const failed = survey.filter((entry) => entry.state === "fail");
  console.log(
    "fetch: " +
      (survey.length - failed.length) +
      "/" +
      survey.length +
      " repos ready" +
      (failed.length ? " — FAILED: " + failed.map((entry) => entry.name).join(", ") : ""),
  );
}

main().catch((error) => {
  console.error("fetch: " + (error && error.stack ? error.stack : error));
  process.exit(1);
});
