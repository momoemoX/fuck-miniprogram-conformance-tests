# 进度与待办（2026-12-01）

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

---

## 二、当前真实数字

| 维度 | 数值 | 复现方式 |
|---|---|---|
| 观测用例（Layer 1） | **746**（另含 3 条可选 `web.*` 严格契约） | `fixtures/reference.js` |
| 交互式 E2E 场景（Layer 3） | **38**（全部映射至 `SPEC_MATRIX.md`） | `node tools/interactive/run.mjs --validate` |
| 在范围条款 | 78（**72 covered / 4 partial / 2 missing**，另 4 条 out-of-scope） | `npm run check:matrix` |
| 映射 | 746/746 基线用例 + 38/38 交互场景，0 orphan | 同上 |
| 变异语料 | **708 份 + 38 条登记 = 0 未归类** | `npm run check:mutations` |
| 变异判定记录（全量 isolated） | **708/708**（691 caught + 14 gate-pass + 3 weak-known，0 weak / 0 inconclusive / 0 no-verdict） | `npm run census` |
| 文档出处 | 151/151 HTTP 200（最近一次核验 2026-11-21） | `node tools/gates/check-sources.cjs` |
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
