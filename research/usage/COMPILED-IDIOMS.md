# Compiled-framework idioms

`compiled-idioms.json` is the deliverable; this file summarises how it was produced and the top idioms.
Evidence entries are stored as `<corpus-root-key>/<relative-path>` with a verified 1-based `line` and a
verbatim snippet; every entry was re-verified by `grep`-equivalent checks at generation time.

## How the analysis was produced

| Build | Source | Toolchain | Outcome |
| --- | --- | --- | --- |
| `uniapp-vue3` | `dcloudio/hello-uniapp` (corpus commit) | `@dcloudio/vite-plugin-uni` 3.0.0-alpha-5030720261117001, vite 5.2.8, vue 3.4, dart-sass | **success** → `dist/build/mp-weixin` (176 wxml / 205 js) |
| `taro-weapp` | `lsqy/taro-music` (corpus commit) | `@tarojs/cli` 3.6.20, webpack5-runner, react 18, taro-ui 3.2.0 | **success** → `dist` (799-line `base.wxml`) |
| `uniapp-vue2` | `dcloudio/hello-uniapp` (corpus commit) | `@dcloudio/vue-cli-plugin-uni` 2.0.2-5030320261023001, `@vue/cli-service` 4.5.19 | **failed at time-box** |

### Frank account of build attempts

- **uni-app vue3 (success).** The corpus sparse clone omits binary assets, so referenced fonts/images
  (`static/*.ttf`, `*.png`) had to be created as empty placeholders; a few page directories were not
  materialised by the clone, so `pages.json` was trimmed to the 33 existing pages + 3 subpackages.
  Two toolchain quirks had to be worked around: `@dcloudio/vite-plugin-uni` needs an explicit
  `vite.config.js` with `plugins: [uni]`, and the first install attempt hung because the npm
  `vue3` dist-tag is not resolvable from `package.json` (pinned exact versions instead).
- **Taro (success).** Needed `NODE_OPTIONS=--openssl-legacy-provider` on node 22 (webpack md4 hash);
  the hoisted top-level `webpack` dep had to be dropped (terser-webpack-plugin mismatch); the corpus
  clone excludes `.tsx` files entirely, so the corpus app had no page entries — two minimal page
  entries (`pages/index`, `pages/my`) were re-implemented with representative
  component/event/list/swiper usage while keeping the real app config, styles and taro-ui dep set.
  The compiled **framework glue** (base.wxml templates, comp wrapper, runtime chunks) is untouched
  framework output and is what the idioms below are extracted from.
