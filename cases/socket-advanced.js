const { delay, waitUntil } = require("./support");
const net = require("../fixtures/net-fixtures");

// SocketTask surface: concurrent connections, close code/reason,
// server-initiated close, send-after-close, unreachable-port onError.
//
// Documented (https://developers.weixin.qq.com/miniprogram/dev/api/network/websocket/wx.connectSocket.html,
// https://developers.weixin.qq.com/miniprogram/dev/api/network/websocket/SocketTask.html,
// https://developers.weixin.qq.com/miniprogram/dev/api/network/websocket/SocketTask.onClose.html,
// sources in fixtures/spec-matrix.json):
//   - "1.7.0 及以上版本，最多可以同时存在 5 个 WebSocket 连接" — several SocketTask
//     connections coexist and deliver frames independently.
//   - SocketTask.close({code, reason}): code is 1000 or 3000-4999 (default 1000);
//     SocketTask.onClose reports res.code (Number, 关闭码) and res.reason (String,
//     被关闭的原因) — for a client-initiated close these mirror what the peer echoes.
//   - SocketTask.send requires an open connection; sending on a closed socket fails.
//   - SocketTask.onError: 连接错误事件; the errMsg wording is NOT documented, so it
//     is a 3.7.12 measurement (null placeholder below).
//
// Fixture protocol (tools/socket/echo.cjs): the echo server closes a connection
// itself when it receives the text "suite-close:<code>:<reason>", so the
// server-initiated close path is observable. The echoed close reason/code values
// in the client-initiated case are echo-server behaviour, not part of the
// WebSocket contract — asserted because 3.7.12 delivers them (measured).
//
// Only documented-or-measured fields are compared; only documented-or-measured fields are compared: message data,
// close code/reason, error errMsg. Payload literals mirror the net-fixtures
// constants on purpose (mutations flip the constant, never the assertion).

// One full echo roundtrip on a fresh connection: open -> send payload -> receive
// it back -> close with `closeCode`. Resolves with the observed sequence and
// whether every step completed inside the guard window.
function echoSequence(url, payload, closeCode) {
  return new Promise((resolve) => {
    const sequence = [];
    let settled = false;
    let task;
    const guard = setTimeout(() => finish(false), 8000);
    function finish(ok) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      if (!ok) {
        // The guard or an error fired before the close handshake: leave no open
        // connection behind (isolation rule).
        try {
          task.close({ code: 1000 });
        } catch {
          /* Cleanup best effort */
        }
      }
      resolve({ sequence, ok });
    }
    task = wx.connectSocket({ url, complete() {} });
    task.onOpen(() => {
      sequence.push("open");
      task.send({ data: payload });
    });
    task.onMessage((event) => {
      sequence.push(
        typeof event.data === "string" ? event.data : Array.from(new Uint8Array(event.data)),
      );
      task.close({ code: closeCode });
    });
    task.onClose((event) => {
      sequence.push(event && typeof event.code === "number" ? event.code : null);
      finish(true);
    });
    task.onError((error) => {
      sequence.push("error:" + (error && error.errMsg ? String(error.errMsg) : "unknown"));
      finish(false);
    });
  });
}

