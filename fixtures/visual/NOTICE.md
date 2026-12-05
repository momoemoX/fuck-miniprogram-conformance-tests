# Visual reference provenance

The PNG files in this directory are reference captures of the official WeChat
developer-tool simulator (base library **3.7.12**) rendering the fixtures in
`pages/gallery/index`. They are committed solely as interoperability and
conformance-test fixtures for comparing an independent implementation's
rendering with the official one.

- The files are screenshots, not source code. No official base-library code is
  included in this repository.
- The project is independent and is not affiliated with or endorsed by Tencent.
- Capture and comparison tooling lives in `tools/visual/`; the reference
  manifest, tolerances and calibration data live in `fixtures/visual/`.
- The legal status of redistributed reference screenshots and the project's
  broader platform/trademark questions are under review; see the engine
  repository's `docs/legal-review-brief.md`. This notice records provenance, not
  a legal conclusion.
