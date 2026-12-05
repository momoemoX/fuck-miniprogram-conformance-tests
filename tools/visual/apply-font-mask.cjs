// Apply the record.cjs font-mask treatment to already-committed references.
//
//   node tools/visual/apply-font-mask.cjs --primary <dir> --repeat <dir> --serif <dir> --keys a,b,c
//
// record.cjs rebuilds fixtures/visual from scratch, so it cannot be pointed at a subset.
// This applies the same maths to the named keys only: pixels that change under the serif
// capture are stored transparent, and the entry's tolerance / blocks / palette / glyphBox
// are recomputed from the reference's own repeat and serif captures.
const fs = require("fs");
const path = require("path");
const lib = require("./lib.cjs");
const cells = require("../../fixtures/visual-cells");

const UNSTABLE = 0.25;
const FLOOR = 0.03;

function option(name) {
  const index = process.argv.indexOf("--" + name);
  return index === -1 ? null : process.argv[index + 1];
}

const primary = option("primary");
const repeat = option("repeat");
const serifDir = option("serif");
const keys = (option("keys") || "").split(",").map((key) => key.trim()).filter(Boolean);
if (!primary || !repeat || !serifDir || !keys.length) {
  console.error("usage: --primary <dir> --repeat <dir> --serif <dir> --keys a,b,c");
  process.exit(2);
}

const dir = path.resolve(__dirname, "../../fixtures/visual");
const manifestFile = path.join(dir, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
const scale = Number(manifest.scale) || 1;
const info = { stageWidth: manifest.stageWidth, scale };

const defaults = {};
for (const key of Object.keys(manifest.references)) {
  if (!key.startsWith("state.") && fs.existsSync(path.join(primary, key + ".png"))) {
    defaults[key] = lib.normalize(path.join(primary, key + ".png"), manifest.references[key].height, scale);
  }
}

for (const key of keys) {
  const entry = manifest.references[key];
  if (!entry) { console.log(`${key}: not a reference`); continue; }
  if (!cells[key] || !cells[key].text) { console.log(`${key}: not a text cell`); continue; }
  const reference = lib.normalize(path.join(primary, key + ".png"), entry.height, scale);
  const repeatImage = lib.normalize(path.join(repeat, key + ".png"), entry.height, scale);
  const serifImage = lib.normalize(path.join(serifDir, key + ".png"), entry.height, scale);
  const masked = lib.fontMask(reference, serifImage);
  const again = lib.compare(masked, repeatImage);
  const serif = lib.compare(masked, serifImage);
  const noise = again.ratio;
  if (noise > UNSTABLE) { console.log(`${key}: repeat captures differ by ${(noise * 100).toFixed(1)}%, left untouched`); continue; }
  const unmaskedFont = lib.compare(reference, serifImage).ratio;
  const unmaskedInk = lib.unmaskedDrawn(masked);
  const glyphs = lib.maskedCount(masked) === 0 || unmaskedInk === 0;
  const next = {
    ...entry,
    glyphs,
    tolerance: Number(Math.max(FLOOR, 2 * noise, 1.5 * serif.ratio).toFixed(4)),
    blocks: Math.max(again.blocks, serif.blocks),
    palette: again.missing.length === 0 && serif.missing.length === 0,
    noise: Number(noise.toFixed(4)),
    fontNoise: Number(unmaskedFont.toFixed(4)),
  };
  if (glyphs) {
    const refBox = lib.inkBox(reference);
    const repeatOff = lib.boxDiff(refBox, lib.inkBox(repeatImage));
    const serifOff = lib.boxDiff(refBox, lib.inkBox(serifImage));
    next.glyphBox = Math.max(lib.GLYPH_BOX, Number.isFinite(repeatOff) ? repeatOff : 0, Number.isFinite(serifOff) ? serifOff : 0);
  } else delete next.glyphBox;
  const blankCheck = lib.evaluate(masked, lib.blankImage(masked.width, masked.height), next);
  if (blankCheck.passed) { console.log(`${key}: indistinguishable from blank, left untouched`); continue; }
  const reason = lib.redundancy(key, reference, defaults);
  if (reason) { console.log(`${key}: ${reason}, left untouched`); continue; }
  lib.write(path.join(dir, key + ".png"), masked);
  manifest.references[key] = next;
  console.log(`${key}: masked ${lib.maskedCount(masked)}px, tolerance ${next.tolerance}, blocks ${next.blocks}, glyphs ${next.glyphs}`);
}

fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
