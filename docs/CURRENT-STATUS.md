# 小驴拾遗当前状态

更新：2026-12-18（v2026.12.28 已发布 GitHub Release）。本文件是当前状态入口；旧 STATUS/HANDOFF 与路线文档保留历史，不作为当前测试或发布结论。

- 源码版本：`2026.12.28`。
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
