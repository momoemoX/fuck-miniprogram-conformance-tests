// Runs the suite in the official WeChat developer-tool simulator and writes the report.
//
//   node tools/devtools/run.cjs --appid wx0123456789abcdef [--lib 3.7.12] [--out report.json]
//                               [--fixtures] [--ids case.a,case.b] [--cli /path/to/cli]
//                               [--project-root /custom/copy] [--chunk-size 150]
//                               [--profile native-tabbar]
//
// The developer tool must be logged in with its service port enabled. Automation does
// not accept the tourist AppID, so pass an AppID the logged-in account can open. The
// suite runs from a temporary copy so the checkout's project files stay untouched.
// --project-root copies a different directory instead of the repo checkout; the
// acceptance gate (tools/gates/verify.cjs) uses it to run mutated project copies
// without ever touching the checkout. --chunk-size N splits a large run into fresh
// simulator sessions of N cases each and merges them into one report, avoiding the
// automator WebSocket bridge degradation that appears ~35 minutes into a 700+ case
// single session. Default behaviour (without --chunk-size) is unchanged.
// --profile NAME builds a derived project through tools/profiles/build.cjs and runs it;
// app-level configurations that cannot coexist with the default app.json (a native
// tabBar instead of the custom one) are expressed that way. The profile name reaches
// pages/suite/index.js through suite-config.js, which registers the profile-only cases.
//
// Besides starting the suite, this runner is the driver profile: it performs the touch
// input that cases request through cases/driver.js, and after the suite it runs the
// cold-start checks that restart the mini program (which the suite page cannot survive).
const automator = require("miniprogram-automator");
const fs = require("fs");
const os = require("os");
const path = require("path");

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
}

const root = path.resolve(__dirname, "..", "..");
const appid = option("appid", process.env.APPID);
const lib = option("lib", "3.7.12");
const out = path.resolve(option("out", "devtools-report.json"));
const ids = option("ids", null);
const selectedIds = ids ? ids.split(",") : null;
const chunkSizeOption = option("chunk-size", null);
const chunkSize = chunkSizeOption ? Number(chunkSizeOption) : 0;
if (chunkSizeOption !== null && (!Number.isInteger(chunkSize) || chunkSize <= 0)) {
  console.error("Pass a positive integer to --chunk-size.");
  process.exit(2);
}
const cliPath = option("cli", "/Applications/wechatwebdevtools.app/Contents/MacOS/cli");
if (!appid) {
  console.error("Pass --appid (automation rejects touristappid).");
  process.exit(2);
}

const projectRootOption = option("project-root", null);
const profile = option("profile", null);
if (profile === true) {
  console.error("Pass a profile name to --profile (see tools/profiles/build.cjs).");
  process.exit(2);
}
let projectRoot;
if (profile && !projectRootOption) {
  projectRoot = require("../profiles/build.cjs").build(profile);
} else if (profile) {
  // An explicit --project-root is already the project to run; --profile only names the
  // configuration it carries (the acceptance gate builds and mutates its own copies).
  projectRoot = path.resolve(projectRootOption);
} else {
  projectRoot = path.resolve(projectRootOption || root);
}
const fixtures = Boolean(option("fixtures", false));
const suiteConfig = {
  fixtureUrl: fixtures ? "http://127.0.0.1:8123" : "",
  socketUrl: fixtures ? "ws://127.0.0.1:8124" : "",
  testAppId: "",
  driver: true,
  strictWebContracts: Boolean(option("strict-web-contracts", false)),
  profile: profile ? String(profile) : "",
};

