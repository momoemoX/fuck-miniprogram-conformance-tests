Page({
  data: {
    ready: false,
    kind: "",
    mode: "selector",
    stateJSON: "",
    range: ["Alpha", "Beta", "Gamma"],
    multiRange: [
      ["Alpha", "Beta"],
      ["One", "Two"],
    ],
    pickerValue: 0,
    pickerViewValue: [0],
    inertia: false,
  },
  onLoad(query) {
    this.fixture = JSON.parse(decodeURIComponent(query.fixture || "%7B%7D"));
    this.state = { ready: true, events: [], underlay: 0, scrollTop: 0 };
    this.localFiles = [];
    this.unloaded = false;
    const mode = this.fixture.mode || "selector";
    const values = {
      selector: 0,
      multiSelector: [0, 0],
      time: "10:00",
      date: "2026-01-01",
      region: ["北京市", "北京市", "东城区"],
    };
    this.setData({
      ready: true,
      kind: this.fixture.kind,
      mode,
      pickerValue: values[mode],
      inertia: Boolean(this.fixture.inertia),
    });
    this.publish();
  },
  publish() {
    if (!this.unloaded) this.setData({ stateJSON: JSON.stringify(this.state) });
  },
  record(method, event, res) {
    this.state.events.push({ method, event, res });
    this.publish();
  },
  localAsset(asset, extension) {
    const fs = wx.getFileSystemManager();
    const file =
      wx.env.USER_DATA_PATH +
      "/interactive-" +
      Date.now() +
      "-" +
      this.localFiles.length +
      "." +
      extension;
    fs.writeFileSync(file, fs.readFileSync(asset));
    this.localFiles.push(file);
    this.state.localPath = file;
    this.publish();
    return file;
  },
  expand(value) {
    const assets = {
      $image1: "/interactive/assets/one.png",
      $image2: "/interactive/assets/two.png",
      $image3: "/interactive/assets/three.png",
      $video: "/fixtures/sample.mp4",
    };
    if (value === "$localImage")
      return this.localAsset("/interactive/assets/one.png", "png");
    if (value === "$localDocument")
      return this.localAsset("/interactive/assets/document.pdf", "pdf");
    if (typeof value === "string") return assets[value] || value;
    if (Array.isArray(value)) return value.map((v) => this.expand(v));
    if (value && typeof value === "object") {
      const result = {};
      Object.keys(value).forEach((key) => {
        result[key] = this.expand(value[key]);
      });
      return result;
    }
    return value;
  },
  invoke(method, options) {
    try {
      wx[method]({
        ...options,
        success: (res) => {
          const files =
            res.tempFilePaths ||
            (res.tempFiles || []).map((file) => file.tempFilePath || file.path);
          if (files.length) this.state.filePath = files[0];
          if (res.tempFilePath) this.state.filePath = res.tempFilePath;
          this.record(method, "success", res);
        },
        fail: (res) => this.record(method, "fail", res),
        complete: (res) => this.record(method, "complete", res),
      });
    } catch (error) {
      this.record(method, "throw", { message: String(error) });
    }
  },
  run() {
    this.invoke(this.fixture.method, this.expand(this.fixture.options || {}));
  },
  inspectFile() {
    this.invoke("getImageInfo", { src: this.state.filePath });
  },
  previewFile() {
    this.invoke("previewImage", { urls: [this.state.filePath] });
  },
  underlay() {
    this.state.underlay += 1;
    this.publish();
  },
  pickerChange(event) {
    this.record("picker", "change", event.detail);
    this.setData({ pickerValue: event.detail.value });
  },
  pickerCancel(event) {
    this.record("picker", "cancel", event.detail);
  },
  pickerColumnChange(event) {
    this.record("picker", "columnchange", event.detail);
  },
  pickerViewChange(event) {
    this.record("picker-view", "change", event.detail);
  },
  scrollViewScroll(event) {
    this.record("scroll-view", "scrollViewScroll", event.detail);
  },
  swiperChange(event) {
    this.record("swiper", "swiperChange", event.detail);
  },
  swiperFinish(event) {
    this.record("swiper", "swiperAnimationfinish", event.detail);
  },
  movableChange(event) {
    this.record("movable-view", "movableChange", event.detail);
  },
  canvasTouch(event) {
    const touch = event.touches[0] || {};
    this.record("canvas", "touchstart", {
      hasX: "x" in touch,
      hasY: "y" in touch,
      x: touch.x,
      y: touch.y,
    });
  },
  inputKey(event) {
    this.record("input", "input", event.detail);
  },
  inputConfirm(event) {
    this.record("input", "confirm", event.detail);
  },
  inputRange(event) {
    this.record("input", "input", event.detail);
    wx.getSelectedTextRange({
      success: (res) =>
        this.record("input", "range", { start: res.start, end: res.end }),
    });
  },
  textareaLineChange(event) {
    this.record("textarea", "linechange", event.detail);
  },
  onPageScroll(event) {
    this.state.scrollTop = event.scrollTop;
    this.publish();
  },
  onReachBottom() {
    this.record("Page", "reachBottom", {});
  },
  onPullDownRefresh() {
    this.record("Page", "pullDownRefresh", {});
    wx.stopPullDownRefresh();
  },
  onUnload() {
    this.unloaded = true;
    for (const file of this.localFiles) {
      try {
        wx.getFileSystemManager().unlinkSync(file);
      } catch (error) {
        console.warn("Interactive fixture cleanup", String(error));
      }
    }
  },
});
