const { update, waitUntil } = require("./support");

// Timing contract between the page's update pipeline and the view layer:
// - a component mounted unconditionally by the suite page must be able to read the
//   page's onLoad marker and measure its own first-render node from ready();
// - the setData callback must run only after the new values reached the view layer,
//   so geometry queried inside the callback reflects the fresh render.
async function timingContract(page, check) {
  // PLACEHOLDER expected [true, true]: pending 3.7.12 recording (main agent replaces it).
  await check("component.ready-first-render-geometry", [true, true], async () => {
    const probe = page.selectComponent("#timing-probe");
    if (!probe) throw new Error("timing-probe is not mounted on pages/suite/index");
    const record = await waitUntil(() => probe.data.timingProbe || null, { timeout: 3000 });
    if (!record) throw new Error("timing-probe ready() did not record its first-render geometry");
    return [record.afterLoad, record.width > 0];
  });

  // PLACEHOLDER expected [120, true]: pending 3.7.12 recording.
  await check("setdata.callback-sees-rendered-geometry", [120, true], async () => {
    const original = page.data.callbackWidth;
    try {
      const width = await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("setData callback did not run within 3000ms")),
          3000,
        );
        page.setData({ callbackWidth: 120 }, () => {
          page
            .createSelectorQuery()
            .select("#callback-geometry")
            .boundingClientRect((rect) => {
              clearTimeout(timer);
              resolve(rect ? Math.round(rect.width) : null);
            })
            .exec();
        });
      });
      return [width, width === 120];
    } finally {
      await update(page, { callbackWidth: original === undefined ? 10 : original });
    }
  });
}

module.exports = { timingContract };
