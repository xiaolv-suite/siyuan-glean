# 小驴拾遗 v2026.12.74 发布说明

- 版本：`v2026.12.74`
- 日期：2027-01-01
- 承接小驴生态 CalVer（2026.12.x）；上一已发布版本为 `v2026.12.72`
- 变更说明：[docs/v2026.12.74-change-log.md](../v2026.12.74-change-log.md)

## 本版说明

`v2026.12.74` 为小驴拾遗统一发版：WP2 共享 kit 收尾——同步根仓 PR #90 的 lv-ui 浅色 `--lvx-text-muted` `#26262ea3 → #26262eb0`（canvas 4.48→5.23、surface 4.63→5.44、sunken 4.30→4.99，暗色 `#ececf3a8` 不变）与 notice-kit 7 处 <12px 小字号统一 12px（`.lv-notice-more` / `.lv-notice-source-badge` / `.lv-notice-repeat` / `.lv-notice-btn` / `.lv-notice-btn--mute` / capsule-action / `.lv-entry-moon`）；Stage B `sync-kit` 更新 3 个投影与 `.lv-kit.lock.json` 哈希（PR #125，generated=54）；根仓 `wp2-whitelist.json` 清到剩 4 条已批准例外。不改用户原始 Markdown、业务代码与预算阈值，tracked `package.zip.sha256` 保持 v2026.12.72 Release 值。

## 产物（本地候选快照；正式资产以 GitHub Release 为准）

- 本地 Windows TZ=UTC 候选：`package.zip` 2,228,157 bytes / SHA-256 `22d304d689c60f1429beea9f141cd8228c6581a5c2c7ff5542d51c48655df86f`（本地快照留档；tracked sidecar 保持 v2026.12.72 官方值）
- `dist/index.js` 780,676 B（gzip 258,724 B）、`dist/index.css` 569,422 B、`dist/kernel.js` 37,442 B、`dist/plugin.json` 3,599 B（version `2026.12.74`）
- chunk-budget 33 文件 PASS（raw 3,505,330 / gzip 897,616）

## 验证

- 版本一致：`package.json`、`plugin.json`、`src/domain/schema.ts`、双语 README、双份 CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一 `2026.12.74`。
- 门禁：`pnpm check`、全量 `pnpm test`、`build`、`check:bundle`、`check:release`、`repro:audit`、`test:ui`、`check-redlines`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 复核；正式产物与 sidecar 以 `v2026.12.74` tag CI Release 为准。
