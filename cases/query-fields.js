const { query } = require("./support");

// Pins the SelectorQuery fields() contract in one case:
// - id/dataset/rect/size on a page view, with dataset keeping WXML literal types
//   ({{2}} stays a number, {{true}} stays a boolean, "02" stays a string);
// - computedStyle resolving "display"/"width" on that same view;
// - properties + computedStyle resolving on a built-in component (#native-switch whose
//   checked property is bound to the page's control.switch = false).
// The width is read with parseFloat because requesting computedStyle "width" alongside
// size:true overwrites the numeric width with the CSS string the host resolves to.
function queryFieldsPx(value) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

async function queryFields(check) {
  // PLACEHOLDER expected: pending 3.7.12 recording (switchDisplay is the least certain key).
  await check(
    "query.fields-contract",
    {
      id: "measure",
      amount: "number",
      enabled: "boolean",
      code: "02",
      width: 64,
      display: "block",
      checked: false,
      switchDisplay: "inline-block",
    },
    async () => {
      const stack = getCurrentPages();
      const page = stack[stack.length - 1];
      const measure = await query(page, "#measure", {
        id: true,
        dataset: true,
        rect: true,
        size: true,
        computedStyle: ["display", "width"],
      });
      const toggle = await query(page, "#native-switch", {
        properties: ["checked"],
        computedStyle: ["display"],
      });
      if (!measure || !toggle) throw new Error("Expected both #measure and #native-switch to resolve");
      const dataset = measure.dataset || {};
      return {
        id: measure.id,
        amount: typeof dataset.amount,
        enabled: typeof dataset.enabled,
        code: dataset.code,
        width: queryFieldsPx(measure.width),
        display: measure.display,
        checked: toggle.checked,
        switchDisplay: toggle.display,
      };
    },
  );
}

module.exports = { queryFields };
