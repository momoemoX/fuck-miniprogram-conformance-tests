// Compiled-framework idiom: styleIsolation-apply-shared-config (tdesign ships
// "apply-shared" per component; 194 occurrences in research/usage/compiled-idioms.json).
// This probe declares the isolation mode in the component JSON file (documented on
// framework/component-framework/style.html, min 2.10.1) instead of Component options,
// which is the compiled-framework configuration route. Documented effect: 页面 wxss 样式
// 将影响到自定义组件 (page styles apply into the component), but the component's styles
// never leak out.
Component({});
