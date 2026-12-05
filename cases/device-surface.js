const { call, delay } = require("./support");

// Contracts: research/contracts/api/startAccelerometer.json,
// onAccelerometerChange.json, offAccelerometerChange.json, stopAccelerometer.json.
// Deterministic surface: start/stop settle their callbacks, a registered listener can be
// removed, and no sample is awaited. CI has no physical sensor, so the negative window
// asserts the listener stays silent; this replaces the dead sample-dependent
// device.accelerometer-sample case in cases/device.js (never wired into the suite).
async function deviceSurface(check) {
  // PLACEHOLDER expected pending 3.7.12 recording (main agent replaces it).
  await check(
    "device.accelerometer-surface",
    { start: "startAccelerometer:ok", fired: false, offOk: true, stop: "stopAccelerometer:ok" },
    async () => {
      const start = await call(wx, "startAccelerometer", { interval: "normal" });
      let fired = false;
      const listener = () => {
        fired = true;
      };
      let offOk = false;
      let stopErrMsg = null;
      try {
        wx.onAccelerometerChange(listener);
        // Negative window: without a physical sensor no sample may arrive.
        await delay(300);
        try {
          wx.offAccelerometerChange(listener);
          offOk = true;
        } catch {
          offOk = false;
        }
      } finally {
        try {
          wx.offAccelerometerChange(listener);
        } catch {
          /* cleanup */
        }
        const stop = await call(wx, "stopAccelerometer").catch((error) => ({
          errMsg: String(error && error.message ? error.message : error),
        }));
        stopErrMsg = stop && stop.errMsg;
      }
      return {
        start: start && start.errMsg,
        fired,
        offOk,
        stop: stopErrMsg,
      };
    },
  );
}
module.exports = { deviceSurface };
