import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
const defaults = {
  next: { role: "button", name: "下一张|下一项|Next|›|→" },
  previous: { role: "button", name: "上一张|上一项|Previous|‹|←" },
  confirm: { role: "button", name: "确定|确认|完成|Confirm|Done|OK" },
  cancel: { role: "button", name: "取消|Cancel" },
  allow: { role: "button", name: "允许|Allow" },
  deny: { role: "button", name: "拒绝|Deny" },
  close: { role: "button", name: "关闭|返回|Close|Back" },
  place: { text: "Conformance place" },
  "second-action": { text: "Second action" },
  textbox: { role: "textbox" },
  dialog: { role: "dialog" },
};
const fixtureIds = new Set([
  "run",
  "underlay",
  "inspect-file",
  "preview-file",
  "picker",
  "gesture-surface",
  "swiper",
  "movable",
  "fixed-probe",
  "inner-scroll",
  "inner-marker",
  "touch-canvas",
  "key-input",
  "confirm-input",
  "zero-input",
  "range-input",
  "line-textarea",
  "fixture-picker-view",
]);
export const actions = new Set([
  "click",
  "overlay",
  "closed",
  "callback",
  "call",
  "image",
  "image-changed",
  "hit-media",
  "dismiss-media",
  "media-closed",
  "video",
  "upload",
  "file-result",
  "image-info",
  "download",
  "document",
  "text",
  "text-gone",
  "text-exclusive",
  "location-result",
  "fill",
  "type",
  "keys",
  "input-value",
  "modal-result",
  "action-result",
  "probe-underlay",
  "blocked-underlay",
  "pick",
  "picker-result",
  "fixed-before",
  "wheel",
  "scrolled",
  "fixed-after",
  "no-event",
  "drag",
  "event",
  "rect-before",
  "moved",
  "dismiss-backdrop",
  "bottom-visible",
  "local-file",
  "slide-visible",
]);

export async function until(probe, message, timeout = 5000) {
  const deadline = Date.now() + timeout;
  let last;
  do {
    last = await probe();
    if (last) return last;
    await new Promise((resolve) => setTimeout(resolve, 40));
  } while (Date.now() < deadline);
  throw new Error(
    message + " (last observation: " + JSON.stringify(last) + ")",
  );
}

