import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { runScenario } from "./driver.mjs";
const png = fs
  .readFileSync(new URL("../../interactive/assets/one.png", import.meta.url))
  .toString("base64");
async function withPage(html, exercise) {
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 375, height: 812 },
    });
    await page.setContent(html);
    await exercise(page);
  } finally {
    await browser.close();
  }
}
const state =
  '<pre id="interactive-state">{"events":[],"underlay":0,"scrollTop":0}</pre>';
function exercise(page, steps) {
  return runScenario(
    page,
    page.mainFrame(),
    { id: "driver-selftest", fixture: {}, steps },
    { timeout: 500 },
  );
}

test("Preview checks reject decoded but invisible or pointer-transparent images", async () => {
  for (const defect of ["", "width:0!important", "pointer-events:none"]) {
    await withPage(
      `${state}<button id="underlay">Underlying button</button><img style="position:fixed;left:0;top:0;width:375px;height:400px;z-index:10;${defect}" src="data:image/png;base64,${png}">`,
      async (page) => {
        const run = exercise(page, [
          { action: "image" },
          { action: "hit-media" },
        ]);
        if (!defect) await run;
        else await assert.rejects(run, /viewport|elementFromPoint/);
      },
    );
  }
});

test("Fixed-position checks catch a transform containing block during real scrolling", async () => {
  for (const transformed of [false, true]) {
    await withPage(
      `<div style="${transformed ? "transform:translateZ(0)" : ""};height:3000px"><div id="fixed-probe" style="position:fixed;top:8px">Fixed</div>${state}<div style="height:2800px"></div><div id="bottom-marker">Bottom</div></div>
      <script>addEventListener('scroll',()=>{document.querySelector('#interactive-state').textContent=JSON.stringify({events:[],underlay:0,scrollTop:scrollY})})</script>`,
      async (page) => {
        const run = exercise(page, [
          { action: "fixed-before" },
          { action: "wheel", delta: 300 },
          { action: "scrolled", minimum: 290 },
          { action: "fixed-after" },
        ]);
        if (transformed) await assert.rejects(run, /position:fixed moved/);
        else await run;
      },
    );
  }
});

test("Mask checks reject pointer-events:none and prove the underlying control works", async () => {
  for (const defect of [false, true]) {
    await withPage(
      `${state}<button id="underlay">Underlying button</button>
      <script>let n=0;document.querySelector('#underlay').onclick=()=>document.querySelector('#interactive-state').textContent=JSON.stringify({events:[],underlay:++n,scrollTop:0})</script>`,
      async (page) => {
        await exercise(page, [{ action: "probe-underlay" }]);
        await page.evaluate((broken) => {
          const mask = document.createElement("div");
          mask.style.cssText =
            "position:fixed;inset:0;background:#8888;z-index:100;" +
            (broken ? "pointer-events:none" : "");
          document.body.append(mask);
        }, defect);
        const run = exercise(page, [{ action: "blocked-underlay" }]);
        if (defect) await assert.rejects(run, /exposes the underlying/);
        else await run;
      },
    );
  }
});

test("Unmount checks reject an overlay that is merely hidden after dismissal", async () => {
  await withPage(
    `${state}<div role="dialog" style="display:none">Hidden dialog</div>`,
    async (page) => {
      await assert.rejects(
        exercise(page, [{ action: "closed" }]),
        /hidden instead of unmounted/,
      );
    },
  );
});

test("Text and geometry identify a usable action sheet without engine classes or ARIA", async () => {
  await withPage(
    `${state}<button id="underlay">Underlying button</button><div style="position:fixed;inset:0;background:#0006"></div><div style="position:fixed;bottom:0;left:0;width:375px;height:220px;background:white">
    <button>First action</button><button onclick="this.parentElement.remove()">Second action</button></div>`,
    async (page) => {
      await runScenario(
        page,
        page.mainFrame(),
        {
          id: "driver-sheet",
          fixture: { method: "showActionSheet" },
          steps: [
            { action: "overlay" },
            { action: "click", target: "second-action" },
            { action: "closed" },
          ],
        },
        { timeout: 500 },
      );
    },
  );
});

