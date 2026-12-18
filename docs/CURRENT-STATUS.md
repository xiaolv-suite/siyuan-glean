# 小驴拾遗当前状态

更新：2026-12-18（v2026.12.28 发布候选准备）。本文件是当前状态入口；旧 STATUS/HANDOFF 与路线文档保留历史，不作为当前测试或发布结论。

- 源码版本：`2026.12.28`。
- 发布/安装：当前为本地发布候选，尚未 tag / Release / 同步 6806/6807；公开 Release 与已安装版本须分别实查。
- 本版内容：不新增功能；同步共享 lv-kit K-01 通知套件零行为瘦身与 K-02 罗盘 `lv-kit-capture.js` 懒分包（备份/恢复族并入 `lv-kit-vault.js`），发布门禁白名单同步登记 `lv-kit-capture.js`；等量置换日志文案使 `dock-panel`/`highlight-view` 分包回到预算内；不改用户 Markdown，不增预算。阶段 1 项按 cut line 顺延。
- v2026.12.28 本地构建实测（`dist/index.js`、`dist/index.css`、`package.zip` 尺寸与 SHA-256）以本轮实测为准并记入根仓发版记录；本地构建 sidecar 仅供本地门禁，发行哈希以 tag CI 为准。
- 历史：v2026.12.22 Release 实际构建（Linux CI，2026-12-17）：`dist/index.js` 615303 B（gzip 197973 B）、`dist/index.css` 574378 B（gzip 77305 B）、`package.zip` 2487691 B / SHA-256 `ac6c4d3296139067066de384f86e9687034e99b9866436f1d4a7e2affda8ec30`。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test` 结果以发版记录/CI 为准；本地构建 sidecar 仅供本地门禁，发行哈希以 tag CI 为准。
- 已知边界：隔离真机走查未在本轮执行（遵守不碰 6806/6807/live）；LP5（块助手/低频工作台拆包）仍 blocked，不在本版；`chunks/dock-panel.js` gzip 与基线持平（+0 余量）。
- 下一步：等待发版授权，由 tag CI 生成正式产物与 sidecar 后再同步 6806。

## 开放待办与历史归档（G0-3，2026-12-17）

- 当前开放待办只在本文件维护；历史 TODO/ROADMAP/backlog 池已移至 [docs/archive/README.md](archive/README.md)，原路径（除特殊说明外）保留短指针。
- 归档注记：已落地/需重评代表项：T-3548（阅读断点写回已接入 ReaderTab.svelte）已落地不再排期；T-3327 OCR 原「等待 3.8.7 正式版」条件已过时（当前宿主 3.9.0），仍属未开发但需重评。开放待办只在 docs/CURRENT-STATUS.md 维护。说明：`TODO.md` 因 CI `task:ledger --check` 契约已在发布前恢复原路径。