export async function runScenario(
  page,
  surface,
  scenario,
  { controls = {}, publicCall, timeout = 5000 } = {},
) {
  const observed = [];
  const initialBottom = scenario.steps.some((s) => s.action === "scrolled")
    ? await surface.locator("#bottom-marker").boundingBox()
    : null;
  let media,
    overlay,
    beforeRect,
    fixedTop,
    lastImage,
    fileChooser,
    selectedPlaceText;
  let gestureEventStart = 0;
  const callbackCursors = new Map();
  const surfaceBounds = async () => {
    if (surface && surface !== page.mainFrame()) {
      const frameEl = await surface.frameElement();
      const box = await frameEl.boundingBox();
      if (box) return box;
    }
    const view = page.viewportSize() || { width: 375, height: 812 };
    return { x: 0, y: 0, width: view.width, height: view.height };
  };
  const assetPaths = {
    image1: "interactive/assets/one.png",
    image2: "interactive/assets/two.png",
    image3: "interactive/assets/three.png",
    video: "fixtures/sample.mp4",
    document: "interactive/assets/message.txt",
  };
  const locator = (name) => {
    if (fixtureIds.has(name)) return surface.locator("#" + name);
    const target = controls[name] || defaults[name];
    assert.ok(target, "Unknown public control " + name);
    if (target.role)
      return surface.getByRole(target.role, {
        ...(name === "dialog" ? { includeHidden: true } : {}),
        ...(target.name ? { name: new RegExp(target.name, "i") } : {}),
      });
    assert.equal(
      typeof target.text,
      "string",
      "Controls must use roles or visible text",
    );
    return surface.getByText(target.text, { exact: true });
  };
  const controlFor = async (name) => {
    const control = locator(name);
    if ((await control.count()) || controls[name] || !defaults[name]?.name)
      return control;
    return surface.getByText(
      new RegExp("^(?:" + defaults[name].name + ")$", "i"),
    );
  };
  const overlayFor = async () => {
    const dialog = locator("dialog");
    if ((await dialog.count()) || controls.dialog) return dialog;
    const label =
      scenario.fixture.kind === "picker"
        ? "确定"
        : scenario.fixture.method === "showActionSheet"
          ? "First action"
          : scenario.fixture.options?.title ||
            scenario.fixture.options?.name ||
            "Conformance place";
    const anchor = surface.getByText(label, { exact: true });
    await anchor.waitFor({ state: "visible", timeout });
    await until(
      async () => {
        const box = await anchor.boundingBox();
        const frame = await surfaceBounds();
        return (
          box &&
          box.y >= frame.y &&
          box.y + box.height / 2 < frame.y + frame.height
        );
      },
      "Overlay controls did not enter the visible viewport",
      timeout,
    );
    const ancestors = anchor.locator("xpath=ancestor-or-self::*");
    const index = await ancestors.evaluateAll((nodes) => {
      const candidates = nodes
        .map((el, index) => {
          const b = el.getBoundingClientRect();
          return {
            index,
            area: b.width * b.height,
            position: getComputedStyle(el).position,
          };
        })
        .filter(
          (c) =>
            c.area > innerWidth * innerHeight * 0.08 &&
            ["fixed", "absolute"].includes(c.position),
        );
      candidates.sort((a, b) => a.area - b.area);
      return candidates[0]?.index ?? -1;
    });
    assert.ok(
      index >= 0,
      "Visible overlay text has no floating container with reasonable geometry",
    );
    return ancestors.nth(index);
  };
  const state = async () =>
    JSON.parse(await surface.locator("#interactive-state").textContent());
  const wait = (probe, message) => until(probe, message, timeout);
  const result = async (method, event = "success") => {
    const current = await state();
    return current.events.findLast(
      (e) => e.method === method && e.event === event,
    )?.res;
  };
  const rect = async (target) => {
    const box = await locator(target).boundingBox();
    assert.ok(
      box && box.width > 0 && box.height > 0,
      target + " must have visible geometry",
    );
    return box;
  };
  const mediaInfo = async (tag) =>
    surface.locator(tag).evaluateAll((nodes) =>
      nodes.map((el, index) => {
        const b = el.getBoundingClientRect();
        return {
          index,
          src: el.currentSrc || el.src,
          width: b.width,
          height: b.height,
          x: b.x,
          y: b.y,
          naturalWidth: el.naturalWidth,
          naturalHeight: el.naturalHeight,
          readyState: el.readyState,
          videoWidth: el.videoWidth,
          viewport: innerWidth * innerHeight,
          visible:
            el.checkVisibility({
              checkOpacity: true,
              checkVisibilityCSS: true,
            }) &&
            b.bottom > 0 &&
            b.right > 0 &&
            b.left < innerWidth &&
            b.top < innerHeight,
        };
      }),
    );
  const loadedImage = async (asset) => {
    const images = await mediaInfo("img");
    const dimensions = {
      image1: [400, 300],
      image2: [480, 320],
      image3: [560, 360],
    }[asset];
    const image = images.find(
      (i) =>
        i.visible &&
        i.naturalWidth > 0 &&
        i.width * i.height >= i.viewport * 0.08 &&
        (!dimensions ||
          (i.naturalWidth === dimensions[0] &&
            i.naturalHeight === dimensions[1])),
    );
    return image || null;
  };
  // 命中测试分两步：元素自己的 document 里有没有被挡住，以及主 frame 里有没有别的 frame 的
  // 覆盖层盖在同一个屏幕点上（宿主把对话框渲染在 iframe 之外时，第二步才会拦截）。
  const hit = async (target) => {
    const inDocument = await target.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const point = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      let top = el.ownerDocument.elementFromPoint(point.x, point.y);
      while (top && top.shadowRoot) {
        const inner = top.shadowRoot.elementFromPoint(point.x, point.y);
        if (!inner || inner === top) break;
        top = inner;
      }
      return (
        top === el ||
        el.contains(top) ||
        Boolean(top?.matches("button,[role=button]") && top.contains(el))
      );
    });
    if (!inDocument) return false;
    // 单 frame 宿主、或目标本身就在顶层 frame 时，document 内判断已经足够；只有目标位于
    // iframe 内才需要问主 frame 有没有别的 frame 的覆盖层盖在同一个屏幕点上。
    const inTopFrame = await target.evaluate(() => window === window.top);
    if (surface === page.mainFrame() || inTopFrame) return true;
    const box = await target.boundingBox();
    if (!box) return false;
    const covered = await page.evaluate(
      ({ x, y }) => {
        const top = document.elementFromPoint(x, y);
        if (!top) return false;
        return !(top.tagName === "IFRAME" || top.tagName === "FRAME");
      },
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    return !covered;
  };
  const assertSubset = (actual, expected) => {
    for (const [key, value] of Object.entries(expected))
      assert.deepEqual(actual[key], value, key);
  };
  for (const [index, step] of scenario.steps.entries()) {
    const observation = { action: step.action };
    try {
      switch (step.action) {
        case "click":
          if (step.target === "hide-feedback") {
            await publicCall(
              scenario.fixture.method === "showToast"
                ? "hideToast"
                : "hideLoading",
              {},
            );
          } else {
            const control = await controlFor(step.target);
            await control.waitFor({ state: "visible", timeout });
            assert.ok(await hit(control), step.target + " is not hit-testable");
            if (scenario.steps[index + 1]?.action === "upload") {
              fileChooser = page.waitForEvent("filechooser", { timeout });
              fileChooser.catch(() => {});
            }
            if (step.target === "place")
              selectedPlaceText = (await control.innerText()).trim();
            await control.click({ timeout });
          }
          break;
        case "overlay": {
          overlay = await overlayFor();
          await overlay.waitFor({ state: "visible", timeout });
          let previousBox,
            unchangedSince = Date.now();
          const box = await wait(async () => {
            const current = await overlay.boundingBox();
            const signature = JSON.stringify(current);
            if (signature !== previousBox) {
              previousBox = signature;
              unchangedSince = Date.now();
            }
            return current && Date.now() - unchangedSince >= 120
              ? current
              : null;
          }, "Overlay geometry did not settle after opening");
          const view = await surface.evaluate(() => ({
            w: innerWidth,
            h: innerHeight,
          }));
          assert.ok(
            box && box.width * box.height > view.w * view.h * 0.08,
            "Overlay has no reasonable visible area",
          );
          assert.equal(
            await hit(locator("underlay")),
            false,
            "Overlay exposes the underlying button to pointer input",
          );
          observation.rect = box;
          break;
        }
        case "dismiss-backdrop": {
          const box = await overlay.boundingBox();
          const frame = await surfaceBounds();
          const underlying = await locator("underlay").boundingBox();
          const overlapsUnderlay = (p) =>
            Boolean(
              underlying &&
                p.x >= underlying.x &&
                p.x <= underlying.x + underlying.width &&
                p.y >= underlying.y &&
                p.y <= underlying.y + underlying.height,
            );
          const candidates = [];
          const topGap = box.y - frame.y;
          const bottomGap = frame.y + frame.height - (box.y + box.height);
          if (topGap > 30)
            candidates.push({
              x: frame.x + frame.width / 2,
              y: frame.y + topGap / 2,
            });
          if (bottomGap > 30)
            candidates.push({
              x: frame.x + frame.width / 2,
              y: box.y + box.height + bottomGap / 2,
            });
          candidates.push(
            { x: frame.x + 6, y: frame.y + 6 },
            { x: frame.x + frame.width - 6, y: frame.y + 6 },
            { x: frame.x + 6, y: frame.y + frame.height - 6 },
            { x: frame.x + frame.width - 6, y: frame.y + frame.height - 6 },
          );
          const point = candidates.find((p) => !overlapsUnderlay(p));
          assert.ok(point, "Backdrop point overlaps fixture controls");
          await page.mouse.click(point.x, point.y);
          break;
        }
        case "bottom-visible": {
          const b = await surface.locator("#bottom-marker").boundingBox();
          const frame = await surfaceBounds();
          assert.ok(
            b && b.y >= frame.y && b.y < frame.y + frame.height,
            "onReachBottom fired without reaching the visible bottom",
          );
          break;
        }
        case "closed":
          await wait(
            async () => (await (overlay || locator("dialog")).count()) === 0,
            "Overlay was hidden instead of unmounted",
          );
          break;
        case "callback": {
          const start = callbackCursors.get(step.method) || 0;
          const events = await wait(async () => {
            const all = (await state()).events
              .filter((e) => e.method === step.method)
              .slice(start);
            const completeIndex = all.findIndex((e) => e.event === "complete");
            return completeIndex >= 0 ? all.slice(0, completeIndex + 1) : null;
          }, step.method + " did not deliver complete");
          callbackCursors.set(step.method, start + events.length);
          assert.deepEqual(
            events.map((e) => e.event),
            [step.event, "complete"],
          );
          assert.ok(
            events[0].res.errMsg.startsWith(
              step.method + ":" + (step.event === "success" ? "ok" : "fail"),
            ),
          );
          if (step.cancel) assert.match(events[0].res.errMsg, /cancel/i);
          if (step.authDeny) assert.match(events[0].res.errMsg, /auth deny/i);
          observation.events = events;
          break;
        }
        case "call": {
          const reply = await publicCall(step.method, step.options || {});
          observation.result = reply ?? null;
          break;
        }
        case "image": {
          const info = await wait(
            () => loadedImage(step.asset),
            "Preview image failed loading, has wrong src, or occupies less than 8% of the viewport",
          );
          media = surface.locator("img").nth(info.index);
          lastImage = info.src;
          observation.image = info;
          break;
        }
        case "image-changed": {
          const info = await wait(async () => {
            const i = await loadedImage();
            return i && i.src !== lastImage ? i : null;
          }, "Real navigation click did not change image src");
          media = surface.locator("img").nth(info.index);
          lastImage = info.src;
          observation.image = info;
          break;
        }
        case "hit-media":
          assert.ok(
            await hit(media),
            "elementFromPoint missed preview media (pointer-events or stacking defect)",
          );
          assert.equal(
            await hit(locator("underlay")),
            false,
            "Preview layer exposes the underlying button",
          );
          break;
        case "local-file":
          assert.match((await state()).localPath || "", /^wxfile:\/\//);
          break;
        case "dismiss-media":
          await media.click({ timeout });
          break;
        case "media-closed":
          await wait(
            async () => !(await loadedImage()),
            "Preview image remains visible",
          );
          assert.equal(
            await media.count(),
            0,
            "Dismissed media must be unmounted",
          );
          break;
        case "video": {
          const info = await wait(
            async () =>
              (await mediaInfo("video")).find(
                (v) =>
                  v.visible &&
                  v.width * v.height >= v.viewport * 0.08 &&
                  v.videoWidth > 0 &&
                  v.readyState >= 2,
              ),
            "Mixed preview video did not decode",
          );
          const video = surface.locator("video").nth(info.index);
          assert.ok(await hit(video), "Video is not hit-testable");
          observation.video = info;
          break;
        }
        case "upload": {
          assert.ok(fileChooser, "File selection must follow a real click");
          const chooser = await fileChooser;
          await chooser
            .element()
            .setInputFiles(path.join(root, assetPaths[step.asset]));
          break;
        }
        case "file-result": {
          const chosen = await result(step.method);
          const current = await state();
          assert.match(current.filePath || "", /^wxfile:\/\//);
          if (step.method === "chooseImage") {
            assert.equal(chosen.tempFilePaths.length, 1);
            assert.equal(chosen.tempFiles.length, 1);
            assert.ok(chosen.tempFiles[0].size > 0);
          } else if (step.method === "chooseVideo") {
            for (const field of ["size", "width", "height", "duration"])
              assert.ok(chosen[field] > 0, field);
          } else {
            assert.equal(chosen.tempFiles.length, 1);
            assert.ok(chosen.tempFiles[0].size > 0);
          }
          observation.result = chosen;
          break;
        }
        case "image-info": {
          const info = await result("getImageInfo");
          assertSubset(info, { width: 400, height: 300 });
          observation.result = info;
          break;
        }
        case "download": {
          if (step.authorize === "deny") {
            let downloaded = false;
            const mark = () => { downloaded = true; };
            page.on("download", mark);
            try {
              await locator("run").click({ timeout });
              const decision = locator("deny");
              await decision.waitFor({ state: "visible", timeout });
              await decision.click({ timeout });
              // Negative window: a denied authorization must never emit a download.
              await new Promise((resolve) => setTimeout(resolve, 300));
              assert.equal(downloaded, false, "Denied album authorization still downloaded");
            } finally {
              page.off("download", mark);
            }
            observation.denied = true;
            break;
          }
          const downloadPromise = page.waitForEvent("download", { timeout });
          downloadPromise.catch(() => {});
          await locator("run").click({ timeout });
          if (step.authorize) {
            assert.equal(step.authorize, "allow", "download needs an approved authorization");
            const decision = locator("allow");
            await decision.waitFor({ state: "visible", timeout });
            await decision.click({ timeout });
          }
          const download = await downloadPromise;
          assert.equal(await download.failure(), null);
          const data = fs.readFileSync(await download.path());
          assert.deepEqual(
            data,
            fs.readFileSync(path.join(root, assetPaths.image1)),
            "Download bytes differ from the image",
          );
          observation.bytes = data.length;
          break;
        }
        case "document": {
          const visibleDocument = overlay.getByText("Conformance document", {
            exact: true,
          });
          await visibleDocument.waitFor({ state: "visible", timeout });
          assert.ok(await hit(visibleDocument));
          break;
        }
        case "text":
          await surface
            .getByText(step.text, { exact: true })
            .waitFor({ state: "visible", timeout });
          break;
        case "text-exclusive": {
          const present = surface.getByText(step.text, { exact: true });
          await present.first().waitFor({ state: "visible", timeout });
          assert.equal(
            await surface.getByText(step.absent, { exact: true }).count(),
            0,
            "Replaced feedback is still mounted: " + step.absent,
          );
          break;
        }
        case "text-gone": {
          const startedAt = Date.now();
          const limit = step.maxMs ? Math.min(timeout, step.maxMs) : timeout;
          await until(
            async () =>
              (await surface.getByText(step.text, { exact: true }).count()) ===
              0,
            step.maxMs
              ? "Feedback DOM was not removed within " + step.maxMs + "ms"
              : "Feedback DOM was not removed",
            limit,
          );
          const elapsed = Date.now() - startedAt;
          if (step.minMs) {
            assert.ok(
              elapsed >= step.minMs,
              "Feedback DOM disappeared too early (" +
                elapsed +
                "ms < " +
                step.minMs +
                "ms)",
            );
          }
          observation.elapsedMs = elapsed;
          break;
        }
        case "location-result": {
          const location = await result(step.method);
          assert.equal(typeof location.name, "string");
          assert.ok(location.name.length);
          assert.equal(typeof location.address, "string");
          assert.ok(location.address.length);
          assert.ok(
            selectedPlaceText && selectedPlaceText.includes(location.name),
            "Returned place does not match the visible selection",
          );
          assert.ok(
            Number.isFinite(location.latitude) &&
              Math.abs(location.latitude) <= 90,
          );
          assert.ok(
            Number.isFinite(location.longitude) &&
              Math.abs(location.longitude) <= 180,
          );
          observation.result = location;
          break;
        }
        case "fill":
          await locator(step.target).fill(step.value, { timeout });
          break;
        case "type": {
          const target = locator(step.target);
          if (step.click !== false) {
            await target.scrollIntoViewIfNeeded({ timeout });
            await target.click({ timeout });
          }
          gestureEventStart = (await state()).events.length;
          await page.keyboard.type(step.text);
          break;
        }
        case "keys": {
          gestureEventStart = (await state()).events.length;
          for (const key of step.keys) await page.keyboard.press(key);
          break;
        }
        case "input-value": {
          const target = locator(step.target);
          const field = target.locator("input, textarea").first();
          const value = (await field.count())
            ? await field.inputValue()
            : await target.inputValue();
          assert.equal(value, step.value);
          break;
        }
        case "modal-result": {
          const modal = await result("showModal");
          assertSubset(modal, { confirm: step.confirm, cancel: !step.confirm });
          if (step.content !== undefined)
            assert.equal(modal.content, step.content);
          observation.result = modal;
          break;
        }
        case "action-result":
          assert.equal((await result("showActionSheet")).tapIndex, step.index);
          break;
        case "probe-underlay": {
          const before = (await state()).underlay;
          const control = locator("underlay");
          await control.click({ timeout });
          await wait(
            async () => (await state()).underlay === before + 1,
            "Underlying button is broken even without a mask",
          );
          break;
        }
        case "blocked-underlay": {
          const before = (await state()).underlay;
          const control = locator("underlay");
          const box = await rect("underlay");
          assert.equal(
            await hit(control),
            false,
            "Masked feedback exposes the underlying button to hit testing",
          );
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          // This negative observation window catches delayed tap delivery through a mask.
          await new Promise((resolve) => setTimeout(resolve, 250));
          assert.equal(
            (await state()).underlay,
            before,
            "Mask allowed an underlying tap",
          );
          break;
        }
        case "pick": {
          const selections =
            controls["picker." + step.mode] ||
            {
              selector: [{ role: "option", name: "^Beta$" }],
              multiSelector: [
                { role: "option", name: "^Beta$" },
                { role: "option", name: "^Two$" },
              ],
              time: [
                {
                  role: "spinbutton",
                  name: "hour|小时|时",
                  value: "11",
                  textFallback: "11",
                  column: 0,
                  columns: 2,
                },
                {
                  role: "spinbutton",
                  name: "minute|分钟|分",
                  value: "30",
                  textFallback: "30",
                  column: 1,
                  columns: 2,
                },
              ],
              date: [
                {
                  role: "spinbutton",
                  name: "year|年",
                  value: "2026",
                  textFallback: "2026",
                  column: 0,
                  columns: 3,
                },
                {
                  role: "spinbutton",
                  name: "month|月",
                  value: "2",
                  textFallback: "02",
                  column: 1,
                  columns: 3,
                },
                {
                  role: "spinbutton",
                  name: "day|日",
                  value: "3",
                  textFallback: "03",
                  column: 2,
                  columns: 3,
                },
              ],
              region: [
                { role: "option", name: "^广东省$" },
                { role: "option", name: "^广州市$" },
                { role: "option", name: "^天河区$" },
              ],
            }[step.mode];
          for (const selection of selections) {
            let option = selection.text
              ? overlay.getByText(selection.text, { exact: true })
              : overlay.getByRole(selection.role, {
                  name: new RegExp(selection.name, "i"),
                });
            if (
              !selection.text &&
              !selection.value &&
              (await option.count()) === 0
            )
              option = overlay.getByText(new RegExp(selection.name, "i"));
            if (selection.textFallback && (await option.count()) === 0) {
              const panel = await overlay.evaluate((el) => {
                const b = el.getBoundingClientRect();
                return { x: b.x, y: b.y, width: b.width, height: b.height };
              });
              const rows = await overlay.locator("*").evaluateAll((nodes) =>
                nodes
                  .filter(
                    (el) =>
                      !el.children.length &&
                      /^\d{1,4}(?:年|月|日|时|分)?$/.test(
                        el.textContent.trim(),
                      ),
                  )
                  .map((el) => {
                    const b = el.getBoundingClientRect();
                    return {
                      value: Number(
                        el.textContent.trim().replace(/[^\d]/g, ""),
                      ),
                      x: b.x + b.width / 2,
                      y: b.y + b.height / 2,
                    };
                  }),
              );
              const column = rows.filter(
                (row) =>
                  row.x >=
                    panel.x +
                      (panel.width * selection.column) / selection.columns &&
                  row.x <
                    panel.x +
                      (panel.width * (selection.column + 1)) /
                        selection.columns &&
                  row.y > panel.y &&
                  row.y < panel.y + panel.height,
              );
              const center = panel.y + panel.height * 0.6;
              column.sort(
                (a, b) => Math.abs(a.y - center) - Math.abs(b.y - center),
              );
              assert.ok(
                column.length,
                "Picker has no readable numeric wheel column",
              );
              const ys = [...new Set(column.map((row) => row.y))].sort(
                (a, b) => a - b,
              );
              const rowHeight = Math.min(
                ...ys
                  .slice(1)
                  .map((y, i) => y - ys[i])
                  .filter((gap) => gap > 4),
              );
              const delta = Number(selection.textFallback) - column[0].value;
              if (delta) {
                assert.ok(
                  Number.isFinite(rowHeight),
                  "Picker wheel row height is not observable",
                );
                const globalPanel = await overlay.boundingBox();
                await page.mouse.move(
                  globalPanel.x +
                    (globalPanel.width * (selection.column + 0.5)) /
                      selection.columns,
                  globalPanel.y + globalPanel.height * 0.6,
                );
                await page.mouse.wheel(0, delta * rowHeight);
              }
              const labelPattern = new RegExp(
                "^(?:" +
                  selection.textFallback +
                  "|" +
                  Number(selection.textFallback) +
                  ")(?:年|月|日|时|分)?$",
              );
              const labels = overlay.getByText(labelPattern);
              await wait(
                async () => (await labels.count()) > 0,
                "Picker wheel did not reveal " + selection.textFallback,
              );
              const boxes = await labels.evaluateAll((nodes) =>
                nodes.map((el, index) => ({
                  index,
                  x:
                    el.getBoundingClientRect().left +
                    el.getBoundingClientRect().width / 2,
                })),
              );
              const box = panel;
              const match = boxes.find(
                (b) =>
                  b.x >=
                    box.x +
                      (box.width * selection.column) / selection.columns &&
                  b.x <
                    box.x +
                      (box.width * (selection.column + 1)) / selection.columns,
              );
              assert.ok(
                match,
                "Picker has no visible option in column " +
                  selection.column +
                  ": " +
                  selection.textFallback,
              );
              await labels.nth(match.index).click({ timeout });
            } else if (selection.value !== undefined)
              await option.fill(selection.value, { timeout });
            else await option.click({ timeout });
          }
          break;
        }
        case "picker-result": {
          const event = await wait(
            async () =>
              (await state()).events.find(
                (e) => e.method === "picker" && e.event === "change",
              ),
            "Picker did not emit change",
          );
          assert.deepEqual(
            event.res.value,
            {
              selector: 1,
              multiSelector: [1, 1],
              time: "11:30",
              date: "2026-02-03",
              region: ["广东省", "广州市", "天河区"],
            }[step.mode],
          );
          observation.result = event.res;
          break;
        }
        case "fixed-before":
          fixedTop = (await rect("fixed-probe")).y;
          break;
        case "wheel": {
          const box = step.target
            ? await rect(step.target)
            : await surfaceBounds();
          await page.mouse.move(
            box.x + box.width / 2,
            box.y + box.height * 0.7,
          );
          await page.mouse.wheel(0, step.delta);
          break;
        }
        case "scrolled": {
          const current = await wait(async () => {
            const s = await state();
            return s.scrollTop >= step.minimum ? s : null;
          }, "Page did not physically scroll or did not deliver onPageScroll");
          const marker = await surface.locator("#bottom-marker").boundingBox();
          assert.ok(
            marker &&
              initialBottom &&
              initialBottom.y - marker.y >= step.minimum - 1,
            "Scroll callback fired without actual content displacement",
          );
          observation.scrollTop = current.scrollTop;
          break;
        }
        case "fixed-after": {
          const top = (await rect("fixed-probe")).y;
          assert.equal(
            top,
            fixedTop,
            "position:fixed moved with the scrolling page",
          );
          observation.delta = top - fixedTop;
          break;
        }
        case "no-event":
          assert.equal(
            (await state()).events.some((e) => e.event === step.event),
            false,
          );
          break;
        case "drag": {
          await locator(step.target).scrollIntoViewIfNeeded({ timeout });
          const box = await rect(step.target);
          const frame = await surfaceBounds();
          const start = {
            x: box.x + box.width * (step.dx < 0 ? 0.85 : 0.3),
            y: box.y + Math.min(box.height * 0.3, 70),
          };
          const end = {
            x: Math.max(
              frame.x + 1,
              Math.min(frame.x + frame.width - 1, start.x + step.dx),
            ),
            y: Math.max(
              frame.y + 1,
              Math.min(frame.y + frame.height - 1, start.y + step.dy),
            ),
          };
          assert.ok(
            await hit(locator(step.target)),
            "Gesture target is not hit-testable",
          );
          gestureEventStart = (await state()).events.length;
          const session = await page.context().newCDPSession(page);
          try {
            await session.send("Input.dispatchTouchEvent", {
              type: "touchStart",
              touchPoints: [start],
            });
            for (let i = 1; i <= 16; i++) {
              await session.send("Input.dispatchTouchEvent", {
                type: "touchMove",
                touchPoints: [
                  {
                    x: start.x + ((end.x - start.x) * i) / 16,
                    y: start.y + ((end.y - start.y) * i) / 16,
                  },
                ],
              });
              await new Promise((resolve) => setTimeout(resolve, 16));
            }
            await session.send("Input.dispatchTouchEvent", {
              type: "touchEnd",
              touchPoints: [],
            });
          } finally {
            await session.detach();
          }
          break;
        }
        case "event": {
          const event = await wait(
            async () =>
              (await state()).events
                .slice(gestureEventStart)
                .find(
                  (e) =>
                    e.event === step.event &&
                    (!step.touch || e.res.source === "touch") &&
                    (!step.minScroll || e.res.scrollTop >= step.minScroll) &&
                    (!step.detail ||
                      Object.entries(step.detail).every(
                        ([key, value]) =>
                          e.res[key] === value ||
                          JSON.stringify(e.res[key]) === JSON.stringify(value),
                      )),
                ),
            "Missing real-input event " + step.event,
          );
          if (step.detail) assertSubset(event.res, step.detail);
          if (step.minScroll) assert.ok(event.res.scrollTop >= step.minScroll);
          observation.event = event;
          break;
        }
        case "slide-visible": {
          const viewport = await rect("swiper");
          const slide = surface.getByText("Second slide", { exact: true });
          const box = await slide.boundingBox();
          assert.ok(
            box &&
              box.width > 0 &&
              box.x >= viewport.x - 1 &&
              box.x + box.width <= viewport.x + viewport.width + 1,
            "Swiper callback changed index without bringing the second slide into view",
          );
          assert.ok(
            await hit(slide),
            "Second slide is covered or outside the hit-testable viewport",
          );
          break;
        }
        case "rect-before":
          beforeRect = await rect(step.target);
          break;
        case "moved": {
          const after = await wait(async () => {
            const b = await rect(step.target);
            return Math.hypot(b.x - beforeRect.x, b.y - beforeRect.y) >=
              step.minimum
              ? b
              : null;
          }, "Callback fired without moving the visible element");
          observation.rect = after;
          break;
        }
        default:
          throw new Error("Unknown interactive action " + step.action);
      }
      observed.push({ ...observation, passed: true });
    } catch (error) {
      observed.push({
        ...observation,
        passed: false,
        error: String(error.message || error),
      });
      error.observed = observed;
      error.state = await state().catch(() => null);
      throw error;
    }
  }
  return { checks: observed, state: await state() };
}
