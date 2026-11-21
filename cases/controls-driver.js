const { update, waitUntil, settled, delay } = require("./support");
const { driverEnabled, drive } = require("./driver");

// tap-driven control cases over the fixtures/controls.wxml
// fixture elements. The driver (tools/devtools/run.cjs) performs the touches because page
// scripts cannot synthesise them, so every case is gated on driverEnabled().
//
// Documented behaviour (official WeChat component docs,
// sources in fixtures/spec-matrix.json RENDER-01/NET-04):
//   - switch fires change with {value} when tapped; a bound checked attribute makes the
//     tap flip the rendered state from the bound value;
//   - checkbox-group/radio-group fire change with {value: [...]} of the selected values;
//     radios inside one name-less group are mutually exclusive per group;
//   - button with form-type="submit"/"reset" submits/resets its owning <form>; the submit
//     event detail carries the named form fields (built-in form components report their
//     value, switch reports checked);
//   - a disabled button must not deliver taps;
//   - label with for="id" forwards taps to the labelled control.
// detail value shapes come from the 3.7.12 measurement recorded in each case.
async function controlsDriver(page, check) {
  if (!driverEnabled()) return;

  await check("control.switch-tap-change", [{ value: true }, { value: false }], async () => {
    page.switchTrace = [];
    try {
      await drive("#native-switch", "tap");
      await waitUntil(() => page.switchTrace.length >= 1);
      const afterFirstTap = page.switchTrace.slice();
      // The checked attribute is bound to data.control.switch, so the second tap flips
      // the rendered state back and change must report the flipped value.
      await drive("#native-switch", "tap");
      await waitUntil(() => page.switchTrace.length >= 2);
      return afterFirstTap.concat(page.switchTrace.slice(1));
    } finally {
      delete page.switchTrace;
    }
  });

  await check("control.checkbox-group-change", [["a"], [["a", "b"]]], async () => {
    page.controlGroupTrace = [];
    try {
      await drive("#native-cb-a", "tap");
      await waitUntil(() => page.controlGroupTrace.length >= 1);
      const first = page.controlGroupTrace[0];
      await drive("#native-cb-b", "tap");
      await waitUntil(() => page.controlGroupTrace.length >= 2);
      await settled(() => page.controlGroupTrace, { quietMs: 120 });
      return [first, page.controlGroupTrace.slice(1)];
    } finally {
      delete page.controlGroupTrace;
      await update(page, { control: Object.assign({}, page.data.control, { checkbox: false, checkboxB: false }) });
    }
  });

  await check("control.radio-group-exclusive", ["a", ["b"]], async () => {
    page.controlGroupTrace = [];
    try {
      await drive("#radio-choice-a", "tap");
      await waitUntil(() => page.controlGroupTrace.length >= 1);
      const first = page.controlGroupTrace[0];
      await drive("#radio-choice-b", "tap");
      await waitUntil(() => page.controlGroupTrace.length >= 2);
      await settled(() => page.controlGroupTrace, { quietMs: 120 });
      return [first, page.controlGroupTrace.slice(1)];
    } finally {
      delete page.controlGroupTrace;
    }
  });

  await check("control.disabled-button-blocks-tap", [0, 1], async () => {
    try {
      await update(page, { tapCount: 0, control: Object.assign({}, page.data.control, { button: true }) });
      await drive("#tap-counter-btn", "tap");
      // Negative window: a disabled button must not deliver the tap.
      await delay(500);
      const disabledCount = page.data.tapCount;
      await update(page, { control: Object.assign({}, page.data.control, { button: false }) });
      await drive("#tap-counter-btn", "tap");
      await waitUntil(() => page.data.tapCount >= 1);
      return [disabledCount, page.data.tapCount];
    } finally {
      await update(page, { tapCount: 0, control: Object.assign({}, page.data.control, { button: false }) });
    }
  });

  await check("control.form-submit-reset", { submitted: { email: "suite@example.com", notify: true }, reset: true }, async () => {
    page.formTrace = [];
    try {
      await update(page, { formEmail: "suite@example.com", formNotify: true });
      await drive("#form-submit-btn", "tap");
      await waitUntil(() => page.formTrace.some((entry) => entry.value));
      const submitted = page.formTrace.find((entry) => entry.value).value;
      await update(page, { formEmail: "changed@example.com", formNotify: false });
      await drive("#form-reset-btn", "tap");
      await waitUntil(() => page.formTrace.some((entry) => entry.type === "reset"));
      return {
        submitted,
        reset: page.formTrace.some((entry) => entry.type === "reset"),
      };
    } finally {
      delete page.formTrace;
      await update(page, { formEmail: "", formNotify: false });
    }
  });

  await check("control.label-for-toggles-checkbox", [["a"]], async () => {
    page.controlGroupTrace = [];
    try {
      await update(page, { control: Object.assign({}, page.data.control, { checkbox: false }) });
      await drive("#cb-a-label", "tap");
      await waitUntil(() => page.controlGroupTrace.length >= 1);
      return page.controlGroupTrace.slice();
    } finally {
      delete page.controlGroupTrace;
      await update(page, { control: Object.assign({}, page.data.control, { checkbox: false, checkboxB: false }) });
    }
  });
}

module.exports = { controlsDriver };
