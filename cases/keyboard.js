const { call, delay } = require("./support");

// Contracts: research/contracts/api/hideKeyboard.json
//   (https://developers.weixin.qq.com/miniprogram/dev/api/device/keyboard/wx.hideKeyboard.html)
// hideKeyboard dismisses a keyboard raised by an input/textarea focus. With no focused
// input the 3.7.12 callback surface still settles: success then complete, both carrying
// errMsg "hideKeyboard:ok". A fresh call without callbacks must return a Promise.
// The suite restores every focus flag in finally, so no input is focused here.
async function keyboard(check) {
  // PLACEHOLDER expected pending 3.7.12 recording (main agent replaces it).
  await check(
    "keyboard.hide-no-focus",
    {
      callErrMsg: "hideKeyboard:ok",
      order: ["success", "complete"],
      promiseReturned: true,
      promiseErrMsg: "hideKeyboard:ok",
    },
    async () => {
      const first = await call(wx, "hideKeyboard");

      // Second invocation reads the callback order (call() cannot observe complete).
      const record = { order: [], success: null, fail: null, thrown: null };
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 5000);
        try {
          wx.hideKeyboard({
            success(res) {
              record.success = res;
              record.order.push("success");
            },
            fail(res) {
              record.fail = res;
              record.order.push("fail");
            },
            complete() {
              record.order.push("complete");
              clearTimeout(timer);
              resolve();
            },
          });
        } catch (error) {
          record.thrown = String(error && error.message ? error.message : error);
          clearTimeout(timer);
          resolve();
        }
      });
      // Late or duplicate callbacks must not extend the observed order.
      await delay(80);
      const order = record.order.slice();

      // Third invocation passes no callbacks: the 3.7.12 Promise-style surface.
      let promiseReturned = false;
      let promiseErrMsg = null;
      try {
        const returned = wx.hideKeyboard();
        promiseReturned = Boolean(returned && typeof returned.then === "function");
        if (promiseReturned) {
          promiseErrMsg = await Promise.race([
            returned.then(
              (res) =>
                res && typeof res.errMsg === "string" ? res.errMsg : "resolved-without-errMsg",
              (error) => "rejected: " + String(error && error.message ? error.message : error),
            ),
            delay(5000).then(() => "unsettled"),
          ]);
        }
      } catch (error) {
        promiseErrMsg = "thrown: " + String(error && error.message ? error.message : error);
      }

      return {
        callErrMsg: first && first.errMsg,
        order,
        promiseReturned,
        promiseErrMsg,
      };
    },
  );
}
module.exports = { keyboard };
