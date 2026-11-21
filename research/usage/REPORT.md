# Usage Frequency Report

Generated 2026-11-21T11:50:26.451Z from 55 corpus repositories
(55-repo corpus, sparse-cloned at pinned commits by research/usage/fetch.cjs, scanned by
research/usage/scan.cjs).

State legend: ✅ covered — the suite exercises the feature and it maps to a COVERED
clause · — uncovered — suite does not exercise it or its clauses are not covered yet ·
⬜ excluded — mapped clauses are all out-of-scope (device/commercial), so it is removed
from the weighted denominator (see tools/usage-coverage.cjs).

## Top 100 APIs

| # | API | Projects | Calls | Suite uses | State |
| ---: | --- | ---: | ---: | :---: | :---: |
| 1 | `navigateTo` | 40 | 819 | yes | ✅ |
| 2 | `showToast` | 38 | 1491 | yes | — |
| 3 | `showModal` | 33 | 501 | yes | — |
| 4 | `getStorageSync` | 31 | 1039 | yes | ✅ |
| 5 | `setStorageSync` | 30 | 473 | yes | ✅ |
| 6 | `getSystemInfoSync` | 30 | 179 | yes | — |
| 7 | `request` | 29 | 307 | yes | ✅ |
| 8 | `navigateBack` | 25 | 182 | yes | ✅ |
| 9 | `createSelectorQuery` | 24 | 148 | yes | ✅ |
| 10 | `previewImage` | 24 | 105 | no | ⬜ |
| 11 | `hideLoading` | 20 | 341 | yes | — |
| 12 | `createCanvasContext` | 20 | 76 | yes | ✅ |
| 13 | `showLoading` | 19 | 223 | yes | — |
| 14 | `getSystemInfo` | 19 | 87 | yes | — |
| 15 | `canvasToTempFilePath` | 18 | 38 | yes | ✅ |
| 16 | `showActionSheet` | 17 | 49 | yes | — |
| 17 | `setNavigationBarTitle` | 16 | 203 | yes | — |
| 18 | `chooseImage` | 16 | 51 | no | ⬜ |
| 19 | `switchTab` | 15 | 110 | yes | ✅ |
| 20 | `redirectTo` | 15 | 108 | yes | ✅ |
| 21 | `getImageInfo` | 15 | 39 | yes | ⬜ |
| 22 | `setStorage` | 12 | 140 | yes | ✅ |
| 23 | `removeStorageSync` | 12 | 60 | yes | ✅ |
| 24 | `setClipboardData` | 12 | 50 | yes | ✅ |
| 25 | `cloud` | 11 | 247 | no | ⬜ |
| 26 | `login` | 11 | 126 | yes | ⬜ |
| 27 | `stopPullDownRefresh` | 11 | 124 | yes | ✅ |
| 28 | `getUserInfo` | 11 | 118 | no | — |
| 29 | `getWindowInfo` | 11 | 61 | yes | — |
| 30 | `reLaunch` | 11 | 40 | yes | ✅ |
| 31 | `downloadFile` | 11 | 35 | yes | ✅ |
| 32 | `pageScrollTo` | 11 | 35 | yes | ✅ |
| 33 | `saveImageToPhotosAlbum` | 11 | 26 | no | ⬜ |
| 34 | `getMenuButtonBoundingClientRect` | 10 | 44 | yes | — |
| 35 | `getDeviceInfo` | 10 | 24 | yes | — |
| 36 | `uploadFile` | 10 | 24 | yes | ✅ |
| 37 | `chooseMedia` | 9 | 30 | no | ⬜ |
| 38 | `createAnimation` | 8 | 67 | yes | ✅ |
| 39 | `hideToast` | 8 | 49 | yes | — |
| 40 | `getStorage` | 8 | 46 | yes | ✅ |
| 41 | `getFileSystemManager` | 8 | 24 | yes | ✅ |
| 42 | `vibrateShort` | 7 | 160 | no | ⬜ |
| 43 | `getLocation` | 7 | 31 | yes | ⬜ |
| 44 | `getAppBaseInfo` | 7 | 15 | yes | — |
| 45 | `getSetting` | 7 | 13 | yes | — |
| 46 | `hideNavigationBarLoading` | 6 | 52 | yes | — |
| 47 | `showNavigationBarLoading` | 6 | 39 | yes | — |
| 48 | `showShareMenu` | 6 | 22 | no | — |
| 49 | `env` | 6 | 14 | yes | ✅ |
| 50 | `makePhoneCall` | 6 | 13 | no | ⬜ |
| 51 | `onThemeChange` | 6 | 8 | no | — |
| 52 | `openLocation` | 5 | 27 | no | ⬜ |
| 53 | `openSetting` | 5 | 26 | no | — |
| 54 | `chooseVideo` | 5 | 11 | no | — |
| 55 | `getNetworkType` | 5 | 11 | yes | ⬜ |
| 56 | `connectSocket` | 5 | 10 | yes | ✅ |
| 57 | `getClipboardData` | 5 | 10 | yes | ✅ |
| 58 | `openDocument` | 5 | 9 | no | — |
| 59 | `requestPayment` | 5 | 9 | no | ⬜ |
| 60 | `chooseLocation` | 5 | 6 | no | ⬜ |
| 61 | `nextTick` | 4 | 62 | yes | ✅ |
| 62 | `navigateToMiniProgram` | 4 | 17 | no | — |
| 63 | `createInnerAudioContext` | 4 | 13 | yes | ✅ |
| 64 | `clearStorageSync` | 4 | 12 | yes | ✅ |
| 65 | `chooseMessageFile` | 4 | 10 | no | — |
| 66 | `removeStorage` | 4 | 9 | yes | ✅ |
| 67 | `authorize` | 4 | 8 | no | — |
| 68 | `scanCode` | 4 | 8 | no | ⬜ |
| 69 | `checkSession` | 4 | 5 | no | ⬜ |
| 70 | `clearStorage` | 4 | 5 | yes | ✅ |
| 71 | `getUpdateManager` | 4 | 4 | no | ⬜ |
| 72 | `worklet` | 3 | 36 | no | — |
| 73 | `getUserProfile` | 3 | 14 | no | ⬜ |
| 74 | `hideKeyboard` | 3 | 12 | yes | — |
| 75 | `onSocketClose` | 3 | 9 | yes | ✅ |
| 76 | `requestSubscribeMessage` | 3 | 9 | no | — |
| 77 | `canIUse` | 3 | 8 | yes | — |
| 78 | `onSocketMessage` | 3 | 8 | yes | ✅ |
| 79 | `sendSocketMessage` | 3 | 8 | yes | ✅ |
| 80 | `onNeedPrivacyAuthorization` | 3 | 7 | no | — |
| 81 | `onSocketOpen` | 3 | 7 | yes | ✅ |
| 82 | `removeTabBarBadge` | 3 | 7 | yes | — |
| 83 | `setNavigationBarColor` | 3 | 6 | yes | — |
| 84 | `setTabBarBadge` | 3 | 6 | yes | — |
| 85 | `chooseAddress` | 3 | 5 | no | — |
| 86 | `createInterstitialAd` | 3 | 5 | no | — |
| 87 | `getShareInfo` | 3 | 4 | no | — |
| 88 | `onNetworkStatusChange` | 3 | 4 | no | ⬜ |
| 89 | `openPrivacyContract` | 3 | 4 | no | — |
| 90 | `compressImage` | 3 | 3 | yes | ⬜ |
| 91 | `getBackgroundAudioManager` | 3 | 3 | yes | — |
| 92 | `playBackgroundAudio` | 2 | 23 | no | — |
| 93 | `pauseBackgroundAudio` | 2 | 14 | no | — |
| 94 | `getAccountInfoSync` | 2 | 12 | yes | — |
| 95 | `requirePrivacyAuthorize` | 2 | 12 | no | — |
| 96 | `onAccelerometerChange` | 2 | 9 | yes | — |
| 97 | `canvasGetImageData` | 2 | 8 | yes | — |
| 98 | `closeSocket` | 2 | 8 | yes | ✅ |
| 99 | `createMapContext` | 2 | 8 | no | — |
| 100 | `createAudioContext` | 2 | 7 | no | — |

