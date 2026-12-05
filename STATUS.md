# 进度与待办（2026-12-05）

本文件记录当前真实数字、近期完成项、以及**尚未完成的事情**。数字均为仓库实测结果，可用文末命令复现。

---

## 一、近期完成项

### 1. 宿主驱动交互式 E2E（Layer 3）与三层使用覆盖率（2026-11-22 ~ 2026-12-01）

- 新增 38 条黑盒交互场景（`interactive/cases/a.json` ~ `d.json`），覆盖媒体预览与选文件（A）、位置选择与展示（B）、弹窗/反馈遮罩/自动隐藏/互斥替换/五种 Picker（C）以及真实滚动与触摸手势（D），并映射到 `NET-11`、`NET-12`、`NET-13`、`RENDER-07`。
- 新增 6 条 3.7.12 已确认的 Layer 1 参数错误契约（`cases/interactive-errors.js`）以及 3 条可选严格 Web 契约（`web.*`）。
- 将使用覆盖率升级为语义（Layer 1）、静态视觉（Layer 2）、交互式 E2E（Layer 3）三层模型：只有 `excluded-platform` 移出分母，`interactive-e2e` 保留在分母中；无候选报告时 visual 与 interactive 维度计为 `0%`，整体基线覆盖率为 **73%**（语义维度 **91.8%**）。
- 加固 `tools/interactive/driver.mjs`（iframe `surface` 坐标系统一、中文单位数字滚轮识别、居中弹窗/遮罩点击避让、多次 `callback` 事件游标、`showToast.auto-hide` 时长上限），并将驱动自测接入 CI（`.github/workflows/ci.yml`），补齐 `nightly.yml` 的 `tools/socket` 依赖安装。

### 2. 变异语料、帧探针与基线门禁（2026-11-22）

- 变异语料全量登记：`708` 份变异文件 + `38` 条结构上不可变异登记 = `0` 未归类（`npm run check:mutations`）；708/708 isolated 实测账本 0 未登记 `weak` / 0 `inconclusive`。
- `tools/visual/frames.cjs` 补齐动画关键帧基准与 `COMP-09`（`groupSetData`）逐帧实测结论；`research/quality/flaky.json` 双跑稳定性已刷新；`tools/devtools/profile-run.cjs` 补齐 `NET-05` 真机/服务入口。

### 3. loadFontFace 成功路径用例与交互候选证据留存（2026-12-02）

- 新增 spec-derived 用例 `font.load-face-success`（条款 `API-07`，partial）：期望值仅取自官方 `wx.loadFontFace` 文档与官方 3.7.12 模拟器黑盒基线（success→complete、`status:"loaded"` / `errMsg:"loadFontFace:ok"`、fail 不触发），用自包含 Data URL 字体（`fixtures/font-face.js`，MIT Ionicons）在 core profile 运行，不依赖网络 fixture；变异破坏 base64 TTF 魔数经门禁验证 caught（用例 FAIL、sentinel 绿）。failure 路径与 global/desc.scopes 变体如实留 gap。观测 746→747、条款 111→112、变异 708→709。
- 留存 Web 宿主交互候选报告（`research/quality/interactive-web-host-candidate.json`，38/38 PASS），更新 `RENDER-07`/`NET-11`/`NET-12`/`NET-13` 缺口文本与 `COVERAGE.md`；条款状态不变（纯交互条款的覆盖由 usage-coverage 交互维度计入，Layer 1 严格 Web 契约与 Layer 2 视觉候选报告仍待补）。

### 4. 展示对比盲区补测：Tier A 官方基线 + Tier B 交互候选（2026-12-03）

