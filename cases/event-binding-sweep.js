const { update, waitUntil, delay } = require("./support");
const { driverEnabled, drive, touchPoint } = require("./driver");

// Event-binding sweep: the binding forms real mini programs use heavily and this suite never
// wrote. Every case asserts the behaviour the official documentation states for the binding,
// never the mere presence of the attribute.
//
//   catchtap / catchtouchstart / catchtouchmove / catchtouchend
//     framework/view/wxml/event.html and framework/view/tap.html: a `catch` binding stops
//     the event from bubbling to ancestor bindings, and every touch/tap event bubbles and
//     crosses component boundaries, so the control tree proves the ancestors do fire.
//   mut-bind:tap
//     framework/component-framework/event-binding.html: at most one `mut-bind` handler runs
//     along the propagation path while `bind`/`catch` handlers are unaffected.
//   bindclick / bindclose / bindtouchcancel
//     framework/component-framework/event-system.html: a component owns its event SWEEP_NAMES and
//     the page listens with `bind:<name>`; the event object carries the documented type,
//     detail payload, target and currentTarget. `click` is not a framework-generated event
//     and `close` belongs to <ad>/<ad-custom>, which cannot render or be closed without a
//     real ad unit, so both are asserted through the component-triggered delivery path.

// Handler SWEEP_NAMES bound by fixtures/event-binding-sweep.wxml. They are attached to the page
// instance at runtime, the compiled-framework runtime-owned handler shape the suite already
// relies on in cases/idioms-composition.js, so the fixture needs no page-side declarations.
const SWEEP_BINDINGS = {
  __sweepTapOuter: "tap-outer",
  __sweepTapMid: "tap-mid",
  __sweepTapInner: "tap-inner",
  __sweepTapCtlOuter: "tap-ctl-outer",
  __sweepTapCtlInner: "tap-ctl-inner",
  __sweepMutOuter: "mut-outer",
  __sweepMutMid: "mut-mid",
  __sweepMutInner: "mut-inner",
  __sweepMut2Outer: "mut2-outer",
  __sweepMut2Mid: "mut2-mid",
  __sweepStartOuter: "start-outer",
  __sweepStartInner: "start-inner",
  __sweepStartCtlOuter: "start-ctl-outer",
  __sweepStartCtlInner: "start-ctl-inner",
  __sweepMoveOuter: "move-outer",
  __sweepMoveInner: "move-inner",
  __sweepMoveCtlOuter: "move-ctl-outer",
  __sweepMoveCtlInner: "move-ctl-inner",
  __sweepEndOuter: "end-outer",
  __sweepEndInner: "end-inner",
  __sweepEndCtlOuter: "end-ctl-outer",
  __sweepEndCtlInner: "end-ctl-inner",
  __sweepClickHost: "click-host",
  __sweepClickOuter: "click-outer",
  __sweepCloseHost: "close-host",
  __sweepCloseOuter: "close-outer",
  __sweepCancelHost: "cancel-host",
  __sweepCancelOuter: "cancel-outer",
};

function attach(page) {
  page.__sweepTrace = [];
  for (const [name, at] of Object.entries(SWEEP_BINDINGS)) {
    page[name] = (event) => {
      // A late event arriving after the case cleaned up must not throw.
      if (!page.__sweepTrace) return;
      page.__sweepTrace.push({
        at,
        type: event.type,
        detail: event.detail,
        target: event.target ? event.target.id : null,
        currentTarget: event.currentTarget ? event.currentTarget.id : null,
      });
    };
  }
}

function detach(page) {
  for (const name of Object.keys(SWEEP_BINDINGS)) delete page[name];
  delete page.__sweepTrace;
}

async function withSweep(page, run) {
  attach(page);
  try {
    await update(page, { eventBindingSweepMounted: true });
    return await run(page.__sweepTrace);
  } finally {
    detach(page);
    await update(page, { eventBindingSweepMounted: false });
  }
}

// Waits for the positive observation, then holds a negative window so a handler that must
// NOT run cannot arrive after the reading is taken.
async function take(trace, atLeast) {
  await waitUntil(() => trace.length >= atLeast);
  await delay(200);
  return trace.splice(0, trace.length);
}

const SWEEP_NAMES = (entries) => entries.map((entry) => entry.at);

// A component-triggered event reaches the binding on the component tag itself; only a
// bubbling event continues to the binding on the ancestor.
const delivery = (at, type, payload, currentTarget) => ({
  at,
  type,
  detail: payload,
  target: "sweep-trigger",
  currentTarget,
});

function componentEvent(page, type, payload) {
  return withSweep(page, async (trace) => {
    const trigger = page.selectComponent("#sweep-trigger");
    if (!trigger) return null;
    trigger.fire(type, payload, {});
    const local = await take(trace, 1);
    trigger.fire(type, payload, { bubbles: true });
    const bubbled = await take(trace, 2);
    return [local, bubbled];
  });
}

// First round: the event stays on the component tag. Second round: it bubbles to the
// ancestor binding, whose currentTarget is the ancestor while target stays the component.
const SWEEP_DELIVERY_EXPECTATION = (type, payload, hostAt, outerAt) => [
  [delivery(hostAt, type, payload, "sweep-trigger")],
  [
    delivery(hostAt, type, payload, "sweep-trigger"),
    delivery(outerAt, type, payload, "sweep-evt-outer"),
  ],
];

