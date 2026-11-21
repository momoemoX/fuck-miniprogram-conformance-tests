const { call } = require("./support");

async function platform(check) {
  await check("system.window-dimensions", [true, true, true], () => {
    const info = wx.getWindowInfo();
    return [info.windowWidth > 0, info.windowHeight > 0, info.pixelRatio > 0];
  });
  await check("system.device-platform", true, () => {
    const info = wx.getDeviceInfo();
    return ["ios", "android", "ohos", "windows", "mac", "devtools"].indexOf(info.platform) !== -1;
  });
  await check("system.api-capability", [true, false], () => [
    wx.canIUse("getStorageSync"),
    wx.canIUse("nonexistentSuiteMethod"),
  ]);
  await check("system.async-window", true, async () => {
    const sync = wx.getSystemInfoSync();
    const asyncInfo = await call(wx, "getSystemInfo");
    return sync.windowWidth > 0 && sync.windowWidth === asyncInfo.windowWidth;
  });
  await check("network.type-result", true, async () => {
    const response = await call(wx, "getNetworkType");
    return ["wifi", "2g", "3g", "4g", "5g", "unknown", "none"].indexOf(response.networkType) !== -1;
  });
  await check("audio.recorder-singleton", true, () => {
    const manager = wx.getRecorderManager();
    return !!manager && manager === wx.getRecorderManager();
  });
  await check("audio.background-singleton", true, () => {
    const manager = wx.getBackgroundAudioManager();
    return !!manager && manager === wx.getBackgroundAudioManager();
  });
  await check("audio.independent-contexts", [true, 0.25, 0.75], () => {
    const first = wx.createInnerAudioContext();
    try {
      const second = wx.createInnerAudioContext();
      try {
        first.volume = 0.25;
        second.volume = 0.75;
        return [first !== second, first.volume, second.volume];
      } finally {
        second.destroy();
      }
    } finally {
      first.destroy();
    }
  });
  await check("animation.step-snapshot", 2, () => {
    const animation = wx.createAnimation({ duration: 100 });
    animation.opacity(0.5).step();
    animation.translateX(12).step();
    return animation.export().actions.length;
  });
  await check(
    "worker.message-roundtrip",
    [6, "seed"],
    () =>
      new Promise((resolve, reject) => {
        const worker = wx.createWorker("workers/calculator.js");
        const timeout = setTimeout(() => {
          worker.terminate();
          reject(new Error("Worker response timed out"));
        }, 4000);
        worker.onMessage((message) => {
          clearTimeout(timeout);
          worker.terminate();
          resolve(message);
        });
        worker.postMessage({ numbers: [1, 2, 3], label: "seed" });
      }),
  );
  await check(
    "worker.message-shapes",
    [{ object: { a: 1, nested: [2, { b: "x" }] }, list: [3, "y", true, null] }],
    () =>
      new Promise((resolve, reject) => {
        const worker = wx.createWorker("workers/calculator.js");
        const timeout = setTimeout(() => {
          worker.terminate();
          reject(new Error("Worker response timed out"));
        }, 4000);
        worker.onMessage((message) => {
          clearTimeout(timeout);
          worker.terminate();
          resolve([message.shapes]);
        });
        worker.postMessage({
          shapes: { object: { a: 1, nested: [2, { b: "x" }] }, list: [3, "y", true, null] },
        });
      }),
  );
  // Documented (Worker.postMessage): messages may be arbitrary JavaScript objects; the
  // page does not specify ArrayBuffer ownership. Measured on 3.7.12: the worker receives
  // a 12-byte copy and the sender keeps its 12 bytes (clone, not transfer).
  await check("worker.arraybuffer-transfer", [12, 12], () =>
    new Promise((resolve, reject) => {
      const worker = wx.createWorker("workers/calculator.js");
      const buffer = new ArrayBuffer(12);
      new Uint8Array(buffer).set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      const timeout = setTimeout(() => {
        worker.terminate();
        reject(new Error("Worker response timed out"));
      }, 4000);
      worker.onMessage((message) => {
        clearTimeout(timeout);
        worker.terminate();
        resolve([message.byteLength, buffer.byteLength]);
      });
      worker.postMessage({ buffer });
    }),
  );
  await check("worker.terminate-stops", [true, false], async () => {
    const worker = wx.createWorker("workers/calculator.js");
    try {
      const first = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Worker response timed out")), 4000);
        worker.onMessage((message) => {
          clearTimeout(timeout);
          resolve(message);
        });
        worker.postMessage({ numbers: [1], label: "first" });
      });
      worker.terminate();
      let after = false;
      worker.onMessage(() => {
        after = true;
      });
      worker.postMessage({ numbers: [2], label: "second" });
      // Negative window: a terminated worker must not answer.
      await new Promise((resolve) => setTimeout(resolve, 500));
      return [first[1] === "first", after];
    } finally {
      worker.terminate();
    }
  });
}
module.exports = { platform };
