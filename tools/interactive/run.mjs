import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { loadCases, suiteDigest } from "./catalog.cjs";
import { actions, runScenario } from "./driver.mjs";
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
function option(name, fallback) {
  const i = args.indexOf("--" + name);
  if (i < 0) return fallback;
  if (!args[i + 1] || args[i + 1].startsWith("--"))
    throw new Error("Missing value for --" + name);
  return args[i + 1];
}
const all = loadCases();
for (const c of all)
  for (const s of c.steps)
    if (!actions.has(s.action))
      throw new Error(c.id + ": unknown action " + s.action);
if (args.includes("--list") || args.includes("--validate")) {
  console.log(
    args.includes("--list")
      ? all.map((c) => c.id + "\t" + c.group + "\t" + c.title).join("\n")
      : all.length + " interactive scenarios validated",
  );
  process.exit(0);
}
const selected = option("ids", "").split(",").filter(Boolean);
for (const id of selected)
  if (!all.some((c) => c.id === id)) throw new Error("Unknown scenario: " + id);
const cases = selected.length
  ? all.filter((c) => selected.includes(c.id))
  : all;
const url = option("url", null);
if (!url)
  throw new Error(
    "Pass --url of a Web host serving this Mini Program (see interactive/README.md)",
  );
const out = path.resolve(option("out", ".scratch/interactive-report.json"));
const shots = path.resolve(
  option("screenshots", out.replace(/\.json$/, "") + "-screenshots"),
);
const controlsPath = option("controls", null);
const controls = controlsPath
  ? JSON.parse(fs.readFileSync(path.resolve(controlsPath), "utf8"))
  : {};
const adapterPath = option("adapter", null);
const adapter = adapterPath
  ? await import(pathToFileURL(path.resolve(adapterPath)).href)
  : {};
const defaultPublicCall = (page, method, options) =>
  page.evaluate(
    ({ method, options }) => {
      if (!globalThis.wx || typeof globalThis.wx[method] !== "function")
        throw new Error(
          "Public wx." +
            method +
            " is unavailable; provide --adapter for host navigation",
        );
      return new Promise((resolve, reject) =>
        globalThis.wx[method]({
          ...options,
          success: resolve,
          fail: (error) => reject(new Error(JSON.stringify(error))),
        }),
      );
    },
    { method, options },
  );
const transportCall = adapter.publicCall || defaultPublicCall;
const publicCall = async (page, method, options) => {
  let timer;
  try {
    return await Promise.race([
      transportCall(page, method, options),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Public wx." + method + " did not settle")),
          timeout,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};
const timeout = Number(option("timeout", "8000"));
if (!Number.isFinite(timeout) || timeout < 1)
  throw new Error("Invalid --timeout");
const results = [];
const report = {
  sdk: "3.7.12",
  layer: "interactive-e2e",
  suiteDigest: suiteDigest(),
  generatedAt: new Date().toISOString(),
  target: url,
  report: { results },
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.mkdirSync(shots, { recursive: true });
const write = () => {
  report.report.summary =
    results.filter((r) => r.status === "PASS").length +
    "/" +
    results.length +
    " passed";
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
};
let browser;
try {
  const { chromium } = require("playwright");
  browser = await chromium.launch({
    headless: !args.includes("--headed"),
    channel: option("channel", undefined),
  });
  for (const scenario of cases) {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    const entry = {
      id: scenario.id,
      group: scenario.group,
      category: "behavior",
      baselineConfirmed: false,
      evidence: "Host-driven black-box interaction",
      status: "FAIL",
      expected: JSON.stringify(scenario.steps),
      actual: "",
      screenshot: null,
    };
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
      const route =
        "/pages/interactive/index?fixture=" +
        encodeURIComponent(JSON.stringify(scenario.fixture));
      if (adapter.navigate) {
        let navigationTimer;
        try {
          await Promise.race([
            adapter.navigate(page, route),
            new Promise((_, reject) => {
              navigationTimer = setTimeout(
                () => reject(new Error("Adapter navigation timed out")),
                30000,
              );
            }),
          ]);
        } finally {
          clearTimeout(navigationTimer);
        }
      } else {
        await page.waitForFunction(
          () => typeof globalThis.wx?.reLaunch === "function",
          null,
          { timeout },
        );
        await publicCall(page, "reLaunch", { url: route });
      }
      const surface = adapter.surface
        ? await adapter.surface(page)
        : page.mainFrame();
      await surface
        .locator("#interactive-state")
        .waitFor({ state: "attached", timeout });
      const actual = await runScenario(page, surface, scenario, {
        controls,
        timeout,
        publicCall: (method, options) => publicCall(page, method, options),
      });
      entry.actual = JSON.stringify(actual);
      entry.status = "PASS";
    } catch (error) {
      entry.actual = JSON.stringify({
        error: String(error.message || error),
        checks: error.observed || [],
        state: error.state || null,
      });
      entry.screenshot = path.join(shots, scenario.id + ".png");
      try {
        await page.screenshot({ path: entry.screenshot });
      } catch (shotError) {
        entry.screenshot = null;
        entry.screenshotError = String(shotError.message || shotError);
      }
    } finally {
      await context.close();
    }
    results.push(entry);
    write();
    console.log(entry.status + " " + entry.id);
  }
} catch (error) {
  for (const scenario of cases.filter(
    (c) => !results.some((r) => r.id === c.id),
  )) {
    results.push({
      id: scenario.id,
      group: scenario.group,
      status: "ERROR",
      expected: JSON.stringify(scenario.steps),
      actual: JSON.stringify({ error: String(error.message || error) }),
      screenshot: null,
    });
  }
} finally {
  write();
  if (browser) await browser.close();
}
console.log(report.report.summary + " → " + out);
process.exitCode =
  results.length === cases.length && results.every((r) => r.status === "PASS")
    ? 0
    : 1;
