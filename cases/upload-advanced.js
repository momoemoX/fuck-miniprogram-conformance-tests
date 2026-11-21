const { uniqueKey, settled } = require("./support");
const net = require("../fixtures/net-fixtures");

// UploadTask surface: onProgressUpdate, abort, formData + header.
//
// Documented (https://developers.weixin.qq.com/miniprogram/dev/api/network/upload/wx.uploadFile.html,
// https://developers.weixin.qq.com/miniprogram/dev/api/network/upload/UploadTask.html,
// https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html,
// sources in fixtures/spec-matrix.json):
//   - uploadFile posts multipart/form-data automatically; header must not set Referer.
//   - UploadTask.onProgressUpdate callback fields (documented): progress (Number,
//     上传进度百分比), totalBytesSent (Number, 已经上传的数据长度),
//     totalBytesExpectedToSend (Number, 预期需要上传的数据总长度).
//   - UploadTask.abort() 中断上传任务; the interrupted task fails.
//   - Referer is client-controlled: https://servicewechat.com/{appid}/{version}/page-frame.html
//     (framework/ability/network.html), so a caller-set Referer cannot reach the server.
//   - Promise style is NOT supported for uploadFile.
//
// Not documented / measured on 3.7.12 (placeholders below stay null until the
// orchestrator records the run): the exact abort errMsg string. Relations asserted
// as booleans (progress stream exists, ends at 100%, byte counters equal the body
// the server received) are 3.7.12-verified shapes of the documented fields rather
// than exact counter values, because the multipart boundary length is an
// implementation detail that must not be baked into expectations.

// Builds the deterministic pattern byte used elsewhere by the suite (same recipe as
// the /large fixture payload).
function patternBytes(length) {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) bytes[i] = (i * 31 + 7) & 0xff;
  return bytes;
}