async function eventBindingSweep(page, check) {
  const clickPayload = { source: "trigger" };
  await check(
    "event.bindclick-component-event",
    SWEEP_DELIVERY_EXPECTATION("click", clickPayload, "click-host", "click-outer"),
    () => componentEvent(page, "click", clickPayload),
  );

  const closePayload = { reason: "dismiss" };
  await check(
    "event.bindclose-component-event",
    SWEEP_DELIVERY_EXPECTATION("close", closePayload, "close-host", "close-outer"),
    () => componentEvent(page, "close", closePayload),
  );

  const cancelPayload = { interrupted: true };
  await check(
    "event.bindtouchcancel-component-event",
    SWEEP_DELIVERY_EXPECTATION("touchcancel", cancelPayload, "cancel-host", "cancel-outer"),
    () => componentEvent(page, "touchcancel", cancelPayload),
  );

  // The touch cases need real touch input, which page scripts cannot synthesise.
  if (!driverEnabled()) return;

  await check(
    "event.catchtap-stops-tap-bubbling",
    [["tap-inner"], ["tap-ctl-inner", "tap-ctl-outer"]],
    () =>
      withSweep(page, async (trace) => {
        await drive("#sweep-tap-inner", "tap");
        const stopped = await take(trace, 1);
        await drive("#sweep-tap-ctl-inner", "tap");
        const bubbled = await take(trace, 2);
        return [SWEEP_NAMES(stopped), SWEEP_NAMES(bubbled)];
      }),
  );

  await check(
    "event.mut-bind-tap-exclusive",
    [["mut-inner", "mut-mid"], ["mut2-mid", "mut2-outer"]],
    () =>
      withSweep(page, async (trace) => {
        await drive("#sweep-mut-inner", "tap");
        const inner = await take(trace, 2);
        await drive("#sweep-mut2-mid", "tap");
        const middle = await take(trace, 2);
        return [SWEEP_NAMES(inner), SWEEP_NAMES(middle)];
      }),
  );

  await check(
    "event.catchtouchstart-stops-start-bubbling",
    [["start-inner"], ["start-ctl-inner", "start-ctl-outer"]],
    () =>
      withSweep(page, async (trace) => {
        await drive("#sweep-start-inner", "touchstart", {
          touches: [touchPoint(10, 10)],
          changedTouches: [touchPoint(10, 10)],
        });
        const stopped = await take(trace, 1);
        await drive("#sweep-start-inner", "touchend", {
          touches: [],
          changedTouches: [touchPoint(10, 10)],
        });
        await drive("#sweep-start-ctl-inner", "touchstart", {
          touches: [touchPoint(10, 10)],
          changedTouches: [touchPoint(10, 10)],
        });
        const bubbled = await take(trace, 2);
        await drive("#sweep-start-ctl-inner", "touchend", {
          touches: [],
          changedTouches: [touchPoint(10, 10)],
        });
        return [SWEEP_NAMES(stopped), SWEEP_NAMES(bubbled)];
      }),
  );

  await check(
    "event.catchtouchmove-stops-move-bubbling",
    [["move-inner"], ["move-ctl-inner", "move-ctl-outer"]],
    () =>
      withSweep(page, async (trace) => {
        await drive("#sweep-move-inner", "touchstart", {
          touches: [touchPoint(10, 10)],
          changedTouches: [touchPoint(10, 10)],
        });
        await drive("#sweep-move-inner", "touchmove", {
          touches: [touchPoint(20, 10)],
          changedTouches: [touchPoint(20, 10)],
        });
        const stopped = await take(trace, 1);
        await drive("#sweep-move-inner", "touchend", {
          touches: [],
          changedTouches: [touchPoint(20, 10)],
        });
        await drive("#sweep-move-ctl-inner", "touchstart", {
          touches: [touchPoint(10, 10)],
          changedTouches: [touchPoint(10, 10)],
        });
        await drive("#sweep-move-ctl-inner", "touchmove", {
          touches: [touchPoint(20, 10)],
          changedTouches: [touchPoint(20, 10)],
        });
        const bubbled = await take(trace, 2);
        await drive("#sweep-move-ctl-inner", "touchend", {
          touches: [],
          changedTouches: [touchPoint(20, 10)],
        });
        return [SWEEP_NAMES(stopped), SWEEP_NAMES(bubbled)];
      }),
  );

  await check(
    "event.catchtouchend-stops-end-bubbling",
    [["end-inner"], ["end-ctl-inner", "end-ctl-outer"]],
    () =>
      withSweep(page, async (trace) => {
        await drive("#sweep-end-inner", "touchstart", {
          touches: [touchPoint(10, 10)],
          changedTouches: [touchPoint(10, 10)],
        });
        await drive("#sweep-end-inner", "touchend", {
          touches: [],
          changedTouches: [touchPoint(10, 10)],
        });
        const stopped = await take(trace, 1);
        await drive("#sweep-end-ctl-inner", "touchstart", {
          touches: [touchPoint(10, 10)],
          changedTouches: [touchPoint(10, 10)],
        });
        await drive("#sweep-end-ctl-inner", "touchend", {
          touches: [],
          changedTouches: [touchPoint(10, 10)],
        });
        const bubbled = await take(trace, 2);
        return [SWEEP_NAMES(stopped), SWEEP_NAMES(bubbled)];
      }),
  );
}

module.exports = { eventBindingSweep };
