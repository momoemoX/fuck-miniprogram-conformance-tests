# 进度与待办（2026-11-22）

本文件记录本轮工作的完成项、当前真实数字、以及**尚未完成的事情**。数字均为仓库实测结果，可用文末命令复现；未提交的内容也未计入任何"已完成"结论。

---

## 一、今天（2026-11-22）完成的事

### 1. 变异语料与全量 isolated 账本：708/708 全部实测闭环

起点是 HEAD `4ca0c44` 的 **737 条用例、455 份变异**（282 条无变异）。现在：

| 项 | 之前（HEAD） | 现在 |
|---|---|---|
| 观测用例 | 737 | **740** |
| 变异文件 | 455 | **708** |
| 登记为"结构上不可变异" | 0 | **32** |
| 无变异且无登记 | 282 | **0** |
| 变异判定记录（isolated） | 0（无账本） | **708/708**（**691 caught / 14 gate-pass / 3 weak-known / 0 weak / 0 inconclusive / 0 no-verdict**） |

- 新增 254 份变异并通过 `npm run check:mutations`（`tools/gates/mutation-coverage.cjs`）接入 `npm run check`。
- 补齐其余 335 份变异的逐条 isolated 验证，排查并修复了 8 条 `weak` + 1 条 `inconclusive`（含 `verify.cjs` 针对哨兵自身 `component.instance-data` 自动切换备用哨兵 `app.instance`、`property.any-array` 无限递归 observer、`route.stack-limit-overflow` 栈顶页名 `s9`/`s10` 错位等）。
- `tools/gates/mutation-census.cjs`（`npm run census`）扫描 99 份报告后实现 **0 `no-verdict`、0 未登记 `weak`、0 `inconclusive`**。

### 2. 负向窗口标注（P0-2）

- `research/quality/weak-cases.json` 保留 3 条负向窗口用例（`app.foreground-stable-during-navigation`、`app.page-not-found-not-fired`、`route.page-not-found-in-app-isolation`），并在 `fixtures/spec-matrix.json` 的 `APP-02`、`APP-04` 条款说明中显式写明其为负向窗口断言，不可由夹具变异反证。

### 3. Nightly 真实一致性 CI（P1-1）

- 新增 `.github/workflows/nightly.yml`：面向自托管 macOS runner（`MINIPROGRAM_APPID` secret），启动 HTTP/WS fixture，运行 `--fixtures --chunk-size 150` 全量 + `--profile native-tabbar --ids tabbar.native-controls-roundtrip`，校验 0 失败并上传 JSON/日志 artifact。

### 4. 视图层逐帧探针与 `COMP-09` 实测（P1-2）

- 新增 `tools/visual/frames.cjs`（基于 `tools/visual/lib.cjs` 增加定时截图序列 + 帧差比对）：
  - **动画视觉基准**：录制 `state.button.loading=true` 真实动态关键帧（`maxPairDiffPixels=88`）写入 `fixtures/visual/animations.json` 与 `fixtures/visual/animations/*.png`，并接入 `npm run check:visual`（`node tools/visual/frames.cjs --verify`）。
  - **`COMP-09`（`groupSetData`）实测**：在 `components/group-probe` 加入全屏色块和 700ms 同步忙等对比（`separateSlow` vs `groupedSlow`），3.7.12 模拟器下两者帧序列均为 `white → blue`（均未绘出中间红帧），证实 3.7.12 在同步回合结束前不绘制中间态，已将实测结论写入 `SPEC_MATRIX.md` 的 `COMP-09`。

### 5. `NET-04` 人工检查标注与 `flaky.json` 刷新（P1-3 / P1-4）

- **P1-3**：在 `COVERAGE.md` 补齐 6 项 `NET-04` 人工检查逐条原因表，与 `fixtures/input-profile-3.7.12.json` 和 `npm run check:input` 保持一致。
- **P1-4**：在 3.7.12 连续执行两轮完整 740 条运行（739 默认+fixture+冷启动 + 1 `native-tabbar`），**两轮全部 740/740 PASS，0 差异**，已刷新 `research/quality/flaky.json`。

