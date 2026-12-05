// Fixture page for cases/lifecycle-option-keys.js.
//
// Every option is declared as a `key: function () {}` property instead of a method
// shorthand. The static usage scanner (research/usage/scan.cjs) stops collecting the
// top-level keys of an object literal at the first method-shorthand key, so the
// shorthand form would hide the onHide/onUnload option keys it has to record.
function note(page, phase, args) {
  const arity = args ? args.length : 0;
  page.optionKeysPhases.push(phase);
  const app = getApp();
  if (app && app.optionKeysProbe) {
    app.optionKeysProbe.push([page.optionKeysName, phase, arity, page.route]);
  }
}

Page({
  data: {
    probeMounted: false,
  },

  onLoad: function (options) {
    const query = options || {};
    this.optionKeysName = query.name || "";
    this.optionKeysPhases = [];
    this.globalDataRef = getApp().globalData;
    this.globalDataToken = this.globalDataRef ? this.globalDataRef.token : null;
    note(this, "load", arguments);
  },

  onShow: function () {
    note(this, "show", arguments);
  },

  onReady: function () {
    note(this, "ready", arguments);
  },

  onHide: function () {
    note(this, "hide", arguments);
  },

  onUnload: function () {
    note(this, "unload", arguments);
  },

  writeGlobalData: function (value) {
    const store = getApp().globalData;
    store.token = value;
    return store.token;
  },
});