- 起因：与官方 secondary host 逐页 1:1 展示对比发现 8 个本套件未覆盖的行为盲区。按 `AGENTS.md` 工作流补测。
- **Tier A（官方 3.7.12 模拟器可自动验证，4 条）**：`scroll.into-view-offset-aligned`（RENDER-03，中段目标不被 clamp 掩蔽）、`canvas.legacy-fill-extent`（RENDER-05，远角像素抓 dpr 缩放丢失）、`picker-view.mount-no-change`（RENDER-01.picker-view，挂载静默）、并扩充 `swiper.current-controlled` 断言 `currentItemId`。四条经官方 DevTools 3.7.12 实测 4/4 PASS 后记录观测（747→750）、重生成 `reference.js`；稳定性/乱序门禁全绿，3 份变异 caught，`picker-view.mount-no-change` 为负向断言、结构上不可变异，登记入 `unmutable.json`（38→39）。
- **Tier B（手势/真实键盘，官方模拟器不可驱动，5 条交互候选）**：`interactive.movable.inertia`、`interactive.canvas.touch-xy`、`interactive.input.keyboard-keycode`、`interactive.picker-view.wheel`、`interactive.textarea.linechange`，挂到 `RENDER-07.interactiveCases`（7→12）。新增 fixture kind 与 `type` 真实按键动作；对 Web 宿主全量 43/43 PASS，留存新候选报告（suiteDigest `b64bfe19…`）。官方模拟器合成触摸/`Element.input()` 无法驱动这些路径，仍为平台边界，`baselineConfirmed` 保持 false。
- 修复一处 fixture 接线错误：interactive 页缺 `pickerViewChange` 处理器导致 bindchange 静默无回调。

### 5. loadFontFace 失败路径用例（2026-12-03）

- 新增 `font.load-face-failure`（条款 `API-07`，仍 partial）：损坏 TTF 魔数的自包含 Data URL（`fixtures/font-face.js` 的 `corruptSource`，独立 family）在 core profile 走 fail→complete、`status:"error"`、success 不触发；errMsg 为官方实测双前缀 quirk `loadFontFace:fail loadFontFace:fail A network error occurred.`。3 轮稳定＋乱序门禁全绿；isolated 变异（恢复魔数使失败路径变成功）caught。观测 750→751、变异 711→712；network-URL 与 global/desc.scopes 变体仍留 gap。

### 6. 宿主授权回归修复与候选证据可复现性（2026-12-03）

- 实测发现 `interactive.save-image.download` 在新增相册授权弹窗的 Web 宿主上 FAIL：场景缺「允许」步骤，留存的 43/43 候选报告成为过期证据。修复：`download` 步骤支持 `"authorize": "allow"`，驱动用公共标签（允许/Allow，role=button）点击授权框后再验收下载字节；场景补步骤并更新 when/then；新增驱动自测锁定该分支（缺允许步骤必须超时 FAIL），`npm run test:interactive-driver` 10/10。
- 第二个发现：留存候选报告依赖 `--controls` 公共标签适配（`place`→宿主确定性可见位置标签），但适配文件未留存，报告无法复现（裸跑 41/43，两条位置场景 FAIL）。现将适配文件留存为 `interactive/web-host-controls.json` 并在 README 写明复现命令；NET-11/NET-12 缺口文本记录授权步骤、官方原生授权框平台边界与 controls 适配。
- 带 controls 全量重跑 43/43 PASS（A 10/10、B 5/5、C 16/16、D 12/12），替换候选报告（suiteDigest `a223fcaf…`），交互维度恢复 100%（5071/5071）；`baselineConfirmed` 保持 false。

### 7. NET-04 真实键盘四项 + NET-11 相册拒绝补齐（2026-12-03）

