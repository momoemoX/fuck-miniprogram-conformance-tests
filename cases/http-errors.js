const net = require("../fixtures/net-fixtures");

// wx.request failure paths (proposed clause NET-06).
//
// Documented (https://developers.weixin.qq.com/miniprogram/dev/api/network/request/wx.request.html,
// sources in fixtures/spec-matrix.json):
//   - fail callback fires when the request fails; success must not fire for a failed request.
//   - fail callback params: errMsg (String), errno (Number, min 2.24.0), exception (Object, min 3.8.10).
//   - timeout (Number, min 2.10.0, default 60000): the request is ended after timeout ms.
//   - Promise style is NOT supported for wx.request, so every exercise drives the callbacks directly.
//
// Not documented: the concrete errMsg wording for DNS failure, connection refused,
// request timeout and invalid URL. Those strings are 3.7.12 DevTools measurements;
// every `null` below is a placeholder the orchestrator replaces with the measured
// string (tools/gates/record.cjs). If a measured errMsg turns out to embed variable
// parts, the assertion must be narrowed to its stable prefix instead of the raw string.
//
// Only documented-or-measured fields are compared; only documented-or-measured fields are compared: the callback
// sequence plus errMsg. `errno`/`exception` are documented fail fields but their
// presence per failure kind is not guaranteed, so they are observed via the report's
// actual payload rather than asserted.

// Guarded request runner. Completes on the task's complete callback; a 10s cap keeps
// a pathological implementation from stalling the suite instead of failing the case.
function requestOutcome(options) {
  return new Promise((resolve) => {
    const seen = [];
    const outcome = { seen, errMsg: "", syncThrew: false };
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve(outcome);
      }
    };
    try {
      wx.request({
        ...options,
        success() {
          seen.push("success");
        },
        fail(error) {
          seen.push("fail");
          outcome.errMsg = error && error.errMsg ? String(error.errMsg) : String(error || "");
        },
        complete() {
          seen.push("complete");
          finish();
        },
      });
    } catch (error) {
      // An implementation may reject a malformed url synchronously instead of via
      // the callback chain; both surfaces are measured, neither is documented.
      outcome.syncThrew = true;
      outcome.errMsg = String(error && error.message ? error.message : error);
      finish();
    }
    setTimeout(finish, 10000);
  });
}

async function httpErrors(base, check) {
  // Documented: a request that cannot reach the server fails (fail + complete,
  // no success). The errMsg wording beyond the method:fail prefix is undocumented
  // and shifts under load on 3.7.12, so only the request:fail prefix is asserted.
  // The .invalid TLD (RFC 2606) guarantees the lookup fails.
  await check("http.error.dns-fail", [["fail", "complete"], true], async () => {
    const outcome = await requestOutcome({ url: net.dnsFailUrl });
    return [outcome.seen, outcome.errMsg.indexOf("request:fail") === 0];
  });

  // Documented: connection refused is a network-level failure -> fail callback.
  // Exact errMsg wording is undocumented (3.7.12 emits "request:fail "), so only
  // the request:fail prefix is asserted.
  // Port 9 on 127.0.0.1 has no listener, so the OS refuses the TCP connection.
  await check("http.error.conn-refused", [["fail", "complete"], true], async () => {
    const outcome = await requestOutcome({ url: net.connRefusedUrl });
    return [outcome.seen, outcome.errMsg.indexOf("request:fail") === 0];
  });

  // Documented: timeout (Number, ms) ends the request after the given duration —
  // the fail callback must fire before the 800ms fixture response arrives.
  // The 700ms bound proves the client-side timeout fired instead of waiting for
  // the server response; only the request:fail prefix is asserted on errMsg.
  await check(
    "http.error.timeout",
    [["fail", "complete"], true, true],
    async () => {
      const started = Date.now();
      const outcome = await requestOutcome({
        url: base + net.errorTimeoutPath,
        timeout: net.errorTimeoutMs,
      });
      return [outcome.seen, outcome.errMsg.indexOf("request:fail") === 0, Date.now() - started < 700];
    },
  );

  // Documented: malformed url fails without firing success; 3.7.12 delivers the
  // failure through fail + complete (not a synchronous throw) with request:fail prefix.
  await check("http.error.invalid-url", [false, ["fail", "complete"], true], async () => {
    const outcome = await requestOutcome({ url: net.invalidUrl });
    return [outcome.syncThrew, outcome.seen, outcome.errMsg.indexOf("request:fail") === 0];
  });
}

module.exports = { httpErrors };
