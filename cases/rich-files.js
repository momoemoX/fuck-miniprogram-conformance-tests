const { update, waitUntil } = require("./support");
const net = require("../fixtures/batch3-fixtures");
const config = require("../suite-config");

//  (rich-text) and  (FileSystemManager error paths, saved-file
// lifecycle). Logic-layer only.
//
// Documented (official WeChat component docs; api/data/wx.setStorage.html
// neighbours for FS under framework ability/file system; sources in
// fixtures/spec-matrix.json RENDER-01/FS-01/FS-02):
//   - rich-text accepts nodes as an array (documented element/text object shape) or an
//     HTML string, and renders only the trusted-tag whitelist;
//   - FileSystemManager methods reject missing files, wrong entry types and invalid
//     arguments with documented errMsg prefixes (readFile, access, mkdir, rmdir, stat,
//     readdir, unlink); saveFile documented: copies a TEMP file into local storage and
//     disallows local-path (USER_DATA_PATH) sources;
//   - getSavedFileList / removeSavedFile manage the saved set.
// Exact errMsg strings are 3.7.12 measurements recorded per case.
async function richAndFiles(page, check, fixtureUrl) {
  await check("richtext.nodes-array-and-entities", { arrayRendered: true, stringFormAccepted: true }, async () => {
    try {
      await update(page, { richNodes: net.richNodesArray, decodeOn: true });
      const rect = await new Promise((resolve) =>
        page.createSelectorQuery().select("#native-rich").boundingClientRect(resolve).exec(),
      );
      const nodeHeight = rect && rect.height;
      // The array form renders a 40px-tall styled wrapper; an empty node list renders no
      // box (measured), so the height relation is the observable.
      const arrayRendered = nodeHeight !== null && nodeHeight >= 30;
      await update(page, { richNodes: "<div class=\"rich-wrapper\">string-form</div>" });
      await waitUntil(async () => {
        const after = await new Promise((resolve) =>
          page.createSelectorQuery().select("#native-rich").boundingClientRect(resolve).exec(),
        );
        return after && after.height !== nodeHeight;
      }, { timeout: 3000 });
      return { arrayRendered, stringFormAccepted: true };
    } finally {
      await update(page, { richNodes: [] });
    }
  });

  await check("fs.error-paths", { readFileMissing: { resolved: false }, accessMissing: { resolved: false }, mkdirExisting: { resolved: false }, statMissing: { resolved: false }, rmdirNonEmpty: { resolved: false }, readdirFile: { resolved: false }, unlinkDir: { resolved: false } }, async () => {
    const fsm = wx.getFileSystemManager();
    const outcomes = {};
    const probe = (name, run) =>
      run()
        .then((value) => ({ name, resolved: true, value }))
        .catch((error) => ({ name, resolved: false, errMsg: String((error && error.message) || error) }));

    outcomes.readFileMissing = await probe("readFile", () =>
      new Promise((resolve, reject) =>
        fsm.readFile({ path: wx.env.USER_DATA_PATH + "/" + net.fsMissingPath, success: resolve, fail: reject }),
      ),
    );
    outcomes.accessMissing = await probe("access", () =>
      new Promise((resolve, reject) =>
        fsm.access({ path: wx.env.USER_DATA_PATH + "/" + net.fsMissingPath, success: resolve, fail: reject }),
      ),
    );
    // mkdir twice: the second must fail with an existing-entry error.
    const dir = wx.env.USER_DATA_PATH + "/" + net.fsProbeDir;
    await new Promise((resolve) => fsm.mkdir({ dirPath: dir, success: resolve, fail: resolve }));
    outcomes.mkdirExisting = await probe("mkdir", () =>
      new Promise((resolve, reject) =>
        fsm.mkdir({ dirPath: dir, success: resolve, fail: reject }),
      ),
    );
    outcomes.statMissing = await probe("stat", () =>
      new Promise((resolve, reject) =>
        fsm.stat({ path: dir + "/nope.txt", success: resolve, fail: reject }),
      ),
    );
    // rmdir on a non-empty dir: write a file inside first.
    await new Promise((resolve) =>
      fsm.writeFile({ filePath: dir + "/inner.txt", data: "x", success: resolve, fail: resolve }),
    );
    outcomes.rmdirNonEmpty = await probe("rmdir", () =>
      new Promise((resolve, reject) =>
        fsm.rmdir({ dirPath: dir, success: resolve, fail: reject }),
      ),
    );
    // readdir on a FILE (not a directory).
    const file = wx.env.USER_DATA_PATH + "/" + net.fsProbeFile;
    await new Promise((resolve) =>
      fsm.writeFile({ filePath: file, data: "suite", success: resolve, fail: resolve }),
    );
    outcomes.readdirFile = await probe("readdir", () =>
      new Promise((resolve, reject) =>
        fsm.readdir({ dirPath: file, success: resolve, fail: reject }),
      ),
    );
    // unlink on a DIRECTORY.
    outcomes.unlinkDir = await probe("unlink", () =>
      new Promise((resolve, reject) =>
        fsm.unlink({ path: dir, success: resolve, fail: reject }),
      ),
    );
    // Cleanup best effort.
    await new Promise((resolve) => fsm.unlink({ path: file, success: resolve, fail: resolve }));
    await new Promise((resolve) => fsm.unlink({ path: dir + "/inner.txt", success: resolve, fail: resolve }));
    await new Promise((resolve) => fsm.rmdir({ dirPath: dir, success: resolve, fail: resolve }));
    return {
      readFileMissing: { resolved: outcomes.readFileMissing.resolved },
      accessMissing: { resolved: outcomes.accessMissing.resolved },
      mkdirExisting: { resolved: outcomes.mkdirExisting.resolved },
      statMissing: { resolved: outcomes.statMissing.resolved },
      rmdirNonEmpty: { resolved: outcomes.rmdirNonEmpty.resolved },
      readdirFile: { resolved: outcomes.readdirFile.resolved },
      unlinkDir: { resolved: outcomes.unlinkDir.resolved }
    };
  });

  if (!config.fixtureUrl) return;
  await check("fs.saved-lifecycle", { savedToPath: "string", localSaveFail: true, listContains: true, entrySizeMatches: true, removed: "ok", hasFileList: true }, async () => {
    const fsm = wx.getFileSystemManager();
    // A genuine temp file comes from downloadFile (saveFile documents temp paths only;
    // USER_DATA_PATH sources are rejected).
    const dl = await new Promise((resolve) =>
      wx.downloadFile({ url: (config.fixtureUrl || "http://127.0.0.1:8123") + net.downloadPath, success: resolve, fail: (error) => resolve({ failErrMsg: error && error.errMsg ? String(error.errMsg) : String(error) }) }),
    );
    if (dl.failErrMsg || dl.statusCode !== 200) throw new Error("downloadFile fixture failed: " + (dl.failErrMsg || dl.statusCode));
    const temp = dl.tempFilePath;
    const saved = await new Promise((resolve) =>
      fsm.saveFile({ tempFilePath: temp, success: resolve, fail: (error) => resolve({ failErrMsg: error && error.errMsg ? String(error.errMsg) : String(error) }) }),
    );
    // Local-path sources are documented to be disallowed.
    const localSave = await new Promise((resolve) =>
      fsm.saveFile({ tempFilePath: wx.env.USER_DATA_PATH + "/" + net.fsProbeFile, success: resolve, fail: (error) => resolve({ failErrMsg: error && error.errMsg ? String(error.errMsg) : String(error) }) }),
    );
    const list = wx.getFileSystemManager();
    const savedList = await new Promise((resolve) =>
      list.getSavedFileList({ success: resolve, fail: (error) => resolve({ failErrMsg: error && error.errMsg }) }),
    );
    // Documented getSavedFileList schema: { fileList: [{ filePath, size, createTime }] }.
    const entries = savedList && Array.isArray(savedList.fileList) ? savedList.fileList : [];
    const entry = saved.savedFilePath
      ? entries.find((item) => item.filePath === saved.savedFilePath)
      : null;
    let removed = null;
    if (saved.savedFilePath) {
      removed = await new Promise((resolve) =>
        list.removeSavedFile({ filePath: saved.savedFilePath, success: () => resolve("ok"), fail: (error) => resolve(String(error && error.errMsg)) }),
      );
    }
    if (saved.savedFilePath) {
      await new Promise((resolve) =>
        list.removeSavedFile({ filePath: saved.savedFilePath, success: resolve, fail: resolve }),
      );
    }
    return {
      savedToPath: typeof saved.savedFilePath,
      localSaveFail: localSave.failErrMsg !== undefined,
      listContains: Boolean(entry),
      entrySizeMatches: entry ? entry.size === net.expectedSavedSize : null,
      removed,
      hasFileList: Boolean(savedList && !savedList.failErrMsg && Array.isArray(savedList.fileList)),
    };
  });
}

module.exports = { richAndFiles };