function prepareTempProject() {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "mp-conformance-"));
  fs.cpSync(projectRoot, project, {
    recursive: true,
    filter: (source) => !/[\\/](\.git|node_modules|\.scratch)$/.test(source),
  });
  const configPath = path.join(project, "project.config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  // The local network fixtures are not registered request domains.
  const setting = { ...config.setting, urlCheck: false };
  fs.writeFileSync(configPath, JSON.stringify({ ...config, appid, libVersion: lib, setting }, null, 2));
  fs.writeFileSync(
    path.join(project, "suite-config.js"),
    "module.exports = " + JSON.stringify(suiteConfig) + ";\n",
  );
  return project;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Polls the request queue filled by cases/driver.js and performs each action on the
// page-level element it names, then settles the request inside the app.
function startDriver(mp) {
  let running = true;
  const loop = (async () => {
    while (running) {
      await sleep(80);
      let requests = [];
      try {
        requests = await mp.evaluate(() => {
          const app = typeof getApp === "function" ? getApp() : null;
          const queue = app && app.__driverQueue;
          return queue ? queue.splice(0, queue.length) : [];
        });
      } catch {
        continue;
      }
      for (const request of requests || []) {
        let error = null;
        try {
          const page = await mp.currentPage();
          const element = await page.$(request.selector);
          if (!element) throw new Error("Driver found no element " + request.selector);
          await element[request.action](...(request.args || []));
        } catch (cause) {
          error = String((cause && cause.message) || cause);
        }
        await mp
          .evaluate((id, message) => getApp().__driverSettle(id, message), request.id, error)
          .catch(() => null);
      }
    }
  })();
  return async () => {
    running = false;
    await loop;
  };
}

async function waitFor(mp, probe, what, ...args) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    await sleep(500);
    const value = await mp.evaluate(probe, ...args).catch(() => null);
    if (value) return value;
  }
  throw new Error(what);
}

// Cold-start checks restart the mini program, so they run after the suite report is
// captured. Each returns result entries in the suite report's format.
const COLD_START_CHECKS = [
  {
    ids: [
      "route.page-not-found-app-hook",
      "route.page-not-found-wx-listener",
      "route.page-not-found-sync-redirect",
    ],
    async run(mp) {
      await mp.evaluate(() => {
        wx.restartMiniProgram({ path: "/pages/missing-entry/index?tag=probe&from=cold" });
      });
      // App.onPageNotFound redirects to pages/suite/index?fromNotFound=1.
      return waitFor(
        mp,
        () => {
          const suite = getCurrentPages().find((entry) => entry.route === "pages/suite/index");
          if (!suite || !suite.entryOptions || suite.entryOptions.fromNotFound !== "1") return null;
          return typeof suite.verifyColdStart === "function" ? suite.verifyColdStart("page-not-found") : null;
        },
        "App did not recover to pages/suite/index via App.onPageNotFound",
      );
    },
  },
  {
    ids: ["subpackage.independent-cold-start", "subpackage.independent-default-app-merge"],
    async run(mp) {
      await mp.evaluate(() => {
        wx.restartMiniProgram({ path: "/indie/page/index?cold=1" });
      });
      const snapshot = await waitFor(
        mp,
        () => {
          const top = getCurrentPages().slice(-1)[0];
          return top && top.route === "indie/page/index" && top.snapshot ? top.snapshot : null;
        },
        "Independent subpackage page did not cold start",
      );
      // Leaving for a main-package page loads the main package and runs App().
      await mp.evaluate(() => {
        wx.reLaunch({ url: "/pages/suite/index?fromIndie=1" });
      });
      return waitFor(
        mp,
        (coldSnapshot) => {
          const suite = getCurrentPages().find((entry) => entry.route === "pages/suite/index");
          if (!suite || !suite.entryOptions || suite.entryOptions.fromIndie !== "1") return null;
          return typeof suite.verifyColdStart === "function"
            ? suite.verifyColdStart("independent", coldSnapshot)
            : null;
        },
        "Main package did not load after the independent subpackage cold start",
        snapshot,
      );
    },
  },
];

function summarize(results) {
  const passed = results.filter((result) => result.status === "PASS").length;
  const comparable = results.filter((result) => result.baselineConfirmed);
  const confirmed = comparable.filter((result) => result.status === "PASS").length;
  const breakdown = {};
  for (const category of ["behavior", "shape", "quirk"]) {
    const subset = results.filter((result) => result.category === category);
    breakdown[category] = {
      passed: subset.filter((result) => result.status === "PASS").length,
      total: subset.length,
    };
  }
  return {
    summary: passed + "/" + results.length + " passed",
    baselineScore: confirmed + "/" + comparable.length + " baseline-confirmed expectations passed",
    breakdown,
  };
}