test("Wheel scrolling targets an offset iframe surface rather than hardcoded origin", async () => {
  const inner = `<div style="height:2400px"><div id="fixed-probe" style="position:fixed;top:8px">Fixed</div>${state}<div style="height:2200px"></div><div id="bottom-marker">Bottom</div></div>
    <script>addEventListener('scroll',()=>{document.querySelector('#interactive-state').textContent=JSON.stringify({events:[],underlay:0,scrollTop:scrollY})})</script>`;
  await withPage(
    `<div style="height:200px">Host chrome</div><iframe id="host-frame" style="margin-left:40px;width:300px;height:500px;border:0" srcdoc="${inner.replace(/"/g, "&quot;")}"></iframe>`,
    async (page) => {
      const frame = page.frames().find((f) => f !== page.mainFrame());
      assert.ok(frame, "Expected child iframe surface");
      await frame.locator("#interactive-state").waitFor({ state: "attached" });
      await runScenario(
        page,
        frame,
        {
          id: "driver-iframe-scroll",
          fixture: {},
          steps: [
            { action: "fixed-before" },
            { action: "wheel", delta: 300 },
            { action: "scrolled", minimum: 250 },
            { action: "fixed-after" },
          ],
        },
        { timeout: 1000 },
      );
    },
  );
});

test("Numeric wheel picker handles Chinese date/time unit suffixes", async () => {
  await withPage(
    `${state}<button id="underlay">Underlying button</button>
    <div style="position:fixed;inset:0;background:#0006"></div>
    <div role="dialog" style="position:fixed;bottom:0;left:0;width:375px;height:240px;background:#fff;display:flex;flex-direction:column">
      <div style="display:flex;justify-content:space-between;padding:8px"><button>取消</button><button id="ok">确定</button></div>
      <div style="display:flex;flex:1">
        <div style="flex:1;text-align:center"><div style="height:40px">2025年</div><div style="height:40px">2026年</div></div>
        <div style="flex:1;text-align:center"><div style="height:40px">01月</div><div style="height:40px">02月</div></div>
        <div style="flex:1;text-align:center"><div style="height:40px">01日</div><div style="height:40px">02日</div><div style="height:40px">03日</div></div>
      </div>
    </div>`,
    async (page) => {
      await runScenario(
        page,
        page.mainFrame(),
        {
          id: "driver-cn-wheel",
          fixture: { kind: "picker", mode: "date" },
          steps: [{ action: "overlay" }, { action: "pick", mode: "date" }],
        },
        { timeout: 1000 },
      );
    },
  );
});

test("Backdrop dismissal avoids overlapping underlay and callback cursor supports repeated calls", async () => {
  await withPage(
    `${state}<button id="underlay" style="position:fixed;top:80px;left:0;width:375px;height:80px">Underlying button</button>
    <div id="mask" style="position:fixed;inset:0;background:#0006;z-index:10"></div>
    <div role="dialog" style="position:fixed;top:240px;left:40px;width:295px;height:200px;background:#fff;z-index:20">Conformance modal</div>
    <script>
      const st = { events: [
        { method: "showModal", event: "success", res: { errMsg: "showModal:ok", confirm: true, cancel: false } },
        { method: "showModal", event: "complete", res: { errMsg: "showModal:ok" } },
        { method: "showModal", event: "success", res: { errMsg: "showModal:ok", confirm: false, cancel: true } },
        { method: "showModal", event: "complete", res: { errMsg: "showModal:ok" } },
      ], underlay: 0, scrollTop: 0 };
      document.querySelector('#interactive-state').textContent = JSON.stringify(st);
      document.querySelector('#mask').onclick = () => { st.backdropClicked = true; document.querySelector('#interactive-state').textContent = JSON.stringify(st); };
    </script>`,
    async (page) => {
      await runScenario(
        page,
        page.mainFrame(),
        {
          id: "driver-backdrop-and-cursor",
          fixture: { method: "showModal", options: { title: "Conformance modal" } },
          steps: [
            { action: "overlay" },
            { action: "dismiss-backdrop" },
            { action: "callback", method: "showModal", event: "success" },
            { action: "callback", method: "showModal", event: "success" },
            { action: "modal-result", confirm: false },
          ],
        },
        { timeout: 1000 },
      );
      const finalState = JSON.parse(
        await page.locator("#interactive-state").textContent(),
      );
      assert.equal(finalState.backdropClicked, true);
    },
  );
});