async function socketAdvanced(url, check) {
  // Documented: up to 5 WebSocket connections coexist; each SocketTask receives
  // only its own frames. Two concurrent echo connections must both complete their
  // roundtrip and close cleanly with 1000 (measured on 3.7.12, see socket.text-echo).
  await check(
    "socket.concurrent-echo",
    [["open", "suite-socket-alpha", 1000], ["open", "suite-socket-beta", 1000]],
    async () => {
      const [a, b] = await Promise.all([
        echoSequence(url, net.socketEchoPayloadA, 1000),
        echoSequence(url, net.socketEchoPayloadB, 1000),
      ]);
      return [a.sequence, b.sequence];
    },
  );

  // Documented: SocketTask.close({code, reason}) ends the link and onClose reports
  // code (Number) and reason (String). code 1000 is the documented normal-closure
  // value; the echoed reason the server returns is measured (the ws echo fixture
  // echoes the close frame verbatim). The third element records that the close was
  // delivered by the API call, not by the case's fallback cleanup.
  await check("socket.close-code-reason", [1000, "suite-done", true], async () => {
    let closeCode = null;
    let closeReason = null;
    let closed = false;
    const task = wx.connectSocket({ url, complete() {} });
    task.onOpen(() => task.send({ data: "suite-close-probe" }));
    task.onMessage(() => {
      task.close({ code: net.socketCloseCode, reason: net.socketCloseReason });
    });
    task.onClose((event) => {
      closed = true;
      closeCode = event && typeof event.code === "number" ? event.code : null;
      closeReason = event && typeof event.reason === "string" ? event.reason : null;
    });
    await waitUntil(() => closed, { timeout: 8000 });
    if (!closed) {
      try {
        task.close({ code: 1000 });
      } catch {
        /* Cleanup best effort */
      }
      return [null, null, false];
    }
    return [closeCode, closeReason, closed];
  });

  // Server-initiated close: the echo fixture closes with the code/reason embedded
  // in the request text ("suite-close:3001:server-closing"), and onClose must
  // deliver them (documented fields; the values are the fixture protocol measured
  // on 3.7.12). A missing server close is reported with a sentinel that never
  // matches, so the case fails deterministically.
  await check("socket.server-close", [3001, "server-closing"], async () => {
    let closeCode = null;
    let closeReason = null;
    let closed = false;
    const task = wx.connectSocket({ url, complete() {} });
    task.onOpen(() => task.send({ data: net.socketServerCloseRequest }));
    task.onClose((event) => {
      closed = true;
      closeCode = event && typeof event.code === "number" ? event.code : null;
      closeReason = event && typeof event.reason === "string" ? event.reason : null;
    });
    await waitUntil(() => closed, { timeout: 8000 });
    if (!closed) {
      try {
        task.close({ code: 1000 });
      } catch {
        /* Cleanup best effort */
      }
      return [null, "no-server-close"];
    }
    return [closeCode, closeReason];
  });

  // Documented: SocketTask.send requires an open connection, so a send after the
  // close handshake completes must fail. How the failure surfaces (fail callback
  // errMsg vs synchronous throw vs silent no-op) is NOT documented — both surfaces
  // are observed and the measured shape is asserted. The echo roundtrip before the
  // close proves the link worked and pins the payload literal.
  await check("socket.send-after-close", [true, "fail", true], async () => {
    let echoed = "";
    let closed = false;
    let lateResult = "";
    let lateErrMsg = "";
    const task = wx.connectSocket({ url, complete() {} });
    task.onOpen(() => task.send({ data: net.socketLateSendPayload }));
    task.onMessage((event) => {
      echoed = typeof event.data === "string" ? event.data : "";
      task.close({ code: 1000 });
    });
    task.onClose(() => {
      closed = true;
    });
    await waitUntil(() => closed, { timeout: 8000 });
    if (!closed) {
      try {
        task.close({ code: 1000 });
      } catch {
        /* Cleanup best effort */
      }
      return [false, "no-close", false];
    }
    try {
      task.send({
        data: "suite-socket-after-close",
        success() {
          lateResult = "success";
        },
        fail(error) {
          lateResult = "fail";
          lateErrMsg = error && error.errMsg ? String(error.errMsg) : String(error || "");
        },
        complete() {},
      });
    } catch (error) {
      lateResult = "threw";
      lateErrMsg = String(error && error.message ? error.message : error);
    }
    // Negative window: any asynchronous late-send callback must have landed here.
    await delay(250);
    return [echoed === "suite-socket-late", lateResult, lateErrMsg.indexOf("SocketTask.send:fail") === 0];
  });

  // Documented: SocketTask.onError fires 连接错误事件; connecting to a port without
  // a listener must surface an error. The errMsg wording is OS/locale-dependent (e.g.
  // Chinese macOS returns a localized string), so only non-empty string presence is asserted.
  await check("socket.error-unreachable", [true, true], async () => {
    let errored = false;
    let errMsg = "";
    let closed = false;
    const task = wx.connectSocket({ url: net.socketUnreachableUrl, complete() {} });
    task.onOpen(() => {
      // Only reachable when the fixture URL is mutated to the live echo server.
    });
    task.onError((error) => {
      errored = true;
      errMsg = error && error.errMsg ? String(error.errMsg) : String(error || "");
    });
    task.onClose(() => {
      closed = true;
    });
    await waitUntil(() => errored, { timeout: 8000 });
    if (!errored && !closed) {
      try {
        task.close({ code: 1000 });
      } catch {
        /* Cleanup best effort */
      }
    }
    return [errored, typeof errMsg === "string" && errMsg.length > 0];
  });
}

module.exports = { socketAdvanced };
