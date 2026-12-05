const { update, query, delay, waitUntil } = require("./support");
const { driverEnabled, drive } = require("./driver");

// WXML directive / alias tokens that real mini programs ship and the suite never exercised:
// `model:value` on a native control, `wx:for-items` (the legacy alias of `wx:for`),
// `wx:else` after an if/elif chain, `capture-bind:tap` / `capture-catch:tap` and
// `mut-bind:tap` on a native tap.
//
// Fixture: fixtures/wxml-alias-directives.wxml, included once by pages/suite/index.wxml.
// Every case mounts it through `aliasMounted` and unmounts it in `finally`; every page data
// field the fixture binds is restored in `finally`, and every handler the fixture names is
// attached to the page instance for the duration of the case only (compiled frameworks own
// their handlers the same way, see cases/idioms-composition.js).
//
// Expected values state the documented behaviour; the 3.7.12 baseline decides whether the
// runtime keeps it. Official pages quoted per case:
//   model:value        https://developers.weixin.qq.com/miniprogram/dev/framework/view/two-way-bindings.html
//   wx:for / for-items https://developers.weixin.qq.com/miniprogram/dev/reference/wxml/list.html
//   wx:else            https://developers.weixin.qq.com/miniprogram/dev/reference/wxml/conditional.html
//   capture-*, mut-*   https://developers.weixin.qq.com/miniprogram/dev/framework/component-framework/event-binding.html

const ALIAS_ITEMS = ["alpha", "beta"];
const ALIAS_TYPED = "typed";
const ALIAS_BASE = { aliasText: "seed", aliasItems: ALIAS_ITEMS.slice(), aliasPhase: 0 };
// Restored when a field did not exist on the page before the case (the fixture is unmounted
// in the same setData, so nothing renders from these values).
const ALIAS_NEUTRAL = { aliasText: "", aliasItems: [], aliasPhase: 0 };

// Handler names the fixture binds, mapped to the labels the traces use. The framework
// resolves a static handler name on the page instance when the event is dispatched, so the
// case can attach them for its own duration.
const ALIAS_LABELS = {
  __aliasCaptureOuter: "capture-outer",
  __aliasCaptureInner: "capture-inner",
  __aliasBindOuter: "bind-outer",
  __aliasBindInner: "bind-inner",
  __aliasStopCatchOuter: "capture-catch-outer",
  __aliasStopCaptureInner: "stop-capture-inner",
  __aliasStopBindOuter: "stop-bind-outer",
  __aliasStopBindInner: "stop-bind-inner",
  __aliasMutOuter: "mut-outer",
  __aliasMutMid: "bind-mid",
  __aliasMutInner: "mut-inner",
};

