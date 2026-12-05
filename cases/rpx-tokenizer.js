const { update, query, waitUntil } = require("./support");

// Contract (official WXSS docs, https://developers.weixin.qq.com/miniprogram/dev/framework/view/wxss.html):
// rpx is a viewport-relative length unit: 750rpx equals windowWidth. The rpx -> px
// conversion tokenizes length values only; it must not rewrite url() payloads or quoted
// strings. The fixtures embed "Nrpx" in file names and in a quoted font family on
// purpose, so a naive global replace (a known independent-implementation failure) would
// corrupt them even though the converted widths still look right.
//
// The same tokenizer processes every stylesheet delivery path, so the case measures four
// nodes mounted under the rpxTokenMounted flag (fixtures/rpx-tokenizer.wxml):
//   - wxss:    a page class imported from fixtures/rpx-tokenizer.wxss (120rpx, url b-20rpx,
//              family "a-10rpx"),
//   - static:  a literal inline style attribute (100rpx, url a-10rpx),
//   - dynamic: a data-bound inline style attribute (130rpx, url c-30rpx),
//   - wxs:     WXS ComponentDescriptor.setStyle, documented to support rpx, driven by the
//              rpx-token-probe component's change:probe observer (140rpx, url d-30rpx).
// Widths are compared in px with round(rpx * windowWidth / 750), so 375px windows give
// 60/50/65/70.
const RPX_CASE_DYNAMIC_STYLE = "background-image:url('/fixtures/c-30rpx.png');width:130rpx";

function rpxCaseToPx(rpx, windowWidth) {
  return Math.round((rpx * windowWidth) / 750);
}

function rpxCaseReadStyle(target, selector) {
  return query(target, selector, { computedStyle: ["background-image", "width", "font-family"] });
}

function rpxCaseBackgroundOf(node) {
  return node ? String(node["background-image"] || "") : "";
}

function rpxCaseWidthOf(node) {
  return node ? Math.round(parseFloat(node.width)) : null;
}

async function rpxTokenizer(page, check) {
  const windowWidth = wx.getWindowInfo().windowWidth;
  // The expected values are the contract formula, not a measurement, so the case stays
  // order-safe on any simulator window width; on the 375px baseline they are 60/50/65/70.
  const expected = {
    wxss: [true, rpxCaseToPx(120, windowWidth)],
    static: [true, rpxCaseToPx(100, windowWidth)],
    dynamic: [true, rpxCaseToPx(130, windowWidth)],
    wxs: [true, rpxCaseToPx(140, windowWidth)],
  };

  await check("css.rpx-tokenizer", expected, async () => {
    try {
      await update(page, {
        rpxTokenMounted: true,
        rpxTokenStep: 1,
        rpxTokenDynamic: RPX_CASE_DYNAMIC_STYLE,
      });

      // Positive observation: wait until all three page-level widths reached their
      // converted values instead of reading a half-applied layout.
      await waitUntil(async () => {
        const wxss = await rpxCaseReadStyle(page, "#rpx-token-wxss");
        const staticNode = await rpxCaseReadStyle(page, "#rpx-token-static");
        const dynamic = await rpxCaseReadStyle(page, "#rpx-token-dynamic");
        return (
          rpxCaseWidthOf(wxss) === expected.wxss[1] &&
          rpxCaseWidthOf(staticNode) === expected.static[1] &&
          rpxCaseWidthOf(dynamic) === expected.dynamic[1]
        );
      });

      const wxss = await rpxCaseReadStyle(page, "#rpx-token-wxss");
      const staticNode = await rpxCaseReadStyle(page, "#rpx-token-static");
      const dynamic = await rpxCaseReadStyle(page, "#rpx-token-dynamic");

      // The setStyle path applies only once the component property changes; the initial
      // render (step 1) deliberately leaves the node at its 10rpx WXML width.
      const probe = page.selectComponent("#rpx-token-probe");
      if (!probe) throw new Error("rpx-token-probe did not mount");
      await update(page, { rpxTokenStep: 3 });
      await waitUntil(async () => rpxCaseWidthOf(await rpxCaseReadStyle(probe, "#rpx-token-wxs")) === expected.wxs[1]);
      const wxs = await rpxCaseReadStyle(probe, "#rpx-token-wxs");

      return {
        wxss: [
          rpxCaseBackgroundOf(wxss).indexOf("b-20rpx.png") !== -1 &&
            String(wxss["font-family"] || "").indexOf("a-10rpx") !== -1,
          rpxCaseWidthOf(wxss),
        ],
        static: [rpxCaseBackgroundOf(staticNode).indexOf("a-10rpx.png") !== -1, rpxCaseWidthOf(staticNode)],
        dynamic: [rpxCaseBackgroundOf(dynamic).indexOf("c-30rpx.png") !== -1, rpxCaseWidthOf(dynamic)],
        wxs: [rpxCaseBackgroundOf(wxs).indexOf("d-30rpx.png") !== -1, rpxCaseWidthOf(wxs)],
      };
    } finally {
      await update(page, { rpxTokenMounted: false, rpxTokenStep: 1, rpxTokenDynamic: "" });
    }
  });
}

module.exports = { rpxTokenizer };
