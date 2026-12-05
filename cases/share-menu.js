const { call } = require("./support");

// Contracts: research/contracts/api/showShareMenu.json, hideShareMenu.json
//   (https://developers.weixin.qq.com/miniprogram/dev/api/share/wx.showShareMenu.html,
//    https://developers.weixin.qq.com/miniprogram/dev/api/share/wx.hideShareMenu.html)
// Both APIs settle their callbacks without a click; the share sheet UI itself is
// host-owned and never asserted. The case pins the callback surface only: show then
// hide both resolve :ok, and hide runs again in finally to restore the default state.
async function shareMenu(check) {
  // PLACEHOLDER expected pending 3.7.12 recording (main agent replaces it).
  await check(
    "share.show-menu-ok",
    { show: "showShareMenu:ok", hide: "hideShareMenu:ok" },
    async () => {
      const outcome = async (method, options) => {
        try {
          const result = await call(wx, method, options);
          return result && typeof result.errMsg === "string" ? result.errMsg : method + ":ok";
        } catch (error) {
          const text = String(error && error.message ? error.message : error);
          const index = text.indexOf(":fail");
          return index === -1 ? text : text.slice(0, index + 5);
        }
      };
      let show = null;
      let hide = null;
      try {
        show = await outcome("showShareMenu", { menus: ["shareAppMessage"] });
        hide = await outcome("hideShareMenu", { menus: ["shareAppMessage"] });
      } finally {
        // Restore the default (hidden) share-button state whatever happened above.
        await call(wx, "hideShareMenu", { menus: ["shareAppMessage"] }).catch(() => null);
      }
      return { show, hide };
    },
  );
}
module.exports = { shareMenu };
