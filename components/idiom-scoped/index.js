// Compiled-framework idiom: data-v-scoped-class-suffix (uni-app; 753 occurrences in
// research/usage/compiled-idioms.json, e.g. uni-combox.wxss/wxml carrying
// `data-v-b3a94334` on nodes and selectors). The scoped-styles compiler appends a hash
// suffix class to nodes and compounds it into selectors. The base-library surface: the
// compound `.root.data-v-<hash>` selectors and descendant rules must work inside the
// component, and the same hash class must stay inert on page nodes because the rules live
// in the component's isolated style scope (documented on
// framework/component-framework/style.html: 默认 isolated，组件内外 class 指定的样式互不影响).
Component({});
