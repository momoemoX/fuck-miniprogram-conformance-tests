// Verifies research/quality/visual-reference-drift.json against the committed references.
//
//   node tools/visual/reference-drift.cjs
//
// Fails when a reference listed as drifted no longer carries the recorded colour (it was
// re-recorded, so the ledger entry is stale) or when a reference outside the ledger carries
// it (a new drift the ledger does not account for). The ledger is what keeps the widened
// palette tolerance in lib.cjs honest: PALETTE_RADIUS absorbs a known recording drift, and
// this check pins exactly which references that drift covers.
const fs = require("fs");
const path = require("path");
const lib = require("./lib.cjs");

const dir = path.resolve(__dirname, "../../fixtures/visual");
const ledgerFile = path.resolve(
  __dirname,
  "../../research/quality/visual-reference-drift.json",
);
const { references: manifest, scale } = JSON.parse(
  fs.readFileSync(path.join(dir, "manifest.json"), "utf8"),
);
const manifestInfo = { stageWidth: 375, scale: Number(scale) || 1 };
const ledger = JSON.parse(fs.readFileSync(ledgerFile, "utf8"));

// Mirrors the palette rule in lib.cjs: a required colour covers at least 12 pixels.
const MIN_PIXELS = 12;

function countColor(image, [r, g, b]) {
  let count = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] < 128) continue;
    if (image.data[i] === r && image.data[i + 1] === g && image.data[i + 2] === b)
      count++;
  }
  return count;
}

const hexToRgb = (hex) =>
  [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));

const errors = [];
for (const entry of ledger.entries) {
  const colours = (Array.isArray(entry.recorded) ? entry.recorded : [entry.recorded]).map(
    hexToRgb,
  );
  const listed = new Set(entry.references);
  for (const key of Object.keys(manifest)) {
    const file = path.join(dir, key + ".png");
    if (!fs.existsSync(file)) continue;
    const image = lib.readReference(file, manifestInfo);
    const count = Math.max(...colours.map((rgb) => countColor(image, rgb)));
    const names = (Array.isArray(entry.recorded) ? entry.recorded : [entry.recorded]).join(
      " / ",
    );
    if (listed.has(key) && count < MIN_PIXELS) {
      errors.push(
        `${key}: listed as drifted but ${names} covers only ${count}px — re-recorded? update the ledger`,
      );
    }
    if (!listed.has(key) && count >= MIN_PIXELS) {
      errors.push(
        `${key}: carries ${names} (${count}px) but is not listed in ${path.basename(ledgerFile)}`,
      );
    }
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(
  `Verified ${ledger.entries.length} drift entries against ${Object.keys(manifest).length} references.`,
);
