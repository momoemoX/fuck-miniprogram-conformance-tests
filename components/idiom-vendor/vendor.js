// Compiled-framework idiom: common-vendor-shared-runtime-chunk (uni-app; 183 occurrences in
// research/usage/compiled-idioms.json, e.g. pages and components all ending
// `require("../../../common/vendor.js")` with host access confined to that chunk). This
// module stands in for common/vendor.js: one shared runtime chunk that every consumer
// requires by relative path and that holds all shared state. Three consumers exercise it —
// two components (alpha/beta) and the case module itself.
var state = { bumps: 0, notes: [] };

module.exports = {
  bump() {
    state.bumps += 1;
    return state.bumps;
  },
  note(text) {
    state.notes.push(text);
  },
  // Direct state reference so the case can assert single-instance identity.
  ref() {
    return state;
  },
  // Fixture harness reset so each case (and runSelected in any order) starts from a
  // clean chunk state.
  reset() {
    state.bumps = 0;
    state.notes = [];
  },
  read() {
    return { bumps: state.bumps, notes: state.notes.slice() };
  },
  format(prefix, value) {
    return prefix + "/" + value;
  },
};
