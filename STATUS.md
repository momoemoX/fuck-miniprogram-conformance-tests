# 进度与待办（2026-12-03）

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

- 起因：与官方 wxa-runner 逐页 1:1 展示对比发现 8 个本套件未覆盖的行为盲区。按 `AGENTS.md` 工作流补测。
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

---

## 二、当前真实数字

| 维度 | 数值 | 复现方式 |
|---|---|---|
| 观测用例（Layer 1） | **751**（另含 3 条可选 `web.*` 严格契约） | `fixtures/reference.js` |
| 交互式 E2E 场景（Layer 3） | **48**（全部映射至 `SPEC_MATRIX.md`） | `node tools/interactive/run.mjs --validate` |
| 在范围条款 | 112（**105 covered / 5 partial / 2 missing**，另 4 条 out-of-scope） | `npm run check:matrix` |
| 映射 | 751/751 基线用例 + 48/48 交互场景，0 orphan | 同上 |
| 变异语料 | **712 份 + 39 条登记 = 0 未归类** | `npm run check:mutations` |
| 变异判定记录（全量 isolated） | **712/712**（691 caught + 18 gate-pass + 3 weak-known，0 weak / 0 inconclusive / 0 no-verdict） | `npm run census` |
| 文档出处 | 169/169 HTTP 200（最近一次核验 2026-12-03） | `node tools/gates/check-sources.cjs` |
| 视觉基准（Layer 2） | 61 张静态参考图 + 2 项动画关键帧基准 | `npm run check:visual` |
| 三层使用加权覆盖率（无候选报告） | 语义 **91.8%**、视觉 **0%**、交互 **0%**、整体 **73%**（API 62.5%、组件 69.5%、框架 79.3%） | `node tools/usage-coverage.cjs` |
| 离线校验 + 驱动自测 | 全绿 | `npm run check && npm run test:interactive-driver` |

---

## 三、剩下的工作

- **候选 Web 宿主验收闭环**：针对目标 Web 宿主运行 Layer 1（含 `--strict-web-contracts`）、Layer 2（视觉比对）与 Layer 3（`tools/interactive/run.mjs`），以三份候选报告驱动 `tools/usage-coverage.cjs` 关闭 `RENDER-07`、`NET-11`、`NET-12`、`NET-13` 的交互缺口。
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
