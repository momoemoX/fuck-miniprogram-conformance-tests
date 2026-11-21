// Fixture input constants for the compiled-framework idiom cases (04).
// Cases read these values instead of inlining them, so the acceptance-gate mutations
// (tools/gates/mutations/idiom.*.json) can flip a fixture input without touching a
// case assertion. Shapes follow research/usage/compiled-idioms.json but are
// re-implemented minimally; no corpus source is copied.
module.exports = {
  // single-letter-binding-compaction: the flat render payload every binding resolves
  // through; list rows are flattened to per-item single-letter fields (uni-app e.f).
  flatLetterText: "flare",
  flatLetterRows: [
    { a: "r1", b: 1, d: "k1" },
    { a: "r2", b: 2, d: "k2" },
    { a: "r3", b: 3, d: "k3" },
  ],

  // interpolated-event-handler-bindings: handler names delivered as data-bound strings.
  interpHandlerA: "__idiomTapA",

  // tmpl-recursive-template-tree + dynamic-template-is-via-wxs: one root payload;
  // each node carries a node name (nn) and a stable list key (sid).
  tmplTree: {
    cn: [
      { sid: "n1", nn: "text", v: "alpha" },
      { sid: "n2", nn: "view", cn: [
        { sid: "n3", nn: "text", v: "beta" },
        { sid: "n4", nn: "view", cn: [{ sid: "n5", nn: "text", v: "gamma" }] },
      ] },
      { sid: "n6", nn: "text", v: "delta" },
    ],
  },
  // Same tree with the node kinds swapped, so the WXS-computed dispatch must re-enter
  // different template definitions for the same positions.
  tmplSwapped: {
    cn: [
      { sid: "m1", nn: "view", cn: [{ sid: "m2", nn: "text", v: "omega" }] },
      { sid: "m3", nn: "button", v: "press" },
    ],
  },

  // numbered-property-bindings: element attributes come from numbered slots i.p0..i.pN
  // with the WXS default applier xs.b; style/class ride in i.st/i.cl.
  numpropsClass: { p1: "alpha", p2: 3, cl: "npk" },
  numpropsHidden: { p0: true, p1: "alpha", p2: 3, cl: "npk" },
  numpropsStyle: { p2: 3, st: "width:88px;height:10px;" },

  // u-i-u-p-bind-l-component-linkage: instance id hash and the props object the compiled
  // tag passes through u-i/u-p before the __l lifecycle event links the instance.
  linkageChildId: "idiom-child-7f2",
  linkageChildProps: { label: "pine", count: 2 },

  // eh-universal-event-dispatcher: node identity rides on data-sid plus the compiled
  // id expression {{i.uid||i.sid}} (uid wins when present, sid is the fallback).
  ehSidA: "sid-alpha",
  ehUidA: "uid-alpha",
  ehSidB: "sid-beta",
  ehUidB: "",

  // comp-self-referencing-wrapper-virtualHost: recursion depth driven from the page.
  compDepth: 3,

  // export-sfc-render-descriptor: the property the descriptor-merged observer mirrors
  // into the flat binding payload.
  exportLabel: "pine",

  // common-vendor-shared-runtime-chunk: seed note text pushed by both chunk consumers.
  vendorSeed: "elm",
  vendorExtra: "fir",
  vendorLate: "oak",

  // wx-form-field-behavior-registration: the field name/value the factory-registered
  // component reports into the form submit detail.
  formFieldName: "idiomField",
  formFieldValue: "orchard-7",
};