test("text-gone enforces maxMs when feedback does not auto-hide in time", async () => {
  await withPage(
    `${state}<div style="position:fixed;top:100px;left:100px">Persistent toast</div>`,
    async (page) => {
      await assert.rejects(
        exercise(page, [
          { action: "text-gone", text: "Persistent toast", maxMs: 120 },
        ]),
        /within 120ms/,
      );
    },
  );
});

test("download waits for an authorization decision before accepting bytes", async () => {
  const html = `${state}<button id="run">run</button>
    <div role="dialog" hidden><button>允许</button></div>
    <a download="one.png" href="data:image/png;base64,${png}" hidden></a>
    <script>
      document.querySelector('#run').onclick = () => { document.querySelector('[role=dialog]').hidden = false; };
      document.querySelector('[role=dialog] button').onclick = () => { document.querySelector('a[download]').click(); };
    </script>`;
  await withPage(html, async (page) => {
    await exercise(page, [{ action: "download", authorize: "allow" }]);
  });
  await withPage(html, async (page) => {
    await assert.rejects(
      exercise(page, [{ action: "download" }]),
      /Timeout|download/,
    );
  });
});

test("download deny branch rejects a host that still downloads after refusal", async () => {
  const html = `${state}<button id="run">run</button>
    <div role="dialog" hidden><button>拒绝</button></div>
    <a download="one.png" href="data:image/png;base64,${png}" hidden></a>
    <script>
      document.querySelector('#run').onclick = () => { document.querySelector('[role=dialog]').hidden = false; };
    </script>`;
  await withPage(html, async (page) => {
    await exercise(page, [{ action: "download", authorize: "deny" }]);
  });
  const leaky = html.replace(
    "document.querySelector('[role=dialog]').hidden = false; };",
    "document.querySelector('[role=dialog]').hidden = false; };\n      document.querySelector('[role=dialog] button').onclick = () => { document.querySelector('a[download]').click(); };",
  );
  await withPage(leaky, async (page) => {
    await assert.rejects(
      exercise(page, [{ action: "download", authorize: "deny" }]),
      /Denied album authorization still downloaded/,
    );
  });
});

test("keys move the caret and input-value reads the field without re-clicking", async () => {
  const html = `${state}<input id="key-input"/>
    <script>
      const el = document.querySelector('#key-input');
      el.addEventListener('input', () => {
        const s = JSON.parse(document.querySelector('#interactive-state').textContent);
        s.events.push({ method: 'input', event: 'input', res: { value: el.value, cursor: el.selectionStart } });
        document.querySelector('#interactive-state').textContent = JSON.stringify(s);
      });
    </script>`;
  await withPage(html, async (page) => {
    await exercise(page, [
      { action: "type", target: "key-input", text: "lime" },
      { action: "keys", keys: ["Home", "ArrowRight"] },
      { action: "type", target: "key-input", text: "X", click: false },
      { action: "event", event: "input", detail: { value: "lXime", cursor: 2 } },
      { action: "input-value", target: "key-input", value: "lXime" },
    ]);
  });
});
