// View-layer frame-sequence capture & frame-diff probe (built on tools/visual/lib.cjs).
//
// Modes:
//   1. Animation sequence capture & diff:
//      node tools/visual/frames.cjs --mode animation \
//        --cells state.button.loading=true,state.progress.active=true \
//        [--frames 6] [--interval 120] [--out .scratch/frames-anim] [--record]
//
//   2. COMP-09 groupSetData view-layer intermediate-frame probe:
//      node tools/visual/frames.cjs --mode group-set-data \
//        [--frames 8] [--interval 25] [--out .scratch/frames-group]
//
//   3. Offline verification of recorded animation keyframes:
//      node tools/visual/frames.cjs --verify
const fs = require("fs");
const os = require("os");
const path = require("path");
const { PNG } = require("pngjs");
const pixelmatch = require("pixelmatch");
const lib = require("./lib.cjs");
const cells = require("../../fixtures/visual-cells");

const root = path.resolve(__dirname, "..", "..");
const animManifestPath = path.join(root, "fixtures/visual/animations.json");

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined || value.startsWith("--") ? true : value;
}

const verifyOnly = Boolean(option("verify", false));

function frameDiff(imgA, imgB) {
  const width = Math.min(imgA.width, imgB.width);
  const height = Math.min(imgA.height, imgB.height);
  const a = imgA.width === width && imgA.height === height ? imgA : cropTopLeft(imgA, width, height);
  const b = imgB.width === width && imgB.height === height ? imgB : cropTopLeft(imgB, width, height);
  const diff = new PNG({ width, height });
  const pixels = pixelmatch(a.data, b.data, diff.data, width, height, {
    threshold: 0.05,
    includeAA: false,
  });
  return {
    diffPixels: pixels,
    totalPixels: width * height,
    diffRatio: Number((pixels / (width * height)).toFixed(6)),
    diff,
  };
}

function cropTopLeft(img, width, height) {
  const out = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const si = (img.width * y + x) * 4;
      const di = (width * y + x) * 4;
      out.data[di] = img.data[si];
      out.data[di + 1] = img.data[si + 1];
      out.data[di + 2] = img.data[si + 2];
      out.data[di + 3] = img.data[si + 3];
    }
  }
  return out;
}

function meanRgb(img, box) {
  const x0 = Math.max(0, box.x);
  const y0 = Math.max(0, box.y);
  const x1 = Math.min(img.width, box.x + box.width);
  const y1 = Math.min(img.height, box.y + box.height);
  let r = 0,
    g = 0,
    b = 0,
    n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (img.width * y + x) * 4;
      r += img.data[i];
      g += img.data[i + 1];
      b += img.data[i + 2];
      n += 1;
    }
  }
  if (!n) return [0, 0, 0];
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}

function classifySwatch([r, g, b]) {
  if (r > 180 && g < 80 && b < 80) return "red";
  if (b > 180 && r < 80 && g < 80) return "blue";
  if (r > 220 && g > 220 && b > 220) return "white";
  return "other(" + r + "," + g + "," + b + ")";
}

if (verifyOnly) {
  if (!fs.existsSync(animManifestPath)) {
    console.error("frames --verify: fixtures/visual/animations.json does not exist.");
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(animManifestPath, "utf8"));
  const entries = Object.entries(manifest.cells || {});
  if (!entries.length) {
    console.error("frames --verify: no recorded animation cells in animations.json.");
    process.exit(1);
  }
  for (const [key, entry] of entries) {
    if (!Array.isArray(entry.keyframes) || entry.keyframes.length < 2) {
      console.error("frames --verify: " + key + " must have at least 2 keyframes.");
      process.exit(1);
    }
    const imgs = entry.keyframes.map((rel) => {
      const abs = path.join(root, "fixtures/visual", rel);
      if (!fs.existsSync(abs)) {
        console.error("frames --verify: missing keyframe file " + rel);
        process.exit(1);
      }
      return lib.readPlain(abs);
    });
    const d = frameDiff(imgs[0], imgs[imgs.length - 1]);
    if (entry.animated && d.diffPixels === 0) {
      console.error("frames --verify: animated cell " + key + " has identical start/end keyframes.");
      process.exit(1);
    }
  }
  console.log(
    "Verified " + entries.length + " animation visual baselines in fixtures/visual/animations.json.",
  );
  process.exit(0);
}

