import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const port = Number(process.env.PORT || 8123);
const host = process.env.HOST || "127.0.0.1";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sampleVideo = fs.readFileSync(path.join(__dirname, "..", "fixtures", "sample.mp4"));
const largePayload = Buffer.alloc(524288);
for (let i = 0; i < largePayload.length; i += 1) {
  largePayload[i] = (i * 31 + 7) & 0xff;
}

http
  .createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Access-Control-Allow-Headers", "*");
    response.setHeader("Cache-Control", "no-store");
    if (request.method === "OPTIONS") return response.writeHead(204).end();
    if (["/echo", "/upload", "/mirror"].includes(url.pathname)) {
      const parts = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 65536) return response.writeHead(413).end();
        parts.push(chunk);
      }
      const body = Buffer.concat(parts);
      if (url.pathname === "/mirror")
        return response.writeHead(200, { "Content-Type": "application/octet-stream" }).end(body);
      response.writeHead(200, { "Content-Type": "application/json" });
      if (url.pathname === "/upload") {
        const text = body.toString();
        return response.end(
          JSON.stringify({
            file: text.includes('name="asset"') && text.includes("suite-file-contents"),
            field: text.includes('name="batch"') && text.includes("citrus"),
          }),
        );
      }
      return response.end(
        JSON.stringify({
          method: request.method,
          query: url.searchParams.get("q"),
          body: Buffer.concat(parts).toString(),
        }),
      );
    }
    if (url.pathname === "/upload-meta") {
      // consumes a body of any size (unlike the 64KB-capped /upload) so
      // uploadFile can drive onProgressUpdate with a large fixture file, and echoes
      // the request metadata the upload cases assert on server-side. ?throttle=N holds
      // each received chunk for N ms so a localhost upload stays in flight long enough
      // for onProgressUpdate to tick several times.
      const throttleMs = Number(url.searchParams.get("throttle")) || 0;
      const parts = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 8 * 1024 * 1024) return response.writeHead(413).end();
        parts.push(chunk);
        if (throttleMs) await new Promise((resolve) => setTimeout(resolve, throttleMs));
      }
      // latin1 keeps the multipart body (which contains raw file bytes) 1:1 decodable.
      const text = Buffer.concat(parts).toString("latin1");
      const fieldNames = [];
      for (const match of text.matchAll(/name="([^"]*)"/g)) fieldNames.push(match[1]);
      return response.writeHead(200, { "Content-Type": "application/json" }).end(
        JSON.stringify({
          size,
          uploadHeader: request.headers["x-suite-upload"] || null,
          contentType: request.headers["content-type"] || "",
          referer: request.headers.referer || "",
          fieldNames,
        }),
      );
    }
    if (url.pathname === "/plain")
      return response.writeHead(200, { "Content-Type": "text/plain" }).end("raw text");
    if (url.pathname === "/font.ttf") {
      const font = fs.readFileSync(path.join(__dirname, "..", "fixtures", "fonts", "ionicons.ttf"));
      response.writeHead(200, { "Content-Type": "font/ttf", "Content-Length": String(font.length) });
      return response.end(font);
    }
    if (url.pathname === "/headers") {
      // Reflects every received request header (Node lowercases names) so the header
      // merge/case-insensitivity cases can assert what actually reached the wire.
      const received = {};
      for (const [name, value] of Object.entries(request.headers)) received[name] = value;
      response.writeHead(200, { "Content-Type": "application/json" });
      return response.end(JSON.stringify({ received }));
    }
    if (url.pathname === "/delayed") {
      const rawMs = Number(url.searchParams.get("ms"));
      const waitMs = Number.isFinite(rawMs) ? Math.min(10000, Math.max(0, rawMs)) : 1500;
      const body = url.searchParams.get("tag") || "done";
      const timer = setTimeout(() => {
        if (!response.writableEnded) {
          response.writeHead(200, { "Content-Type": "text/plain" }).end(body);
        }
      }, waitMs);
      response.on("close", () => clearTimeout(timer));
      return;
    }
    response.setHeader("Access-Control-Expose-Headers", "X-Suite-Color, Location");
    response.setHeader("X-Suite-Color", "violet");
    if (url.pathname === "/redirect")
      return response.writeHead(302, { Location: "/plain" }).end();
    if (url.pathname === "/redirect-hop1")
      return response.writeHead(302, { Location: "/redirect-hop2" }).end();
    if (url.pathname === "/redirect-hop2")
      return response.writeHead(302, { Location: "/plain" }).end();
    if (url.pathname === "/large")
      return response
        .writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Length": String(largePayload.length),
        })
        .end(largePayload);
    if (url.pathname === "/chunked") {
      response.writeHead(200, {
        "Content-Type": "text/plain",
        "Transfer-Encoding": "chunked",
      });
      response.flushHeaders();
      response.write("chunk-1|");
      const timers = [];
      timers.push(
        setTimeout(() => {
          if (!response.writableEnded) response.write("chunk-2|");
        }, 60),
      );
      timers.push(
        setTimeout(() => {
          if (!response.writableEnded) response.end("chunk-3");
        }, 120),
      );
      response.on("close", () => {
        for (const timer of timers) clearTimeout(timer);
      });
      return;
    }
    if (url.pathname === "/video.mp4") {
      const range = request.headers.range;
      if (range && range.startsWith("bytes=")) {
        const [startStr, endStr] = range.slice(6).split("-");
        const start = Number(startStr) || 0;
        const end = endStr ? Math.min(Number(endStr), sampleVideo.length - 1) : sampleVideo.length - 1;
        const slice = sampleVideo.subarray(start, end + 1);
        return response
          .writeHead(206, {
            "Content-Type": "video/mp4",
            "Accept-Ranges": "bytes",
            "Content-Range": `bytes ${start}-${end}/${sampleVideo.length}`,
            "Content-Length": String(slice.length),
          })
          .end(slice);
      }
      return response
        .writeHead(200, {
          "Content-Type": "video/mp4",
          "Accept-Ranges": "bytes",
          "Content-Length": String(sampleVideo.length),
        })
        .end(sampleVideo);
    }
    if (url.pathname === "/bytes")
      return response
        .writeHead(200, { "Content-Type": "application/octet-stream" })
        .end(Buffer.from([0, 255, 13]));
    response.writeHead(404).end("missing");
  })
  .listen(port, host, () => console.log("HTTP fixture listening on " + host + ":" + port));
