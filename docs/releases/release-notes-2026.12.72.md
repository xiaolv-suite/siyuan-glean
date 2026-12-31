# 小驴拾遗 v2026.12.72 发布说明

- 版本：`v2026.12.72`
- 日期：2027-01-01
- 承接小驴生态 CalVer（2026.12.x）；上一已发布版本为 `v2026.12.71`
- 变更说明：[docs/v2026.12.72-change-log.md](../v2026.12.72-change-log.md)

## 本版说明

`v2026.12.72` 为小驴拾遗统一发版：清零 39 处无 key Svelte `{#each}` 并补守门（PR #115）；统一 `isImeComposing`、资产检查 fetch 超时、外链 `noopener,noreferrer` 并接入共享 `lv-ial`/`lv-http`（PR #116/#118/#121）；同步 `ecosystem-reliability` 5 分片 + 薄 shim（PR #117，lock generated=54）；2 个胶囊 `::after` 热区扩至 `-8px` 清掉 2 条 WP2 白名单（PR #119）；新增 `repro:audit` 确定性双构建审计（PR #120）；收敛 `kernel-readonly` 与 `isKernel38Host` 薄壳（PR #122）。不改用户原始 Markdown 与预算阈值，tracked `package.zip.sha256` 保持 v2026.12.71 官方 sidecar。

## 产物（本地候选，正式资产以 GitHub Release 为准）

- 本地 Windows TZ=UTC 候选：`package.zip` 2,228,169 bytes / SHA-256 `b7433477e7010ca450562ee0f6f12b505f99e3028c747afeee0e48702a7941fe`
- `dist/index.js` 780,680 B（gzip 258,730 B）、`dist/index.css` 569,422 B、`dist/kernel.js` 37,442 B

## 验证

- 版本一致：`package.json`、`plugin.json`、`src/domain/schema.ts`、双语 README、双份 CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一 `2026.12.72`。
- 门禁：`pnpm check`、全量 `pnpm test`、`build`、`check:bundle`、`check:release`、`repro:audit`、`test:ui`、`check-redlines`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 复核。
