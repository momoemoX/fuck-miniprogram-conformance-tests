// Input constants for the extended HTTP contract cases. Cases consume these so
// mutations have a repo-side surface.
module.exports = {
  // http.method-full-set — the documented method set of wx.request (GET/POST default,
  // OPTIONS/HEAD documented since 2.10.0? — the full enum GET|POST|PUT|DELETE|OPTIONS|HEAD
  // comes from the request contract). /echo reflects the method actually received.
  echoMethods: ["PUT", "DELETE", "OPTIONS", "HEAD"],

  // http.data-type-response-type-combos — documented: dataType "json" (default) parses
  // the body as JSON, anything else leaves it unparsed; responseType "text" (default)
  // | "arraybuffer". /plain returns "raw text" which is NOT valid JSON, so the json
  // dataType leaves the raw string — the matrix records what 3.7.12 hands back per combo.
  comboArgs: [
    { dataType: "json", responseType: "text" },
    { dataType: "text", responseType: "text" },
    { dataType: "json", responseType: "arraybuffer" },
    { dataType: "text", responseType: "arraybuffer" },
  ],

  // http.header-merge-and-case — custom header names differing only by case; the server
  // echoes back lowercased names. Values asserted through the received map.
  customHeaders: { "X-Suite-Test": "violet", "x-suite-lower": "plum" },

  // http.app-timeout-config — the suite app.json sets networkTimeout.request; this
  // request must be killed by the APP-level timeout (no request-level timeout passed).
  appTimeoutUrl: "/delayed?ms=4500",
  appTimeoutBudgetMs: 5500,
};
