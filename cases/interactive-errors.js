const { delay } = require("./support");

const FAILURE = [false, ["fail", "complete"], true, true];
const BASELINE_IDS = [
  "preview-image.empty-urls",
  "preview-image.missing-urls",
  "preview-media.empty-sources",
  "open-location.missing-coordinates",
  "open-location.missing-latitude",
  "open-location.missing-longitude",
];
const STRICT_IDS = [
  "web.preview-media.current-out-of-range",
  "web.save-image.empty-path",
  "web.save-image.missing-file",
];

async function failureContract(method, options) {
  const events = [];
  let thrown = false;
  let failure, completion, timer;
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
    // Detect duplicate or late success callbacks after complete, without waiting for positive observations.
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

async function interactiveErrors(check) {
  await check("preview-image.empty-urls", FAILURE, () =>
    failureContract("previewImage", { urls: [] }),
  );
  await check("preview-image.missing-urls", FAILURE, () =>
    failureContract("previewImage", {}),
  );
  await check("preview-media.empty-sources", FAILURE, () =>
    failureContract("previewMedia", { sources: [] }),
  );
  await check("open-location.missing-coordinates", FAILURE, () =>
    failureContract("openLocation", {}),
  );
  await check("open-location.missing-latitude", FAILURE, () =>
    failureContract("openLocation", { longitude: 121.4737 }),
  );
  await check("open-location.missing-longitude", FAILURE, () =>
    failureContract("openLocation", { latitude: 31.2304 }),
  );
}

/** These Web requirements intentionally have no confirmed 3.7.12 baseline; select web.* IDs or enable strictWebContracts. */
async function strictInteractiveErrors(check) {
  await check("web.save-image.empty-path", FAILURE, () =>
    failureContract("saveImageToPhotosAlbum", { filePath: "" }),
  );
  await check("web.save-image.missing-file", FAILURE, () =>
    failureContract("saveImageToPhotosAlbum", {
      filePath: wx.env.USER_DATA_PATH + "/interactive-absent-image.png",
    }),
  );
  await check("web.preview-media.current-out-of-range", FAILURE, () =>
    failureContract("previewMedia", {
      sources: [{ url: "/interactive/assets/one.png", type: "image" }],
      current: 3,
    }),
  );
}
module.exports = {
  interactiveErrors,
  strictInteractiveErrors,
  BASELINE_IDS,
  STRICT_IDS,
};
