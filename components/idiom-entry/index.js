// Compiled-framework idiom: wx-createpage-createcomponent-entrypoints (uni-app; 176
// occurrences in research/usage/compiled-idioms.json, e.g. vendor.js
// `wx.createPage=nc,wx.createComponent=sc` and every compiled file ending
// `wx.createComponent(n);`). wx.createPage / wx.createComponent are NOT documented APIs:
// the uni runtime injects them by mutating the host `wx` global, and every compiled file
// registers through the injected helpers instead of calling Page()/Component() directly.
// The minimal reproduction attaches the helper to wx (only when absent) and registers this
// component through it. The contract under test is (a) the host global tolerates runtime
// extension and (b) a helper-owned registration path yields a working component. The case
// reports whether a native helper pre-existed so the baseline can be interpreted.
const hadNativeHelper = typeof wx.createComponent === "function";
if (!hadNativeHelper) {
  wx.createComponent = function (options) {
    return Component(options);
  };
}

wx.createComponent({
  properties: {
    label: { type: String, value: "" },
  },
  data: {
    echo: "",
  },
  methods: {
    relay(value) {
      this.setData({ echo: value });
      return "relay-ok";
    },
    entryInfo() {
      return { preExisting: hadNativeHelper };
    },
  },
});
