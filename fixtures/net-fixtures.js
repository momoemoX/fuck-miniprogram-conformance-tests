// Case-input constants for the network long-tail case files (C05).
//
// This file is the mutation surface for tools/gates/mutations/<case-id>.json: each
// mutation flips exactly one constant here so the affected case feeds the API a
// different input than the documented/measured baseline. Expected literals inside
// the case files stay fixed on purpose, so flipping a constant changes the fixture
// input without touching the case's own assertions.
//
// Sections are grouped by owning case file.
module.exports = {
  // ---- cases/http-errors.js — wx.request failure paths -----------------
  // An unresolvable .local hostname: standard system HTTP proxy bypass lists include
  // *.local, so the lookup fails directly in DNS instead of returning a proxy 502 success.
  dnsFailUrl: "http://nonexistent.suite-host.local/",
  // Port 9 (discard): no listener exists on the loopback interface, so the TCP
  // connection is refused immediately.
  connRefusedUrl: "http://127.0.0.1:9/",
  // Server delay (ms) served by the /delayed fixture; the request-level timeout
  // below must fire well before the response arrives.
  errorTimeoutPath: "/delayed?ms=800",
  errorTimeoutMs: 100,
  // Not a valid absolute URL; wx.request must reject it before any network I/O.
  invalidUrl: "notaurl",

  // ---- cases/upload-advanced.js — UploadTask surface -------------------
  // The /upload-meta fixture endpoint (see tools/http-fixture.mjs) consumes a body
  // of any size and echoes request metadata, so a 512KB file drives onProgressUpdate.
  uploadProgressPath: "/upload-meta?throttle=25",
  uploadWriteFileBytes: 524288,
  uploadExpectedFileBytes: 524288,
  // Metadata upload: custom header entry (cannot be Referer per the contract) and a
  // formData entry, both echoed back by /upload-meta for server-side verification.
  uploadMetaPath: "/upload-meta",
  uploadHeaderName: "x-suite-upload",
  uploadHeaderValue: "olive",
  uploadFileFieldName: "asset",
  uploadFormField: "suiteBatch",
  uploadFormValue: "citrus",
  // Abort: upload to the slow /delayed endpoint and abort while it is in flight.
  uploadAbortPath: "/delayed?ms=2000",
  uploadAbortAfterMs: 150,

  // ---- cases/download-advanced.js — DownloadTask surface ---------------
  // Content source for the user-file-path download: /bytes serves the exact
  // 3-byte body [0, 255, 13].
  downloadSourcePath: "/bytes",
  // Progress stream source: /large serves 524288 pattern bytes with an explicit
  // Content-Length header.
  downloadProgressPath: "/large",
  downloadExpectedBytes: 524288,
  // Header event source: /bytes also carries the X-Suite-Color response header
  // (exposed via Access-Control-Expose-Headers). /plain does NOT carry it, which
  // is what the mutation exploits.
  downloadHeadersPath: "/bytes",
  // HTTP error status source: the fixture fallthrough answers 404 with body "missing".
  downloadMissingPath: "/missing",

  // ---- cases/socket-advanced.js — SocketTask surface -------------------
  // Two concurrent echo connections must each deliver their own payload
  // (documented constraint: up to 5 WebSocket connections may coexist).
  socketEchoPayloadA: "suite-socket-alpha",
  socketEchoPayloadB: "suite-socket-beta",
  // Client-initiated close: SocketTask.close({code, reason}). The echo server
  // (ws) echoes the close frame's code and reason back, which is what onClose
  // reports; code must be 1000 or 3000-4999 per the documented constraint.
  socketCloseCode: 1000,
  socketCloseReason: "suite-done",
  // Server-driven close: sending this text to tools/socket/echo.cjs makes the
  // SERVER close the link with the code/reason embedded in the request string.
  socketServerCloseRequest: "suite-close:3001:server-closing",
  // Late send: after a full echo roundtrip plus close, sending must fail; the
  // echoed payload is compared against the literal below before closing.
  socketLateSendPayload: "suite-socket-late",
  // Port 9 (discard) has no listener on loopback; connectSocket must surface onError.
  socketUnreachableUrl: "ws://127.0.0.1:9",
};