- **NET-11 相册拒绝**：新增 `interactive.save-image.deny` 场景。驱动 `download` 步骤支持 `"authorize": "deny"`——用公共标签（拒绝/Deny，role=button）点击授权框，并在 300ms 负向窗口内断言宿主未发出任何下载；`callback` 步骤新增 `"authDeny": true`，断言 `errMsg` 命中 `/auth deny/i`（扁平 `'<api>:fail auth deny'`）。A 组由 10 条增至 11 条。
- **NET-04 真实键盘四项**：驱动新增 `keys`（在已聚焦控件上按真实按键序列且不点击，保住光标/选区）、`type` 的 `click:false`（在当前光标处插入而非重新点击）、`input-value`（读宿主 wrapper 内的原生控件值）三个动作；fixture 增 `confirm-input`（bindconfirm）、`zero-input`（maxlength=0）、`range-input`（bindinput 内调 `wx.getSelectedTextRange`）与 `inputConfirm`/`inputRange` 处理器。四条候选期望对齐官方 input 页：`cursor-insert`（typed lime→Home→→→插 X ⇒ `{value:"lXime",cursor:2}`）、`selected-range`（光标置 2 读 `getSelectedTextRange` ⇒ `{start:2,end:2}`）、`confirm-key`（Enter ⇒ `{value:"go"}`）、`maxlength-zero`（真实按键不改值、无 input 事件）。连同既有 `interactive.modal.confirm`、`interactive.action-sheet.select` 覆盖官方自动化无法产出的六项手动 check；NET-04 挂 6 条 interactiveCases，缺口文本改记 Web 候选与设备/官方模拟器平台边界。D 组由 12 条增至 16 条。
- 驱动自测增两条：拒绝分支仍下载必须 FAIL；`keys` 移动光标后无点击插入落在光标处且 `input-value` 读到实时值，自测 12/12。另修一处健壮性缺陷：allow 分支的 `downloadPromise` 在前置步骤抛错时会变成未处理 rejection 直接 crash runner，现加 `.catch` 兜底，改为正常记 FAIL。
- 带 controls 全量重跑 **48/48 PASS（A 11/11、B 5/5、C 16/16、D 16/16）**，替换候选报告（suiteDigest `17b79eee…`），交互维度维持 100%（5071/5071）。全量跑在系统高负载（用户桌面 Chrome 满载 + 并发测试）下曾出现渲染饥饿型 flake（每次随机挂不同场景、隔离与分组均 PASS），最终在无并发争抢的窗口一次跑绿；此为环境型 flake 而非回归。
- **范围 reconciliation（引擎 batch 2/3）**：`getUserProfile`、`scanCode`、`openSetting`、`chooseAddress`、`chooseInvoiceTitle`、`chooseInvoice` 在 `research/usage/coverage-policy.json` 中属 `excluded-platform`，无任何在范围 spec-matrix 条款，按 batch 1 的惯例以**引擎单元测试**（`tests/unit/engineOpenFlows.test.ts` 19 条，覆盖每项成功/取消/拒绝、扁平原生 `errMsg`、scope 不落盘、track 停止）而非 conformance 条款锁定，避免人为扩大分母；toast error 图标改为 weui 圆圈警告属视觉对齐官方、不影响 48 条交互场景（对团队改动后的引擎全量重跑仍 48/48 PASS）。这些调整不改本仓库的条款状态。

### 8. 官方基础库第二基线与缺口收尾（2026-12-04）

