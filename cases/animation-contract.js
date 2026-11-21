const { update, waitUntil } = require("./support");
const fixtures = require("../fixtures/animation-fixtures");

// wx.createAnimation — the transform and style method set, step options and the
// applied computed style, over the suite page's #animated fixture (animation="{{animData}}").
//
// Documented (official WeChat API docs; sources in fixtures/spec-matrix.json
// RENDER-04): createAnimation({duration, timingFunction, delay}) returns an Animation with
// the transform methods (translate/translateX/translateY/rotate/rotateX/rotateY/rotateZ/
// scale/scaleX/scaleY/skew/skewX/skewY/matrix...) and style methods (opacity, backgroundColor,
// width, height, left, top, ...), chained and grouped into steps via step({duration,
// timingFunction, delay}); export() yields the data bound through the page's animation
// attribute. Whether the exported option echoes the step options and the exact computed
// transform string are 3.7.12 measurements recorded per case.
async function animationContract(page, check) {
  async function withAnimation(id, expected, exercise) {
    await check(id, expected, async () => {
      try {
        await update(page, { animateMounted: true, animData: null });
        await waitUntil(async () => {
          const rect = await new Promise((resolve) =>
            page.createSelectorQuery().select("#animated").boundingClientRect(resolve).exec(),
          );
          return rect !== null;
        }, { timeout: 2000 });
        return await exercise();
      } finally {
        await update(page, { animateMounted: false, animData: null });
      }
    });
  }

  const computedStyle = (names) =>
    new Promise((resolve) =>
      page.createSelectorQuery().select("#animated").fields({ computedStyle: names }, resolve).exec(),
    );
  // Resolves once the style is identical across three reads spread over ~80ms (called
  // ONCE after waitUntil observes the transition, never nested inside waitUntil).
  const readStable = async (names) => {
    let previous = null;
    let streak = 0;
    for (let i = 0; i < 20; i += 1) {
      const style = await computedStyle(names);
      const key = JSON.stringify(style);
      streak = key === previous ? streak + 1 : 1;
      if (streak >= 3) return style;
      previous = key;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    return computedStyle(names);
  };

  await withAnimation("animation.transform-chain", { transform: "matrix(1.29904, 0.75, -0.25, 0.433013, 10, 20)" }, async () => {
    // One step applying the documented transform methods; the computed transform after
    // settling is the 3.7.12 measurement.
    const plan = fixtures.transformPlan;
    const animation = wx.createAnimation({ duration: 0 });
    animation
      .translateX(plan.translateX)
      .translateY(plan.translateY)
      .rotate(plan.rotate)
      .scaleX(plan.scaleX)
      .scaleY(plan.scaleY)
      .step({ duration: 0 });
    await update(page, { animData: animation.export() });
    await waitUntil(async () => {
      const style = await computedStyle(["transform"]);
      return style && style.transform && style.transform !== "none" && style.transform.indexOf("matrix") !== -1;
    }, { timeout: 3000 });
    const style = await readStable(["transform"]);
    return { transform: style.transform };
  });

  await withAnimation("animation.opacity-color", { opacity: "0.3", backgroundColor: "rgb(255, 0, 0)" }, async () => {
    const plan = fixtures.stylePlan;
    const animation = wx.createAnimation({ duration: 0 });
    animation.opacity(plan.opacity).backgroundColor(plan.backgroundColor).step({ duration: 0 });
    await update(page, { animData: animation.export() });
    await waitUntil(async () => {
      const style = await computedStyle(["opacity", "background-color"]);
      return style && style.opacity !== "1";
    }, { timeout: 3000 });
    const style = await readStable(["opacity", "background-color"]);
    return { opacity: style.opacity, backgroundColor: style["background-color"] };
  });

  await withAnimation("animation.step-options", { transform: "matrix(1, 0, 0, 1, 18, 0)" }, async () => {
    // The exported option echo and the reached end state (end state independent of the
    // timing function) are both recorded from the 3.7.12 measurement.
    const options = fixtures.stepOptions;
    const animation = wx.createAnimation({ duration: 0 });
    animation.translateX(fixtures.stepPlanX).step(options);
    const exported = animation.export();
    await update(page, { animData: exported });
    await waitUntil(async () => {
      const style = await computedStyle(["transform"]);
      return style && style.transform && style.transform.indexOf("matrix") !== -1 && style.transform !== "none";
    }, { timeout: 4000 });
    const style = await readStable(["transform"]);
    // 3.7.12 export() carries only the actions list — no option echo (measured), so the
    // case asserts the reached end state only.
    return { transform: style.transform };
  });
}

module.exports = { animationContract };
