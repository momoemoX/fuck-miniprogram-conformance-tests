const { update, query, delay, waitUntil } = require("./support");
const { driverEnabled, drive } = require("./driver");
const V = require("../fixtures/idioms-values");

// compiled-framework component-composition idioms (research/usage/compiled-idioms.json).
// Fixtures re-implement the compiled shapes minimally; comments state what is documented on
// the official mechanism pages vs. what is measured on 3.7.12. Expected values stay null
// until the orchestrator records the 3.7.12 baseline.
function resetFor(patch) {
  const reset = { idiomCompMounted: false };
  for (const key of Object.keys(patch)) {
    const value = patch[key];
    if (typeof value === "number") reset[key] = 0;
    else if (typeof value === "boolean") reset[key] = false;
    else if (value === null) reset[key] = null;
    else if (Array.isArray(value)) reset[key] = [];
    else if (typeof value === "object") reset[key] = null;
    else reset[key] = "";
  }
  return reset;
}

async function withCompFixtures(page, patch, run) {
  try {
    await update(page, Object.assign({ idiomCompMounted: true }, patch));
    return await run();
  } finally {
    await update(page, resetFor(patch));
  }
}

async function idiomsComposition(page, check) {
  // Idiom: u-i-u-p-bind-l-component-linkage (uni-app, 1387 occurrences;  evidence
  // `u-i="bc7cc0ea-0" bind:__l="__l" u-p="{{a}}"`). Documented
  // (framework/component-framework/properties.html): 指定属性时使用连字符写法 — dash-case
  // attributes map to camelCase properties. Documented
  // (framework/component-framework/event-system.html): custom events dispatch to same-named
  // handlers. Measured: the u-i/u-p attributes reach the child as uI/uP and the child's
  // attached-time __l event carries the instance id and props payload to the parent method.
  await check("idiom.linkage-u-props", ["idiom-child-7f2","pine","oak#5"], async () =>
    withCompFixtures(
      page,
      { idiomChildId: V.linkageChildId, idiomChildProps: V.linkageChildProps },
      async () => {
        const parent = page.selectComponent("#idiom-linkage");
        const child = parent.selectComponent("#idiom-linkage-child");
        const attachLabel = child.data.uP.label;
        await update(page, { idiomChildProps: { label: "oak", count: 5 } });
        await waitUntil(() => child.data.parsed === "oak#5");
        return [child.data.uI, attachLabel, child.data.parsed];
      },
    ),
  );

  await check("idiom.linkage-l-event", ["idiom-child-7f2","pine",1], async () =>
    withCompFixtures(
      page,
      { idiomChildId: V.linkageChildId, idiomChildProps: V.linkageChildProps },
      async () => {
        const parent = page.selectComponent("#idiom-linkage");
        await waitUntil(() => parent.data.linkCount >= 1);
        return [parent.data.linkedSid, parent.data.linkedLabel, parent.data.linkCount];
      },
    ),
  );

  // Idiom: eh-universal-event-dispatcher (taro, 586 occurrences;  evidence base.wxml
  // `bindtap="eh" catchtouchmove="eh" ... id="{{i.uid||i.sid}}" data-sid="{{i.sid}}"` with
  // handlers never being page methods). Documented (reference/wxml/data.html): dataset
  // attributes land on currentTarget.dataset; attributes accept bindings (id included).
  // Measured: one shared handler name dispatches for every node and the handler routes by
  // data-sid; the id resolves through the compiled uid||sid expression, so the driver taps
  // the nodes by their RENDERED dynamic ids (uid when present, sid otherwise). Needs the
  // driver.
  if (driverEnabled()) {
    await check("idiom.eh-single-dispatcher", [{"sid":"sid-alpha","id":"uid-alpha","type":"tap"},{"sid":"sid-beta","id":"sid-beta","type":"tap"}], async () => {
      const trace = [];
      page.__idiomEh = (event) => {
        const target = event.currentTarget;
        trace.push({ sid: target.dataset.sid, id: target.id, type: event.type });
      };
      try {
        await update(page, {
          idiomCompMounted: true,
          idiomSidA: V.ehSidA,
          idiomUidA: V.ehUidA,
          idiomSidB: V.ehSidB,
          idiomUidB: V.ehUidB,
        });
        await drive("#" + (V.ehUidA || V.ehSidA), "tap");
        await waitUntil(() => trace.length >= 1);
        await drive("#" + (V.ehUidB || V.ehSidB), "tap");
        await waitUntil(() => trace.length >= 2);
        await delay(150);
        return trace.slice();
      } finally {
        delete page.__idiomEh;
        await update(page, {
          idiomCompMounted: false,
          idiomSidA: "",
          idiomUidA: "",
          idiomSidB: "",
          idiomUidB: "",
        });
      }
    });
  }

  // Idiom: comp-self-referencing-wrapper-virtualHost (taro;  evidence comp.json
  // `{"component":true,"usingComponents":{"comp":"./comp"}}`). Documented
  // (framework/custom-component/: component json usingComponents registers child tags).
  // Measured: a component whose own json references its own tag recurses through
  // data-controlled depth with distinct instances per level.
  await check("idiom.comp-self-reference", [[3,2,1,0],"idiom-comp-3",true], async () =>
    withCompFixtures(page, { idiomCompDepth: V.compDepth }, async () => {
      const root = page.selectComponent("#idiom-comp-root");
      const nested = root.selectComponent(".idiom-comp-nested");
      return [root.walk(), root.who(), nested !== root && nested !== null];
    }),
  );

  // Same component, virtualHost side (documented on
  // framework/component-framework/virtual-host.html, min 2.11.2: with virtualHost the
  // wrapper tag stops producing a node, so the component's first-layer nodes take part in
  // the surrounding flex layout). Measured: the two inner leaves sit side by side in the
  // flex row instead of stacking inside a wrapper node.
  await check("idiom.comp-virtualhost-flex", [true,true], async () =>
    withCompFixtures(page, { idiomCompDepth: 0 }, async () => {
      const wrapper = page.selectComponent("#idiom-comp-vh");
      const rects = await query(wrapper, ".idiom-comp-leaf", { rect: true }, true);
      const sameRow = Math.abs(rects[0].top - rects[1].top) <= 1;
      const adjacent = Math.abs(rects[1].left - rects[0].left - 40) <= 1;
      return [sameRow, adjacent];
    }),
  );

  // Idiom: wx-createpage-createcomponent-entrypoints (uni-app, 176 occurrences; 
  // evidence `wx.createPage=nc,wx.createComponent=sc` in vendor.js). These helpers are NOT
  // documented APIs; the contract is that the host `wx` global tolerates runtime extension
  // and a helper-owned registration path yields a working component. Measured: the fixture
  // registers through an injected wx.createComponent and the unrelated wx members stay
  // intact. The case reports whether a native helper pre-existed on 3.7.12.
  await check("idiom.wx-createcomponent-entrypoint", [true, "function", "relay-ok", "pine", true, false], async () =>
    withCompFixtures(page, {}, async () => {
      const comp = page.selectComponent("#idiom-entry");
      if (!comp) return [false, typeof wx.createComponent, null, null, null, null];
      const relay = comp.relay("pine");
      const node = await query(comp, "#idiom-entry-node", { dataset: true });
      return [
        true,
        typeof wx.createComponent,
        relay,
        node.dataset.echo,
        typeof wx.getSystemInfoSync === "function",
        comp.entryInfo().preExisting,
      ];
    }),
  );

  // Idiom: export-sfc-render-descriptor (uni-app vue3, 176 occurrences;  evidence
  // `e._export_sfc(a, [["render", function (a, c, n, o, t, h) { return { ... } }]])`).
  // Documented (reference/api/Component.html): Component accepts a definition object;
  // data observers watch fields across changes. Measured: the descriptor-merged render
  // method returns the flat binding payload and it round-trips through setData. The label
  // is pushed after mount so the observer fires on a genuine property change regardless of
  // whether initial values trigger observers.
  await check("idiom.export-sfc-descriptor", [{"a":"pine","b":0},{"a":"pine","b":4},{"a":"pine","b":4}], async () =>
    withCompFixtures(page, { idiomExportLabel: "" }, async () => {
      const comp = page.selectComponent("#idiom-export");
      await update(page, { idiomExportLabel: V.exportLabel });
      await waitUntil(() => comp.data.a === V.exportLabel);
      const flat = comp.render();
      await update(comp, { b: 4 });
      const flatAfter = comp.render();
      await update(comp, flatAfter);
      const node = await query(comp, "#idiom-export-node", { dataset: true });
      return [flat, flatAfter, node.dataset];
    }),
  );
}

module.exports = { idiomsComposition };
