// Negative controls for research/quality/visual-raster-tolerance.json.
//
//   node tools/visual/tolerance-controls.cjs
//
// Every reference that opts into a rasterisation tolerance must still fail against a
// deliberately broken version of itself. The controls are mutations of the committed
// reference, so they run offline and do not depend on any implementation's screenshots:
//  - blank: an all-white stage;
//  - ring erased: the outer 1px ring of the drawn box painted white (a missing border);
//  - recoloured: the dominant chromatic fill replaced by a clearly different hue;
//  - shifted: the drawn content moved 3px right and down (a real misalignment, not a
//    sub-pixel resampling offset).
// A tolerance that turns a control from failing into passing is too wide and must be
// tightened or removed. A control that already passes against the strict comparison is
// reported but not treated as a tolerance problem: the reference itself cannot see that
// defect, and widening a tolerance is not what hides it.
const fs = require("fs");
const path = require("path");
const lib = require("./lib.cjs");

const dir = path.resolve(__dirname, "../../fixtures/visual");
const { references: manifest, scale } = JSON.parse(
  fs.readFileSync(path.join(dir, "manifest.json"), "utf8"),
);
const manifestInfo = { stageWidth: 375, scale: Number(scale) || 1 };
const drift = lib.loadDrift();
const tolerance = lib.loadTolerance();

function drawnBox(image) {
  let l = Infinity,
    t = Infinity,
    r = -1,
    b = -1;
  for (let y = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++) {
      const i = (image.width * y + x) * 4;
      if (image.data[i] < 253 || image.data[i + 1] < 253 || image.data[i + 2] < 253) {
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
        if (y > b) b = y;
      }
    }
  return r < 0 ? null : { l, t, r, b };
}

const clone = (image) => ({
  width: image.width,
  height: image.height,
  data: Buffer.from(image.data),
});

function blank(image) {
  const out = clone(image);
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = out.data[i + 1] = out.data[i + 2] = 255;
    out.data[i + 3] = 255;
  }
  return out;
}

function eraseRing(image) {
  const out = clone(image);
  const box = drawnBox(image);
  if (!box) return out;
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      if (x > box.l + 1 && x < box.r - 1 && y > box.t + 1 && y < box.b - 1) continue;
      const i = (out.width * y + x) * 4;
      out.data[i] = out.data[i + 1] = out.data[i + 2] = 255;
    }
  return out;
}

function recolour(image) {
  const out = clone(image);
  const bins = new Map();
  for (let i = 0; i < out.data.length; i += 4) {
    const [r, g, b] = [out.data[i], out.data[i + 1], out.data[i + 2]];
    if (Math.max(r, g, b) - Math.min(r, g, b) < 48) continue;
    const key = `${r},${g},${b}`;
    bins.set(key, (bins.get(key) || 0) + 1);
  }
  if (!bins.size) return null;
  const [key] = [...bins].sort((a, b) => b[1] - a[1])[0];
  const [r, g, b] = key.split(",").map(Number);
  // A hue far away from the original: swap the dominant channel for the weakest one.
  const replacement = [b, r, g];
  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i] === r && out.data[i + 1] === g && out.data[i + 2] === b) {
      out.data[i] = replacement[0];
      out.data[i + 1] = replacement[1];
      out.data[i + 2] = replacement[2];
    }
  }
  return out;
}

function shift(image) {
  const out = blank(image);
  for (let y = 0; y < image.height - 3; y++)
    for (let x = 0; x < image.width - 3; x++) {
      const from = (image.width * y + x) * 4;
      const to = (out.width * (y + 3) + (x + 3)) * 4;
      out.data[to] = image.data[from];
      out.data[to + 1] = image.data[from + 1];
      out.data[to + 2] = image.data[from + 2];
      out.data[to + 3] = 255;
    }
  return out;
}

const errors = [];
const weak = [];
let checked = 0;
for (const [key, entry] of Object.entries(manifest)) {
  const tol = tolerance.get(key);
  if (!tol) continue;
  const file = path.join(dir, key + ".png");
  if (!fs.existsSync(file)) continue;
  const ref = lib.readReference(file, manifestInfo);
  const controls = [
    ["blank", blank(ref)],
    ["ring erased", eraseRing(ref)],
    ["shifted 3px", shift(ref)],
  ];
  const recoloured = recolour(ref);
  if (recoloured) controls.push(["recoloured", recoloured]);
  for (const [label, candidate] of controls) {
    checked++;
    const strict = lib.evaluate(ref, candidate, entry, drift.get(key));
    const relaxed = lib.evaluate(ref, candidate, entry, drift.get(key), tol);
    if (relaxed.passed && !strict.passed) {
      errors.push(
        `${key}: tolerance lets a ${label} candidate through (${JSON.stringify(tol)})`,
      );
    } else if (strict.passed) {
      weak.push(`${key}: a ${label} candidate already passes without any tolerance`);
    }
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(
  `Verified ${checked} negative controls across ${tolerance.size} tolerant references.` +
    (weak.length ? `\nReferences that cannot see a control even strictly:\n  ${weak.join("\n  ")}` : ''),
);
