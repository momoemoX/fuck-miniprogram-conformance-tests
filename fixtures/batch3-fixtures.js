// Input constants for the batch-3 cases.
// Cases consume these so mutations have a repo-side surface.
module.exports = {
  // control.slider-tap-steps — the slider fixture carries step=10, max=100;
  // a tap must land the value on a step boundary.
  sliderTapRatio: 0.5,

  // input.input-event-detail — maxlength is bound to control.input (data);
  // the typed text and the truncation probe come from here.
  inputText: "suite-input",
  inputAssert: "suite-input",
  inputOverMax: "suite-input-over-max-length",

  // input.textarea-input — textarea mirrors the input contract.
  textareaText: "suite-textarea",
  textareaAssert: "suite-textarea",

  // input.keyboard-range — focus is driven through the bound focus attribute;
  // the selection probe reads getSelectedTextRange while focused.
  keyboardFocusMs: 900,
  keyboardFocusText: "focused-text",
  // Assertion-only caret expectation: the caret sits at the end of the focused text.
  keyboardFocusLength: 12,

  // navigator.tap-route — the fixture navigator targets /pages/surface/index
  // with a query marker; the case waits for the route and asserts the query arrives.
  navigatorQuery: "from=navigator-fixture",

  // image.load-error — the packaged image is 60x30; the error probe points at a
  // missing path. load/error detail fields per the image contract.
  imageMissingSrc: "/fixtures/visual-sample-missing.png",

  // richtext.nodes-forms — the documented nodes array form and the entity
  // decode behaviour of the text fixture.
  richNodesArray: [
    { name: "div", attrs: { class: "rich-wrapper", style: "color: red; height: 40px;" } },
    { name: "span", attrs: { class: "rich-inner" }, children: [{ type: "text", text: "rich-suite" }] },
  ],

  // fs.error-paths — probes against fixtures/runtime-fixtures territory; the
  // base directory under USER_DATA_PATH is created and removed per case.
  fsProbeDir: "suite-fs-errors",
  fsProbeFile: "suite-fs-file.txt",
  fsMissingPath: "suite-nonexistent.txt",

  // fs.saved-lifecycle — saveFile from USER_DATA_PATH is documented to be
  // disallowed; the temp file comes from downloadFile against /bytes (3-byte payload).
  savedFileBytes: 2048,
  expectedSavedSize: 3,
  downloadPath: "/bytes",

  // canvas.longtail — pattern, shadow, dash and ImageData probes on the 2d
  // canvas node; the measured colour comes from the fill below.
  canvasFill: "#204080",
};
