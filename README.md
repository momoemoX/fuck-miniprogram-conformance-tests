# Mini Program Base Library Conformance Tests

The suite separates semantic JS checks, static visual references, and [host-driven interactive E2E](interactive/README.md). Web media, file, map, feedback, picker and scrolling UI stays in the usage-coverage denominator; only `excluded-platform` capabilities are removed. Use the three candidate reports with `tools/usage-coverage.cjs` to measure all required layers.

The claim definition, layer pass criteria, host bridge contract, runner protocol, profile set and out-of-scope ledger are specified in [STANDARD.md](STANDARD.md). Current measured state (2026-12-05): Layer 1 **798/798**, visual **60/60**, interactive **48/48**, and usage-weighted overall **95.6%** (API 96.8%, components 100%, framework 89.9%).

A black-box test suite for independent implementations of the Mini Program base library. The target is base library **3.7.12**, as run by the official WeChat developer-tool simulator. A case supplies an input, observes what an application can see, and compares it with a fixed expected value.

## Run

The suite holds **798 observed cases** across **115 in-scope clauses** (one clause per built-in component for its defaults, bound values and host box), plus **48 host-driven interactive scenarios** (three-dimensional usage coverage against the 55-repo real-world usage corpus in [research/usage/](research/usage/), tracked by [tools/usage-coverage.cjs](tools/usage-coverage.cjs)), backed by acceptance & mutation gates in [tools/gates/](tools/gates/) (`verify.cjs`, `record.cjs`, `check-sources.cjs`), and real-app trajectory scripts in [fixtures/corpus/](fixtures/corpus/) with local recorder/comparator tooling in [tools/corpus/](tools/corpus/). See [COVERAGE.md](COVERAGE.md) for details.

1. Open the repository root as a Mini Program project. Select base library **3.7.12** and launch `pages/suite/index` with a fresh page stack.
2. Tap **Run suite**. The navigation cases open another page and return automatically.
3. Read the expected and actual values for each case. **Show JSON report** exposes the case IDs, enabled profiles, reported SDK version and outcomes. Relaunch the project for another run.

The observed expectations span core, network-fixture, touch-driver and native-tabbar profiles; enable the profiles appropriate to the host under test. The suite app enables `"style": "v2"`, the component style most mini programs use. The three strict `web.*` error contracts are additional opt-in requirements and are not counted among confirmed 3.7.12 expectations. Each result labels whether its expected value is a `Baseline-confirmed expectation (3.7.12)` (distinct from whether the tested implementation passed), and the summary also reports a score restricted to baseline-confirmed expectations plus a category breakdown (`Behavior` · `Shape` · `Quirk`, where known 3.7.12 runtime quirks such as `channel.off-listener`, `route.switch-tab-query-stripped`, `http.redirect-manual` and `component.before-detach-order` are tagged separately). An interrupted run has no final score.

Each case has 60 seconds, and each route transition inside it 10 seconds. A case that overruns is recorded as a failure and gets 15 more seconds to finish its cleanup; if cleanup is still pending after 15 seconds, or if a case leaves the page stack changed, the run stops as interrupted so late writes or a different page cannot contaminate later cases.

## Reproduce the baseline

The baseline comes from the official developer tool driven by `miniprogram-automator`. Log in to the tool and enable its service port (Settings → Security). Automation rejects the tourist AppID, so use an AppID that the logged-in account can open:

```sh
npm ci --prefix tools/devtools
node tools/devtools/run.cjs --appid <your AppID> --out report.json
```

The script runs a temporary copy of the repository, prints the simulator's SDK version and every failing case, and writes the JSON report. It also provides the driver profile: cases that need touches queue a request through `cases/driver.js`, and the script performs the touch on the named element with `miniprogram-automator`. After the suite it restarts the mini program for the cold-start checks (`App.onPageNotFound` recovery and an independent subpackage launch) and adds their results to the same report. Add `--fixtures` after starting both network fixtures, `--ids a,b` for selected cases, and `--lib` for another base library. Current tool versions no longer load 3.7.0; requesting it falls back to a newer library, which is why the target is 3.7.12.

A few APIs only exist in an app configuration the default project cannot use. `--profile native-tabbar` builds such a copy through `tools/profiles/build.cjs` (the repository plus a documented `app.json` rewrite to `tabBar.custom: false`) and runs the cases that need it:

```sh
node tools/devtools/run.cjs --appid <your AppID> --profile native-tabbar --ids tabbar.native-controls-roundtrip --out tabbar.json
```

The native tabBar controls (`showTabBar`, `hideTabBar`, `setTabBarBadge`, `setTabBarItem`, `setTabBarStyle`, `showTabBarRedDot`, `removeTabBarBadge`) are covered that way, because the default app keeps `tabBar.custom: true` for the custom-tab-bar case. A default run does not include the profile case; it stays in the observation record (with a `profile` marker) and in the spec matrix, so its coverage remains visible.