const automator = require("miniprogram-automator");
const mode = String(option("mode", "animation"));
const appidOption = option("appid", process.env.APPID || null);
const appid =
  appidOption && appidOption !== true
    ? String(appidOption)
    : fs.existsSync(path.join(root, ".scratch/appid"))
      ? fs.readFileSync(path.join(root, ".scratch/appid"), "utf8").trim()
      : "";
if (!appid) {
  console.error("Pass --appid (or set APPID / .scratch/appid).");
  process.exit(2);
}
const cliPath = option("cli", "/Applications/wechatwebdevtools.app/Contents/MacOS/cli");
const libVersion = String(option("lib", "3.7.12"));
const frameCount = Number(option("frames", mode === "group-set-data" ? 8 : 6));
const intervalMs = Number(option("interval", mode === "group-set-data" ? 25 : 120));
const record = Boolean(option("record", false));
const outDir = path.resolve(
  String(option("out", path.join(root, ".scratch", "frames-" + mode + "-" + Date.now()))),
);
fs.mkdirSync(outDir, { recursive: true });

function prepareProject() {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "mp-frames-"));
  fs.cpSync(root, project, {
    recursive: true,
    filter: (source) => !/[\\/](\.git|node_modules|\.scratch)$/.test(source),
  });
  const configPath = path.join(project, "project.config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const setting = { ...config.setting, urlCheck: false };
  fs.writeFileSync(
    configPath,
    JSON.stringify({ ...config, appid, libVersion, setting }, null, 2),
  );
  return project;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runAnimationMode(mp) {
  const cellArg = option("cells", "state.button.loading=true,state.progress.active=true");
  const keys = String(cellArg)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const report = {
    mode: "animation",
    sdk: libVersion,
    generatedAt: new Date().toISOString(),
    framesPerCell: frameCount,
    intervalMs,
    cells: {},
  };

  for (const key of keys) {
    if (!cells[key]) throw new Error("Unknown visual cell: " + key);
    const query = "cell=" + cells[key].cell;
    const page = await mp.reLaunch("/pages/gallery/index?" + query);
    // For active progress animations, start capturing soon after mount so the fill motion is caught.
    await page.waitFor(key.includes("progress.active") ? 120 : 400);
    const box = await (await page.$(".stage")).size();
    const stageHeight = Math.round(box.height);

    const normalized = [];
    for (let i = 0; i < frameCount; i++) {
      const rawPath = path.join(outDir, key + ".raw-" + i + ".png");
      fs.writeFileSync(rawPath, Buffer.from(await mp.screenshot(), "base64"));
      const norm = lib.normalize(rawPath, stageHeight);
      const normPath = path.join(outDir, key + ".frame-" + i + ".png");
      lib.write(normPath, norm);
      normalized.push({ index: i, path: normPath, image: norm });
      if (i < frameCount - 1) await sleep(intervalMs);
    }

    const consecutiveDiffs = [];
    let maxConsecutiveDiffPixels = 0;
    let bestPair = [0, normalized.length - 1];
    let bestPairPixels = -1;
    for (let i = 0; i < normalized.length - 1; i++) {
      const d = frameDiff(normalized[i].image, normalized[i + 1].image);
      consecutiveDiffs.push({
        from: i,
        to: i + 1,
        diffPixels: d.diffPixels,
        diffRatio: d.diffRatio,
      });
      if (d.diffPixels > maxConsecutiveDiffPixels) maxConsecutiveDiffPixels = d.diffPixels;
    }
    for (let i = 0; i < normalized.length; i++) {
      for (let j = i + 1; j < normalized.length; j++) {
        const d = frameDiff(normalized[i].image, normalized[j].image);
        if (d.diffPixels > bestPairPixels) {
          bestPairPixels = d.diffPixels;
          bestPair = [i, j];
        }
      }
    }

    const animated = bestPairPixels > 0;
    const cellEntry = {
      cell: cells[key].cell,
      stageHeight,
      animated,
      maxConsecutiveDiffPixels,
      maxPairDiffPixels: bestPairPixels,
      keyframePair: bestPair,
      consecutiveDiffs,
    };
    report.cells[key] = cellEntry;
    console.log(
      "frames (animation) " +
        key +
        ": animated=" +
        animated +
        " maxPairDiffPixels=" +
        bestPairPixels +
        " pair=" +
        JSON.stringify(bestPair),
    );

    if (record) {
      const animDir = path.join(root, "fixtures/visual/animations");
      fs.mkdirSync(animDir, { recursive: true });
      const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, "_");
      const k0 = "animations/" + safeKey + ".k0.png";
      const k1 = "animations/" + safeKey + ".k1.png";
      lib.write(path.join(root, "fixtures/visual", k0), normalized[bestPair[0]].image);
      lib.write(path.join(root, "fixtures/visual", k1), normalized[bestPair[1]].image);
      cellEntry.keyframes = [k0, k1];
    }
  }

  fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 2) + "\n");
  if (record) {
    const existing = fs.existsSync(animManifestPath)
      ? JSON.parse(fs.readFileSync(animManifestPath, "utf8"))
      : { sdk: libVersion, cells: {} };
    const merged = {
      sdk: libVersion,
      recordedAt: new Date().toISOString().slice(0, 10),
      tool: "tools/visual/frames.cjs",
      cells: { ...(existing.cells || {}) },
    };
    for (const [key, entry] of Object.entries(report.cells)) {
      merged.cells[key] = {
        cell: entry.cell,
        stageHeight: entry.stageHeight,
        animated: entry.animated,
        maxPairDiffPixels: entry.maxPairDiffPixels,
        keyframes: entry.keyframes,
      };
    }
    fs.writeFileSync(animManifestPath, JSON.stringify(merged, null, 2) + "\n");
    console.log("Recorded animation baselines -> " + animManifestPath);
  }
}

