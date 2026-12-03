# Host-driven interactive conformance (Layer 3)

This layer tests Web-reproducible Mini Program UI with actual Chromium input. It complements Layer 1 (`cases/`, application-visible JS semantics) and Layer 2 (`fixtures/visual/`, static visual references). Hardware, accounts, payment and proprietary hosted services remain `excluded-platform`. Media/file/location/dialog/picker UI and scrolling are `interactive-e2e`: they stay in the usage denominator even before a host passes them.

`cases/a.json` through `d.json` are executable Given/When/Then requirements, mapped to official sources by NET-11, NET-12, NET-13 and RENDER-07 in `fixtures/spec-matrix.json`. `pages/interactive/index.*` is the Mini Program fixture. Each scenario starts in a fresh browser context and mounts only its own controls. Closing the context destroys host UI, callbacks, storage and workers; `onUnload` also removes fixture-created files. The fixture's visible `#interactive-state` text contains actual Mini Program callbacks and Page/component events. The driver never writes that result channel.

## Run

Serve this repository through the Web Mini Program host under test, including package assets and the new page route. Then:

```sh
npm ci --prefix tools/interactive
npx --prefix tools/interactive playwright install chromium
node tools/interactive/run.mjs --url http://localhost:3017 --out .scratch/interactive.json
```

Use `--channel chrome` for an installed Chrome, `--headed` for visible execution, `--ids interactive.viewport.fixed,interactive.modal.confirm` for a subset, `--timeout 8000` for per-observation deadlines, and `--screenshots <dir>` to change the failure screenshot directory. `--list` and `--validate` need neither a browser nor a running host. An unknown ID or invalid scenario is an error; a missing host capability fails instead of being skipped.

The default transport calls public `wx.reLaunch` in the host's main browser frame. A host with separate service/render contexts can supply `--adapter ./host-transport.mjs`:

```js
export async function navigate(page, route) {
  // Navigate through the host's public application entry point.
}
export async function surface(page) {
  return page.mainFrame(); // Or the Playwright Frame containing the rendered fixture.
}
export async function publicCall(page, method, options) {
  // Forward public wx calls such as hideToast/hideLoading to the application service.
}
```

An adapter changes transport only. It must not synthesize API results, render substitute UI, modify styles, inject events, or access engine internals. Omit exports when the defaults work.

## Public controls and assertions

Assertions use fixture IDs, visible text, accessibility roles, decoded image/video state, DOM presence, geometry, `elementFromPoint` (including open shadow roots), and the fixture result text. No engine class names or implementation state are allowed. Clicks use Playwright actionability and hit testing; gestures use Chromium's native `Input.dispatchTouchEvent`, never DOM `dispatchEvent`. File selection captures the real file chooser and calls its input's `setInputFiles`, including hosts whose file input is detached from the document.

Default public labels accept Chinese/English confirm, cancel, close and previous/next controls. Overlay widgets can expose `role="dialog"`; otherwise the driver finds a floating ancestor by visible fixture text and geometry. Menu options can expose visible text or an option role. `--controls labels.json` adapts public labels for another host without changing any assertions:

```json
{
  "next": { "text": "›" },
  "previous": { "text": "‹" },
  "close": { "role": "button", "name": "关闭|返回" },
  "place": { "text": "Conformance place" },
  "picker.selector": [{ "role": "option", "name": "^Beta$" }]
}
```

`name` is a regular expression; `text` matches exactly. Picker control lists describe real option clicks or spinbutton fills, with `value` for filling. Numeric wheels without spinbutton roles use visible numeric text, column geometry and real mouse-wheel input before clicking the selected label. They do not override the expected selected values. Use a deterministic location result set containing the configured visible place; map tiles and physical location permissions are outside the picker UI assertions. Downloads are captured in the temporary browser context, never written to a user's photo library. A `download` step may carry `"authorize": "allow"`: the driver then clicks the host's public allow button (允许/Allow) in the authorization dialog before accepting download bytes, so a host that gates album saves behind a permission prompt stays drivable. `"authorize": "deny"` clicks the public deny button (拒绝/Deny) and asserts over a negative window that no download is emitted, pairing with a `callback` step carrying `"authDeny": true` to require the `'<api>:fail auth deny'` error shape. A `keys` step presses a real key sequence (`["Home","ArrowRight"]`, `["Shift+ArrowRight"]`, `["Enter"]`, `["Backspace"]`) on the focused field without clicking, so caret placement and selection survive; a `type` step with `"click": false` inserts at the current caret instead of re-clicking; an `input-value` step asserts the live field value (reading the native control inside a host wrapper). The retained Web-host candidate run uses [web-host-controls.json](web-host-controls.json), which maps `place` to that host's deterministic visible place label; reproduce it with `--controls interactive/web-host-controls.json`.

The scenarios cover:

- **A — Media/files:** three distinguishable images; URL and numeric current selection; previous/next src changes; loaded video; image hit testing and dismissal/unmount; standalone local wxfile preview; image/media/video/message file selection; selected wxfile → getImageInfo → previewImage; album authorization approval then exact image download bytes; album authorization refusal proving no download and a `fail auth deny` callback; readable document viewer and close.
- **B — Location:** chooseLocation/choosePoi confirm and cancel, correct callback sequence and location fields, visible openLocation details and close. `openLocation` has no documented location result payload, so that API is not made to return picker fields.
- **C — Feedback/pickers:** modal confirm/cancel/editable content, modal backdrop refusal, action selection/cancel/backdrop dismissal, masked toast/loading with a proven-working underlying button before/after, toast default-duration auto-hide, toast/loading replacement without stacking, and all five picker modes with exact selected results. Dismissal must remove DOM; hiding it is insufficient.
- **D — Viewport/gestures:** real 300px page scrolling with exactly zero fixed-top delta; real scroll-view displacement; pageScrollTo geometry and callback; bottom visibility plus onReachBottom; pull-down Page callback; touch swiper change/animationfinish; movable-view geometry and touch-sourced change; real-keyboard input profile — caret insertion (`lXime`, cursor 2), a collapsed selection read by getSelectedTextRange inside bindinput (`{start:2,end:2}`), the confirm key delivering bindconfirm, and maxlength=0 blocking real keystrokes.

