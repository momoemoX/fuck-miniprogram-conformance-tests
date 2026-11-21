// Compiled-framework idiom: u-i-u-p-bind-l-component-linkage (uni-app; 1387 occurrences in
// research/usage/compiled-idioms.json, e.g. label.wxml `u-i="bc7cc0ea-0" bind:__l="__l"
// u-p="{{a}}"` with vendor.js `methods:{__l:i}`). The parent-side runtime method `__l` links
// the native child node to the framework instance: the child triggers the custom event `__l`
// on attach and the parent records the linkage payload. Documented: dash-case attributes map
// to camelCase properties (framework/component-framework/properties.html); custom events with
// arbitrary names dispatch to same-named methods (framework/component-framework/event-system.html).
Component({
  properties: {
    childId: String,
    childProps: { type: Object, value: null },
  },
  data: {
    linkedSid: "",
    linkedLabel: "",
    linkCount: 0,
  },
  methods: {
    __l(event) {
      this.setData({
        linkedSid: event.detail.sid,
        linkedLabel: event.detail.props ? event.detail.props.label : "",
        linkCount: this.data.linkCount + 1,
      });
    },
  },
});