## Top 30 builtin components

| # | Component | Projects | Uses | Suite uses | State |
| ---: | --- | ---: | ---: | :---: | :---: |
| 1 | `view` | 46 | 39757 | yes | ✅ |
| 2 | `image` | 41 | 2666 | yes | ✅ |
| 3 | `text` | 39 | 8908 | yes | ✅ |
| 4 | `button` | 37 | 1608 | yes | ✅ |
| 5 | `input` | 36 | 841 | yes | ✅ |
| 6 | `scroll-view` | 29 | 542 | yes | ✅ |
| 7 | `textarea` | 26 | 129 | yes | ✅ |
| 8 | `swiper-item` | 23 | 201 | yes | ✅ |
| 9 | `canvas` | 23 | 174 | yes | ✅ |
| 10 | `swiper` | 23 | 167 | yes | ✅ |
| 11 | `navigator` | 20 | 739 | yes | ✅ |
| 12 | `label` | 18 | 378 | yes | ✅ |
| 13 | `picker` | 17 | 278 | yes | ✅ |
| 14 | `form` | 17 | 97 | yes | ✅ |
| 15 | `switch` | 15 | 87 | yes | ✅ |
| 16 | `video` | 15 | 80 | yes | ✅ |
| 17 | `radio` | 14 | 111 | yes | ✅ |
| 18 | `radio-group` | 14 | 68 | yes | ✅ |
| 19 | `icon` | 12 | 241 | yes | ✅ |
| 20 | `checkbox` | 12 | 106 | yes | ✅ |
| 21 | `slider` | 11 | 63 | yes | ✅ |
| 22 | `checkbox-group` | 10 | 58 | yes | ✅ |
| 23 | `rich-text` | 10 | 28 | yes | ✅ |
| 24 | `cover-view` | 9 | 138 | yes | ✅ |
| 25 | `map` | 9 | 21 | yes | ⬜ |
| 26 | `progress` | 8 | 40 | yes | ✅ |
| 27 | `movable-area` | 6 | 17 | yes | ✅ |
| 28 | `movable-view` | 6 | 17 | yes | ✅ |
| 29 | `cover-image` | 5 | 39 | yes | ✅ |
| 30 | `picker-view-column` | 5 | 17 | yes | ✅ |

