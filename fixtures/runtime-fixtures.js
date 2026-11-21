// Input constants for the runtime-limits cases. Cases consume
// these so mutations have a repo-side surface without touching
// case assertions.
module.exports = {
  // storage.key-type-coercion — key is documented as string; non-string keys
  // have undocumented behaviour, measured on 3.7.12.
  numericKey: 42,
  numericKeyLookup: "42",

  // storage.encrypt-roundtrip — documented (setStorage contract): encrypt is
  // async-only, setStorage and getStorage must both declare encrypt:true, AES128, 2.21.3+.
  encryptKey: "suite-encrypt-key",
  encryptData: { payload: "suite-encrypt-payload", marker: 7 },

  // storage.size-limits — documented: 1MB per key / 0.7MB encrypted per key.
  // 11534336 bytes = 11MB exceeds the documented 10MB total limit; 3.7.12 accepted even
  // a 1.05MB write both ways, so the rejection point is probed beyond the total limit.
  payloadBytes: 11534336,
  limitProbeKey: "suite-limit-probe",

  // storage.info-keys-change — getStorageInfoSync keys/currentSize tracking.
  infoProbeKey: "suite-info-probe",
  infoProbeValue: "probe-value",

  // system.can-i-use-forms — documented forms: API name; component attribute
  // path "button.open-type" (no angle brackets); plus a negative control.
  canIUseQueries: ["getStorageSync", "button.open-type", "nonexistentSuiteApi"],

  // runtime.eval-and-function — js-support page governs ES support; whether
  // eval / new Function work in the logic layer is read off 3.7.12.
  evalExpression: "21 * 2",
  functionBody: "return 19 + 3",

  // timer.huge-delay — maximum 32-bit signed delay (2147483647ms, ~24.8 days):
  // must not fire prematurely within the observation window and must clear cleanly.
  hugeDelayMs: 2147483647,
  timerWindowMs: 400,

  // performance.observer-entries — observed entry types are a 3.7.12 shape
  // measurement (the documented set differs per host).
  performanceEntryTypes: ["navigation", "render", "script"],

  // stress.keyed-permutations — fixed seed makes the 50 permutations
  // reproducible; every run walks the identical sequence. The duplicate-key mutation
  // (k5 -> k1) targets the keyed reconciliation behaviour this case exercises.
  stressSeed: 20261120,
  stressKeys: ["k1", "k2", "k3", "k4", "k5", "k6"],
  stressPermutations: 50,

  // stress.event-storm — 100 sequential triggerEvent calls; the trace pattern
  // per fire is measured once and then asserted to repeat exactly.
  stormFires: 100,
  stormFireOptions: { bubbles: true },
};
