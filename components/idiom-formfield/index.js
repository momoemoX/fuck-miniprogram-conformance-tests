// Compiled-framework idiom: wx-form-field-behavior-registration (vant/wux component
// factories; 11 occurrences in research/usage/compiled-idioms.json, e.g. vant
// common/component.js `options.behaviors.push('wx://form-field')` and wux baseComponent).
// The shared factory assembles the component options and pushes the reserved behavior
// before registration. Documented (framework/component-framework/behaviors.html +
// component/form.html): wx://form-field makes form recognise the component and return its
// name/value in the submit event detail.
const options = {
  properties: {
    name: { type: String, value: "" },
    value: { type: String, value: "" },
  },
};

options.behaviors = ["wx://form-field"];

Component(options);
