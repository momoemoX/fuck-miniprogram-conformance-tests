// Re-observes the interactive profile in pages/input/index on the 3.7.12 simulator.
//
//   node tools/devtools/input-profile.cjs [--appid wx...] [--record] [--json out.json]
//
// The 17 checks on that page were recorded on a historical 3.7.0 browser host (NET-04).
// This script drives every interaction the automation layer can reproduce faithfully —
// real text entry through input.input, taps on radio/checkbox/switch, form submit and
// reset, longpress through touchstart/touchend — and reports the values the 3.7.12 host
// produced. --record prints them as the JSON table pages/input/index.js expects.
//
// Five checks stay manual because the automation layer has no way to produce them:
// caret placement and a text selection (input.cursor-insert, input.selected-range), the
// keyboard confirm key (input.confirm) and the two native dialogs (ui.modal-confirm,
// ui.actionsheet-select) which are host windows outside the WebView. input.maxlength-zero
// is manual for a different reason: element.input() injects the text through
// input.input, which bypasses the native maxlength guard, so the recorder observes "x"
// where a real keystroke yields "". Faking those through mockWxMethod would replace a
// host observation with the mock's behaviour.
const MANUAL = {
  "input.cursor-insert": "needs caret placement, which the automation layer cannot set",
  "input.selected-range": "needs a text selection, which the automation layer cannot set",
  "input.confirm": "needs the keyboard confirm key, which the automation layer cannot press",
  "input.maxlength-zero": "element.input() bypasses the native maxlength guard",
  "ui.modal-confirm": "native dialog outside the WebView",
  "ui.actionsheet-select": "native action sheet outside the WebView",
};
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

const appidOption = option("appid", null);
const appid =
  appidOption && appidOption !== true
    ? String(appidOption)
    : fs.readFileSync(path.join(root, ".scratch/appid"), "utf8").trim();
const cliPath = option("cli", "/Applications/wechatwebdevtools.app/Contents/MacOS/cli");
const lib = option("lib", "3.7.12");
const record = Boolean(option("record", false));
const jsonOut = option("json", null);