## Top 50 framework features

| # | Feature | Kind | Projects | Uses | Suite uses | State |
| ---: | --- | :--- | ---: | ---: | :---: | :---: |
| 1 | `bindtap` | directive | 42 | 4342 | yes | ✅ |
| 2 | `data-*` | directive | 40 | 4354 | yes | ✅ |
| 3 | `Page.data` | frameworkOption | 39 | 1279 | yes | ✅ |
| 4 | `appJson.pages` | appJson | 39 | 177 | yes | ✅ |
| 5 | `appJson.window` | appJson | 39 | 177 | yes | ✅ |
| 6 | `wx:for` | directive | 38 | 2649 | yes | ✅ |
| 7 | `wx:if` | directive | 37 | 6608 | yes | ✅ |
| 8 | `wx:key` | directive | 36 | 2342 | yes | ✅ |
| 9 | `pageJson.usingComponents` | pageJson | 36 | 1947 | yes | ✅ |
| 10 | `Page.onLoad` | frameworkOption | 35 | 873 | yes | ✅ |
| 11 | `App.onLaunch` | frameworkOption | 33 | 140 | yes | ✅ |
| 12 | `pageJson.component` | pageJson | 30 | 1891 | yes | ✅ |
| 13 | `pageJson.navigationBarTitleText` | pageJson | 29 | 963 | yes | — |
| 14 | `bindinput` | directive | 28 | 386 | yes | ✅ |
| 15 | `bindchange` | directive | 27 | 1090 | yes | ✅ |
| 16 | `wx:for-item` | directive | 27 | 1016 | yes | ✅ |
| 17 | `Component.properties` | frameworkOption | 27 | 492 | yes | ✅ |
| 18 | `Component.data` | frameworkOption | 25 | 622 | yes | ✅ |
| 19 | `appJson.sitemapLocation` | appJson | 25 | 38 | no | ⬜ |
| 20 | `Component.methods` | frameworkOption | 23 | 583 | yes | ✅ |
| 21 | `Page.onShow` | frameworkOption | 20 | 288 | yes | ✅ |
| 22 | `App.globalData` | frameworkOption | 20 | 117 | no | — |
| 23 | `wx:elif` | directive | 19 | 840 | yes | ✅ |
| 24 | `wx:for-index` | directive | 19 | 258 | yes | ✅ |
| 25 | `appJson.tabBar` | appJson | 19 | 83 | yes | ✅ |
| 26 | `catchtap` | directive | 17 | 570 | no | — |
| 27 | `Page.onReady` | frameworkOption | 17 | 253 | yes | ✅ |
| 28 | `bindtouchstart` | directive | 17 | 152 | yes | ✅ |
| 29 | `bindtouchend` | directive | 17 | 146 | yes | ✅ |
| 30 | `bindconfirm` | directive | 16 | 188 | yes | — |
| 31 | `Page.onShareAppMessage` | frameworkOption | 16 | 127 | no | ⬜ |
| 32 | `bindtouchmove` | directive | 16 | 70 | yes | ✅ |
| 33 | `Page.onUnload` | frameworkOption | 15 | 161 | no | — |
| 34 | `bindblur` | directive | 15 | 132 | yes | — |
| 35 | `bindfocus` | directive | 15 | 110 | yes | — |
| 36 | `wxs` | language | 14 | 605 | yes | ✅ |
| 37 | `Component.lifetimes` | frameworkOption | 14 | 143 | yes | ✅ |
| 38 | `Component.ready` | frameworkOption | 14 | 47 | no | — |
| 39 | `catchtouchmove` | directive | 13 | 187 | no | — |
| 40 | `binderror` | directive | 13 | 119 | yes | ✅ |
| 41 | `Component.options` | frameworkOption | 12 | 210 | yes | ✅ |
| 42 | `pageJson.enablePullDownRefresh` | pageJson | 12 | 142 | yes | ✅ |
| 43 | `Page.onHide` | frameworkOption | 12 | 132 | no | — |
| 44 | `Component.options.multipleSlots` | frameworkOption | 11 | 136 | yes | ✅ |
| 45 | `Page.onPullDownRefresh` | frameworkOption | 11 | 129 | no | — |
| 46 | `Component.observers` | frameworkOption | 11 | 120 | yes | ✅ |
| 47 | `pageJson.navigationBarBackgroundColor` | pageJson | 11 | 115 | no | — |
| 48 | `pageJson.navigationBarTextStyle` | pageJson | 11 | 58 | no | — |
| 49 | `bindload` | directive | 11 | 48 | yes | ✅ |
| 50 | `appJson.lazyCodeLoading` | appJson | 11 | 22 | yes | ✅ |

