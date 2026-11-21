const { call } = require("./support");
const fixtures = require("../fixtures/image-fixtures");

// wx.getImageInfo / wx.compressImage on packaged local files (the network-image
// half of the card needs an /image endpoint on the fixture server and is recorded as a
// remaining gap in the clause).
//
// Documented (official WeChat API docs; sources in
// fixtures/spec-matrix.json NET-03/NET-01):
//   - getImageInfo resolves src to image metadata: width, height, path (+ type/orientation);
//   - compressImage takes src, quality (0-100, default 80) and optional compressedWidth/
//     compressedHeight, and resolves with a tempFilePath.
// Local-file behaviour of both calls and the exact errMsg formats are 3.7.12 measurements
// recorded per case; compressed byte sizes are host-dependent so only relations are asserted.
async function imageInfo(page, check) {
  await check("image.info-local-dimensions", { width: 60, height: 30, pathEndsWith: "visual-sample.png" }, async () => {
    // The packaged PNG's pixel size is fixed (60x30), so the documented width/height
    // fields must equal the measured file dimensions; path/type are recorded verbatim
    // as the 3.7.12 measurement.
    const info = await call(wx, "getImageInfo", { src: fixtures.localImage });
    return {
      width: info.width,
      height: info.height,
      pathEndsWith: typeof info.path === "string" ? info.path.slice(-"visual-sample.png".length) : null,
    };
  });

  await check("image.compress-local", { hasTempPath: true, widthBound: true, heightBound: true }, async () => {
    const compressed = await call(wx, "compressImage", {
      src: fixtures.compressSrc,
      quality: fixtures.compressQuality,
    });
    const info = await call(wx, "getImageInfo", { src: compressed.tempFilePath });
    // The compressed copy must be a decodable image; relational checks only (bytes are
    // host-dependent). A compressed image must not upscale the source.
    return {
      hasTempPath: typeof compressed.tempFilePath === "string",
      widthBound: info.width <= fixtures.localImageWidth,
      heightBound: info.height <= fixtures.localImageHeight,
    };
  });
}

module.exports = { imageInfo };
