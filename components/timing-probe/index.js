// Mounted unconditionally by pages/suite/index.wxml, so ready() runs during the suite
// page's first render. It records whether the host page's onLoad had already run and
// measures its own first-render node in one shot; cases/timing-contract.js reads the
// result from data.timingProbe.
Component({
  data: {
    timingProbe: null,
  },
  lifetimes: {
    ready() {
      const stack = getCurrentPages();
      const page = stack[stack.length - 1];
      const afterLoad = Boolean(page && page.__onLoadRan);
      this.createSelectorQuery()
        .select("#timing-body")
        .boundingClientRect((rect) => {
          this.setData({
            timingProbe: {
              afterLoad,
              width: rect && typeof rect.width === "number" ? Math.round(rect.width) : 0,
            },
          });
        })
        .exec();
    },
  },
});
