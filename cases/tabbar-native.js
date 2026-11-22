const { call } = require("./support");

// Native tabBar control APIs. They only resolve on a tabBar page of an app whose
// app.json keeps the native tabBar, so this module is registered by pages/suite/index.js
// exclusively under the native-tabbar profile (tools/profiles/build.cjs). The default
// suite app sets tabBar.custom=true for ROUTE-09 and would fail every call here.
//
// The case restores the tab bar appearance in `finally`: the profile run executes the
// sentinel component case after it and later runs reuse the same app instance.
async function tabbarNative(page, check) {
  await check(
    "tabbar.native-controls-roundtrip",
    {
      hide: "hideTabBar:ok",
      show: "showTabBar:ok",
      badge: "setTabBarBadge:ok",
      badgeRemoved: "removeTabBarBadge:ok",
      redDot: "showTabBarRedDot:ok",
      item: "setTabBarItem:ok",
      style: "setTabBarStyle:ok",
      outOfRangeRejected: true,
    },
    async () => {
      const tabBar = (method, options) => call(wx, method, options).then((res) => res.errMsg);
      let outOfRangeRejected = false;
      try {
        const hide = await tabBar("hideTabBar");
        const show = await tabBar("showTabBar");
        const badge = await tabBar("setTabBarBadge", { index: 0, text: "1" });
        const badgeRemoved = await tabBar("removeTabBarBadge", { index: 0 });
        const redDot = await tabBar("showTabBarRedDot", { index: 1 });
        const item = await tabBar("setTabBarItem", { index: 0, text: "Suite" });
        const style = await tabBar("setTabBarStyle", { color: "#ff0000" });
        // An index outside tabBar.list has no native slot; the runtime reports a failure
        // instead of silently accepting it.
        try {
          await tabBar("setTabBarBadge", { index: 9, text: "x" });
        } catch {
          outOfRangeRejected = true;
        }
        return { hide, show, badge, badgeRemoved, redDot, item, style, outOfRangeRejected };
      } finally {
        // Never leave the bar hidden or tinted for the next case.
        await tabBar("removeTabBarBadge", { index: 0 }).catch(() => null);
        await tabBar("setTabBarItem", { index: 0, text: "Suite" }).catch(() => null);
        await tabBar("setTabBarStyle", { color: "#000000", selectedColor: "#1aad19" }).catch(() => null);
        await tabBar("showTabBar").catch(() => null);
      }
    },
  );
}

module.exports = { tabbarNative };
