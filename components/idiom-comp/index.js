// Compiled-framework idiom: comp-self-referencing-wrapper-virtualHost (taro;  evidence
// comp.json `{"component":true,"usingComponents":{"comp":"./comp"}}` and taro.js
// `options:{addGlobalClass:!0,virtualHost:!t}`). The wrapper references its own tag so data
// can drive an unbounded tree; options combine virtualHost (min 2.11.2, documented on
// framework/component-framework/virtual-host.html: the wrapper node stops producing a real
// node, so class/style on the tag become inert) with addGlobalClass. Recursion is bounded
// by the depth property, which the suite page controls.
Component({
  options: {
    virtualHost: true,
    addGlobalClass: true,
  },
  properties: {
    depth: { type: Number, value: 0 },
  },
  methods: {
    // Walks the self-referenced instance chain so the case can assert the recursion
    // depth and per-instance identity without crossing selector boundaries.
    walk() {
      const child = this.selectComponent(".idiom-comp-nested");
      return [this.data.depth].concat(child ? child.walk() : []);
    },
    who() {
      return "idiom-comp-" + this.data.depth;
    },
  },
});
