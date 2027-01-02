# 小驴拾遗 v2027.1.1 发布说明

- 版本：`v2027.1.1`
- 日期：2027-01-02
- 承接小驴生态 CalVer；上一已发布版本为 `v2027.1.0`
- 变更说明：[docs/v2027.1.1-change-log.md](../v2027.1.1-change-log.md)

## 本版说明

`v2027.1.1` 为小驴拾遗收尾发版（PR #137–#142）：

- **T-W4-07 PR4 共享内核端点契约**（#138）：39 端点 / 4 nonKernel 共享契约封条（`subsetSha256`）+ 4.0 schema 七类字段级 diff。
- **四原语第二批**（#139）：`src/services/inbox-recovery.ts` 手写 `BroadcastChannel` 迁 `lv-window-bus`（保留 `saved/cleared` 载荷、storage 降级、dispose 真解绑与 `senderId` 过滤）；`settings.ts` / `migrate-service.ts` / `index-store.ts` 接入 `lv-boundary-schema` 兼容读门禁（`compatVersions` + 串行 `migrate`；settings v1 旧字段、migrate v1→v2、index 无 version v0→v1、backup v1 严格解析）；未知/未来版本 fail-closed 并隔离原文到 `settings.quarantine.json` / `migrate-progress.quarantine.json` / `glean-index.quarantine.json`；6 份真实历史快照 fixtures + 加载器测试。`callBridge` 审计无遗留写调用。
- **CSS 等价瘦身与预算收紧**（#140 / #142）：`vite.config.ts` 去零引用 lightningcss 兼容变量与尾换行；`dist/index.css` 569,422→569,319 B（gzip 76,962→76,909 B）；`chunk-budget` 33 文件按 v2027.1.0 实测只降收紧，最终 main 修正 `migrate.js` 107,757/31,002 与 `workbench-preview.js` 308,718/91,592（仍低于 #140 前旧基线）。
- **kit PR2 投影同步**（#141）：同步根仓 #109 的 `lv-notice-kit` host-readonly 收口、`lv-kernel-mcp`/`lv-secret-host`/`ecosystem-bridge-kit` 日志环迁 `trimBoundedLogEntries` 与 lock（6 文件 +28/-11）。
- **依赖升级**（#137）：`playwright` 1.66.1 对齐。

不改用户原始 Markdown、预算阈值/tag；tracked `package.zip.sha256` 已按 `v2027.1.1` Release 实际资产回写。

## 生态同发版（2027.1.1）

八仓统一：T-W4-07 PR4 共享契约 8/8、四原语第二批（window-bus + 兼容读门禁）8/8、kit PR2 投影 8/8、O5 依赖、O3 CSS/预算只降、O4 清理。

## 产物

- 正式发行资产大小与 SHA-256 以 `v2027.1.1` tag CI GitHub Release 及其 `package.zip.sha256` 为准。Release：id `507092652`，published `2027-01-02T01:02:53Z`，tag `v2027.1.1`。
- `package.zip` 2,238,785 B / SHA-256 `823a40d4a4d2ba634b6c34b69038fb2ec725913d66f2142497747bb88398392e`（已按实际资产回写 tracked `package.zip.sha256`）
- `package.zip.sha256` 78 B / asset digest `c9ba03f8f7dcb6659bc1f94429c0535cd9eb41ccf613c6046e71cbe00469c0e0`
- `release-provenance.json` 14,842 B / SHA-256 `13aaa0b64c373de31aa6f78e7dc9d293fd06b78a1184a7863d1dfdcf81291b49`
- `index.css` 569,319 B / digest `6b246dcf735275439979697705df9e19249f0160e1ec37249b04ba9e1a81dd86`
- `index.js` 794,805 B / digest `d47375b7c1863e15f2b866703305b163248be3361a94f6a6a16f8a01b0d0bd83`
- `plugin.json` 3,597 B / digest `6cb5772b2de87950d9ef541a2525d9264aca4475f7fa17f9885eaaca99ed7557`

## 验证

- 版本一致：`package.json`、`plugin.json`、`src/domain/schema.ts`（`PLUGIN_VERSION`）、双语 README、双份 CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一 `2027.1.1`。
- 门禁：`pnpm check`、`pnpm build`、`pnpm check:bundle`、全量 `pnpm test`、`pnpm check:release`、`pnpm test:ecosystem:reliability`、`repro:audit`、`perf:check`、`visual:check`、`test:ui`、`check-redlines`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI。
