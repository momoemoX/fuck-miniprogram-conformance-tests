const fontFace = require("../fixtures/font-face");

// wx.loadFontFace option surface beyond the plain Data URL success/failure pair:
// a network URL source, the `global` flag and the `desc.scopes` declaration.
async function loadFace(family, source, extra) {
  const record = { complete: null, failFired: false, order: [] };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("loadFontFace did not settle within 8s")), 8000);
    wx.loadFontFace({
      family,
      source,
      ...(extra || {}),
      success() {
        record.order.push("success");
      },
      fail() {
        record.failFired = true;
        record.order.push("fail");
      },
      complete(res) {
        record.complete = res;
        record.order.push("complete");
        clearTimeout(timer);
        resolve();
      },
    });
  });
  return {
    status: record.complete && record.complete.status,
    errMsg: record.complete && record.complete.errMsg,
    order: record.order,
    failFired: record.failFired,
  };
}

const LOADED = { status: "loaded", errMsg: "loadFontFace:ok", order: ["success", "complete"], failFired: false };

async function fontFaceOptions(config, check) {
  if (config.fixtureUrl) {
    await check("font.load-face-network-url", LOADED, async () =>
      loadFace(fontFace.family + "Net", 'url("' + config.fixtureUrl + fontFace.networkPath + '")'),
    );
  }
  await check("font.load-face-global-option", LOADED, async () =>
    loadFace(fontFace.family + "Global", fontFace.source, { global: true }),
  );
  await check("font.load-face-desc-scopes", LOADED, async () =>
    loadFace(fontFace.family + "Desc", fontFace.source, { desc: { scopes: ["webview"] } }),
  );
}

module.exports = { fontFaceOptions };
