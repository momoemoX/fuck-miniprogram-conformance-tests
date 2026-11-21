// Input constants for cases/api-longtail.js.
// Cases read inputs from here so mutation files target fixture constants rather than
// test assertions.
module.exports = {
  // Batch Storage APIs (batchSetStorageSync/GetStorageSync, batchSetStorage/GetStorage)
  batchSyncKvList: [
    { key: "suite_batch_sync_str", value: "alpha" },
    { key: "suite_batch_sync_num", value: 42 },
    { key: "suite_batch_sync_obj", value: { ok: true, list: [1, 2] } },
  ],
  batchSyncKeys: [
    "suite_batch_sync_str",
    "suite_batch_sync_num",
    "suite_batch_sync_obj",
    "suite_batch_sync_absent",
  ],
  batchAsyncKvList: [
    { key: "suite_batch_async_str", value: "beta" },
    { key: "suite_batch_async_arr", value: ["x", 9] },
  ],
  batchAsyncKeys: [
    "suite_batch_async_str",
    "suite_batch_async_arr",
    "suite_batch_async_absent",
  ],

  // Window resize listener (onWindowResize / offWindowResize)
  resizeTargetOrientation: "landscape",

  // Top-level wx.createIntersectionObserver
  wxIoInsideLeft: 240,
  wxIoOutsideLeft: 20,

  // WebAudioContext graph & buffer (createWebAudioContext)
  webAudioGain: 0.25,
  webAudioSample: 0.5,
  webAudioFrames: 128,

  // CacheManager rules & matching (createCacheManager)
  cacheOrigin: "http://127.0.0.1:8123",
  cacheRule: "GET /plain",
  cacheProbeUrl: "http://127.0.0.1:8123/plain",
  cacheMissUrl: "http://127.0.0.1:8123/other",

  // requestIdleCallback / cancelIdleCallback
  idleShouldCancel: true,

  // onAfterPageUnload / offAfterPageUnload
  unloadTargetRoute: "pages/lifecycle/index",

  // createUDPSocket loopback datagram
  udpPayload: "suite-udp-ping",

  // createTCPSocket against local HTTP fixture
  tcpFixturePort: 8123,
  tcpRequestPath: "/plain",

  // Global singleton WebSocket APIs (onSocketOpen/Message/Close/Error, sendSocketMessage, closeSocket)
  globalSocketPayload: "suite-global-socket",
  globalSocketCloseCode: 1000,
  globalSocketCloseReason: "global-done",
  globalSocketUnreachableUrl: "ws://127.0.0.1:9",
};
