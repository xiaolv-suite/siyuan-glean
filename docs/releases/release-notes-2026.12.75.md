# 小驴拾遗 v2026.12.75 发布说明

- 版本：`v2026.12.75`
- 日期：2027-01-01
- 承接小驴生态 CalVer（2026.12.x）；上一已发布版本为 `v2026.12.74`
- 变更说明：[docs/v2026.12.75-change-log.md](../v2026.12.75-change-log.md)

## 本版说明

`v2026.12.75` 为小驴拾遗统一发版：本仓仅同步根仓 kit #94 的共享底座投影 `src/libs/core/lv-batch-write.ts` / `lv-http.ts` / `lv-sync-safe-persist.ts` 与 `.lv-kit.lock.json`（PR #128，generated=54 不变，sourceCommit 保持 `2397956b`）；同时根仓 PR #95 的 O6 `sql-select-without-limit` 静态门禁（默认 warn + `--sql-limit-strict` / `XIAOLV_SQL_LIMIT_MODE=strict` 开关）纳入 12.75 生态基线。本仓 12.75 无业务源码改动，不改用户原始 Markdown、预算阈值；tracked `package.zip.sha256` 已按 v2026.12.75 Release 实际资产回写。

## 产物（正式资产以 GitHub Release 为准）

- GitHub Release `v2026.12.75`（release id 506316930，published 2027-01-01T09:31:34Z）：`package.zip` 2,228,663 B / SHA-256 `c3076d5c6188b2b2c23291bf1769cac9d71f24d3a9dfba82cd0b677caa8cf764`；`package.zip.sha256` 78 B / asset digest `11af25de98b0dfdeda82eaa505b06ca054f70add0d15263a7a2043113ba9ba89`；`release-provenance.json` 14,846 B / SHA-256 `6b59caf64dacb5982fc31cf8eb34bc6b28b704d6490e6f976c93be0c99cbd15e`；`index.css` 569,422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`、`index.js` 780,719 B / digest `8a71f7946f1522b43c318b3b76b7d37ae6b15a417c83ef5712ceb67919c3cc37`、`plugin.json` 3,599 B / digest `9932f0a4e7eab9dc6407307db0bbdaf555224c22e91c6169d22d123a7df9293f`。
- 本地 Windows TZ=UTC 候选：`package.zip` 2,228,371 bytes / SHA-256 `ce825193ad6bc270405ba78ff2dd1e5740173d8b3b1e086d1fec4ac13d39e9f7`（本地 Windows 快照留档；与 Release 字节数差 292 B、散列不同，以 Release 为准；tracked `package.zip.sha256` 已按 Release 实际资产回写）
- `dist/index.js` 780,719 B（gzip 258,721 B）、`dist/index.css` 569,422 B、`dist/kernel.js` 37,442 B、`dist/plugin.json` 3,599 B（version `2026.12.75`）
- chunk-budget 33 文件 PASS

## 验证

- 版本一致：`package.json`、`plugin.json`、`src/domain/schema.ts`、双语 README、双份 CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一 `2026.12.75`。
- 门禁：`pnpm check`、全量 `pnpm test`、`build`、`check:bundle`、`check:release`、`repro:audit`、`test:ui`、`check-redlines`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 复核；正式产物与 sidecar 以 `v2026.12.75` tag CI Release 为准。
