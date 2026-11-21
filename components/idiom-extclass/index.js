// Compiled-framework idiom: externalClasses-mapped-from-classes (vant factory; 66 corpus
// files in research/usage/compiled-idioms.json, e.g. vant common/component.js mapping
// `classes: 'externalClasses'` and pushing the default 'custom-class'; lin-ui declares
// l-class/l-class-* arrays per component). The factory assembles the externalClasses list
// at runtime before registration; the base-library surface is that the assembled list is
// honoured with multiple external class names resolving on separate nodes (documented on
// framework/component-framework/external-classes.html).
const factoryOptions = {
  classes: ["size-class"],
};

const options = {
  properties: {
    label: { type: String, value: "" },
  },
};

options.externalClasses = factoryOptions.classes.slice();
options.externalClasses.push("custom-class");

Component(options);
