const { update, waitUntil, settled } = require("./support");
const { driverEnabled } = require("./driver");

//  (swiper): programmatic current-controlled transition over #driver-swiper.
// Synthetic touch drags cannot drive native swiper/scroll-view gestures in 3.7.12
// automator.
//
// Documented (official WeChat component docs; fixtures/spec-matrix.json RENDER-01):
//   - swiper fires change when the displayed item changes and animationfinish when the
//     transition completes; detail carries current, source ("" for programmatic updates)
//     and currentItemId (the item-id of the now-current swiper-item).
async function controlsSwiperScroll(page, check) {
  if (!driverEnabled()) return;

  await check("swiper.current-controlled", [{ kind: "change", current: 2, source: "", currentItemId: "c" }, { kind: "animationfinish", current: 2, source: "", currentItemId: "c" }], async () => {
    page.swiperTrace = [];
    try {
      await update(page, { driverSwiperCurrent: 0, driverSwiperCircular: false, driverSwiperAutoplay: false });
      await settled(() => page.swiperTrace || [], { quietMs: 100 });
      page.swiperTrace.length = 0;
      await update(page, { driverSwiperCurrent: 2 });
      await waitUntil(() => (page.swiperTrace || []).some((entry) => entry.kind === "animationfinish" && entry.current === 2));
      await settled(() => page.swiperTrace, { quietMs: 150 });
      return page.swiperTrace.slice();
    } finally {
      delete page.swiperTrace;
      await update(page, { driverSwiperCurrent: 0 });
    }
  });
}

module.exports = { controlsSwiperScroll };