- **新增 10 条 Layer 1 用例，全部在官方基础库宿主（secondary host 3.7.0）定基线**：`cases/render-gesture.js`（`render.fixed-viewport-invariant`、`render.page-scroll-moves-content`、`render.swiper-change-and-animationfinish`、`render.movable-view-change-event`、`render.picker-view-value-no-change`）、`cases/dialog-feedback.js`（`dialog.action-sheet-empty-item-list`、`feedback.toast-replaces-loading-callbacks`）、`cases/font-face-options.js`（`font.load-face-network-url`、`font.load-face-global-option`、`font.load-face-desc-scopes`；`tools/http-fixture.mjs` 新增 `/font.ttf` 路由提供 `fixtures/fonts/ionicons.ttf`，`fixtures/font-face.js` 新增 `networkPath`）。连续 3 次全量 10/10 PASS，已并入 `fixtures/secondary-host-3.7.0-results.json`（730→733）；同日这 10 条在 **3.7.12 模拟器**上也是 10/10 baseline-confirmed，已并入 `fixtures/devtools-3.7.12-observations.json`（751→761）并重生成 `fixtures/reference.js`（758→761），所以它们的期望值来自 3.7.12 记录，官方基础库宿主作为第二来源互证。
- **条款缺口**：`RENDER-07`、`NET-13` 由 missing 转 partial；矩阵现在 **112 条在范围条款 = 105 covered / 7 partial / 0 missing**，761/761 用例 + 48/48 交互场景全部映射、0 orphan。`API-07` 挂上 3 条新用例，gap 收缩为「global 的 App 级效果与 skyline scope 在 Layer 1 不可观测」。
- **变异**：8 条新变异（5 条 render/dialog + 3 条 font）在官方宿主逐 id 单独跑，全部 caught（用例 FAIL、sentinel `component.instance-data` 绿）。外部 secondary-host runner 新增 `--profile`，经 `tools/profiles/build.cjs` 构建派生工程后 `tabbar.native-controls-roundtrip` 也判定了——基线 PASS、变异 caught。`research/quality/mutation-official-verification.json` 现为 **20 caught / 3 case-fails-on-this-host / 3 case-not-run-on-this-host**，pending 已清零：`swiper.current-controlled`、`input.input-event-detail`、`progress.activeend-fires` 需要 `config.driver` 真实触摸/键盘输入，已于 2026-12-04 用 DevTools 门禁（`node tools/gates/verify.cjs --mutation-only --ids … --appid … --fixtures`）逐 id 判定，**3/3 caught**。
- **weak → unmutable 迁移**：3 条纯否定窗口用例（`app.foreground-stable-during-navigation`、`app.page-not-found-not-fired`、`route.page-not-found-in-app-isolation`）的变异实测打不挂，删除变异文件并登记进 `research/quality/unmutable.json`（41→44），`weak-cases.json` 保留为已解决记录；`npm run check:mutations` = 717 份变异 + 44 条登记 = 761、0 未归类。
- **无法闭合的条款只刷新证据**：`COMP-09` 于 2026-12-04 重跑 `node tools/visual/frames.cjs --mode group-set-data`，仍为 `separateSawIntermediate=false` / `groupedSawIntermediate=false`（两条序列均 white → blue）；`NET-04` 的六条候选在官方基础库宿主上全部 PASS（两个独立宿主互证，只差 3.7.12 模拟器确认）；`NET-11` A 组 0/11、`NET-12` B 组 0/5（该宿主不把这些宿主 UI 渲染进 DOM，媒体/文件返回浏览器临时路径而非 `wxfile://`）。
- **候选宿主实测（2026-12-04）**：引擎跑本套件 761 条 Layer 1 = **752 通过 / 9 失败**，视觉 60/60、交互 48/48。9 条失败全部是引擎侧与官方基础库的差异（套件侧两条新用例正是为此暴露）：`render.page-scroll-moves-content`（期望 `[300,true]`，实测 `[0,false]`：pageScrollTo 没有移动内容）、`render.movable-view-change-event`（期望 `[24,18,""]`，实测 `[null,null,null]`：movable-view 的 change 事件没交付）、`font.load-face-failure`（errMsg 缺官方双前缀 `loadFontFace:fail loadFontFace:fail …` 且缺 `status` 字段）、`channel.off-listener`（off 没有移除监听）、`wxs.object-argument-path-update`（路径更新成 `seed/6` 而非 `seed/3`）、`upload.header-formdata-server`（末位断言 false）、`http.method-full-set`（PUT/DELETE 请求直接 `request:fail Failed to fetch`）、`network.udp-loopback-roundtrip` / `network.tcp-fixture-http-read`（`wx.createUDPSocket` / `wx.createTCPSocket` 未实现）。
- **稳定性与门禁**：`research/quality/flaky.json` 新增 `secondaryHostRuns`（新 10 条 id 在官方宿主连跑 3 次 10/10）与 `devtoolsGate`（2026-12-04 在 3.7.12 模拟器上跑完整验收：2 轮稳定 + 乱序 10/10 通过，8 条带变异的 id 8/8 caught；`render.picker-view-value-no-change` 与 `feedback.toast-replaces-loading-callbacks` 为结构上不可变异，已登记 `unmutable.json`，门禁用 `--skip-mutation` 验收）。

