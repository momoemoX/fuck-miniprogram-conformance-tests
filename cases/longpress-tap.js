const { update, query, waitUntil, delay } = require("./support");
const { driverEnabled, drive } = require("./driver");

// Real-touch arbitration between tap and longpress over fixtures/longpress-tap.wxml.
// The driver (tools/devtools/run.cjs) performs the gesture because page scripts cannot
// synthesise touches, so the case is gated on driverEnabled().
//
// Contract (official event-binding docs, WXML event docs):
//   - bindlongpress receives a long press; once longpress is delivered the trailing tap
//     is suppressed, so a node binding both events sees only longpress;
//   - a node that binds only tap has no longpress handler to consume the gesture, so the
//     same press still completes as a tap;
//   - a delivered gesture must not be duplicated afterwards (the trailing delay below is
//     the negative window for both boxes).
// The trace entries are event.type strings appended by the page handlers listed in
// NEW-CASE-WIRING.md (onTapOnlyTap / onLongpressBoundTap / onLongpressBound) into
// page.longpressTrace, which the case installs and removes like the existing
// switchTrace/controlGroupTrace pattern.
async function longpressTap(page, check) {
  if (!driverEnabled()) return;

  await check(
    "event.longpress-tap-arbitration",
    { tapOnly: ["tap"], bound: ["longpress"] },
    async () => {
      page.longpressTrace = [];
      try {
        await update(page, { longpressTapMounted: true });
        await waitUntil(
          async () => {
            const tapOnly = await query(page, "#tap-only-box", { id: true });
            const bound = await query(page, "#longpress-bound-box", { id: true });
            return Boolean(tapOnly && bound);
          },
          { timeout: 3000 },
        );

        // Tap-only box: no longpress handler exists, so the 350ms press still ends as tap.
        await drive("#tap-only-box", "longpress");
        await waitUntil(() => page.longpressTrace.length >= 1);
        await delay(300);
        const tapOnlyTrace = page.longpressTrace.slice();
        page.longpressTrace.length = 0;

        // Bound box: longpress is delivered and must suppress the trailing tap.
        await drive("#longpress-bound-box", "longpress");
        await waitUntil(() => page.longpressTrace.indexOf("longpress") !== -1);
        await delay(300);
        return { tapOnly: tapOnlyTrace, bound: page.longpressTrace.slice() };
      } finally {
        await update(page, { longpressTapMounted: false });
        delete page.longpressTrace;
      }
    },
  );
}

module.exports = { longpressTap };
