// The 17 checks on this page were first recorded on the earlier 3.7.0 browser host. The
// 11 checks that do not need a caret, the keyboard or a native dialog were re-observed on
// the 3.7.12 simulator by tools/devtools/input-profile.cjs (evidence:
// fixtures/input-profile-3.7.12.json) and still match, so no expected value changed.
// Six checks stay manual because the automation layer cannot produce them:
// input.cursor-insert and input.selected-range need caret/selection control,
// input.confirm needs the keyboard confirm key, input.maxlength-zero needs real
// keystrokes (element.input() bypasses the native maxlength guard), and ui.modal-confirm /
// ui.actionsheet-select are native host windows.
const expected = {
  "input.detail": { value: "lime", cursor: 4 },
  "form.text": "lime",
  "form.radio": "red",
  "form.checkbox": ["peel"],
  "form.switch": true,
  "form.custom-field": "custom-value",
  "touch.longpress": ["start", "hold", "end"],
  "input.cursor-insert": { value: "lXime", cursor: 2 },
  // Observed on that host: a bindinput return value does not alter the
  // displayed text or the event detail.
  "input.return-ignored": { display: "abc", detail: "abc" },
  "input.confirm": { value: "go" },
  "input.maxlength-zero": "",
  "input.keeps-typed-value": { afterUnrelated: "seed", afterBound: "explicit" },
  // Observed on that host: input events do not reach ancestor view
  // handlers (an independent implementation bubbles them; recorded as a difference).
  "input.bubbles-parent": null,
  "form.reset-defaults": { text: "", enabled: false, parts: [], color: "", amount: "" },
  "ui.modal-confirm": true,
  "ui.actionsheet-select": 0,
  "input.selected-range": { start: 2, end: 2 },
};

Page({
  data: {
    keepValue: "",
    rows: Object.keys(expected).map((id) => ({ id, status: "NOT RUN", detail: "" })),
  },
  record(id, value) {
    // The value is kept verbatim so tools/devtools/input-profile.cjs can read back what
    // the 3.7.12 host produced instead of parsing the Expected/actual detail string.
    this.observed = this.observed || {};
    this.observed[id] = value;
    const expectedText = JSON.stringify(expected[id]);
    const actualText = JSON.stringify(value);
    this.setData({
      rows: this.data.rows.map((row) =>
        row.id !== id
          ? row
          : {
              id,
              status: actualText === expectedText ? "PASS" : "FAIL",
              detail: "Expected " + expectedText + ", actual " + actualText,
            },
      ),
    });
  },
  input(event) {
    this.lastInputDetail = { value: event.detail.value, cursor: event.detail.cursor };
  },
  cursor(event) {
    this.lastCursorDetail = { value: event.detail.value, cursor: event.detail.cursor };
    wx.getSelectedTextRange({
      success: (result) => {
        this.lastRange = { start: result.start, end: result.end };
      },
    });
  },
  transform(event) {
    this.lastTransformDetail = event.detail.value;
  },
  confirm(event) {
    this.lastConfirmDetail = { value: event.detail.value };
  },
  zero(event) {
    this.lastZeroDetail = event.detail.value;
  },
  bubbleParent(event) {
    this.lastBubble = { type: event.type, value: event.detail.value };
  },
  submit(event) {
    const values = event.detail.value;

    this.record("input.detail", this.lastInputDetail);
    this.record("form.text", values.fruit);
    this.record("form.radio", values.color);
    this.record("form.checkbox", values.parts);
    this.record("form.switch", values.enabled);
    this.record("form.custom-field", values.customField);
  },
  submitReset(event) {
    this.record("form.reset-defaults", event.detail.value);
  },
  recordCursor() {
    this.record("input.cursor-insert", this.lastCursorDetail);
  },
  recordTransform(display) {
    this.record("input.return-ignored", { display, detail: this.lastTransformDetail });
  },
  recordConfirm() {
    this.record("input.confirm", this.lastConfirmDetail);
  },
  recordZero(display) {
    this.record("input.maxlength-zero", display);
  },
  recordKeep(readings) {
    this.record("input.keeps-typed-value", readings);
  },
  recordBubble() {
    this.record("input.bubbles-parent", this.lastBubble || null);
  },
  keepNoise() {
    this.setData({ keepNoise: (this.data.keepNoise || 0) + 1 });
  },
  keepExplicit() {
    this.setData({ keepValue: "explicit" });
  },
  recordCursorRange() {
    this.record("input.selected-range", this.lastRange);
  },
  showModal() {
    wx.showModal({
      title: "Suite",
      content: "Confirm?",
      success: (result) => {
        this.record("ui.modal-confirm", result.confirm === true && result.cancel === false);
      },
      fail: (error) => {
        this.record("ui.modal-confirm", "fail:" + error.errMsg);
      },
    });
  },
  showSheet() {
    wx.showActionSheet({
      itemList: ["Alpha", "Beta"],
      success: (result) => {
        this.record("ui.actionsheet-select", result.tapIndex);
      },
      fail: (error) => {
        this.record("ui.actionsheet-select", "fail:" + error.errMsg);
      },
    });
  },
  start() {
    this.gestures = ["start"];
  },
  hold() {
    this.gestures.push("hold");
  },
  end() {
    this.gestures.push("end");
    this.record("touch.longpress", this.gestures);
  },
});
