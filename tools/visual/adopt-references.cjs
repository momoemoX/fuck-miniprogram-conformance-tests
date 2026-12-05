// Adopt candidate screenshots as committed references.
//
//   node tools/visual/adopt-references.cjs --candidate <shots> --report <compare.json> [--scale 2] [--keys a,b]
//
// Every key that PASSes in the report (or is listed with --keys) is normalised with the same
// stage crop the comparator uses and written to fixtures/visual/<key>.png at `scale` pixels
// per CSS pixel. manifest.scale records the stored resolution; lib.readReference() downsamples
// back to the stage width before any comparison.
const fs = require("fs");
const path = require("path");
const lib = require("./lib.cjs");

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index === -1) return fallback;
  return process.argv[index + 1];
}

const dir = path.resolve(__dirname, "../../fixtures/visual");
const manifestFile = path.join(dir, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
const candidate = path.resolve(option("candidate", ""));
const scale = Number(option("scale", 2));
const keysOption = option("keys", null);
const report = option("report", null);

if (!candidate || (!keysOption && !report)) {
  console.error("usage: --candidate <shots> (--report <compare.json> | --keys a,b) [--scale 2]");
  process.exit(2);
}

const keys = keysOption
  ? keysOption.split(",").map((key) => key.trim()).filter(Boolean)
  : JSON.parse(fs.readFileSync(path.resolve(report), "utf8"))
      .results.filter((result) => result.status === "PASS")
      .map((result) => result.id.replace(/^visual\./, ""));

let written = 0;
const skipped = [];
for (const key of keys) {
  const entry = manifest.references[key];
  const shot = path.join(candidate, key + ".png");
  if (!entry || !fs.existsSync(shot)) {
    skipped.push(key);
    continue;
  }
  const image = lib.normalize(shot, entry.height, scale);
  lib.write(path.join(dir, key + ".png"), image);
  written++;
}

manifest.scale = scale;
fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
console.log(`adopted ${written} references at ${scale}x` + (skipped.length ? `, skipped ${skipped.join(", ")}` : ""));
