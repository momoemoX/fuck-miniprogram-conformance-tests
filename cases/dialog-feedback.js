const { delay } = require("./support");
const { emptyActionSheet, loadingOptions, toastOptions } = require("../fixtures/dialog-fixtures");

// NET-13 的 Layer 1 半边：只断言回调契约与顺序，不声称真实点击/视觉替换——
// 真实交互仍由 interactive/cases/c.json 覆盖。
async function failureShape(method, options) {
  const events = [];
  let thrown = false;
  let failure;
  let completion;
  let timer;
  try {
    await new Promise((resolve) => {
      timer = setTimeout(resolve, 3000);
      try {
        wx[method]({
          ...options,
          success: () => events.push("success"),
          fail: (res) => {
            events.push("fail");
            failure = res;
          },
          complete: (res) => {
            events.push("complete");
            completion = res;
            resolve();
          },
        });
      } catch (error) {
        thrown = true;
        resolve();
      }
    });
    await delay(80);
    return [
      thrown,
      events,
      Boolean(
        failure &&
          typeof failure.errMsg === "string" &&
          failure.errMsg.indexOf(method + ":fail") === 0,
      ),
      Boolean(completion && failure && completion.errMsg === failure.errMsg),
    ];
  } finally {
    clearTimeout(timer);
  }
}

async function dialogFeedback(check) {
  await check("dialog.action-sheet-empty-item-list", [false, ["fail", "complete"], true, true], () =>
    failureShape("showActionSheet", emptyActionSheet),
  );

  await check("feedback.toast-replaces-loading-callbacks", ["showLoading:ok", "showToast:ok", "hideToast:ok"], async () => {
    const results = [];
    const call = (method, options) =>
      new Promise((resolve, reject) =>
        wx[method]({
          ...options,
          success: (res) => {
            results.push(res.errMsg);
            resolve();
          },
          fail: reject,
        }),
      );
    await call("showLoading", loadingOptions);
    await call("showToast", toastOptions);
    await call("hideToast", {});
    return results;
  });
}

module.exports = { dialogFeedback };
