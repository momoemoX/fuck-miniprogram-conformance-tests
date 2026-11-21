// Checks every documentation link recorded in fixtures/spec-matrix.json.
//
//   node tools/gates/check-sources.cjs [--json <out>]
//
// Every clause source must answer HTTP 200 (after redirects). The WeChat documentation
// site serves gzip/brotli content; status judgement is unaffected by the encoding and
// undici decompresses transparently. Results are printed per URL and a summary line;
// the process exits non-zero when any URL does not reach 200.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const matrixPath = path.join(root, "fixtures/spec-matrix.json");
const outPath = (() => {
  const index = process.argv.indexOf("--json");
  if (index === -1) return null;
  return path.resolve(process.argv[index + 1]);
})();

const TIMEOUT_MS = 20000;
const CONCURRENCY = 8;
const RETRIES = 2;

const matrix = JSON.parse(fs.readFileSync(matrixPath, "utf8"));
const clausesByUrl = new Map();
for (const domain of matrix.domains) {
  for (const clause of domain.clauses) {
    for (const url of clause.sources || []) {
      if (!clausesByUrl.has(url)) clausesByUrl.set(url, []);
      clausesByUrl.get(url).push(clause.id);
    }
  }
}
const urls = [...clausesByUrl.keys()];
if (!urls.length) {
  console.error("check-sources: no sources recorded in " + matrixPath);
  process.exit(1);
}

async function fetchStatus(url) {
  for (let attempt = 1; attempt <= RETRIES + 1; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal, redirect: "follow" });
      // Drain the (compressed) body so the connection is released; only the status matters.
      await response.arrayBuffer();
      return response.status;
    } catch (error) {
      if (attempt > RETRIES) return "error: " + (error && error.message ? error.message : error);
    } finally {
      clearTimeout(timer);
    }
  }
}

async function main() {
  const results = new Map();
  let cursor = 0;
  async function worker() {
    while (cursor < urls.length) {
      const url = urls[cursor];
      cursor += 1;
      results.set(url, await fetchStatus(url));
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker));

  const bad = [];
  for (const url of urls) {
    const status = results.get(url);
    if (status !== 200) {
      bad.push({ url, status, clauses: clausesByUrl.get(url) });
      console.error("check-sources: " + status + " " + url + " (clauses: " + clausesByUrl.get(url).join(", ") + ")");
    } else {
      console.log("check-sources: 200 " + url);
    }
  }
  const summary =
    "check-sources: " + (urls.length - bad.length) + "/" + urls.length + " sources returned HTTP 200";
  console.log(summary);
  if (outPath) fs.writeFileSync(outPath, JSON.stringify({ summary: summary, bad }, null, 2) + "\n");
  process.exit(bad.length ? 1 : 0);
}

main().catch((error) => {
  console.error("check-sources: " + (error && error.stack ? error.stack : error));
  process.exit(1);
});
