# 小驴拾遗 v2026.12.75 发布说明

- 版本：`v2026.12.75`
- 日期：2027-01-01
- 承接小驴生态 CalVer（2026.12.x）；上一已发布版本为 `v2026.12.74`
- 变更说明：[docs/v2026.12.75-change-log.md](../v2026.12.75-change-log.md)

## 本版说明

`v2026.12.75` 为小驴拾遗统一发版：本仓仅同步根仓 kit #94 的共享底座投影 `src/libs/core/lv-batch-write.ts` / `lv-http.ts` / `lv-sync-safe-persist.ts` 与 `.lv-kit.lock.json`（PR #128，generated=54 不变，sourceCommit 保持 `2397956b`）；同时根仓 PR #95 的 O6 `sql-select-without-limit` 静态门禁（默认 warn + `--sql-limit-strict` / `XIAOLV_SQL_LIMIT_MODE=strict` 开关）纳入 12.75 生态基线。本仓 12.75 无业务源码改动，不改用户原始 Markdown、预算阈值；tracked `package.zip.sha256` 保持 v2026.12.74 Release 实际值（`f7d1036e458b145e6955f457d66cb46750e84a2c3ca180430675715a6f6a8709  package.zip`）。

## 产物（本地候选快照；正式资产以 GitHub Release 为准）

- 本地 Windows TZ=UTC 候选：`package.zip` 2,228,371 bytes / SHA-256 `ce825193ad6bc270405ba78ff2dd1e5740173d8b3b1e086d1fec4ac13d39e9f7`（本地快照留档；tracked sidecar 保持 v2026.12.74 官方值）
- `dist/index.js` 780,719 B（gzip 258,721 B）、`dist/index.css` 569,422 B、`dist/kernel.js` 37,442 B、`dist/plugin.json` 3,599 B（version `2026.12.75`）
- chunk-budget 33 文件 PASS

## 验证

- 版本一致：`package.json`、`plugin.json`、`src/domain/schema.ts`、双语 README、双份 CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一 `2026.12.75`。
- 门禁：`pnpm check`、全量 `pnpm test`、`build`、`check:bundle`、`check:release`、`repro:audit`、`test:ui`、`check-redlines`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 复核；正式产物与 sidecar 以 `v2026.12.75` tag CI Release 为准。