### 6. 口径统一、Out-of-Scope 汇总与 `NET-05` 入口（P2-1 / P2-2 / P2-3）

- **P2-1**：修复 `tools/spec-matrix.cjs` 与 `tools/usage-coverage.cjs` 使用同一实时扫描口径（统一为 **91.8%**），并在 `COVERAGE.md` 将历史 `72/89 (80.9%)` / `87.8%` 明确标注为历史快照。
- **P2-2**：在 `fixtures/spec-matrix.json` 与 `tools/spec-matrix.cjs` 末尾生成 `Out-of-Scope & Intentionally Excluded Capabilities` 两张汇总表（4 条 out-of-scope 条款 + Skyline / `map` / 支付 / 云开发 / 硬件传感器 / WPT 细节等有意不测清单）。
- **P2-3**：新增 `tools/devtools/profile-run.cjs --kind device|service` 脚本入口与结构化 JSON 输出，并为 `pages/profile/index.js` 补齐中断兜底；实测 `--kind service` **3/3 PASS**，`--kind device` **3/8 PASS**（模拟器不支持的硬件项错误清晰落盘）。

---

## 二、当前真实数字

| 维度 | 数值 | 复现方式 |
|---|---|---|
| 观测用例 | **740** | `fixtures/reference.js` |
| 在范围条款 | 74（**72 covered / 2 partial / 0 missing**，另 4 条 out-of-scope） | `npm run check:matrix` |
| 映射 | 740/740，0 orphan | 同上 |
| 变异语料 | **708 份 + 32 条登记 = 0 未归类** | `npm run check:mutations` |
| 变异判定记录（全量 isolated） | **708/708**（691 caught + 14 gate-pass + 3 weak-known，0 weak / 0 inconclusive / 0 no-verdict） | `npm run census` |
| 双跑稳定性（flaky.json） | **740/740**（两轮连续全量 0 差异） | `research/quality/flaky.json` |
| 文档出处 | 151/151 HTTP 200（最近一次核验 2026-11-21） | `node tools/gates/check-sources.cjs` |
| 视觉基准 | 61 张静态参考图 + 2 项动画关键帧基准 | `npm run check:visual` |
| 使用加权覆盖率 | API 93.1%（69/170）、组件 100%、框架 81.1%、整体 **91.8%**（全文档统一） | `node tools/usage-coverage.cjs` |
| 离线校验 | 全绿（239 个 JS、740 条 reference、74 条款、61 静态 + 2 动画视觉、708+32 变异） | `npm run check` |
| 提交状态 | HEAD `4ca0c44`，**待提交** | `git status --porcelain` |

---

## 三、剩下的工作

### P3　提交所有改动

- 本轮与 11-21 的全部改动均已验证通过，仅剩 git commit（等待人工确认后提交）。
- 另：`.github/workflows/nightly.yml` 需在配置自托管 macOS runner 与 `MINIPROGRAM_APPID` secret 后连续观察 7 天运行报告。

---

## 四、常用命令

```sh
# 离线全量校验（语法 / reference / 矩阵 / 视觉+动画 / 输入 profile / 变异账本）
npm run check

# 单条用例完整 6 道门禁（3 轮稳定 + 乱序 + 变异命中）
node tools/gates/verify.cjs --ids case.a,case.b

# 只跑变异（逐条 isolated，结论可引用）
node tools/gates/verify.cjs --mutation-only --ids case.a

# 派生工程（原生 tabBar）
node tools/gates/verify.cjs --profile native-tabbar --ids tabbar.native-controls-roundtrip

# 真机 / 托管服务 profile（NET-05）
node tools/devtools/profile-run.cjs --kind service --out .scratch/service.json
node tools/devtools/profile-run.cjs --kind device --out .scratch/device.json

# 视图层逐帧探针（动画 / COMP-09）
node tools/visual/frames.cjs --verify
node tools/visual/frames.cjs --mode group-set-data

# 变异账本 & 使用覆盖率
npm run census
node tools/usage-coverage.cjs
```
