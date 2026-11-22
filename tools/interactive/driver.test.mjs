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
