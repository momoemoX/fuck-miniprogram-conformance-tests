const { update, uniqueKey, waitUntil } = require("./support");
const { isolatedNavigation } = require("./route-harness");

// Fixture page / component declared for this module only:
//   pages/option-keys/index            — Page with onLoad/onShow/onReady/onHide/onUnload
//   components/option-keys-probe/index — Component with first-level attached/ready
// Both report through getApp().optionKeysProbe as [name, phase, arity, detail] tuples.
const OPTION_KEYS_ROUTE = "pages/option-keys/index";
const OPTION_KEYS_URL = "/pages/option-keys/index";
const OPTION_KEYS_COMPONENT_IS = "components/option-keys-probe/index";

function entriesFor(probe, name) {
  return probe.filter((entry) => entry[0] === name);
}

// Page.onHide: pushing another page hides the current one exactly once, with no argument,
// and the hidden page instance stays on the stack.
async function pageOnHide(check) {
  await isolatedNavigation(
    check,
    "lifecycle-option.page-on-hide",
    [[["alpha", "hide", 0, OPTION_KEYS_ROUTE]], ["load", "show", "ready", "hide"], true, true, true],
    async (harness) => {
      const app = getApp();
      app.optionKeysProbe = [];
      try {
        await harness.navigate("navigateTo", { url: OPTION_KEYS_URL + "?name=alpha" }, OPTION_KEYS_ROUTE);
        const alpha = getCurrentPages().slice(-1)[0];
        await waitUntil(() => alpha.optionKeysPhases.indexOf("ready") !== -1, { timeout: 5000 });
        app.optionKeysProbe.length = 0;
        await harness.navigate("navigateTo", { url: OPTION_KEYS_URL + "?name=beta" }, OPTION_KEYS_ROUTE);
        const beta = getCurrentPages().slice(-1)[0];
        await waitUntil(() => entriesFor(app.optionKeysProbe, "alpha").length > 0, { timeout: 5000 });
        const stack = getCurrentPages();
        return [
          entriesFor(app.optionKeysProbe, "alpha"),
          alpha.optionKeysPhases.slice(),
          beta !== alpha,
          stack[stack.length - 1] === beta,
          stack.indexOf(alpha) !== -1,
        ];
      } finally {
        delete app.optionKeysProbe;
      }
    },
  );
}

// Page.onUnload: navigateBack unloads the popped page exactly once, with no argument, and
// never hides it; the stack returns to the page the case started from.
async function pageOnUnload(check) {
  await isolatedNavigation(
    check,
    "lifecycle-option.page-on-unload",
    [[["alpha", "unload", 0, OPTION_KEYS_ROUTE]], 0, true],
    async (harness) => {
      const app = getApp();
      const home = getCurrentPages().slice(-1)[0];
      app.optionKeysProbe = [];
      try {
        await harness.navigate("navigateTo", { url: OPTION_KEYS_URL + "?name=alpha" }, OPTION_KEYS_ROUTE);
        const alpha = getCurrentPages().slice(-1)[0];
        await waitUntil(() => alpha.optionKeysPhases.indexOf("ready") !== -1, { timeout: 5000 });
        app.optionKeysProbe.length = 0;
        await harness.navigate("navigateBack", { delta: 1 }, home.route);
        await waitUntil(() => entriesFor(app.optionKeysProbe, "alpha").length > 0, { timeout: 5000 });
        const stack = getCurrentPages();
        return [
          entriesFor(app.optionKeysProbe, "alpha"),
          stack.length - harness.initialDepth,
          stack[stack.length - 1] === home,
        ];
      } finally {
        delete app.optionKeysProbe;
      }
    },
  );
}

// App.globalData: getApp().globalData is one object shared by every page, so a write made
// on one page is read by the next page and by the page that wrote it.
async function appGlobalData(check) {
  await isolatedNavigation(
    check,
    "lifecycle-option.app-global-data",
    [true, true, "written-by-page", "written-by-page"],
    async (harness) => {
      const app = getApp();
      const store = app.globalData;
      if (!store || typeof store !== "object") {
        throw new Error("App() options do not declare globalData");
      }
      const home = getCurrentPages().slice(-1)[0];
      const hadToken = Object.prototype.hasOwnProperty.call(store, "token");
      const original = store.token;
      try {
        const token = uniqueKey();
        store.token = token;
        await harness.navigate("navigateTo", { url: OPTION_KEYS_URL + "?name=alpha" }, OPTION_KEYS_ROUTE);
        const alpha = getCurrentPages().slice(-1)[0];
        const readBack = alpha.globalDataToken;
        const sameObject = alpha.globalDataRef === store && getApp().globalData === store;
        alpha.writeGlobalData("written-by-page");
        await harness.navigate("navigateBack", { delta: 1 }, home.route);
        return [readBack === token, sameObject, store.token, getApp().globalData.token];
      } finally {
        if (hadToken) store.token = original;
        else delete store.token;
      }
    },
  );
}

// Component.attached / Component.ready declared as first-level options: attached runs once
// per instance when the component is added to the page, ready runs once afterwards and the
// component node is already laid out when it does.
async function componentAttachedReady(check) {
  await isolatedNavigation(
    check,
    "lifecycle-option.component-attached-ready",
    [
      ["probe", "attached", 0, OPTION_KEYS_COMPONENT_IS],
      ["probe", "ready", 0, OPTION_KEYS_COMPONENT_IS],
      ["probe", "ready-rect", 0, true],
    ],
    async (harness) => {
      const app = getApp();
      app.optionKeysProbe = [];
      let host = null;
      try {
        await harness.navigate("navigateTo", { url: OPTION_KEYS_URL + "?name=alpha" }, OPTION_KEYS_ROUTE);
        host = getCurrentPages().slice(-1)[0];
        await update(host, { probeMounted: true });
        await waitUntil(
          () => entriesFor(app.optionKeysProbe, "probe").some((entry) => entry[1] === "ready-rect"),
          { timeout: 8000 },
        );
        return entriesFor(app.optionKeysProbe, "probe");
      } finally {
        if (host) await update(host, { probeMounted: false }).catch(() => null);
        delete app.optionKeysProbe;
      }
    },
  );
}

// `page` is the suite page; every case runs inside isolatedNavigation, so the suite page
// instance and the page stack are always restored before the next case starts.
async function lifecycleOptionKeys(page, check) {
  await pageOnHide(check);
  await pageOnUnload(check);
  await appGlobalData(check);
  await componentAttachedReady(check);
}

module.exports = { lifecycleOptionKeys };
