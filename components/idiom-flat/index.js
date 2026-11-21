// Compiled-framework idiom: single-letter-binding-compaction (uni-app; 2061 occurrences in
// research/usage/compiled-idioms.json, e.g. pages/component/label/label.wxml `wx:if="{{a}}"`
// with the render helper returning {a, b, c, d}). The component data mirrors the flat
// render-computed payload: every dynamic field is a single letter and v-for rows are
// flattened to per-item single-letter fields. The case drives setData with exactly this
// shape, so the base library must render compact single-letter bindings and accept
// single-letter path updates ("c[1].b").
Component({
  data: {
    a: "",
    b: 0,
    c: [],
  },
});