function prepareProject() {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "mp-input-profile-"));
  fs.cpSync(root, project, {
    recursive: true,
    filter: (source) => !/[\\/](\.git|node_modules|\.scratch)$/.test(source),
  });
  const configPath = path.join(project, "project.config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const setting = { ...config.setting, urlCheck: false };
  fs.writeFileSync(configPath, JSON.stringify({ ...config, appid, libVersion: lib, setting }, null, 2));
  return project;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const project = prepareProject();
  let mp = null;
  const steps = [];
  try {
    mp = await automator.launch({ cliPath, projectPath: project, timeout: 120000 });
    const page = await mp.reLaunch("/pages/input/index");
    await page.waitFor(1200);

    const element = async (selector) => {
      const found = await page.$(selector);
      if (!found) throw new Error("no element matches " + selector);
      return found;
    };
    const step = async (name, action) => {
      try {
        await action();
        steps.push({ name, status: "ok" });
      } catch (error) {
        steps.push({ name, status: "error", error: String((error && error.message) || error) });
      }
    };
    const callPage = (method, args = []) =>
      mp.evaluate(
        (name, passed) => {
          const target = getCurrentPages().find((entry) => entry.route === "pages/input/index");
          if (!target) throw new Error("pages/input/index is not on the stack");
          return target[name].apply(target, passed);
        },
        method,
        args,
      );
    const state = () =>
      mp.evaluate(() => {
        const target = getCurrentPages().find((entry) => entry.route === "pages/input/index");
        return { observed: (target && target.observed) || {}, rows: (target && target.data.rows) || [] };
      });

    // 1. The form section: type into the input, choose the radio and checkbox, turn the
    //    switch on, submit. bindsubmit records input.detail and every form.* value.
    await step("type into #typed-input", async () => {
      await (await element("#typed-input")).input("lime");
      await sleep(250);
    });
    await step("select radio red", async () => {
      await (await element("#radio-red")).tap();
      await sleep(200);
    });
    await step("check checkbox peel", async () => {
      await (await element("#checkbox-peel")).tap();
      await sleep(200);
    });
    await step("turn switch on", async () => {
      await (await element("#switch-enabled")).tap();
      await sleep(200);
    });
    await step("submit the form", async () => {
      await (await element("#submit-form")).tap();
      await sleep(600);
    });

    // 2. Long press: touchstart, hold past the threshold, touchend.
    await step("longpress the hold button", async () => {
      await (await element("#hold-button")).longpress();
      await sleep(500);
    });

    // 3. Reset the second form, then submit it to read the defaults back.
    await step("reset the second form", async () => {
      await (await element("#reset-form")).tap();
      await sleep(300);
    });
    await step("submit the reset form", async () => {
      await (await element("#submit-reset")).tap();
      await sleep(600);
    });

    // 4. bindinput return value: type, read what the view shows, record it.
    await step("type into #transform-input", async () => {
      const input = await element("#transform-input");
      await input.input("abc");
      await sleep(300);
      const display = await input.value();
      await callPage("recordTransform", [display]);
    });

    // 5. A typed value survives an unrelated setData and an explicit rebind.
    await step("keep typed value across setData", async () => {
      const input = await element("#keep-input");
      await input.input("seed");
      await sleep(250);
      await callPage("keepNoise");
      await sleep(400);
      const afterUnrelated = await input.value();
      await callPage("keepExplicit");
      await sleep(500);
      const afterBound = await input.value();
      await callPage("recordKeep", [{ afterUnrelated, afterBound }]);
    });

    // 7. Whether an input event reaches an ancestor view handler.
    await step("type into #bubble-input", async () => {
      await (await element("#bubble-input")).input("b");
      await sleep(400);
      await callPage("recordBubble");
    });

    const { observed, rows } = await state();
    const sdk = await mp.evaluate(() => wx.getAppBaseInfo().SDKVersion);
    const unreached = rows.map((row) => row.id).filter((id) => MANUAL[id]);

    console.log("Simulator SDK " + sdk);
    for (const entry of steps) {
      console.log((entry.status === "ok" ? "  ok    " : "  ERROR ") + entry.name + (entry.error ? " — " + entry.error : ""));
    }
    console.log("");
    for (const row of rows) {
      if (row.status === "NOT RUN") continue;
      console.log(row.status.padEnd(5) + " " + row.id.padEnd(26) + row.detail);
    }
    console.log("");
    console.log(
      "observed " + Object.keys(observed).length + "/" + rows.length + " checks on " + lib,
    );
    for (const id of unreached) console.log("  manual  " + id + " — " + MANUAL[id]);

    // The evidence file is committed so the page's expectations can be diffed against
    // what 3.7.12 actually produced without launching the simulator again.
    const evidencePath = path.join(root, "fixtures", "input-profile-3.7.12.json");
    const evidence = {
      sdk,
      recordedAt: new Date().toISOString().slice(0, 10),
      tool: "tools/devtools/input-profile.cjs",
      observed,
      manual: unreached.reduce((acc, id) => ({ ...acc, [id]: MANUAL[id] }), {}),
    };
    fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + "\n");
    console.log("Evidence written to " + evidencePath);

    if (jsonOut) {
      fs.writeFileSync(path.resolve(String(jsonOut)), JSON.stringify(observed, null, 2) + "\n");
      console.log("Observed values written to " + path.resolve(String(jsonOut)));
    }
    if (record) {
      console.log("");
      console.log("Paste into pages/input/index.js:");
      console.log(JSON.stringify(observed, null, 2));
    }

    const failedSteps = steps.filter((entry) => entry.status !== "ok");
    if (failedSteps.length) process.exitCode = 1;
  } finally {
    if (mp) await mp.close().catch(() => null);
    fs.rmSync(project, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