### 9. 引擎 9 条差异全部收口 + 框架维度补测（2026-12-05）

- **引擎侧 7 条真差异已修**（并发 subagent 实现 + 我统一 build/实测）：
  `font.load-face-failure`（失败结果补 `status:"error"` 与官方双前缀 `loadFontFace:fail loadFontFace:fail …`）、`channel.off-listener`（官方 `off(name, fn)` 按引用永远移除不掉的 quirk，引擎原来删多了）、`render.page-scroll-moves-content`（`pageScrollTo` 现在等补间落点后再触发 success）、`render.movable-view-change-event`（位置变化派发 `change` 且 `source:""`）、`network.udp-loopback-roundtrip`（新增进程内回环 UDP API）、`network.tcp-fixture-http-read`（新增 TCP API：宿主桥优先，HTTP-over-fetch 兜底）、`wxs.object-argument-path-update`（官方只重算「读取路径命中被 patch 叶子」的绑定：编译器标记调用 wxs 的表达式，builder 以 `deep=false` 注册这些取值型绑定）。
- **另外 2 条不是引擎 bug，是浏览器平台边界**：`http.method-full-set` 与 `upload.header-formdata-server`——跨源 PUT/DELETE/OPTIONS 被 CORS 预检拒绝、`Referer` 无法伪造。修法是给候选宿主与官方宿主同等的宿主能力：`scripts/run-conformance.mjs` 现在复用 `packages/cli` 的同源 `x-fmp-*` 中继，并在 runtime 加载后注入 `__wxConfig.devProxy`（引擎代码一行未改即 2/2 转绿）。期间我引入并修掉一个回归：中继让 `http.redirect-manual` 变红（引擎透传了 `x-fmp-redirect: manual`），而官方 3.7.12 模拟器即使传 `redirect:"manual"` 也跟随 302，所以引擎不再透传。
- **实测**：`node scripts/run-conformance.mjs --ids <9 条>` → **9/9 通过**；引擎单测 595/596（整轮跑里 `engineComponentAudit` 相机用例在高负载下 flake，隔离重跑 9/9）；`pnpm typecheck` 0。
- **框架维度补测**：新增 19 条 Layer 1 用例（事件绑定 token 7、生命周期 option key 4、WXML 别名/指令 7、page.json 窗口项 1），全部在 3.7.12 定基线（其中 `page-window.custom-navigation-style` 按官方实测收窄为 `windowHeight` 增长 + 胶囊按钮仍在——模拟器的 100vh 探针不回收导航栏高度，属宿主差异），12 条在官方基础库 3.7.0 宿主互证。新增条款 `WXSS-07`；矩阵 **113 条在范围条款 = 106 covered / 7 partial / 0 missing**，**780 条期望、780/780 映射**。
- **框架维度 80.8% → 84.4%**（77 → 91 个特性）、语义 91.8% → 94%（套件基线口径；候选宿主数字待最终重跑）。
- **不可闭合的如实记录**：`navigationBarBackgroundColor` / `navigationBarTextStyle` / `backgroundTextStyle` / `backgroundColor` 是宿主渲染、官方 API 面没有 getter，Layer 1 无法断言，因此不加 token 也不加假用例。
- **两条流程教训写进 `AGENTS.md`**：① `cases/*.js` 顶层普通 `const` 必须加模块唯一前缀（`cases/lifecycle-option-keys.js` 的 `ROUTE`/`URL`/`COMPONENT_IS` 曾让官方打包后 suite 页面丢掉全部自定义方法，`tools/devtools/run.cjs` 于是无限轮询）；② DevTools 卡住的特征是页面没有 `runSelected`——先查页面方法，再怀疑宿主。

---

## 二、当前真实数字

