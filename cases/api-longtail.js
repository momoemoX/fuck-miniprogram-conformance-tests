const { call, update, waitUntil, delay } = require("./support");
const { isolatedNavigation } = require("./route-harness");
const fixtures = require("../fixtures/api-longtail-fixtures");
const fontFace = require("../fixtures/font-face");

// Behavioral contracts for 21 high-value automatable wx.* APIs:
//   - Batch Storage: batchSetStorageSync, batchGetStorageSync, batchSetStorage, batchGetStorage
//   - Window & Route Events: onWindowResize, offWindowResize, onAfterPageUnload, offAfterPageUnload
//   - Observer & Idle: wx.createIntersectionObserver, requestIdleCallback, cancelIdleCallback
//   - Media & Cache: createWebAudioContext, createCacheManager
//   - Raw Sockets & Global WebSocket: createUDPSocket, createTCPSocket,
//     onSocketOpen, onSocketMessage, sendSocketMessage, onSocketClose, closeSocket, onSocketError.
async function apiLongtail(page, config, check) {
  // ---- Batch Storage (sync + async) ------------------------------------------
  await check(
    "storage.batch-sync-roundtrip",
    { isArray: true, values: ["alpha", 42, { ok: true, list: [1, 2] }], absentEmpty: true, singleMatches: true },
    async () => {
      const keys = fixtures.batchSyncKvList.map((item) => item.key);
      try {
        wx.batchSetStorageSync(fixtures.batchSyncKvList);
        const batch = wx.batchGetStorageSync(fixtures.batchSyncKeys);
        const single = wx.getStorageSync(keys[0]);
        const absentVal = Array.isArray(batch) ? batch[3] : "missing-array";
        return {
          isArray: Array.isArray(batch),
          values: Array.isArray(batch) ? batch.slice(0, 3) : null,
          absentEmpty: absentVal === "" || absentVal === undefined || absentVal === null,
          singleMatches: single === "alpha",
        };
      } finally {
        for (const key of keys) {
          try {
            wx.removeStorageSync(key);
          } catch {
            /* cleanup */
          }
        }
      }
    },
  );

  await check(
    "storage.batch-async-roundtrip",
    { setOk: true, getOk: true, values: ["beta", ["x", 9]], absentEmpty: true },
    async () => {
      const keys = fixtures.batchAsyncKvList.map((item) => item.key);
      try {
        const setRes = await call(wx, "batchSetStorage", { kvList: fixtures.batchAsyncKvList });
        const getRes = await call(wx, "batchGetStorage", { keyList: fixtures.batchAsyncKeys });
        const list = Array.isArray(getRes.dataList) ? getRes.dataList : null;
        const absentVal = list ? list[2] : "missing-list";
        return {
          setOk: setRes.errMsg === "batchSetStorage:ok",
          getOk: getRes.errMsg === "batchGetStorage:ok",
          values: list ? list.slice(0, 2) : null,
          absentEmpty: absentVal === "" || absentVal === undefined || absentVal === null,
        };
      } finally {
        for (const key of keys) {
          try {
            wx.removeStorageSync(key);
          } catch {
            /* cleanup */
          }
        }
      }
    },
  );

  // ---- Window resize listener + offWindowResize ------------------------------
  await check(
    "window.resize-listener-and-off",
    { beforeOff: ["landscape", "portrait"], afterOffCount: 0 },
    async () => {
      const trace = [];
      const listener = (res) => {
        const size = res && res.size ? res.size : {};
        trace.push(size.windowWidth > size.windowHeight ? "landscape" : "portrait");
      };
      wx.onWindowResize(listener);
      try {
        await call(wx, "setPageOrientation", { orientation: fixtures.resizeTargetOrientation });
        await waitUntil(() => trace.length >= 1, { timeout: 3000 });
        await call(wx, "setPageOrientation", { orientation: "portrait" });
        await waitUntil(() => trace.length >= 2, { timeout: 3000 });
        const beforeOff = trace.slice();
        wx.offWindowResize(listener);
        await call(wx, "setPageOrientation", { orientation: fixtures.resizeTargetOrientation });
        // Negative window: an unsubscribed listener must not receive later resizes.
        await delay(400);
        const afterOffCount = trace.length - beforeOff.length;
        return { beforeOff, afterOffCount };
      } finally {
        wx.offWindowResize(listener);
        await call(wx, "setPageOrientation", { orientation: "portrait" }).catch(() => null);
      }
    },
  );

  // ---- Top-level wx.createIntersectionObserver -------------------------------
  await check(
    "observer.wx-create-intersection",
    { sawInside: true, sawOutside: true, afterDisconnect: 0 },
    async () => {
      let observer = null;
      try {
        await update(page, { ioMounted: true, ioTargetLeft: fixtures.wxIoOutsideLeft });
        const events = [];
        observer = wx.createIntersectionObserver(page);
        observer.relativeTo("#io-root").observe("#io-target", (result) => {
          events.push(Math.round(result.intersectionRatio));
        });
        await update(page, { ioTargetLeft: fixtures.wxIoInsideLeft });
        await waitUntil(() => events.indexOf(1) !== -1, { timeout: 3000 });
        const afterInside = events.length;
        await update(page, { ioTargetLeft: fixtures.wxIoOutsideLeft });
        await waitUntil(() => events.slice(afterInside).indexOf(0) !== -1, { timeout: 3000 });
        observer.disconnect();
        const beforeSilent = events.length;
        await update(page, { ioTargetLeft: fixtures.wxIoInsideLeft });
        // Negative window: a disconnected observer must stay silent.
        await delay(400);
        return {
          sawInside: events.indexOf(1) !== -1,
          sawOutside: events.slice(afterInside).indexOf(0) !== -1,
          afterDisconnect: events.length - beforeSilent,
        };
      } finally {
        if (observer) observer.disconnect();
        await update(page, { ioMounted: false, ioTargetLeft: fixtures.wxIoOutsideLeft });
      }
    },
  );

  // ---- WebAudioContext (createWebAudioContext) -------------------------------
  await check(
    "audio.web-audio-context-graph",
    { hasSampleRate: true, gainValue: 0.25, bufferLength: 128, sampleEcho: 0.5 },
    async () => {
      const ctx = wx.createWebAudioContext();
      try {
        const gain = ctx.createGain();
        gain.gain.value = fixtures.webAudioGain;
        const buffer = ctx.createBuffer(1, fixtures.webAudioFrames, 44100);
        const channel = buffer.getChannelData(0);
        channel[0] = fixtures.webAudioSample;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        gain.connect(ctx.destination);
        return {
          hasSampleRate: typeof ctx.sampleRate === "number" && ctx.sampleRate > 0,
          gainValue: Math.round(gain.gain.value * 100) / 100,
          bufferLength: buffer.length,
          sampleEcho: Math.round(buffer.getChannelData(0)[0] * 100) / 100,
        };
      } finally {
        if (ctx && typeof ctx.close === "function") {
          await Promise.resolve(ctx.close()).catch(() => null);
        }
      }
    },
  );

  // ---- createCacheManager ----------------------------------------------------
  await check(
    "cache.manager-rules-and-match",
    { hasRuleId: true, hitMatched: true, missMatched: false, afterDeleteMatched: false },
    async () => {
      const cm = wx.createCacheManager({ origin: fixtures.cacheOrigin, mode: "weakNetwork" });
      try {
        const ruleId = cm.addRule(fixtures.cacheRule);
        const hit = cm.match({ url: fixtures.cacheProbeUrl, method: "GET" });
        const miss = cm.match({ url: fixtures.cacheMissUrl, method: "GET" });
        cm.deleteRule(ruleId);
        const afterDelete = cm.match({ url: fixtures.cacheProbeUrl, method: "GET" });
        return {
          hasRuleId: typeof ruleId === "string" && ruleId.length > 0,
          hitMatched: Boolean(hit),
          missMatched: Boolean(miss),
          afterDeleteMatched: Boolean(afterDelete),
        };
      } finally {
        if (cm && typeof cm.clearRules === "function") cm.clearRules();
      }
    },
  );

  // ---- requestIdleCallback / cancelIdleCallback ------------------------------
  await check(
    "runtime.idle-callback-and-cancel",
    { fired: true, deadlineValid: true, cancelledFired: false },
    async () => {
      let fired = false;
      let deadlineValid = false;
      let cancelledFired = false;
      const cancelId = wx.requestIdleCallback(() => {
        cancelledFired = true;
      });
      if (fixtures.idleShouldCancel) {
        wx.cancelIdleCallback(cancelId);
      }
      const activeId = wx.requestIdleCallback((deadline) => {
        fired = true;
        deadlineValid =
          Boolean(deadline) &&
          typeof deadline.didTimeout === "boolean" &&
          typeof deadline.timeRemaining === "function" &&
          typeof deadline.timeRemaining() === "number";
      });
      try {
        await waitUntil(() => fired, { timeout: 3000 });
        // Negative window: cancelled idle callback must stay silent.
        await delay(250);
        return {
          fired,
          deadlineValid,
          cancelledFired,
        };
      } finally {
        wx.cancelIdleCallback(cancelId);
        wx.cancelIdleCallback(activeId);
      }
    },
  );

  // ---- wx.loadFontFace success path (self-contained Data URL) ----------------
  // Official 3.7.12 baseline: a valid font source resolves success then complete,
  // both carrying status "loaded" / errMsg "loadFontFace:ok"; fail never fires.
  // The Data URL (3.7.9+) keeps this in the core profile, independent of the
  // network fixture server. No page.data or mounted node is touched, so the case
  // needs no teardown; re-loading the same family is idempotent.
  await check(
    "font.load-face-success",
    { status: "loaded", errMsg: "loadFontFace:ok", order: ["success", "complete"], failFired: false },
    async () => {
      const record = { complete: null, failFired: false, order: [] };
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("loadFontFace did not settle within 8s")), 8000);
        wx.loadFontFace({
          family: fontFace.family,
          source: fontFace.source,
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
    },
  );

  // ---- wx.loadFontFace failure path (corrupt Data URL) -----------------------
  // Official 3.7.12 baseline: an invalid TTF magic resolves fail then complete,
  // both carrying status "error"; success never fires. A separate family keeps
  // the success-path registration from masking the failure. No teardown needed.
  await check(
    "font.load-face-failure",
    { status: "error", errMsg: "loadFontFace:fail loadFontFace:fail A network error occurred.", order: ["fail", "complete"], successFired: false },
    async () => {
      const record = { complete: null, successFired: false, order: [] };
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("loadFontFace did not settle within 8s")), 8000);
        wx.loadFontFace({
          family: fontFace.family + "Fail",
          source: fontFace.corruptSource,
          success() {
            record.successFired = true;
            record.order.push("success");
          },
          fail() {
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
        successFired: record.successFired,
      };
    },
  );

  // ---- onAfterPageUnload / offAfterPageUnload --------------------------------
  await isolatedNavigation(
    check,
    "route.after-page-unload-and-off",
    { beforeOff: ["pages/lifecycle/index"], afterOffCount: 0 },
    async (harness) => {
      const unloaded = [];
      const listener = (event) => {
        unloaded.push(event && event.path ? event.path : null);
      };
      wx.onAfterPageUnload(listener);
      try {
        await harness.navigate("navigateTo", { url: "/" + fixtures.unloadTargetRoute }, fixtures.unloadTargetRoute);
        await harness.navigate("navigateBack", { delta: 1 }, "pages/suite/index");
        await waitUntil(() => unloaded.length >= 1, { timeout: 3000 });
        const beforeOff = unloaded.slice();
        wx.offAfterPageUnload(listener);
        await harness.navigate("navigateTo", { url: "/" + fixtures.unloadTargetRoute }, fixtures.unloadTargetRoute);
        await harness.navigate("navigateBack", { delta: 1 }, "pages/suite/index");
        // Negative window: unsubscribed listener must not receive the second unload.
        await delay(300);
        return {
          beforeOff,
          afterOffCount: unloaded.length - beforeOff.length,
        };
      } finally {
        wx.offAfterPageUnload(listener);
      }
    },
  );

  // ---- createUDPSocket (loopback datagram) -----------------------------------
  await check(
    "network.udp-loopback-roundtrip",
    { validPort: true, received: "suite-udp-ping" },
    async () => {
      const udp = wx.createUDPSocket();
      try {
        const port = udp.bind();
        let received = null;
        udp.onMessage((res) => {
          if (res && res.message) {
            const bytes = new Uint8Array(res.message);
            let text = "";
            for (let i = 0; i < bytes.length; i += 1) text += String.fromCharCode(bytes[i]);
            received = text;
          }
        });
        udp.send({
          address: "127.0.0.1",
          port,
          message: fixtures.udpPayload,
        });
        await waitUntil(() => received !== null, { timeout: 3000 });
        return {
          validPort: typeof port === "number" && port > 0,
          received,
        };
      } finally {
        try {
          udp.close();
        } catch {
          /* cleanup */
        }
      }
    },
  );

  // ---- Fixture-backed TCP & Global WebSocket APIs ----------------------------
  if (config.fixtureUrl) {
    await check("network.tcp-fixture-http-read", { statusOk: true, hasBody: true }, async () => {
      const tcp = wx.createTCPSocket();
      let responseText = "";
      let closed = false;
      try {
        await new Promise((resolve, reject) => {
          const guard = setTimeout(() => reject(new Error("TCP connect timeout")), 4000);
          tcp.onConnect(() => {
            clearTimeout(guard);
            tcp.write(
              "GET " +
                fixtures.tcpRequestPath +
                " HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
            );
            resolve();
          });
          tcp.onError((err) => {
            clearTimeout(guard);
            reject(new Error((err && err.errMsg) || String(err)));
          });
          tcp.onMessage((res) => {
            if (res && res.message) {
              const bytes = new Uint8Array(res.message);
              for (let i = 0; i < bytes.length; i += 1) responseText += String.fromCharCode(bytes[i]);
            }
          });
          tcp.onClose(() => {
            closed = true;
          });
          tcp.connect({ address: "127.0.0.1", port: fixtures.tcpFixturePort });
        });
        await waitUntil(() => closed || responseText.indexOf("raw text") !== -1, { timeout: 4000 });
        return {
          statusOk: responseText.indexOf("HTTP/1.1 200") === 0,
          hasBody: responseText.indexOf("raw text") !== -1,
        };
      } finally {
        try {
          tcp.close();
        } catch {
          /* cleanup */
        }
      }
    });
  }

  if (config.socketUrl) {
    const url = config.socketUrl;
    await check(
      "socket.global-echo-and-close",
      { sequence: ["open", "suite-global-socket"], closeInfo: { code: 1000, reason: "global-done" } },
      async () => {
        let active = true;
        const sequence = [];
        let closeInfo = null;
        let done = false;
        const finished = new Promise((resolve) => {
          const finish = () => {
            if (!done) {
              done = true;
              resolve();
            }
          };
          const guard = setTimeout(finish, 8000);
          wx.onSocketOpen(() => {
            if (!active) return;
            sequence.push("open");
            wx.sendSocketMessage({ data: fixtures.globalSocketPayload });
          });
          wx.onSocketMessage((event) => {
            if (!active) return;
            sequence.push(typeof event.data === "string" ? event.data : "binary");
            wx.closeSocket({
              code: fixtures.globalSocketCloseCode,
              reason: fixtures.globalSocketCloseReason,
            });
          });
          wx.onSocketClose((event) => {
            if (!active) return;
            closeInfo = {
              code: event && typeof event.code === "number" ? event.code : null,
              reason: event && typeof event.reason === "string" ? event.reason : null,
            };
            clearTimeout(guard);
            finish();
          });
        });
        try {
          wx.connectSocket({ url, complete() {} });
          await finished;
          return { sequence, closeInfo };
        } finally {
          active = false;
          if (!closeInfo) {
            try {
              wx.closeSocket({ code: 1000 });
            } catch {
              /* cleanup */
            }
          }
        }
      },
    );

    await check("socket.global-error-unreachable", { errored: true, hasErrMsg: true }, async () => {
      let active = true;
      let errored = false;
      let hasErrMsg = false;
      wx.onSocketError((error) => {
        if (!active) return;
        errored = true;
        const msg = error && error.errMsg ? String(error.errMsg) : String(error || "");
        hasErrMsg = msg.length > 0;
      });
      try {
        wx.connectSocket({ url: fixtures.globalSocketUnreachableUrl, complete() {} });
        await waitUntil(() => errored, { timeout: 8000 });
        return { errored, hasErrMsg };
      } finally {
        active = false;
        try {
          wx.closeSocket({ code: 1000 });
        } catch {
          /* cleanup */
        }
      }
    });
  }
}

module.exports = { apiLongtail };
