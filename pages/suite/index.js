const { channelOrder, subscriptions } = require("../../cases/channel");

const { framework } = require("../../cases/framework");
const { files } = require("../../cases/files");
const { platform } = require("../../cases/platform");
const { storage, binary } = require("../../cases/data");
const { http } = require("../../cases/http");
const { rendering } = require("../../cases/render");
const { routes } = require("../../cases/routes");
const { makeReport, TARGET } = require("../../cases/report");
const { update, delay } = require("../../cases/support");
const { descriptors } = require("../../cases/descriptors");
const { extended } = require("../../cases/extended");
const { composition } = require("../../cases/composition");
const { formats } = require("../../cases/file-formats");
const { sockets } = require("../../cases/socket");
const { controls } = require("../../cases/controls");
const { system } = require("../../cases/system");
const { structure } = require("../../cases/structure");
const { navigation } = require("../../cases/navigation");
const { componentContract } = require("../../cases/component-contract");
const { eventBoundary } = require("../../cases/event-boundary");
const { templateContract } = require("../../cases/template-contract");
const { definitionContract } = require("../../cases/definition-contract");
const { moduleContract } = require("../../cases/module-contract");
const { lifecycleContract } = require("../../cases/lifecycle-contract");
const { reuseContract } = require("../../cases/reuse-contract");
const { errorContract } = require("../../cases/error-contract");
const { appContract } = require("../../cases/app-contract");
const { wxsState } = require("../../cases/wxs-state");
const { inputContract } = require("../../cases/input-contract");
const { componentExtra } = require("../../cases/component-extra");
const { scrollContract } = require("../../cases/scroll-contract");
const { observerContract } = require("../../cases/observer-contract");
const { pageScrollContract } = require("../../cases/page-scroll");
const { componentCatalog } = require("../../cases/component-catalog");
const { promiseContract } = require("../../cases/promise-contract");
const { wxsResponder } = require("../../cases/wxs-responder");
const { modelContract } = require("../../cases/model-contract");
const { eventAdvanced } = require("../../cases/event-advanced");
const { componentPage } = require("../../cases/component-page");
const { componentOptions } = require("../../cases/component-options");
const { subpackageAsync } = require("../../cases/subpackage-async");
const { canvas2dContract } = require("../../cases/canvas-2d");
const { nodeQueryContract } = require("../../cases/node-query");
const { renderModernContract } = require("../../cases/render-modern");
const { routeBoundaries, reLaunchBoundaries } = require("../../cases/route-boundaries");
const { verifyColdStart } = require("../../cases/cold-start");
const { moduleConfig } = require("../../cases/module-config");
const { routerContract } = require("../../cases/router-contract");
const { wxsEvents } = require("../../cases/wxs-events");
const { eventObject } = require("../../cases/event-object");
const { componentLifetimes } = require("../../cases/component-lifetimes");
const { styleContract } = require("../../cases/style-contract");
const { runtimeLimits } = require("../../cases/runtime-limits");
const { httpExtended } = require("../../cases/http-extended");
const { controlsDriver } = require("../../cases/controls-driver");
const { controlsSwiperScroll } = require("../../cases/controls-swiper-scroll");
const { animationContract } = require("../../cases/animation-contract");
const { imageInfo } = require("../../cases/image-info");
const { idiomsView } = require("../../cases/idioms-view");
const { idiomsComposition } = require("../../cases/idioms-composition");
const { idiomsStyling } = require("../../cases/idioms-styling");
const { apiLongtail } = require("../../cases/api-longtail");
const { fontFaceOptions } = require("../../cases/font-face-options");
const { eventBindingSweep } = require("../../cases/event-binding-sweep");
const { wxmlAliasDirectives } = require("../../cases/wxml-alias-directives");
const { lifecycleOptionKeys } = require("../../cases/lifecycle-option-keys");
const { pageWindowOptions } = require("../../cases/page-window-options");
const { httpErrors } = require("../../cases/http-errors");
const { uploadAdvanced } = require("../../cases/upload-advanced");
const { downloadAdvanced } = require("../../cases/download-advanced");
const { socketAdvanced } = require("../../cases/socket-advanced");
const { controlsInputs } = require("../../cases/inputs-driver");
const { richAndFiles } = require("../../cases/rich-files");
const { canvasLongtail } = require("../../cases/canvas-extra");
const { storageSerialization } = require("../../cases/storage-serialization");
const { mediaBoundaries, videoBoundaries } = require("../../cases/media-boundaries");
const { tabbarNative } = require("../../cases/tabbar-native");
const { systemListeners } = require("../../cases/system-listeners");
const { interactiveErrors, strictInteractiveErrors } = require("../../cases/interactive-errors");
const { renderGesture } = require("../../cases/render-gesture");
const { dialogFeedback } = require("../../cases/dialog-feedback");
const { timingContract } = require("../../cases/timing-contract");
const { instanceDataIsolation } = require("../../cases/instance-data-isolation");
const { queryFields } = require("../../cases/query-fields");
const { renderMatrix } = require("../../cases/render-matrix");
const { rpxTokenizer } = require("../../cases/rpx-tokenizer");
const { longpressTap } = require("../../cases/longpress-tap");
const { settings } = require("../../cases/settings");
const { keyboard } = require("../../cases/keyboard");
const { legacyAudio } = require("../../cases/legacy-audio");
const { mapContext } = require("../../cases/map-context");
const { shareMenu } = require("../../cases/share-menu");
const { deviceSurface } = require("../../cases/device-surface");
const { canvasImageData } = require("../../cases/canvas-image-data");
const config = require("../../suite-config");

