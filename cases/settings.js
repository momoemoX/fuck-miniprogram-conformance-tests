const { call } = require("./support");

// Contracts: research/contracts/api/getSetting.json
//   (https://developers.weixin.qq.com/miniprogram/dev/api/open-api/setting/wx.getSetting.html)
// getSetting resolves {errMsg:"getSetting:ok", authSetting:{scope:boolean}}; the
// subscriptionsSetting object is documented to appear only when withSubscriptions is
// true (2.10.1+). Both cases are read-only probes: no page state is mutated.
async function settings(check) {
  // PLACEHOLDER expected pending 3.7.12 recording (main agent replaces it).
  await check(
    "settings.auth-shape",
    { errMsg: "getSetting:ok", authSettingIsObject: true, valuesAllBoolean: true },
    async () => {
      const result = await call(wx, "getSetting");
      const authSetting = result.authSetting;
      return {
        errMsg: result.errMsg,
        authSettingIsObject: Boolean(
          authSetting && typeof authSetting === "object" && !Array.isArray(authSetting),
        ),
        valuesAllBoolean: Boolean(
          authSetting &&
            typeof authSetting === "object" &&
            Object.keys(authSetting).every((scope) => typeof authSetting[scope] === "boolean"),
        ),
      };
    },
  );

  // Recorded on 3.7.12: the default call omits subscriptionsSetting, while
  // withSubscriptions:true returns {mainSwitch:boolean}; itemSettings is only present
  // when the user actually has subscription items, so an empty account omits it.
  await check(
    "settings.subscriptions-gated",
    {
      plainHasSubscriptions: false,
      withHasSubscriptions: true,
      mainSwitchIsBoolean: true,
      itemSettingsIsObject: false,
    },
    async () => {
      const plain = await call(wx, "getSetting");
      const withSubscriptions = await call(wx, "getSetting", { withSubscriptions: true });
      const subscriptions = withSubscriptions.subscriptionsSetting;
      return {
        plainHasSubscriptions: Object.prototype.hasOwnProperty.call(plain, "subscriptionsSetting"),
        withHasSubscriptions: Object.prototype.hasOwnProperty.call(
          withSubscriptions,
          "subscriptionsSetting",
        ),
        mainSwitchIsBoolean: Boolean(
          subscriptions && typeof subscriptions.mainSwitch === "boolean",
        ),
        itemSettingsIsObject: Boolean(
          subscriptions &&
            subscriptions.itemSettings &&
            typeof subscriptions.itemSettings === "object" &&
            !Array.isArray(subscriptions.itemSettings),
        ),
      };
    },
  );
}
module.exports = { settings };
