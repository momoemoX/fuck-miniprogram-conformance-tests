const { update, query, delay, waitUntil } = require("./support");
const { driverEnabled, drive } = require("./driver");
const V = require("../fixtures/idioms-values");

// compiled-framework view-layer idioms (research/usage/compiled-idioms.json).
// Every case reproduces a compiled-framework writing shape (uni-app / taro build output,
// re-implemented minimally; no corpus source copied) and states what is documented on the
// official mechanism pages vs. what is measured on 3.7.12. Expected values are null until
// the orchestrator measures the 3.7.12 baseline.
async function withViewFixtures(page, run) {
  try {
    await update(page, { idiomViewMounted: true });
    return await run();
  } finally {
    await update(page, { idiomViewMounted: false });
  }
}

async function rowValues(comp) {
  const nodes = await query(comp, ".idiom-flat-row", { dataset: true }, true);
  return nodes.map((node) => node.dataset.value);
}

async function tmplMarks(comp) {
  const nodes = await query(comp, ".idiom-tmpl-node", { dataset: true }, true);
  return nodes.map((node) => {
    const data = node.dataset;
    return data.kind + "@" + data.path + (data.v !== undefined ? ":" + data.v : "");
  });
}

async function idiomsView(page, check) {
  // Idiom: single-letter-binding-compaction (uni-app, 2061 occurrences;  evidence
  // `wx:if="{{a}}"` + render helper returning {a, b, c, d}). Documented (reference/wxml/
  // data.html, reference/wxml/expression.html): bindings resolve arbitrary expressions
  // against the page/component data; setData accepts path updates. Documented on
  // reference/wxml/list.html: wx:key takes an item property name. Measured: that a full
  // flat payload and a single-letter path update re-render the compact bindings.
  await check("idiom.flat-letter-bindings", ["flare",3,"many",["r1:1:k1","r2:2:k2","r3:3:k3"],["r1:1:k1","r2:9:k2","r3:3:k3"]], async () =>
    withViewFixtures(page, async () => {
      const comp = page.selectComponent("#idiom-flat");
      await update(comp, { a: V.flatLetterText, b: 3, c: V.flatLetterRows });
      const text = (await query(comp, "#idiom-flat-text", { dataset: true })).dataset.value;
      const count = (await query(comp, "#idiom-flat-count", { dataset: true })).dataset.value;
      const when = (await query(comp, "#idiom-flat-when", { dataset: true })).dataset.value;
      const before = await rowValues(comp);
      await update(comp, { "c[1].b": 9 });
      const after = await rowValues(comp);
      return [text, count, when, before, after];
    }),
  );

  // Same idiom, list side: rows are flattened to per-item single-letter fields
  // (item.a/item.b/item.d with wx:key="d", uni-app e.f evidence `d:a.name`).
  await check("idiom.flat-letter-list-flatten", ["r3:3:k3","r2:9:k2","r1:1:k1"], async () =>
    withViewFixtures(page, async () => {
      const comp = page.selectComponent("#idiom-flat");
      await update(comp, { c: V.flatLetterRows.slice().reverse() });
      return rowValues(comp);
    }),
  );

  // Idiom: interpolated-event-handler-bindings (uni-app, 361 occurrences;  evidence
  // `bindchange="{{c}}"` where c is a runtime-computed method-name string). Documented
  // (framework/component-framework/event-binding.html): 在事件绑定中，可以使用数据绑定来
  // 动态指定事件处理函数; this.data.handler 应当是一个字符串，表示事件处理方法函数名.
  // Measured: a data-bound string resolves to the attached page method and dispatches.
  if (driverEnabled()) {
    const tapFixture = (page, handlerPatch) => {
      const trace = [];
      page.__idiomTapA = () => trace.push("A");
      page.__idiomTapB = () => trace.push("B");
      return update(page, Object.assign({ idiomViewMounted: true }, handlerPatch)).then(() => trace);
    };
    const teardownTaps = async (page) => {
      delete page.__idiomTapA;
      delete page.__idiomTapB;
      await update(page, { idiomViewMounted: false, idiomTapHandlerA: "", idiomTapHandlerEmpty: "", idiomCond: false });
    };

    await check("idiom.interpolated-handler-string", ["A","B"], async () => {
      const trace = await tapFixture(page, {
        idiomTapHandlerA: V.interpHandlerA,
        idiomTapHandlerEmpty: "",
        idiomCond: true,
      });
      try {
        await drive("#idiom-interp-a", "tap");
        await waitUntil(() => trace.length >= 1);
        await drive("#idiom-interp-cond", "tap");
        await waitUntil(() => trace.length >= 2);
        return trace.slice();
      } finally {
        await teardownTaps(page);
      }
    });

    // Idiom: conditional-handler-attribute (vant build output, 2 occurrences;  evidence
    // `bindtap="{{ disabled || loading ? '' : 'onClick' }}"`). Documented on the same page:
    // 如果它是个空字符串，则这个绑定会失效：可以利用这个特性来暂时禁用一些事件. Measured:
    // the empty-string binding must stay silent (negative windows) until re-enabled.
    await check("idiom.interpolated-handler-empty-noop", [0,0,["B"]], async () => {
      const trace = await tapFixture(page, {
        idiomTapHandlerA: V.interpHandlerA,
        idiomTapHandlerEmpty: "",
        idiomCond: false,
      });
      try {
        await drive("#idiom-interp-empty", "tap");
        await delay(400);
        const emptyCount = trace.length;
        await drive("#idiom-interp-cond", "tap");
        await delay(400);
        const disabledCount = trace.length;
        await update(page, { idiomCond: true });
        await drive("#idiom-interp-cond", "tap");
        await waitUntil(() => trace.length > disabledCount);
        return [emptyCount, disabledCount, trace.slice(disabledCount)];
      } finally {
        await teardownTaps(page);
      }
    });
  }

  // Idiom: tmpl-recursive-template-tree (taro, 195 occurrences;  evidence base.wxml
  // `<template name="tmpl_0_0">` recursing via `<block wx:for="{{i.cn}}" wx:key="sid">`,
  // page rendered by `<template is="taro_tmpl" data="{{root:root}}"/>`). Documented
  // (reference/wxml/template.html): templates re-enter with data; template scope sees only
  // the passed data. Measured: the recursive dispatch renders the whole tree in document
  // order with kind/path markers derived from the data-driven template names.
  await check("idiom.tmpl-recursive-tree", ["text@:alpha","view@view","text@view:beta","view@view,view","text@view,view:gamma","text@:delta"], async () =>
    withViewFixtures(page, async () => {
      const comp = page.selectComponent("#idiom-tmpl");
      await update(comp, { root: V.tmplTree });
      return tmplMarks(comp);
    }),
  );

  // Idiom: dynamic-template-is-via-wxs (taro, 93 occurrences;  evidence
  // `<template is="{{xs.a(c, item.nn, l)}}">` with utils.wxs `return 'tmpl_' + l + '_' + n`).
  // Documented (reference/wxml/template.html): is 可以是动态的; (framework/view/wxs/) WXS
  // functions are callable inside bindings. Measured: switching node kinds in the same
  // positions re-dispatches through WXS-computed template names into different templates.
  await check("idiom.wxs-computed-template-name", [["text@:alpha","view@view","text@view:beta","view@view,view","text@view,view:gamma","text@:delta"],["view@view","text@view:omega","button@:press"]], async () =>
    withViewFixtures(page, async () => {
      const comp = page.selectComponent("#idiom-tmpl");
      await update(comp, { root: V.tmplTree });
      const treeMarks = await tmplMarks(comp);
      await update(comp, { root: V.tmplSwapped });
      const swappedMarks = await tmplMarks(comp);
      return [treeMarks, swappedMarks];
    }),
  );

  // Idiom: numbered-property-bindings (taro, 609 occurrences;  evidence
  // `hover-class="{{xs.b(i.p1,'none')}}"` + `style="{{i.st}}" class="{{i.cl}}"` with
  // utils.wxs `return a === undefined ? b : a`). Documented (reference/wxml/data.html):
  // attributes accept bindings; component properties receive objects. Documented in
  // Component 构造器: properties 指定属性时使用连字符写法. Measured: absent numbered
  // slots fall back through WXS, present slots override, and i.st/i.cl reach style/class.
  await check("idiom.numbered-property-slots", [58,"alpha",3,0,88,"none","fallback","alt"], async () =>
    withViewFixtures(page, async () => {
      const comp = page.selectComponent("#idiom-numprops");
      const probe = async (fields) => query(comp, "#idiom-np-main", fields);
      const altName = async () =>
        (await query(comp, "#idiom-np-alt", { dataset: true })).dataset.name;
      await update(comp, { i: V.numpropsClass });
      const classRect = await probe({ size: true });
      const classData = await probe({ dataset: true });
      await update(comp, { i: V.numpropsHidden });
      const hiddenRect = await probe({ size: true });
      await update(comp, { i: V.numpropsStyle });
      const styleRect = await probe({ size: true });
      const styleData = await probe({ dataset: true });
      const altBefore = await altName();
      await update(comp, { i: { p3: "alt" } });
      const altAfter = await altName();
      return [
        Math.round(classRect.width),
        classData.dataset.name,
        classData.dataset.scale,
        hiddenRect ? Math.round(hiddenRect.width) : null,
        Math.round(styleRect.width),
        styleData.dataset.name,
        altBefore,
        altAfter,
      ];
    }),
  );
}

module.exports = { idiomsView };