async function wxmlAliasDirectives(page, check) {
  const values = async (selector) =>
    (await query(page, selector, { dataset: true }, true)).map((node) => node.dataset.value);
  const datasetValue = async (selector) => {
    const node = await query(page, selector, { dataset: true });
    return node ? node.dataset.value : null;
  };
  const inputValue = async () => {
    const node = await query(page, "#alias-model-input", { properties: ["value"] });
    return node ? node.value : null;
  };
  // Waits for the handlers the case expects, then keeps a short negative window open so a
  // handler that must NOT run (capture-catch, suppressed mut-bind) still shows up as a FAIL.
  const settledTrace = async (trace, minimum) => {
    await waitUntil(() => trace.length >= minimum, { timeout: 4000 });
    await delay(300);
    return trace.slice();
  };

  async function isolated(patch, run) {
    const keys = Object.keys(patch);
    const originals = {};
    for (const key of keys) originals[key] = page.data[key];
    const trace = [];
    for (const name of Object.keys(ALIAS_LABELS)) page[name] = () => trace.push(ALIAS_LABELS[name]);
    try {
      await update(page, Object.assign({ aliasMounted: true }, patch));
      const root = await query(page, "#alias-root", { id: true });
      if (!root) {
        throw new Error(
          "fixtures/wxml-alias-directives.wxml is not included by pages/suite/index.wxml",
        );
      }
      return await run(trace);
    } finally {
      for (const name of Object.keys(ALIAS_LABELS)) delete page[name];
      const restore = { aliasMounted: false };
      for (const key of keys) {
        restore[key] = originals[key] === undefined ? ALIAS_NEUTRAL[key] : originals[key];
      }
      await update(page, restore);
    }
  }

  // Documented (two-way-bindings.html): `<input model:value="{{ value }}" />` — a setData of
  // the bound field updates the control and every WXML position bound to the field.
  await check(
    "alias.model-value-parent-update",
    ["seed", "seed", "from-parent", "from-parent"],
    () =>
      isolated(ALIAS_BASE, async () => {
        const before = [await inputValue(), await datasetValue("#alias-model-mirror")];
        await update(page, { aliasText: "from-parent" });
        return [...before, await inputValue(), await datasetValue("#alias-model-mirror")];
      }),
  );

  // Documented (two-way-bindings.html): 如果输入框的值被改变了，this.data.value 也会同时改变 —
  // the direction a plain `value="{{ }}"` binding does not provide, so this case is the one
  // that separates `model:value` from one-way binding. Needs the driver.
  if (driverEnabled()) {
    await check(
      "alias.model-value-input-writeback",
      ["seed", ALIAS_TYPED, ALIAS_TYPED],
      () =>
        isolated(ALIAS_BASE, async () => {
          const before = page.data.aliasText;
          await drive("#alias-model-input", "input", ALIAS_TYPED);
          await waitUntil(() => page.data.aliasText === ALIAS_TYPED, { timeout: 4000 });
          const mirrored = await waitUntil(
            async () => {
              const value = await datasetValue("#alias-model-mirror");
              return value === ALIAS_TYPED ? value : null;
            },
            { timeout: 4000 },
          );
          return [before, page.data.aliasText, mirrored];
        }),
    );
  }

  // The current reference/wxml/list.html documents only `wx:for` (item + index temporary
  // variables, path updates, empty lists); `wx:for-items` is the legacy spelling real apps
  // still ship. The case renders both spellings over the same list and compares them, so the
  // alias is only accepted when it iterates with wx:for's item/index semantics.
  await check(
    "alias.for-items-matches-for",
    [
      ["0:alpha", "1:beta"],
      ["0:alpha", "1:beta"],
      ["0:alpha", "1:gamma"],
      ["0:alpha", "1:gamma"],
      [],
      [],
    ],
    () =>
      isolated(ALIAS_BASE, async () => {
        const snapshot = async () => [await values(".alias-for-items"), await values(".alias-for")];
        const initial = await snapshot();
        await update(page, { "aliasItems[1]": "gamma" });
        const updated = await snapshot();
        await update(page, { aliasItems: [] });
        const emptied = await snapshot();
        return [...initial, ...updated, ...emptied];
      }),
  );

  // Documented (conditional.html): wx:else renders only when the preceding wx:if/wx:elif
  // conditions are all false, and the chain re-enters cleanly when the data goes back.
  await check(
    "alias.else-after-if-elif-chain",
    [["if"], ["elif"], ["else"], ["if"]],
    () =>
      isolated(ALIAS_BASE, async () => {
        const phases = [await values(".alias-branch")];
        for (const phase of [1, 2, 0]) {
          await update(page, { aliasPhase: phase });
          phases.push(await values(".alias-branch"));
        }
        return phases;
      }),
  );

  if (driverEnabled()) {
    // Documented (event-binding.html, 事件的捕获阶段): 捕获阶段位于冒泡阶段之前，且在捕获阶段中，
    // 事件到达节点的顺序与冒泡阶段恰好相反 — outer capture, inner capture, inner bubble,
    // outer bubble for a tap on the inner node.
    await check(
      "alias.capture-bind-tap-phase-order",
      ["capture-outer", "capture-inner", "bind-inner", "bind-outer"],
      () =>
        isolated(ALIAS_BASE, async (trace) => {
          await drive("#alias-capture-inner", "tap");
          return settledTrace(trace, 4);
        }),
    );

    // Documented (event-binding.html): capture-catch 将中断捕获阶段和取消冒泡阶段 — only the
    // outer capture-catch handler runs; the inner capture handler and both bubble handlers
    // stay silent.
    await check(
      "alias.capture-catch-tap-stops-propagation",
      ["capture-catch-outer"],
      () =>
        isolated(ALIAS_BASE, async (trace) => {
          await drive("#alias-stop-inner", "tap");
          return settledTrace(trace, 1);
        }),
    );

    // Documented (event-binding.html, 互斥事件绑定): 一个 mut-bind 触发后，其他节点上的 mut-bind
    // 绑定函数不会被触发，但 bind / catch 绑定函数依旧会被触发 — the documented outer
    // mut-bind / middle bind / inner mut-bind example, driven with real taps.
    await check(
      "alias.mut-bind-tap-mutual-exclusion",
      [
        ["mut-inner", "bind-mid"],
        ["bind-mid", "mut-outer"],
      ],
      () =>
        isolated(ALIAS_BASE, async (trace) => {
          await drive("#alias-mut-inner", "tap");
          const inner = await settledTrace(trace, 2);
          trace.length = 0;
          await drive("#alias-mut-mid", "tap");
          const middle = await settledTrace(trace, 2);
          return [inner, middle];
        }),
    );
  }
}

module.exports = { wxmlAliasDirectives };
