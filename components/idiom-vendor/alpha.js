// First consumer of the shared vendor-like chunk (compiled-framework idiom
// common-vendor-shared-runtime-chunk): module-scope require of the one shared runtime
// module; host-facing helpers live only in the chunk.
const vendor = require("./vendor.js");

Component({
  properties: {
    seed: { type: String, value: "" },
  },
  data: {
    stamp: "",
  },
  lifetimes: {
    attached() {
      vendor.bump();
      vendor.note("alpha:" + (this.data.seed || ""));
      this.setData({ stamp: vendor.format("alpha", this.data.seed || "?") });
    },
  },
  methods: {
    push(word) {
      vendor.note(word);
      return vendor.read().notes.length;
    },
    chunk() {
      return vendor.read();
    },
  },
});