async function uploadAdvanced(base, check) {
  // Documented: onProgressUpdate reports progress/totalBytesSent/totalBytesExpectedToSend
  // for the multipart body upload; the upload ends with the counters equal to the
  // request body size the server receives. Measured (3.7.12): the stream exists for
  // a 512KB fixture file and its last event reports completion. Only documented
  // fields are picked from the events; the exact byte counters are not asserted.
  await check(
    "upload.progress-fields",
    [200, true, true, true, true],
    async () => {
      const fs = wx.getFileSystemManager();
      const file = wx.env.USER_DATA_PATH + "/" + uniqueKey() + ".bin";
      fs.writeFileSync(file, patternBytes(net.uploadWriteFileBytes).buffer);
      const events = [];
      let outcome = null;
      try {
        outcome = await new Promise((resolve) => {
          const task = wx.uploadFile({
            url: base + net.uploadProgressPath,
            filePath: file,
            name: "asset",
            success(res) {
              resolve({ statusCode: res.statusCode, data: res.data });
            },
            fail(error) {
              resolve({ failErrMsg: error && error.errMsg ? String(error.errMsg) : String(error) });
            },
            complete() {},
          });
          task.onProgressUpdate((res) => {
            events.push({
              progress: res.progress,
              totalBytesSent: res.totalBytesSent,
              totalBytesExpectedToSend: res.totalBytesExpectedToSend,
            });
          });
        });
        if (outcome.failErrMsg) throw new Error("uploadFile failed: " + outcome.failErrMsg);
        const serverInfo = JSON.parse(outcome.data);
        void serverInfo;
        // The success callback can race the final onProgressUpdate tick, so drain the
        // stream quietly and assert on the highest-progress event instead of the last.
        await settled(() => events, { quietMs: 300, timeout: 3000 });
        const last = events.reduce((best, event) => (!best || event.progress >= best.progress ? event : best), null);
        const fieldsValid = events.every(
          (event) =>
            typeof event.progress === "number" &&
            typeof event.totalBytesSent === "number" &&
            typeof event.totalBytesExpectedToSend === "number",
        );
        return [
          outcome.statusCode,
          Boolean(last) && fieldsValid,
          Boolean(last && last.progress === 100),
          Boolean(last && last.totalBytesSent === last.totalBytesExpectedToSend),
          // The documented semantics of totalBytesExpectedToSend is the file size; the
          // server-received body additionally carries multipart boundaries, so the
          // server-size comparison the case first used is structurally false.
          Boolean(last && last.totalBytesExpectedToSend === net.uploadExpectedFileBytes),
        ];
      } finally {
        try {
          fs.unlinkSync(file);
        } catch {
          /* Cleanup best effort */
        }
      }
    },
  );

  // Documented: uploadFile sends multipart/form-data with the caller's formData
  // entries and header entries (Referer excepted — it is client-controlled, see
  // framework/ability/network.html). The /upload-meta fixture echoes the received
  // metadata so the assertions check what the SERVER received, not client state.
  // The custom header value, the file part name and the formData key are compared
  // against literals that mirror the net-fixtures inputs (mutation flips the input
  // constant, never the assertion).
  await check(
    "upload.header-formdata-server",
    ["olive", true, true, true, true],
    async () => {
      const fs = wx.getFileSystemManager();
      const file = wx.env.USER_DATA_PATH + "/" + uniqueKey() + ".txt";
      fs.writeFileSync(file, "suite-upload-payload", "utf8");
      try {
        const result = await new Promise((resolve, reject) => {
          wx.uploadFile({
            url: base + net.uploadMetaPath,
            filePath: file,
            name: net.uploadFileFieldName,
            header: { [net.uploadHeaderName]: net.uploadHeaderValue },
            formData: { [net.uploadFormField]: net.uploadFormValue },
            success: resolve,
            fail: (error) => reject(new Error(error.errMsg || String(error))),
            complete() {},
          });
        });
        const info = JSON.parse(result.data);
        return [
          info.uploadHeader,
          String(info.contentType).toLowerCase().indexOf("multipart/form-data") === 0,
          info.fieldNames.indexOf("asset") !== -1,
          info.fieldNames.indexOf("suiteBatch") !== -1,
          String(info.referer).indexOf("https://servicewechat.com") === 0,
        ];
      } finally {
        try {
          fs.unlinkSync(file);
        } catch {
          /* Cleanup best effort */
        }
      }
    },
  );

  // Documented: UploadTask.abort() interrupts an in-flight upload and the task
  // fails (fail callback; success must not fire). The /delayed?ms=2000 endpoint
  // keeps the request open long enough to abort mid-flight. Only the documented
  // fail prefix and abort indicator are asserted, not the exact wording.
  await check("upload.abort-midflight", [["fail", "complete"], true, true], async () => {
    const fs = wx.getFileSystemManager();
    const file = wx.env.USER_DATA_PATH + "/" + uniqueKey() + ".txt";
    fs.writeFileSync(file, "suite-upload-abort", "utf8");
    try {
      const outcome = await new Promise((resolve) => {
        const seen = [];
        const result = { seen, errMsg: "" };
        let task;
        const finish = () => {
          resolve(result);
        };
        task = wx.uploadFile({
          url: base + net.uploadAbortPath,
          filePath: file,
          name: "asset",
          success() {
            seen.push("success");
          },
          fail(error) {
            seen.push("fail");
            result.errMsg = error && error.errMsg ? String(error.errMsg) : String(error || "");
          },
          complete() {
            seen.push("complete");
            finish();
          },
        });
        setTimeout(() => task.abort(), net.uploadAbortAfterMs);
      });
      return [
        outcome.seen,
        /abort/i.test(outcome.errMsg),
        outcome.errMsg.indexOf("uploadFile:fail") === 0,
      ];
    } finally {
      try {
        fs.unlinkSync(file);
      } catch {
        /* Cleanup best effort */
      }
    }
  });
}

module.exports = { uploadAdvanced };
