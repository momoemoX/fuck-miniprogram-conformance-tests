// Compiled-framework idiom: export-sfc-render-descriptor (uni-app vue3; 176 occurrences in
// research/usage/compiled-idioms.json, e.g. label.js
// `e._export_sfc(a, [["render", function (a, c, n, o, t, h) { return { ... } }]])`).
// Every compiled page/component wraps its options object with the descriptor merge and
// registers the result; the render descriptor returns the flat single-letter binding object
// the compiled wxml consumes. The base-library surface: Component() must accept a config
// assembled by such a runtime merge, descriptor entries must behave like ordinary methods,
// and the flat object must round-trip through setData.
// Component-flavoured _export_sfc: descriptor entries merge into methods so they behave
// like ordinary component methods (pages merge top-level; the base-library contract under
// test — the merged entry acting as an ordinary method — is identical).
function exportSfc(options, descriptors) {
  const merged = Object.assign({}, options);
  merged.methods = Object.assign({}, options.methods);
  descriptors.forEach((entry) => {
    merged.methods[entry[0]] = entry[1];
  });
  return merged;
}

const render = function () {
  return { a: this.data.a, b: this.data.b };
};

Component(
  exportSfc(
    {
      properties: {
        label: String,
      },
      data: {
        a: "",
        b: 0,
      },
      observers: {
        label(value) {
          this.setData({ a: value });
        },
      },
      // uni-app compiles component render descriptors into methods (pages get top-level
      // functions; the base-library contract under test — a merged descriptor behaving
      // like an ordinary method — is the same).
      methods: {},
    },
    [["render", render]],
  ),
);
