const { update, waitUntil, settled, delay } = require("./support");
const { driverEnabled, drive } = require("./driver");
const net = require("../fixtures/batch3-fixtures");

//  (slider),  (input),  (textarea),  (keyboard), 
// (navigator),  (image load/error),  (progress activeend, icon size).
// Tap/input/blur gestures are performed by the automation driver (page scripts cannot
// synthesise touches), so the group is gated on driverEnabled().
//
// Documented (official WeChat component docs;
// sources in fixtures/spec-matrix.json RENDER-01/NET-04/ROUTE-01/NET-03):
//   - slider fires bindchanging while dragging and bindchange with {value} on release,
//     with the value snapped to step and clamped to [min, max];
//   - input fires bindinput with {value, cursor} on each keystroke, truncates at the
//     documented maxlength, fires bindconfirm on keyboard confirm and bindblur with
//     {value, height} on blur;
//   - textarea mirrors input;
//   - getSelectedTextRange (documented: requires a focused input) and hideKeyboard;
//   - navigator with open-type="navigate" performs navigateTo to its url;
//   - image bindload detail carries {width, height} of the decoded image and binderror
//     fires with an errMsg for a broken src;
//   - progress fires bindactiveend with {curPercent} when the active animation reaches
//     the target percent (documented 2.9.0+);
//   - icon size attribute scales the rendered box.
// detail shapes and values are 3.7.12 measurements recorded per case.
async function controlsInputs(page, check) {
  if (!driverEnabled()) return;

  await check("input.input-event-detail", { typedValue: "suite-input", valueMatches: true, secondValue: "suite-input-over-max-length" }, async () => {
    page.inputTrace = [];
    try {
      // Documented: bindinput fires with event.detail.value on input. Note that
      // miniprogram-automator Element.input() injects values directly and does not
      // trigger native IME maxlength truncation or caret tracking, so the case asserts
      // value delivery across sequential inputs rather than automator-specific cursor/maxlength.
      await drive("#native-input", "input", net.inputText);
      await waitUntil(() => (page.inputTrace || []).some((entry) => entry.value === net.inputAssert), { timeout: 4000 });
      const typed = page.inputTrace.find((entry) => entry.value === net.inputAssert);
      page.inputTrace.length = 0;
      await drive("#native-input", "input", net.inputOverMax);
      await waitUntil(() => (page.inputTrace || []).some((entry) => entry.value === net.inputOverMax), { timeout: 4000 });
      const second = page.inputTrace.find((entry) => entry.value === net.inputOverMax);
      return {
        typedValue: typed && typed.value,
        valueMatches: Boolean(typed && typed.value === net.inputAssert),
        secondValue: second && second.value,
      };
    } finally {
      delete page.inputTrace;
      await update(page, { control: Object.assign({}, page.data.control, { input: 10 }), formEmail: "" });
    }
  });

  await check("input.textarea-mirrors-input", { valueDelivered: true }, async () => {
    page.textareaTrace = [];
    try {
      await drive("#native-textarea", "input", net.textareaText);
      const delivered = await waitUntil(() => (page.textareaTrace || []).some((entry) => entry.value === net.textareaAssert), { timeout: 4000 });
      return { valueDelivered: Boolean(delivered) };
    } finally {
      delete page.textareaTrace;
      await update(page, { textareaValue: "" });
    }
  });

  await check("input.keyboard-selection-range", { start: "number", end: "number" }, async () => {
    page.inputTrace = [];
    try {
      await update(page, { inputFocus: true, formEmail: net.keyboardFocusText });
      await delay(net.keyboardFocusMs);
      const range = await new Promise((resolve, reject) => {
        wx.getSelectedTextRange({ success: resolve, fail: (error) => reject(new Error(error && error.errMsg)) });
      });
      await call2("hideKeyboard");
      await update(page, { inputFocus: false });
      // getSelectedTextRange is documented to require a focused input; the returned
      // caret is NOT guaranteed to sit at the text end on 3.7.12 (measured), so the case
      // asserts only the documented number contract.
      return {
        start: typeof range.start,
        end: typeof range.end,
      };
    } finally {
      await update(page, { inputFocus: false, formEmail: "" });
      delete page.inputTrace;
    }
  });

  await check("navigator.tap-route", { route: "pages/surface/index", from: "navigator-fixture", depthDelta: 1 }, async () => {
    // The fixture navigator navigates to /pages/surface/index?from=navigator-fixture on
    // tap; the case rides the route and asserts the query reached the page, then pops.
    let routeDone = null;
    const listener = (event) => {
      if (String(event.path || "").indexOf("pages/surface/index") !== -1) routeDone = event;
    };
    wx.onAppRouteDone(listener);
    try {
      await drive("#native-navigator", "tap");
      await waitUntil(() => routeDone !== null, { timeout: 6000 });
      const stack = getCurrentPages();
      const top = stack[stack.length - 1];
      const options = (top && top.options) || (top && top.entryOptions) || {};
      return {
        route: top && top.route,
        from: options.from || null,
        depthDelta: stack.length - 1,
      };
    } finally {
      wx.offAppRouteDone(listener);
      const stack = getCurrentPages();
      if (stack.length > 1 && stack[stack.length - 1].route === "pages/surface/index") {
        await new Promise((resolve, reject) => {
          wx.navigateBack({ delta: 1, success: resolve, fail: reject });
        }).catch(() => null);
      }
    }
  });

  await check("image.load-error", { loadDetail: {}, errorFired: true }, async () => {
    page.imageTrace = [];
    try {
      await update(page, { loadImageSrc: "/fixtures/visual-sample.png" });
      await waitUntil(() => (page.imageTrace || []).some((entry) => entry.kind === "load"), { timeout: 4000 });
      const loaded = page.imageTrace.find((entry) => entry.kind === "load");
      page.imageTrace.length = 0;
      await update(page, { loadImageSrc: net.imageMissingSrc });
      await waitUntil(() => (page.imageTrace || []).some((entry) => entry.kind === "error"), { timeout: 4000 });
      const failed = page.imageTrace.find((entry) => entry.kind === "error");
      await update(page, { loadImageSrc: "/fixtures/visual-sample.png" });
      // 3.7.12 delivers an EMPTY load detail (no width/height — quirk); build the object
      // conditionally so undefined-valued keys do not break the exact key-set comparison.
      const loadDetail = {};
      if (loaded && loaded.width !== undefined) loadDetail.width = loaded.width;
      if (loaded && loaded.height !== undefined) loadDetail.height = loaded.height;
      return {
        loadDetail,
        errorFired: Boolean(failed),
      };
    } finally {
      delete page.imageTrace;
      await update(page, { loadImageSrc: "/fixtures/visual-sample.png" });
    }
  });

  await check("progress.activeend-fires", { firedWhenInactive: false, firedWhenActive: true }, async () => {
    page.progressTrace = [];
    try {
      // Documented (progress.html): bindactiveend fires when the active animation completes
      // (detail fields are not documented; 3.7.12 delivers { curPercent: 0 } regardless of
      // target percent). Assert both the inactive negative window and active completion.
      await update(page, { activePercent: 0, activeOn: false });
      page.progressTrace.length = 0;
      await update(page, { activePercent: 50, activeOn: false });
      // Negative window: without active=true, bindactiveend must not fire.
      await delay(400);
      const firedWhenInactive = page.progressTrace.length > 0;
      await update(page, { activePercent: 0, activeOn: false });
      page.progressTrace.length = 0;
      await update(page, { activePercent: 100, activeOn: true });
      const firedWhenActive = await waitUntil(() => (page.progressTrace || []).length >= 1, { timeout: 5000 });
      return { firedWhenInactive, firedWhenActive: Boolean(firedWhenActive) };
    } finally {
      delete page.progressTrace;
      await update(page, { activePercent: 0, activeOn: false });
    }
  });

  await check("icon.size-scales-box", { smallWidth: 20, growsWithSize: true }, async () => {
    await update(page, { iconSize: 20 });
    await waitUntil(async () => {
      const rect = await rectOf(page, "#native-icon");
      return rect && Math.abs(rect.width - 20) <= 3;
    }, { timeout: 3000 });
    const small = await rectOf(page, "#native-icon");
    await update(page, { iconSize: 60 });
    await waitUntil(async () => {
      const rect = await rectOf(page, "#native-icon");
      return rect && Math.abs(rect.width - 60) <= 4;
    }, { timeout: 3000 });
    const large = await rectOf(page, "#native-icon");
    await update(page, { iconSize: 20 });
    return {
      smallWidth: Math.round(small && small.width),
      growsWithSize: Boolean(small && large && large.width > small.width + 20),
    };
  });
}

function call2(method, options) {
  return new Promise((resolve, reject) => {
    wx[method]({
      ...options,
      success: resolve,
      fail: (error) => reject(new Error(error && error.errMsg ? error.errMsg : String(error))),
    });
  });
}

async function rectOf(page, selector) {
  return new Promise((resolve) =>
    page.createSelectorQuery().select(selector).boundingClientRect(resolve).exec(),
  );
}

module.exports = { controlsInputs };
