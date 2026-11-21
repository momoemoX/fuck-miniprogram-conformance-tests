const { update, query, delay, waitUntil } = require("./support");
const { driverEnabled, drive } = require("./driver");
const V = require("../fixtures/idioms-values");
const vendor = require("../components/idiom-vendor/vendor.js");

// compiled-framework chunk/style/form idioms (research/usage/compiled-idioms.json).
// Fixtures re-implement the compiled shapes minimally; comments state what is documented on
// the official mechanism pages vs. what is measured on 3.7.12. Expected values stay null
// until the orchestrator records the 3.7.12 baseline.
const round = (value) => (typeof value === "number" ? Math.round(value) : null);

async function withStyleFixtures(page, patch, run) {
  const reset = { idiomStyleMounted: false };
  for (const key of Object.keys(patch)) {
    const value = patch[key];
    reset[key] = typeof value === "string" ? "" : value;
  }
  try {
    await update(page, Object.assign({ idiomStyleMounted: true }, patch));
    return await run();
  } finally {
    await update(page, reset);
  }
}

async function widthOf(page, target, selector) {
  const rect = await query(target, selector, { size: true });
  return rect ? round(rect.width) : null;
}

async function idiomsStyling(page, check) {
  // Idiom: common-vendor-shared-runtime-chunk (uni-app, 183 occurrences;  evidence
  // every compiled page/component `require("../../../common/vendor.js")` with host access
  // confined to the chunk). Documented (framework/app-service/module.html + reference/api/
  // require.html): each module is a singleton per path and requires resolve relatively.
  // Measured: two components and the case module all observe one shared chunk instance —
  // attach-time bumps/notes accumulate in one state and push() from one component is
  // visible through the other and through the case-side require.
  await check("idiom.vendor-chunk-shared-state", ["alpha/elm","beta/elm",3,2,["alpha:elm","beta:elm","fir","oak"]], async () => {
    vendor.reset();
    return withStyleFixtures(page, { idiomVendorSeed: V.vendorSeed }, async () => {
      const alpha = page.selectComponent("#idiom-vendor-alpha");
      const beta = page.selectComponent("#idiom-vendor-beta");
      const alphaStamp = (await query(alpha, "#idiom-vendor-alpha-node", { dataset: true })).dataset.stamp;
      const betaStamp = (await query(beta, "#idiom-vendor-beta-node", { dataset: true })).dataset.stamp;
      const afterAlpha = alpha.push(V.vendorExtra);
      beta.push(V.vendorLate);
      const read = vendor.read();
      return [alphaStamp, betaStamp, afterAlpha, read.bumps, read.notes.slice().sort()];
    });
  });

  // Same idiom, single-instance side: the chunk state the components write is the very
  // object the case-side require returns, so a case-side bump moves every consumer's view.
  await check("idiom.vendor-chunk-single-instance", [2,3,3,true], async () => {
    vendor.reset();
    return withStyleFixtures(page, { idiomVendorSeed: V.vendorSeed }, async () => {
      const alpha = page.selectComponent("#idiom-vendor-alpha");
      const beta = page.selectComponent("#idiom-vendor-beta");
      const afterAttach = vendor.read().bumps;
      vendor.bump();
      const alphaRead = alpha.chunk();
      const betaRead = beta.chunk();
      return [afterAttach, alphaRead.bumps, betaRead.bumps, alphaRead.bumps === betaRead.bumps];
    });
  });

  // Idiom: wx-form-field-behavior-registration (vant/wux factories, 11 occurrences; 
  // evidence `options.behaviors.push('wx://form-field')`). Documented
  // (framework/component-framework/behaviors.html + component/form.html): the reserved
  // behavior makes form collect the component's name/value into the submit detail. The
  // submit button is a page-level element because the driver only locates page-level
  // elements; the submit handler is attached to the page instance at runtime (compiled
  // frameworks own their handlers, so handler-name resolution happens at dispatch time —
  // 3.7.12 measured). Needs the driver.
  if (driverEnabled()) {
    await check("idiom.form-field-behavior-submit", [{"type":"submit","value":{"idiomField":"orchard-7"}}], async () => {
      const detail = [];
      page.__idiomFormSubmit = (event) => {
        detail.push({ type: event.type, value: event.detail.value });
      };
      try {
        await update(page, {
          idiomStyleMounted: true,
          idiomFieldName: V.formFieldName,
          idiomFieldValue: V.formFieldValue,
        });
        await drive("#idiom-form-submit", "tap");
        await waitUntil(() => detail.length >= 1);
        await delay(150);
        return detail.slice();
      } finally {
        delete page.__idiomFormSubmit;
        await update(page, { idiomStyleMounted: false, idiomFieldName: "", idiomFieldValue: "" });
      }
    });
  }

  // Idiom: data-v-scoped-class-suffix (uni-app, 753 occurrences;  evidence
  // uni-combox wxss/wxml carrying data-v-b3a94334 on nodes and selectors). Documented
  // (framework/component-framework/style.html): component styles are scoped per component;
  // class and descendant selectors work within that scope. Measured: the compound
  // .root.data-v-<hash> selector and descendant rules under it apply to the hash-marked
  // subtree exactly as the compiled output expects.
  await check("idiom.scoped-hash-descendant", [120,64,66], async () =>
    withStyleFixtures(page, {}, async () => {
      const scoped = page.selectComponent("#idiom-scoped");
      return [
        await widthOf(page, scoped, ".idiom-scoped-root"),
        await widthOf(page, scoped, ".idiom-scoped-leaf"),
        await widthOf(page, scoped, ".idiom-scoped-bare"),
      ];
    }),
  );

  // Idiom: styleIsolation-apply-shared-config (tdesign; 194 occurrences in ) declared
  // in the component JSON file — the compiled-framework configuration route (documented on
  // framework/component-framework/style.html, min 2.10.1; 页面 wxss 样式将影响到自定义组件).
  // The applied probe's node should pick up the page rule .small-external (31px wide,
  // 1px tall); the strict control declares no styleIsolation, so its node keeps the inline
  // width and the auto height (measured) because the page rule must not reach it.
  await check("idiom.style-isolation-json-apply-shared", [31,1,11,0], async () =>
    withStyleFixtures(page, {}, async () => {
      const applied = page.selectComponent("#idiom-jsonstyle");
      const strict = page.selectComponent("#idiom-jsonstyle-strict");
      const appliedRect = await query(applied, "#idiom-jsonstyle-node", { size: true });
      const strictRect = await query(strict, "#idiom-jsonstyle-strict-node", { size: true });
      return [
        round(appliedRect.width),
        round(appliedRect.height),
        round(strictRect.width),
        round(strictRect.height),
      ];
    }),
  );

  // Idiom: externalClasses-mapped-from-classes (vant factory, 66 corpus files; 
  // evidence `classes: 'externalClasses'` + `options.externalClasses.push('custom-class')`).
  // Documented (framework/component-framework/external-classes.html): the owner passes the
  // external class names through dash-case attributes and the component applies them on
  // nodes carrying the class name. Measured: both factory-assembled external classes
  // (size-class and the appended custom-class) resolve from the page onto separate nodes.
  await check("idiom.external-classes-factory", [31,43], async () =>
    withStyleFixtures(page, {}, async () => {
      const comp = page.selectComponent("#idiom-extclass");
      return [
        await widthOf(page, comp, "#idiom-ext-size"),
        await widthOf(page, comp, "#idiom-ext-default"),
      ];
    }),
  );
}

module.exports = { idiomsStyling };
