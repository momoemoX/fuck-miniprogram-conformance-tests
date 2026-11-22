// Runs the physical-device or hosted-service profile in pages/profile/index via
// miniprogram-automator and writes a structured JSON report (NET-05).
//
//   node tools/devtools/profile-run.cjs --kind device|service [--appid wx...]
//                                       [--test-appid wx...] [--lib 3.7.12]
//                                       [--out .scratch/device-report.json]
//                                       [--timeout 120000]
//
// Note: physical-device checks (sensors, BLE, Wi-Fi, location) run in the simulator
// with emulated native services and require a real device for full hardware fidelity;
// hosted-service checks inject testAppId into the temporary copy's suite-config.js
// without touching the checkout.
const automator = require("miniprogram-automator");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
}

const kind = String(option("kind", "")).trim();
if (kind !== "device" && kind !== "service") {
  console.error("Pass --kind device or --kind service.");
  process.exit(2);
}

const appidOption = option("appid", process.env.APPID || null);
const appid =
  appidOption && appidOption !== true
    ? String(appidOption)
    : fs.existsSync(path.join(root, ".scratch/appid"))
      ? fs.readFileSync(path.join(root, ".scratch/appid"), "utf8").trim()
      : "";
if (!appid) {
  console.error("Pass --appid (or set APPID / .scratch/appid).");
  process.exit(2);
}

const testAppIdOption = option("test-appid", null);
const testAppId =
  testAppIdOption && testAppIdOption !== true ? String(testAppIdOption) : appid;
const cliPath = option("cli", "/Applications/wechatwebdevtools.app/Contents/MacOS/cli");
const lib = String(option("lib", "3.7.12"));
const timeoutMs = Number(option("timeout", 120000));
const outOption = option("out", null);
const outPath = outOption
  ? path.resolve(String(outOption))
  : path.join(root, ".scratch", kind + "-" + Date.now() + ".json");

function prepareProject() {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "mp-profile-" + kind + "-"));
  fs.cpSync(root, project, {
    recursive: true,
    filter: (source) => !/[\\/](\.git|node_modules|\.scratch)$/.test(source),
  });
  const configPath = path.join(project, "project.config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const setting = { ...config.setting, urlCheck: false };
  fs.writeFileSync(
    configPath,
    JSON.stringify({ ...config, appid, libVersion: lib, setting }, null, 2),
  );
  const suiteConfig = {
    fixtureUrl: "",
    socketUrl: "",
    testAppId: kind === "service" ? testAppId : "",
    driver: false,
    profile: "",
  };
  fs.writeFileSync(
    path.join(project, "suite-config.js"),
    "module.exports = " + JSON.stringify(suiteConfig) + ";\n",
  );
  return project;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const project = prepareProject();
  let mp = null;
  try {
    mp = await automator.launch({ cliPath, projectPath: project, timeout: 120000 });
    const page = await mp.reLaunch("/pages/profile/index?kind=" + kind);
    await page.waitFor(800);
    const initial = await page.data();
    if (!initial.available) {
      throw new Error("Profile '" + kind + "' is unavailable on pages/profile/index");
    }

    // run() resolves only after all checks finish; fire it without awaiting and poll
    // through mp.evaluate(), matching tools/devtools/run.cjs.
    page.callMethod("run").catch(() => null);
    const deadline = Date.now() + timeoutMs;
    let data = null;
    let failedPolls = 0;
    while (Date.now() < deadline) {
      await sleep(1000);
      let probe;
      try {
        probe = await mp.evaluate(() => {
          const p = getCurrentPages().find((entry) => entry.route === "pages/profile/index");
          if (!p) return null;
          const app = typeof getApp === "function" ? getApp() : null;
          return {
            profile: p.data.profile,
            summary: p.data.summary,
            results: p.data.results,
            progress: app && app.__suiteProgress ? app.__suiteProgress : null,
          };
        });
        failedPolls = 0;
      } catch (error) {
        failedPolls += 1;
        if (failedPolls >= 5) throw error;
        continue;
      }
      if (probe && probe.summary && probe.summary !== "Running" && probe.summary !== "Not run") {
        data = probe;
        break;
      }
    }
    if (!data) {
      throw new Error("Profile '" + kind + "' timed out after " + timeoutMs + "ms");
    }

    const results = Array.isArray(data.results) ? data.results : [];
    const passed = results.filter((entry) => entry.status === "PASS").length;
    const failed = results.length - passed;
    const report = {
      kind,
      profile: data.profile,
      sdk: lib,
      generatedAt: new Date().toISOString(),
      summary: data.summary,
      executed: results.length,
      passed,
      failed,
      results,
    };

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n");
    console.log(
      "profile-run (" +
        kind +
        "): " +
        passed +
        "/" +
        results.length +
        " passed (" +
        failed +
        " failed) -> " +
        outPath,
    );
    for (const entry of results) {
      console.log(
        "  " +
          entry.status +
          " " +
          entry.id +
          (entry.status === "PASS" ? "" : " | actual=" + JSON.stringify(entry.actual)),
      );
    }
  } finally {
    if (mp) await mp.close().catch(() => {});
    fs.rmSync(project, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error("profile-run failed:", error.message || error);
  process.exit(1);
});
