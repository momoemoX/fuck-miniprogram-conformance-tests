const { update, query, waitUntil, settled, delay } = require("./support");

// RENDER-07 的 Layer 1 半边：真实滚动下的固定视口不变量、pageScrollTo 移动内容、
// swiper 程序化切换的 change / animationfinish、movable-view 的几何与 change 事件、
// picker-view 的值变化。真实手势（拖拽、惯性、下拉）仍由 interactive/cases/d.json 覆盖。
async function renderGesture(page, check) {
  const scrollTo = (scrollTop) =>
    new Promise((resolve, reject) => wx.pageScrollTo({ scrollTop, success: resolve, fail: reject }));

  await check("render.fixed-viewport-invariant", [0], async () => {
    try {
      await update(page, { gestureMounted: true, fixedTop: 40, contentTop: 400, renderSwiperCurrent: 0 });
      const before = await query(page, "#fixed-viewport-probe", { rect: true });
      await scrollTo(300);
      const after = await query(page, "#fixed-viewport-probe", { rect: true });
      return [Math.round(after.top - before.top)];
    } finally {
      await update(page, { gestureMounted: false });
      await scrollTo(0);
    }
  });

  await check("render.page-scroll-moves-content", [300, true], async () => {
    try {
      await update(page, { gestureMounted: true, contentTop: 400 });
      const before = await query(page, "#scroll-content-probe", { rect: true });
      await scrollTo(300);
      const after = await query(page, "#scroll-content-probe", { rect: true });
      return [Math.round(before.top - after.top), after.top < before.top];
    } finally {
      await update(page, { gestureMounted: false });
      await scrollTo(0);
    }
  });

  await check(
    "render.swiper-change-and-animationfinish",
    [
      { kind: "change", current: 2, source: "", currentItemId: "c" },
      { kind: "animationfinish", current: 2, source: "", currentItemId: "c" },
    ],
    async () => {
      page.renderSwiperTrace = [];
      try {
        await update(page, { gestureMounted: true, renderSwiperCurrent: 0 });
        await settled(() => page.renderSwiperTrace || [], { quietMs: 100 });
        page.renderSwiperTrace.length = 0;
        await update(page, { renderSwiperCurrent: 2 });
        await waitUntil(() =>
          (page.renderSwiperTrace || []).some(
            (entry) => entry.kind === "animationfinish" && entry.current === 2,
          ),
        );
        return page.renderSwiperTrace.slice();
      } finally {
        delete page.renderSwiperTrace;
        await update(page, { gestureMounted: false, renderSwiperCurrent: 0 });
      }
    },
  );

  await check("render.movable-view-change-event", [24, 18, ""], async () => {
    page.movableTrace = [];
    try {
      await update(page, { movableMounted: true, movableX: 0, movableY: 0 });
      await settled(() => page.movableTrace || [], { quietMs: 120 });
      page.movableTrace.length = 0;
      await update(page, { movableX: 24, movableY: 18 });
      // 等几何稳定后再取最后一条 change，避免抓到动画中间的位移
      await waitUntil(async () => {
        const area = await query(page, "#movable-area-box", { rect: true });
        const view = await query(page, "#movable-view-probe", { rect: true });
        if (!area || !view) return null;
        return Math.round(view.left - area.left) === 24 && Math.round(view.top - area.top) === 18
          ? true
          : null;
      });
      await settled(() => page.movableTrace || [], { quietMs: 120 });
      const trace = page.movableTrace || [];
      if (!trace.length) return [null, null, null];
      const detail = trace[trace.length - 1];
      return [Math.round(detail.x), Math.round(detail.y), detail.source || ""];
    } finally {
      delete page.movableTrace;
      await update(page, { movableMounted: false, movableX: 0, movableY: 0 });
    }
  });

  // picker-view：程序化改 value 不派发 bindchange（与 picker-view.mount-no-change 同源），
  // 真实滚轮选择由 interactive/cases/d.json 的 picker-view.wheel 覆盖。
  await check("render.picker-view-value-no-change", [0], async () => {
    page.pickerViewTrace = [];
    try {
      await update(page, { pickerViewMounted: true, pickerViewValue: [0] });
      await settled(() => page.pickerViewTrace || [], { quietMs: 120 });
      page.pickerViewTrace.length = 0;
      await update(page, { pickerViewValue: [1] });
      await delay(300);
      return [(page.pickerViewTrace || []).length];
    } finally {
      delete page.pickerViewTrace;
      await update(page, { pickerViewMounted: false, pickerViewValue: [0] });
    }
  });
}

module.exports = { renderGesture };
