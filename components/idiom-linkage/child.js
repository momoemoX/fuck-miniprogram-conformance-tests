// Child side of the u-i/u-p/bind:__l compiled linkage idiom (uni-app vendor runtime):
// the dash-case attributes arrive as the camelCase properties uI/uP, and the child links
// itself to the framework instance by triggering the `__l` event during attached with the
// instance id and the props object. The uP observer mirrors the compiled props sync.
Component({
  properties: {
    uI: { type: String, value: "" },
    uP: { type: Object, value: null, observer: "onProps" },
  },
  data: {
    parsed: "",
  },
  lifetimes: {
    attached() {
      this.triggerEvent("__l", { sid: this.data.uI, props: this.data.uP });
    },
  },
  methods: {
    onProps(value) {
      this.setData({ parsed: value ? value.label + "#" + value.count : "" });
    },
  },
});