- **uni-app vue2 (failed).** Getting the webpack4-era pipeline up required: explicit
  `UNI_CLI_CONTEXT`/`UNI_INPUT_DIR` (env bootstrap ordering bug in the current alpha), manifest
  `vueVersion: "2"`, a canonical `postcss.config.js`, asset placeholders, `regenerator-runtime` and
  `pinia` installs, and trimming pages to materialised files. After all that, webpack reached the
  compile stage but ~8 pages fail with "You may need an additional loader" on the
  `?vue&type=template` subrequest (uni's vue-loader fork vs cli-4 loader chain on node 22). Stopped
  at the 15-minute time-box. Consequence: **vue2-only idioms (`data-event-opts`, `__e` dispatcher)
  have no build-derived evidence in the JSON** and were deliberately not included. The single corpus
  hit for `data-event-opts` (tdesign `chat-thinking.wxml`) is a leftover attribute in native source,
  not compiled output. can reproduce the vue2 dispatch shape from public compiler docs if
  needed; the vue3-era equivalents below cover the same base-library surface.

## Top 15 idioms by occurrence count

| # | Idiom | Framework | Occurrences | What the base library must support |
| --- | --- | --- | --- | --- |
| 1 | `single-letter-binding-compaction` | uni-app | 2061 | All dynamic view data flows through compact `{{a}}`-style bindings; `setData` payloads are render-computed single-letter objects (v-for items flattened to `item.a/item.b/...`) |
| 2 | `u-i-u-p-bind-l-component-linkage` | uni-app | 1387 | Custom components carry `u-i` (instance id), `u-p` (props object) and `bind:__l="__l"` lifecycle-link events that the runtime uses to wire native nodes to the framework instance |
| 3 | `data-v-scoped-class-suffix` | uni-app | 753 | Scoped-style `data-v-<hash>` classes inside compiled wxml/wxss |
| 4 | `numbered-property-bindings` | taro | 609 | Attributes emitted as numbered slots `i.p0..i.pN` with WXS-applied defaults (`xs.b`) |
| 5 | `eh-universal-event-dispatcher` | taro | 586 | Every element binds events to one runtime handler `eh` and identifies nodes via `id="{{i.uid||i.sid}}"` / `data-sid`; handlers are never page methods |
| 6 | `interpolated-event-handler-bindings` | uni-app | 361 | Event attributes are data bindings (`bindtap="{{c}}"`) whose string values come from setData-time render output |
| 7 | `tmpl-recursive-template-tree` | taro | 195 | 98 `tmpl_<level>_<node>` template definitions recursing via `wx:for="{{i.cn}}"`; a page renders entirely from `<template is="taro_tmpl" data="{{root:root}}">` |
| 8 | `styleIsolation-apply-shared-config` | native-lib | 194 | Per-component `styleIsolation` values in component json (tdesign: `apply-shared`) |
| 9 | `common-vendor-shared-runtime-chunk` | uni-app | 183 | Every page/component requires one shared `common/vendor.js` runtime; host API access is confined to that chunk |
| 10 | `wx-createpage-createcomponent-entrypoints` | uni-app | 176 | `wx.createPage/wx.createComponent/wx.createApp` are injected by mutating the host `wx` global at runtime (not documented APIs) |
| 11 | `export-sfc-render-descriptor` | uni-app | 176 | `_export_sfc(options, [["render", fn]])` descriptor form feeding the registrations above |
| 12 | `easycom-runtime-component-resolution` | uni-app | 129 | easycom-resolved `usingComponents` paths plus runtime `resolveComponent("...")` calls |
| 13 | `taro-api-forwarding` | taro (source) | 123 | `Taro.*` calls forward 1:1 to `wx.*` (cross-checked in `aliases.json`) |
| 14 | `uni-api-forwarding` | uni-app (source) | 121 | `uni.*` calls forward 1:1 to `wx.*` |
| 15 | `wxs-utility-module-imports` | native-lib | 96 | `<wxs src module>` imports in compiled wxml; vant computes class names inside WXS (`utils.bem(...)`) |

Remaining entries (occurrences in brackets): `dynamic-template-is-via-wxs` (93) — `<template is="{{xs.a(...)}}">`
with depth-tracked container names up to `tmpl_15_container`; `externalClasses-mapped-from-classes` (66 files);
`multipleSlots-addGlobalClass-default-options` (28 files); `virtualHost-true-in-compiled-components` (15);
`taro-component-jsx-imports` (15 files, source); `wx-form-field-behavior-registration` (11 files);
`virtualHost-set-in-component-source` (8 files, source); `wx-webpackjsonp-chunk-registry` (14) — the webpack
chunk registry lives on the `wx` global; `comp-self-referencing-wrapper-virtualHost` (4) — Taro's `comp`
component references itself in `usingComponents` and runs with `{addGlobalClass: true, virtualHost: true}`
(its `custom-wrapper` twin runs without virtualHost); `conditional-handler-attribute` (2);
`createSSRApp-app-entry` (2) — `createSSRApp(...)` + `app.mount("#app")` in the mp app entry.

## Base-library contract implications for 

Case writing should reproduce the *compiled shape* (re-implemented minimal fixtures, never corpus code):
1. String-valued event handler attributes (interpolated `bind*="{{expr}}"`, conditional `? '' : 'onClick'`).
2. Recursive `<template is="{{...}}">` with WXS-computed template names and numbered data slots.
3. A universal event handler that dispatches by node id (`data-sid` / `id="{{i.uid||i.sid}}"`).
4. Custom components self-referencing in `usingComponents` and using `virtualHost: true` +
   `addGlobalClass: true` / `styleIsolation: "apply-shared"` combinations.
5. Runtime-defined page/component registration helpers attached to the `wx` global
   (`wx.createPage`/`wx.createComponent`) and `wx.webpackJsonp` chunk registry.
6. `externalClasses` + `wx://form-field`/`wx://component-export` reserved behaviors.
7. Single-letter dataset/props compaction (every observed value reachable through per-render computed
   data), including v-for items flattened to single-letter fields with `wx:key="d"`-style paths.
