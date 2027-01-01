# 小驴拾遗 v2027.1.0 发布说明

- 版本：`v2027.1.0`
- 日期：2027-01-01
- 承接小驴生态 CalVer（2027.1.x 起步，高于上一已发布版本 `v2026.12.75`）
- 变更说明：[docs/v2027.1.0-change-log.md](../v2027.1.0-change-log.md)

## 本版说明

`v2027.1.0` 为小驴拾遗 2027.1.0 统一大版本：本仓完成 O6 SQL 无 LIMIT 9 处清零（PR #132），同步根仓 O6 默认 strict 门禁（8 仓实跑 0 命中）；完成宿主只读与有界日志四原语首批接入（PR #134）：`clip-store.ts` / `ReaderTab.svelte` 宿主只读判断统一 `isHostReadOnly(window)`，`enrich-service.ts` ai-log 50、`diagnostic-ring.ts` capacity 1..200、`backup-service.ts` 每日备份 7 份轮转、`inbox-recovery.ts` 50 槽接 `trimBoundedLogEntries`；同步根仓 kit #99/#100（四原语加固 + B8 bridge unknown fail-closed）与 kit #102（host-readonly 收口）投影及 `.lv-kit.lock.json`（generated=54 不变）；同步 `!important` 基线 6,697/138（PR #131）。不改用户原始 Markdown、预算阈值；tracked `package.zip.sha256` 已按 v2027.1.0 Release 实际资产回写。

## 生态同发版（2027.1.0）

八仓统一：SQL 无 LIMIT 清零 + O6 默认 strict、B8 unknown fail-closed、四原语加固与 8 仓只读/有界日志首批接入、雷切 JS→TS 70/70、T-W4-07 PR4 共享内核契约 fixture 与 speed 首仓接入、`!important` 6,697/138、lv-cards kernel timeout 清理。

## 产物（正式资产以 GitHub Release 为准）

- GitHub Release `v2027.1.0`（release id 506655805，published 2027-01-01T16:20:03Z）：`package.zip` 2,234,628 B / SHA-256 `d8a3a37ebbc220754318bf8cb2988ef36d2dd832aaa7d473d961f86f6c7aad60`；`package.zip.sha256` 78 B / asset digest `a821e1f73e9310589f72699cbb6364acbc07c7fdc8851ecf2c89c62fd2b25234`；`release-provenance.json` 14,842 B / SHA-256 `219082b6e35d9a5bff53c897420936b64730fb16ff2941bf500832726e7b853a`；`index.css` 569,422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`、`index.js` 784,913 B / digest `6b31c169208eeb9a6a411047ee2427d738de94e4d0bbf42688ea7f289095c934`、`plugin.json` 3,597 B / digest `c09a550860cbf4f677b22d80dc996f3bb6afd34f8841b8307a3a9a3a7f7e61ab`。
- 本地 Windows TZ=UTC 候选：`package.zip` 2,234,635 bytes / SHA-256 `b8672ef910c8f52c6cfef1387a859f487a64cb37961539cbc6875bbad0098817`（本地 Windows 快照留档；与 Release 字节数差 7 B、散列不同，以 Release 为准；tracked `package.zip.sha256` 已按 Release 实际资产回写）
- `dist/index.js` 784,913 B（gzip 260,064 B）、`dist/index.css` 569,422 B、`dist/kernel.js` 37,442 B、`dist/plugin.json` 3,597 B（version `2027.1.0`）
- chunk-budget 33 文件 PASS（raw 3,518,566 / gzip 901,602）

## 验证

- 版本一致：`package.json`、`plugin.json`、`src/domain/schema.ts`、双语 README、双份 CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一 `2027.1.0`。
- 门禁：`pnpm check`、全量 `pnpm test`、`build`、`check:bundle`、`check:release`、`repro:audit`、`test:ui`、`check-redlines`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 复核；正式产物与 sidecar 以 `v2027.1.0` tag CI Release 为准。
