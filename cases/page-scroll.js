const { call, delay, waitUntil } = require("./support");
const uiFixtures = require("../fixtures/ui-fixtures");

// The suite page carries a 2000px spacer so page-level scrolling can be driven
// through public APIs. Cases restore the scroll position before returning.
async function pageScrollContract(page, check) {
  const trace = () => page.pageScrollTrace || [];
  async function scrollHome() {
    await call(wx, "pageScrollTo", { scrollTop: 0, duration: 0 }).catch(() => null);
    await waitUntil(async () => {
      const offset = await new Promise((resolve) =>
        wx.createSelectorQuery().selectViewport().scrollOffset(resolve).exec(),
      );
      return offset && offset.scrollTop === 0;
    });
  }

  await check("page.scroll-events", [true, true], async () => {
    try {
      page.pageScrollTrace = [];
      await call(wx, "pageScrollTo", { scrollTop: 300, duration: 0 });
      const wentDown = await waitUntil(() =>
        trace().some((value) => typeof value === "number" && value >= 250),
      );
      page.pageScrollTrace = [];
      await call(wx, "pageScrollTo", { scrollTop: 0, duration: 0 });
      const wentUp = await waitUntil(() =>
        trace().some((value) => typeof value === "number" && value <= 20),
      );
      return [!!wentDown, !!wentUp];
    } finally {
      await scrollHome();
    }
  });

  // onReachBottom must depend on the scroll position: nothing while the page rests
  // at the top of its 2000px spacer, then a report once it reaches the end.
  await check("page.reach-bottom", [false, true], async () => {
    try {
      await scrollHome();
      page.pageScrollTrace = [];
      // Negative window: no reach-bottom report while the page stays at the top.
      await delay(500);
      const atTop = trace().indexOf("bottom") !== -1;
      await call(wx, "pageScrollTo", { scrollTop: 99999, duration: 0 });
      const atBottom = await waitUntil(() => trace().indexOf("bottom") !== -1);
      return [atTop, !!atBottom];
    } finally {
      await scrollHome();
    }
  });

  // The suite page enables pull-down refresh in its page configuration, so the
  // programmatic start runs the page's onPullDownRefresh hook.
  await check("ui.pull-down-refresh", [["refresh"], "success"], async () => {
    page.pullDownTrace = [];
    let started = "success";
    try {
      await call(wx, "startPullDownRefresh");
    } catch {
      started = "fail";
    }
    try {
      await waitUntil(() => page.pullDownTrace.length > 0);
      return [page.pullDownTrace.slice(), started];
    } finally {
      await call(wx, "stopPullDownRefresh").catch(() => null);
      await scrollHome();
    }
  });

  // selector form (documented since 2.7.3). The rest position is computed from
  // the node's own rect: scrollTop + rect.top is where the node's top would sit after
  // the page scrolled it to the very top. Expected relations come from the 3.7.12
  // measurement pass; the tolerance absorbs rounding of the animated scroll.
  await check("page.scroll-selector-rest", { restReached: true }, async () => {
    try {
      await scrollHome();
      const before = await new Promise((resolve) =>
        wx.createSelectorQuery().selectViewport().scrollOffset(resolve).exec(),
      );
      const rect = await new Promise((resolve) =>
        page.createSelectorQuery().select(uiFixtures.scrollToSelectorArgs.selector).boundingClientRect(resolve).exec(),
      );
      const expectedTop = before.scrollTop + rect.top;
      // The rest position clamps at the page bottom: maxScroll = scrollHeight -
      // windowHeight (3.7.12 measured: the 2000px spacer clamps the scroll 1536.5).
      const metrics = await new Promise((resolve) =>
        wx.createSelectorQuery().selectViewport().scrollOffset(resolve).exec(),
      );
      void metrics;
      await call(wx, "pageScrollTo", uiFixtures.scrollToSelectorArgs);
      // selectViewport().scrollOffset does not carry windowHeight (measured) — take the
      // viewport height from the documented getWindowInfo field instead.
      const windowHeight = wx.getWindowInfo().windowHeight;
      const reached = await waitUntil(async () => {
        const offset = await new Promise((resolve) =>
          wx.createSelectorQuery().selectViewport().scrollOffset(resolve).exec(),
        );
        if (!offset) return false;
        const maxScroll = offset.scrollHeight - windowHeight;
        return Math.abs(offset.scrollTop - Math.min(expectedTop, maxScroll)) <= 2;
      });
      return { restReached: Boolean(reached) };
    } finally {
      await scrollHome();
    }
  });

  // duration drives an animated scroll — intermediate positions must appear in
  // onPageScroll between the start and the end instead of a single jump.
  await check("page.scroll-selector-animated", { animated: true, finalNearTarget: true }, async () => {
    try {
      await scrollHome();
      page.pageScrollTrace = [];
      await call(wx, "pageScrollTo", uiFixtures.scrollToAnimated);
      await waitUntil(async () => {
        const offset = await new Promise((resolve) =>
          wx.createSelectorQuery().selectViewport().scrollOffset(resolve).exec(),
        );
        return offset && Math.abs(offset.scrollTop - uiFixtures.scrollToAnimated.scrollTop) <= 10;
      });
      await delay(100);
      const values = trace().filter((value) => typeof value === "number");
      const intermediates = values.filter((value) => value > 20 && value < uiFixtures.scrollToAnimated.scrollTop - 20);
      // Frame counts vary with the compositor; assert the relations, never the counts.
      return {
        animated: values.length >= 5 && intermediates.length >= 3,
        finalNearTarget: Math.abs(values[values.length - 1] - uiFixtures.scrollToAnimated.scrollTop) <= 10,
      };
    } finally {
      await scrollHome();
    }
  });


}

module.exports = { pageScrollContract };