## Non-surface wx.* members (not part of the 505-member declaration surface)

| # | Member | Projects | Calls |
| ---: | --- | ---: | ---: |
| 1 | `saveFile` | 3 | 8 |
| 2 | `getFileInfo` | 2 | 2 |
| 3 | `lin` | 1 | 212 |
| 4 | `drawCanvas` | 1 | 32 |
| 5 | `createContext` | 1 | 26 |
| 6 | `modelContext` | 1 | 13 |
| 7 | `toTempFilePath` | 1 | 3 |
| 8 | `onAgentHandoff` | 1 | 2 |
| 9 | `onHide` | 1 | 2 |
| 10 | `onShow` | 1 | 2 |

## Top custom component tags (third-party libraries in the corpus)

| # | Tag | Projects | Uses |
| ---: | --- | ---: | ---: |
| 1 | `van-icon` | 5 | 245 |
| 2 | `van-loading` | 5 | 32 |
| 3 | `van-button` | 4 | 178 |
| 4 | `van-popup` | 4 | 60 |
| 5 | `loading` | 4 | 44 |
| 6 | `van-info` | 4 | 20 |
| 7 | `van-overlay` | 4 | 12 |
| 8 | `van-cell` | 3 | 265 |
| 9 | `van-field` | 3 | 78 |
| 10 | `van-cell-group` | 3 | 65 |
| 11 | `van-tab` | 3 | 53 |
| 12 | `van-tag` | 3 | 40 |
| 13 | `van-empty` | 3 | 36 |
| 14 | `van-tabs` | 3 | 34 |
| 15 | `van-sticky` | 3 | 19 |
| 16 | `van-card` | 3 | 18 |
| 17 | `component` | 3 | 17 |
| 18 | `van-checkbox` | 3 | 17 |
| 19 | `van-transition` | 3 | 15 |
| 20 | `van-search` | 3 | 12 |

## Weighted coverage

Recomputed 2026-11-21T11:50:26.709Z by node tools/usage-coverage.cjs from ranking.json and a fresh scan of this repository.
Weights are real corpus usage (API calls / component uses); state judgement comes from
research/usage/coverage-rules.cjs with the curated research/usage/feature-clauses.json mapping.

| Category | Weighted coverage | Features covered | Excluded (out-of-scope only) |
| --- | ---: | ---: | ---: |
| API | 51.1% | 46/170 | 22 |
| Components | 100% | 32/33 | 1 |
| Framework | 79% | 71/2016 | 13 |
| **Overall** | **87.8%** | | |

Known approximation: component coverage is judged at clause level, so touch-interaction
contracts that share a covered clause (e.g. scroll-view in RENDER-01/RENDER-03) count as
covered even when a dedicated interaction case is still pending.

Top uncovered APIs: showToast, showModal, hideLoading, showLoading, setNavigationBarTitle, getSystemInfoSync, getUserInfo, getSystemInfo, getWindowInfo, hideNavigationBarLoading, showActionSheet, hideToast, getMenuButtonBoundingClientRect, showNavigationBarLoading, worklet

Top uncovered framework features: pageJson.navigationBarTitleText, catchtap, bindclick, bindconfirm, catchtouchmove, Page.mixins, bindclose, Page.onUnload, bindblur, Page.onHide, Page.onPullDownRefresh, mut-bind:tap, App.globalData, pageJson.navigationBarBackgroundColor, bindfocus
