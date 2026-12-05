# Agent Guide (`AGENTS.md`)

This repository is a black-box conformance test suite for Mini Program base library **3.7.12**.

## Read First (Required for All AI Agents)

Before designing, adding, or reviewing test cases, read the authoritative spec coverage matrix:

1. [`SPEC_MATRIX.md`](SPEC_MATRIX.md) — Human- and agent-readable summary of all **in-scope Mini Program spec clauses**, their `COVERED` / `PARTIAL` / `MISSING` status, mapped cases, and exact remaining gaps.
2. [`fixtures/spec-matrix.json`](fixtures/spec-matrix.json) — Machine-readable single source of truth (JSON schema with domain clauses, contracts, priorities, case IDs, and concrete gaps).

Do **not** invent arbitrary test counts or pad the suite with generic Web/DOM/HTML5 Canvas minutiae already covered by WPT. Always work from the `MISSING` and `PARTIAL` backlog in `SPEC_MATRIX.md` / `fixtures/spec-matrix.json`.

## Standard Workflow for Adding or Updating Cases

1. **Pick a clause** (`MISSING` or `PARTIAL`) from `fixtures/spec-matrix.json` and address the listed `gaps`.
2. **Keep every case strictly isolated**:
   - Mount fixture components on demand with `wx:if` and unmount in `finally`.
   - Restore any mutated `page.data` fields in `finally` so `runSelected` and arbitrary case order never leak state.
   - Use `isolatedNavigation` from `cases/route-harness.js` for navigation cases so the page stack is always restored.
   - Use `waitUntil` from `cases/support.js` instead of fixed `delay()` for positive observations.
   - For real touch input, use `drive()` from `cases/driver.js` on a page-level element and guard the case with `driverEnabled()`; cases that must restart the mini program belong in `COLD_START_CHECKS` in `tools/devtools/run.cjs` with a verifier in `cases/cold-start.js`.
   - Never rely on static `require()` literals pointing to non-existent files (DevTools static bundling will fail).
   - Prefix every top-level plain `const` in a `cases/*.js` module with a module-unique name. The official DevTools bundler merges module scope: `cases/lifecycle-option-keys.js` declaring plain `ROUTE` / `URL` / `COMPONENT_IS` made the suite page lose every custom method (`run`/`runSelected` disappeared) and `tools/devtools/run.cjs` hung polling for a report that never arrived; prefixing them fixed it. Destructured `require` results (`const { update } = require("./support")`) are unaffected.
3. **Verify against the official 3.7.12 baseline**:
   - Run `node tools/devtools/run.cjs --appid <AppID> --out /tmp/core.json` (and `--fixtures` with `tools/http-fixture.mjs` + `tools/socket/echo.cjs` for full baseline).
   - Never commit a private AppID anywhere in the repository (`project.config.json` must remain `"touristappid"`).
4. **Update generated & derived artifacts**:
   - Update `fixtures/devtools-3.7.12-observations.json` with verified 3.7.12 results.
   - Run `node tools/reference.cjs` to regenerate `fixtures/reference.js`.
   - Update `fixtures/spec-matrix.json` (map every new case ID, update clause `status` and `gaps`; a new clause must cite the official documentation pages it comes from in `sources`), then run `node tools/spec-matrix.cjs` to regenerate `SPEC_MATRIX.md`. Do **not** edit `SPEC_MATRIX.md` by hand.
   - If you changed `tools/components/generate.cjs`, re-run it and re-verify visual references with `node tools/visual/verify.cjs`.
5. **Run all offline CI checks before finishing**:
   ```sh
   npm run check
   ```
   This verifies JS syntax, component generator idempotency, `reference.js` vs observations consistency, `SPEC_MATRIX.md` vs `spec-matrix.json` + 100% case mapping (0 orphan cases), and visual reference invariants (0 blank false negatives, 0 redundant states).

## Acceptance Gates and Corpus Tools

Every new case must pass stability, order-safety, mutation, and documentation-source checks before it is committed:

```sh
# 3 stability runs + an order-shuffled run + the mutation run for each id
node tools/gates/verify.cjs --ids case.a,case.b

# merge PASS results into the observation record, then regenerate reference.js
node tools/gates/record.cjs --report .scratch/run-X.json --ids case.a,case.b

# every spec-matrix source URL must answer HTTP 200
node tools/gates/check-sources.cjs
```

A mutation file lives at `tools/gates/mutations/<case id>.json` and must break the tested
behaviour (never the expectation, never a file under `cases/` or `tools/`). Every case must
be accounted for: either it has a mutation file, or it is listed in
`research/quality/unmutable.json` with a reason why no single-file change can flip it.
`npm run check:mutations` validates the whole corpus and the ledger.

A mutation file that exists is not yet evidence: only a run that makes the case FAIL while
the sentinel stays green counts. Run the id in isolation (`--mutation-only --ids <id>`) when
the injection shares infrastructure with other cases; `--batch` applies every id's mutation
to one copy, so a FAIL there can be cross-contamination and a PASS still proves the
injection missed. `node tools/gates/mutation-census.cjs` rebuilds
`research/quality/mutation-census.json` from the reports under `.scratch`, taking the newest
verdict per case and treating an isolated mutation pass as `caught`.

Cases that need a derived app configuration (`tools/profiles/build.cjs`) are gated with
`--profile <name>`: the gate builds that copy, applies the mutation to it and runs it, so
a value the profile rewrites (such as `app.json` `tabBar.custom`) is a valid mutation target.

```sh
node tools/gates/verify.cjs --profile native-tabbar --ids tabbar.native-controls-roundtrip
```

Real-app golden trajectories are recorded with a log-only `wx` proxy:

```sh
node research/usage/fetch.cjs --only <app> --full --force   # assets included
node tools/corpus/record.cjs --app <app> [--source dist]
node tools/corpus/compare.cjs --baseline <dir> --candidate fixtures/corpus/<app> --shot-blocks 8
```

Record twice and compare: the two runs must match apart from documented exclusions.
`fixtures/corpus/README.md` describes the script schema and the nondeterminism policy.

## Key Files Map

- `fixtures/spec-matrix.json` & `SPEC_MATRIX.md` — Authoritative coverage denominator & gap backlog
- `tools/spec-matrix.cjs` — Spec matrix generator & CI validator
- `cases/` — Test modules (`cases/report.js` handles timeouts, baseline confirmation, and `behavior`/`shape`/`quirk` categorization)
- `pages/suite/index.*` — Main automated runner page
- `fixtures/devtools-3.7.12-observations.json` & `fixtures/reference.js` — Observed 3.7.12 baseline & generated expectations (`tools/reference.cjs`)
- `tools/visual/` & `fixtures/visual/` — Visual reference recorder, comparator & offline self-check (`tools/visual/verify.cjs`)
- `tools/profiles/build.cjs` — Derived app configurations (`--profile native-tabbar`) for app-level APIs the default `app.json` cannot host; `tools/devtools/input-profile.cjs` re-observes the interactive input profile
- `COVERAGE.md` — Historical notes, baseline changes, and profile details
