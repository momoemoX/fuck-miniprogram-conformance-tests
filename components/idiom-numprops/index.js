// Compiled-framework idiom: numbered-property-bindings (taro; 609 occurrences in
// research/usage/compiled-idioms.json, e.g. taro base.wxml
// `hover-class="{{xs.b(i.p1,'none')}}" ... style="{{i.st}}" class="{{i.cl}}"` with
// utils.wxs `return a === undefined ? b : a`). Element attributes come from numbered
// slots i.p0..i.pN delivered as one object property; the WXS applier xs.b fills the
// documented default when a slot is absent.
Component({
  properties: {
    i: { type: Object, value: {} },
  },
});