function discoverBaselineIds() {
  const ordered = [];
  const seen = new Set();
  const obsPath = path.join(projectRoot, "fixtures/devtools-3.7.12-observations.json");
  if (fs.existsSync(obsPath)) {
    const obs = JSON.parse(fs.readFileSync(obsPath, "utf8"));
    for (const entry of obs.results || []) {
      if (entry && entry.id && !seen.has(entry.id)) {
        seen.add(entry.id);
        ordered.push(entry.id);
      }
    }
  }
  const refPath = path.join(projectRoot, "fixtures/reference.js");
  if (fs.existsSync(refPath)) {
    delete require.cache[require.resolve(refPath)];
    const ref = require(refPath);
    for (const id of Object.keys(ref)) {
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
  }
  if (suiteConfig.strictWebContracts) {
    for (const id of require('../../cases/interactive-errors').STRICT_IDS) if (!seen.has(id)) ordered.push(id);
  }
  return ordered;
}

async function openSessionWithRetry(project) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let mp = null;
    try {
      mp = await automator.launch({ cliPath, projectPath: project, timeout: 120000 });
      const page = await mp.reLaunch("/pages/suite/index");
      await page.waitFor(1500);
      const sdk = await mp.evaluate(() => wx.getAppBaseInfo().SDKVersion);
      return { mp, page, sdk };
    } catch (error) {
      lastError = error;
      if (mp) await mp.close().catch(() => null);
      if (attempt < 3) {
        console.error(
          `session startup attempt ${attempt} failed (${(error && error.message) || error}); retrying in 4s...`,
        );
        await sleep(4000);
      }
    }
  }
  throw lastError;
}

async function runSession({ idsToRun, runSuite, coldStartFilter }) {
  const project = prepareTempProject();
  let mp = null;
  try {
    const opened = await openSessionWithRetry(project);
    mp = opened.mp;
    const { page, sdk } = opened;
    console.log("Simulator SDK " + sdk + (sdk === lib ? "" : " (requested " + lib + ")"));
    let report = null;
    if (runSuite) {
      const stopDriver = startDriver(mp);
      // run() resolves only after the whole suite; poll the page instead of holding
      // one automation call open for that long.
      page
        .callMethod(idsToRun ? "runSelected" : "run", ...(idsToRun ? [idsToRun] : []))
        .catch(() => null);
      const deadline = Date.now() + 60 * 60 * 1000;
      let lastLog = "";
      let failedPolls = 0;
      try {
        while (!report && Date.now() < deadline) {
          await sleep(idsToRun ? 1500 : 3000);
          // A busy simulator can miss one automation response; only give up when polling
          // keeps failing.
          let probe;
          try {
            probe = await mp.evaluate(() => {
              const suite = getCurrentPages().find((entry) => entry.route === "pages/suite/index");
              const app = typeof getApp === "function" ? getApp() : null;
              const progress = app && app.__suiteProgress ? app.__suiteProgress : null;
              const summary = suite && suite.data.summary;
              if (!summary || summary === "Ready" || summary === "Running") {
                return { done: false, progress, stack: getCurrentPages().map((p) => p.route) };
              }
              return {
                done: true,
                summary,
                baselineScore: suite.data.baselineScore,
                report: suite.report,
              };
            });
            failedPolls = 0;
          } catch (error) {
            failedPolls += 1;
            if (failedPolls >= 5) throw error;
            continue;
          }
          if (probe && probe.done) {
            report = probe;
          } else if (probe && probe.progress) {
            const line = `  [${probe.progress.completed}] running ${probe.progress.current} (stack: ${probe.stack.join(" -> ")})`;
            if (line !== lastLog) {
              console.log(line);
              lastLog = line;
            }
          }
        }
      } finally {
        await stopDriver();
      }
      if (!report) throw new Error("The suite did not finish within an hour");
    } else {
      report = {
        done: true,
        summary: "0/0 passed",
        baselineScore: "0/0 baseline-confirmed expectations passed",
        report: {
          target: lib,
          interrupted: null,
          reportedSDK: sdk,
          profiles: {
            core: true,
            http: Boolean(suiteConfig.fixtureUrl),
            socket: Boolean(suiteConfig.socketUrl),
            driver: true,
            strictWebContracts: suiteConfig.strictWebContracts,
          },
          breakdown: summarize([]).breakdown,
          results: [],
        },
      };
    }

    if (!report.report.interrupted && coldStartFilter !== null) {
      for (const coldStart of COLD_START_CHECKS) {
        const wanted = coldStartFilter
          ? coldStart.ids.filter((id) => coldStartFilter.includes(id))
          : coldStart.ids;
        if (!wanted.length) continue;
        console.log("  running cold-start check " + coldStart.ids.join(", "));
        let entries;
        try {
          entries = await coldStart.run(mp);
        } catch (error) {
          entries = coldStart.ids.map((id) => ({
            id,
            category: "behavior",
            baselineConfirmed: false,
            evidence: "Cold-start check failed",
            status: "FAIL",
            expected: "null",
            actual: String((error && error.message) || error),
          }));
        }
        report.report.results.push(...entries.filter((entry) => wanted.includes(entry.id)));
      }
      Object.assign(report, summarize(report.report.results));
      report.report.breakdown = summarize(report.report.results).breakdown;
    }
    report.report.profiles = { ...report.report.profiles, driver: true };
    return { sdk, report };
  } finally {
    if (mp) await mp.close().catch(() => null);
    fs.rmSync(project, { recursive: true, force: true });
  }
}

