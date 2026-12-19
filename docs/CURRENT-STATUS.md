# 小驴拾遗当前状态

更新：2026-12-19（已发布 `v2026.12.28`；本地候选已升版 `2026.12.29` 进入发版准备：构建、门禁与快照进行中，未 push、未打 tag）。本文件是当前状态入口；旧 STATUS/HANDOFF 与路线文档保留历史，不作为当前测试或发布结论。
- Release 实际构建（2026-12-19，v2026.12.29 tag CI Linux）：`package.zip` 2487023 B / SHA-256 `a2a8c6fdf21542ab80187dd13905428645576e436c4488f0d89013abf107aae7`；`package.zip.sha256` 已按 Release 实际资产回写，发行校验以 GitHub Release 实际资产为准（本地 Windows 快照字节不同，内容等价）。

> **发布状态口径（2026-12-19）**：已发布的是 `v2026.12.28`（GitHub Release；本机 live 仍为 `v2026.12.28`）。当前本地 HEAD（本轮文档提交前为 `435f2ab`）领先 `v2026.12.28` tag 的提交属于**下一版本本地候选**：未 push、未打新 tag、未同步 live；`package.json` / `plugin.json` / `PLUGIN_VERSION` 已统一升版 `2026.12.29`（发版准备中）。下文各条（发布/安装、本版内容、Release 实际构建）描述的是已发布 `v2026.12.28`；本地候选增量单列见文末。

- 源码版本：`2026.12.29`（发版准备中）。
- 发布/安装：v2026.12.28 已发布 GitHub Release（`package.zip` 2492848 B / SHA-256 `770af1ddccde5d2f4d4808e9c8c9f5ddb93b7f177e684d2fc7788fabcd05015e`）；本机 live 同步由后续发布流程执行，公开 Release 与已安装版本须分别实查。
- 本版内容：不新增功能；同步共享 lv-kit K-01 通知套件零行为瘦身与 K-02 罗盘 `lv-kit-capture.js` 懒分包（备份/恢复族并入 `lv-kit-vault.js`），发布门禁白名单同步登记 `lv-kit-capture.js`；等量置换日志文案使 `dock-panel`/`highlight-view` 分包回到预算内；不改用户 Markdown，不增预算。阶段 1 项按 cut line 顺延。
- v2026.12.28 Release 实际构建（Linux CI，2026-12-18）：`dist/index.js` 609308 B、`dist/index.css` 574378 B、`package.zip` 2492848 B / SHA-256 `770af1ddccde5d2f4d4808e9c8c9f5ddb93b7f177e684d2fc7788fabcd05015e`（`package.zip.sha256` 已按 Release 回填）。
- 历史：v2026.12.22 Release 实际构建（Linux CI，2026-12-17）：`dist/index.js` 615303 B（gzip 197973 B）、`dist/index.css` 574378 B（gzip 77305 B）、`package.zip` 2487691 B / SHA-256 `ac6c4d3296139067066de384f86e9687034e99b9866436f1d4a7e2affda8ec30`。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test` 结果以发版记录/CI 为准；本地构建 sidecar 仅供本地门禁，发行哈希以 tag CI 为准。
- 已知边界：隔离真机走查未在本轮执行（遵守不碰 6806/6807/live）；LP5（块助手/低频工作台拆包）仍 blocked，不在本版；`chunks/dock-panel.js` gzip 173,589 B vs 基线 173,650 B（余 61 B）。
- 下一步：live 同步与发版后复核由 lead 另行安排。

## 开放待办与历史归档（G0-3，2026-12-17）

- 当前开放待办只在本文件维护；历史 TODO/ROADMAP/backlog 池已移至 [docs/archive/README.md](archive/README.md)，原路径（除特殊说明外）保留短指针。
- 归档注记：已落地/需重评代表项：T-3548（阅读断点写回已接入 ReaderTab.svelte）已落地不再排期；T-3327 OCR 原「等待 3.8.7 正式版」条件已过时（当前宿主 3.9.0），仍属未开发但需重评。开放待办只在 docs/CURRENT-STATUS.md 维护。说明：`TODO.md` 因 CI `task:ledger --check` 契约已在发布前恢复原路径。

## 下一版本候选（已升版 2026.12.29，发版准备中：未 push、未打 tag）

- tag `v2026.12.28` 之后的本地提交：Release sidecar 回写与 Linux zip preflight CI；`dock-panel`/`highlight-view` 调试日志文案精简与重复样式去重（回补分包/样式预算余量）；Wave1 kit 同步（共享 K-03~K-06 与 sponsor-card 无损重压）；阶段 1 G-01/G-02/G-03/G-12（ReaderTab 命令上下文、批注回复/清键 `null` + 三处读改写补 `withDocLock`、「读下一篇」排除当前篇 + 阅读条/上下文胶囊 44px、`.glean-card__site-btn` ≥44px）；Q-01 弹层层级收敛到共享 `--lv-z-*` 令牌（模态映射 `lv-z-modal` 1300）。
- 以上仅为本地提交与本地验证记录，不代表已发布或已同步 live；发版仍需门禁、构建与验收复核。

## 遗留编号速查（本仓相关）

- 已发布 `v2026.12.28`：`K-01` 通知套件零行为瘦身、`K-02` 罗盘拆 `lv-kit-capture.js` 懒分包（备份/恢复归 `lv-kit-vault.js`）；`LP5`（块助手/低频工作台拆包）仍 blocked，不在本版。
- 本地候选（未发布）：`G-01` ReaderTab 命令上下文（登记 `editors` 或读上下文注册表，不依赖 `{proto:true}`）；`G-02` 批注回复/清键改 `null` + 三处读改写补 `withDocLock`；`G-03`「读下一篇」排除当前篇 + 阅读条/上下文胶囊 44px；`G-12` `.glean-card__site-btn` ≥44px；`Q-01` 层级令牌统一。
- 后移/属其他仓：`G-07` 划线转闪卡、`G-11` OCR 本仓后移项；`P-08`（人脉）、`F-07`（闪卡）、`X-04`（常用）、`E-06`（考试）为其他仓后移项；完整清单见根仓方案 §六《12.22 遗留与验证债（逐项验收清单）》。

## 12.22 NOT_TESTED 与已知验证边界

以下均为验证债，**不得写成 PASS**：
- 12.22 走查 NOT_TESTED 清单（闪卡移动复习空态、管家引导横滑、桌面 3 子项）无拾遗专属夹具；本仓 12.22 隔离真机走查未执行（遵守不碰 6806/6807/live）。
- 真机/Android 模拟器：软键盘、返回键、旋转/安全区、`(hover:none)`、真实触摸惯性未验收（AVD `coolapk` 可用，Chrome 访问评审内核待试）。
- 真实服务与多端：真实 AI provider/额度、真实高德 Key（按既有裁定暂缓）、跨设备同步冲突、双物理设备验证未验收；不得用自动化/隔离夹具替代。
- `chunks/dock-panel.js` gzip 余量为零余量收口项（12.28 发布时余 61 B；本地候选先置换等量字节，不抬基线）。
