// Upscale the committed visual references locally and sharpen them.
//
//   node tools/visual/upscale-references.cjs [--scale 2] [--amount 0.6] [--radius 1.2] [--dry]
//
// The references are 375px-wide simulator captures, so they look soft and small. This
// rewrites each PNG at `scale` times the size (Catmull-Rom resample + unsharp mask) and
// records `scale` in fixtures/visual/manifest.json. lib.readReference() downsamples them
// back to the stage width before any comparison, so the measured behaviour, the manifest
// heights and every gate stay exactly as they were.
const fs = require("fs");
const path = require("path");
const { PNG } = require(require.resolve("pngjs", { paths: [__dirname] }));

const dir = path.resolve(__dirname, "../../fixtures/visual");
const manifestFile = path.join(dir, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value === undefined ? fallback : value;
}

const scale = Number(option("scale", 2));
const amount = Number(option("amount", 0.6));
const radius = Number(option("radius", 1.2));
const dry = process.argv.includes("--dry");
if (!Number.isInteger(scale) || scale < 1) throw new Error("--scale must be a positive integer");

function cubic(t) {
  // Catmull-Rom
  const a = -0.5 * t * t * t + t * t - 0.5 * t;
  const b = 1.5 * t * t * t - 2.5 * t * t + 1;
  const c = -1.5 * t * t * t + 2 * t * t + 0.5 * t;
  const d = 0.5 * t * t * t - 0.5 * t * t;
  return [a, b, c, d];
}

function resample(image, factor) {
  const width = image.width * factor;
  const height = image.height * factor;
  const out = new PNG({ width, height });
  const sample = (x, y, channel) => {
    const cx = Math.min(image.width - 1, Math.max(0, x));
    const cy = Math.min(image.height - 1, Math.max(0, y));
    return image.data[(image.width * cy + cx) * 4 + channel];
  };
  for (let y = 0; y < height; y++) {
    const sy = (y + 0.5) / factor - 0.5;
    const y0 = Math.floor(sy);
    const wy = cubic(sy - y0);
    for (let x = 0; x < width; x++) {
      const sx = (x + 0.5) / factor - 0.5;
      const x0 = Math.floor(sx);
      const wx = cubic(sx - x0);
      const i = (width * y + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        let value = 0;
        for (let dy = -1; dy <= 2; dy++) {
          let rowValue = 0;
          for (let dx = -1; dx <= 2; dx++) rowValue += wx[dx + 1] * sample(x0 + dx, y0 + dy, channel);
          value += wy[dy + 1] * rowValue;
        }
        out.data[i + channel] = Math.max(0, Math.min(255, Math.round(value)));
      }
    }
  }
  return out;
}

function blur(image, r) {
  const { width, height } = image;
  const out = new PNG({ width, height });
  const kernel = [];
  let sum = 0;
  const radius = Math.max(1, Math.ceil(r * 2));
  for (let d = -radius; d <= radius; d++) {
    const weight = Math.exp(-(d * d) / (2 * r * r));
    kernel.push(weight);
    sum += weight;
  }
  const at = (x, y, c) => {
    const cx = Math.min(width - 1, Math.max(0, x));
    const cy = Math.min(height - 1, Math.max(0, y));
    return image.data[(width * cy + cx) * 4 + c];
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (width * y + x) * 4;
      for (let c = 0; c < 3; c++) {
        let value = 0;
        for (let d = -radius; d <= radius; d++) value += kernel[d + radius] * at(x + d, y, c);
        out.data[i + c] = Math.round(value / sum);
      }
      out.data[i + 3] = image.data[i + 3];
    }
  return out;
}

function sharpen(image, amount, r) {
  const soft = blur(image, r);
  const out = new PNG({ width: image.width, height: image.height });
  for (let i = 0; i < image.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const value = image.data[i + c] + amount * (image.data[i + c] - soft.data[i + c]);
      out.data[i + c] = Math.max(0, Math.min(255, Math.round(value)));
    }
    out.data[i + 3] = image.data[i + 3];
  }
  return out;
}

let changed = 0;
for (const key of Object.keys(manifest.references)) {
  const file = path.join(dir, key + ".png");
  if (!fs.existsSync(file)) continue;
  const image = PNG.sync.read(fs.readFileSync(file));
  if (image.width === manifest.stageWidth * scale) continue;
  const big = sharpen(resample(image, scale), amount, radius);
  if (!dry) fs.writeFileSync(file, PNG.sync.write(big));
  changed++;
  if (changed <= 3) console.log(`${key}: ${image.width}x${image.height} → ${big.width}x${big.height}`);
}

if (!dry) {
  manifest.scale = scale;
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
}
console.log(`${dry ? "would rewrite" : "rewrote"} ${changed} references at ${scale}x`);
