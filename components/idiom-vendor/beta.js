// Second consumer of the shared vendor-like chunk: the same module instance must serve
// every component, so state written through alpha is visible here and vice versa.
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
      vendor.note("beta:" + (this.data.seed || ""));
      this.setData({ stamp: vendor.format("beta", this.data.seed || "?") });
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
