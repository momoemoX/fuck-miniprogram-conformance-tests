const { uniqueKey, settled, waitUntil } = require("./support");
const net = require("../fixtures/net-fixtures");

// DownloadTask surface: filePath, onProgressUpdate, onHeadersReceived,
// HTTP error statuses.
//
// Documented (https://developers.weixin.qq.com/miniprogram/dev/api/network/download/wx.downloadFile.html,
// https://developers.weixin.qq.com/miniprogram/dev/api/network/download/DownloadTask.html,
// sources in fixtures/spec-matrix.json):
//   - success res fields: tempFilePath (when no filePath was passed), filePath
//     ("传入 filePath 时会返回，跟传入的 filePath 一致"), statusCode.
//   - DownloadTask.onProgressUpdate callback fields (documented): progress (Number,
//     下载进度百分比), totalBytesWritten (Number, 已经下载的数据长度),
//     totalBytesExpectedToWrite (Number, 预期需要下载的数据总长度).
//   - DownloadTask.onHeadersReceived callback field (documented): header (Object,
//     HTTP Response Header).
//   - Constraint: "只要服务器有响应数据，就会把响应内容写入文件并进入 success 回调，
//     业务需要自行判断是否下载到了想要的内容" — an HTTP 404 with a response body
//     resolves through success with statusCode 404; fail is for transport failures.
//   - Promise style is NOT supported for downloadFile.
//
// Not documented / measured on 3.7.12: whether the 404 body really lands in the
// temp file (asserted, placeholder reflects the documented constraint), the exact
// progress-event cadence and whether onClose-style fields carry over — only
// documented fields are compared, byte counters via stable relations, never as
// raw object comparisons (documented-field rule — the).

async function downloadAdvanced(base, check) {
  // Documented: with filePath the success res reports statusCode and a filePath
  // equal to the requested user-data-dir path; the file content must match the
  // /bytes fixture body. The created file is unlinked in finally (isolation rule).
  await check("download.user-file-path", [200, true, [0, 255, 13]], async () => {
    const fs = wx.getFileSystemManager();
    const target = wx.env.USER_DATA_PATH + "/" + uniqueKey() + ".bin";
    try {
      const res = await new Promise((resolve, reject) => {
        wx.downloadFile({
          url: base + net.downloadSourcePath,
          filePath: target,
          success: resolve,
          fail: (error) => reject(new Error(error.errMsg || String(error))),
          complete() {},
        });
      });
      const bytes = Array.from(new Uint8Array(fs.readFileSync(target)));
      return [res.statusCode, res.filePath === target, bytes];
    } finally {
      try {
        fs.unlinkSync(target);
      } catch {
        /* Cleanup best effort */
      }
    }
  });

  // Documented: onProgressUpdate reports progress/totalBytesWritten/
  // totalBytesExpectedToWrite for the 512KB /large download; the final counters
  // equal each other and the response Content-Length. Relations are asserted
  // instead of exact counter values (the exact numbers depend on the fixture
  // payload size recorded in net-fixtures, which the mutation flips).
  await check("download.progress-fields", [200, true, true, true], async () => {
    const events = [];
    const outcome = await new Promise((resolve) => {
      const task = wx.downloadFile({
        url: base + net.downloadProgressPath,
        success: (res) => resolve({ statusCode: res.statusCode }),
        fail: (error) =>
          resolve({ failErrMsg: error && error.errMsg ? String(error.errMsg) : String(error) }),
        complete() {},
      });
      task.onProgressUpdate((res) => {
        events.push({
          progress: res.progress,
          totalBytesWritten: res.totalBytesWritten,
          totalBytesExpectedToWrite: res.totalBytesExpectedToWrite,
        });
      });
    });
    if (outcome.failErrMsg) throw new Error("downloadFile failed: " + outcome.failErrMsg);
    // The success callback can race the final onProgressUpdate tick under load, so wait
    // for the terminal progress tick (or a quiet window) and inspect the max-progress event.
    await waitUntil(
      () => events.some((event) => event.totalBytesWritten === event.totalBytesExpectedToWrite),
      { timeout: 2000 },
    );
    await settled(() => events, { quietMs: 200, timeout: 2000 });
    const last = events.reduce(
      (best, event) => (!best || event.totalBytesWritten >= best.totalBytesWritten ? event : best),
      null,
    );
    const fieldsValid = events.every(
      (event) =>
        typeof event.progress === "number" &&
        typeof event.totalBytesWritten === "number" &&
        typeof event.totalBytesExpectedToWrite === "number",
    );
    return [
      outcome.statusCode,
      Boolean(last) && fieldsValid,
      Boolean(last && last.totalBytesWritten === last.totalBytesExpectedToWrite),
      Boolean(last && last.totalBytesExpectedToWrite === net.downloadExpectedBytes),
    ];
  });

  // Documented: onHeadersReceived delivers the response header object. The /bytes
  // fixture sends X-Suite-Color: violet (case-insensitive lookup, same approach as
  // http.header-case). Measured (3.7.12): the event fires for non-chunked
  // downloadFile responses.
  await check("download.headers-received", ["violet", true], async () => {
    let headerValue = null;
    let received = false;
    const outcome = await new Promise((resolve) => {
      const task = wx.downloadFile({
        url: base + net.downloadHeadersPath,
        success: (res) => resolve({ statusCode: res.statusCode }),
        fail: (error) =>
          resolve({ failErrMsg: error && error.errMsg ? String(error.errMsg) : String(error) }),
        complete() {},
      });
      task.onHeadersReceived((res) => {
        received = true;
        const header = res && res.header ? res.header : {};
        const key = Object.keys(header).find((entry) => entry.toLowerCase() === "x-suite-color");
        headerValue = key ? header[key] : null;
      });
    });
    if (outcome.failErrMsg) throw new Error("downloadFile failed: " + outcome.failErrMsg);
    return [headerValue, received];
  });

  // Documented constraint: any server response with a body is written to the file
  // and handed to success with its statusCode — a 404 is a business-layer concern,
  // so fail must not fire. The fixture fallthrough answers 404 with body "missing";
  // both the statusCode and the file content are asserted.
  await check(
    "download.http-error-404",
    [["success", "complete"], 404, "missing"],
    async () => {
      const fs = wx.getFileSystemManager();
      const seen = [];
      let statusCode = 0;
      let tempFilePath = "";
      let bodyText = "";
      await new Promise((resolve) => {
        wx.downloadFile({
          url: base + net.downloadMissingPath,
          success(res) {
            seen.push("success");
            statusCode = res.statusCode;
            tempFilePath = res && res.tempFilePath ? res.tempFilePath : "";
          },
          fail(error) {
            seen.push("fail");
            // A fail here contradicts the documented constraint; recorded via seen.
            tempFilePath = "";
            statusCode = -1;
          },
          complete() {
            seen.push("complete");
            resolve();
          },
        });
      });
      try {
        bodyText = tempFilePath ? fs.readFileSync(tempFilePath, "utf8") : "";
      } catch (error) {
        bodyText = "read-failed: " + String(error && error.message ? error.message : error);
      }
      return [seen, statusCode, bodyText];
    },
  );
}

module.exports = { downloadAdvanced };
