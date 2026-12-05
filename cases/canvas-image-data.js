const { delay } = require("./support");

// Contract: research/contracts/api/canvasGetImageData.json
//   (https://developers.weixin.qq.com/miniprogram/dev/api/canvas/wx.canvasGetImageData.html)
// canvasId is required and must identify a mounted <canvas canvas-id>. A missing id is a
// parameter failure: fail then complete, never success. No canvas fixture is needed, so
// the case touches no page state.
async function canvasImageData(check) {
  // PLACEHOLDER expected pending 3.7.12 recording; replace the comment with the measured
  // official wording after the canvasGetImageData:fail prefix once recorded.
  await check(
    "canvas.image-data-missing-canvas",
    { settled: true, prefix: "canvasGetImageData:fail", order: ["fail", "complete"] },
    async () => {
      const record = { order: [], fail: null, complete: null, thrown: null };
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 4000);
        try {
          wx.canvasGetImageData({
            canvasId: "absent",
            x: 0,
            y: 0,
            width: 1,
            height: 1,
            success() {
              record.order.push("success");
            },
            fail(error) {
              record.fail = error;
              record.order.push("fail");
            },
            complete(res) {
              record.complete = res;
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
      const text =
        record.fail && typeof record.fail.errMsg === "string" ? record.fail.errMsg : "";
      const index = text.indexOf(":fail");
      return {
        settled: record.complete !== null,
        prefix: index === -1 ? null : text.slice(0, index + 5),
        order: record.order.slice(),
      };
    },
  );
}
module.exports = { canvasImageData };