async function runGroupSetDataMode(mp) {
  const page = await mp.reLaunch("/pages/suite/index");
  await page.waitFor(800);
  await page.setData({ groupMounted: true });
  await page.waitFor(400);

  async function captureSequence(label, methodName, firstVal, secondVal) {
    await mp.evaluate(() => {
      const p = getCurrentPages().slice(-1)[0];
      const probe = p.selectComponent("#group-probe");
      probe.setData({ value: 0 });
    });
    await sleep(200);

    // Schedule the update on a short timer so evaluate() returns immediately and
    // mp.screenshot() runs concurrently while the logic thread is between the two setData calls.
    await mp.evaluate(
      (m, a, b) => {
        const p = getCurrentPages().slice(-1)[0];
        const probe = p.selectComponent("#group-probe");
        setTimeout(() => probe[m](a, b, 700), 80);
      },
      methodName,
      firstVal,
      secondVal,
    );

    const frames = [];
    for (let i = 0; i < frameCount; i++) {
      const buf = Buffer.from(await mp.screenshot(), "base64");
      const file = path.join(outDir, label + ".frame-" + i + ".png");
      fs.writeFileSync(file, buf);
      const img = PNG.sync.read(buf);
      // Sample the center of the full-viewport swatch.
      const rgb = meanRgb(img, {
        x: Math.round(img.width * 0.4),
        y: Math.round(img.height * 0.4),
        width: Math.max(20, Math.round(img.width * 0.2)),
        height: Math.max(20, Math.round(img.height * 0.2)),
      });
      frames.push({ index: i, rgb, color: classifySwatch(rgb) });
      if (i < frameCount - 1) await sleep(intervalMs);
    }
    return frames;
  }

  const separate = await captureSequence("separate", "separateSlow", 1, 2);
  const grouped = await captureSequence("grouped", "groupedSlow", 3, 4);
  await page.setData({ groupMounted: false });

  const separateSawIntermediate = separate.some((f) => f.color === "red");
  const groupedSawIntermediate = grouped.some((f) => f.color === "red");
  const report = {
    mode: "group-set-data",
    sdk: libVersion,
    generatedAt: new Date().toISOString(),
    framesPerSequence: frameCount,
    intervalMs,
    separateSawIntermediate,
    groupedSawIntermediate,
    separate,
    grouped,
  };
  fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(
    "frames (group-set-data): separateSawIntermediate=" +
      separateSawIntermediate +
      " groupedSawIntermediate=" +
      groupedSawIntermediate,
  );
  console.log("  separate colors:", separate.map((f) => f.color).join(" -> "));
  console.log("  grouped  colors:", grouped.map((f) => f.color).join(" -> "));
}

(async () => {
  const project = prepareProject();
  let mp = null;
  try {
    mp = await automator.launch({ cliPath, projectPath: project, timeout: 120000 });
    if (mode === "animation") await runAnimationMode(mp);
    else if (mode === "group-set-data") await runGroupSetDataMode(mp);
    else throw new Error("Unknown --mode " + mode + " (use animation or group-set-data)");
  } finally {
    if (mp) await mp.close().catch(() => {});
    fs.rmSync(project, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error("frames failed:", error.message || error);
  process.exit(1);
});
