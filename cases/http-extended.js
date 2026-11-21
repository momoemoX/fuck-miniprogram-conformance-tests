const { call } = require("./support");
const fixtures = require("../fixtures/http-fixtures");

// the wx.request surfaces the existing cases/http.js does not cover — the method
// enum beyond GET/POST, the dataType×responseType matrix, header merge with case-folded
// names on the wire, and the app.json networkTimeout.request fallback.
//
// Documented (official WeChat API docs + app.json docs):
//   - method enum GET | POST | PUT | DELETE | OPTIONS | HEAD (defaults to GET);
//   - dataType "json" (default) parses the response as JSON, other values leave it
//     unparsed; responseType "text" (default) | "arraybuffer";
//   - header is an object of additional request headers;
//   - app.json networkTimeout.request bounds a request without its own timeout option.
// Undocumented, measured on 3.7.12: which body type each dataType×responseType combo
// yields, how custom header names are folded, and the timeout errMsg.
async function httpExtended(fixtureUrl, check) {
  const endpoint = fixtureUrl.replace(/\/$/, "");

  await check("http.method-full-set", [{ method: "PUT", statusCode: 200 }, { method: "DELETE", statusCode: 200 }, { method: "", statusCode: 204 }, { method: "", statusCode: 200 }], async () => {
    // Each method hits /echo, which reflects the received method. HEAD must still
    // answer (statusCode measured); bodies for HEAD are outside the assertion.
    const results = [];
    for (const method of fixtures.echoMethods) {
      const response = await call(wx, "request", { url: endpoint + "/echo", method });
      results.push({
        method: response.data && response.data.method,
        statusCode: response.statusCode,
      });
    }
    return results;
  });

  await check("http.data-type-response-type-combos", [{ dataType: "json", responseType: "text", isString: true, isArrayBuffer: false, isObject: false, length: 8 }, { dataType: "text", responseType: "text", isString: true, isArrayBuffer: false, isObject: false, length: 8 }, { dataType: "json", responseType: "arraybuffer", isString: false, isArrayBuffer: true, isObject: false, length: 8 }, { dataType: "text", responseType: "arraybuffer", isString: false, isArrayBuffer: true, isObject: false, length: 8 }], async () => {
    // /plain returns the non-JSON body "raw text", isolating responseType from JSON
    // parsing. The recorded shape per combo is the 3.7.12 measurement.
    const shapes = [];
    for (const options of fixtures.comboArgs) {
      const response = await call(wx, "request", { url: endpoint + "/plain", ...options });
      const body = response.data;
      shapes.push({
        dataType: options.dataType,
        responseType: options.responseType,
        isString: typeof body === "string",
        isArrayBuffer: body instanceof ArrayBuffer,
        isObject: typeof body === "object" && body !== null && !(body instanceof ArrayBuffer),
        length:
          typeof body === "string"
            ? body.length
            : body instanceof ArrayBuffer
              ? body.byteLength
              : null,
      });
    }
    return shapes;
  });

  await check("http.header-merge-and-case", { violet: "violet", plum: "plum", hasContentType: true }, async () => {
    // Custom headers must reach the wire; the server lowercases header names, so the
    // case asserts through case-insensitive lookup. The default content-type the client
    // merges in is recorded from the measurement.
    const response = await call(wx, "request", {
      url: endpoint + "/headers",
      method: "POST",
      header: fixtures.customHeaders,
    });
    const received = response.data && response.data.received;
    const lookup = (name) => {
      if (!received) return null;
      const lower = name.toLowerCase();
      for (const key of Object.keys(received)) {
        if (key.toLowerCase() === lower) return received[key];
      }
      return null;
    };
    // receivedKeys deliberately NOT asserted: the default header set is host-specific
    // and would bind the case to the simulator.
    return {
      violet: lookup("X-Suite-Test"),
      plum: lookup("x-suite-lower"),
      hasContentType: Boolean(lookup("content-type")),
    };
  });

  await check("http.app-timeout-config", { failed: true, withinBudget: true }, async () => {
    // No request-level timeout: the app.json networkTimeout.request must end this
    // request as a timeout failure inside the budget. The elapsed bound keeps the case
    // from hanging on a host that ignores the configuration; exact errMsg wording beyond
    // the request:fail prefix is undocumented.
    const started = Date.now();
    const outcome = await new Promise((resolve) => {
      wx.request({
        url: endpoint + fixtures.appTimeoutUrl,
        fail: (error) => resolve({ failed: true, errMsg: error && error.errMsg ? String(error.errMsg) : String(error) }),
        success: (result) => resolve({ failed: false, errMsg: result.errMsg, statusCode: result.statusCode }),
      });
    });
    return {
      failed: outcome.failed && outcome.errMsg.indexOf("request:fail") === 0,
      withinBudget: Date.now() - started <= fixtures.appTimeoutBudgetMs,
    };
  });
}

module.exports = { httpExtended };
