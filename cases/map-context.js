const { update, query, waitUntil } = require("./support");

// Contracts: research/contracts/api/createMapContext.json
//   (https://developers.weixin.qq.com/miniprogram/dev/api/media/map/wx.createMapContext.html)
// and research/contracts/component/map.json (latitude/longitude required, scale 3-20).
// createMapContext returns the MapContext surface; the mounted <map> fixture pins the
// documented centre and scale through getCenterLocation/getScale. Tile rendering is
// host-owned and never asserted.
async function mapContext(page, check) {
  const callMethod = (context, method, options = {}) =>
    new Promise((resolve) => {
      let settled = false;
      const finish = (outcome) => {
        if (settled) return;
        settled = true;
        resolve(outcome);
      };
      const timer = setTimeout(() => finish({ ok: false, timedOut: true }), 5000);
      try {
        context[method]({
          ...options,
          success(res) {
            clearTimeout(timer);
            finish({ ok: true, res: res || {} });
          },
          fail(error) {
            clearTimeout(timer);
            finish({
              ok: false,
              errMsg: error && error.errMsg ? String(error.errMsg) : String(error),
            });
          },
        });
      } catch (error) {
        clearTimeout(timer);
        finish({ ok: false, thrown: String(error && error.message ? error.message : error) });
      }
    });
  const round4 = (value) =>
    typeof value === "number" ? Math.round(value * 10000) / 10000 : null;
  const failPrefix = (message) => {
    const text = String(message || "");
    const index = text.indexOf(":fail");
    return index === -1 ? text : text.slice(0, index + 5);
  };

  // PLACEHOLDER expected pending 3.7.12 recording (main agent replaces it).
  await check(
    "map.context-attributes",
    {
      methods: {
        getCenterLocation: true,
        getScale: true,
        getRegion: true,
        includePoints: true,
        moveToLocation: true,
        translateMarker: true,
        toScreenLocation: true,
      },
      centerOk: true,
      latitude: 23.1291,
      longitude: 113.2644,
      scaleOk: true,
      scale: 14,
    },
    async () => {
      try {
        await update(page, { mapContextMounted: true });
        await waitUntil(
          async () => Boolean(await query(page, "#map-context-fixture", { id: true })),
          { timeout: 3000 },
        );
        const context = wx.createMapContext("map-ctx", page);
        const names = [
          "getCenterLocation",
          "getScale",
          "getRegion",
          "includePoints",
          "moveToLocation",
          "translateMarker",
          "toScreenLocation",
        ];
        const methods = {};
        for (const name of names) methods[name] = typeof context[name] === "function";
        const center = await callMethod(context, "getCenterLocation");
        const scaled = await callMethod(context, "getScale");
        return {
          methods,
          centerOk: center.ok === true,
          latitude: center.ok ? round4(center.res.latitude) : null,
          longitude: center.ok ? round4(center.res.longitude) : null,
          scaleOk: scaled.ok === true,
          scale:
            scaled.ok && typeof scaled.res.scale === "number" ? scaled.res.scale : null,
        };
      } finally {
        await update(page, { mapContextMounted: false });
      }
    },
  );


}
module.exports = { mapContext };