// Fails fast when the primitives every case depends on are unavailable.
async function preflight(page) {
  const within = (promise, what) =>
    Promise.race([
      promise,
      delay(3000).then(() => {
        throw new Error("Harness preflight failed: " + what + " did not complete");
      }),
    ]);
  await within(delay(1), "setTimeout");
  await within(update(page, { preflight: true }), "setData callback");
  if (page.data.preflight !== true) throw new Error("Harness preflight failed: setData did not apply");
}

Page({
  data: {
    preflight: false,
    callbackWidth: 10,
    styleMatrixMounted: false,
    rpxTokenMounted: false,
    rpxTokenStep: 1,
    rpxTokenDynamic: "",
    longpressTapMounted: false,
    legacyAudioMounted: false,
    mapContextMounted: false,
    wxsResponderMounted: false,
    wxsResponderStep: 1,
    wxsResponderPayload: null,
    modelMounted: false,
    modelText: "seed",
    modelCount: 5,
    modelFlag: true,
    modelInput: "init",
    eventAdvMounted: false,
    advDynMark: "v1",
    virtualHostMounted: false,
    globalClassMounted: false,
    styleSharedMounted: false,
    stylePageApplyMounted: false,
    stylePageSharedMounted: false,
    styleIsolatedMounted: false,
    treeRelMounted: false,
    treeOrder: ["first", "second"],
    behRelMounted: false,
    behRelShowSecond: true,
    asyncWidgetMounted: false,
    asyncWidgetTitle: "hello-pack",
    canvas2dMounted: false,
    nodeQueryMounted: false,
    nodeScrollTop: 0,
    nodeScrollIntoX: "",
    qSwitchChecked: false,
    qSliderVal: 20,
    animateMounted: false,
    serialMounted: false,
    mediaMounted: false,
    galleryMounted: false,
    movableMounted: false,
    movableX: 0,
    movableY: 0,
    pickerViewMounted: false,
    pickerViewValue: [0],
    pickerViewItems: ["a", "b", "c"],
    galleryFont: "",
    target: TARGET,
    reuseMounted: false,
    errorMounted: false,
    wxsMounted: false,
    wxsProbeMode: "write",
    wxsPageStep: 0,
    focusA: false,
    focusB: false,
    focusValue: "",
    boundInput: "",
    plpMounted: false,
    animData: null,
    multiSlotMounted: false,
    multiSlotItems: [],
    scrollTopValue: 0,
    scrollIntoTarget: "",
    scrollOffsetMounted: false,
    scrollOffsetTarget: "",
    watchedTop: "1500px",
    ioMounted: false,
    gestureMounted: false,
    fixedTop: 40,
    contentTop: 400,
    renderSwiperCurrent: 0,
    ioTargetLeft: 20,
    ioMultiMounted: false,
    globalMounted: false,
    routerMounted: false,
    moveMounted: false,
    moveKeyed: [],
    movePositional: [],
    pageEventMounted: false,
    groupMounted: false,
    styleGapMounted: false,
    wxsEventMounted: false,
    wxsScrollTop: 0,
    eventObjectMounted: false,
    definitionMounted: false,
    definitionInputs: {},
    templateMounted: false,
    boundaryMounted: false,
    contractMounted: false,
    contractCount: 0,
    amount: 31,
    formEmail: "",
    formNotify: false,
    tapCount: 0,
    textareaValue: "",
    inputFocus: false,
    loadImageSrc: "/fixtures/visual-sample.png",
    richNodes: [],
    decodeOn: true,
    activePercent: 0,
    activeOn: false,
    iconSize: 20,
    canvasExtraMounted: false,
    driverSwiperCurrent: 0,
    driverSwiperCircular: false,
    driverSwiperAutoplay: false,
    driverSwiperInterval: 800,
    driverRefresherEnabled: true,
    driverRefresherTriggered: false,
    appleVisible: true,
    extClass: "small-external",
    started: false,
    summary: "Ready",
    results: [],
    title: "raw",
    recipe: { notes: ["a", "b"] },
    fruit: ["pear", "plum"],
    hot: false,
    mounted: true,
    seasoning: "sweet",
    matrix: [{ x: 1, tag: "x" }, { x: 2 }],
    groups: [
      { label: "a", items: [1, 2] },
      { label: "b", items: [3] },
    ],
    pairs: { a: 2, b: 5 },
    templateName: "alpha",
    wide: false,
    outlet: "lead",
    invisible: false,
    branch: true,
    submitted: { value: 0 },
    control: {
      button: false,
      switch: false,
      slider: 0,
      progress: 0,
      checkbox: false,
      checkboxB: false,
      radio: false,
      input: 10,
      textarea: 10,
      picker: 0,
      text: false,
      image: "aspectFit",
      swiper: 200,
    },
    profiles: [
      "Core",
      config.fixtureUrl ? "HTTP enabled" : "HTTP skipped",
      config.socketUrl ? "Socket enabled" : "Socket skipped",
      config.profile ? "Profile " + config.profile : "Default app config",
    ].join(" · "),
  },

  async run() {
    if (this.data.started) return;
    this.setData({ started: true, summary: "Running" });
    const report = makeReport(this.selectedIds);
    const { check } = report;
    const strictWebContracts = Boolean(config.strictWebContracts || (this.selectedIds || []).some(id => id.indexOf("web.") === 0));
    let interrupted = null;
    try {
      // The harness itself relies on timers, promises and setData callbacks. Without
      // them every case would stall until its timeout, so stop with a clear reason.
      await preflight(this);
      await check("component.instance-data", [["mint"], []], () => {
        const first = this.selectComponent("#first");
        const second = this.selectComponent("#second");
        first.append("mint");
        return [first.snapshot(), second.snapshot()];
      });

      await check("event.bubble", ["source", "middle", "outer"], () => this.traceNotice("#bubbling"));
      await check("event.catch", ["source", "middle"], () => this.traceNotice("#stopped"));
      await check("channel.queued-order", ["oak", "elm"], channelOrder);

      await subscriptions(check);
      await errorContract(this, check);
      await appContract(check);
      await moduleContract(check);
      await lifecycleContract(check);
      await wxsState(this, check);
      await inputContract(this, check);
      await componentExtra(this, check);
      await scrollContract(this, check);
      await observerContract(this, check);
      await pageScrollContract(this, check);
      await framework(this, check);
      await composition(this, check);
      await structure(this, check);
      await componentContract(this, check);
      await eventBoundary(this, check);
      await templateContract(this, check);
      await definitionContract(this, check);
      await reuseContract(this, check);
      await controls(this, check);
      await rendering(this, check);
      await routes(check);
      await navigation(check);
      await routeBoundaries(check);
      await storage(check);
      await storageSerialization(this, check);
      await binary(check);
      await files(check);
      await descriptors(check);
      await formats(check);
      await platform(check);
      await mediaBoundaries(this, check);
      await legacyAudio(this, check);
      await mapContext(this, check);
      await interactiveErrors(check);
      await extended(this, check);
      await system(check);
      await settings(check);
      await keyboard(check);
      await shareMenu(check);
      await systemListeners(this, check);
      await deviceSurface(check);
      await componentCatalog(this, check);
      await promiseContract(check);
      await wxsResponder(this, check);
      await modelContract(this, check);
      await eventAdvanced(this, check);
      await componentPage(check);
      await componentOptions(this, check);
      await subpackageAsync(this, check);
      await canvas2dContract(this, check);
      await nodeQueryContract(this, check);
      await renderModernContract(this, check);
      await moduleConfig(this, check);
      await routerContract(this, check);
      await wxsEvents(this, check);
      await eventObject(this, check);
      await longpressTap(this, check);
      await componentLifetimes(this, check);
      await styleContract(this, check);
      await rpxTokenizer(this, check);
      await controlsDriver(this, check);
      await controlsSwiperScroll(this, check);
      await controlsInputs(this, check);
      await richAndFiles(this, check, config.fixtureUrl);
      await canvasLongtail(this, check);
      await canvasImageData(check);
      await runtimeLimits(this, check);
      if (config.fixtureUrl) await videoBoundaries(this, config.fixtureUrl, check);
      if (config.socketUrl) await sockets(config.socketUrl, check);
      if (config.socketUrl) await socketAdvanced(config.socketUrl, check);
      if (config.fixtureUrl) await downloadAdvanced(config.fixtureUrl, check);
      if (config.fixtureUrl) await uploadAdvanced(config.fixtureUrl, check);
      if (config.fixtureUrl) await httpErrors(config.fixtureUrl, check);
      if (config.fixtureUrl) await http(config.fixtureUrl, check);
      if (config.fixtureUrl) await httpExtended(config.fixtureUrl, check);
      await animationContract(this, check);
      await imageInfo(this, check);
      await idiomsView(this, check);
      await idiomsComposition(this, check);
      await idiomsStyling(this, check);
      await apiLongtail(this, config, check);
      await fontFaceOptions(config, check);
      await eventBindingSweep(this, check);
      await wxmlAliasDirectives(this, check);
      await lifecycleOptionKeys(this, check);
      await pageWindowOptions(this, check);
      // Profile-only cases: the native tabBar APIs need an app without a custom tabBar,
      // so they are registered only for the project copy built by --profile native-tabbar.
      if (config.profile === "native-tabbar") await tabbarNative(this, check);
      // Destructive-stack reLaunch cases replace this page instance with a fresh
      // pages/suite/index, so they MUST run last after every case that uses `this`.
      await timingContract(this, check);
      await instanceDataIsolation(check);
      await queryFields(check);
      await renderMatrix(this, check);
      await renderGesture(this, check);
      await dialogFeedback(check);
      await reLaunchBoundaries(check);
      if (strictWebContracts) {
        await strictInteractiveErrors(check);
      }
    } catch (error) {
      interrupted = String(error && error.message ? error.message : error);
    }

    let reportedSDK = null;
    try {
      reportedSDK = wx.getAppBaseInfo().SDKVersion || null;
    } catch {
      /* A partial implementation can still produce a case report. */
    }
    const finalReport = {
      target: TARGET,
      interrupted,
      reportedSDK,
      profiles: {
        core: true,
        http: !!config.fixtureUrl,
        socket: !!config.socketUrl,
        driver: !!config.driver,
        strictWebContracts,
      },
      breakdown: report.breakdown(),
      results: report.results,
    };
    const host = getCurrentPages().find((entry) => entry.route === "pages/suite/index") || this;
    host.report = finalReport;
    if (host !== this) this.report = finalReport;
    host.setData({
      results: report.results,
      summary: interrupted ? "Interrupted: " + interrupted : report.summary(),
      baselineScore: interrupted ? "No final score for an interrupted run" : report.baselineScore(),
      breakdownSummary: interrupted ? "" : report.breakdownSummary(),
    });
  },

  onLoad(options) {
    this.entryOptions = options || {};
    this.__onLoadRan = true;
    const app = getApp();
    if (app && app.bootTrace) app.bootTrace.push("page.load");
  },

  onReady() {
    const app = getApp();
    if (app && app.reLaunchProbe && typeof app.reLaunchProbe.onSuiteReady === "function") {
      app.reLaunchProbe.onSuiteReady(this);
    }
  },

  onUnload() {
    const app = getApp();
    if (app && app.reLaunchProbe && typeof app.reLaunchProbe.onSuiteUnload === "function") {
      app.reLaunchProbe.onSuiteUnload();
    }
  },

  verifyColdStart(kind, snapshot) {
    return verifyColdStart(this, kind, snapshot);
  },

  // Diagnostic hook: runs only the listed case IDs. Used to re-check pending
  // expectations in a specific implementation without a full run.
  async runSelected(ids) {
    this.selectedIds = ids;
    await this.run();
  },

  boomLeaf() {
    if (this.errorTrace) this.errorTrace.push("leaf");
  },
  boomInner() {
    if (this.errorTrace) this.errorTrace.push("inner");
    if (this.throwInnerBoom) throw new Error("suite-boom-marker");
  },
  boomOuter() {
    if (this.errorTrace) this.errorTrace.push("outer");
  },

  onFocusA(event) {
    this.pushInputTrace(["focus", typeof event.detail.height === "number", typeof event.detail.value === "string"]);
  },
  onBlurA(event) {
    this.pushInputTrace(["blur", typeof event.detail.height === "number", typeof event.detail.value === "string"]);
  },
  onFocusB(event) {
    this.pushInputTrace(["focus", typeof event.detail.height === "number", typeof event.detail.value === "string"]);
  },
  onBlurB(event) {
    this.pushInputTrace(["blur", typeof event.detail.height === "number", typeof event.detail.value === "string"]);
  },
  pushInputTrace(entry) {
    if (!this.inputTrace) this.inputTrace = [];
    this.inputTrace.push(entry);
    if (this.inputWaiters) {
      const length = this.inputTrace.length;
      this.inputWaiters = this.inputWaiters.filter((waiter) => {
        if (length >= waiter.length) {
          waiter.resolve();
          return false;
        }
        return true;
      });
    }
  },
  waitForInputTrace(length, timeout = 3000) {
    if (!this.inputTrace) this.inputTrace = [];
    if (this.inputTrace.length >= length) return Promise.resolve();
    if (!this.inputWaiters) this.inputWaiters = [];
    return new Promise((resolve, reject) => {
      const waiter = { length, resolve };
      this.inputWaiters.push(waiter);
      setTimeout(() => {
        this.inputWaiters = this.inputWaiters.filter((entry) => entry !== waiter);
        reject(new Error("Expected " + length + " input events, got " + this.inputTrace.length));
      }, timeout);
    });
  },

  // Probes for the WXS event responder, capture-catch and event object cases. Each case
  // installs this.eventTrace before acting and removes it in finally.
  traceEvent(entry) {
    if (this.eventTrace) this.eventTrace.push(entry);
  },
  onWxsEvent(payload) {
    this.traceEvent(["wxs", payload]);
  },
  onWxsOuterTouch(event) {
    this.traceEvent(["outer", event.type]);
  },
  evtCapCatchOuter() {
    this.traceEvent("capture-catch-outer");
  },
  evtBindOuter() {
    this.traceEvent("bind-outer");
  },
  evtCapBindMid() {
    this.traceEvent("capture-bind-mid");
  },
  evtBindMid() {
    this.traceEvent("bind-mid");
  },
  evtBindHost() {
    this.traceEvent("bind-host");
  },
  evtObjectOuter(event) {
    this.traceEvent(event);
  },
  evtTouch(event) {
    this.traceEvent(event);
  },
  onResize(size) {
    const app = getApp();
    if (app.pageEventTrace) {
      const width = size && size.size ? size.size.windowWidth : null;
      const height = size && size.size ? size.size.windowHeight : null;
      app.pageEventTrace.push(["suite-page", "onResize", width > height ? "landscape" : "portrait"]);
    }
  },

  getScrollEvents() {
    return this.scrollEvents || [];
  },

  onPageScroll(event) {
    if (!this.pageScrollTrace) this.pageScrollTrace = [];
    this.pageScrollTrace.push(Math.round(event.scrollTop));
  },
  onReachBottom() {
    if (this.pageScrollTrace) this.pageScrollTrace.push("bottom");
  },
  onPullDownRefresh() {
    if (this.pullDownTrace) this.pullDownTrace.push("refresh");
  },

  onScrollFixture(event) {
    if (!this.scrollEvents) this.scrollEvents = [];
    this.scrollEvents.push({
      top: Math.round(event.detail.scrollTop),
      height: Math.round(event.detail.scrollHeight),
    });
  },
  onScrollOffsetFixture(event) {
    if (!this.scrollOffsetEvents) this.scrollOffsetEvents = [];
    this.scrollOffsetEvents.push(Math.round(event.detail.scrollTop));
  },
  onNodeScrollUpper() {
    if (this.nodeScrollEdges) this.nodeScrollEdges.push("upper");
  },
  onNodeScrollLower() {
    if (this.nodeScrollEdges) this.nodeScrollEdges.push("lower");
  },

  boundaryHost(event) {
    getApp().boundaryTrace.push(["host", event.detail.value]);
    if (this.boundaryTargets) this.boundaryTargets.push(event.target.id, event.currentTarget.id);
    if (this.boundaryDatasets) {
      this.boundaryDatasets.push(event.target.dataset.kind, event.currentTarget.dataset.kind);
    }
  },

  boundaryAncestor(event) {
    getApp().boundaryTrace.push(["ancestor", event.detail.value]);
    if (this.boundaryTargets) this.boundaryTargets.push(event.currentTarget.id);
  },

  recordAdvEvent(at, event) {
    const app = getApp();
    if (app.advEventTrace) {
      app.advEventTrace.push({
        at,
        mark: Object.assign({}, event.mark || {}),
        targetDs: event.target && event.target.dataset ? event.target.dataset.ds : undefined,
        currentDs:
          event.currentTarget && event.currentTarget.dataset
            ? event.currentTarget.dataset.ds
            : undefined,
      });
    }
  },
  advBindHost(event) {
    this.recordAdvEvent("bind-host", event);
  },
  advMutMid(event) {
    this.recordAdvEvent("mut-mid", event);
  },
  advMutOuter(event) {
    this.recordAdvEvent("mut-outer", event);
  },
  advBindOuter(event) {
    this.recordAdvEvent("bind-outer", event);
  },
  advMutInner(event) {
    this.recordAdvEvent("mut-inner", event);
  },
  advCatchMid(event) {
    this.recordAdvEvent("catch-mid", event);
  },
  advCatchOuter(event) {
    this.recordAdvEvent("catch-outer", event);
  },
  advCapBindOuter(event) {
    this.recordAdvEvent("cap-bind-outer", event);
  },
  advMutCapMid(event) {
    this.recordAdvEvent("mut-cap-mid", event);
  },
  advBindCapHost(event) {
    this.recordAdvEvent("bind-cap-host", event);
  },
  onWxsNotify(event) {
    if (this.wxsNotifyTrace) this.wxsNotifyTrace.push(event.detail);
  },
  onAsyncWidgetReady(event) {
    if (this.asyncWidgetEvents) this.asyncWidgetEvents.push(event.detail);
  },

  // Fixture handlers for the driver-driven control cases (cases/controls-driver.js).
  onControlSwitchChange(event) {
    if (this.switchTrace) this.switchTrace.push({ value: event.detail.value });
  },
  onControlGroupChange(event) {
    const value = event.detail.value;
    if (this.controlGroupTrace) this.controlGroupTrace.push(Array.isArray(value) ? value.slice() : value);
  },
  onRenderSwiperChange(event) {
    (this.renderSwiperTrace || (this.renderSwiperTrace = [])).push({ kind: "change", ...event.detail });
  },
  onRenderSwiperFinish(event) {
    (this.renderSwiperTrace || (this.renderSwiperTrace = [])).push({ kind: "animationfinish", ...event.detail });
  },
  onMovableViewChange(event) {
    (this.movableTrace || (this.movableTrace = [])).push(event.detail);
  },
  onPickerViewChange(event) {
    if (this.pickerViewTrace) this.pickerViewTrace.push(event.detail.value);
  },
  onNativeFormSubmit(event) {
    if (this.formTrace) this.formTrace.push({ value: event.detail.value });
  },
  onNativeFormReset(event) {
    if (this.formTrace) this.formTrace.push({ type: "reset" });
  },
  onDriverSwiperChange(event) {
    if (this.swiperTrace) this.swiperTrace.push({ kind: "change", current: event.detail.current, source: event.detail.source, currentItemId: event.detail.currentItemId });
  },
  onDriverSwiperAnimationFinish(event) {
    if (this.swiperTrace) this.swiperTrace.push({ kind: "animationfinish", current: event.detail.current, source: event.detail.source, currentItemId: event.detail.currentItemId });
  },
  onDriverScroll(event) {
    if (this.driverScrollTrace) this.driverScrollTrace.push({ top: Math.round(event.detail.scrollTop), height: Math.round(event.detail.scrollHeight) });
  },
  onDriverRefresherRefresh() {
    if (this.driverScrollTrace) this.driverScrollTrace.push("refresherrefresh");
  },
  onDriverScrollToLower() {
    if (this.driverScrollTrace) this.driverScrollTrace.push("tolower");
  },
  onNativeInput(event) {
    if (this.inputTrace) this.inputTrace.push({ value: event.detail.value, cursor: event.detail.cursor, hasKeyCode: event.detail.keyCode !== undefined });
  },
  onNativeInputConfirm(event) {
    if (this.inputTrace) this.inputTrace.push({ confirm: event.detail.value });
  },
  onNativeInputBlur(event) {
    const detail = event.detail || {};
    if (this.inputTrace)
      this.inputTrace.push({
        blur: true,
        hasHeight: detail.height !== undefined,
        value: detail.value,
        height: detail.height,
      });
  },
  onNativeTextareaInput(event) {
    if (this.textareaTrace) this.textareaTrace.push({ value: event.detail.value, cursor: event.detail.cursor });
  },
  onNativeTextareaBlur(event) {
    if (this.textareaTrace) this.textareaTrace.push({ blur: true });
  },
  onNativeSliderChanging(event) {
    if (this.sliderTrace) this.sliderTrace.push({ kind: "changing", value: event.detail.value });
  },
  onNativeSliderChange(event) {
    if (this.sliderTrace) this.sliderTrace.push({ kind: "change", value: event.detail.value });
  },
  onImageLoad(event) {
    if (this.imageTrace) this.imageTrace.push({ kind: "load", width: event.detail.width, height: event.detail.height });
  },
  onImageError(event) {
    if (this.imageTrace) this.imageTrace.push({ kind: "error", errMsg: event.detail.errMsg });
  },
  onProgressActiveEnd(event) {
    if (this.progressTrace) this.progressTrace.push({ curPercent: event.detail.curPercent });
  },

  onTapCounterTap() {
    this.setData({ tapCount: this.data.tapCount + 1 });
  },

  showReport() {
    this.setData({ reportText: JSON.stringify(this.report) });
  },

  traceNotice(selector) {
    this.trace = [];
    this.selectComponent(selector).announce();
    return this.trace.slice();
  },

  onTapOnlyTap(event) {
    (this.longpressTrace || (this.longpressTrace = [])).push(event.type);
  },

  onLongpressBoundTap(event) {
    (this.longpressTrace || (this.longpressTrace = [])).push(event.type);
  },

  onLongpressBound(event) {
    (this.longpressTrace || (this.longpressTrace = [])).push(event.type);
  },

  savePayload(event) {
    this.lastNotice = event.detail;
  },
  outerCapture() {
    this.trace.push("outer-capture");
  },
  middleCapture() {
    this.trace.push("middle-capture");
  },
  source() {
    this.trace.push("source");
  },
  middle() {
    this.trace.push("middle");
  },
  outer() {
    this.trace.push("outer");
  },
});
