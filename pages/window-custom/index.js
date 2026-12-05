// Fixture for cases/page-window-options.js. pages/window-default and pages/window-custom are
// identical except for page.json, so any difference in the window geometry the host reports
// here comes from the page configuration alone. Metrics are captured in onReady, while this
// page is the one the host is showing, so the case never reads another page's window.
Page({
  onLoad() {
    this.metrics = null;
  },
  onReady() {
    const info = wx.getWindowInfo();
    let menu = null;
    try {
      menu =
        typeof wx.getMenuButtonBoundingClientRect === "function"
          ? wx.getMenuButtonBoundingClientRect()
          : null;
    } catch {
      menu = null;
    }
    this.metrics = {
      windowWidth: info.windowWidth,
      windowHeight: info.windowHeight,
      screenHeight: info.screenHeight,
      statusBarHeight: info.statusBarHeight,
      menu,
    };
  },
});
