const { call, waitUntil } = require("./support");
const fixtures = require("../fixtures/runtime-fixtures");

//  (storage edges),  (canIUse forms),  (eval/Function/globalThis),
//  (performance entries),  (timer edges).
//
// Documented sources (see fixtures/spec-matrix.json API-02/API-03/API-04 clauses):
//   - setStorage: key required string, data serialisable, encrypt boolean (async-only,
//     set+get must both declare it, AES128, 2.21.3+); per-key limit 1MB (0.7MB encrypted),
//     total 10MB (7.1MB encrypted).
//   - getStorageInfo: keys / currentSize / limitSize documented fields.
//   - canIUse(schema): documented forms include bare API names and component attribute
//     paths ("<button>.open-type").
//   - js-support framework page governs the ES surface; eval / new Function / globalThis
//     behaviour is not spelled out there and is a 3.7.12 measurement.
//   - timers follow the JS environment; huge delays beyond the 32-bit range have
//     undocumented clamping behaviour.
// Every undocumented outcome below is recorded from the 3.7.12 run and the case comments
// say so; non-deterministic values (sizes) are compared as relations, never exactly.
async function runtimeLimits(page, check) {
  await check("storage.key-type-coercion", { numericWrite: { resolved: true }, viaString: "", boolWrite: { resolved: true }, boolLookup: "" }, async () => {
    // Non-string keys are outside the documented type; 3.7.12 accepts the writes but
    // the data is NOT readable back through the documented string form (empty string
    // returned) — an undocumented behaviour recorded here as measured.
    let numericWrite;
    try {
      wx.setStorageSync(fixtures.numericKey, "via-number");
      numericWrite = { resolved: true };
    } catch (error) {
      numericWrite = { rejected: String((error && error.message) || error) };
    }
    const viaString = wx.getStorageSync(fixtures.numericKeyLookup);
    let boolWrite;
    try {
      wx.setStorageSync(true, "via-boolean");
      boolWrite = { resolved: true };
    } catch (error) {
      boolWrite = { rejected: String((error && error.message) || error) };
    }
    const boolLookup = wx.getStorageSync("true");
    wx.removeStorageSync(fixtures.numericKeyLookup);
    wx.removeStorageSync("true");
    return { numericWrite, viaString, boolWrite, boolLookup };
  });

  await check("storage.encrypt-roundtrip", [{"payload":"suite-encrypt-payload","marker":7},true,{"errMsg":"getStorage:ok","hasData":false}], async () => {
    // Both sides declare encrypt:true (documented pairing). What getStorage without
    // encrypt then returns is undocumented — 3.7.12 resolves with ok and NO data field
    // (the recorded third element), so the encrypted payload is not leaked in plaintext.
    await call(wx, "setStorage", {
      key: fixtures.encryptKey,
      data: fixtures.encryptData,
      encrypt: true,
    });
    const encrypted = await call(wx, "getStorage", { key: fixtures.encryptKey, encrypt: true });
    const plainRead = await call(wx, "getStorage", { key: fixtures.encryptKey })
      .then((result) => ({ errMsg: result.errMsg, hasData: result.data !== undefined }))
      .catch((error) => ({ errMsg: String((error && error.message) || error), hasData: false }));
    await call(wx, "removeStorage", { key: fixtures.encryptKey });
    return [
      encrypted.data,
      encrypted.data && encrypted.data.payload === fixtures.encryptData.payload,
      { errMsg: plainRead.errMsg, hasData: plainRead.hasData },
    ];
  });

  await check("storage.size-limits", {"plain":{"rejected":"setStorage:fail"},"encrypted":{"rejected":"setStorage:fail"}}, async () => {
    // payloadBytes (11MB) exceeds the documented 10MB total storage limit. Both plain
    // and encrypted writes must be rejected; exact wording beyond the method:fail prefix
    // is undocumented, so the assertion narrows to the documented prefix.
    const failPrefix = (error) => {
      const msg = String((error && error.message) || error);
      const idx = msg.indexOf(":fail");
      return idx !== -1 ? msg.slice(0, idx + 5) : msg;
    };
    const payload = new Array(fixtures.payloadBytes + 1).join("x");
    const plain = await call(wx, "setStorage", { key: fixtures.limitProbeKey, data: payload })
      .then((result) => ({ resolved: result.errMsg }))
      .catch((error) => ({ rejected: failPrefix(error) }));
    const encrypted = await call(wx, "setStorage", {
      key: fixtures.limitProbeKey,
      data: payload,
      encrypt: true,
    })
      .then((result) => ({ resolved: result.errMsg }))
      .catch((error) => ({ rejected: failPrefix(error) }));
    await call(wx, "removeStorage", { key: fixtures.limitProbeKey });
    return { plain, encrypted };
  });

  await check("storage.info-keys-change", { keysGrow: true, sizeGrows: true, roundtrip: "probe-value", restored: true }, async () => {
    // getStorageInfo keys/currentSize are documented fields; the case asserts the
    // relational change around one added key, never absolute sizes.
    const before = wx.getStorageInfoSync();
    wx.setStorageSync(fixtures.infoProbeKey, fixtures.infoProbeValue);
    const after = wx.getStorageInfoSync();
    const roundtrip = wx.getStorageSync(fixtures.infoProbeKey);
    wx.removeStorageSync(fixtures.infoProbeKey);
    const restored = wx.getStorageInfoSync();
    return {
      keysGrow: after.keys.indexOf(fixtures.infoProbeKey) !== -1 && after.keys.length === before.keys.length + 1,
      sizeGrows: after.currentSize >= before.currentSize,
      roundtrip,
      restored: restored.keys.indexOf(fixtures.infoProbeKey) === -1 && restored.keys.length === before.keys.length,
    };
  });

  await check("system.can-i-use-forms", [true, true, false], async () => {
    // Documented forms (canIUse contract): bare API name ("getStorageSync") and
    // component.attribute ("button.open-type"). The third query is a negative control.
    const [apiName, componentAttribute, negative] = fixtures.canIUseQueries.map((query) => wx.canIUse(query));
    return [apiName, componentAttribute, negative];
  });

  await check("timer.huge-delay", { firedWithinWindow: false }, async () => {
    // Maximum 32-bit signed int delay (2147483647ms): must not fire prematurely within
    // the observation window (negative window, so a fixed delay is required), and
    // clearTimeout must cancel it cleanly.
    let fired = false;
    const handle = setTimeout(() => {
      fired = true;
    }, fixtures.hugeDelayMs);
    await new Promise((resolve) => setTimeout(resolve, fixtures.timerWindowMs));
    clearTimeout(handle);
    return { firedWithinWindow: fired };
  });


}

module.exports = { runtimeLimits };