The component cases are generated from the attribute catalog that the developer tool ships for WXML completion; `COVERAGE.md` describes how to regenerate and re-record them with `tools/components/`.

## Visual references

The in-app cases measure component boxes and computed styles, but they can't see what a component draws inside its box. `fixtures/visual/` holds 60 reference screenshots of component renderings from the official base library host; see [fixtures/visual/NOTICE.md](fixtures/visual/NOTICE.md) for provenance. Examples are a switch's track, a checked checkbox, image modes, audio controls, rich-text spacing and button types. Capture `pages/gallery/index?cell=<cell>` for each reference in your implementation, then compare:

```sh
npm ci --prefix tools/visual
node tools/visual/compare.cjs --candidate <directory of screenshots> --out diff
```

The comparison works with any device frame, zoom, pixel ratio or Display-P3 encoding; it font-masks only text-bearing cells while checking bounding boxes for glyph-only cells and preserving coloured text ink. `tools/visual/capture-browser.cjs` captures a browser-hosted implementation with Playwright. This layer is reported separately from the suite score; `COVERAGE.md` describes how the references were recorded and checked.

## Offline checks (CI)

Run all offline repository checks without launching the developer tool:

```sh
npm ci --prefix tools/visual
npm run check
```

This checks JavaScript syntax across the repository, verifies that `tools/components/generate.cjs` produces no uncommitted diff, verifies that `fixtures/reference.js` matches `fixtures/devtools-3.7.12-observations.json` (`node tools/reference.cjs --check`), verifies that [`SPEC_MATRIX.md`](SPEC_MATRIX.md) matches [`fixtures/spec-matrix.json`](fixtures/spec-matrix.json) with 100% of baseline cases mapped (`node tools/spec-matrix.cjs --check`), and verifies that every committed visual reference fails on a blank white stage and distinguishes every component state from its default (`node tools/visual/verify.cjs`).

## Optional network fixtures

Run the HTTP fixture with Node.js:

```sh
node tools/http-fixture.mjs
```

For the socket echo fixture, run:

```sh
npm ci --prefix tools/socket
node tools/socket/echo.cjs
```

Set `fixtureUrl` and `socketUrl` in `suite-config.js` to addresses reachable from the test runtime. The defaults for a desktop test host are `http://127.0.0.1:8123` and `ws://127.0.0.1:8124`. For a remote test host, configure the fixture bind address with `HOST` and the port with `PORT`, and use an endpoint allowed by the runtime. Empty settings leave those cases out of the run.

## Other runs

| Entry | What it checks |
| --- | --- |
| Run input and gesture cases | Eleven of the seventeen checks have been re-observed on the 3.7.12 simulator by `node tools/devtools/input-profile.cjs` (text entry, radio/checkbox/switch, form submit and reset, `wx://form-field`, longpress, bindinput return value, value retention, event bubbling); the evidence is `fixtures/input-profile-3.7.12.json`. Six stay manual: caret placement, text selection, the keyboard confirm key, `maxlength=0` (programmatic input bypasses the native guard), and the two native dialogs. Follow the instructions on the page. |
| Physical device cases | Nine checks for location, sensors, wireless adapters, battery and brightness. Use a test device connected to Wi-Fi, with Bluetooth enabled and the applicable permissions granted. |
| Hosted service cases | Three checks for account identity, login and settings. Configure a test app ID in the project and set the same value in `suite-config.js`. Login codes are discarded locally. |
| Inspect API availability | Compare public member names and value types with the 3.7.12 simulator baseline. Inspect the broader interface catalog and missing names. |

## Coverage, Spec Matrix and contributions

- [`STANDARD.md`](STANDARD.md) — Claim definition, three-layer pass criteria, host bridge contract, runner protocol, profiles and out-of-scope ledger.
- [`SPEC_MATRIX.md`](SPEC_MATRIX.md) & [`fixtures/spec-matrix.json`](fixtures/spec-matrix.json) — Authoritative clause-level spec coverage matrix, stopping criterion, and `MISSING` / `PARTIAL` backlog (validated in CI via `npm run check:matrix`).
- [`AGENTS.md`](AGENTS.md) — Entry guide and workflow rules for AI coding agents working on this repository.
- [`COVERAGE.md`](COVERAGE.md) — Historical notes, baseline changes when retargeting to 3.7.12, earlier cross-checks and profile details.
- [`STATUS.md`](STATUS.md) — What the current working tree changes, the exact ledger numbers, and the remaining work with acceptance criteria.

To add a behavior, pick a `MISSING` or `PARTIAL` clause in `SPEC_MATRIX.md`, write a minimal isolated case with an explicit expected result, verify it against 3.7.12, update `fixtures/spec-matrix.json`, and run `npm run check`. Include the suite commit, implementation version, execution environment and enabled profiles when sharing results.

[MIT license](LICENSE)
