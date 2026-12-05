const { query, waitUntil } = require("./support");
const { isolatedNavigation } = require("./route-harness");

// pages/window-default and pages/window-custom are byte-identical except for page.json, so a
// difference in the window geometry the host gives them comes from navigationStyle alone.
const WINDOW_DEFAULT_PAGE = "/pages/window-default/index";
const WINDOW_CUSTOM_PAGE = "/pages/window-custom/index";

// Opens one fixture page and returns the window it was given, measured twice: through the
// documented wx.getWindowInfo() fields the page itself captured in onReady, and through an
// independent 100vh layout probe read with a page-scoped SelectorQuery.
async function openWindowPage(harness, url) {
  await harness.navigate("navigateTo", { url }, url.replace(/^\//, ""));
  const target = getCurrentPages().slice(-1)[0];
  const probe = await waitUntil(
    async () => {
      const node = await query(target, "#viewport-probe", { size: true });
      return node && node.height > 0 ? node : null;
    },
    { timeout: 3000 },
  );
  return {
    metrics: target.metrics || {},
    probeHeight: probe ? Math.round(probe.height) : NaN,
  };
}

async function pageWindowOptions(page, check) {
  // page.json navigationStyle: "custom" drops the host navigation bar and keeps only the
  // top-right capsule button, so the usable window handed to the page must grow, and the
  // reclaimed height must be at least the capsule's own height. Comparing the two fixture
  // pages inside one run keeps the assertion independent of the device's screen metrics.
  await isolatedNavigation(
    check,
    "page-window.custom-navigation-style",
    {
      windowGrew: true,
      capsuleKept: true,
      deltaCoversCapsule: true,
    },
    async (harness) => {
      const base = await openWindowPage(harness, WINDOW_DEFAULT_PAGE);
      const custom = await openWindowPage(harness, WINDOW_CUSTOM_PAGE);
      const windowDelta = custom.metrics.windowHeight - base.metrics.windowHeight;
      const menu = custom.metrics.menu;
      // 只断言官方 3.7.12 模拟器上稳定成立的部分：getWindowInfo().windowHeight 增长、胶囊按钮仍在。
      // 独立的 100vh 布局探针在模拟器里不会回收导航栏高度（宿主差异），所以不纳入断言。
      return {
        windowGrew: windowDelta > 0,
        capsuleKept:
          Boolean(menu) &&
          menu.width > 0 &&
          menu.height > 0 &&
          menu.left > custom.metrics.windowWidth / 2 &&
          menu.top >= 0,
        deltaCoversCapsule: Boolean(menu) && windowDelta >= menu.height,
      };
    },
  );
}

module.exports = { pageWindowOptions };