## Layer 1 errors and the 3.7.12 boundary

The default suite adds six confirmed failure contracts: previewImage empty/missing urls, previewMedia empty sources, and openLocation missing both/either coordinate. They require no synchronous throw, exactly `fail` then `complete`, a method-specific `:fail` prefix, matching complete error, and no success. Their observations are in `fixtures/devtools-3.7.12-observations.json` and generated `reference.js`.

Three additional strict Web contracts are selectable in the **same Layer 1 runner**:

```sh
node tools/devtools/run.cjs --appid <private-AppID> \
  --ids web.preview-media.current-out-of-range,web.save-image.empty-path,web.save-image.missing-file \
  --chunk-size 1 --out .scratch/strict-errors.json
```

A Web implementation can use `runSelected([id])` on the suite page with those same IDs, starting a fresh host context for each strict contract. A broken invalid-preview implementation may open UI, so the official command uses one fresh session per ID. Set `strictWebContracts: true` in its local suite config to include them in a whole-suite run. The official runner also accepts `--strict-web-contracts` (including chunked runs).

These requirements deliberately remain separate from the confirmed baseline: the official 3.7.12 probe **succeeds** for previewMedia with one source and `current: 3`; saving invalid paths produced no callbacks within the isolated 3-second observation window. A failing strict Web requirement is never recorded as a baseline PASS. The isolated probe results are retained in [interactive-3.7.12-probes.json](../research/quality/interactive-3.7.12-probes.json). Numeric `previewImage.current` is a requested Web extension; the official API documents a URL string. `chooseLocation` has **optional** latitude/longitude, so a no-coordinate call is tested as a working chooser, not an invented parameter failure. The openLocation missing-coordinate cases cover the required-coordinate contract.

The six default parameter tests use only inline invalid arguments and native validation. They are documented in `research/quality/unmutable.json`; no allowed single-file fixture mutation can replace the host validator. Their gate uses `--skip-mutation` for that reason, and does not claim mutation-caught evidence.

## Reports and three-dimensional usage coverage

The runner writes results incrementally, exits nonzero for any FAIL/ERROR, and produces the same `report.results` envelope and JSON-string expected/actual fields as Layer 1:

```json
{
  "sdk": "3.7.12",
  "layer": "interactive-e2e",
  "suiteDigest": "sha256 of scenarios, fixture, assets and driver",
  "report": {
    "summary": "0/1 passed",
    "results": [{
      "id": "interactive.viewport.fixed",
      "group": "D",
      "status": "FAIL",
      "expected": "[{...}]",
      "actual": "{\"checks\":[...],\"state\":{...},\"error\":\"...\"}",
      "screenshot": "/absolute/path/interactive.viewport.fixed.png"
    }]
  }
}
```

Screenshots capture failures before teardown. A browser launch failure is ERROR with a null screenshot and an explicit reason; it never earns coverage. E2E reports have `baselineConfirmed: false`: running Chromium is not an official simulator observation.

```sh
node tools/usage-coverage.cjs \
  --semantic-report .scratch/core-with-strict-errors.json \
  --visual-report .scratch/visual.json \
  --interactive-report .scratch/interactive.json \
  --json .scratch/three-layer-coverage.json
```

`core-with-strict-errors.json` is a full Layer 1 report including the three Web contracts. `visual.json` is the existing `tools/visual/compare.cjs --json` output. The JSON summary exposes `dimensions.semantic`, `.visual`, `.interactive` and `overall`. Only platform exclusions leave the denominator. A feature's usage weight enters `overall` once and is earned only when **every required layer** passes: Layer 3 for interactive features, their explicit Layer 1 parameter cases, and every available Layer 2 component reference. Other features need the mapped confirmed Layer 1 clauses. Missing cases, FAIL/ERROR, duplicate IDs, or an outdated E2E suite digest cannot earn coverage.

Without a semantic report, Layer 1 uses the authored official baseline; unconfirmed strict contracts remain gaps. Without visual/E2E reports those dimensions are uncovered. Their percentages are therefore not comparable to the previous semantic-only headline. Candidate report runs do not overwrite the committed baseline usage report.

`research/usage/coverage-policy.json` owns the platform/interaction split and explicit parameter requirements. `rank.cjs` annotates categories; `usage-coverage.cjs` applies evidence. Corpus `position: fixed` declarations (comments excluded) are scanned into `wxss.position.fixed` so the viewport contract has real usage weight, not a synthetic count. To backfill only this new field without rewriting old API counts, run `node research/usage/scan.cjs --styles-only`, then `--self`, `rank.cjs`, `tools/usage-coverage.cjs`, and `tools/spec-matrix.cjs`.

## Verify the suite itself

```sh
npm run check
npm run test:interactive-driver
```

Offline CI validates scenario actions, feature mappings, coverage arithmetic and generated artifacts. Browser self-tests prove that the driver rejects invisible/pointer-transparent media, a transform containing-block fixed-position defect, a pointer-transparent mask, and a hidden-but-mounted overlay, while their valid counterparts pass; that an album save waits for an allow decision before accepting bytes and that a deny decision which still downloads is rejected; and that real key sequences move the caret so a no-click insert lands at the cursor and `input-value` reads the live field. They test the driver; they are not candidate conformance evidence.