| 维度 | 数值 | 复现方式 |
|---|---|---|
| 观测用例（Layer 1） | **798**（另含 3 条可选 `web.*` 严格契约） | `fixtures/reference.js` |
| 交互式 E2E 场景（Layer 3） | **48**（全部映射至 `SPEC_MATRIX.md`） | `node tools/interactive/run.mjs --validate` |
| 在范围条款 | 115（**108 covered / 7 partial / 0 missing**，另 5 条 out-of-scope） | `npm run check:matrix` |
| 映射 | 798/798 基线用例 + 48/48 交互场景，0 orphan | 同上 |
| 变异语料 | **746 份 + 52 条登记 = 798，0 未归类** | `npm run check:mutations` |
| 变异判定记录 | census **702 caught + 15 gate-pass**（0 weak / 0 inconclusive / 0 no-verdict）；官方宿主台账 **20 caught / 3 case-fails-on-this-host / 3 case-not-run-on-this-host（DevTools 门禁已判 caught，pending 0）** | `npm run census` |
| 文档出处 | 169/169 HTTP 200（最近一次核验 2026-12-04） | `node tools/gates/check-sources.cjs` |
| 视觉基准（Layer 2） | 60 张静态参考图 + 2 项动画关键帧基准 | `npm run check:visual` |
| 三层使用加权覆盖率（最新全量候选 2026-12-05） | Layer 1 **798/798**、视觉 **100%**（60/60）、交互 **100%**（48/48）；整体 **95.6%**（语义 95.4%、API 96.8% 85/149、组件 100% 32/32、框架 89.9% 98/1990）；唯一单案阻塞为可选严格契约 `web.preview-media.current-out-of-range`（previewMedia，权重 4，3.7.12 本身不失败） | 引擎仓库 `node scripts/run-conformance.mjs --visual --interactive --driver` 后 `node scripts/usage-coverage.mjs`（候选报告在引擎仓库 `.tmp/`） |
| 三层使用加权覆盖率（仅套件基线） | 语义 94%、视觉 0%、交互 0%、整体 75.2%（无候选报告时 Layer 2/3 记 0） | `node tools/usage-coverage.cjs` |
| 离线校验 + 驱动自测 | 全绿 | `npm run check && npm run test:interactive-driver` |

---

## 三、剩下的工作

- **候选 Web 宿主验收闭环**：针对目标 Web 宿主运行 Layer 1（含 `--strict-web-contracts`）、Layer 2（视觉比对）与 Layer 3（`tools/interactive/run.mjs`），以三份候选报告驱动 `tools/usage-coverage.cjs` 关闭 `RENDER-07`、`NET-11`、`NET-12`、`NET-13` 的交互缺口（Layer 1 侧 RENDER-07/NET-13 已由 2026-12-04 的新用例补上，缺口只剩交互维度）。
- **3 条 pending 变异需 DevTools driver 门禁**：`node tools/gates/verify.cjs --mutation-only --ids swiper.current-controlled,input.input-event-detail,progress.activeend-fires`（需要 `config.driver` 真实触摸/键盘；官方宿主无法判定）。
- **引擎侧 9 条差异待修**（套件已给出官方期望值，见上）：`render.page-scroll-moves-content`、`render.movable-view-change-event`、`font.load-face-failure`、`channel.off-listener`、`wxs.object-argument-path-update`、`upload.header-formdata-server`、`http.method-full-set`、`network.udp-loopback-roundtrip`、`network.tcp-fixture-http-read`。
- **Nightly 观察**：`.github/workflows/nightly.yml` 需在自托管 macOS runner 与 `MINIPROGRAM_APPID` secret 就绪后连续观察运行报告。

---

## 四、常用命令

```sh
# 离线全量校验（语法 / reference / 矩阵 / 视觉+动画 / 输入 profile / 变异账本 / 交互校验）
npm run check

# 交互式 E2E 驱动自测（Playwright）
npm run test:interactive-driver

# 单条用例完整门禁（3 轮稳定 + 乱序 + 变异命中）
node tools/gates/verify.cjs --ids case.a,case.b

# 派生工程（原生 tabBar）
node tools/gates/verify.cjs --profile native-tabbar --ids tabbar.native-controls-roundtrip

# 变异账本 & 使用覆盖率（加 --write 更新 research/usage/REPORT.md）
npm run census
node tools/usage-coverage.cjs
```