(async () => {
  let sdk = lib;
  let finalReport;

  if (!chunkSize) {
    const result = await runSession({
      idsToRun: selectedIds,
      runSuite: true,
      coldStartFilter: selectedIds || undefined,
    });
    sdk = result.sdk;
    finalReport = result.report;
  } else {
    const allColdIds = new Set(COLD_START_CHECKS.flatMap((check) => check.ids));
    const allIds = selectedIds || discoverBaselineIds();
    const suiteIds = allIds.filter((id) => !allColdIds.has(id));
    const coldIds = allIds.filter((id) => allColdIds.has(id));
    const chunks = [];
    for (let i = 0; i < suiteIds.length; i += chunkSize) {
      chunks.push(suiteIds.slice(i, i + chunkSize));
    }
    const mergedResults = [];
    let mergedProfiles = {
      core: true,
      http: Boolean(suiteConfig.fixtureUrl),
      socket: Boolean(suiteConfig.socketUrl),
      driver: true,
      strictWebContracts: suiteConfig.strictWebContracts,
    };
    let interrupted = null;
    let target = lib;
    let reportedSDK = null;

    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      console.log(`=== Chunk ${i + 1}/${chunks.length} (${chunk.length} cases) ===`);
      const { sdk: chunkSdk, report: chunkReport } = await runSession({
        idsToRun: chunk,
        runSuite: true,
        coldStartFilter: null,
      });
      sdk = chunkSdk;
      target = chunkReport.report.target || target;
      reportedSDK = chunkReport.report.reportedSDK || reportedSDK;
      mergedProfiles = { ...mergedProfiles, ...(chunkReport.report.profiles || {}) };
      mergedResults.push(...(chunkReport.report.results || []));
      if (chunkReport.report.interrupted) {
        interrupted = `chunk ${i + 1}/${chunks.length}: ${chunkReport.report.interrupted}`;
        break;
      }
      if (i + 1 < chunks.length || coldIds.length) {
        await sleep(2500);
      }
    }

    if (!interrupted && coldIds.length) {
      console.log(`=== Cold-start chunk (${coldIds.length} cases) ===`);
      const { sdk: coldSdk, report: coldReport } = await runSession({
        idsToRun: [],
        runSuite: false,
        coldStartFilter: coldIds,
      });
      sdk = coldSdk;
      mergedResults.push(...(coldReport.report.results || []));
    }

    const stats = summarize(mergedResults);
    finalReport = {
      done: true,
      summary: interrupted ? "Interrupted: " + interrupted : stats.summary,
      baselineScore: interrupted ? "No final score for an interrupted run" : stats.baselineScore,
      breakdown: stats.breakdown,
      report: {
        target,
        interrupted,
        reportedSDK: reportedSDK || sdk,
        profiles: { ...mergedProfiles, driver: true },
        breakdown: stats.breakdown,
        results: mergedResults,
      },
    };
  }

  fs.writeFileSync(out, JSON.stringify({ sdk, ...finalReport }, null, 2));
  console.log(finalReport.summary + " | " + finalReport.baselineScore);
  for (const result of finalReport.report.results) {
    if (result.status !== "PASS") {
      console.log("FAIL " + result.id + " expected " + result.expected + " actual " + result.actual);
    }
  }
  console.log("Report written to " + out);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
