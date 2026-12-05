// Fixture component for cases/lifecycle-option-keys.js.
//
// attached/ready are declared as first-level options of Component(), the legacy form the
// component lifetimes documentation still lists next to `lifetimes`. They are written as
// `key: function () {}` properties so the static usage scanner records both top-level
// keys of the options object.
function note(phase, arity, detail) {
  const app = getApp();
  if (app && app.optionKeysProbe) {
    app.optionKeysProbe.push(["probe", phase, arity, detail]);
  }
}

Component({
  attached: function () {
    note("attached", arguments.length, this.is);
  },

  ready: function () {
    const self = this;
    note("ready", arguments.length, self.is);
    self
      .createSelectorQuery()
      .select("#option-keys-box")
      .boundingClientRect(function (rect) {
        note("ready-rect", 0, rect ? rect.width > 0 && rect.height > 0 : false);
      })
      .exec();
  },
});
