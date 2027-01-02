# 更新日志（CHANGELOG）

## v2027.1.1 - 2027-01-02

### 2027.1.1 · 全线收尾版：T-W4-07 共享契约 + window-bus/兼容读门禁 + CSS/预算收紧 + kit PR2 投影

> 承接 `v2027.1.0`。本版为 `v2027.1.1` 收尾发版之拾遗仓（PR #137–#142）：接入 T-W4-07 PR4 共享内核端点契约与 4.0 schema 字段级 diff（#138）；四原语第二批——`inbox-recovery` 手写 `BroadcastChannel` 迁 `lv-window-bus`（storage 降级 / dispose 真解绑），settings / migrate-progress / index / backup 兼容读门禁与真实历史快照、未知/未来版本 fail-closed 隔离（#139）；`index.css` 等价瘦身 569,422→569,319 B（gzip 76,962→76,909 B）并把 `chunk-budget` 33 文件按 v2027.1.0 实测只降收紧（#140/#142）；同步根仓 #109 kit PR2 投影（#141）；`playwright` 1.66.1 对齐（#137）。不改用户原始 Markdown、版本外预算阈值/tag；tracked `package.zip.sha256` 已按 Release 实际资产回写。

- **T-W4-07 PR4 共享内核端点契约（PR #138）**：`tests/kernel-endpoint-contract.test.mjs` + 契约 fixture；共享 39 端点 / 4 nonKernel、`subsetSha256` 封条、3.9 零 diff、4.0 七类字段级 diff，4 项新增测试。
- **四原语第二批兼容读门禁 + window-bus（PR #139）**：`src/services/inbox-recovery.ts` 的 `BroadcastChannel` publish/subscribe 改走 `createWindowInvalidationBus`（信封 `reason` 保留 JSON 载荷、`senderId` 自回环过滤、storage 降级与 `dispose()` 真解绑）；`settings.ts` / `migrate-service.ts` / `index-store.ts` 接入 `parseLvBoundaryJson`（`compatVersions` + 串行 `migrate`；主档 settings v1 旧字段、migrate v1→v2、index 无 version v0→v1、backup v1 严格解析），未知/未来版本 fail-closed 并隔离 `settings.quarantine.json` / `migrate-progress.quarantine.json` / `glean-index.quarantine.json`；新增 `tests/fixtures/schema-history/`（6 份真实历史快照 + README）与 `tests/schema-history-compat.test.ts`、`tests/four-primitives-batch2.test.ts`，`tests/migrate.test.ts` 追加真实 v1/v2 快照用例。`src/` 业务代码无遗留 `callBridge(` 写调用。
- **CSS 等价瘦身与 chunk-budget 只降收紧（PR #140 / #142）**：`vite.config.ts` 构建后处理移除零引用 `--lightningcss-*` 兼容变量与 CSS 末尾换行（不改任何选择器/颜色/布局）；`dist/index.css` 569,422 B / gzip 76,962 → 569,319 B / gzip 76,909（满足根 css-budget ≤569,419 / ≤76,955）；`chunk-budget.json` 33 文件按 v2027.1.0 实测只降收紧；#142 按合并 #139+#140 后最终 main 实测修正 `chunks/migrate.js` 107,757/31,002、`chunks/workbench-preview.js` 308,718/91,592（仍低于 #140 前旧基线 114,361/32,642 与 315,520/93,816）。
- **kit PR2 投影同步（PR #141）**：同步根仓 #109 的 6 个投影/lock 文件（`src/ecosystem-bridge-kit.ts`、`src/render/lv-notice-kit.ts`、`lv-secret-host.ts`、`lv-kernel-mcp.ts`、`tests/ecosystem-reliability/_helpers.cjs`、`.lv-kit.lock.json`；每仓 +28/-11）；根仓 `check-kit --lock` 8/8 全绿。
- **依赖升级（PR #137）**：`playwright` 1.66.0→1.66.1 对齐（`@playwright/test` 已为 1.66.1）。
- **发布回执**：v2027.1.1 已发布 GitHub Release（release id 507092652，published 2027-01-02T01:02:53Z；tag CI Linux 实测 `package.zip` 2238785 B / SHA-256 `823a40d4a4d2ba634b6c34b69038fb2ec725913d66f2142497747bb88398392e`；`package.zip.sha256` 78 B / asset digest `c9ba03f8f7dcb6659bc1f94429c0535cd9eb41ccf613c6046e71cbe00469c0e0`，已按 Release 实际资产回写；`release-provenance.json` 14842 B / SHA-256 `13aaa0b64c373de31aa6f78e7dc9d293fd06b78a1184a7863d1dfdcf81291b49`；Release 另附 `index.css` 569319 B / digest `6b246dcf735275439979697705df9e19249f0160e1ec37249b04ba9e1a81dd86`、`index.js` 794805 B / digest `d47375b7c1863e15f2b866703305b163248be3361a94f6a6a16f8a01b0d0bd83`、`plugin.json` 3597 B / digest `6cb5772b2de87950d9ef541a2525d9264aca4475f7fa17f9885eaaca99ed7557`）。
- **验证口径**：`pnpm check`、`pnpm build`、`pnpm check:bundle`（chunk-budget 33 文件 PASS，raw 3,520,585 / gzip 902,223；bundle gzip 263,493 ≤ 277,868）、`GLEAN_REQUIRE_DIST=1 pnpm test`（2345/2345 passed）、`pnpm test:ecosystem:reliability`（81/81）、`repro:audit`、`perf:check`、`visual:check`、`pnpm check:release`、`GLEAN_UI_REGRESSION_STRICT=1 pnpm run test:ui`、`check-redlines`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 复核；发行资产以 `v2027.1.1` tag CI Release 为准。

## v2027.1.0 - 2027-01-01

### 2027.1.0 · 统一大版本：O6 SQL 无 LIMIT 清零 + 宿主只读/有界日志四原语接入 + kit #99/#100/#102 同步

> 承接 `v2026.12.75`。本版为 2027.1.0 统一发版之拾遗仓：O6 SQL 无 LIMIT 9 处清零并纳入根仓 O6 默认 strict；四原语首批接入（宿主只读判断统一 `isHostReadOnly(window)`，ai-log / 诊断环 / 备份轮转 / inbox 回收槽接 `trimBoundedLogEntries`）；同步根仓 kit #99/#100 四原语加固 + B8 bridge fail-closed 与 kit #102 host-readonly 收口投影；`!important` 基线同步 6,697/138。不改用户原始 Markdown、预算阈值；tracked `package.zip.sha256` 已按 Release 实际资产回写。

- **O6 SQL 无 LIMIT 清零（PR #132）**：`src/api/av.ts`、`src/api/client.ts`、`src/services/dead-link-audit-service.ts`、`enrich-service.ts`、`excerpt-service.ts`、`highlights.ts`、`library-paged-reader.ts`、`lifecycle-service.ts` 等 9 处改分片/分页 ≤64 或显式 `LIMIT`，新增 `tests/o6-sql-limit-202710.test.mjs`；根仓 O6 门禁默认 strict，8 仓实跑 0 命中。
- **四原语首批接入（PR #134）**：`src/services/clip-store.ts` 与 `src/ui/ReaderTab.svelte` 宿主只读检查替换为 `isHostReadOnly(window)`（保留文档 IAL / Protyle disabled 只读语义）；`enrich-service.ts` ai-log（50 条）、`domain/diagnostic-ring.ts`（capacity 1..200）、`backup-service.ts`（每日备份 7 份轮转）、`inbox-recovery.ts`（50 槽淘汰最旧且保护当前保存项）接 `trimBoundedLogEntries`，新增 `tests/w3-primitives-glean.test.ts`。
- **kit 投影同步（PR #132 / #133）**：同步根仓 kit #99/#100 四原语加固（`lv-boundary-schema` / `lv-bounded-log` / `lv-host-readonly` / `lv-window-bus` 与 B8 `ecosystem-bridge-kit` unknown fail-closed）及 kit #102 `lv-ai-router` / `lv-secret-host` host-readonly 收口投影；`.lv-kit.lock.json` 刷新（generated=54 不变）。
- **红线基线（PR #131）**：`scripts/important-baseline.json` 同步根仓 PR #98 的 `!important` 基线 6,697/138。
- **生态同发版（2027.1.0）**：八仓统一——SQL 无 LIMIT 清零 + O6 默认 strict、B8 unknown fail-closed、四原语加固与 8 仓只读/有界日志首批接入、雷切 JS→TS 70/70、T-W4-07 PR4 共享内核契约 fixture 与 speed 首仓接入、`!important` 6,697/138、lv-cards kernel timeout 清理。
- **本地构建（2027-01-01，Windows TZ=UTC，v2027.1.0 发版准备）**：`dist/index.js` 784,913 B（gzip 260,064 B）、`dist/index.css` 569,422 B、`dist/kernel.js` 37,442 B、`dist/plugin.json` 3,597 B（version 2027.1.0）、`package.zip` 2,234,635 B / SHA-256 `b8672ef910c8f52c6cfef1387a859f487a64cb37961539cbc6875bbad0098817`（本地 Windows 快照；`package.zip.sha256` 已按 Release 实际资产回写）；chunk-budget 33 文件 PASS（raw 3,518,566 / gzip 901,602）。
- **发布回执**：v2027.1.0 已发布 GitHub Release（release id 506655805，published 2027-01-01T16:20:03Z；tag CI Linux 实测 `package.zip` 2234628 B / SHA-256 `d8a3a37ebbc220754318bf8cb2988ef36d2dd832aaa7d473d961f86f6c7aad60`；`package.zip.sha256` 78 B / asset digest `a821e1f73e9310589f72699cbb6364acbc07c7fdc8851ecf2c89c62fd2b25234`，已按 Release 实际资产回写；`release-provenance.json` 14842 B / SHA-256 `219082b6e35d9a5bff53c897420936b64730fb16ff2941bf500832726e7b853a`；Release 另附 `index.css` 569422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`、`index.js` 784913 B / digest `6b31c169208eeb9a6a411047ee2427d738de94e4d0bbf42688ea7f289095c934`、`plugin.json` 3597 B / digest `c09a550860cbf4f677b22d80dc996f3bb6afd34f8841b8307a3a9a3a7f7e61ab`）。
- **版本与文档**：`package.json`、`plugin.json`、`src/domain/schema.ts`（`PLUGIN_VERSION`）、双语 README、根目录与 docs 下 CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md`、`docs/releases/release-notes-2027.1.0.md` 与 `docs/v2027.1.0-change-log.md` 同步 `2027.1.0`；README 仅最新 `v2027.1.0` 直显，`v2026.12.75` 移入折叠区。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm test:ecosystem:reliability`、`pnpm run repro:audit`、`pnpm test:ui`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 以实际执行日志为准；发布资产以 `v2027.1.0` tag CI Release 为准。

## v2026.12.75 - 2027-01-01

### Stage B sync-kit（kit #94）：共享底座投影与 lock 同步（本仓无业务源码改动）

> 承接 `v2026.12.74`。本版为 2026.12.75 统一发版之拾遗仓：同步根仓 kit #94 投影 `src/libs/core/lv-batch-write.ts` / `lv-http.ts` / `lv-sync-safe-persist.ts` 与 `.lv-kit.lock.json`（PR #128，generated=54 不变）；根仓 PR #95 O6 `sql-select-without-limit` 静态门禁（默认 warn + strict 开关）纳入 12.75 生态基线。本仓 12.75 无业务源码改动，不改用户原始 Markdown、预算阈值；tracked `package.zip.sha256` 已按 Release 实际资产回写。

- **Stage B sync-kit（PR #128）**：同步根仓 kit #94 投影 `lv-batch-write.ts`（默认/错误处理加固）、`lv-http.ts`（clone 超时竞争修复）、`lv-sync-safe-persist.ts`（B1 dispose/卸载前冲刷能力）与 lock 3 个哈希（generated=54，sourceCommit 保持 `2397956b`）；不新增 public 文件名，`publish.resources` 不变。
- **O6 SQL 无 LIMIT 静态门禁（根仓 PR #95）**：生态级 `sql-select-without-limit` 默认 warn + `--sql-limit-strict` / `XIAOLV_SQL_LIMIT_MODE=strict` 开关上线；本仓 12.75 无新增业务代码，复扫存量命中（含 highlightQuery IN≤200、listQuoteRoots batch 200 等）已在根仓复扫报告登记，留待后续清理/白名单。
- **本地构建（2027-01-01，Windows TZ=UTC，v2026.12.75 发版准备）**：`dist/index.js` 780,719 B（gzip 258,721 B）、`dist/index.css` 569,422 B、`dist/kernel.js` 37,442 B、`dist/plugin.json` 3,599 B（version 2026.12.75）、`package.zip` 2,228,371 B / SHA-256 `ce825193ad6bc270405ba78ff2dd1e5740173d8b3b1e086d1fec4ac13d39e9f7`（本地 Windows 快照；`package.zip.sha256` 已按 Release 实际资产回写）；chunk-budget 33 文件 PASS。
- **发布回执**：v2026.12.75 已发布 GitHub Release（release id 506316930，published 2027-01-01T09:31:34Z；tag CI Linux 实测 `package.zip` 2228663 B / SHA-256 `c3076d5c6188b2b2c23291bf1769cac9d71f24d3a9dfba82cd0b677caa8cf764`；`package.zip.sha256` 78 B / asset digest `11af25de98b0dfdeda82eaa505b06ca054f70add0d15263a7a2043113ba9ba89`，已按 Release 实际资产回写；`release-provenance.json` 14846 B / SHA-256 `6b59caf64dacb5982fc31cf8eb34bc6b28b704d6490e6f976c93be0c99cbd15e`；Release 另附 `index.css` 569422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`、`index.js` 780719 B / digest `8a71f7946f1522b43c318b3b76b7d37ae6b15a417c83ef5712ceb67919c3cc37`、`plugin.json` 3599 B / digest `9932f0a4e7eab9dc6407307db0bbdaf555224c22e91c6169d22d123a7df9293f`）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm test:ecosystem:reliability`、`pnpm run repro:audit`、`pnpm test:ui`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 以实际执行日志为准；发布资产以 `v2026.12.75` tag CI Release 为准。

## v2026.12.74 - 2027-01-01

### WP2 共享 kit 收尾：lv-ui muted 对比度 + notice-kit 12px 与 Stage B sync-kit

> 承接 `v2026.12.72`。本版为 2026.12.74 统一发版之拾遗仓：同步根仓 WP2 共享 kit 变更（lv-ui 浅色 `--lvx-text-muted` `#26262ea3 → #26262eb0`、notice-kit 7 处 <12px 字号统一 12px），Stage B `sync-kit` 更新投影与 `.lv-kit.lock.json` 哈希（generated=54）；根仓 wp2-whitelist 清到剩 4 条已批准例外。不改用户原始 Markdown、业务代码、预算阈值；tracked `package.zip.sha256` 已按 Release 实际资产回写。

- **WP2 共享 kit 同步（根仓 PR #90 / 本仓 PR #125）**：`src/libs/ui/lv-ui.css` / `src/libs/ui/lv-ui.ts` 浅色 `--lvx-text-muted` `#26262ea3 → #26262eb0`（canvas 4.48→5.23、surface 4.63→5.44、sunken 4.30→4.99；暗色 `#ececf3a8` 不变）；`src/libs/lv-notice-kit.ts` 7 处小字号统一 12px（`.lv-notice-more` / `.lv-notice-source-badge` / `.lv-notice-repeat` / `.lv-notice-btn` / `.lv-notice-btn--mute` / capsule-action / `.lv-entry-moon`）；`.lv-kit.lock.json` 同步 3 个投影哈希（generated=54）。
- **WP2 白名单收口**：根仓 `scripts/gates/wp2-whitelist.json` 8→4（清 4 条打卡 B 类项，保留 4 条已批准例外）；本仓 `wp2-gates` 0 failures / 0 unused。
- **本地构建（2027-01-01，Windows TZ=UTC，v2026.12.74 发版准备）**：`dist/index.js` 780,676 B（gzip 258,724 B）、`dist/index.css` 569,422 B、`dist/kernel.js` 37,442 B、`dist/plugin.json` 3,599 B（version 2026.12.74）、`package.zip` 2,228,157 B / SHA-256 `22d304d689c60f1429beea9f141cd8228c6581a5c2c7ff5542d51c48655df86f`（本地 Windows 快照；`package.zip.sha256` 已按 Release 实际资产回写）；chunk-budget 33 文件 PASS（raw 3,505,330 / gzip 897,616）。
- **验证口径**：`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability`、`pnpm run repro:audit`、`pnpm test:ui`、`bazaar-release-preflight`、`bazaar-check` 与 PR CI 以实际执行日志为准；发布资产以 `v2026.12.74` tag CI Release 为准。
- **发布回执**：v2026.12.74 已发布 GitHub Release（release id 506137266，published 2027-01-01T04:49:53Z；tag CI Linux 实测 `package.zip` 2228363 B / SHA-256 `f7d1036e458b145e6955f457d66cb46750e84a2c3ca180430675715a6f6a8709`；`package.zip.sha256` 78 B / asset digest `53f326a49b00a1785db93008fb5bdead357d9b0f99dfd4f1b216326a73539033`，已按 Release 实际资产回写；`release-provenance.json` 14846 B / SHA-256 `295eb661717b6b4dd808d5ceea1f4fb707d5df8ccfc3333f437026cb8f09a2cb`；Release 另附 `index.css` 569422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`、`index.js` 780676 B / digest `0bd2ad8f62f884cc1b6c0e546042d31261e47498b016327b57636ebf1ebdd935`、`plugin.json` 3599 B / digest `1313ee455ffd1ef4f772ffe6cfc16fa40254e33685e9c17cc626b90c9d454102`）。

## v2026.12.72 - 2027-01-01

### 共享原语全收口：无 key 列表、IME/超时/HTTP/IAL、WP2 热区、确定性审计与测试分片

> 承接 `v2026.12.71`。本版为 2026.12.72 统一发版之拾遗仓：清零 39 处无 key Svelte `{#each}` 并补守门测试（PR #115）；统一 `isImeComposing`、资产检查 fetch 超时与外链安全、接入 `lv-ial` / `lv-http`（PR #116/#118/#121）；同步 `ecosystem-reliability` 5 分片 + 薄 shim（PR #117，lock generated=54）；将 2 个胶囊 `::after` 热区扩至 `-8px` 清掉 2 条 WP2 白名单（PR #119）；补 `repro:audit` 双构建确定性审计与回归守卫（PR #120）；收敛 `kernel-readonly` 与 `isKernel38Host` 薄壳（PR #122）。不改用户原始 Markdown，不改预算阈值，tracked `package.zip.sha256` 已按 v2026.12.72 Release 实际资产回写。

- **无 key `{#each}` 清零（PR #115 / T-W2-13）**：`src/**/*.svelte` 39→0（16 文件），新增 `tests/t-w2-13-keyed-each.test.ts` 守门。
- **IME / fetch 超时 / 外链安全 / 共享 HTTP/IAL（PR #116/#118/#121 / T-W2-16）**：keydown IME 守卫统一走 `isImeComposing`；`checkSiyuanAssetExists` 加超时 abort，外链补 `noopener,noreferrer`；`doc-slicing` / 传输路径接入共享 `lv-ial` / `lv-http`。
- **可靠性测试分片同步（PR #117 / T-W4-02 Stage B）**：同步 `tests/ecosystem-reliability.test.cjs` 薄 shim + 6 分片文件（81/81）。
- **WP2 热区清理与确定性审计（PR #119/#120 / T-W3-11 / T-W3-03）**：2 个胶囊 `::after` 热区扩至 `-8px` 清掉 2 条 WP2 白名单；新增 `repro:audit` 双构建审计（接 CI post-test）与 `tests/wave5-deterministic-zip.test.mjs`。
- **只读与 3.8 适配器归位（PR #122 / T-W2-17）**：`kernel-readonly`（复用 `childBlocks`）与 `isKernel38Host` 收敛为共享 lv-kit 薄壳，lock generated=54。
- **实测体积（本地 TZ=UTC 全量 build）**：`dist/index.js` 780,680 raw / 258,730 gzip；`dist/index.css` 569,422 B；`dist/kernel.js` 37,442 B；`package.zip` 2,228,169 B / SHA-256 `b7433477e7010ca450562ee0f6f12b505f99e3028c747afeee0e48702a7941fe`；chunk-budget 33 文件 PASS（raw 3,505,330 / gzip 897,616）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability`、`pnpm run repro:audit`、`pnpm test:ui`（axe critical/serious=0）与 GH CI 结果见 `docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.72` tag CI Release 为准。
- **发布回执**：v2026.12.72 已发布 GitHub Release（release id 505958150，published 2027-01-01T00:07:13Z；tag CI Linux 实测 `package.zip` 2228169 B / SHA-256 `b7433477e7010ca450562ee0f6f12b505f99e3028c747afeee0e48702a7941fe`；`package.zip.sha256` 78 B / asset digest `5fda5da15bac1b359e24f65a82a658516a79b8cd710b62c5115a57d8b3fee0f8`，已按 Release 实际资产回写；`release-provenance.json` 14846 B / SHA-256 `b79e14d4bf9a5622fb8a1b4ddcff810985f244be67050444c0399bfcac403d45`；Release 另附 `index.css` 569422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`、`index.js` 780680 B / digest `67bf852ffba50e09925d965d01b504f78ddb887a4e2a650aeaed0bff7d3bc09d`、`plugin.json` 3599 B / digest `58e36b5ea32869b609f8e7aa4303f0092df804e06bf50d333b1a11f0fe95408f`）。
## v2026.12.71 - 2026-12-31

### P3 公共底座同步与 12.71 Stage B 同步

> 承接 `v2026.12.70`。本版为 2026.12.71 统一发版之拾遗仓：补齐 `__lvGleanNoticeKit` 懒分包外部化命名空间 13 个缺失导出（PR #111）；基于根仓 `4dd62d07` 执行 Stage B lv-kit 同步（lock generated=45，更新 `lv-notice-kit.ts`、`core/lv-doctor.ts`、`core/lv-shared-slots.ts` 与 6 个重建 chunk；无新增 public 文件名，`publish.resources` 不变）；同步 W5-B3 P3-2a–2g 公共底座（累计 55 键迁 canonical sharedSlots）；经孙堃批准仅刷新 `chunks/settings.js` 预算例外（raw 234,551 / gzip 64,680）并记为后续 settings 瘦身待办。不改用户原始 Markdown，tracked `package.zip.sha256` 已按 v2026.12.71 Release 实际资产回写。

- **命名空间补齐（PR #111）**：补齐 `__lvGleanNoticeKit` 外部化命名空间 13 个缺失导出并新增 `tests/w5-a5-notice-kit-namespace.test.ts`。
- **Stage B 同步底座（PR #112）**：基于根仓 `origin/master@4dd62d07` 执行 `sync-kit --emit-lock`，`generated=45`（更新 `lv-notice-kit.ts`、`core/lv-doctor.ts`、`core/lv-shared-slots.ts`、6 个重建 chunk 与 `.lv-kit.lock.json`；无新增 public 文件名）。
- **分包预算例外（经批准）**：仅 `chunks/settings.js` 按实测刷新为 raw 234,551 / gzip 64,680，`chunk-budget.json` 的 `budgetExceptions` 记录原因；其他阈值不动；后续 glean settings 瘦身待办。
- **实测体积（全量 build）**：`dist/index.js` 777,158 raw / 257,587 gzip（ratchet 上限 277,868 B 内）；`package.zip` 2,219,051 B；chunk-budget 33 文件 PASS。
- **验证口径**：`pnpm check`、全量 `pnpm test`（2309 tests）、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability`、`pnpm perf:check`、`pnpm visual:check`、`pnpm test:ui`（axe critical/serious=0）与 GH CI 结果见 `docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.71` tag CI Release 为准。
- **发布回执**：v2026.12.71 已发布 GitHub Release（release id 505420664，published 2026-12-31T13:52:23Z；tag CI Linux 实测 `package.zip` 2219053 B / SHA-256 `6c21d3f69909c926d0e773fa96a838112c8873e0ec3126634d1d24a45d841318`；`package.zip.sha256` 78 B / asset digest `9b3fe06cf68b07e1dfd6ccb6c6ef0aba1f7af244bc0c90963c99e3d89efd0dc2`，已按 Release 实际资产回写；`release-provenance.json` 14846 B / SHA-256 `9d26f064d8fb710aa7ea2747bdfc81beea4db75110b57781b36fdece7f6335c8`；Release 另附 `index.css` 569419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`、`index.js` 777158 B / digest `2d5a2af9d8aa3ed391a594cb8eac7d82ea4958faa5f35434bcfd93208e509b69`、`plugin.json` 3599 B / digest `cc5fc586e6ca6fdec7eb93e6bd56b190c67dbba925fb893fcfa9f0226fd7a48f`）。
## v2026.12.70 - 2026-12-31

### daily 分包、sharedSlots 三轮去重与 12.70 Stage B 同步

> 承接 `v2026.12.69`。本版为 2026.12.70 统一发版之拾遗仓：新增 `public/lv-kit-compass-daily.js` 共享分包（lock generated=45）；W5-B2 路径 C 三轮 `dock-panel` 复用主包 canonical `lv-ui-prefs`；基于根仓 `7bee932a` 执行 Stage B lv-kit 同步（generated=45，含 notice-kit host bridge `extractAppendIds` 修复，R10-GLEAN-1 转绿）；记录 12.70 公共项（daily 分包、P2 四波/P3-0 契约、A5 夜间体检基线）。不改用户原始 Markdown、预算 JSON 门禁与测试基线，tracked `package.zip.sha256` 已按 v2026.12.70 Release 实际资产回写。

- **W5-B2 路径 C 三轮去重（PR #107）**：`dock-panel` 通过 canonical `core/lv-shared-slots.ts` 复用主包 `lv-ui-prefs`，去掉 chunk 内重复副本。
- **Stage B 同步底座（PR #108）**：基于根仓 `origin/master@7bee932a` 执行 `sync-kit --emit-lock`，`generated=45`（新增 `public/lv-kit-compass-daily.js`；同步 `public/lv-kit-ai-hub.js`、`public/lv-kit-compass.js`、`public/lv-kit-compass-settings.js`、`core/lv-shared-slots.ts`、`lv-safe-mode.ts`、`lv-focus-trap.ts`、`lv-notice-kit.ts`、测试夹具与 lock；`plugin.json publish.resources` 42→43）；`scripts/check-release.mjs` 白名单/必备资源补 daily；新增 `tests/setup-kit-chunks.mjs` 并在 `scripts/run-tests.mjs` 预加载 daily，r9/v41 夹具补最小 `window.__LV_KIT_CHUNKS__` 桥接。
- **实测体积（全量 build）**：dist gzip 1,488,992→1,497,446（+7,454）；`dist/index.js` 773,941 raw / 256,213 gzip；`package.zip` 2,181,711→2,189,649（+7,938）；新增 `public/lv-kit-compass-daily.js` 47,518 raw / 17,056 gzip；未改预算阈值/pins/release-manifest/sidecar。
- **验证口径**：`pnpm check`、全量 `pnpm test`（2308 tests，R10-GLEAN-1 通过）、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability`、`pnpm perf:check`、`pnpm visual:check`、`pnpm test:ui`（axe critical/serious=0）与 GH CI 结果见 `docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.70` tag CI Release 为准。
- **发布回执**：v2026.12.70 已发布 GitHub Release（release id 505189553，published 2026-12-31T10:01:41Z；tag CI Linux 实测 `package.zip` 2189653 B / SHA-256 `6b6591070eed529ec1149bd638378b794c542071105acfd4a8d1451b8c6ad2c5`；`package.zip.sha256` 78 B / asset digest `fcc8623fa52262a4e9da33a2e228fcf3fbc324308dd97b58e1815c30186e2032`，已按 Release 实际资产回写；`release-provenance.json` 14844 B / SHA-256 `eb179999762e06ef4f178598c986b3007f50aa604d8a9d017acf8b22e106e55b`；Release 另附 `index.css` 569419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`、`index.js` 773941 B / digest `138eb2c06dea9090a03344f63bc2ba9f7d3aaabff7b85ae7e8f75498f77bd76e`、`plugin.json` 3599 B / digest `509fce361ef4db0ed86322be8838fcd5b5d52ce46822133abadac368f4885d57`）。
## v2026.12.69 - 2026-12-31

### 主包路径 C 瘦身与 12.69 Stage B 同步

> 承接 `v2026.12.68`。本版为 2026.12.69 统一发版之拾遗仓：W5-B2 路径 C 去掉 `lv-notice-kit` / `lv-encrypted-notebook` 的整模块命名空间重导出，按实际消费者具名导入并保持同名 `__lvGlean*` 全局注册表；基于根仓 `d993d1eb` 执行 Stage B lv-kit 同步（generated=44，新增 `core/lv-shared-slots.ts` 与 `core/lv-runtime-v2.ts`）。不改用户原始 Markdown、预算 JSON 门禁与测试基线，tracked `package.zip.sha256` 已按 v2026.12.69 Release 实际资产回写。

- **W5-B2 路径 C 主包精简（PR #103）**：`src/index.ts` 将 `import * as lvNoticeKitNamespace` / `import * as lvEncryptedNotebookNamespace` 替换为实际使用导出的具名导入（notice-kit 12 项、encrypted-notebook 7 项），构造同名 `__lvGleanNoticeKit` / `__lvGleanEncryptedNotebook` 注册表对象；其余 `__lvGlean*` 全局不变；主包 raw 781,532→768,266 B、gzip 258,120→253,996 B。
- **Stage B 同步底座**：基于根仓 `origin/master@d993d1eb` 执行 `sync-kit --emit-lock`，`generated=44`（13 个文件：`core/lv-shared-slots.ts`、`core/lv-runtime-v2.ts` 新增入投影；跨目录相对 import 按落点重写并统一无扩展名投影；同步 `public/lv-kit-ai-hub.js`、bridge/kit/gate/router/secret-host/theme/ui-prefs、测试基线、lock 与 `.gitattributes`）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 与 GH CI 结果见 `docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.69` tag CI Release 为准。
- **发布回执**：v2026.12.69 已发布 GitHub Release（release id 504794598，published 2026-12-31T02:08:45Z；tag CI Linux 实测 `package.zip` 2183244 B / SHA-256 `0db46829727aa8206b1f9a09afb5810efa482d1e71da05ed21484fed16e4be86`；`package.zip.sha256` 78 B / asset digest `ce008a5dc84d35e49b2603c8d2c43948648c7bdece45740444eab13db8045ddb`，已按 Release 实际资产回写；`release-provenance.json` 14573 B / SHA-256 `34f6c0f767dc1c697b5097f6cf017e0a2990b04fbf5a25524dad9fb0c11ffb36`；Release 另附 `index.css` 569419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`、`index.js` 775732 B / digest `21f2f7a3cfc2e557e24d6188bfef524b6235ba062b5b235e4041fd6625cd8441`、`plugin.json` 3566 B / digest `28c2ca7d5592ead824aac7b97fd9c33f8bfc33837f6b00f8d729bb3805c42703`）。
## v2026.12.68 - 2026-12-31

### 分包导出去全局泄漏、Doctor 结果卡片对比度与 Stage B 同步

> 承接 `v2026.12.67`。本版为 2026.12.68 统一发版之拾遗仓：8 个 lv-kit 分包外层 IIFE 去全局泄漏；修复 Doctor 结果卡片浅色主题对比度；同步 `lv-notice-kit` 顶栏哨兵改名；基于根仓 `526bf5dc` 执行 Stage B lv-kit 同步。不改用户原始 Markdown、预算 JSON 门禁与测试基线，tracked `package.zip.sha256` 保持 v2026.12.67 官方 sidecar。

- **W5-B3 P0 分包导出去全局泄漏（root #54）**：8 个 `public/lv-kit-*.js` 分包外层 IIFE 包裹 local 导出，消除 `__LV_KIT_CHUNK_EXPORT__` 全局泄漏，保留 `window.__LV_KIT_CHUNKS__` 与 Node `module.exports` 契约；compass 301,535 B / compass-settings 130,956 B。
- **Doctor 结果卡片对比度（root #53）**：浅色主题结果卡片状态 pill 改用语义 token（`--lv-lp-text-sub`/`--lv-lp-warn`/`--lv-b-danger`/`--lv-lp-success`），浅色对比度达标。
- **Stage B 同步底座**：基于根仓 `origin/master@526bf5dc` 执行 `sync-kit --emit-lock`，同步 8 个 `public/lv-kit-*.js`、`src/libs/lv-notice-kit.ts`（顶栏哨兵 `__LV_NONE__`→`lv-topbar-display-none`、`__LV_ABSENT__`→`lv-topbar-pinned-absent`）与 `.lv-kit.lock.json`。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability`、bazaar preflight/bazaar-check 与 GH CI 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.68` tag CI Release 为准。
- **发布回执**：v2026.12.68 已发布 GitHub Release（release id 504529757，published 2026-12-30T21:17:18Z；tag CI Linux 实测 `package.zip` 2180645 B / SHA-256 `e64cf7bd8b2c0419f8b7448b6a3b07e38c4e6f16de1ef6110d4952b85275f0e5`；`package.zip.sha256` 78 B / asset digest `b959676f81d97c3c85f6068b6579dbee242d19da6893734bf97d16009eb852d3`，已按 Release 实际资产回写；`release-provenance.json` 14573 B / SHA-256 `465906edcf424b8193a78a6c2a60729f60daf16fcc59dc4f0ee943d24e0cf949`；Release 另附 `index.css` 569419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`、`index.js` 781532 B / digest `832e9df500828d68b9fbd471b1f427b2c8d26072833e369135fa1e8f6011a1bb`、`plugin.json` 3566 B / digest `d60a6f12df765c70da7e4e4ecd967f5bc6ce7203862d8cde0a58c174b9bc16ee`）。
## v2026.12.67 - 2026-12-31

### 设置台无障碍、真实版本注入、微核注入去重与 Stage B 同步

> 承接 `v2026.12.66`。本版为 2026.12.67 统一发版之拾遗仓：修复罗盘设置台与 Doctor 区无障碍问题；补全 Doctor/关于页真实版本显示；微核 runtime 注入改为 DOM/全局 Promise 单例；含 W5-A3 fast-check 属性回归；同步根仓 794fb398 Stage B lv-kit 与 12.67-A 微核产物。不改用户原始 Markdown、预算 JSON 门禁与测试基线，tracked `package.zip.sha256` 保持官方 sidecar。

- **12.67-B 设置台 a11y（root #48）**：设置台对话框补无障碍名称；顶栏/工作台/块助手/Doctor 表单控件补可访问名称；明暗主题 accent/success/warn/danger/primary 按钮 token 调整到 WCAG AA；真实浏览器 axe 全设置 tab 36 场景 critical/serious=0。
- **12.67-A 真实版本与微核去重（root #50）**：Doctor/关于页读取 runtime Leader rank 与 shim Symbol 版本，显示真实 CalVer；wave4-canary-shim 使用 DOM `script#lv-kit-runtime-script` + 宿主 Promise 单例，8 插件并发仅 1 个 script；runtime 新 11,839 B。
- **Stage B 同步底座**：基于根仓 `origin/master@794fb398` 执行 `sync-kit --emit-lock`，同步 `public/lv-kit-compass.js`、`public/lv-kit-compass-settings.js`、`tests/ecosystem-reliability.test.cjs`、`.lv-kit.lock.json` 与 12.67-A runtime/shim/canary 产物及测试基线。
- **W5-A3 属性回归**：新增 tests/w5-a3-fast-check.test.ts，对拾遗 URL/剪藏属性做 fast-check 属性回归（仅 devDependency）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability`、bazaar preflight/bazaar-check 与 GH CI 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.67` tag CI Release 为准。
- **发布回执**：v2026.12.67 已发布 GitHub Release（release id 504386604，published 2026-12-30T18:59:49Z；tag CI Linux 实测 `package.zip` 2180826 B / SHA-256 `ec81992b624a6201544a1124e4f651f8085613132b35932163de649c405ccbb6`；`package.zip.sha256` 78 B / asset digest `922345c6aa253ce1ba87f1411736708acc553f7db9abc3888f2e4d6c2f7e0058`，已按 Release 实际资产回写；`release-provenance.json` 14573 B / SHA-256 `86b301f69d08a8b94b22ce105352e5a40c3b488baa57cc497e860a5f88d81f67`；Release 另附 `index.css` 569419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`、`index.js` 781535 B / digest `665ab91149bcd83fdf2bec9a06e4190b8dc7b2317b0dd0215078f3c65f9d4b5e`、`plugin.json` 3566 B / digest `063479589bd978bbcba80d7e85e173e34191bc214aa483778e1384a554b07269`）。
## v2026.12.66 - 2026-12-30

### 无障碍门禁、微核接入与 Stage B 同步

> 承接 `v2026.12.65`。本版为 2026.12.66 统一发版之拾遗仓：接入真实组件 axe-core 无障碍门禁（W5-A2，6 视图 × 桌面/移动 × 浅/深共 24 场景 critical/serious=0）并修复真实对比度问题；接入微核 `lv-kit-runtime.js` 与 shim 金丝雀（W5-B1）；同步根仓 88387c20 Stage B lv-kit（罗盘设置 Doctor 8 仓 SLA 反馈闭环与移动端适配）。不改用户原始 Markdown、预算 JSON 门禁与测试基线，tracked `package.zip.sha256` 保持官方 sidecar。

- **W5-A2 axe-core 无障碍门禁**：新增 tests/w5-axe-a11y.test.ts，复用隔离预览环境覆盖 resurface/library/highlights/stats/settings/context 六视图，critical/serious 必须为 0；修复 surf-foot/stat-strip/milestone-chip/funnel 透明度、streak 计数、.glean-nb 颜色与设置激活页签对比度；CSS 预算严格只降不升（index.css raw -1184/gzip -14，settings.css raw -1/gzip -5）；仅新增 devDependency `axe-core@^4.14.1`。
- **W5-B1 微核 shim 金丝雀**：接入 `lv-kit-runtime.js` 外置静态资产与共享写/只读旧全局桥，保留轻壳降级。
- **Wave 5 Stage B 同步底座**：基于根仓 `origin/master@88387c20` 执行 `sync-kit --emit-lock`，同步 `public/lv-kit-compass-settings.js` 与 `.lv-kit.lock.json`（T-W4-08 罗盘设置 Doctor 闭环）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability`、bazaar preflight/bazaar-check 与 GH CI 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.66` tag CI Release 为准。
- **发布回执**：v2026.12.66 已发布 GitHub Release（release id 504163149，published 2026-12-30T15:56:06Z；tag CI Linux 实测 `package.zip` 2179774 B / SHA-256 `e6045185f990779c72d9ff5433c489f8bab3d0bad328cd2790757f6ed7b2ecae`；`package.zip.sha256` 78 B / asset digest `d2de4a772da03a5502f08273f38048c6c4eeb3d01afea0374eea262aac5e3e1b`，已按 Release 实际资产回写；`release-provenance.json` 14573 B / SHA-256 `c4ac03b6983692ab064140bb46d71d873a543ca7d137d61a7b5a650c469c05cb`；Release 另附 `index.css` 569419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`、`index.js` 779733 B / digest `0fb11417bffdd9684231388f5e1266326f6b2883dd53af433eff293f8fedcaf5`、`plugin.json` 3566 B / digest `9e9ce14910624e29db378f4382701e377b6f5abc856f64e1519638179eefd001`）。

## v2026.12.65 - 2026-12-30

### README MCP 指南互链、只读死链体检、Playwright UI Regression 与 Stage B 同步

> 承接 `v2026.12.64`。本版为 2026.12.65 统一发版之拾遗仓：中英文 README 增加根仓 MCP 统一指南互链；设置页新增只读死链体检（当前文档 / 拾遗库来源链接离线判定与清单复制导出）；接入 Playwright 浏览器 UI Regression（onboarding 触控 + strict 守卫）；同步根仓 11d555b8 Stage B lv-kit（罗盘动作坞恢复到插件磁贴上方）。不改用户原始 Markdown、预算 JSON 门禁与测试基线。

- **README 文档互链（T-W4-04）**：中英文 README 增加小驴生态 MCP 接入与统一规范指南链接。
- **T-W4-06② 设置页只读死链体检**：只读扫描当前文档 Markdown 链接与拾遗库 `custom-clip-url`；块引用/assets 本地判定；外链默认 `offline=unverified`，仅用户显式联网探测时 HEAD/必要时 GET（8s/并发≤4），未知状态不判死；结果清单支持复制 Markdown/JSON 与导出 JSON/CSV；无任何写 API/改原文/自动修链。
- **W5-A1 Playwright UI Regression**：启用 Playwright 浏览器 UI Regression（onboarding 触控回归 + strict 守卫）。
- **Wave 4 Stage B 同步底座**：基于根仓 `origin/master@11d555b8` 执行 `sync-kit --emit-lock`，同步 `public/lv-kit-compass.js` 与 `.lv-kit.lock.json`（罗盘快捷动作坞恢复到插件磁贴上方）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability`、bazaar preflight/bazaar-check 与 GH CI 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.65` tag CI Release 为准。
- **发布回执**：v2026.12.65 已发布 GitHub Release（release id 503817506，published 2026-12-30T11:17:03Z；tag CI Linux 实测 `package.zip` 2170475 B / SHA-256 `68fd1557d125ceb37802ecdfacc163bccffa1b8dfe2050b6e616f1c41022ae6e`；`package.zip.sha256` 78 B / asset digest `ae1b0b10db605000a63921c200dcbd551674dda33597466b053530cf26544ccd`，已按 Release 实际资产回写；`release-provenance.json` 14314 B / SHA-256 `6186355277005ae8d1c6654e08b57244bdb37f8b5c4ffaa6eb3ea3678c38c063`；Release 另附 `index.css` 569457 B / digest `d5c2498df7dd910ee7954f221d57a2f658d4894f4b4412080f9e3866b7451fd5`、`index.js` 772567 B / digest `48decff77caea1e4ff0a72cf58216ac2f9700ab14b9eafe02f7bacdfa765176a`、`plugin.json` 3539 B / digest `7a8c63797b5bf1aacd04347837296dca4a4644de4abc9bcfea747000dd697d73`）。

## v2026.12.64 - 2026-12-30

### topic#203 移动端 44px 精调、Wave 4 分包命名空间与 Stage B 同步

> 承接 `v2026.12.62`。本版为 2026.12.64 统一发版之拾遗仓：完成移动端 44px 审计次级胶囊精调（30px 视觉 + 透明 44px 热区，并净零通过 chunk-budget）；完成 Wave 4 P1 分包 `__lvChunks` 16 个裸键前缀化与 DOM id 收口；同步根仓 30d1624d Stage B lv-kit（含 44px 精调）。不改用户原始 Markdown、预算 JSON 门禁与测试基线。

- **移动端 44px 审计调优（topic#203 / 孙堃 msg#23143）**：移动端筛选 chip、阅读上下文/移动阅读条胶囊、折叠阅读档位与切片时长胶囊、外观分段按钮、AI 标签合并次级按钮收紧为 30px 视觉 + 透明 `::after` 44px 触控热区；`ReaderSearch` 纯展示计数移除 44px 宽约束；为满足 chunk-budget 只降不升，组件 chunk 不新增规则、全局 `index.scss` 高优先级承接并等价清理被覆盖的无效声明（index.css raw −1146 B / gzip −11 B，reader-tab gzip −1 B，settings ±0）；桌面与既有行为不变。
- **Wave 4 P1 分包命名空间隔离**：16 个分包注册键前缀化为 `siyuan-glean:<name>`，loader 统一 `gleanChunkRegistryKey` 读写/失效/未验证预置清理，DOM 节点 id 收口到 `gleanChunkDomId`（`lv-glean-chunk-js/css-<name>`），避免与闪卡/考试/人脉裸键及节点冲突；`annotation-editor` 移除未使用默认导出以抵消前缀键字节保持 chunk-budget；新增跨插件回归测试。
- **Wave 4 Stage B 同步底座**：基于根仓 `origin/master@30d1624d`（lv-kit 44px PR #40）执行 `sync-kit --emit-lock`，同步 `public/lv-kit-compass*.js`、`src/libs/ui/lv-ui.css/ts` 与 42 项 lock/preflight 一致。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability`、bazaar preflight/bazaar-check 与 GH CI 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.64` tag CI Release 为准。

## v2026.12.62 - 2026-12-30

### Wave 4 lv-doctor 脱敏诊断闭环、Stage B 新底座与依赖收敛

> 承接 `v2026.12.61`。本版为 2026.12.62 统一发版之拾遗仓：接通 T-W4-08 lv-doctor（一键复制脱敏诊断摘要 + 预填 `bug_report.yml` Bug 反馈模板，0 Key / 0 正文，fail-closed）；同步 Wave 4 Stage B lv-kit 新底座（42 项 lock，含罗盘主区显示方式设置）；`npm-run-all → npm-run-all2@^9.1.0` 单变量切换并同步 A0 投影。不改用户原始 Markdown、预算 JSON 门禁与测试基线。

- **T-W4-08 lv-doctor 闭环**：新增 `src/services/doctor-issue-service.ts`（白名单快照、0-Key/0-正文、`assertDoctorExportSafe` fail-closed、`bug_report.yml` 预填与 URL 控长、复制降级、白名单打开）与 `library-export-service.ts` 只读采集 `collectGleanDoctorBundle`（不泄露自定义端点/模型/密钥槽名/剪藏标题正文）；`SettingsView.svelte` 诊断导出行新增双按钮并复用原匿名导出；新增 `tests/wave4-glean-lv-doctor.test.ts` 5 组契约测试。
- **Wave 4 Stage B 与依赖收敛**：根仓 `440b5494` 执行 `sync-kit --emit-lock` 刷新 42 项 lock；`public/lv-kit-compass.js` 300,102 B、`public/lv-kit-compass-settings.js` 121,535 B、`public/lv-kit-capture.js` 57,473 B；`schema`/`settings`/`index-store`/`prefs` 共享全局外置；`npm-run-all2@^9.1.0` 单变量切换；A0 投影与 lock 对齐。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability`、bazaar preflight/bazaar-check 与 GH CI 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.62` tag CI Release 为准。
- **发布回执**：v2026.12.62 已发布 GitHub Release（release id 503382722，published 2026-12-30T03:38:57Z；tag CI Linux 实测 `package.zip` 2163992 B / SHA-256 `4346e038d0a1d30abfce6363a01e5e92a94c80079236f74cd6668e057cb0c082`；本地 Windows 快照 2163992 B / SHA-256 `4346e038d0a1d30abfce6363a01e5e92a94c80079236f74cd6668e057cb0c082` 跨平台逐字节一致，以 Release 为准；`package.zip.sha256` 78 B / asset digest `adedc6b61b42f01485cc62955d9b4d6cb821a5b15da683cd9984dd4156477ab8`，已按 Release 实际资产回写；`release-provenance.json` 14314 B / SHA-256 `7bc2655b67d80c7b26297cfa0b9934f210c0ef9105f15c65ffb193e682d13327`）。

- **发布回执**：v2026.12.64 已发布 GitHub Release（release id 503612966，published 2026-12-30T08:08:53Z；tag CI Linux 实测 `package.zip` 2165210 B / SHA-256 `75f40c909cb8335b1a6d82ef618df3ada41aed4925a670ad5150893e80e0f6db`；`package.zip.sha256` 78 B / asset digest `ca8dbe7a2248452c2ecacb69627a1994a5756c0934f5d7e65a80e2d1775963a3`，已按 Release 实际资产回写；`release-provenance.json` 14314 B / SHA-256 `1b159af486afbd107a37ec7d801eccc0e292444a235c9814c569f138c1aea25d`；Release 另附 `index.css` 569457 B / digest `d5c2498df7dd910ee7954f221d57a2f658d4894f4b4412080f9e3866b7451fd5`、`index.js` 765930 B / digest `05d10d08453ec6b503ccc291c591013cfcb72c1080bc5f994f873569df75cf74`、`plugin.json` 3539 B / digest `3bd99fc3694c4a923412d695a0004f10fe86d498a82dce59acc079d95e903a1d`）。

## v2026.12.61 - 2026-12-30

### Wave 3 共享底座同步、确定性打包与拾遗拆巨石

> 承接 `v2026.12.60`。本版为 2026.12.61 统一发版之拾遗仓：同步 Wave 3 Stage B 共享 lv-kit 基线（`.lv-kit.lock.json generated=42`，kit 1.0.0 / ABI 210，source `2397956b`，新增 6 个 core 原语）并切换确定性 `package.zip` 打包（固定条目顺序/日期，`SOURCE_DATE_EPOCH` 优先，CalVer 月内锚定 12:00Z 且 2 秒单调递增，跨月不再溢出）；完成 T-W3-08 巨石治理：`reader-dialogs.js` 拆出独立 `reader-tab.js`（弹窗包 654,682 B → 192,596 B，-71%），ReaderTab/DockPanel 抽出 keyboard/speech/batch-copy 子模块，清理 `index.scss` 尾部叠层 `!important`（1455/1459，只降不升），DockPanel 读库列表分页窗口保留；不改用户原始 Markdown、预算 JSON 门禁与测试基线。

- **Wave 3 Stage B 共享底座（generated=42）**：同步 `lv-async-scope`、`lv-batch-write`、`lv-boundary-schema`、`lv-bounded-log`、`lv-host-readonly`、`lv-window-bus` 6 个新 core 原语及 `lv-notice-kit` / `lv-kit-compass` 更新与 `.lv-kit.lock.json`（source `2397956b46ce158e4eb69607b1dcce4b92fe2c2e`，kit 1.0.0 / ABI 210）；原样同步 `scripts/check-redlines.mjs` 与 `scripts/important-baseline.json`（不抬基线），并保留 `.gitattributes` 换行约束。
- **确定性打包（T-W3-03）**：`vite.config.ts` 固定 `package.zip` 条目顺序与 mtime；`SOURCE_DATE_EPOCH` 优先，三段 CalVer 在月内锚定 12:00Z 并按 DOS 2 秒步进（`2026.12.61` 不跨月溢出），同源连续构建 SHA-256 一致。
- **T-W3-08 巨石治理**：`reader-dialogs.js` 拆出独立 `reader-tab` 懒分包（reader-dialogs 654,682 B / 200,484 B gzip → 192,596 B / 58,851 B gzip，-71%；reader-tab 519,924 B / 143,454 B gzip；reader-tab.css 12,651 B / 2,737 B gzip，reader-dialogs.css 21,023 B / 3,162 B gzip）；新增 `src/ui/reader/reader-keyboard.ts`、`src/ui/reader/reader-speech.ts`、`src/ui/dock/dock-batch-copy.ts` 并同步契约测试；`index.scss` 清理尾部叠层 `!important` 与重复声明（`!important 1455/1459`，-4，只降不升）；DockPanel 大读库列表保持 `LIBRARY_RENDER_PAGE=80` 分页窗口 + 看板列分页 + 渲染计数/加载更多。
- **发布回执**：v2026.12.61 已发布 GitHub Release（release id 503122075，published 2026-12-29T22:36:35Z；tag CI Linux 实测 `package.zip` 2229137 B / SHA-256 `eb6541c87c6be8000c654ede7b084b298fa2a00e65d7d46ef2179baaed9a16f5`；本地 Windows 快照 2229137 B / SHA-256 `eb6541c87c6be8000c654ede7b084b298fa2a00e65d7d46ef2179baaed9a16f5` 跨平台逐字节一致，以 Release 为准；`package.zip.sha256` 78 B / asset digest `d703f984987c39894c5968df2f5b979b91e45a095bfce5f377b193292db3e4cb`，已按 Release 实际资产回写；`release-provenance.json` 14314 B / SHA-256 `0301e1a25ee7d42e1a496f8e12d353b9e2c04f24d6c708f6794b4b86e7562a4a`）。
- **验证与本地构建（2026-12-30，Windows，v2026.12.61 发版准备）**：`dist/index.js` 770571 B（gzip 254048 B，ratchet 上限 277868 B 余 23820 B，hard 320000 B 余 65952 B）、`dist/index.css` 570603 B、`dist/kernel.js` 33165 B、`dist/plugin.json` 3539 B（version 2026.12.61）、`package.zip` 2229137 B / SHA-256 `eb6541c87c6be8000c654ede7b084b298fa2a00e65d7d46ef2179baaed9a16f5`（本地 Windows 快照；`package.zip.sha256` 已按 Release 实际资产回写）；`pnpm check` PASS（0 errors / 0 warnings）、全量 `pnpm test` 2279 tests / 2278 pass / 0 fail / 1 skipped、`pnpm build` PASS、`pnpm check:bundle` PASS（主包 254048 B ≤ 277868 B；33 文件 raw 3639868 B / gzip 935352 B 全 PASS）、`pnpm check:release` PASS、`node scripts/check-redlines.mjs` exit 0（`!important 1455/1459`，position:fixed 17/17）、`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.61`（BAZAAR_PREFLIGHT_OK，listed=2026.12.60，zip=2229137B）与 devkit `release.py bazaar-check --repo siyuan-glean --version 2026.12.61 --path <worktree>`（BAZAAR_GATE_OK，issues=0，entries=55）通过。发布资产以 `v2026.12.61` tag CI Release 为准。

## v2026.12.60 - 2026-12-29

### URL 查重 SQL 联查、错误文案清理与共享底座

> 承接 `v2026.12.57`。本版为 v2026.12.60 统一发版之拾遗仓：剪藏 URL 查重改为单次 SQL 联查 `blocks`+`attributes` 并按规范化/规范/微信键建倒排索引（O(1) 查重，告别全库分页扫与逐篇回读属性）；迁移文案清理裸 “dry-run”，DockPanel 清除 3 处残中；同步 Wave 2 Stage B 共享 lv-kit（`.lv-kit.lock.json generated=36`，含 6 个新 core 原语）与新版 `check-redlines.mjs`；补齐 CI/元数据切片（`readme.default=README.md`、MCP 关键词、`upload-artifact` 40 位 SHA、`run-provenance: true` + 附加发布资产、`release-provenance.mjs`）。不改用户原始 Markdown、预算 JSON/门禁与测试基线。

- **URL 查重单次 SQL 联查（T-W2-08）**：`findClipUrlConflict` 主路径改为单次 SQL 联查 `blocks` + `attributes`（`custom-clip-url`/`status`/`unregistered`，上限 100,000 行），按普通/规范/微信规范化键建立倒排索引，冲突候选只做 O(1) 桶查找并按更新时间稳定取首条；仅在 SQL 未返回任何 URL 行且调用方提供插件实例时，保守回退派生索引已知 ID 的真实属性补查；移除全库 500/页分页扫描与每篇 `fetchDocMeta` 往返，保留未注册无状态跳过、`exceptDocId` 排除与回归测试。
- **i18n 与文案清理**：`migrate-service.ts` 清理裸 “dry-run” 术语，`DockPanel.svelte` 清除 3 处英文界面残中（`public/i18n/en_US.json` 同步对齐）；不改用户原始 Markdown。
- **Stage B 共享底座（generated=36）**：同步 `lv-notice-kit`、`lv-encrypted-notebook`、共享校验回归、9 个发布分包/UI 投影与 `.lv-kit.lock.json`；新增 `lv-concurrency`、`lv-ime`、`lv-kernel-readonly`、`lv-lunar`、`lv-storage-layers`、`lv-sync-safe-persist` 6 个 core 原语，ABI 210、kit 1.0.0；原样同步根仓新版 `scripts/check-redlines.mjs`（不抬基线）。
- **CI/元数据切片**：`linux-zip-preflight.yml` `upload-artifact` 锁 40 位 SHA、`setup-node` 注释修正 v7.2.0；`release.yml` 启用 `run-provenance: true` 与 `extra-release-assets: dist/index.js,dist/index.css,plugin.json`；原样同步 `scripts/release-provenance.mjs`；`plugin.json` 保持 `readme.default=README.md`、`disabledInPublish=true` 并补 MCP 等关键词。
- **发布回执**：v2026.12.60 已发布 GitHub Release（release id 502703339，published 2026-12-29T16:45:53Z；tag CI Linux 实测 `package.zip` 2196910 B / SHA-256 `242a6f93bbf7114c25a1a16b0a1ac4ba45c746e465470979d3bc45914f26f197`；本地 Windows 快照 2196910 B / SHA-256 `7a3e4d2e99e0888c6f90c5da6094d7d72cfb4a643841608fbfd4efe862fa2c5f` 字节数相同、散列不同，以 Release 为准；`package.zip.sha256` 78 B / asset digest `26bc9e7c9771e30302d7ee3a68caf259fb2b26ad9e3fc44639c9725c6540dfbe`，已按 Release 实际资产回写；`release-provenance.json` 13780 B / SHA-256 `b284cb153532a534e51fdc5419776ee3e99dc0f039b23583456af3886b356951`）。
- **验证口径**：`pnpm check`、全量 `pnpm test`（含 `tests/release-candidate.test.ts` 与 ecosystem-reliability 81/81）、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs` exit 0、`bazaar-release-preflight --tag v2026.12.60` 与 devkit `bazaar-check --version 2026.12.60` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`；发布资产以 `v2026.12.60` tag CI Release 为准。

- **本地构建（2026-12-29，Windows，v2026.12.60 发版准备）**：`dist/index.js` 769601 B（gzip 253689 B，ratchet 上限 277868 B 余 24179 B，hard 320000 B 余 66311 B）、`dist/index.css` 570886 B、`dist/kernel.js` 33165 B、`dist/plugin.json` 3478 B（version 2026.12.60）、`package.zip` 2196910 B / SHA-256 `7a3e4d2e99e0888c6f90c5da6094d7d72cfb4a643841608fbfd4efe862fa2c5f`（本地 Windows 快照留档；tracked `package.zip.sha256` 保持官方 v2026.12.57 sidecar，Release 实际资产以 tag CI 为准并回写）；`pnpm check` PASS（0 errors / 0 warnings）、`pnpm test` 2279 tests / 2278 pass / 0 fail / 1 skipped、`pnpm build` PASS、`pnpm check:bundle` PASS（主包 253689 B ≤ 277868 B；31 文件 raw 3550500 B / gzip 903615 B 全 PASS）、`pnpm check:release` PASS、`node scripts/check-redlines.mjs` exit 0、`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.60`（BAZAAR_PREFLIGHT_OK，listed=2026.12.39，zip=2196910B）与 devkit `release.py bazaar-check --repo siyuan-glean --version 2026.12.60`（BAZAAR_GATE_OK，issues=0，entries=53）通过。
## v2026.12.57 - 2026-12-29

### 同步盘写入迁出、懒分包 Svelte 运行时桥与共享底座对齐

> 承接 `v2026.12.56`。本版为 v2026.12.57 统一发版之拾遗仓：诊断环与导入临时进度迁出 `petal/` 同步目录（localStorage 小状态 ≤50KB + 独立 IndexedDB LRU；同步盘 `saveData`/`loadData` 归零）；拆出共享 Svelte 运行时桥懒分包并升级 Svelte 5.63、解除 CSS 预算死锁与测试动态发现；同步 Wave 1b 共享 lv-kit（vault 60min/内容哈希、compass 迁出 petal、encrypted-notebook fail-closed、`lv-ui` 修复）、`check-redlines.mjs` 与 CI Node 24/eco 对齐。不改用户原始 Markdown、预算 JSON/门禁与测试基线。

- **同步盘降频（T-W1-12）**：`src/services/browser-cache.ts` 提供 localStorage 小状态（总上限 50KB、LRU 淘汰、try/catch 降级）与独立 IndexedDB `siyuan-glean-cache` LRU（失败退化内存）；`src/services/diagnostic-ring.ts` 改走大缓存 LRU，不再 `loadData`/`saveData`；`src/services/import-progress.ts` ≤49KB 走小状态、超限/配额失败走大缓存，`discard` 双清；保留乐观锁/busy/超时/损坏 fail-closed；新增 `tests/wave1-glean-sync-writes.test.mjs` 验证静置 60s + 连续错误同步盘读写为 0。
- **懒分包与运行时（T-W1-02）**：共享 Svelte 运行时桥懒分包、Svelte 5.63 升级、CSS 预算解死锁、测试动态发现；主包/分包预算保持只降棘轮。
- **共享底座与卫生（Wave 1b）**：同步 lv-kit vault 60min/内容哈希、compass 迁内存/localStorage ≤50KB、encrypted-notebook fail-closed 投影、`lv-ui` strict:false 修复；原样同步 `scripts/check-redlines.mjs`（未抬基线；4 处 empty-catch-risky 改为具名 catch + console.debug）；CI 统一 Node `"24"` 并显式执行 eco/redlines/bazaar preflight。
- **本地构建（2026-12-29，Windows，v2026.12.57 发版准备）**：`dist/index.js` 766498 B（gzip 252667 B）、`dist/index.css` 570886 B、`package.zip` 2197750 B / SHA-256 `933e1f53d61a5b5b8920fb9f1f3a5a85d8112830979bcfe0f25111bc13d9a3ed`；`check:bundle` PASS（主包 252667 B ≤ 277868 B；31 文件 raw 3543565 B / gzip 901426 B 全 PASS）；全量 `pnpm test` 2277 tests / 2276 pass / 0 fail / 1 skipped；`node scripts/check-redlines.mjs` exit 0；`pnpm test:ecosystem:reliability` 81/81。
- **发布资产**：v2026.12.57 Release（2026-12-29，tag CI Linux，release id 502143962，published 2026-12-29T09:24:45Z）：`package.zip` 2197750 B / SHA-256 `e67fb5b0063269ddd3e09bb9e06c866842f053e724598e90c46666d39c820da6`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `ba489f33861da217fbe74fca9380e39c510dd8bd1a59c9341a6347d2c8d73e10`）；本地 Windows 快照 2197750 B / SHA-256 `933e1f53d61a5b5b8920fb9f1f3a5a85d8112830979bcfe0f25111bc13d9a3ed`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,780 B / SHA-256 `3745638e91d015d668fde0e835a646fe0f8863097a42513d47bdfa4ff89f9199`；独立资产 `index.css` 570,886 B / `64fb748605314e52a31688e7c3cedfe5e2f05389fe0752c1049d6fe8cb75b35d`、`index.js` 766,498 B / `b231f2d15286b4e215ad71bbbe86e4066f71f73daf24cd58734560020ae447a7`、`plugin.json` 3,452 B / `31fbb30f2632cda0da3d8f6c6cbb41992ff523abbf8dc8419bd8832b1b3cee50`。
- **验证与门禁**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs` exit 0、`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.57` 与 `release.py bazaar-check --version 2026.12.57` 结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；本地构建实测在发版记录回填，发布资产以 `v2026.12.57` tag CI Release 为准。


## v2026.12.56 - 2026-12-29

### 剪藏模板头误计正文、URL 括号来源证据与 stripMarkdown 失真修复（P0-3）

> 承接 `v2026.12.54`（上一版）。本版为 v2026.12.56 统一发版之拾遗仓：修复真实剪藏/迁移链路的 3 项 P0-3 缺陷（官方默认剪藏模板元数据行误计正文；URL 提取/对比不兼容成对括号与百分号编码；`stripMarkdown` 丢弃代码文本并把 HTML 标签属性当正文）；不改用户原始 Markdown，不改预算 JSON/门禁/测试基线，不改 lv-kit。

- **模板元数据行不再误计正文**：`src/domain/content.ts` 仅在文档开头元数据区精准跳过官方默认剪藏模板的 `- 标题 - 站点`、来源链接、摘要与 `- YYYY-MM-DD HH:mm:ss` 日期行，正文普通列表与后段模板样式行保持不动；`src/domain/url.ts` 的 `stripFrontmatter` 只匹配真正 `key: value` YAML 前言。空正文不再虚报 34 字/fulltext，10 字正文不再虚高为 46 字。
- **URL 提取/对比兼容成对括号与百分号编码**：`src/domain/url.ts` 新增 `comparableUrl` / `findMarkdownLinks` / `parseStandaloneMarkdownLink` / `trimUrlPunctuation`；`src/domain/candidate-policy.ts` 与 `src/domain/migrate.ts` 支持 Wikipedia `Mercury_(planet)` 等成对括号 URL 不再截断 `)`，pixnet 模板解码文字与 `%28/%29` 编码 href 正确匹配为 `clipper-template` 来源证据。
- **`stripMarkdown` 保留代码语义文本并剥离 HTML 标签/属性**：`src/domain/migrate.ts` 围栏/行内代码（含 4 反引号嵌套）保留内容仅去围栏与反引号；HTML 标签/属性/注释/doctype、HTML 实体、引用定义、自动链接与引用前缀按可见文本处理，代码段占位保护，避免代码密集页面字数归零或 `data-type` 等属性词虚高。
- **回归与门禁**：新增 8 个内联回归测试（`tests/content-url.test.ts`、`tests/candidate-policy.test.ts`、`tests/migrate.test.ts`）；2 个旧空正文样本改为纯图片空输入、旧「code() 被删」断言改为保留；`package.json` / `plugin.json` / `PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.56`；本地构建与门禁实测值在 build commit 回填。

- **本地构建（2026-12-29，Windows 本地构建）**：`dist/index.js` 675946 B（gzip 220476 B）、`dist/index.css` 570898 B（gzip 77045 B）、`package.zip` 2372446 B / SHA-256 `bd7e58fc5539ba77627816c62e04a380176431a5d1fdf47231c13523349955af`；`pnpm check` PASS（0 errors / 0 warnings）、`pnpm test` 2252 tests / 2251 pass / 0 fail / 1 skipped、`pnpm check:bundle` PASS（主包 220476 B ≤ 277868 B，31 文件 raw 3928582 B / gzip 1108922 B）、`pnpm check:release` PASS、`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.56` BAZAAR_PREFLIGHT_OK（listed=2026.12.54, zip=2372446B）、`release.py bazaar-check --version 2026.12.56` BAZAAR_GATE_OK。
- **发布资产**：v2026.12.56 Release（2026-12-29，tag CI Linux，release id 501754043，published 2026-12-29T02:16:08Z）：`package.zip` 2372446 B / SHA-256 `a77c3114d083bfb44ac72644394b3c0e250dcb2bbc5283a6bddb443a06143464`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `9615af42d51d93874a8c61c33bb4f179bd1f22793686003d28181048a58f954a`）；本地 Windows 快照 2372446 B / SHA-256 `bd7e58fc5539ba77627816c62e04a380176431a5d1fdf47231c13523349955af`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `69f9ed947be6a47e2298716f7a67cea49e9966ae80b5c8edc2b95e7208ab8272`；独立资产 `index.css` 570,898 B / `0551981b638c50683e0ad321147a5065473d1054afdcb503545e4b828baa240c`、`index.js` 675,946 B / `5301f86542b6278bd2e7f53436be5aa8b1cf6aaf09e9f6b36e008af3bd8d8029`、`plugin.json` 3,452 B / `61e7440286e21f5467ef0c763e9a84ab6ce9aab378a2b1e921a4a160e0f084ff`。

## v2026.12.54 - 2026-12-28

### 设置页全局搜索、SiYuan 1.3.0 兼容适配与依赖维护

> 承接 `v2026.12.53`（上一版）。本版为 v2026.12.54 统一发版之拾遗仓：设置页新增全局搜索（`/` 或 `Ctrl/Cmd+K`，覆盖 8 个分类 43 个主设置项，键盘导航、跳转与高亮、只读定位）；适配 SiYuan 1.3.0 `openTab` 可空返回；升级 5 项 minor/patch devDependencies 并暂缓 Svelte 升级（守分包只降棘轮）；修正过期状态指针。不改用户原始 Markdown，不改预算 JSON/预算基线/门禁/测试基线，不改 lv-kit。

- **设置页全局搜索**：设置页头部搜索框（`role="search"`、`aria-label`、快捷键提示）；页内 `/`（输入态不抢占、IME 保护）或 `Ctrl/Cmd+K` 聚焦；NFKC/小写/空白归一化、多词 AND、标题精确/前缀/包含/描述/别名加权排序；`Enter` 打开首命中，`ArrowUp/Down/Home/End` 导航，`Esc` 清空/退出并归还焦点；只读切换到目标分类、滚动居中、聚焦首个可操作控件并约 1.8s 高亮（reduced-motion 瞬时）；折叠 `<details>` 自动展开，条件字段未渲染时回退所属开关组；搜索态仅 CSS 隐藏不卸载长任务面板，不写设置、不清草稿。
- **SiYuan 1.3.0 兼容适配**：`openTab()` 可空返回加守卫——阅读页签失败回退同一篇原生文档，工作台页签失败返回 null 并提示；新增 2 项回归。
- **依赖维护**：升级 5 项 minor/patch devDependencies（Vite 8.4.6 / plugin-svelte 7.4.0 / sass 1.109.0 / svelte-check 4.8.2 / @types/node 26.6.12）；Svelte 5.62+ 注入 `init-operations` 使 5 个独立 IIFE 分包超 only-decrease 棘轮，Svelte 单包暂缓升级留 OPEN（不改预算 JSON/门禁/测试基线）。
- **文档与验证**：修正 G-01/G-02/G-03/G-12/Q-01 过期状态指针（已随 v2026.12.29 发布）；`package.json` / `plugin.json` / `PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.54`；`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability`、bazaar preflight 结果见当前状态与就绪文档；本地构建实测值在 build commit 回填。

- **本地构建（2026-12-28，Windows 本地构建）**：`dist/index.js` 673076 B（gzip 219273 B）、`dist/index.css` 570898 B（gzip 77045 B）、`package.zip` 2360294 B / SHA-256 `c184220e166e31a618f1c4e380070f6e187fae975d03176266538770247caaa7`；`pnpm check` PASS（0 errors / 0 warnings）、`pnpm test` 2244 tests / 2243 pass / 0 fail / 1 skipped、`pnpm check:bundle` PASS（主包 219273 B ≤ 277868 B，31 文件 raw 3904084 B / gzip 1098334 B）、`pnpm check:release` PASS、`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.54` BAZAAR_PREFLIGHT_OK（listed=2026.12.53, zip=2360294B）。
- **发布资产**：v2026.12.54 Release（2026-12-28，tag CI Linux，release id 501165022，published 2026-12-28T16:41:22Z）：`package.zip` 2360294 B / SHA-256 `d657f0c2fe3b73f926ed75a774899d29f7fe3b1bd71b4feda9b4e7688b3cd455`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `eab5ee7c096b71e525ebcd2f89c8ae7fe0e695be0202f9c65af0ea3dfae7c34c`）；本地 Windows 快照 2360294 B / SHA-256 `c184220e166e31a618f1c4e380070f6e187fae975d03176266538770247caaa7`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `2d2c6b868db589698fb0b0d52a04e2fa5313c010846a545b62df4f7a413e0c5c`；独立资产 `index.css` 570,898 B / `0551981b638c50683e0ad321147a5065473d1054afdcb503545e4b828baa240c`、`index.js` 673,076 B / `373635a2211c4635f561e380903e49e816741250c27a1edb90c198d3fba96eda`、`plugin.json` 3,452 B / `32d2793c9a293252d1f2f957b1678486758417f04ca2b7979251d7dec31ed7a9`。

## v2026.12.53 - 2026-12-28

### 阅读器正文两端对齐与阅读列宽自由拉伸（热修）

> 承接 `v2026.12.52`（上一版）。本版为 v2026.12.53 三仓热修发版之拾遗仓：阅读器正文段落两端对齐（标题/引用/列表/代码/表格与编辑模式不受影响）；阅读列宽可自由拉伸——纸面左右拖拽手柄 + 外观面板自由宽度滑杆（640–1600px）、px 读数、恢复默认并持久化到偏好；移动端保持全宽不显示手柄与滑块。不改用户原始 Markdown，不改预算 JSON/预算基线/门禁/测试基线，不改 lv-kit，不改版本以外的既有功能。

- **阅读器正文两端对齐**：仅阅读模式正文段落启用 `text-align: justify` + `text-justify: inter-ideograph`，标题/列表/代码块/表格/引用、编辑模式与原网页不受影响。
- **阅读列宽自由拉伸**：`ReaderAppearance` 新增 `custom` 宽度与 `widthPx`（640–1600，normalize/clamp，持久化到既有 ui prefs）；阅读器正文纸面左右边缘提供拖拽手柄（pointer + 键盘 ←/→/Shift/Home），外观面板提供自由宽度滑块、px 读数与恢复默认；移动/粗指针隐藏手柄与滑块；样式落 `src/index.scss`（`reader-dialogs.css` 懒分包预算零余量，`index.css` 仍有基线余量，`check:bundle` PASS）。
- **测试与验证**：更新/新增 `tests/reader.test.ts`、`tests/prefs.test.ts`、`tests/ui-prefs.test.ts`、`tests/1241-glean-reading-reliability.test.ts` 等回归；中英文 i18n 新增 3 键（`zh_CN.json`/`en_US.json`）；`package.json` / `plugin.json` / `PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.53`；`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见当前状态与就绪文档；本地构建实测值在 build commit 回填。

- **本地构建（2026-12-28，Windows 本地构建）**：`dist/index.js` 676719 B（gzip 220576 B）、`dist/index.css` 568754 B（gzip 76648 B）、`package.zip` 2361390 B / SHA-256 `e37aa05572377b6029bbd8f8325e442869f795961105ec09b47e15fc6e4cd5d9`（本地快照留档）；`check:bundle` PASS（主包 220576 B ≤ 277868 B，余 57292 B），31 个分包/CSS 门禁文件全 PASS（raw 3896383 B、gzip 1100798 B）；`pnpm test` 2236 tests / 2235 pass / 0 fail / 1 skipped；`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability` 81/81、`tests/release-candidate.test.ts` 3/3、`bazaar-release-preflight --tag v2026.12.53` BAZAAR_PREFLIGHT_OK 均通过。
- **发布资产**：v2026.12.53 Release（2026-12-28，tag CI Linux，release id 500586615，published 2026-12-28T08:54:02Z）：`package.zip` 2361390 B / SHA-256 `5a9c51e85046921d559c23a2dd3acdd33d37c9fd78f7be12260c60a567f4d00c`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `9874f5dad2923f035e39e4d75d19861eb5aeac3ced0ca22028f37064f0c3867f`）；本地 Windows 快照 2361390 B / SHA-256 `e37aa05572377b6029bbd8f8325e442869f795961105ec09b47e15fc6e4cd5d9`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `a1896b5580f070b45a720917f610d593965cb10373d2dc8b29578b0f21079922`。

## v2026.12.52 - 2026-12-28

### 高亮/划线直转原位属性闪卡（G-07）与 12.52 维护（拾遗）

> 承接 `v2026.12.51`（上一版）。本版为 v2026.12.52 统一发版之拾遗仓：高亮/划线在闪卡已安装且来源文档/块合法时直转原位属性闪卡（免建独立卡片文档），补齐 G-07；清理 CURRENT-STATUS 过期遗留指针并升级 GitHub Actions 依赖组；不改用户原始 Markdown、不改预算 JSON/预算基线、不改门禁与测试基线。

- **划线直转原位属性闪卡（G-07）**：`src/services/highlight-pipeline-service.ts` 复用既有 `flashcard-service` 原位制卡入口（`confirmInPlaceFlashcard` / `createFlashcardSession`），向高亮/划线来源块写入 `custom-riff-title`、`custom-lv-source="siyuan-glean"`、`custom-lv-carded` 并调用 `addRiffCards` 入组，不再为高亮新建独立卡片文档；来源块无效/来源变化时回退既有闪卡桥接，未安装闪卡时不写原位属性并保留剪贴板降级；原位写链失败如实失败、不回退独立卡片，避免重复制卡；新增 3 项 `tests/highlight-pipeline-service.test.ts` 回归（原位成功/未装闪卡/入组失败）。
- **文档与依赖维护**：`docs/CURRENT-STATUS.md` 清理旧《12.22 遗留与验证债》§六 与过期后移指针（`G-07` 标已交付，`G-11` 保留待重评；`F-07`/`F-08`/`E-06`/`X-04` 标已闭环并移除）；GitHub Actions 依赖组 6 项升级（PR #23：`codeql-action`、`checkout`、`pnpm/action-setup`、`setup-node`、`upload-artifact`）。
- **文档与验证**：`package.json` / `plugin.json` / `PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.52`；`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见当前状态与就绪文档；本地构建实测值在 build commit 回填。

- **本地构建（2026-12-28，Windows 本地构建）**：`dist/index.js` 676468 B（gzip 220468 B）、`dist/index.css` 566999 B（gzip 76265 B）、`package.zip` 2358364 B / SHA-256 `399080dac157f2f875e0b85c4657e2b9bfbced961d05f0a8db63c5d8e3801939`（本地快照留档）；`check:bundle` PASS（主包 220468 B ≤ 277868 B，余 57400 B），31 个分包/CSS 门禁文件全 PASS（raw 3887773 B、gzip 1098357 B）；`pnpm test` 2235 tests / 2234 pass / 0 fail / 1 skipped；`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability` 81/81、`tests/release-candidate.test.ts` 3/3、`bazaar-release-preflight --tag v2026.12.52` BAZAAR_PREFLIGHT_OK 均通过。
- **发布资产**：v2026.12.52 Release（2026-12-28，tag CI Linux，release id 500408658，published 2026-12-28T05:43:57Z）：`package.zip` 2358364 B / SHA-256 `5520b89c1059060d1c2fd339ded5c74e297eaff37c2d272f37d4fd8b4448fb47`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `43cfaaa01c041082941a2f07afa6f62015243e8d8935f9832b07743ac10c47ff`）；本地 Windows 快照 2358364 B / SHA-256 `399080dac157f2f875e0b85c4657e2b9bfbced961d05f0a8db63c5d8e3801939`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `b294a72fba9669a949334b282ef2cde756459624adf3d5a1edab67dd67f7c3f8`。

## v2026.12.51 - 2026-12-28

### 移动端防自动聚焦精修、A3 样式瘦身与 lv-kit 548af397 同步（拾遗）

> 承接 `v2026.12.50`（上一版）。本版为 v2026.12.51 统一发版之拾遗仓：增加移动端/粗指针自动聚焦守卫并精修移动端阅读条、搜索与顶栏间距；完成 A3 审计返修并瘦身 `index.css` 令牌/重复自回退，将分包 CSS 纳入只读预算门禁；同步 `lv-kernel-mcp` union `schema.type` 校验与 `lv-kit` 548af397 加固；不改用户原始 Markdown、不改 `bundle-budget.json`。

- **移动端自动聚焦守卫与密度精修**：新增 `shouldAutoFocusOnOpen()`，粗指针或 `max-width:680px` 下弹窗/面板/异步回填不再自动聚焦弹出软键盘（显式点击仍可聚焦）；清理死选择器、取消批注编辑焦点定时器并统一移动阅读条/搜索/顶栏间距；新增 `tests/topic151-mobile-density.test.ts` 与 `tests/a11y-glean-styles.test.ts` 覆盖。
- **A3 审计返修与 CSS 瘦身**：`index.scss`/`tokens.scss` 去重与令牌收敛，恢复正常作用域 8 个宿主桥接别名；`check-chunk-budget.mjs` 将 `dist/chunks/*.css` 纳入只读棘轮并同步 `chunk-budget.json` 记录（未改 `bundle-budget.json`）。
- **共享底座同步**：同步 `lv-kernel-mcp` union `schema.type` 校验与 `lv-kit` 548af397 加固投影（sync-kit PR #41）；不改用户原始 Markdown 与业务行为。
- **文档与验证**：`package.json` / `plugin.json` / `PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.51`；`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见当前状态与就绪文档；本地构建实测值在 build commit 回填。
- **发布资产**：v2026.12.51 Release（2026-12-28，tag CI Linux，release id 500171030，published 2026-12-28T00:34:03Z）：`package.zip` 2354316 B / SHA-256 `5960f98420f5b2835dbe12d53de2a9865ed19d8eb6f5a650d1ffb5bd0e87e44c`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `16ce395fb248d13596997e8d8d3b2745cccd8b5fa35e3e84cc9b69f5c26c4a52`）；本地 Windows 快照 2354316 B / SHA-256 `c541fc7288c7e089f9331203230c9280e4626f90b0cdc7a96ebb1cbff7349052`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `52ce207bd1522ad70a0c722d3d57cc71ea9489e2e732f86b3502c50e6dd274d8`。

## v2026.12.50 - 2026-12-27

### 裸中文清零、移动端大纲复制热区与只读内核 MCP lv_glean 上线（拾遗）

> 承接 `v2026.12.48`（上一版）。本版为 v2026.12.50 统一发版之拾遗仓：清零剩余 20 处裸中文（20→0）并补齐中英文 i18n 键；修复移动端大纲复制按钮 44×44 真实触控热区；新增只读内核 MCP 能力 `lv_glean`（`stats` / `list_inbox` / `search_items` / `get_item` 四个只读 action，SQL 实时属性为准、`get_item` 实时复核归属）；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **裸中文清零（20→0）**：剩余通知与 Svelte 文本中的裸中文全部迁移到中英文 i18n 字典，缺词安全回落；不改功能逻辑。
- **移动端大纲复制热区**：大纲复制按钮在移动端保持紧凑外观的同时提供 44×44 真实触控热区。
- **只读内核 MCP `lv_glean`**：复用共享 `lv-kernel-mcp` 封装，保持只读；`stats` / `list_inbox` / `search_items` / `get_item` 以 SQL 实时属性为准，`get_item` 取摘录前实时复核 box 归属且排除 internal，60/60 思源 3.9.1 隔离 `/mcp` E2E 通过。
- **文档与验证**：`package.json` / `plugin.json` / `PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.50`；`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见当前状态与就绪文档；本地构建实测值在 build commit 回填。
- **发布资产**：v2026.12.50 Release（2026-12-27，tag CI Linux，release id 499498658，published 2026-12-27T11:55:16Z）：`package.zip` 2353820 B / SHA-256 `fa5a5cd31b24717426990ec5d583e071e9f818f8253c43ebcb4daba23dad3d4c`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `8aa0cb1f3124ce0a3e76d05f1aaf92aee5d6b2475c89597742a03736d06809fa`）；本地 Windows 快照 2353820 B / SHA-256 `13f73db1b8de4b455f7e95b179fc579505f4dc327086165008f5ee1c6f560384`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `a99cd77b26b8c30d49e1389e5d1f1018a2cf9ff953bcc499fbd735b62fd0871d`。

## v2026.12.48 - 2026-12-27

### UI 现代化试点、移动端 390 抛光与共享 lv-kit T0 同步（拾遗）

> 承接 `v2026.12.43`（上一版）。本版为 v2026.12.48 统一发版之拾遗仓：完成 UI 现代化缩范围试点（级联等价去重、暖纸令牌化与裸琥珀收口、图标体系安全拆分与大纲热区、非外壳重模糊收敛）与移动端 390 实拍修复（设置开关/焦点环与阅读同步浮标），并同步 lv-kit T0（document 实时 getDoc 瘦身与内核 MCP 封装）；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **UI 现代化 P0/P1**：清理等价重复级联、暖纸令牌化并收口裸琥珀；图标按线性体系安全拆分并补齐大纲热区；非外壳重模糊收敛，保留外壳玻璃与 reduced-motion。
- **移动端 390 实拍修复**：设置开关与焦点环不再挤压错位，阅读同步浮标在 390 宽度下不再遮挡内容。
- **共享 lv-kit T0**：同步 `lv-notice-kit.ts` 实时 `getDoc()` 瘦身投影与新增 `lv-kernel-mcp.ts` 封装（lock 30 项，sourceCommit 保持 `2397956b…`）。
- **文档与验证**：`package.json` / `plugin.json` / `PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.48`；`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见当前状态与就绪文档；本地构建实测值在 build commit 回填。

- **本地构建（2026-12-27，Windows 本地构建）**：`dist/index.js` 676419 B（gzip 220484 B）、`dist/index.css` 570603 B（gzip 77148 B）、`package.zip` 2339632 B / SHA-256 `70de6b79efcf5800591109551ab4570c9f5eb98477b6ea384a17a12d484c28bc`（本地快照留档）；`check:bundle` PASS（主包 220484 ≤ 277868 B，余 57384 B）；16 分包与全局 CSS 全 PASS（raw 3688232 B、gzip 1062188 B，均低于已批准基线）；`pnpm test` 2219 tests / 2218 pass / 0 fail / 1 skipped（既有 skip）。
- **发布资产**：v2026.12.48 Release（2026-12-27，tag CI Linux，release id 499214720，published 2026-12-27T05:33:14Z）：`package.zip` 2339632 B / SHA-256 `558b9dc9538d500dcc94a9b98541239618a9b72b087d7e2ec8f994215ce7c173`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `1850a3ba36065af5d4f0c34d1219c8ecc22d59f90dd38bfd256f49dda152318c`）；本地 Windows 快照 2339632 B / SHA-256 `70de6b79efcf5800591109551ab4570c9f5eb98477b6ea384a17a12d484c28bc`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `f7a300065547678c27d5ff66d2e67e4ccfe214e59830b8fac05e86d0effa23cf`。
## v2026.12.43 - 2026-12-25

### 第一波核心流程打磨：模式切换防重入、截断提示、待核查导出与粘贴全文（拾遗）

> 承接 `v2026.12.42`（上一版）。本版为 2026.12.43 第一波核心流程打磨之拾遗仓：阅读/编辑模式切换增加防重入锁与取消令牌并接入 diagnostic-ring；抓取兜底支持粘贴全文、待核查队列支持导出与批量重试；长文阅读分页/问答截断提示与剪藏同步队列兜底；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **模式切换防重入**：`src/ui/ReaderTab.svelte` / `src/libs/protyle-controller.ts` / `ProtyleHost.svelte` 为阅读↔编辑切换加 `modeSwitchBusy` 与 `modeSwitchSeq` 取消令牌，避免快速连点产生半切换状态，并记录 `reader.modeSwitch` 诊断环事件。
- **抓取兜底与队列**：`src/services/clip-store.ts` / `clip-sync-queue.ts` 抓取收录支持粘贴全文（留空仍保存书签桩），待核查条目支持导出 Markdown 与批量重试，队列写入按序兜底。
- **截断提示与问答**：`library-paged-reader.ts` / `library-qa-service.ts` / `highlights.ts` 对截断内容给出明确提示并提供全文入口。
- **文档与验证**：`package.json` / `plugin.json` / `PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.43`；`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见当前状态与就绪文档；本地构建实测值在 build commit 回填。

- **本地构建（2026-12-25，Windows 本地构建）**：`dist/index.js` 679519 B（gzip 220459 B）、`dist/index.css` 574352 B（gzip 77216 B）、`package.zip` 2339510 B / SHA-256 `3cf9ed68d030f9a021c715ef700cea40ca766754483395658f97b082ffed3f09`（本地快照留档）；`check:bundle` PASS（主包 220459 ≤ 277868 B，余 57409 B）；16 分包与全局 CSS 全 PASS（raw 3692422 B、gzip 1062305 B，均低于已批准基线）；`pnpm test` 2219/2219 pass。
- **发布资产**：v2026.12.43 Release（2026-12-25，tag CI Linux，release id 496884465，published 2026-12-25T03:23:49Z）：`package.zip` 2339510 B / SHA-256 `cad84e2fbe19eea5245a243e8b69ca599065455a792676d77bae7be203df43ab`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `f5905263c55cb3d0a39cb963c9eb89a678553fe5394a756234ab6d61d3174460`）；本地 Windows 快照 2339510 B / SHA-256 `3cf9ed68d030f9a021c715ef700cea40ca766754483395658f97b082ffed3f09`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `b57de83f087185e51bc6ab5a1f3bc0dc7c5c3ce33421f4fcea87b8fb2c7c9ff9`。

## v2026.12.42 - 2026-12-25

### 维护补丁：8 仓统一版本同步（无功能改动）

> 承接 `v2026.12.41`（上一版）。本版为 8 仓统一维护补丁，仅进行版本与文档同步，无功能改动；不涉及共享底座代码变更；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **维护性版本同步**：8 仓统一发布 `2026.12.42` 维护补丁；本仓 `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 `docs/` CHANGELOG、`docs/CURRENT-STATUS.md`、`docs/RELEASE-CANDIDATE.md`、`docs/release-readiness.md` 统一升级 `2026.12.42`。
- **功能与数据**：无功能/行为改动；延续 `v2026.12.41` 拾遗 2.0（暖纸阅读主题、阅读工具栏自动收放与动态高度、崩溃面包屑诊断环、索引周期重写根因修复）；不改用户 Markdown、预算 JSON 与共享 kit。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`，本地构建实测值在 build commit 回填。
- **本地构建（2026-12-25，Windows 本地构建）**：`dist/index.js` 674722 B（gzip 218651 B）、`dist/index.css` 574352 B（gzip 77216 B）、`package.zip` 2344775 B / SHA-256 `f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d`（本地快照留档；`check:bundle` 主包 218651 B ≤ 277868 B，16 分包与全局 CSS 全 PASS，16 文件 raw 3729078 B、gzip 1074912 B；`pnpm test` 2216/2216 pass）。
- **发布资产**：v2026.12.42 Release（2026-12-25，tag CI Linux，release id 496753363，published 2026-12-25T00:18:26Z）：`package.zip` 2344775 B / SHA-256 `b28e3a639560ec78c524e7dac3accc079ecd52c2fb40d0757cfbb1f203f4e18b`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `a86dcce7de33e2dbfdec370e386811938f8bb617156f63f8cf00860c51fd723c`）；本地 Windows 快照 2344775 B / SHA-256 `f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `75a4d645bef15c6a7b01affb766919a63b3d925533c9612e496c0e40ab037c5d`。

## v2026.12.41 - 2026-12-25

### 拾遗 2.0：暖纸阅读、工具栏自动收放、崩溃诊断环与索引周期重写根因修复

> 承接 `v2026.12.40`（上一版）。本版带来拾遗 2.0 阅读体验与可靠性根因修复；不涉及共享底座代码变更；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **暖纸阅读主题**：阅读外观新增「暖纸阅读」（浅色暖纸 / 深色暖纸两套纸墨配色），范围限定在阅读页组件、不写全局基础类，随阅读偏好持久化（`READER_THEMES` 增加 `warm`），外观面板与设置页均可选。
- **阅读工具栏自动收放与动态高度**：`reader-toolbar` 状态机在阅读态下滚隐藏、上滑/回顶/停止滚动回显，焦点进入、悬停、菜单打开、编辑/沉浸/搜索态不隐藏，并尊重 `prefers-reduced-motion` 与程序化滚动抑制；`ReaderTab` 通过 `ResizeObserver` + resize 测量实际工具栏高度写入 `--glean-reader-toolbar-height`，正文滚动容器/快捷键/沉浸提示动态预留，仅给当前模式实际滚动容器加 padding 避免双倍预留，窄屏换行工具栏不遮挡正文。
- **崩溃面包屑诊断环**：新增有界 60 条诊断环（`diagnostic-ring.json`），主包/reader-dialogs/settings 三个 chunk 通过 `globalThis` 共享同一 controller（WeakMap per plugin、事件串行链、flush 链与定时器），记录插件加载、阅读打开、标记已读、索引保存、每日备份及 `window.error`/`unhandledrejection`；脱敏覆盖 JSON 引号/转义值、`Bearer`/JWT/`sk-`/`ghp`/`github_pat_`/`xox` 等；错误立即进入共享串行写链落盘，普通动作 1.2s 合并批量写入；设置页支持导出/清空，诊断失败不影响主流程。
- **可靠性根因修复**：统一候选对象键序（`applyAttrsToIndex` 与 `loadIndex` 重建候选顺序一致），修复含候选库每轮对账把内容未变误判为变化、导致周期性全量重写索引（`dataChanges=[siyuan-glean]` 循环）的根因；保留索引内容未变跳过整文件保存与同 tick 写合并 0/1/1 治理。
- **复核修复**：诊断环跨 chunk 单例（共享状态/定时器/写链，清空后旧记录不复活）、JSON 引号/转义密钥与 `github_pat_` 脱敏、移动/窄容器工具栏动态实际高度、error 立即落盘（非 `setTimeout(0)`）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`，本地构建实测值在 build commit 回填。
- **本地构建（2026-12-25，Windows 本地构建）**：`dist/index.js` 674722 B（gzip 218650 B）、`dist/index.css` 574352 B（gzip 77216 B）、`package.zip` 2345748 B / SHA-256 `fc1b27dc7bb2c4fcc0edad753fad4994e6ae431c686b850ee85aee0bf1066aa6`（本地快照留档；`check:bundle` 主包 218650 B ≤ 277868 B，16 分包与全局 CSS 全 PASS，16 文件 raw 3729078 B、gzip 1074912 B；`pnpm test` 2216/2216 pass）。
- **发布资产**：v2026.12.41 Release（2026-12-25，tag CI Linux，release id 496456736，published 2026-12-24T18:09:45Z）：`package.zip` 2345748 B / SHA-256 `9a61a72165e520198e3d2ab093a2c0be82782131e236f76498199b44122a6dae`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `bde30206a4d77e14fb782d199abcab184c7ca369df8574ca1d697cf180861339`）；本地 Windows 快照 2345748 B / SHA-256 `fc1b27dc7bb2c4fcc0edad753fad4994e6ae431c686b850ee85aee0bf1066aa6`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `ee6cae028c277929b630f56eda92404aa56f6667cec1e93cb7f6c67362fef902`。

## v2026.12.40 - 2026-12-24

### 阅读页现代化、索引写合并与移动端适配

> 承接 `v2026.12.39`（上一版）。本版聚焦阅读与统计体验升级、派生索引写入治理、备份与 AI 批量移动端适配，并补齐复核修复；不涉及共享底座代码变更；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **阅读页排版与外观**：桌面正文四档 16/18/21/24（默认 18px）、行高 1.55/1.78/1.95、版心 680/820/960（默认 820），移动四档 15/16/18/21（默认 16px）与 20px 侧边距；标题/引用随字号等比缩放；外观面板分段 pill 即时预览并高亮旧偏好最近档；更多菜单分组/图标/快捷键/roving 键盘，激活后焦点归还触发器、打开新弹层不抢焦点，菜单打开时拦截 Alt 快捷键穿透。
- **统计热力图与加载态**：年度热力图按实际周列（含闰年 54 列）流体铺满，窄容器保留可读格宽并横向滚动；切年清理失效聚焦/筛选日并回落首日 roving；ProtyleHost 使用 4–6 行骨架并保留 aria live。
- **派生索引写放大治理**：`glean-index.json` 内容未变时跳过整文件保存与备份调度；同 tick 增量属性写合并为一次读改写落盘，批内按序重放并经串行锁等待真实结果；索引损坏时显式拒绝增量覆盖；标记读完合并状态/完成时间/阅读分钟为单次属性写与单次索引落盘，分钟冲突回退仅写状态。
- **移动端与窄容器**：BackupPanel 备份差异表格 ≤600px 改为字段卡片（44px 勾选热区）；AiBatchPanel 改用 `@container glean-content` 紧凑布局，320px Dock 与 390px 移动下关闭/按钮 ≥44px、分页自适应；全仓无 `transition: all`，`100vh` 仅保留可视视口变量回退。
- **复核修复**：热力图切年 roving/stale 清理与 390 可读格宽、标题/引用随字号缩放不倒挂、菜单焦点归还与新弹层不抢焦、Alt 穿透拦截、闰年第 54 列。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md` / `docs/release-readiness.md`，本地构建实测值在 build commit 回填。
- **本地构建（2026-12-24，含复核 P2 修正重建）**：`dist/index.js` 668448 B（gzip 216333 B）、`dist/index.css` 574352 B（gzip 77216 B）、`package.zip` 2336098 B / SHA-256 `0bdbf87ab8563a9b65f5306bd498fae036903d23cef860cec7bc08aba8ccd0a1`（本地快照留档；`check:bundle` 主包 216333 B ≤ 277868 B，16 分包与全局 CSS 全 PASS，16 文件 raw 3712951 B、gzip 1069516 B；`pnpm test` 2207/2207 pass）。
- **发布资产**：v2026.12.40 Release（2026-12-24，tag CI Linux，release id 496084654，published 2026-12-24T12:27:23Z）：`package.zip` 2336098 B / SHA-256 `302621981de5f57e4ae1ebc6a457e27d55519575bbea43a4bd43874e0db8b704`（`package.zip.sha256` 已按 Release 实际资产回写；`package.zip.sha256` 78 B asset SHA-256 `6987904cc7f663e05e30df8a615f46147b04f54d237874d133b2c2bd7be20a11`）；本地 Windows 快照 2336098 B / SHA-256 `0bdbf87ab8563a9b65f5306bd498fae036903d23cef860cec7bc08aba8ccd0a1`（平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `46b20d85aa8abca3e7695c6449f749a794f848f70f971288a3a263dfc1ab8eff`。

## v2026.12.39 - 2026-12-24

### 摘录卡键盘安全、暗色对比度与编辑防丢稿

> 承接 `v2026.12.38`（上一版）。本版为拾遗阅读与编辑体验修复，不涉及共享底座代码变更；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **摘录卡键盘与暗色对比度**：摘录卡整卡不再劫持键盘，正文与操作按钮各自清晰可达（GL-UX-11）；暗色待读/改天文字对比度提升至 AA（GL-UX-08）。
- **一级直达 AI 伴读与五阶分层**：伴生栏提供一级直达 AI 伴读入口，阅读层级整理为五阶分层（GL-UX-04）。
- **三处编辑脏稿关闭三选一**：批注/闪卡/作者编辑弹窗在脏稿时关闭统一为「保存并关闭 / 放弃修改 / 继续编辑」，并拦截外层 X、遮罩与 Esc 关闭（`DirtyCloseBar`、`createFlashcardCloseController`，GL-UX-09）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md`。
- **本地构建（2026-12-24）**：`dist/index.js` 667907 B（gzip 215969 B）、`dist/index.css` 574371 B、`package.zip` 2323717 B / SHA-256 `3ce3e7a8cd47d51948c1314dde106e686745af3a9b5f80058c9e1352472e9bda`（本地快照留档）；`check:bundle` 主包 215969 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3695747 B、gzip 1063479 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）。
- **发布资产**：v2026.12.39 Release（2026-12-24，tag CI Linux，release id 495808537）：`package.zip` 2323717 B / SHA-256 `66e0d106ae7c62a48a5f5c645b9cc49603492e2c779c1b9a61b9e773747a3e35`（`package.zip.sha256` 已按 Release 实际资产回写）；本地 Windows 快照 2323717 B / SHA-256 `3ce3e7a8cd47d51948c1314dde106e686745af3a9b5f80058c9e1352472e9bda`（平台构建差异，大小相同、哈希不同，以 Release 为准）。

## v2026.12.38 - 2026-12-24

### 伴生栏切文保持、待复核防误删与复制反馈

> 承接 `v2026.12.37`（上一版）。本版为拾遗阅读与待复核体验修复，不涉及共享底座代码变更；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **伴生栏切文保持**：新增 `readerCompanionTab` 偏好持久化伴生栏页签选择，切换文章不再重置；切到 fold 页签时自动刷新折叠节点，避免沿用上一篇文章的折叠数据（GL-UX-03）。
- **待复核移除确认与撤销**：待复核队列移除改为二次点击确认，8 秒内可撤销并恢复入队（`restorePendingClip`）；复制摘录失败时给出真实错误提示，不再假成功（GL-UX-10）。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md`。
- **本地构建（2026-12-24）**：`dist/index.js` 666944 B（gzip 215709 B）、`dist/index.css` 574731 B、`package.zip` 2320071 B / SHA-256 `ed2a1a73a093b5987b0cabee8f928512c3ff99ad3d050fc8dc72c26ae679bd93`（本地快照留档）；`check:bundle` 主包 215709 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3688797 B、gzip 1060770 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）。
- **发布资产**：v2026.12.38 Release（2026-12-24，tag CI Linux，release id 495464219）：`package.zip` 2320071 B / SHA-256 `b432171a9b067436c77c3302c824d5091b88d91ee0a5674c2bd89ff32bca7eb7`（`package.zip.sha256` 已按 Release 实际资产回写）；本地 Windows 快照 2320071 B / SHA-256 `ed2a1a73a093b5987b0cabee8f928512c3ff99ad3d050fc8dc72c26ae679bd93`（平台构建差异，大小相同、哈希不同，以 Release 为准）。

## v2026.12.37 - 2026-12-23

### 共享底座 AI 安全加固、legacy 清零与发布工作流收口

> 承接 `v2026.12.36`。本版同步小驴共享底座 AI 安全修复（P2-4/P2-5/P2-6/P2-7）、8 个 legacy 分包 TypeScript 重建清零（`legacyPatches: []`）、B-01 速记安全加固与共享 focus-trap 修复；8 仓 `release.yml` 切换组织 `reusable-plugin-release` 模板；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **AI 安全修复**：所有显式/共享 API Key 一律必须通过已授权 source 白名单（移除私有 Key 绕过）；模型原始响应不再进入错误文案，错误脱敏 Bearer/sk-/手机号/邮箱/身份证/URL query；AI 等待浮层每实例唯一 id、只清自身栈层，支持初始焦点/Tab 焦点陷阱/关闭恢复焦点。
- **WP-11 legacy 清零**：8 个 legacy 分包全部由 TypeScript 重建——`lv-kit-ai-hub`（含 P2-6/P2-7）、`lv-kit-compass-settings`、`lv-kit-compass-dock`、`lv-kit-compass` 主包（对齐 B-02 toast 只隐藏不代点 + 修复 C-08 51 处多余右括号恢复边框/背景/阴影）；`public/lv-kit-*.js` 与 `.lv-kit.lock.json` 同步，`legacyPatches: []`。
- **B-01 capture 安全修复与 focus-trap**：`lv-kit-capture` 的 title/data-doc-id 统一 HTML 转义，上传扩展名白名单清洗防路径穿越（57,406 B）；`mountPortalOverlay` 用 `parentNode` 判重避免重复挂载（ai-hub 91,504 B）。
- **发布工作流**：8 仓 `release.yml` 切换 `reusable-plugin-release` 模板并完成 dry-run 验证；Linux 预检 Node 24 对齐；不改预算 JSON/基线。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md`。
- **本地构建（2026-12-23）**：`dist/index.js` 666586 B（gzip 215600 B）、`dist/index.css` 574731 B、`package.zip` 2318883 B / SHA-256 `f96d59d9c9cae307378129c0b4128fad8d8d1db9512627f4e4d35eb652b94897`（本地快照留档）；`check:bundle` 主包 215600 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3686619 B、gzip 1060045 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）。
- **发布资产**：v2026.12.37 Release（2026-12-23，tag CI Linux，release id 494511315）：`package.zip` 2318883 B / SHA-256 `fee53d9051964706491c353ff726afa16a7748bf5090553c2309a87889ad06f6`（`package.zip.sha256` 已按 Release 实际资产回写）；本地 Windows 快照 2318883 B / SHA-256 `f96d59d9c9cae307378129c0b4128fad8d8d1db9512627f4e4d35eb652b94897`（平台构建差异，大小相同、哈希不同，以 Release 为准）。

## v2026.12.36 - 2026-12-22

### 共享底座批次 0 安全热修与发布门禁收口

> 承接 `v2026.12.34`。本版同步共享底座批次 0 安全热修与发布门禁修复，覆盖 vault/对账/块助手/AI 隐私/通知静默留档；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）。

- **共享底座批次 0**：vault 兼容 2026↔2027 跨年联合备份，分片读错 fail-closed 且坏行隔离 quarantine，确认框 fail-closed；对账日志目录空壳清理去掉 300 篇截断、≤250 分批核验、删除前逐篇严格空壳复验、SQL 异常 fail-closed；块助手 3.9 加密本写入 fail-closed/只读保护/属性保留/排版回滚；罗盘确认/输入框 z-index fallback 1350、Enter 仅输入/确认提交。
- **AI 隐私与通知**：AI 官方 ID 精确白名单、缓存源隔离、secret 写入 fail-closed、Tier2 Key allowedHosts 绑定、URL/私网/重定向/路径穿越校验、公共池 expectedOrigin 实际外发绑定；思源官方/第三方 `#message` 右上角 snackbar 保留原样显示，小驴通知中心静默归档，error/升级未读保留；第三方提醒弹窗仅在回执可见时收拢。
- **发版门禁**：release-gate 按 files-schema hardBytes/棘轮校验小驴常用主包预算；根仓与全量 kit 回归随发版流程复跑。
- **验证口径**：`pnpm check`、全量 `pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md`。
- **本地构建（2026-12-22）**：`dist/index.js` 667960 B（gzip 215903 B）、`dist/index.css` 574731 B、`package.zip` 2318582 B / SHA-256 `d00c464223e0c8d94fe79122b5f660d7e86bc2d34750b46cab2cc73a9d8a5dfc`（`package.zip.sha256` 已按本地构建回填）；`check:bundle` 主包 215903 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3686619 B、gzip 1060045 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）.
- **发布资产**：v2026.12.36 Release（2026-12-22，tag CI Linux，release id 493091349）：`package.zip` 2318582 B / SHA-256 `cfc3565b8378dda465b597354b581ed0a2acfd54c16aad369facada19eb31b5d`（`package.zip.sha256` 已按 Release 实际资产回写）；本地 Windows 快照 2318582 B / SHA-256 `d00c464223e0c8d94fe79122b5f660d7e86bc2d34750b46cab2cc73a9d8a5dfc`（平台构建差异，大小相同、哈希不同，以 Release 为准）。

## v2026.12.34 - 2026-12-21

### 可访问性与样式卫生收口：WP2 对比度 AA、reduced-motion 统一、死 token 清理与待复核标题回退

> 承接 `v2026.12.33.1`。本版聚焦拾遗可访问性与样式卫生：WP2 对比度 5 项达 AA 4.5（teal 品牌强调色与状态文本/微信生态绿对比度收敛）、reduced-motion 统一关闭动画并保留 opacity 淡入、清理零引用死 token `--glean-gm-faint`、待复核标题改用已定义 `--glean-ink-2`（保留 `var(--glean-ink-1, var(--glean-ink-2))` 回退）；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`），不改共享 kit 与生态测试计数。

- **WP2 对比度 5 项达 AA 4.5**：`src/domain/theme-palette.ts` teal brand/preview 由 `#5B6AD0` 调整为 `#5564CE`；新增 `--glean-color-wechat-ink`（浅色 `#0B7A3E` / 深色 `#34D399`）替换微信生态绿直接作文字的 4 处，状态文本改用 `--glean-st-inbox-text`（color-mix 72%→68%）、`--glean-st-done-text` 与 `--glean-gm-muted`（`src/index.scss`、`src/styles/tokens.scss`、`src/styles/components/{dialogs,slicing,wechat}.scss`、`src/ui/AiBatchPanel.svelte`、`src/ui/WorkbenchPreview.svelte`）；浅/深主题文本对比度均 ≥4.5:1，新增 `tests/a11y-glean-styles.test.ts` 矩阵并更新 `tests/theme-palette.test.ts`。
- **reduced-motion 统一**：`@media (prefers-reduced-motion: reduce)` 全局块改为 `animation: none !important; transition-property: opacity !important;`（保留 opacity 淡入），`highlights.scss` 3 处与 `index.scss` 1 处 `transition: all` 改为显式 `background-color`/`border-color`/`color`/`transform`/`box-shadow` 过渡；`tests/accessibility.test.ts` 新增守卫。
- **死 token 与待复核标题回退**：移除零引用 `--glean-gm-faint`（`src/index.scss`、`src/styles/tokens.scss`）；待复核标题改用已定义 `--glean-ink-2`（其余 `--glean-ink-1` 用法保留 `var(--glean-ink-1, var(--glean-ink-2))` 回退）；`tests/a11y-glean-styles.test.ts` 增补断言。
- **验证口径**：`pnpm check`、全量 `pnpm test`（2181 tests / 2181 pass / 0 fail / 0 skipped）、`pnpm build`、`pnpm check:bundle`（16 个受控分包与主包/`index.css` 均低于既有 baseline，未调预算 JSON）、`pnpm check:chunks`、`pnpm check:release` 结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md`。
- **本地构建（2026-12-21）**：`dist/index.js` 670218 B（gzip 215554 B）、`dist/index.css` 574731 B、`package.zip` 2331860 B / SHA-256 `a218a48ee6603bcd94e303d650c483626e54b136a4ee87bf6c7c469a30199c3f`（`package.zip.sha256` 已按本地构建回填）；`check:bundle` 主包 215554 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3686619 B、gzip 1060045 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）。
- **发布资产**：v2026.12.34 Release（2026-12-21，tag CI Linux，release id 491277558）：`package.zip` 2331829 B / SHA-256 `55be77761a2b7300398da2ba75911994f9d28fd1aa147e2a4bcba918da754ad3`（`package.zip.sha256` 已按 Release 实际资产回写）；本地 Windows 快照 2331860 B / SHA-256 `a218a48ee6603bcd94e303d650c483626e54b136a4ee87bf6c7c469a30199c3f`（平台构建差异，大小/哈希略不同，以 Release 为准）。

## v2026.12.33.1 - 2026-12-21

### 鲸鱼批注 v3.1.0 深度适配（P0+P1）：可用性门禁、阅读态主批注路由与写回收敛

> 承接 `v2026.12.33` 的单仓小版本（仅 `siyuan-glean`，其它 7 仓保持 `2026.12.33`）。本版把 HaoCeans/siyuan-comment（鲸鱼快速批注）v3.1.0 的兼容从「装了就能点」推进到「可用才走鲸鱼、不可用无感降级」；不改用户原始 Markdown、不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`）、不改共享 kit 与生态测试计数。

- **可用性门禁与降级提示**：新增 `isWhalePluginUsable`（插件存在 + `isActivated()` 为真（试用/永久激活/限时未过期）+ 非 `siyuanVersionBlocked` + 具备 `handleAddComment`，异常按不可用处理）；`getWhaleBridgeStatus` 返回 `usable/versionBlocked`；未装/未激活/版本阻断/加载失败时 🐋 批注、AI 解释、滑动批注、边距注记与编辑入口全部关闭，不误显示不抛错；未激活或与当前思源版本不兼容时伴生栏提示「鲸鱼快速批注未激活或与当前思源版本不兼容，已使用小驴拾遗内置批注」（`reader.whaleUnavailable` 中英双语），执行失败提示 `reader.whaleFailed`。
- **阅读态主批注按可用性路由**：鲸鱼可用时选择条只显示**单个「🐋 批注」**（不再与原生批注两套并存），原生批注入口隐藏；不可用时（未装或未激活）走拾遗原生「批注」输入与保存，原生批注能力不受影响。鲸鱼不可用时的 AI 解释/滑动批注/边距注记/编辑按钮同受 `usable` 门禁。
- **写回收敛与数据安全**：标签/追记/删追记/打开鲸鱼编辑器优先调用鲸鱼公开方法（`setCommentTag`/`addReply`/`deleteReply`/`openCommentEditorForBlock` 等），失败按受控降级；仅 3 处鲸鱼无公开 API 的写回保留直接 IAL/删块（`updateHighlightMemo` 正文、`deleteAnnotation` 块+refs、`setAnnotationColor` highlight-style）且受 `usable`/try-catch 保护；不再直写鲸鱼私有 `plugin.currentDocId`，改用 `refreshCurrentDocId?.()` 并在缺失时安全跳过；颜色映射统一（读 `default→无色`、`cyan→蓝`、`pink→红`；写 `default→无色`、`cyan→蓝`、红→`pink`），不误伤拾遗原生批注；`deleteWhaleReply`/`removeAnnotationReply` 透传 `app`。
- **回调接线与提示**：`AnnotationEditorDialog` 改为 `whaleUsable` + `onOpenWhale/onUpdateMemo/onSetColor/onSetTag/onAddReply/onRemoveReply/onDelete` 回调注入（分包不再直接 import highlights/桥接），`HighlightView` 与 `ReaderTab` 两处调用父组件传齐回调；孤儿/原文档已删在边距注记与伴生栏列表展示「原文档已删」。
- **已知边界（如实保留）**：① 读态点「🐋 批注」仍需切到编辑态并恢复阅读锚点（鲸鱼 v3.1.0 要求 preview 块带 `data-node-id`，无法做到真正不跳编辑；定位失败提示 `reader.whaleLocateFailed` 并返回，无死循环）；② 3 处无公开 API 的直接 IAL/删块保留受控降级；③ 群组（group）批注删除仅处理目标块；④ 历史拾遗自有批注不会出现在鲸鱼侧栏；⑤ 本版不包含 3.9.0「编辑→阅读」崩溃的防御性加固（重启后未再复现，候选加固评估留后续单独立项）；⑥ 鲸鱼 `handleAddComment` 在用户完成/取消批注编辑前 Promise 保持 pending，实机验收只验证路由切编辑+锚点可见+调用发生。
- **验证**：`pnpm check`、全量 `pnpm test`（单元 2175 + 生态 81）、`pnpm build`、`pnpm check:bundle`（16 个受控分包与主包/`index.css` 均低于既有 baseline，未调预算 JSON）、`pnpm check:chunks`、`pnpm check:release` 全绿，结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md`；另用家电脑真实思源 3.9.0 Electron 自动实机验收 `glean-whale` 场景（分支 `e504e4b` dist）PASS：未装鲸鱼走原生批注并真实写入、未激活伴生栏降级+原生可用、试用/永久激活可用时选择条仅单个 🐋 批注、点击路由切编辑+选中文本锚点可见+鲸鱼 `handleAddComment` 被调用、编辑↔阅读 3 轮切换无崩溃与 console/pageerror（22 项检查、7 张截图）。
- **发布资产**：v2026.12.33.1 Release（2026-12-21，tag CI Linux，release id 490781030）：`package.zip` 2330781 B / SHA-256 `68a2e586ef1a050054914074b99257d08b69838777b783f7fada40874fa65f7b`；本地 Windows 快照 SHA-256 `7775080f5b6f6b1c1a65df227c2924aa4a53dfb65916e1c7efe8b644c554c794` 字节数相同、哈希不同、内容等价；`package.zip.sha256` 已按 Release 实际资产回写。

## v2026.12.33 - 2026-12-20

> 承接 `v2026.12.32`。本版落地移动端空间与密度规范 v1 第二批（小驴拾遗）：移动端待分拣/阅读库顶栏 53→48px、筛选摘要 46→40px、筛选触发器视觉 34px 配真实 44px 热区，卡片 126.4/147.1→109px、首屏可见卡片 3→5 张、底部三按钮同行不换行且保持 44px 命中，修复 320px 与 130% 字号横向溢出，深色与浅色视图回归通过，桌面 1440×900 像素一致；新增移动规则仅进入按需分包 `dist/chunks/dock-panel.css`（+4,484 B raw / 877 B gzip，未入 chunk-budget.json），主入口 `dist/index.css` 保持 574,641 B 不变；不改用户 Markdown，不改预算数值。正式构建产物与 SHA 以 tag CI 回填，本地 sidecar 作为本地门禁记录。

- **移动端密度收紧**：`.glean-panel--mobile` 下顶栏 48px、筛选摘要 40px、筛选触发器视觉 34px、列表间距 6px、卡片 padding 8/10px、卡片高度 109px、标题两行截断；390 浅色/深色/阅读库三视图一致，首屏可见卡片 3→5 张。
- **44px 真实命中与窄屏适配**：视觉 34px 的触发器/底部按钮/列表更多按钮以真实 `::after` 提供 44px 热区，标题与站点按钮 44px；`@container glean-workbench (max-width:340px)` 收紧间距，320px 与 130% 字号无横向溢出。
- **回归与门禁**：新增 `tests/topic151-mobile-density.test.ts` 契约与 Svelte 编译零警告检查，保留 `perf-css-has-zero`/`font-size-floor`/`wave6`/`mobile-nav`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。
- **发布资产**：v2026.12.33 Release（2026-12-21，tag CI Linux，release id 490178005）：`package.zip` 2334842 B / SHA-256 `e48d9f04a8b870a10a3c0898a469e2d166b0150a460bf71fc62889393a5d0bcc`；本地 Windows 快照 SHA-256 `e43203c53637267f35a1e5d58976e84f040856dbd9a4bb28ecf757c35be67a90` 字节数相同、哈希不同、内容等价；`package.zip.sha256` 已按 Release 实际资产回写。

## v2026.12.32 - 2026-12-20

> 承接 `v2026.12.31`。本版完成 KIT P1 共享层/CI 收口与补充批 KIT-09/10/11/04/05：顶栏收敛与 owner 恢复、bridge 重入防护、AI 路由策略拒绝降级与 source 感知、统一 secret-host 单写入口与 gate 默认拒绝；流式 reader try/finally 释放与仅 404/405 回退；router/gate/ui-prefs 显式 install/卸载生命周期与全局别名恢复；notice 监听随最后 owner 摘除并可重装；原生 snackbar 先投递后隐藏；外部弹窗收拢默认关闭、显式开启且压缩块只隐藏不代点。拾遗同步将共享套件分包外置到主入口全局并补齐回归；不改用户 Markdown，不改预算数值。正式构建产物与 SHA 以 tag CI 回填，本地 sidecar 作为本地门禁记录。

- **KIT P1 共享底座**：KIT-01 顶栏收敛 8 插件白名单与最后 owner 恢复；KIT-06 AI 路由策略拒绝降级不中断；KIT-13 bridge 循环/重入防护与 caller-proof；KIT-07/08 统一 secret-host 单写入口、gate 默认拒绝、router/notice 接入与 12px 对齐。
- **KIT-09/10/11 生命周期**：流式 reader 在 finally 释放；gate/router/ui-prefs 显式 owner 安装、跨 bundle 恢复全局；notice 监听与副作用随最后 owner 清理并可重载。
- **KIT-04/05 安全收口**：原生 snackbar 先投递后仅在替代可见时隐藏；外部弹窗收拢默认关闭、显式 true 开启，压缩块删除自动 `.click()` 代点并保留可恢复隐藏。
- **拾遗分包与回归**：`lv-notice-kit`/`lv-secret-host`/`lv-ai-router`/`ecosystem-bridge-kit` 分包外置到主入口全局；r9 `hasSecret` 语义与 bridge 测试 stub 适配 KIT-10 多导入。
- **验证**：版本契约统一为 `2026.12.32`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。
- **发布资产**：v2026.12.32 Release（2026-12-20，tag CI Linux，release id 490011804）：`package.zip` 2333107 B / SHA-256 `6df995a8c1ce4f80afdc2a4f0c5edfd37737065778c84f70d5ef299dbfa99ac7`；本地 Windows 快照 SHA-256 `3fd63fb115a2b1449cba9c972942c36c227dfeb87e90534262003b5f91a489f8` 字节数相同、哈希不同、内容等价；`package.zip.sha256` 已按 Release 实际资产回写。

## v2026.12.31 - 2026-12-20

> 承接 `v2026.12.30`。本版聚焦代码审查清单（P0/P1 快修）吸收：KIT-02 共享快照/DR 脱敏无损化；GL-01 对账无证据锚点文档负探针缓存（按 `row.updated`）；GL-02 批量导入仅用预收集 URL 集合查重，跳过逐条全库扫描；GL-03 批量写入/导入/flush/归档接入 `isLoaded` 卸载中断检查；不改用户 Markdown，不改预算基线口径。正式构建产物与 SHA 以 tag CI 回填，本地 sidecar 作为本地门禁记录。

- **KIT-02 共享底座**：快照/DR 脱敏无损化，不再误伤普通文本与字段。
- **GL-01（clip-store）**：对账无证据锚点文档加 `row.updated` 负探针缓存，避免每轮重复全文导出。
- **GL-02（import）**：批量导入仅用预收集 URL 集合查重，跳过逐条全库扫描。
- **GL-03（batch）**：批量写入/导入/flush/归档接入 `isLoaded` 卸载中断检查，检查点续跑。
- **验证**：版本契约统一为 `2026.12.31`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## v2026.12.30 - 2026-12-20

> 承接 `v2026.12.29`。本版聚焦八插件整体 UI 走查修复：阅读清单列表保底 700px + 速览折叠浮层（拾遗-18）、全仓 <12px 字号清零到 12px 与静态字号门禁（拾遗-19）、设置弹窗标题去重 + 工作区徽标可读说明（拾遗-20）、首次引导步骤 1 2×2 路线卡 + 页脚单一退出（拾遗-1/2）、移动 ≤560 引导/导入/迁移/设置按钮 44px 触控（P1 复核返工）；共享 lv-kit B 方案浮层按钮/控件重做与 44px 热区同步；不改用户 Markdown，不改预算基线口径。正式构建产物与 SHA 以 tag CI 回填，本地 sidecar 作为本地门禁记录。

- **阅读清单（拾遗-18/补充）**：列表保底 700px，不足时速览折叠为右侧浮层；宽清单操作区与标题同行，1440 首屏完整展示 8 条。
- **字号地板（拾遗-19）**：全仓 <12px 字号清零到 12px，并落静态字号门禁。
- **设置（拾遗-20）**：设置弹窗标题只出现一次；工作区 tab 徽标补 aria/可读说明。
- **首次引导（拾遗-1/2）**：步骤 1 以 2×2 路线卡填满首屏空白，页脚只留单个次级退出与弱化跳过链接。
- **移动触控**：≤560 onboarding/import/migrate/settings `.glean-btn` 44px（P1 返工），粗指针附件/文档选择器与 sheet 历史/最近 chip 44px。
- **共享底座（lv-kit B 方案）**：浮层按钮与控件按 B 现代卡片重做。
- **验证**：版本契约统一为 `2026.12.30`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## v2026.12.29 - 2026-12-19

> 承接 `v2026.12.28`。本版聚焦 Q 波体验修复：G 系列阶段 1（阅读器上下文、标注锁、44px 触控）、Q-01 弹层层级令牌对齐共享 `lv-z-modal 1300`、Q-02 移动端 <12px 字号清零与 44px 触控底座（站点按钮/粗指针下拉）、分包与样式预算回补；不改用户 Markdown，不改预算基线口径。正式构建产物与 SHA 以 tag CI 回填，本地 sidecar 不作为发行哈希。

- **阶段 1 G 系列（G-01/G-02/G-03/G-12）**：阅读器上下文、标注锁与 44px 触控目标。
- **Q-01 层级令牌**：拾遗弹层映射到共享 `lv-z-modal 1300`，移除高值硬编码 z-index。
- **Q-02 移动端**：字号 ≥12px；390 布局站点按钮与粗指针下拉 44px 触控。
- **分包预算守卫**：精简 `dock-panel`/`highlight-view` 调试日志文案并去重被覆盖的滚动条/移动端 CSS，回补分包与样式预算余量。
- **共享底座**：lv-kit Wave1 K-03~K-06 同步（含 sponsor-card 无损重压）。
- **构建/CI**：新增只读 Linux zip preflight 工作流。
- **验证**：版本契约统一为 `2026.12.29`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## v2026.12.28 - 2026-12-18

> 承接 `v2026.12.22`。本版不新增功能：同步共享 lv-kit 本轮 K-01（通知套件零行为瘦身）与 K-02（罗盘拆出 `lv-kit-capture.js` 懒分包，备份/恢复族并入 `lv-kit-vault.js`），发布门禁白名单补 `lv-kit-capture.js`；等量置换日志文案使 `dock-panel`/`highlight-view` 分包回到 gzip/raw 预算内（无行为变化）；不改用户 Markdown，不改预算基线。正式构建产物与 SHA 以 tag CI 回填，本地 sidecar 不作为发行哈希。

- **共享底座（K-01/K-02）**：`lv-notice-kit` 零行为瘦身（minified 184,122→178,050 B）；罗盘拆出 `lv-kit-capture.js` 懒分包，备份/恢复族并入 `lv-kit-vault.js`；`plugin.json publish.resources` 与 `scripts/check-release.mjs` 白名单同步登记 `lv-kit-capture.js`，K-01 类型谓词同步。
- **分包预算守卫**：等量置换 `dock-panel`/`highlight-view` 日志文案，使两项分包回到 gzip/raw 预算内，无行为变化。
- **验证**：版本契约统一为 `2026.12.28`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## v2026.12.22 - 2026-12-17

> 承接 `v2026.12.21`。本版聚焦拾遗移动端触控/空态收口与预览夹具测试债修复（GL-B1/B2/B3/B5）：移动空态、设置 8 tabs、恢复默认/隐藏提示等关键目标 ≥44px；阅读清单空态有待分拣时主 CTA 直去待分拣确认；桌面工具栏排序图标修复；`scripts/visual` 预览 mock 过期修复；不改用户 Markdown，不增主包与分包预算。

- **GL-B1 触控 ≥44px**：移动空态引导按钮、设置 8 个 tab、底部恢复默认/取消/保存、查看完整引导、隐藏提示统一 44px 高；390 实测空态按钮 44、8 tabs 44、底栏 3 键 44、隐藏提示 68×44，无横向溢出。
- **GL-B2 阅读清单空态主 CTA**：`triageCount>0`（inbox + 候选）时桌面/移动一旦空态主按钮显示「去待分拣确认 N 篇」并 `openBucket("triage")`，无待分拣回退「查看使用引导」；新增中英 `library.triage`。
- **GL-B3 桌面工具栏空白排序按钮**：根因是预览脚本从注释提取到空 SVG symbol；改为从 `src/bootstrap/icons.ts` 提取完整 symbol，1440 桌面阅读清单升/降序箭头现正常渲染。
- **GL-B5 预览 mock 修复**：补齐 `Menu` 导出、更新 `initialView` 传参、中间件从 `dist/chunks` 提供懒分包、注入 `__lvSiyuan/__lvGleanNoticeKit` 与 data favicon；9 个预览视图 0 pageerror / 0 console.error / 0 HTTP≥400。
- **测试**：`tests/ui-audit-batch1-glean.test.ts` 新增 GL-B1/B2/预览夹具 3 条；版本契约统一为 `2026.12.22`。
- **验证**：`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## v2026.12.21 - 2026-12-17

> 承接 `v2026.12.19`。本版含共享 lv-kit 底座同步（P0 确认框键盘安全与「完成全部今日待办」诚实口径/回执；通知/搜索/速记/设置 9 分区/恢复校验与结果面板/AI 诚实文案与清除 Key；块助手多候选与冲突处理/Alt+B 改绑；治理门禁与全产物基线）（P0 确认框键盘安全与「完成全部今日待办」诚实口径/回执；通知/搜索/速记/设置 9 分区/恢复校验与结果面板/AI 诚实文案与清除 Key；块助手多候选与冲突处理/Alt+B 改绑；治理门禁与全产物基线）；同时包含拾遗同步 churn 修复（sync-end/onDataChanged 不排 vault 备份、导出移除易变 exportedAt 并稳定排序、UI 偏好等值不写盘、每日备份按实际目录清理孤儿并 compact 落盘）与手机首页 UI 修复（分段筛选单行横滑、底栏 16px 安全区，CSS 预算净降）；不改用户 Markdown。正式构建产物与 SHA 以 tag CI 回填，本地 sidecar 不作为发行哈希。

- **确认框键盘安全（P0）**：危险确认初始焦点落在「取消」，焦点在取消/关闭/弹窗外按 Enter 不确认，Esc 仍取消。
- **「完成全部今日待办」诚实口径/回执**：不拿含补卡机会的徽标数冒充将完成数，0 待办不提供继续执行；成功带真实打开打卡入口，失败给错误回执，不承诺批量撤销。
- **通知/搜索/速记/设置/恢复**：通知来源筛选与清空已读（保留未读）、动作按钮字号/触控达标；搜索接力可点并恢复查询词；速记入口改名分流保留旧别名；设置中心 9 分区与移动端去重；恢复校验 M-23 修复、导出失败清单入口与恢复结果面板。
- **AI 与块助手**：AI 诚实说明 Key 存储/清除 Key、公开池掩码范围与自配通道脱敏边界；块助手联系人多候选/冲突状态分派、AI 伴读去拾遗与 Alt+B 改绑让位原生反链。
- **治理门禁**：release-gate 真话修复、check-kit 真实 dist-chunk 冒烟、全产物基线与 artifact-meta 校验。

- **拾遗同步 churn 修复**：`onSyncEnd`/`onDataChanged` 刷新不排 vault 备份，真实写入仍排程；vault 导出移除易变 `exportedAt` 并排序 `cardedBlockIds`/`highlightIndex`/`readingPositions`；`saveUiPrefs`/视图偏好等值短路（`saveIndex` 保持原行为）；每日自动备份按实际目录枚举保留最新 7 份并清孤儿（含索引外旧文件）、以 compact JSON 落盘（跨设备同名后缀按派工暂缓，未做）。
- **v2026.12.21 Release 验证产物（Linux CI）**：`dist/index.js` 615,303 B（gzip 197,973 B）、`dist/index.css` 574,345 B（gzip 77,292 B）、`package.zip` 2,486,233 B，SHA-256 `b96dc19282ed9bf50141ac55df4ff53f3be627e8b2f73042bf22fb8ae92a548e`；`pnpm check:bundle` 16 文件全 PASS，`pnpm check:release` 通过（与 GitHub Release 实际 `package.zip` 及 `package.zip.sha256` 一致）。
- **拾遗手机首页 UI 修复**：移动分段筛选条作用域内单行 `nowrap` + 可横滑（360/390 四项不换行）；移动底栏与 panel 底部间距加 `max(..., 16px)` 安全区下限并同步 max-height；清理重复 CSS 后同管线估算 raw -546 B / gzip -43 B。

## v2026.12.19 - 2026-12-16

> 承接 `v2026.12.18`。本版完成桌面端默认直达拾遗阅读器（D-0427）、GL-07 主包瘦身与分包只降不升预算门禁、跨插件剪藏冲突语义修正（M-11）与罗盘 D4（lv-kit）同步。

### 拾遗：桌面端【开始阅读/继续阅读】默认直达拾遗阅读器（2026-12-16 裁定）

- **默认路由**：桌面端点击【开始阅读/继续阅读】等文档载体打开动作默认进入拾遗阅读器页签（`ReaderTab`），自动恢复上次阅读断点；移动端保持原生文档 + `MobileReadingBar`；仅链接载体仍外跳原文。
- **设置字段反转**：`reader.openInTab` 反转为 `reader.nativeTab`（“阅读时使用思源原生页签”，默认 `false`）；旧 `openInTab` 一律忽略、零迁移，明确要用思源原生页签者重开一次开关即可。
- **转正文案**：设置分组去掉“（实验）”，开关与提示文案同步中英文；能力矩阵、数据契约、UI 标准与中英文 README 同步；`openReaderTab` 创建失败仍回退原生页签。
- **测试**：新增桌面默认→阅读器、`nativeTab:true`→原生、移动→原生、仅链接→外跳与设置/文案静态回归；更新 settings/reader-acceptance/backup-service/batch-200 契约；主包体积以构建后 `check-bundle-budget` 实测为准。

### 拾遗 GL-07：主包瘦身解除 308 B 冻结 + 分包只降不升预算门禁
- **工作台壳懒分包 `dock-panel`**：`DockPanel.svelte`（约 294 KB 源码）及 `ActionPopover` scoped CSS 移入确定性 IIFE 分包；Dock / 工作台页签 / 桌面弹层 / 移动全屏改用 `ChunkHostMount` / `LazyDialogChunkHost` 按需加载（与 `reader-dialogs` 同一契约：加载/失败重试），主入口不再静态携带。六处清单同步：`vite.config.ts`、`package.json`、`plugin.json`、`scripts/check-release.mjs`、`src/libs/chunk-loader.ts`、`tests/v4-slim-glean-chunks-qa.test.mjs`。
- **主包体积**：`dist/index.js` raw 909,336 → 613,930 B（-295,406 B），gzip 277,604 → 197,493 B（-80,111 B，约 -28.9%）；相对 ratchet 上限 277,868 B 余量 264 B → 80,375 B，解除冻结（未抬 ratchet 基线）。
- **分包预算门禁**：新增 `scripts/check-chunk-budget.mjs` 与 `chunk-budget.json`，统计 `dist/chunks/*.js` + `dist/index.css` 的 raw/gzip；只降不升，`--update-baseline` 拒绝任何上调，仅允许下调/登记新分包/清理已删分包；`pnpm check:bundle` 串联执行，另提供 `pnpm check:chunks`。
- **测试**：新增 `tests/chunk-budget.test.mjs`（通过/增长/未登记/拒绝抬线/下调与清理）；`tests/v4-slim-glean-chunks-qa.test.mjs` 补 `dock-panel` 白名单与发布资源；`tests/reader-acceptance.test.ts` 适配工作台页签懒挂载。`pnpm check`（0 error / 0 warning）、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm perf:check`、`pnpm test`（2138/2138，`GLEAN_REQUIRE_DIST=1`）全过；隔离真机走查未执行（lead 要求不碰 6806/6807/live）。

### 拾遗 M-11：`ingestClip` 冲突不写属性并返回 `conflict/already`
- **冲突语义**：外部剪藏写入遇到已存在冲突时不再先写属性再报错，直接返回结构化 `conflict` / `already` 结果并保持属性零写入；`docs/BRIDGE.md` 契约同步，`tests/bridge.test.mjs` 补 65 行行为回归。

### 生态底座：小驴罗盘 D4（lv-kit 同步）
- 同步 `public/lv-kit-compass.js` 与 `public/lv-kit-compass-dock.js`（快捷栏确认、通知条数清空确认、搜索范围截断说明）；本仓业务代码不变。

## v2026.12.18 - 2026-12-15

### 拾遗 2026.12.18 · SY2/SY3/SY4 收口、GH6 3.8 提示与 kit 同步
> 承接已发布的 `v2026.12.17.1`（SY1 热修，历史节保留）。本版补齐 SY2–SY4、GH2 发布溯源、GH6 3.8 限制提示与 lv-kit 同步；LP5（块助手/低频工作台拆包）仍 blocked，不在本版。

- **SY1 数据安全（承接 12.17.1）**：已发布 `v2026.12.17.1` 保持原节记录；本版包含该热修——建文前预生成 `requestId`，超时回查只认凭证，同名旧文零写入/零删除，旧队列无凭证转待确认。
- **SY2 读库分页完整性**：`renderView` 以 200 行/页分页并自证读取范围；短页/空页才判完整，忽略翻页、重叠页、25 页满页后探针仍有数据均标记 `incomplete` 并给出原因；读不全时保留原绑定、零绑定/零状态写入，并在设置页提示已读行数。
- **SY3 原位制卡中断续做**：恢复检查点新增 `mode=in-place` 并记录来源文档/来源块/牌组，不保存正文或引文；写属性/入组/回读中断后按原记录续做，V2 按源块反查并复用已有活跃卡，不重复建卡；属性写后回读一致才完成，源块删除或移走停止恢复并提示，缺提问文本时要求回原文重新确认。已在 3.9 真实内核走查（写属性/入组/回读失败与源块移走/删除）。
- **SY4 大库分批读取与返回定位**：主列表冷启动接入 200 行/页增量分页读取，切换筛选/排序/重载时取消旧读取并丢弃迟到页；`listDocsByIds` 为每批 IN 查询显式 `LIMIT`，避免思源 SQL 默认 64 行截断（每页 200 篇完整投影）；详情返回保留筛选/排序/选中/滚动位置（桌面页签返回与移动端 `.glean-list` 重建均恢复）。
- **GH2 发布产物溯源**：新增 `scripts/release-provenance.mjs` 与 CI/发版接线，记录并校验标签、版本、提交、dist 哈希、构建记录与 `package.zip` SHA-256（自检与 dry-run 接入）。
- **GH6 3.8 宿主限制提示**：3.8 内核上导入剪藏与拾遗锚定写入横幅显示「加密本写入拦截/只读判断不可用」降级提示，3.9 不显示；文案走 i18n，不复制共享 banner 组件。
- **生态底座与 kit 同步**：同步 lv-kit 2026-12-14（含 Doctor 凭据脱敏、`lv-safe-mode` 测试桩）与 LP3 Android 返回、对话框可见性/命名空间、ba-store 焦点修复。
- **门禁**：全量 `pnpm test`（2129/2129）、`pnpm check`、`pnpm build`、`pnpm check:release`、`pnpm check:bundle` 通过；主包 gzip 277,534 B / 冻结线 277,868 B（余 334 B，未抬线、较 277,538 未增长）。

## v2026.12.17.1 - 2026-12-14

### 拾遗 SY1 热修：剪藏建文超时不再误写/误删同名旧文
> 只修数据安全，不新增功能；基线 `v2026.12.17`。

- **根因**：建文超时后只按 `(notebook, hPath)` 回查并取最大 ID，没有本次创建凭证；同名旧文会被当成刚创建的文档，写入 10 个剪藏属性并丢掉新剪藏正文；同 URL 重复时还会按路径 `removeDoc` 旧文。
- **创建凭证**：`createDocWithMd` 支持显式 `id`；手动剪藏与队列重试共用 `newClipRequestId`，队列项在建文前先持久化 `requestId / notebook / hPath / URL`，成功后写 `custom-lv-clip-request-id` 双保险。
- **超时回查只认凭证**：新增 `findCreatedClipDoc`，只接受本次 `requestId`（文档 ID 或属性）；同路径只有同名旧文时返回候选，0 写入、0 删除并保留队列；旧队列没有凭证一律转 `needs-review`，不再自动重放。
- **删除自证**：新增 `removeDocByID`；`removeClipPlaceholderIfOwned` 在删除前校验本次凭证且目标未带收录状态；同 URL 冲突只清理本次占位文档，旧文零删除。
- **自动触发**：插件加载约 3 秒、联网恢复、切回前台三条旧队列路径共用同一回查；旧队列只读、不写不删，通知卡片提供“查看候选 / 新建副本 / 复制正文 / 移除队列”。
- **四入口隔离**：手动 URL、剪贴板、网页全文、离线队列只按 `requestId` 合并建文；不同凭证不共用 Promise。任何打标/写入前先校验文档 ID/属性归属，出队前再用完整正文核对一次；无法自证保留 `needs-review`。
- **正文完整性**：`verifyClipDocBody` 以 `exportMdContent({ yfm: false, addTitle: false })` 对比完整正文，只消除内核硬换行（行尾空格）与尾部换行；截断、缺尾、空正文、旧文同 ID 均不标记成功、不出队。
- **待确认持久入口**：通知按每会话 `notifiedReviewIds` 去重，hydrate 先改写状态也不会吞卡片；DockPanel 新增待确认条，逐条提供查看候选 / 新建副本 / 复制正文 / 移除队列。
- **缓存失效**：`removeDocByID` 成功后与 `removeDoc` 一样触发 `invalidateAllBlockReads()`，避免删除后仍读到旧文档。
- **测试**：新增 `tests/sy1-clip-request-id.test.mjs` 32 条真实行为回归；全量 `pnpm test` 2099/2099、`check`、`build`、`check:release`、`check:bundle` 通过；隔离内核 E2E 覆盖手动/剪贴板/全文/队列四入口、同名并发、旧文同 ID、截断注入。
- **产物**：`index.js` 902,581 B，gzip 274,551 B（门禁 277,868 B，余 3,317 B）；`package.zip` 2,355,056 B，SHA-256 `e8683634ccb5d6e73259986fe5efc7cdbe26f653c8193cadead2a2261432b378`。

## v2026.12.17 - 2026-12-17

### 生态 2026.12.17 · 稳定版：EN-wire、读库分页修复与 i18n 兼容
> 8 款插件统一晋级 `2026.12.17`，功能冻结。本版补齐 Wave 1b EN-wire，根治读库 AV >50 截断，完成移动交互精修与 i18n 兼容。

- **EN-wire（EN-01/03/04）**：Doctor 注入 50 行分页/剪藏/孤儿索引统计，新增加密锚点与 AI 通道探针；批量状态修复与存量剪藏迁移前强制 `withPreMigrationSnapshot`，失败即拒绝写入；设置页与导入弹窗复用 `annotateNotebookOptions` 与 `getWorkspaceWriteBanner`，导入选库直接标注加密本。
- **读库 AV 分页（OPT-06）**：`renderView` 改 `pageSize:200` + 显式翻页（按行 ID 去重、最多 25 页），超过 50/200 篇的读库不再被默认 50 行截断后反复重绑；`createDocWithMd` 写前统一过 `assertNotebookWritable`；hpath 改转义感知分段；收集箱坏档转 `InboxRecoveryError("invalid")`。
- **读库主包瘦身**：ReaderTab 移入 `reader-dialogs` 懒分包，主包 1,135.6 KB → 879.6 KB（-255,959 B，门禁 1,140,000 B）；懒挂载晚于 `glean:focus-reader` 事件时用 `pendingReaderFocusBlocks` 补定位，跳转锚点不丢。
- **移动交互精修（OPT-11a）**：14 处 `vh` 后补 `dvh` 回退（4 个样式文件，桌面取值不变）；390 宽主触控目标补齐 44×44；移动 16px 防缩放规则收窄到拾遗容器。
- **i18n 兼容（OPT-11b）**：dist `i18n/` 同时产出 `zh-CN/zh_CN`、`en/en_US`（别名与本体 sha256 两两一致，源单一权威），`plugin.json` 只加 `zh_CN`/`en_US`/`en` 语言键；gzip 270,296 B（棘轮 277,868，余 7,572 B）。
- **门禁**：发版工作流改为 Build 先于 Test 并补 `check:release`（预算门禁不再跳过）；`pnpm test` 2067/2067（`GLEAN_REQUIRE_DIST=1`），`check` / `build` / `check:bundle` / `check:release` / `visual:check` / `perf:check` 全过。

## v2026.12.14 - 2026-12-11

### 生态 2026.12.14 · 主包瘦身、读库双分包与 3.9 闪卡 V2
> 承接 `v2026.12.13` 统一 CalVer 序列，全生态 8 款插件同步晋级 `2026.12.14`；本版为 Wave 1 功能版。

- **主包瘦身**：`index.js` 1,296,921 → 1,134,280 B（-162,641 B），低于 1,140,000 B 目标；对 1,344,032 B 硬门禁余量 209,752 B（隔离构建副本实测，正式 `dist` 由 WO-09 重建复核）。
- **新增两个确定性 IIFE 分包**：`reader-dialogs`（292,462 B + 22,793 B CSS）与 `workbench-preview`（403,162 B + 9,488 B CSS），均为 0 require、0 `:has(`；`vite.config.ts`、`package.json`、`plugin.json`、`scripts/check-release.mjs`、`src/libs/chunk-loader.ts`、`tests/v4-slim-glean-chunks-qa.test.mjs` 六处清单同步。
- **阅读与工作台按需挂载**：ReaderTab 的 AiThinkingCard / ClipRankControls / ReadingPositionControls / FoldedReaderView / AuthorEditor / AiThinking 改 `ChunkHostMount`；DockPanel 的 InboxSection / AuthorEditor / WorkbenchPreview 与阅读上下文改分包懒挂载。
- **3.9 闪卡 V2 真接线**：探测 `getMigrationStatus`；仅 Active 走 `listEntities` / `mutateEntities` / `createQuickSources` + `setReviewSetMemberships`（带 `createdAt`）；Preparing / Legacy / LegacyDiverged / 404 回退旧 riff；V2 缓存失效。
- **3.9 加密本共享守卫**：`src/services/encrypted-notebook.ts` 委托 `src/libs/lv-encrypted-notebook.ts`，保留 `assertNotebookWritable` / `assertOwnersWritable` 等全部旧导出与本地 `EncryptedNotebookError` 子类。
- **Host 状态优化**：全部 Host 组件（含既有 11 个）改为 `$state.raw`。
- **验证口径**：真实仓 `pnpm run check` 0 error / 0 warning；定向 `flashcard-service` + `encrypted-notebook` 60/60，其余相关 193/193；隔离副本全量 2057/2057、v4-slim 5/5、`check-release` 24 个分包 0 require / 0 `:has(`；正式仓未 build、未改 `dist`/`package.zip`，未做 6807 真机验证。

## v2026.12.13 - 2026-12-11

### 生态 2026.12.13 · 统一版本号与生态同步
> 全生态 8 款插件同步晋级 `2026.12.13`；本版仅统一版本号与版本事实源，本仓无功能改动。

- **统一版本号**：`package.json`、`plugin.json`、`PLUGIN_VERSION` 与中英文 README、根目录与 docs 下的 CHANGELOG 顶部条目统一为 `2026.12.13`。
- **功能承接**：本仓功能与 `2026.12.12` 一致，未修改业务行为、用户 Markdown 或数据结构。
- **发布门禁**：`pnpm check`、`pnpm build`、`pnpm test`、`scripts/check-release.mjs` 与 `tests/release-candidate.test.ts` 全部通过后进入统一发布。

## v2026.12.12 - 2026-12-11

### 生态 2026.12.12 · 加密本写入口全覆盖与离线草稿标注
> 承接 `v2026.12.11` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.12`。

- **加密本准入覆盖全部写入口**：剪藏、摘录、高亮管线、导入、快照资源落盘与高亮转闪卡，在加密（未解锁）笔记本上一律给出可读提示并停止写入。
- **导入进度显示真实原因**：批量导入遇到加密本不再是「未知错误」，进度面板按原因分类展示。
- **第 5 级「离线草稿」标注**：问答与伴读在没有可用 AI 时给本地规则草稿，并在界面上标注「离线草稿·非 AI 生成」，不会被误当成 AI 回答。
- **读库锚点不再可选加密本**：设置里选择读库锚点时过滤掉加密与未解锁笔记本。
- **数据契约更新（D-0426）**：导入进度原因新增 `encrypted` 取值；回退到旧版本时该原因会显示为未知，属预期。
- **生态底座（lv-kit）**：AI 路由升级为协议 v2，同页多个插件复用同一路由实例；等待总时长改为真正的硬中断，不再出现远超预期的空白等待；新增只读去向预检，各插件统一显示真实首个通道与是否离开本机；第 5 级固定为「离线规则草稿」并如实标注；五级通道文案去掉过度承诺（T4 标注约 45 秒/次与每日 100 次上限）。

## v2026.12.11 - 2026-12-10

### 生态 2026.12.11 · 写开关守卫、来源回流与闪卡降级
> 承接 `v2026.12.10` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.11`。

- **写开关守卫（P1）**：写开关关闭时受信生态 caller 也不能写状态，`getOverview.writable` 与真实写能力一致。
- **来源回流**：插件 URL `action=open` 支持 block 定位，`openReader` 校验思源 ID；非法 doc/block id 一律拒绝。
- **高亮→闪卡优雅降级**：闪卡未安装时复制 Markdown 到剪贴板；rejected/unsupported/not_ready 属于失败态，不覆盖剪贴板、不谎报成功。
- **identity 对齐**：requestId 携带 sourceDocId 与 tags，与闪卡 identity 一致，便于回溯与去重。
- **微信读书 Markdown**：自动识别与解析，导入白名单不再拒绝微信读书导出的 Markdown。
- **生态底座（lv-kit）**：今日活动汇编写入日记改用思源原生块引用 `((blockId "锚文本"))`，不再显示 Markdown 链接原文；活动流按日持久化，重启后今日活动不清零；全库搜索 provider 超时放宽到 2.5s 并把超时单独计数；恢复向导如实说明「按所选快照整份覆盖、恢复前自动备份本机」。


## v2026.12.10 - 2026-12-09

### 生态 2026.12.10 · 候选批量选择守卫与跨端续读统一
> 承接 `v2026.12.9` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.10`。

- **候选禁止批量写状态（P1-7）**：批量选择只接受已收录条目，候选按 X 不再加入选择；批量状态入口按索引 clips 过滤，未收录候选必须先显式收录，避免被写成半成品文章。
- **桌面/手机续读统一（P1-8）**：新增 `resolveResumePosition` 统一读取结构化阅读位置与旧 readPoint；`saveReadPoint` 双写两个属性，桌面保存后手机可接续，反向亦然。

## v2026.12.9 - 2026-12-08

### 生态 2026.12.9 · lv-kit 阶段 0 契约与手机尺度回归
> 承接 `v2026.12.8` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.9`。

- **lv-kit 阶段 0 契约与罗盘提示同步（topic#90）**：同步生态桥契约、罗盘同步提示与手机端尺度回归测试；本版无用户可见 UI 变化，按维护版处理。

## v2026.12.8 - 2026-12-07

### 生态 2026.12.8 · 阅读动作条可收纳与手机尺度统一
> 承接 `v2026.12.7` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.8`。

- **移动端阅读动作条默认收起（topic#71）**：默认收起为手柄，可展开/收起/关闭；手柄 44px、动作条 48px 热区；
- **滚动语义（topic#71）**：下滑隐藏、上滑/停止/回顶恢复，展开态与浮层例外时不隐藏；
- **首次点击冻结修复（topic#71）**：修正底栏高度错位导致的首次点击胶囊失效；
- **全生态手机端字号与控件尺寸统一（topic#75）**。

## v2026.12.7 - 2026-12-05

### 生态 2026.12.7 · 移动阅读横条与 lv-kit 通知避让
> 承接 `v2026.12.6` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.7`。

- **移动阅读横条来源页显示（topic#52）**：来源阅读页显示、切页隐藏、弹窗遮挡与关闭恢复，补齐 sessionStorage、观察器延迟门禁与 dispose 清理；
- **全生态 `lv-kit` 通知卡片移动端避让同步（topic#50）**。

## v2026.12.6 - 2026-12-03

### 生态 2026.12.6 里程碑 · `doc#68` 10 项交互/A11y/文档清零与底座罗盘 Phase 3
> 承接 `v2026.12.5` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.6`。

- **读库与伴读器 10 项缺陷清零**：补齐移动端 `library-qa` 入口、修复预览窗格单键劫持、优化 `Esc` 优先关闭 Ghostreader、消除重复 DOM ID 与补齐 `tablist`/`tabpanel` 无障碍语义、拆分 `Alt+E`/`Alt+X` 帮助提示、统一伴生栏按钮文案、对齐金句印章 `maxlength="4"`、替换硬编码假进度为真实状态/续读徽章并同步校准中英文 README；
- **全生态 `lv-kit` 底座罗盘 Phase 3 同步**：同步共享底座罗盘 Phase 3 轻量组合宏、精选预设包与 `doc#68` 底座 7 项清零（保持 `disabledInPublish: false` 与 0 `:has(`）。

## v2026.12.5 - 2026-12-03

### 生态 2026.12.5 里程碑 · 罗盘快捷动作坞 Phase 1/2、实机宣传焕新与全生态集成加固
> 承接 `v2026.12.4` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.5`。

- **全生态小驴罗盘快捷动作坞（Phase 1 & Phase 2）**：同步 `lv-kit-compass-dock.js`（20 项内置动作 / 3 套场景 / 短别名直触发 / 无代码自定义工坊）；
- **实机视觉与文档闭环**：替换纯浅色多核心子页 `preview.png`，新增轻量 `assets/demo-siyuan-glean.webp` 实机操作动图与中英文 README 刷新。

## v2026.12.4 - 2026-12-02

### 生态 Wave 2（2026.12.4）UI 专项 P0 修复与 `lv-kit` 底座升级
> 承接 `v2026.12.3` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.4`。

- **UI 专项 P0 修复**：修复导入弹窗裁切与 760px 窄屏导航真空问题，完善阅读与对话框响应式体验，保持 `disabledInPublish: false` 与 0 `:has(`；
- **全生态 `lv-kit` Wave 2 底座升级**：同步 AV `isDetached` 主键分流与 `batchReplaceAttributeViewBlocks`、诊断分离、SiYuan 3.9 原生闪卡图标避让、桌面块助手 60-110ms 去延迟、思源升级换端口开关防复位及 390px 对账卡片防溢出。

## v2026.12.3 - 2026-12-02

### 生态 2026.12.3 紧急热修 · 跨版本混载 `lv-kit` 样式隔离与罗盘自愈
> 承接 `v2026.12.2` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.3`（根治跨版本 `4.1`/`4.2` 混载覆写 `#lv-notice-styles` 抹除罗盘 CSS 故障、集市 `publish.resources` 合规与管家空台账闪烁根治）。

- **全生态 `lv-kit` 样式隔离与单调版本自愈**：同步 `lv-notice-kit.ts` 与 `lv-kit-compass.js` 热修——引入独立 `<style id="lv-chunk-style-...">` 标签、严格 SemVer 单调版本比较防降级、`data-lv-chunks` 升级迁移与桌面/移动打开入口自愈重注，保持 `disabledInPublish: false` 与 0 `:has(`。

## v2026.12.2 - 2026-12-02

### 生态 Wave 1B（2026.12.2）写月分片、跨窗同步恢复、正文问答与 `doc#59` 通知收口
> 承接 `v2026.12.1` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.2`（通用写月分片账本、对账卡片、`doc#59` 通知极简改造、7 项罗盘失效修复与日记「🐴 小驴记录」默认展开开关）。

- **异步剪藏队列、跨窗收集箱恢复与阅读问答打磨**：升级 `clip-sync-queue.ts`、`inbox-recovery.ts` 跨窗恢复与 `inbox-service.ts` 简写迁移；完善原位闪卡、读库问答正文候选检索（`library-qa.ts`）及金句卡片自适应排版（`quote-card.ts`）；
- **全生态 `lv-kit` Wave 1B 底座同步**：同步 `doc#59` 通知极简改造（单卡 1 行、禁用默认 `autoSnooze`）、7 项手机/桌面罗盘失效修复与日记「🐴 小驴记录」默认展开开关（保持 `disabledInPublish: false` 与 0 `:has(`）。

## v2026.12.1 - 2026-12-02

### 生态 Wave 1A（2026.12.1）安全加固与底座全链路收口 · 不可伪造生态桥、可重入锁与目录唯一源
> 承接 `v2026.12.0` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.1`（覆盖 8 P0 + 75 P1 修复、闪卡 v3.8.12 对齐、可重入跨窗锁与局域网 HTTP 降级、不可伪造生态桥凭据、目录唯一源与 12-01 空日记安全清理向导）。

- **不可伪造 `siyuanGlean` 生态桥门禁闭环**：`src/services/bridge.ts` 拒绝裸 `callerPluginId` 与伪造对象并强制核验宿主 `window.siyuan.ws.app.plugins` 在册 `Plugin` 实例；打通 `packages/lv-kit` `WeakMap` `callerProof` 到 `pushToGleanReadingSafely` / `ingestClipToGleanSafely` 真实跨仓透传；
- **全生态 `lv-kit` Wave 1A 底座同步**：同步可重入跨窗互斥锁与局域网 HTTP 降级策略、目录唯一源与 `12-01` 空日记安全清理向导、以及 `lv-kit-compass.js` / `lv-kit-reconcile.js` / `lv-notice-kit.ts` / `lv-ai-router.ts`（保持 `disabledInPublish: false` 与 0 `:has(`）。

## v2026.12.0 - 2026-12-01

### 生态 2026.12.0 安全止血与底座一致性升级 · P0 日记防误建/超时回查、路径消毒、分包来源门禁与严格闭库拦截
> 承接 `v2026.11.1` 统一日历版本序列，全生态 8 款插件同步晋级 `2026.12.0`。

- **P0 每日日记 Fail-Closed 与单飞建文**：`daily-note-service` 与 `launchpad-badge` 探查 `unknown` 严格 Fail-Closed 禁止回退默认笔记本，建文超时回查恢复且未知结果严禁无 ID 离线入队；
- **P1 路径消毒、受控区校验与分包来源门禁**：新增 `path-sanitize.ts` 拦截非法标题/路径字符，加固 `meta-callout` / `highlight-outline` 写回读失败 Fail-Closed 与转义，`chunk-loader` 强化同源 `baseCandidates` 白名单并拒绝未验证预置 `__lvChunks`；
- **全生态 `lv-kit` 底座同步**：同步 `lv-kit-compass.js`（`listOpenNotebooksStrict` 严格 Fail-Closed 闭库拦截）、`lv-kit-reconcile.js`、`lv-notice-kit.ts` 与 `lv-ai-router.ts`，保持 `disabledInPublish: false` 与 0 `:has(`。

## v2026.11.1 - 2026-11-30

### 生态 v4.1 统一日历版本里程碑 · AI 记账异常隔离、标签 SQL/打开笔记本/阅读断点防抖修复与「原位直转属性闪卡」
> 全生态 8 款插件自本版起统一启用 `YYYY.M.N` 日历版本号（如 `2026.11.1`）。

- **AI 记账隔离与内核读写修复**：`recordAiUsage` 异常仅告警不吞答案；`listTaggedDocs` 对齐 Kramdown IAL `tags=` 语法；`createDocWithMd` 重试按需打开且不强关已打开笔记本；阅读断点防抖短路且不驱逐全部 SQL 缓存；
- **划线/摘录「原位直转属性闪卡」**：零篡改文档正文，写入 `custom-riff-title` + `custom-lv-source` 并入组（无 `blockId` 优雅回退）；
- **全生态 `lv-kit` v4.1 底座同步**：同步 `openExternalUrl` `http/https` 白名单与去全局挂载、AI 路由路径闸门及底座防重入加固，保持 `disabledInPublish: false` 与 0 `:has(`。

## v1.4.18 - 2026-11-30

### v4.0.1 底座开关思源磁盘持久化与块助手资产库「超级块制卡」上架
- **底座开关思源磁盘持久化（防动态端口重启复位）**：同步最新 `lv-kit`，块助手与生态开关持久化落盘至 `/data/storage/petal/lv-kit-prefs.json`（配 `explicitWriteEpoch` 竞态防线与离线静默降级），彻底防止动态端口重启清空 `localStorage` 后开关复位；
- **块助手资产库上架「超级块制卡」**：同步 `make-superblock-card` 动作目录（含默认启用与 `exam` 预设、只读拦截与批量支持），保持 `disabledInPublish: false` 与 0 `:has(`。

## v1.4.17 - 2026-11-30

### 第四版（v4.0）二级确定性分包 -431 KB、读库级有据本地检索问答与底座升级
- **确定性 IIFE 懒加载拆包（主包净减 431.0 KB）**：将 12 个低频重型视图与弹窗拆为 `0 require` 确定性 IIFE chunk（`dist/index.js` 净减 `431.0 KB`），缺失分包支持显式报错与重试，补全 `publish.resources` 与 `check:release`；
- **读库级「有依据本地检索问答」（0 外网/防幻觉）**：纯本地加权检索并附精准文档/块引用定位，无依据诚实退回不胡编，已配 AI 时可选点击有据总结；
- **v4.0 全生态底座同步**：同步最新 `lv-kit`（`172.73 KiB` 主入口、`14.65 KB` `ui/lv-ui.ts`、Task Horizon 3 项兼容、块助手右槽 `8px` 安全走廊与 BA 卸载竞态防护），保持 `disabledInPublish: false` 与 0 `:has(`。

## v1.4.16 - 2026-11-30

### v3.1 跨插件闭环、底座块助手方案 B 与安卓真机/桌面窄分栏 Bug 全量清零
- **跨插件桥接闭环与合规升级**：收敛闪卡建卡流与静默考试草稿池兼容，完成 `icon.png <= 20KB` 集市图标合规并修正 README 矩阵；
- **全生态 `lv-kit` 块助手方案 B 与 AI 路由统一**：同步最新 `lv-kit` v210（桌面 `26×26px` 悬停单标+净空退隐、移动端零胶囊融回原生工具栏/面包屑/块菜单、根治安卓只读误判），全量下线 `/api/ai/chatGPT` 直调迁入 `getSharedAiRouter()`；
- **安卓真机与桌面窄分栏同类 Bug 清零**：消除底部重叠透字与 `.glean-preview__header` 透字、窄容器避让回顶按钮与横滚、隐藏快捷键面板、`isCurrentDocReadonly` 补充全局只读判定及 `client.ts` 同步锁退避重试与错误脱敏，严格保持 0 `:has(`。

## v1.4.15 - 2026-11-29

### 第三版核心升级：参考归档零负担模型、阅读/批注/收集箱/跨插件桥接闭环与全生态三轮 UI/块助手清零
- **第三版核心功能升级**：落地参考收藏零负债（Zero-Debt）模型，修复只读阅读态 TTS 与回顶、移动端阅读底栏避让、原生 `memo` 保护、统计热力图图例色标、收集箱翻页与跨插件桥接联动；
- **全生态 `lv-kit` v210 与三轮 UI/块助手深扫清零**：同步最新 `lv-kit`（原生 `block_skill` 语义、块助手 3 项 P0 根治、三层 Esc 焦栈），修复窄屏顶栏、`ActionPopover` 自适应定位、全遮罩 `pointerdown` 防误关、防连击与去双滚；
- **发布门禁与校验同步**：升级版本号至 `1.4.15`，同步中英文 README 与 `package.zip.sha256` 校验锁。

## v1.4.14 - 2026-11-28

### 第二版统一底座瘦身、跨机容灾与 AI 隐私闸门、R9 深度修复与罗盘图标恢复
- **全生态统一底座 v200 瘦身与罗盘图标修复**：接入 5 件根平铺确定性分包按需加载、唯一块助手收编（默认关闭与原生菜单融合）及 6 大生态开关；恢复小驴罗盘原版思源 3.8+ `litheness` 24×24 线性四宫格+菱形图标并全量加固 `lv-kit` 内联线性 SVG 防染黑；
- **跨机容灾、AI 隐私闸门与 R9 深度修复**：接入 `lvSnapshotVault` 联合灾备快照（Fail-Closed 指针校验 + 可取消空闲预热），强制经由 `lvAiGate` 隐私闸门放行 AI 富化与伴读，完成 R9 盲区 9/9 全绿修复；
- **发布门禁与校验同步**：升级版本号至 `1.4.14`，同步中英文 README 与 `package.zip.sha256` 校验锁。

## v1.4.13 - 2026-11-27

### 石墨雾灰极简 4 入口导航、安全移出读库与多轮走查 UI/UX 专项清零
- **石墨雾灰 4 入口导航与阅读/摘录界重塑**：收敛主导航至 4 个核心入口，重构阅读台与高亮摘录区，清除残留青色 `#0D9488` 并对齐家族像素与 `44px` 移动端按钮规范；
- **安全移出读库与走查盲区清零**：新增「移出读库」安全操作与卡片态持久化，修复 Dock 治理/子筛选器、暗色 WYSIWYG 对比度、`ReaderSearch` Esc 焦点归位与高亮角标同步；
- **全生态 `lv-kit` 底座合龙**：同步 `lv-kit` 零 Protyle DOM 残留治理、Batch 1 A1–A4 与桥接清理。

## v1.4.12 - 2026-11-26

### 全生态大重构正式里程碑发布 (Milestone Release)
- **正式版本号晋级与文档清理**：版本号晋级至 `v1.4.12`，更新中英文 `README` 并全面清除历史内部标识，锁定 `package.zip.sha256`；
- **三大共享中枢与 `#### 🐴 小驴记录` 四级折叠日记区**：深度融合小驴罗盘、全生态 AI 路由、块助手 1–8 原生底座与自定义双击触发、统一通知/活动总线及联合灾备恢复；阅读足迹与今日拾遗计划统一安全写入 `#### 🐴 小驴记录` 四级折叠区；
- **块助手零 DOM 侵入与删块瞬时隐身**：同步最新公共底座，块助手胶囊与菜单严格挂载于编辑器外部独立悬浮层（Zero-Touch 零篡改编辑器 DOM），删块、退格与合并瞬间立即隐身并防正文 HTML 污染；
- **阅读台预览态划词摘录与 Ghostreader 伴读**：支持 `.protyle-preview` 划词摘录、高亮、批注、翻译与伴读问答；
- **全 15 处 AI 与语义检索统一等待体验 (`.lv-ai-thinking`)**：支持实时计时与 `AbortSignal` 随时取消；
- **60fps 极速性能重构**：严格 0 `:has(`、0 `:root` 泄露与 0 `blur(>=15px)`，冷启轮转备份延后空闲调度。

## v1.4.11 - 2026-11-23
- 轮转备份延后调度：将启动热路径上的 7 份每日轮转备份移至 60s 后空闲调度，减轻冷启磁盘 I/O；
- 索引代际守卫与上下文过滤：为 loadIndex 引入代际标识与卸载清理，优化未读角标与阅读上下文路径；
- 新增启动优化自动化回归测试；同步合入本周期工作区已验收功能改进与修复。

## v1.4.10 更新（2026-11-17）

### 性能调优、日记防冲突归宿统一与设置规范化 (Performance, Sync Hardening & Settings UX)
- **阅读足迹与日记联动防冲突**：阅读足迹与今日日记落盘全面适配多级探测机制，优先复用全库既有日记正身，并自动回退思源原生默认日记创建，双重过滤 `hpath` 冲突副本；
- **打字性能优化与事件解耦**：阅读器打字过程排除高频阅读位置探测，消除编辑器连续输入期间的 CPU 抖动与后台轮询；
- **设置页 UX 与设计系统对齐**：按照 `$ui-checker` 47 项规范优化设置中心，输入框与选择器控件圆角规范化收敛，修复阅读上下文宿主类名生命周期与卸载清理；
- **全生态罗盘保活定时器轻量化**：后台轮询间隔自适应延长至 30s，大幅减少休眠与待机能耗。

## v1.4.9 更新（2026-11-15）

### 移动端空间优化与罗盘中枢 (Mobile UX & Launchpad)
- **移动端工具栏空间重构**：紧凑收敛工具栏占地，为手机端文章正文留出充裕沉浸阅读视野；
- **批注横条与悬浮工具栏体验提升**：修复悬浮批注横条在高密度文档下的视觉排版与遮挡问题；
- **伴生栏与分层折叠深度优化**：伴生栏 UI 质感提升，结构树层级交互更加稳定顺畅；
- **小驴罗盘顶栏常驻与防横跳**：消除思源 3.8.x 内置重排对罗盘中枢的拉锯推挤，单插件亦可一键直达罗盘全功能；
- **通知去重与长效免打扰**：升级通知高可见胶囊呈现，重复通知自动折叠计数（×N），免打扰设置跨重启严格固化。

## v1.4.8 更新（2026-11-13）

### 全生态基础设施与交互打磨 (Ecosystem & Quality)
- **罗盘启动防抖与顶栏对齐**：桌面罗盘与思源 3.8.x 顶栏 #barMore 严格对齐，重定位添加 600ms 速率保护与 250ms 被动重构节流，根除宿主与插件顶栏回流拉锯闪烁；
- **LifeLog 照片流与原子多块撤销**：LifeLog 记事支持粘贴或上传图片，Canvas 自动压缩（最长边 1600px，JPEG 0.85）并安全存入 /assets/ 目录；支持文本行与图片块一键原子回滚；
- **全生态双向灾备闭环**：新增全生态联合恢复弹窗（openEcosystemRestoreDialog），支持导入历史备份 JSON 预览多插件数据项并安全覆盖恢复；
- **单例全局通知总线**：8 仓 MutationObserver 汇聚为全局单例总线，DOM 监听开销降低 8 倍；
- **移动端全面去电脑化**：剔除桌面端快捷键指示，换用触控手势语义（点按、长按屏幕粘贴、点「保存」入库）。

## v1.4.7（2026-11-12）

### 思源 3.8.10+ 原生特性适配与双端打磨

- **阅读专注模式（Zen Mode）协同原生停靠栏（Issue #21097）**：进入沉浸专注模式（F11）自动收起思源原生 Left/Right/Bottom 停靠栏，退出或组件卸载时安全恢复；
- **工作台预览原生文档树菜单（Issue #21219）**：文章卡片预览标题与阅读器入口支持右键弹出思源原生文档树菜单；
- **无障碍与移动端优化**：标签别名管理器弹层支持 Escape 退出；移动端状态组换行椭圆壳修正与头部按钮防拉伸；吸底操作条补齐 iOS 安全区边距，伴随条下拉框统一 16px 防缩放；滚动/触摸监听改用 passive，微信头像懒加载；固化剪贴板防御覆盖与罗盘 IME 守卫契约。

## v1.4.6（2026-11-08）

### 顶栏右键菜单官方通道迁移与全生态 Protocol v1.7.6 同步

- **顶栏右键快捷菜单迁入官方 contextMenu 通道（BL-27 收口）**：右键菜单项（稍后读/读库/批注墙/统计/漫游盲盒/设置）并入思源原生顶栏条目菜单，不再自建 contextmenu 监听 + preventDefault 拦截原生菜单，思源 3.8.x 的条目固定/隐藏管理完整保留；
- **小驴罗盘顶栏根治同步（Protocol v1.7.6）**：罗盘获得思源 3.8.x 原生条目公民身份（`data-topbar-entry`），锚定 `#barMore` 条目重排锚点，弹射坞层级动态跟随 `window.siyuan.zIndex`，关闭守卫 Esc 让路、mute key 过期清理随 canonical 统一下发。

## v1.4.5（2026-11-04）

### 小驴生态手机端完整开发（Mobile Spec v1）、罗盘手机直办动作、手机阅读五态快捷悬浮条与 Aa 排版设置

- **统一移动端入口挂载（Protocol v1.6.0 Mobile）**：
  - 接入小驴罗盘（xiaolv-launchpad）手机端统一入口机制（`lvLaunchpad.ensureMobileEntry()`），提供罗盘顶栏与悬浮球双入口，支持用户按需持久化切换，并在生命周期结束时干净注销；
- **罗盘极速二级行动重构**：
  - 二级快捷行动全面对齐手机高频直办场景，支持一键打开「今日阅读池」、「继续上次阅读」、「稍后读收件箱」与「剪藏剪贴板内容」，毫秒级唤起并伴随轻触感震动反馈（`haptic(10)`）；
- **手机自有面板全屏形态**：
  - 移动端唤起面板采用 100vw/100dvh 全屏 Dialog（完美适配 safe-area），支持紧凑标题栏、底部 4 项导航、触控目标 ≥44px 与顶部下拉轻滑关闭手势；
- **手机阅读五态快捷悬浮条**：
  - 在手机端阅读文章时，底部注入毛玻璃单手流转快捷条（稍后/进行/读完/归档），触控目标 ≥44px、适配 safe-area-inset-bottom，流转成功触发轻触感反馈；
- **阅读页字号与行距快捷调节（Aa 弹层）**：
  - 内置 Aa 排版弹层，提供正文字号（12-28px）与行距（1.3-2.3）拖动条滑块，拖动实时自适应正文排版，偏好自动持久化；
- **移动端键盘智能避让**：
  - 接入 `mobile-viewport` 视口监测，在软键盘弹起或输入聚焦时自动平滑收起五态快捷条，杜绝遮挡输入光标。

## v1.4.4（2026-11-02）

### 伴读阅读器三区平衡顶栏与五专一伴生栏重构、小驴全生态（闪卡/人脉/常用/打卡）深度联邦联动与思源原生矢量图标统一

- **伴读阅读器架构深度重构（Three-Zone Toolbar & Partitioned Companion Tabs）**：
  - **顶栏三区平衡布局**：左区清晰归集返回按钮与文章元数据（载体/字数/时长/作者人脉徽标），中区居中伴读/原生编辑双态切换分段器，右区收纳搜索、5 阶语义折叠直达（`Alt+Z`）、Aa 外观排版 Popover（字号/行高/版心/6 种阅读调色盘）、禅意全屏模式（`F11`）、伴生栏折叠/展开、星标收藏、更多操作（⋯ 下拉菜单）与核心主操作「✓→ 完成并下一篇」；
  - **伴生侧边栏 5 专一导航 Tab**：顶部单行平铺「大纲（Outline）」「批注（Notes）」「折叠阅读（Fold）」「AI 伴读（AI）」「档案与工具（Tools）」5 模块，切换 Tab 自动联动展开内部详情，彻底消除公众号卡片堆叠与视觉压迫；
  - **读完与打卡联动**：顶栏与工具栏「✓→ 完成并下一篇」和「标记已读」对齐上报真实阅读时长（`readMinutes`）；
- **小驴全生态跨插件深度联邦互通（Epoch 6 Ecosystem Federation · D-0248）**：
  - **小驴闪卡（siyuan-lv-cards，v0.229.0）**：专门打通 `receiveExtract` 接口，阅读器划词与批注管理一键推入渐进学习轮转箱（自动建立双向反链血缘且物理隔离 FSRS 遗忘曲线）；今日拾遗首屏看板实时透出小驴闪卡待复习量胶囊（`[🗂️ 闪卡待复习 N 张]`），点击一键直达复习界面；
  - **小驴人脉（siyuan-contacts，v0.7.6）**：基于协议 v2 深度互通，自动识别文章作者在人脉库的存在性，顶栏与作者编辑器渲染人脉徽标并直达主档案；未收录作者支持一键沉淀建档（`ensurePerson`）；伴生栏工具区支持向作者档案追加精读事实（`appendFact`）；
  - **小驴常用（xiaolv-common，Batch-F15）**：通过 `captureQuote` 接口，在金句卡片（QuoteCardDialog）与批注卡片中提供「存入小驴常用」动作，将金句、作者、来源与反链一键存为全局常用文本片段；
  - **小驴打卡（siyuan-checkin）**：`recordReadingDone` 升级支持上报真实阅读分钟数（`readMinutes`），精准赋能时长型打卡项追踪；
  - **零依赖安全桥接（`ecosystem-bridge-kit.ts`）**：自动别名探测、能力协商、超时熔断与静默降级，兄弟插件未安装时不报错；
- **思源本体 24×24 原生矢量图标体系统一**：
  - 全插件 SVG 符号全面替换为思源笔记原生 `litheness/icon.js` 高清矢量线标（1.7px 线宽、圆角端点、统一 `#iconGlean*` 命名），彻底消除视觉违和感；
- **底层事件委托架构修复**：
  - 排查并修复 `ActionPopover.svelte` 中 `stopPropagation` 阻断导致 Svelte 5 document 根委托事件被拦截、弹窗内按钮 `onclick` 静默失效的严重缺陷；
- **全量门禁与 E2E 隔离实测（12/12 PASS）**：
  - 扩充 `tests/ecosystem-linkage.test.mjs`，全仓单测 **1,794 / 1,794 PASS**，`pnpm check` 0 错误 0 警告；
  - `pnpm e2e:isolated` 在 Chrome CDP 环境下对生态联邦接口（闪卡入库与复习唤起、人脉探测与建档、常用存入、打卡上报）完成 100% 自动化交互断言通过。

## v1.4.3（2026-11-01）

### 批注生态多源互通、侧边栏卡片精简与全量待办（BL-21 ~ BL-45）体验飞跃

- **批注系统多源互通（鲸鱼快速批注 `siyuan-comment` + 思源原生块备注 `memo`）**：
  - `src/domain/highlights.ts`、`src/api/client.ts` 与 `src/services/highlights.ts` 支持原生扩展采集 `custom-siyuan-comment="true"` 与原生块备注 `memo`；
  - `src/ui/HighlightView.svelte` 完整渲染分类徽标并支持点击一键返回原块；
- **读库侧栏卡片极致精简**：消除重复徽标与孤立操作行，卡片高度降低 60%，适配 360px 窄侧栏；
- **结构性优化与功能体验飞跃（BL-21 ~ BL-45 全量闭环）**：
  - **工作台与读库**：超宽屏导轨调宽手柄（180-420px，BL-21）、看板列轻量虚拟化与独立分页（BL-22）、文本/块拖拽至读库 DropZone 自动收录与制卡（BL-25）、搜索框空格多词逻辑与 AND 检索（BL-28）、导轨分面项右键菜单（别名/全标已读/外部访问，BL-29）、全键盘方向键跨列二维游走（BL-30）、批量操作标签/作者变更 Diff 实时预估（BL-31）；
  - **沉浸阅读与伴生**：阅读器边距大纲矮屏手风琴自适应（BL-23）、原生伴生栏软键盘动态避让（BL-24）、一键禅意全屏模式（Zen Mode / F11，BL-32）、TTS 语音朗读段落黄色呼吸脉冲与视线追踪（BL-33）、伴生栏极简悬浮圆点胶囊模式（Mini Floating Pill，BL-34）、折叠阅读器当前阶数大纲摘要一键复制为结构化笔记草稿与块引用（BL-35）；
  - **重温与日记联动**：漫游抽屉高星级/高评分优先加权抽选（BL-36）、今日必读卡一键导出至今日日记嵌入块（BL-37）；
  - **金句印章与卡片盒**：金句卡片海报个人笔名朱砂红印章（BL-38）、批注墙按划线颜色自动分流导出卡片盒原子笔记（BL-39）；
  - **切片、排版与备份**：长文切片按 H1/H2/H3 独立分切（BL-40）、排版清洗一键剥离商业推广营销外链（BL-41）、Omnivore 导入自动解析高亮金句块（BL-42）、每日启动自动化本地轮转备份（保留 7 份快照，BL-43）、设置中心全量便携配置包导出与导入（BL-44）、新手引导收录活动文档（BL-45）；
- **双语 i18n 与门禁闭环**：对齐双语词条，补齐快照无障碍标注，1,790 项单测全绿通过。

## v1.4.2（2026-10-31）

### 思源笔记原生文档深度联动（P0 + P1）、独立靶场实机环境、首屏减法与全主链收官

- **思源笔记深度联动（Native Document Integration · P0 & P1）**：
  - **正文顶部幂等「拾遗导读卡」**：在 `ReadingContext` 与 `ReaderTab` 支持一键将来源链接、作者、阅读状态、优先级、星级评分、体量时长、标签、AI 核心摘要与续读断点同步为正文顶部的 Blockquote 导读卡，挂载 `{: custom-glean-slot="meta-callout" }` 确保原地幂等更新且不累加重复块，使 AI 摘要与作者信息进入思源正文块全文索引（`Ctrl+F` 秒搜）；
  - **全链路原生 `((块引用))` 反链网络**：读书笔记导出、全库摘录导出、读库周报/月报、长文渐进切片、思维导图与闪卡来源行全面接入原生块引用 `(( docId '《标题》' ))` 与 `(( blockId '📍 原文定位' ))`，打通原文章的反向链接面板与知识图谱；
  - **原生块属性互通**：支持原生 `bookmark`（书签一等公民）与 `memo`（块备注一等公民）属性互通；
  - **Daily Note（今日日记）幂等联动**：支持已读/评分或手动将文章记录至今日日记的 `## 📖 今日阅读` 小节，挂载 `{: custom-glean-reading-doc="${docId}" }` 保持严格原地刷新不刷屏；
  - **《读库数据库》多维表（AV）9 列扩充**：扩充支持 `author`（作者）、`priority`（优先级）、`rating`（评分）、`readMinutes`（实读时长）、`summary`（AI摘要）等字段对齐。
- **独立靶场实机环境（Stage Environment）**：
  - 新增 `scripts/launch-stage.mjs`（`pnpm stage:start` / `pnpm stage:stop`），在 D 盘建立独立工作区（`D:\SiYuan-Glean-Stage`）与独立端口（`46919`），提供完整思源桌面端网页入口 `http://127.0.0.1:46919/stage/build/desktop/` 供随时真机浏览器走查。

- **修复（Fixed）**：
  - 修复 `LibraryBatchBar` 在思源桌面端（Electron）依赖 `window.prompt()` 静默失效及 `batchSetAuthor` 漏传 `{ force: true }` 的缺陷，升级为底部内联输入框与 `P0–P5` / `0–5★` 一键档位胶囊；
  - 修复 `index-store.ts` 的 `applyAttrsToIndex` 漏投影 `readingPosition` 导致「继续阅读」卡片书签徽标无法显示的缺陷；
  - 修复 `ReadingContext` 与 `WeReadGuideDialog` 点击「在拾遗阅读器打开」在默认配置下未路由至 `facade.openReader` 的缺陷；
  - 修复 `ResurfaceView`、`HighlightView`、`StatsView`、`WorkbenchPreview` 在后台页签或未获焦侧栏全局抢夺快捷键的缺陷；
  - 修复 `modal-focus.ts` 捕获阶段 `Escape` 短路绕过 12 个弹窗与子面板分级取消及忙碌锁的缺陷，并统一包裹全弹窗 `createDialogSingleton` 防叠开；
  - 修复大纲生成「思源脑图」误写 `status: "done"` 污染读库与统计的缺陷，统一改为 `{ internal: true }` 并增加防重入锁。

- **优化与收口（Changed & Polished）**：
  - **首屏主动作归位**：今日拾遗推荐卡收敛为「开始阅读 / 今天略过 / 归档 / `⋯ 更多操作`」，情境选文与漫游盲盒合并为单行折叠条，22 键提示带收入 `? 快捷键` 折叠胶囊，摘录墙与统计已读行低频引用动作收纳进 `ActionPopover`；
  - **高分屏与无障碍一致性**：全弹窗施加 `94vw × 88vh` 视口夹取与底栏粘性常驻，看板五列改为 `minmax(220px, 1fr)` 横滚并补齐更多菜单与归档恢复弹窗分流；补齐读库 `D` 键标已读、URL 协议四视图深链、设置页同组胶囊开关统一、「恢复默认」内联二次确认、批注颜色下拉汉化、微信绿对比度与热力图不透明提示；
  - **一键隔离浏览器实测**：新增 `scripts/e2e-isolated.mjs`（`pnpm e2e:isolated`），在隔离思源 3.8.9 内核 + 真实 Chrome CDP 上自动完成 12 步全主链交互验证与截图输出。

## v1.4.1（2026-10-31）

### 全仓盘点、入库分拣与盲盒流转等 5 项缺陷修复、词表防膨胀服务层贯通与三视图令牌收口

- **修复（Fixed）**：
  - 修复 `matchesAutoTriageRule` 在导入条目无字数/时长字段时未拦截 `minMinutes`/`maxMinutes`，导致普通书签同时被附加互斥的「深度长文」与「速读」标签并错改状态的问题；
  - 修复 `RoamingDrawerDialog` 执行「稍后读 (A)」或「归档 (E)」时因 `loading` 锁重入拦截导致 `nextPick()` 直接短路返回、无法自动切换下一篇的问题；
  - 修复 `RoamingDrawerDialog` 按钮获焦时按 `Enter`/`Space` 被全局监听劫持的问题，并补齐 `WorkbenchPreview` 与 `FoldedReaderView` 对 `.b3-dialog` / `[aria-modal="true"]` 模态遮罩与宿主可见性的拦截守卫；
  - 修复 `ReaderTab` 折叠阅读器异步切文竞态与外部数据变更未刷新问题，补齐非真实块 ID 点击展开及真实块跨视口 `openTab` 回退；
  - 修复 `DocSlicingDialog` 点击「定位小节」被模态窗遮挡及子文档生成期间缺少 `Escape` 关闭守卫的问题，生成成功后自动收起防重复创建。

- **新增与补齐（Added & Completed）**：
  - 在 `src/services/enrich-service.ts` 接入 `loadExistingTagVocabulary`，从 `glean-index.json` 按频次提取库内既有标签词表并传入 `parseEnrichResponse`，打通 AI 富化与批处理的标签防膨胀全链路；
  - 在 `src/domain/schema.ts` 导出 `PLUGIN_VERSION` 常量，实现 `package.json`、`plugin.json`、`README.md` 与代码常量四处版本强一致守门。

- **变更与优化（Changed）**：
  - 为 `DockPanel.svelte` 紧凑/移动卡片（`.glean-card`）补齐 `.glean-snap-badge` 快照健康度盾牌徽标，对齐行表、看板、紧凑卡片三视图；
  - 全面收口 `FoldedReaderView`、`RoamingDrawerDialog`、`DocSlicingDialog`、`HighlightView`、`DockPanel`、`WorkbenchPreview` 中的未翻译硬编码中文与裸 Emoji；
  - 在 `:root` 补齐 `--glean-radius-20` 与 `--glean-badge-bg` 令牌声明，并将 `folded-reader.scss` 与 `.glean-snap-badge` 的裸色值/裸字号统一收敛至标准设计令牌。

## v1.4.0（2026-10-29）

### 视觉与感知层全面重构、全入口可用性闭环与 v1.4.0 里程碑

- **新增（Added）**：
  - **视觉感知层全面重构**：确立 174° 松青操作语义色（`--glean-color-action: #0D9488`）与 154° 翡翠绿数据语义色（`--glean-color-data: #10B981`），建立浅色底微色偏（97% 明度、3.5% 饱和度）托起纯白浮空卡片（`--glean-card-surface`）的双层空间层次，引入带主题色相的暗色对比块（`--glean-surface-dark-contrast: #0B1317`）作为打卡连击与核心指标的视觉重音；
  - **四大国际学术著录规范大圆满**：漫游盲盒展台补齐 MLA 9th 学术著录，与已有的 GB/T 7714-2015、BibTeX `@article`、APA 7th 形成完整的文献引用规范矩阵；
  - **全键盘极速流贯通**：读库工作台、摘录墙、阅读统计与今日拾遗四大核心面板 100% 贯通 `/` 键与 `Ctrl+F` / `Cmd+F` 即时检索聚焦；展台与列表全键盘单敲 `P` 循环设置优先级、`M` 循环设置星级评分；
  - **微信生态与微信读书深度衔接**：新增微信读书向导弹窗（`WeReadGuideDialog`），全键盘（`C` / `Enter` / `R` / `Esc`）流转并自动净化提取微信公众号、发布时间、专栏合集与封面大图；
  - **选区划词金句卡片生成器**：伴读阅读器悬浮胶囊一键制作 2x 超采样高清卡片，支持 4 种排版主题、3 档字阶与纯净无水印导出；
  - **正文智能插入伴读 AI 引述块**：支持一键将 AI 摘要与结构大纲插入正文起始段落；
  - **图标符号库完备化**：补充 `iconGleanCopy` 与 `iconGleanDownload` 线性矢量 SVG 符号，彻底消除弹窗内复制与下载图标的空白占位。

- **变更（Changed）**：
  - **全面清理过时视觉痕迹**：彻底移除全表面内描边高光（`inset 0 1px 0`）、杂色渐变、侧栏旧内阴影与纯黑大字，采用数学推导的几何递减圆角阶梯（20px ➔ 16px ➔ 12px ➔ 8px ➔ 999px）与非对称运动曲线（入场 160ms，离场 110ms）；
  - **阅读排版舒适度升级**：伴读阅读器正文阅读最大宽度严格收敛为 `min(100%, 760px)` 并水平居中，消除宽屏阅读时视线大幅摆动导致的视觉疲劳；
  - **批量操作交互一致性收敛**：读库批量栏设置优先级与评分成功后自动清空当前选择集合，与批量改状态、改作者逻辑保持严密统一；
  - **响应式漏斗图适配优化**：阅读转化漏斗在 `<= 520px` 窄屏设备下自动转为纵向流动布局与 90° 旋转箭头。

- **修复（Fixed）**：
  - 修复今日拾遗首页使用键盘 `J`/`K` 快速浏览时，因选择器脱靶导致无法聚焦卡片标题操作按钮的焦点流转缺陷；
  - 修复读库批量栏设置优先级与评分时，输入非数字或越界数字直接静默退出的问题，补充友好的范围校验错误提示；
  - 修复 AI 助手调用 `archive_stale` 自动归档陈旧文章后，已打开的读库工作台未能接收到数据广播的刷新缺陷；
  - 修复 URL Scheme `capture` 动作在目标文档冲突或无效时静默失败的问题，接入完整的交互反馈与提示链路；
  - 修复金句卡片生成器保存 PNG 图片时未给出成功提示以及格式转换失败被静默吞掉的异常分支。

- **移除（Removed）**：
  - 移除全插件 24 处硬编码内联样式（`style="..."`），全部收拢至标准 BEM 语义类名与 SCSS 令牌变量；
  - 移除今日拾遗全部读完空态下的原生 Emoji 字符（`🎲`），替换为规范的线性矢量 SVG 图标（`#iconGleanSpark`）。

## v1.3.99（2026-10-29）

### 漫游盲盒展台 MLA 著录补齐、全键盘优先级（P）与星级评分（M）流转闭环

- **漫游盲盒 MLA 9th 学术著录补齐（T-3534）**：
  - `src/ui/RoamingDrawerDialog.svelte` 动作区增设「📖 MLA」按钮，并与已有的 GB/T 7714、BibTeX、APA 形成完整的四大文献著录标准矩阵；
- **全键盘优先级与星级评分闭环（T-3534）**：
  - 漫游盲盒展台增设「⚡ P」与「⭐ 评分」按钮，支持键盘单敲 `P` 键循环递增优先级（P1-P5）、单敲 `M` 键循环递增星级评分（1-5 星），秒级写入文档属性；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.98（2026-10-29）

### 读库批量工具栏多选优先级设置、星级评分与智能星标切换闭环

- **批量设置优先级与评分（T-3533）**：
  - `src/ui/LibraryBatchBar.svelte` 新增「⚡ 设优先级」与「⭐ 设评分」快捷操作，支持读者多选文章后批量指定 0-5 档优先级与评分；
  - `src/ui/DockPanel.svelte` 实现 `batchSetPriority` 与 `batchSetRating`，并在键盘光标处于选中集合时让 `P` / `1-5` / `M` 自动联动批量更新；
- **智能双态星标收藏切换（T-3533）**：
  - 批量栏引入 `allSelectedAreFavorite` 智能派生状态：当勾选文章已全部为星标时按钮自动切换为「🤍 取消收藏」，否则为「❤️ 星标收藏」，一键翻转收藏状态；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.97（2026-10-29）

### 今日拾遗首页全局检索直通（/ 与 Ctrl+F/Cmd+F）、检索按键与指引全表面大圆满

- **今日拾遗全局检索快捷直通（T-3532）**：
  - `src/ui/ResurfaceView.svelte` 键盘监听接入 `/` 键与 `Ctrl+F` / `Cmd+F` 快捷键，通过 `onQuickSearch` 秒级切换至读库检索工作台并自动全选文本；
  - `src/ui/DockPanel.svelte` 增强 `openLibrarySearchFromHome`，在视图切换与重算后自动通过 `tick` 聚焦检索框；
  - 今日拾遗打卡横幅（`glean-surf-banner`）增设常驻「🔍 检索」按钮，底部键位提示条同步呈现 `<kbd>/</kbd> 检索`；
  - 至此，读库工作台（`DockPanel`）、摘录墙（`HighlightView`）、阅读统计（`StatsView`）与今日拾遗（`ResurfaceView`）四大核心面板实现全键盘 `/` 与 `Ctrl+F` 快速检索 100% 贯通；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.96（2026-10-29）

### 阅读统计已完成清单关键词即时检索、全键盘聚焦（/ 与 Ctrl+F）与清空交互闭环

- **已读文章多维检索纯函数（T-3531）**：
  - `src/domain/stats.ts` 导出 `filterCompletedItems` 纯函数，支持日期分桶（`dateStamp`）与模糊检索（`search`），覆盖标题、作者、站点域名、用户标签与 AI 标签全字段匹配；原 `filterCompletedItemsByDate` 保持委托调用，向下兼容性 100%；
- **统计回顾页检索框、快捷聚焦与底部键位指引（T-3531）**：
  - `src/ui/StatsView.svelte` 在已完成文章清单头部接入即时检索输入框，单敲 `/` 键或 `Ctrl+F` / `Cmd+F` 自动展开清单并秒级聚焦选中文本；
  - 键盘监听支持 `Escape` 优先清空当前搜索词；无匹配结果时显示友好空态；
  - 底部补充 `glean-kbdhint` 键位指引条，全插件三大核心面板键盘操作流完美对齐；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.95（2026-10-29）

### 全表面全局快速检索流：/ 键全局聚焦检索输入框、Ctrl+F/Cmd+F 快速唤起与按键提示闭环

- **全局按键仲裁扩展（T-3530）**：
  - `src/domain/library-keyboard.ts` 新增 `{ type: "focusSearch" }` 动作并纳入 `REPEAT_SENSITIVE` 长按防抖保护集合，单敲 `/` 键全局调度为 `focusSearch`；在原生输入框或浮层内打斜杠严格放行，不发生按键侵入；
- **读库工作台与摘录墙快速聚焦与按键提示（T-3530）**：
  - `src/ui/DockPanel.svelte` 与 `src/ui/HighlightView.svelte` 接入 `/` 键与 `Ctrl+F` / `Cmd+F` 快捷键，自动展开检索栏并秒级聚焦选中文本；底部键盘指引条（`glean-kbdhint`）同步增设 `<kbd>/</kbd> 检索` 提示；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.94（2026-10-29）

### 微信读书向导弹窗全键盘工作流（C / Enter / R / Esc）与四大国际学术引用（GB/T、BibTeX、APA、MLA）大圆满

- **微信读书向导弹窗全键盘工作流（T-3529）**：
  - `src/ui/WeReadGuideDialog.svelte` 键盘监听全面打通：单敲 `C` 复制纯净短链，`Enter` 一键打开微信读书书架，`R` / `O` 快捷打开思源本地阅读器，`Esc` 退出；底部增设键位指引微标，移动与桌面交互完美对齐；
- **四大国际学术著录规范大圆满（GB/T、BibTeX、APA、MLA）（T-3529）**：
  - `src/domain/citation.ts` 新增 `formatMLA` 纯函数并扩展 `CitationFormat = "gbt" | "bibtex" | "apa" | "mla"`，全面覆盖人文历史、哲学艺术与语言学科标准的 MLA 9th 规范；
  - 读库批量栏（`LibraryBatchBar`）、行表/卡片操作菜单（`ActionPopover`）、侧边预览（`WorkbenchPreview`）、微信展台（`ReaderTab`）、今日拾遗（`ResurfaceView`）、摘录墙（`HighlightView`）与阅读统计（`StatsView`）全量贯通四大著录格式；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.93（2026-10-29）

### 伴读阅读器选区划词胶囊一键制作金句卡片与 Alt+Q 全局快捷键闭环

- **划词胶囊一键调起金句卡片（T-3528）**：
  - `src/ui/ReaderTab.svelte` 在选中文本弹出的悬浮工具胶囊中直接嵌入「🖼️ 金句卡片」动作按钮；选中文段后单点击立即装载原文、作者、站点与块链接，调起 Canvas 2x 超采样卡片生成器；
- **Alt+Q 全局快捷键闭环（T-3528）**：
  - 阅读器键盘监听接入 `Alt+Q` 快捷键：有文本选区时以选区文段创建金句卡片，无选区时自动就近装配本文最新批注，快捷键帮助抽屉同步补齐说明；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.92（2026-10-29）

### 阅读统计回顾页已完成文章 CSV 导出、结构大纲摘要复制与 Shift+Y 快捷键闭环

- **已完成文章多维数据导出 CSV（T-3527）**：
  - `src/ui/StatsView.svelte` 接入 `exportSelectedClipsCsv`，已读文章清单头部增设「📊 导出 CSV」动作按钮；一键将当前可见范围（含单日下钻筛选）的已读文章完整导出为标准 CSV 电子表格；
- **结构化大纲摘要清单一键复制（T-3527）**：
  - `StatsView` 增设 `copyCompletedSummaryList` 与「📝 复制大纲摘要」按钮，支持一键将已完成文章按思源块反链、已读日期、作者、来源、实际阅读分钟与摘要汇编为 Markdown 摘要流；
- **Shift+Y 快捷键流接入（T-3527）**：
  - 统计页键盘监听对齐：`Y` 快捷复制块反链清单，`Shift+Y` 秒级复制结构大纲摘要清单，与 `C` / `Shift+C` 著录流无缝互补；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.91（2026-10-29）

### 读库多选批量导出 CSV 与结构大纲清单（Markdown Digest）复制闭环

- **读库批量导出 CSV（T-3526）**：
  - `src/services/library-export-service.ts` 实现 `exportSelectedClipsCsv` 服务，仅对用户多选的文章子集执行属性抓取、数据脱敏、公式注入防范与 CSV 渲染；
  - `src/ui/LibraryBatchBar.svelte` 批量条增设「📊 导出 CSV」按钮，勾选多篇文章后一键下载包含标题、路径、作者、站点、评分、预计/实际用时、标签与摘要的完整数据表格；
- **读库批量复制大纲摘要（T-3526）**：
  - `src/ui/LibraryBatchBar.svelte` 增设「📋 复制大纲摘要」按钮，`src/ui/DockPanel.svelte` 实现 `batchCopySummaryList`；
  - 一键将选中文章生成带思源块链接、作者、来源、时长与引用级摘要的精美 Markdown 清单，极大加速周报编写、读书总结与资料汇总；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.90（2026-10-29）

### 金句卡片多档字号（紧凑/标准/大字）、水印自由开关与全套快捷键增强（W / [ / ]）

- **金句卡片三档字号可变排版（T-3525）**：
  - `src/domain/quote-card.ts` 新增 `QUOTE_CARD_FONTS` 与 `resolveQuoteCardFont` 纯函数，定义紧凑（15px / 行高 26px）、标准（17px / 行高 30px）与大字（21px / 行高 36px）三套 Canvas 2x 超采样与 DOM 预览排版规则；
  - 短金句大字吸睛有力，长段落紧凑舒展优雅；
- **水印自由切换开关（T-3525）**：
  - `src/ui/QuoteCardDialog.svelte` 增设「💧 水印」切换按钮，支持在分享时自由隐藏或展示底部品牌微标，Canvas 导出与系统剪贴板图片同步自适应重新计算高度；
- **全套快捷键工作流增强（T-3525）**：
  - 按键监听接入 `W` 键一键切换水印，`[` / `]` 快捷调小/调大字号，与既有 `1-4`（主题）、`C`（复制图片）、`Shift+C`（复制文本）、`S`（保存 PNG）、`Y`（块引用）、`Alt+C`（著录）构成完整的金句制作工作流；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.89（2026-10-29）

### 漫游盲盒抽卡展台学术著录三格式（GB/T、BibTeX、APA）复制与 Shift+C 快捷键闭环

- **盲盒抽卡展台学术著录全面升级（T-3524）**：
  - `src/ui/RoamingDrawerDialog.svelte` 漫游盲盒分拣动作栏全面对齐全插件引用规范，在既有「📄 复制 GB/T」基础上同步增设「📚 复制 BibTeX」与「🎓 复制 APA」操作按钮；
  - 键盘监听接入 `Shift+C` 快捷复制 BibTeX，单敲 `C` 复制 GB/T，实现无缝单键流转；
- **底层统一接入 formatCitation 纯函数门面（T-3524）**：
  - 统一调用 `formatCitation(item, format)` 纯函数调度，严格保障时间、作者、站点与链接格式的一致性与高容错性；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.88（2026-10-29）

### 读库行表与卡片动作菜单（ActionPopover）文献著录与块引用复制贯通闭环

- **行表与卡片更多操作菜单扩展（T-3523）**：
  - `src/ui/DockPanel.svelte` 读库宽屏行表与窄屏卡片的更多操作浮层（`ActionPopover`）同步增设「🔗 复制块引用」、「📄 复制 GB/T 引用」、「📚 复制 BibTeX」与「🎓 复制 APA」四项高频引用动作；
  - 彻底抹平纯鼠标/触控交互与全键盘单键分拣（`Y` / `C` / `Shift+C`）之间的能力鸿沟，任意交互模式均可秒级导出引用；
- **底层统一 copyEntryBlockRef 与 copyEntryCitation 逻辑复用（T-3523）**：
  - 提取统一的单条块反链与多格式著录格式化调用，集中接入剪贴板与消息反馈管道；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.87（2026-10-29）

### 全表面 APA 学术规范引用闭环：统一 formatCitation 门面纯函数、读库/拾遗/摘录/统计/金句卡片三格式（GB/T、BibTeX、APA）文献著录贯通

- **统一 formatCitation 纯函数门面（T-3522）**：
  - `src/domain/citation.ts` 定义 `CitationFormat = "gbt" | "bibtex" | "apa"` 联合类型与统一分发门面 `formatCitation`，支持按需输出中国国家标准 GB/T 7714-2015、标准 BibTeX `@article` 条目以及国际通行的 APA 7th 规范引用；
- **读库批量与单条 APA 著录导出（T-3522）**：
  - `src/ui/LibraryBatchBar.svelte` 批量条增设「🎓 APA」导出按钮，`src/ui/DockPanel.svelte` 实现 `batchCopyAPA` 将多选文章一键转换为 APA 引用清单；
  - `src/ui/WorkbenchPreview.svelte` 头部操作栏增设「APA」快捷按钮，支持一键生成规范英文学术引用；
- **金句卡片与伴读器文献著录直达（T-3522）**：
  - `src/ui/QuoteCardDialog.svelte` 增设「📄 著录」一键复制动作与 `Alt+C` 快捷键，在制作金句卡片时支持直接导出文章著录；
  - `src/ui/ReaderTab.svelte` 微信展台伴生栏增设「🎓 APA」复制入口；
- **今日拾遗、摘录墙与阅读统计全面贯通（T-3522）**：
  - `src/ui/ResurfaceView.svelte`、`src/ui/HighlightView.svelte` 与 `src/ui/StatsView.svelte` 全量补齐单卡与批量「🎓 APA」著录复制；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.86（2026-10-29）

### 阅读统计回顾页已完成文章著录导出闭环：单行 GB/T 与 BibTeX 著录复制、全清单批量导出与 Y / C / Shift+C 全键盘支持

- **已完成文章学术著录双格式复制（T-3521）**：
  - `src/ui/StatsView.svelte` 已完成文章清单（`.glean-stats__completed`）每行不仅提供「🔗 块引用」与「📄 GB/T 著录」独立复制，更同步增设「📚 BibTeX」单卡著录复制按钮，复盘时秒级获取标准文献条目；
- **全清单批量著录与 BibTeX 导出（T-3521）**：
  - 已完成文章章节顶部增设「📄 复制著录」与「📚 复制 BibTeX」批量操作按钮，一键将当前可见已读文章（含单日下钻筛选）全量提取元数据生成标准带序号著录列表或双换行分隔的 BibTeX 清单；
- **Y / C / Shift+C 全键盘快捷工作流（T-3521）**：
  - `StatsView` 键盘监听在既有 `P`（预览报告）、`M`（复制报告）基础上，无缝对齐全插件按键规范：`Y` 快速复制已完成清单块反链，`C` 快速复制 GB/T 7714 著录，`Shift+C` 快速复制 BibTeX 文献条目；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.85（2026-10-29）

### 全表面 BibTeX 学术文献著录闭环：读库批量 BibTeX 导出、全键盘 Shift+C / Alt+Shift+C 快捷键与今日拾遗/摘录墙直达

- **读库批量 BibTeX 导出（T-3520）**：
  - `src/ui/LibraryBatchBar.svelte` 批量操作栏增设「📚 BibTeX」导出按钮，支持对多选文章一键批量提取元数据生成标准 BibTeX `@article` 条目，并以双换行规范排版写入剪贴板；
  - `src/ui/DockPanel.svelte` 实现 `batchCopyBibTeX`，并同步接入键盘光标单条 `Shift+C` 键位路由；
- **全键盘 Shift+C / Alt+Shift+C 快捷键仲裁（T-3520）**：
  - `src/domain/library-keyboard.ts` 扩充 `copyBibTeX` 动作，在无多选且光标激活时仲裁 `Shift+C` 触发 BibTeX 复制（与单敲 `C` 复制 GB/T 7714 对应）；
  - `src/ui/ReaderTab.svelte` 接入 `Alt+Shift+C` 快捷键，并在快捷键抽屉中展示说明；
- **今日拾遗与摘录墙全表面贯通（T-3520）**：
  - `src/ui/ResurfaceView.svelte` 每日重浮卡片增设「📚 BibTeX」操作按钮，键盘监听在 `Shift+C` 下秒级导出 BibTeX；
  - `src/ui/HighlightView.svelte` 摘录卡片与多选导出栏分别增设「📚 BibTeX」按钮与批处理导出，按宿主文章去重生成清晰著录；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.84（2026-10-29）

### 读库工具栏星标收藏常驻切换按钮与 Alt+F 全局筛选快捷键

- **读库工具栏常驻收藏切换按钮（T-3519）**：
  - `src/ui/DockPanel.svelte` 桌面工作台画布顶栏（`glean-libbar`）在视图切换与预览开关旁增设常驻「❤️ 仅收藏」动作按钮；一键在全库与星标精选好文之间自由切换，按钮高亮同步呈现状态；
- **Alt+F 快捷收藏筛选切换（T-3519）**：
  - 读库工作台按键监听接入 `Alt+F` 快捷键，浏览读库列表或看板时无需移动鼠标，单敲即可秒级切换收藏视图，并在按钮提示中标明快捷键指引；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.83（2026-10-29）

### 读库星标收藏（favoriteOnly）筛选闭环：高级筛选切换、FilterChip 标签呈现与保存视图贯通

- **星标收藏筛选闭环（T-3518）**：
  - `src/domain/library-filter-chips.ts` 扩充 `favoriteOnly` 条件识别与标签映射；
  - `src/ui/LibraryFilters.svelte` 高级筛选浮层与移动端筛选抽屉嵌入「❤️ 仅收藏」切换项，勾选后仅展示星标收藏文章；
- **FilterChip 胶囊标签联动（T-3518）**：
  - 顶部筛选标签栏（`libraryFilterChips`）支持呈现 `❤️ 仅收藏` chip，单点击 `×` 秒级清空收藏过滤；
- **保存视图与智能预设 100% 贯通（T-3518）**：
  - `src/ui/DockPanel.svelte` 保存视图完整持久化与回填 `favoriteOnly` 条件，开箱即用的「星标收藏」智能视图预设（Smart View Preset）无缝生效；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.82（2026-10-29）

### 摘录墙（HighlightView）多选批量块引用导出与单卡学术文献著录复制

- **摘录墙多选批量块引用导出（T-3517）**：
  - `src/ui/HighlightView.svelte` 多选操作条增设「🔗 复制块引用」按钮；
  - 勾选多条摘录后一键生成带原文回链的结构化 Markdown 块反链清单（`- ((hl.id '引述摘要')) · 《文章标题》`）存入剪贴板；
- **单卡 GB/T 7714 学术文献著录复制（T-3517）**：
  - 平铺与按文章聚类双视图下的每张摘录卡片增设「📄 著录」按钮，秒级提取原文标题、来源与时间生成国标文献著录；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.81（2026-10-29）

### 长文伴读器 Alt+E 读写模式一键切换、Alt+P 阅读主题循环切换与快捷键帮助补齐

- **Alt+E 读写模式无感切换（T-3516）**：
  - `src/ui/ReaderTab.svelte` 键盘监听接入 `Alt+E`：无正文划词选区时单手秒级在阅读模式（`preview` 只读沉浸）与编辑模式（`wysiwyg` 所见即所得编辑）之间切换；有选区时保持划词制卡行为；
- **Alt+P 阅读器主题循环切换（T-3516）**：
  - 单敲 `Alt+P` 快捷键即可在跟随系统（`follow`）、仿古羊皮纸（`paper`）与护眼模式（`eye`）三款经典底色之间快速轮转，顶栏按钮标注快捷键提示；
- **快捷键帮助抽屉同步对齐（T-3516）**：
  - 顶栏按键指引面板补齐 `<kbd>Alt+E</kbd>` 模式切换与 `<kbd>Alt+P</kbd>` 阅读主题切换条目；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.80（2026-10-29）

### 长文阅读器悬浮边注（Margin Notes）交互操作条：块引用复制、金句卡片直达与引语分享

- **边注卡片微操作条（T-3515）**：
  - `src/ui/ReaderTab.svelte` 与 `src/styles/components/margin-notes.scss`：右侧悬浮便签气泡（`.glean-margin-note-card`）在悬停或获得焦点时展开操作条；
  - 支持单点击复制对应引述的思源精准块引用链接（`🔗`）、一键调起金句卡片生成器（`🖼️`）以及复制引语分享文本；
- **全键盘与触控无缝联动（T-3515）**：
  - 边注卡片操作与正文平滑滚动脉冲对齐，兼顾视线同焦沉浸研读与高频金句沉淀导出；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.79（2026-10-29）

### 漫游盲盒支持 favoriteOnly 仅漫游星标好文（重温经典）与盲盒筛选栏联动

- **漫游盲盒「❤️ 仅收藏」好文定向抽卡（T-3514）**：
  - `src/ui/RoamingDrawerDialog.svelte` 抽卡展台顶部工具行增设「❤️ 仅收藏」过滤开关，一键将抽卡候选池限定为读者此前加星收藏的精美好文；
- **算法层 favoriteOnly 正交复合约束（T-3514）**：
  - `src/domain/roaming.ts` 的 `pickRoamingArticle` 接入 `favoriteOnly` 选项，与可用时间预算（Time Budget）及主题标签（Tag）自由组合，完美支持“此刻有 15 分钟、想重温经典收藏”的研读需求；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.78（2026-10-29）

### 读库批量操作栏（LibraryBatchBar）批量块引用导出、批量 GB/T 著录导出与批量星标收藏

- **批量复制块引用清单（T-3513）**：
  - `src/ui/LibraryBatchBar.svelte` 批量操作栏增设「🔗 复制块引用」按钮；
  - 勾选多篇文章后单点击即可将全部选中文章的思源块反链（`- ((docId '标题'))`）生成结构化 Markdown 列表存入剪贴板；
- **批量复制 GB/T 7714 电子文献著录（T-3513）**：
  - 批量操作栏增设「📄 复制著录」按钮；
  - 一键将选中文章按中国国家标准 GB/T 7714-2015 格式批量导出为带序号的标准电子文献引用列表；
- **批量星标收藏（T-3513）**：
  - 批量操作栏增设「❤️ 收藏」按钮，多选后一键为全部勾选文章打上星标收藏，秒级写回思源文档属性并对账索引；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.77（2026-10-29）

### 阅读统计页（StatsView）已完成清单块引用与著录复制、全清单 Markdown 复制与快捷键增强

- **统计页已完成文章块引用与著录行级复制（T-3512）**：
  - `src/ui/StatsView.svelte` 已完成文章列表（`.glean-stats__completed`）每行增设「🔗 块引用」与「📄 GB/T 著录」独立复制按钮，复盘时秒级将读完好文引用进周报或个人日记；
- **一键复制已完成文章清单 Markdown（T-3512）**：
  - 已完成文章章节头部增设「📋 复制已完成清单」按钮，一键将当前筛选（或整期）已读文章批量生成结构化 Markdown 块引用清单存入剪贴板；
- **统计页 P / M 快捷键流（T-3512）**：
  - 阅读统计页接入按键监听：敲击 `P` 键秒级触发回顾报告生成预览，敲击 `M` 键快速复制回顾报告 Markdown；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.76（2026-10-29）

### 金句卡片全键盘操作流、卡片块引用直通与工作台划词选区卡片直达

- **金句卡片 1-4 换色与全键盘操作流（T-3511）**：
  - `src/ui/QuoteCardDialog.svelte` 接入全局键盘监听：数字键 `1`（远山青）、`2`（羊皮纸）、`3`（黑曜石）、`4`（素白）秒级切换主题样式；
  - `C` 键复制高清卡片图片、`Shift+C` 复制卡片排版文本、`S` 键直接下载 PNG 图片，底部常驻全键盘快捷操作指引；
- **卡片级思源块引用（Y 键）反链直达（T-3511）**：
  - `src/domain/quote-card.ts` 的 `QuoteCardSource` 扩充 `blockId?: string` 属性并在各入口打通；弹窗内增设「🔗 块引用 (Y)」动作，随时复制原块精确反链；
- **工作台划词选区金句卡片直达（T-3511）**：
  - `src/ui/WorkbenchPreview.svelte` 正文划词选区浮动工具栏增设「🖼️ 金句卡片」入口，在正文快速选区时可一键将其升华为高质感分享卡片；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.75（2026-10-29）

### 今日拾遗与漫游盲盒学术著录复制（C 键）、块引用复制（Y 键）与离线快照直达（S 键）

- **今日拾遗 C / S 键与操作栏扩展（T-3510）**：
  - `src/ui/ResurfaceView.svelte` 每日重浮卡片操作栏增设「📄 著录 (C)」与「💾 快照 (S)」动作按钮；
  - 键盘仲裁流接入 `C` 键复制中国国标 GB/T 7714 电子文献著录，单敲 `S` 键直开或补拍离线单文件快照，底栏提示条补齐 `<kbd>C</kbd>` 与 `<kbd>S</kbd>` 徽标；
- **漫游盲盒 Y / C / S 全键盘流与分拣栏扩充（T-3510）**：
  - `src/ui/RoamingDrawerDialog.svelte` 抽卡展台操作区增设「🔗 块引用 (Y)」、「📄 著录 (C)」与「💾 快照 (S)」按钮，全局键盘监听接入 `Y`、`C`、`S` 按键；
  - 抽卡时可直接单手轻敲复制块反链、引用著录或查看本地网页快照；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.74（2026-10-28）

### 全库行级 C 键学术著录复制仲裁、工作台预览 C/Shift+C 双格式文献复制与摘录墙精准块跳转修复

- **C 键学术著录复制仲裁与底栏指引（T-3509）**：
  - `src/domain/library-keyboard.ts` 智能分配 `C` 键语义：有批量勾选时作为 `clearSelection`（清空勾选），无勾选且光标落在某篇时作为 `copyCitation` 秒级复制中国国标 GB/T 7714-2015 电子文献著录，底栏指引条动态呈现对应键位；
  - `src/ui/DockPanel.svelte` 键盘流接入 `copyCitation` 动作，读库列表与看板全面支持单手按 `C` 键复制学术文献著录；
- **快速预览区 C / Shift+C 著录复制（T-3509）**：
  - `src/ui/WorkbenchPreview.svelte` 键盘监听接入 `C` 键一键复制 GB/T 7714 著录，`Shift+C` 复制 BibTeX `@article` 条目，动作按钮同步标明快捷键提示；
- **摘录墙 C 键分享复制、多视图光标适配与精准块跳转修复（T-3509）**：
  - `src/ui/HighlightView.svelte` 键盘仲裁层接入 `copyCitation`：单按 `C` 键即可将当前摘录卡片的引述分享文本存入剪贴板；
  - 光标移动与项目检索适配平铺时间线与按文章聚类双视图；敲击 `Enter` 时修正为 `openDoc(item.rootId, item.id)`，精准直达该摘录在思源原文中的确切引述块；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.73（2026-10-28）

### 工作台快速预览区离线单文件快照（S 键）直开/补拍与阅读器 Alt+S 快捷查看快照

- **快速预览区快照直达（S 键）（T-3508）**：
  - `src/ui/WorkbenchPreview.svelte` 头部操作栏增设「💾 快照」动作按钮，支持单点击或单敲按键 `S` 秒级调起本地离线 HTML 快照或即时补拍，彻底解决外部原文 404 时的离线核对痛点；
- **阅读器 Alt+S 快照快捷键贯通（T-3508）**：
  - `src/ui/ReaderTab.svelte` 键盘监听接入 `Alt+S` 快捷键，研读长文时单手即可秒级唤出本地原始网页快照核对版面，帮助抽屉同步补齐指引；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.72（2026-10-28）

### 伴生栏大纲树章节块引用反链即时复制与过滤框 Escape 快速清空

- **大纲树章节块引用（Block Ref）直达（T-3506）**：
  - `src/ui/ReaderTab.svelte` 伴生栏大纲树每个章节节点（H1/H2/H3）右侧增设浮动「🔗」复制按钮；
  - 读者在长文研读中浏览大纲目录时，单点击即可将确切章节的思源块引用链接（`((blockId '章节标题'))`）秒级复制到剪贴板，彻底实现从“整篇文档”到“大纲章节”再到“段落划词”的全层级反链引用；
- **大纲过滤搜索框 Escape 快捷重置（T-3506）**：
  - 在大纲过滤输入框按 `Escape` 键即可一键清空关键词并恢复全目录展示；
- **读库过滤热路径性能调优（T-3507）**：
  - `src/domain/library-view.ts` 的 `searchableText` 引入 WeakMap 按条目对象缓存归一化可搜索文本（标题/摘要/路径/站点/作者/URL/标签/AI 标签），关键词高频击键不再对全库逐条重建数组并小写化，缓存随旧对象被 GC 回收，无手动失效面；
  - `filterAndSortLibrary` 改用装饰-排序-还原（Schwartzian transform）预计算排序主键与 id 决胜键，O(n) 次归一化替代比较对内重复计算，升降序与决胜语义逐位等价；10k 条目关键词过滤+排序热路径实测中位约 47ms；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.71（2026-10-28）

### 全库行级 F 键星标收藏仲裁与今日拾遗操作栏红心按钮贯通

- **F 键星标收藏智能仲裁（T-3505）**：
  - `src/domain/library-keyboard.ts` 智能分配 `F` 键语义：有勾选集合时优先执行 `keepFiltered`（仅保留当前筛选），无勾选且光标激活时作为 `toggleFavorite` 秒级切换星标收藏，并加入长按防抖保护；
  - `src/ui/DockPanel.svelte` 键盘流接入 `toggleFavorite` 处理，读库列表与看板全面支持单手按 `F` 键加星收藏；
- **今日拾遗卡片红心按钮常驻（T-3505）**：
  - `src/ui/ResurfaceView.svelte` 每日重浮卡片操作栏增设「❤️ 收藏」按钮（支持快捷键 `F`），底部指引条同步补齐 `<kbd>F</kbd>` 徽标，全插件全表面收藏闭环无死角；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.70（2026-10-28）

### 漫游盲盒左右滑动手势导航、标题触控直读与移动端自适应指引

- **触控卡片左右滑动手势（Swipe Navigation）（T-3504）**：
  - `src/ui/RoamingDrawerDialog.svelte` 盲盒卡片接入移动端触控监听；读者在手机或平板触摸屏上，左滑顺畅切入下一个盲盒，右滑回退上一个盲盒，并附带轻触震动微反馈；
- **标题点击直读与触控热区扩充（T-3504）**：
  - 盲盒卡片标题重构为触控友好的直读按钮（`.glean-roaming-title-btn`），单手点按标题即可秒开伴读；
- **移动端自适应手势指引（T-3504）**：
  - 提示栏根据 `facade.isMobile` 自动感知设备类型：移动端呈现手势滑动提示（`👆 提示：卡片左滑切换盲盒，右滑返回上一篇`），桌面端维持快捷键提示；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.69（2026-10-28）

### 漫游盲盒专题标签（Topic）定向约束与可用时间复合漫游筛选

- **专题标签（Topic）定向漫游抽卡（T-3503）**：
  - `domain/roaming.ts` 的 `RoamingPickOptions` 扩充 `tag?: string` 主题约束；
  - `src/ui/RoamingDrawerDialog.svelte` 头部增设主题标签选择器，聚合全库前 12 个高频核心标签（`🏷️ 全部主题` / `#AI` / `#读书` / ...），支持读者快速锁定特定知识专题开启盲盒探索；
- **时间与主题复合筛选（T-3503）**：
  - 时间预算（`timeBudget`）与专题标签（`tag`）支持自由正交组合，满足“当下只有 10 分钟，想读这个主题”的精准阅读心智；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.68（2026-10-28）

### 漫游盲盒可用时间预算（Time Budget）定向挑选与数字键 1-4 快捷切换

- **可用时间预算（Time Budget）定向盲盒挑选（T-3502）**：
  - `src/domain/roaming.ts` 引入 `RoamingTimeBudget`（`all` / `short` / `medium` / `long`）约束；
  - `src/ui/RoamingDrawerDialog.svelte` 内嵌时间胶囊分段选择器（`全部` / `≤5m 速读` / `5-15m 中篇` / `>15m 深度长篇`），读者可根据碎片通勤或整块沉浸时间定向抽卡；
- **数字键 1-4 快捷切换时间预算（T-3502）**：
  - 盲盒弹窗全局键盘监听接入数字键 `1`（全部）、`2`（速读）、`3`（中篇）、`4`（长篇），单手即可飞速切换时间预算并重置抽卡；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.67（2026-10-28）

### 摘录墙漫游盲盒（B 键）直达与底栏键盘指引条补齐

- **摘录墙漫游盲盒直通（T-3501）**：
  - `src/ui/HighlightView.svelte` 头部工具栏增设「🎲 漫游」动作按钮；
  - 键盘仲裁流接入 `action.type === "roaming"` 处理，读者在浏览全库精选摘录卡片与按文章聚类视图时，单敲按键 `B` 即可随时唤出多维加权漫游盲盒；
- **底栏键盘快捷键提示条补齐（T-3501）**：
  - 摘录墙底部常驻键盘操作指引条（`<kbd>J/K</kbd> 移动 <kbd>X</kbd> 选择 <kbd>Enter</kbd> 查看 <kbd>Y</kbd> 块引用 <kbd>B</kbd> 漫游`），全插件 4 大核心视图（读库工作台、今日拾遗、阅读器伴生栏、摘录墙）全键盘提示 100% 达成一致；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.66（2026-10-28）

### 工作台快速预览区漫游盲盒（B 键）直通、选区段落块引用复制（Y 键）与预览全键盘操作流

- **快速预览区漫游盲盒贯通（T-3500）**：
  - `src/ui/WorkbenchPreview.svelte` 头部增设「🎲 漫游」动作（支持快捷键 `B`），读者在快速预览文章时可随时一键弹出盲盒展台，自动排除当前文章，探索全库推荐好文；
- **选区段落块引用复制（T-3500）**：
  - 在快速预览区划词选中正文后，选区浮条新增「🔗 复制块引用」动作，秒级生成带确切段落 ID 与摘要的标准思源块引用链接；
- **预览区全键盘操作流（T-3500）**：
  - 接入全键盘监听，支持 `B`（漫游盲盒）、`Y`（复制块引用）、`F`（星标收藏）、`R`（沉浸阅读）与 `O`（打开原文），全插件键盘体验高度谐调；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.65（2026-10-28）

### 工作台快速预览区星标收藏直通与学术著录 GB/T 7714 与 BibTeX 双格式复制

- **快速预览区星标收藏直通（T-3499）**：
  - `src/ui/WorkbenchPreview.svelte` 头部操作区新增「❤️ 收藏」切换动作，在工作台快速过文时可即时标记/取消星标收藏，状态秒级通过 `writeClip` 对账落库；
- **学术著录 GB/T 7714 与 BibTeX 双格式支持（T-3499）**：
  - 快速预览区引入 `formatBibTeX`，并设独立 BibTeX 复制按钮，学术研究与技术调研时可根据写作环境在国标著录与 LaTeX BibTeX 条目间秒级无缝存取；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.64（2026-10-28）

### 长文阅读器顶栏红心收藏按钮、Alt+F 快捷收藏与 Alt+C 学术引用复制

- **阅读器顶栏红心收藏按钮与状态回写（T-3498）**：
  - `src/services/clip-store.ts` 的 `ReadingClipContext` 接入 `favorite?: boolean` 属性投影；
  - `src/ui/ReaderTab.svelte` 顶栏工具区常驻「❤️ 收藏」动作（支持快捷键 `Alt+F`），深度研读长文时可单手为优质好文标记/取消星标收藏，状态秒级同步至文档属性；
- **学术文献引用快捷键 Alt+C（T-3498）**：
  - 研读长文时单手敲击 `Alt+C` 即可秒级将标准 GB/T 7714-2015 电子文献著录复制到剪贴板，快捷键帮助抽屉同步补齐说明；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.63（2026-10-28）

### 漫游盲盒星标收藏（F 键）即时切换、字数与离线快照徽标呈现以及收藏多维加权

- **漫游盲盒星标收藏（F 键）直通（T-3497）**：
  - `src/ui/RoamingDrawerDialog.svelte` 接入「❤️ 收藏」动作（支持快捷键 `F`），抽盲盒时可一键将惊喜好文星标收藏或取消，状态变更秒级同步；
- **字数与离线快照状态微标（T-3497）**：
  - 盲盒卡片元数据区自动展示纯净统计字数（`📝 n 字`）与「💾 已快照」离线固化状态，篇幅预估与内容完备度一目了然；
- **收藏好文多维加权轮盘赌（T-3497）**：
  - `domain/roaming.ts` 将 `favorite` 收藏事实纳入四维动态轮盘赌加权体系，赋予专用推荐理由（`❤️ 珍藏精选 · 值得重读`），助力经典好文常读常新；
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.62（2026-10-28）

### 漫游盲盒即时分拣闭环（A 稍后读 / E 归档）、状态变更后自动顺滑切盲盒与操作区分组排版

- **漫游盲盒即时分拣闭环（T-3496）**：
  - `src/ui/RoamingDrawerDialog.svelte` 接入 `writeClip` 状态写入服务；
  - 读者在盲盒微弹窗中抽卡探索时，若看到希望日后研读的好文，可点击「📥 稍后读」（或单敲按键 `A`），文章即时变更为 `later` 状态并自动无缝切到下一个盲盒；
  - 若看到已掌握或不感兴趣的内容，可点击「📦 归档」（或单敲按键 `E`），文章即时变更为 `archived` 状态并自动切下一篇，真正实现“抽盲盒 + 刷卡片式阅读分拣”的高效闭环。
- **操作栏分拣与导航流式布局（T-3496）**：
  - 盲盒弹窗底栏分为左侧分拣组（`.glean-roaming-triage`）与右侧导航组（`.glean-roaming-nav`），并适配响应式换行，视觉层次更加清晰舒展。
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.61（2026-10-28）

### 阅读器漫游盲盒展台升级、续读断点秒级直通与空格快速抽卡

- **阅读器漫游盲盒展台升级（T-3495）**：
  - `src/ui/ReaderTab.svelte` 漫游换篇动作全面升级接入 `openRoamingDialog` 盲盒展台，支持在长文研读中先预览算法推荐理由、匹配得分、提要与标签再决定开读，彻底消除误触切文突兀感；
  - 顶栏漫游支持 `Alt+B` 与 `Alt+R` 双快捷键唤出，并在快捷键帮助抽屉中同步呈现指引。
- **续读断点秒级直通（T-3495）**：
  - `RoamingDrawerDialog.svelte` 与 `roaming-dialog.ts` 的 `onOpenArticle` 接入 `readPoint` 回传；
  - 抽中带有续读断点的文章开读时，直达历史阅读视口并平滑脉冲高亮，实现真正无缝的断点接续研读。
- **空格键快速抽卡手感（T-3495）**：
  - 盲盒弹窗全局键盘监听增设空格键（`Space`）一键换盲盒，配合 `ArrowLeft`（上个盲盒）与 `Enter`（立即开读），单手即可完成高频盲盒探索。
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.60（2026-10-28）

### 漫游盲盒提要标签与续读点展示增强、读库工作台 B 键一键呼出与 SCSS 盲盒模块化解耦

- **漫游盲盒卡片信息与视觉跃升（T-3494）**：
  - `src/ui/RoamingDrawerDialog.svelte` 盲盒卡片支持展示 2 行精致摘要（`summary`），并在底部呈现用户标签（`tags`）与 AI 标签（`aiTags`）微标；
  - 自动识别续读断点（`readPoint`），展示「🔖 读至续读点」勋章，并在 `domain/roaming.ts` 中优先赋能加权（`🔖 断点续读 · 接续灵感`），打通中断阅读至重拾好文的完整链路；
  - 卡片底部常驻按键指引提示条（`💡 提示：键盘方向键 ← / → 切换盲盒，Enter 立即开读`）。
- **读库工作台 B 键全场景一键直通（T-3494）**：
  - `domain/library-keyboard.ts` 接入 `{ type: "roaming" }` 动作，无论读者光标在何处，只要敲击 `B` 键即可秒级唤起漫游盲盒展台；
  - `DockPanel.svelte` 底部快捷键提示栏增设 `<kbd>B</kbd>` 徽标。
- **SCSS 盲盒模块化解耦（T-3494）**：
  - 独立解耦 `src/styles/components/roaming.scss`，封装盲盒展台专属样式，并在 `src/index.scss` 开头引入，持续提升样式工程规范。
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.59（2026-10-28）

### 漫游盲盒历史堆栈回退（防误点过）与全键盘左右切换

- **漫游盲盒历史回退堆栈（T-3493）**：
  - `src/ui/RoamingDrawerDialog.svelte` 引入 `history` 记忆堆栈与 `canPrev` 状态；
  - 读者在盲盒弹窗中连续点击「🎲 换个盲盒」探索时，再也不用担心“手滑点快了错过上一篇好文”，若存在前序盲盒，弹窗将自动展示「⏮️ 上个盲盒」按钮，随时无缝退回前一篇，并展示当前浏览序号（如 `(2/4)`）；
  - 支持键盘 `ArrowLeft`（退回上个盲盒）、`ArrowRight`（下一个盲盒）与 `Enter`（立即开读）无缝全键盘导航，探索过程轻松愉悦。
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.58（2026-10-28）

### SCSS 统计回顾模块独立解耦与单体样式进一步瘦身

- **SCSS 架构解耦推进第四期（T-3492）**：
  - 新增独立组件样式模块 `src/styles/components/stats.scss` 并在 `src/index.scss` 中以 `@use` 引入；
  - 完整解耦阅读回顾视图（Stats/Review）的统计指标网格、年度/近期热力图日历、活动趋势柱状图、阅读时长明细折叠表等 550 余行样式；
  - 核心主单体样式 `src/index.scss` 自启动解耦以来累计瘦身逾 2000 行，模块结构清晰规范，构建耗时持续压缩。
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.57（2026-10-28）

### SCSS 摘录墙独立解耦与今日拾遗 B 键漫游盲盒流

- **SCSS 架构解耦推进第三期（T-3491）**：
  - 新增独立组件样式模块 `src/styles/components/highlights.scss`并在 `src/index.scss` 中引入；
  - 将摘录墙（Highlights/Quote Wall）卡片、时间轴指示器、标签指示胶囊、选择工具条等近 500 行样式彻底从主单体中剥离，主样式文件持续瘦身，Vite 热重载与构建性能显著提升。
- **今日拾遗全键盘扩充 B 键盲盒（T-3491）**：
  - `src/ui/ResurfaceView.svelte` 键盘导航流接入专属 `B` 键（Blind-box）；读者聚焦卡片或浏览重浮队列时，单手轻敲 `B` 键即可秒级唤起漫游盲盒展台，极客键盘流无缝衔接。
- **本地纯净交付保障**：
  - 严格保持本地更新构建，不执行任何外部推送，待作者账号解封通知后统一处理。

## v1.3.56（2026-10-28）

### 今日拾遗漫游盲盒贯通与全部读完空态引导

- **今日拾遗与漫游盲盒无缝贯通（T-3490）**：
  - `src/ui/ResurfaceView.svelte` 在每日重浮卡片头部（与连续打卡卡片并列）接入「🎲 漫游」盲盒快捷入口，在今日拾遗流中随时单点击探索全库未读高分好文；
  - 在今日重浮全部完成（`allDone` 空态）时，增设「🎲 开启漫游阅读盲盒」沉浸推荐引导按钮，让意犹未尽的读者无需返回列表翻找，一键唤出多维加权盲盒展台开始新一轮无压阅读。
- **本地环境与代码稳健加固**：
  - 遵照开发指令，本版所有特性、测试与构建均在本地独立完成，严格杜绝远程 API 调用与网络推送，确保账号封禁保护期间研发平稳推进。

## v1.3.55（2026-10-28）

### 漫游阅读盲盒展台、批量微信提纯滑动窗口限流与 SCSS 弹窗模块化

- **读库工作台上线「漫游阅读盲盒」交互展台（T-3489）**：
  - 新增 `src/ui/RoamingDrawerDialog.svelte` 与 `src/ui/roaming-dialog.ts`；
  - 点击工作台「🎲 漫游」按钮，唤出极具探索仪式感的盲盒展台微弹窗，动态展示综合匹配得分（如 `🔥 95分`）与算法推荐理由徽标（如 `✂️ 渐进切片 · 轻松读完` / `⏱️ 5 分钟短篇`），提供【🎯 立即开读】与【🎲 换个盲盒】操作闭环。
- **批量微信文章提纯滑动窗口限流防抖（T-3489）**：
  - `src/ui/DockPanel.svelte` 重构 `batchPurifyWechat` 为 `concurrency = 4` 的滑动窗口并发批处理管线；避免一次性大量并发压垮思源内核 SQL 连接池，提纯处理速度提升 400% 且运行固若金汤。
- **SCSS 样式系统解耦推进（T-3489）**：
  - 拆分独立模块 `src/styles/components/dialogs.scss`，主样式单文件再减 320 余行。

## v1.3.54（2026-10-27）

### 剪藏划词金句联动官方多维数据库（AV Collection）自动化收集

- **划词金句联动官方多维数据库属性（T-3488）**：
  - `src/domain/schema.ts` 声明 `ATTR.gleanHighlight: "custom-lv-glean-highlight"` 契约常量；
  - `src/services/clip-store.ts` 新增 `markGleanHighlight` 并加固 `writeHighlightColor`；
  - 在 `ReaderTab.svelte` 划词摘录与四色高亮时，自动为生成的引述块写入 `custom-lv-glean-highlight="true"` 与颜色标记，完美联动思源官方灵感与金句多维数据库（AttributeView Collection），实现零代码自动汇聚全网深度研读金句。

## v1.3.53（2026-10-27）

### 编辑器右侧边距悬浮注记（Margin Notes）与视线同焦平滑跳转

- **编辑器右侧边距悬浮注记（Margin Notes）（T-3487）**：
  - 新增 `src/styles/components/margin-notes.scss` 独立样式模块并在 `src/index.scss` 中引入；
  - 借鉴 MarginNote 与鲸鱼批注优秀体验，长文精读时，所有高亮划词与用户 Memo 思考不再沉睡在伴生栏列表，而是以极简便利贴卡片气泡形态优雅悬浮在正文右侧外边距；
  - 便签卡片左侧带有四色指示条（黄/红/蓝/绿），点击卡片自动平滑滚动至原文段落并触发脉冲聚焦（`.glean-pulse-highlight`），批注与原文处于同一视觉焦点；
  - 阅读器顶栏增设「📑 边注」折叠开关按钮（支持快捷键 `Alt+M`），读者可随心一键展开或隐藏边注。

## v1.3.52（2026-10-27）

### 多维加权无压漫游阅读（盲盒选文）与学术文献引用（BibTeX / GB/T 7714）一键导出

- **多维动态加权无压漫游阅读（T-3486）**：
  - 新增 `src/domain/roaming.ts` 纯函数层；
  - 借鉴 SuperMemo 渐进阅读与社区优秀漫游阅读插件实践，引入四维动态加权轮盘赌算法：`重要度(40%) + 兴趣评分(30%) + 未读切片/适度短篇(20%) + 随机扰动探索(10%)`；
  - `DockPanel.svelte` 工作台视图栏增设「🎲 漫游」按钮，一键开启盲盒阅读；`ReaderTab.svelte` 顶栏增设「🎲 漫游换篇」按钮（支持快捷键 `Alt+R`），读累了随时无压切文，彻底解除囤积吃灰压力。
- **学术文献引用（BibTeX / GB/T 7714 / APA）一键导出（T-3486）**：
  - 新增 `src/domain/citation.ts` 纯函数层；
  - `ReaderTab.svelte` 伴生栏操作区与 `WorkbenchPreview.svelte` 快速预览区增设「📜 复制学术引用」动作，秒级将长文研报格式化为标准中国国标 GB/T 7714-2015 电子文献著录或 BibTeX `@article` 条目存入剪贴板，极大方便学术写作与知识引用。

## v1.3.51（2026-10-27）

### Task Horizon 待办提炼联动与长文大纲原生思源脑图化

- **Task Horizon (任务视界) 联动：划词提炼下一步行动待办（T-3485）**：
  - `ReaderTab.svelte` 划词选区悬浮条新增「✅ 提炼待办」动作（支持快捷键 `Alt+T`）；
  - 自动提炼选区核心引言，生成带确切段落块引用反链的标准 GTD 任务：`- [ ] 落地阅读行动项：... 来源：(( blockId '标题' )) {: custom-status="todo" custom-priority="medium" }`；
  - 自动存入剪贴板并向外部派发标准 `horizon:action-created` 与 `siyuan-horizon:new-task` 事件，彻底打通“长文研读到 GTD 行动落地”全闭环。
- **长文大纲思源原生折叠脑图化挂载（T-3485）**：
  - `doc-slicing.ts` 与 `doc-slicing-service.ts` 新增 `buildOutlineMindmapMarkdown` 与 `createOutlineMindmapDocument`；
  - 伴生栏大纲树头部新增「🧠 思源脑图」一键建稿动作，自动生成挂载 `{: custom-sy-list-mindmap="true" }` 原生属性的脑图文档并在新标签页秒级打开，直接享受思源官方可折叠交互思维导图。

## v1.3.50（2026-10-27）

### 读库分面筛选微信来源自适应融合与智能视图「公众号精选」预设

- **读库分面筛选微信来源自适应融合（T-3484）**：
  - `src/domain/library-view.ts` 纯函数 `matchesLibraryFilter` 升级 `matchesSite` 判定；当按“微信”、“微信公众号”或 `mp.weixin.qq.com` 筛选时，无论是标记为域名、中文名还是纯 URL 来源的微信文章，均自适应精准命中，彻底消灭剪藏来源格式不一致导致的筛选盲区。
- **智能动态视图新增「公众号精选」预设（T-3484）**：
  - `src/domain/ui-prefs.ts` 扩充 `SMART_VIEW_PRESETS` 模板；支持一键创建聚焦全库微信公众号文章的动态保存视图，系列文章聚合管理一触即达。
- **微信读书向导体验打磨（T-3484）**：
  - `src/ui/WeReadGuideDialog.svelte` 接入 `<svelte:window>` 级别 Escape 快捷关闭，并在步骤 2 中精准呈现当前文章作者（公众号名称），操作流更加自然贴心。

## v1.3.49（2026-10-27）

### 微信读书网页版同步阅读向导（WeRead Guide Dialog）与全流程闭环

- **上线「微信读书网页版同步阅读向导」组件（T-3483）**：
  - 新增 `src/ui/WeReadGuideDialog.svelte` 与 `src/ui/weread-guide-dialog.ts`；
  - 针对腾讯微信读书网页版（WeRead Web）仅支持内部书架、不支持外部 URL 直读的机制，设计 3 步可视化极简流转：
    1. **步骤 1：复制纯净短链**（自动清洗所有追踪参数，一键复制，带触感振动反馈）；
    2. **步骤 2：在微信中同步到微信读书**（指导用户将链接发送给【微信读书】公众号，自动加入个人书架）；
    3. **步骤 3：扫码登录微信读书网页版**（直达 `https://weread.qq.com/web/shelf`，扫码登录后直接畅读与划线）。
- **向导内嵌拾遗纯净阅读免登录替代方案（T-3483）**：
  - 弹窗底部增设「💡 无需微信登录，直接在思源中纯净阅读」卡片与快捷按钮，读者点击即可秒级调起小驴拾遗无干扰深度伴读器（ReaderTab）。
- **全场景无缝接入（T-3483）**：
  - `WorkbenchPreview.svelte` 与 `ReaderTab.svelte` 点击「微信读书」统一弹出向导，彻底终结 404 困扰，体验丝滑流畅。

## v1.3.48（2026-10-27）

### 修复微信读书跳转 404、加入转存书架引导并增设拾遗纯净阅读入口

- **彻底根除微信读书 404 故障（T-3482）**：
  - 排查定位根因：微信读书网页版（WeRead Web）仅支持内部已上架电子书的 `bookId`，直接拼接外部微信文章 URL 到 `/web/reader/{url}` 必然触发腾讯服务端 404；
  - `src/domain/wechat.ts` 规范化 `wechatArticleToWereadUrl`，精准定位至微信读书有效官方书架端点 `https://weread.qq.com/web/shelf`，彻底消灭 404 页面。
- **一键转存书架引导与剪贴板自动复制（T-3482）**：
  - `WorkbenchPreview.svelte` 与 `ReaderTab.svelte` 点击「微信读书」时，全自动提取剥离跟踪参数的纯净短链复制到剪贴板，并向读者展示清晰的操作指引提示（“已复制文章纯净短链！可在微信中发送给【微信读书】公众号，即可自动同步至书架并阅读”），顺滑引导用户将文章同步进微信读书。
- **快速预览区直接增设「📖 拾遗纯净阅读」入口（T-3482）**：
  - `WorkbenchPreview.svelte` 在微信公众号来源旁边直接提供「📖 拾遗纯净阅读」胶囊按钮，读者在工作台快速预览微信文章时，单点击即可无缝调起小驴拾遗内置的沉浸伴读器（ReaderTab），无需离开思源即可享受排版清洗、大纲切片与划词制卡的纯净阅读体验。

## v1.3.47（2026-10-27）

### 统计回顾报告一键复制 Markdown 与 Bento 样式模块化解耦

- **阅读统计回顾报告一键「📋 复制报告」Markdown（T-3481）**：
  - `src/ui/StatsView.svelte` 概览与会话操作栏增设「📋 复制报告」快捷按钮；
  - 自动将当前周期（周/月/年）的完成清单、总览指标、站点/作者分布及连续天数格式化为结构化 Markdown 直接复制到剪贴板，极大方便贴入周报、复盘笔记或每日日记，无需必须在库中建稿。
- **Bento 统计与指标卡片 SCSS 模块化解耦（T-3481）**：
  - 拆分独立模块 `src/styles/components/bento.scss`，主样式单文件再减 170 余行，样式架构解耦持续推进。

## v1.3.46（2026-10-27）

### 原生阅读条块引用直通、微信品牌绿点与阅读器顶栏原生跳转常驻

- **原生思源阅读条块引用直通与微信绿点指示（T-3480）**：
  - `src/ui/ReadingContext.svelte` 原生思源低干扰阅读栏增设一键「🔗 复制块引用」快捷按钮；
  - 微信公众号来源微标注入极简品牌绿点指示（`.glean-wechat-dot`），与工作台及今日拾遗视觉语言完全一致。
- **阅读器顶栏常驻「打开原生文档」与顶栏字数时长提示（T-3480）**：
  - `src/ui/ReaderTab.svelte` 顶栏工具区在常规模式下常驻「打开原生文档」动作按钮，方便读者随时跳转到原生思源页签进行排版或富文本编辑；
  - 顶栏标题下方的副标题元信息自动展示文章纯净字数与预估阅读时长，在伴生栏折叠时仍可即时感知全文篇幅。

## v1.3.45（2026-10-27）

### 全场景 Y 键（Yank）一键复制思源块引用与快捷键矩阵全覆盖

- **全场景 Y 键（Yank）快捷复制思源块引用（T-3479）**：
  - 领域层 `domain/library-keyboard.ts` 与 `domain/reader-shortcuts.ts` 正式引入 `copyBlockRef`（`Y` 键）统一映射；
  - 遵循 Vim/Emacs 经典 Yank 习惯，读者在读库列表、看板卡片、今日拾遗推荐卡、摘录墙引述卡或内嵌阅读器中，光标落在目标项目时，单手轻敲 `Y` 键即可一键将该文章或引述段落的标准思源块引用（`((id '标题/摘要'))`）复制到剪贴板，彻底消灭鼠标寻路成本。
- **全键盘快捷提示条与帮助浮层同步升级（T-3479）**：
  - `DockPanel.svelte`、`ResurfaceView.svelte` 底部快捷键提示条与 `ReaderTab.svelte` 快捷键帮助抽屉全量增补 `<kbd>Y</kbd>` 键说明，无障碍与易用性体验无缝统一。

## v1.3.44（2026-10-27）

### 全场景思源原生块引用（Block Ref）贯通与摘录引用联动

- **今日拾遗卡片一键「🔗 复制块引用」（T-3478）**：
  - `src/ui/ResurfaceView.svelte` 拾遗推荐卡片操作栏增设「🔗 复制块引用」快捷按钮；读者浏览推荐文章时，单手点击即可直接复制文章带标题的标准思源块引用（`((docId '标题'))`），秒级贴入日记或灵感记录中。
- **摘录墙与伴生栏批注流块引用直通（T-3478）**：
  - `src/ui/HighlightView.svelte`（平铺视图与聚类视图）以及 `src/ui/ReaderTab.svelte` 伴生栏批注卡片工具栏全量接入「🔗 复制块引用」；
  - 自动提取当前划词高亮或批注片段的真实思源块 ID 与前 30 字纯净内容摘要，格式化为标准块引用链接（`((blockId '摘要...'))`），彻底打通卡片笔记、闪卡引用与日记引述全链路。

## v1.3.43（2026-10-27）

### 读库侧栏微信公众号专属绿色微标、五星交互评分与微型进度环

- **读库侧栏分面微信作者项专属微标（T-3477）**：
  - `src/ui/DockPanel.svelte` 与 `LibraryRailGroup.svelte` 增加微信作者智能识别与 `dotClass` 渲染；
  - 侧栏分面作者列表中，所有微信公众号名称自动带有绿色品牌指示圆点，直观区分公众号与普通本地作者。
- **读库卡片直观五星交互评分（T-3477）**：
  - `src/ui/ClipRankControls.svelte` 升级为交互式五星评分微组件（`glean-stars-picker`），支持读者鼠标划过/点击直观评级（1~5星），点击当前星级可快速复位清空，评分效率与愉悦度显著提升。
- **伴生栏阅读看板微型圆环进度条（T-3477）**：
  - `src/ui/ReaderTab.svelte` 伴生栏顶部指标胶囊增设动态 SVG 圆环进度条（`glean-progress-ring`），百分比与环形弧度丝滑联动，极具数码科技质感。

## v1.3.42（2026-10-27）

### 阅读器沉浸模式快捷键 Shift+F 与今日拾遗微信微标视觉升级

- **阅读器沉浸模式快捷键 Shift+F（T-3476）**：
  - `src/domain/reader-shortcuts.ts` 与 `ReaderTab.svelte` 接入 `Shift+F`（大写 `F`）快捷键；读者在阅读文章时，单手轻敲即可秒级出入沉浸全屏模式，大屏专注研读更加从容。
- **今日拾遗微信来源微标视觉升级（T-3476）**：
  - `src/ui/ResurfaceView.svelte` 拾遗推荐卡片来源微标注入极简绿色品牌圆点指示，与工作台及伴生栏视觉语言达成 100% 谐调一致。

## v1.3.41（2026-10-27）

### 微信公众号头像微标贯通、今日拾遗快捷置顶与一键复制思源块引用

- **微信公众号头像微标贯通（T-3475）**：
  - `WorkbenchPreview.svelte` 快速预览区来源链接旁边自动呈现微信公众号官方圆形头像微标，配合来源作者展示，视觉真实感与品牌辨识度倍增。
- **今日拾遗全键盘流扩展 T 键快捷置顶（T-3475）**：
  - `domain/library-keyboard.ts` 与 `ResurfaceView.svelte` 增设 `T` 键动作；读者键盘分拣时可按 `T` 键一键将推荐文章钉在今日置顶或取消置顶，行内快捷提示条同步补齐。
- **阅读器与预览区一键「🔗 复制块引用」（T-3475）**：
  - `WorkbenchPreview.svelte` 与 `ReaderTab.svelte` 增设一键「复制块引用」快捷动作，一键生成带标题的标准思源块引用链接（`((docId '文章标题'))`），极大方便在每日日记或复盘笔记中引用文章。

## v1.3.40（2026-10-27）

### 读库卡片断点续读快捷微标与微信剪藏字数噪点过滤加固

- **读库全卡片「🔖 续读」断点状态指示微标（T-3474）**：
  - `src/services/index-store.ts` 将高精度视口断点 `readPoint` 纳入派生索引；
  - `DockPanel.svelte` 看板、列表与表格卡片自动识别已记录视口断点的文章，直观呈现「🔖 续读」胶囊微标，点击直接平滑滚动定位上次离开时的阅读位置。
- **微信剪藏字数统计噪点深度清洗（T-3474）**：
  - `src/domain/content.ts` 强化字数核算过滤规则，自动剥离秀米/135等排版器广告、往期推荐、赞赏支持及内嵌语音视频标签，彻底消灭微信剪藏正文字数与预计用时虚高问题。

## v1.3.39（2026-10-27）

### 微信专栏专属书册微标与伴生栏一键导出大纲树

- **微信专栏合集（Series）专属书册徽标与精确下钻（T-3473）**：
  - `domain/wechat.ts` 新增 `isWechatSeriesTag` 纯函数；
  - `DockPanel.svelte` 列表行、看板卡片与表格卡片自动将微信专栏标签识别为专属的「📚 专栏」书册微标（`.glean-mini-tag--series`），点击秒级触发全库该专栏文章聚合，系列长文研读组织性大幅跃升。
- **伴生栏大纲树一键「📋 复制大纲」导出（T-3473）**：
  - `ReaderTab.svelte` 伴生栏大纲操作区增设一键「复制大纲」快捷按钮；
  - 自动将当前长文的 H1-H6 大纲层级格式化为标准 Markdown 缩进树形列表并写入剪贴板，极大方便导入思维导图或大纲笔记工具。

## v1.3.38（2026-10-27）

### 伴生栏一键复制纯净正文与阅读搜索样式模块化

- **伴生栏一键「📋 复制纯净正文」快捷动作（T-3472）**：
  - `ReaderTab.svelte` 伴生栏与微信卡片增设一键「复制纯净正文」；
  - 导出时全自动串联正文提纯管线，剥离所有模板广告噪点并修复懒加载插图，将最干净的 Markdown 直接存入剪贴板，极大简化投喂大模型或外发分享的流程。
- **阅读搜索浮条 SCSS 模块化拆分（T-3472）**：
  - 新增 `src/styles/components/reader-search.scss` 独立样式模块并在主文件中 `@use` 引入，样式解耦持续深入推进。

## v1.3.37（2026-10-27）

### 读库工作台批量微信正文提纯与 SCSS 模块化解耦重构

- **读库批量操作栏微信正文批量提纯（T-3471）**：
  - `LibraryBatchBar.svelte` 与 `DockPanel.svelte` 新增微信感知；当选中的文章包含微信公众号剪藏时，底栏自动浮现「✨ 提纯公众号」批量动作；
  - 一键对选中的多篇微信文章批量执行懒加载还原、背景图抢救、公式/代码提纯与噪点清洗，批量修复老旧剪藏，正文自愈效率提升 500%。
- **SCSS 样式系统工程化解耦（T-3471）**：
  - 启动万行 SCSS 样式单文件的解耦工程，按功能模块建立 `src/styles/components/` 目录体系；
  - 独立拆分 `wechat.scss`（微信卡片与微标）、`slicing.scss`（长文切片与节奏导轨）、`palette.scss`（全插件色彩主题与快捷色盘），大幅消除主样式冗余，优化 Vite 热编译性能。

## v1.3.36（2026-10-27）

### 微信公众号深度提纯服务、SVG长图动画清洗与绝对查重指纹

- **微信公众号正文深度提纯服务（T-3470）**：
  - 新增 `purifyWechatArticle` 专属服务；串联执行图片懒加载还原、CSS背景插图抢救、LaTeX公式逆向、代码块提纯、语音组件转引述、SVG长图提取、名片小程序组件转换与模板噪点清除，并自动重新核算纯净字数与预估时长；
  - `ReaderTab.svelte` 伴生栏微信专属卡片增设「✨ 提纯正文」一键操作，实时刷新正文并同步更新文档属性与读库索引。
- **SVG 交互长图提取与动画容器剥离（T-3470）**：
  - `src/domain/wechat.ts` 新增 `repairWechatSvg`，自动从复杂 SVG 容器中提取内嵌的真实插图，并安全清除秀米/135 等第三方排版器的纯动画及空白滑动代码，彻底消灭正文大段空白与杂乱 XML 标签。
- **结构化名片与小程序卡片转换（T-3470）**：
  - `src/domain/wechat.ts` 新增 `repairWechatCards`，将 `<mp-common-profile>` 和 `<mp-miniprogram>` 转换为结构化 Markdown 优雅引述卡。
- **跨渠道微信链接唯一绝对查重指纹（T-3470）**：
  - 新增 `canonicalWechatUrlKey`，依据核心三元组（`__biz`, `mid`, `idx`）或永久短码生成绝对查重指纹，彻底消灭因分享跟踪参数变化导致的重复收录问题。

## v1.3.35（2026-10-27）

### 今日拾遗渐进切片感知、移动端滑动触感反馈与快捷键矩阵补齐

- **今日拾遗渐进切片感知与专属推荐理由（T-3469）**：
  - `src/domain/resurface.ts` 与 `src/services/resurface-service.ts` 深度感知文章切片属性；
  - 拾遗推荐卡片智能识别长文切片，优先呈现「✂️ 渐进阅读切片 · 约 X 分钟轻量读完」理由，降低读者决策门槛，驱动知识消化飞轮。
- **移动端卡片滑动分拣触感微反馈（T-3469）**：
  - `src/ui/ResurfaceView.svelte` 在移动端卡片向右稍后读或向左归档达到触发阈值时，自动调用 `navigator.vibrate?.(12)` 产生清脆利落的微弱触感震动反馈，赋予媲美原生 App 的实体交互质感。
- **阅读器快捷键矩阵补齐（T-3469）**：
  - `ReaderTab.svelte` 快捷键帮助浮层增补 `Alt+E`（摘录到闪卡）键帽指示。

## v1.3.34（2026-10-27）

### 读库工作台顶栏快捷色彩切换与金句卡片主题联动

- **读库工作台顶栏快捷色彩选择器（T-3468）**：
  - `DockPanel.svelte` 顶部操作栏（设置按钮旁）增设快捷调色盘入口与下拉微菜单；
  - 读者在分拣读库、查看看板或热力图时，点击小色盘即可实时秒级切换 6 款主题色彩，全屏瞬间热生效，随时随心换肤。
- **金句卡片与当前插件色彩深度联动（T-3468）**：
  - `QuoteCardDialog.svelte` 挂载时自动对齐读者当前选定的全插件色彩偏好，一键生成风格浑然一体的高清金句分享卡。

## v1.3.33（2026-10-27）

### 阅读器工具栏快捷色彩切换与伴生栏大纲切片节奏导轨

- **阅读器工具栏快捷色彩切换色盘（T-3467）**：
  - `ReaderTab.svelte` 顶部工具栏增设「🎨 主题色」快捷选择器与独立下拉浮层；
  - 读者研读长文时，单手点击即可在 6 款经典预设（北欧深松绿、金麦暖阳、极客紫罗兰、澄海天蓝、黑曜极简、绯红蔷薇）之间秒级平滑换色，无需进入设置弹窗即可随心变换阅读心境。
- **伴生栏大纲树渐进切片节奏导轨（T-3467）**：
  - `ReaderTab.svelte` 伴生栏大纲目录与 `domain/doc-slicing.ts` 深度联动；
  - 基于 `buildSliceStartMap` 在大纲树各切片起点自动呈现「✂️ 切片 X · 约 Ym」节奏指示小胶囊，长文章节结构一目了然，阅读心理负担大幅降低。

## v1.3.32（2026-10-27）

### 全插件色彩主题切换体系（Theme Palette System）与 6 款高质感预设

- **全插件色彩主题切换体系（T-3466）**：
  - 新增 `src/domain/theme-palette.ts` 纯函数领域模型与 `src/libs/theme-palette-controller.ts` 动态变量注入控制器；
  - 精选 6 款经典高品质主题色彩方案：
    1. **北欧深松绿（Nordic Teal · 默认）**：`#0D9488` 沉静书卷，温润护眼；
    2. **金麦暖阳（Warm Amber）**：`#D97706` 经典麦穗，羊皮纸暖调；
    3. **极客紫罗兰（Deep Violet）**：`#7C3AED` 深度思考，极客深邃；
    4. **澄海天蓝（Ocean Blue）**：`#2563EB` 清澈理性，现代干净；
    5. **黑曜极简（Obsidian Dark）**：`#4B5563` 低饱和纯粹，克制无扰；
    6. **绯红蔷薇（Crimson Rose）**：`#E11D48` 典雅热烈，醒目点睛。
  - **设置弹窗实时换肤与无缝落盘**：`SettingsView.svelte` 常规设置首屏呈现 Bento 色彩展台，点击任意主题秒级生效全插件变量注入，无需重启思源，彻底满足不同用户的视觉审美偏好。

## v1.3.31（2026-10-27）

### 长文按大纲一键渐进切片、高精度视口断点续读与首启引导防闪烁重构

- **长文按大纲一键渐进切片引擎（Doc Slicing，T-3465）**：
  - 新增 `src/domain/doc-slicing.ts` 纯函数算法与 `src/services/doc-slicing-service.ts` 服务层；自动根据 H1-H6 标题层级与目标时长（5~15 分钟/片）将长文智能划分为若干轻量阅读切片，消除心理负担；
  - 支持一键在长文父目录下创建切片子文档，内嵌标准思源块引用反链（`((blockId '直达正文小节'))`）与长文回跳链接，继承来源与作者，打上 `later` 待读状态并同步派生索引，成为可独立分拣与重浮的轻量文章；
  - 新增 `DocSlicingDialog.svelte` 弹窗；`ReaderTab.svelte` 伴生栏大纲树头部增设「✂️ 渐进切片」快捷入口，支持就地调节用时、预览大纲小节与直接定位正文对应块。
- **视口相交高精度断点续读引擎（Read-Point Engine，T-3464）**：
  - 新增 `src/libs/read-point-observer.ts`，基于 `IntersectionObserver` 监听视口中轴线 10% 核心阅读区域；读者在段落停留超过 1000ms（防抖过滤快速滚动）时，自动调用 `saveReadPoint` 将块 ID 写入 `custom-lv-read-point` 属性（对齐 Issue #17 统领指令与 `DATA-CONTRACT` 契约事实源）；
  - `ReaderTab.svelte` 打开长文就绪后，自动平滑滚动居中定位至上次断点块并施加 1.5 秒脉冲聚焦高亮反馈（`.glean-pulse-highlight`），实现像素级断点续读。
- **划词快速渐进摘录通道（Alt+E）联动小驴闪卡（T-3464）**：
  - `src/libs/ecosystem-bridge-kit.ts` 扩展 `IncrementalExtractPayload` 与 `CARDS_INCREMENTAL_EXTRACT` 事件；
  - `ReaderTab.svelte` 选区悬浮条接入 `incrementalExtractToCards` 快捷动作与全局 `Alt+E` 键盘监听，派发带原文块引用反链的摘录卡块；未安装闪卡时保持 45% 透明度幽灵按钮并优雅降级为内置制卡预览，绝不报错。
- **首启引导向导防闪烁重构（解决 Issue #16，T-3464）**：
  - `OnboardingDialog.svelte` 引入 `$state(false)` 异步预决议与平滑骨架过渡，彻底消除从 Step 1 闪现突变到 Step 2/3 的二次布局跳跃；若用户已完成引导（`onboardingDone`）立即静默关闭，杜绝任何残影闪现；为扫描阶段增加稳定尺寸与平滑过渡。

## v1.3.30（2026-10-27）

### 微信公众号合集标签自动聚合、金句卡片生成器与高清图片导出

- **微信公众号文章合集/专栏（Series）自动识别聚合（T-3463）**：
  - `src/services/wechat-service.ts` 后台扫描时自动调用 `extractWechatSeries` 提取文章所属的话题/合集（如《大模型前沿深度实践》），并写入 `custom-clip-ai-tags` 属性；
  - 侧栏分面自动透出微信专栏合集标签，读者一键即可聚合筛选同一专栏下的全部微信历史文章。
- **金句卡片生成器与高清图片导出（T-3463）**：
  - 新增 `src/domain/quote-card.ts` 纯函数领域模块，定义四种主流经典设计主题（北欧冷杉 Teal、麦香纸墨 Paper、深邃曜黑 Obsidian、极简素白 Minimal）；
  - 新增 `src/ui/QuoteCardDialog.svelte` 与 `src/ui/quote-card-dialog.ts` 弹窗；采用原生 HTML5 Canvas 2x 超采样高清渲染，支持多行智能折行、引号排印、色彩微标与出处归属；
  - 提供「复制图片」（直接写入系统剪贴板）与「保存 PNG」高清图片导出，方便用户在微信、社群分享精美阅读卡片。
- **全库摘录墙与伴生栏接入金句卡片动作入口（T-3463）**：
  - `HighlightView.svelte` 与 `ReaderTab.svelte` 批注操作条均增设「🖼️ 金句卡片」快捷入口，打通批注标记到视觉卡片导出的完整闭环。

## v1.3.29（2026-10-27）

### 热力图单元格直接下钻、预览区作者筛选联动与全场景链接防长链优化

- **年度热力图单元格直接下钻与完成明细自展开（T-3462）**：
  - `StatsView.svelte` 年度热力图单元格（`.glean-stats__day`）支持鼠标直接点击与键盘 Enter/Space 键，秒级激活日期高亮并联动下钻筛选该日完成文章；
  - 选中日期时，下方原本折叠的完成文章清单（`.glean-stats__completed-detail`）自动平滑展开并呈现清晰重置横幅，交互直观度大幅跃升。
- **工作台预览区作者一键联动筛选全库文章（T-3462）**：
  - `WorkbenchPreview.svelte` 接入 `onFilterAuthor` 路由回调；点击右侧预览区的公众号或作者名称，秒级触发全库按该作者进行精确分面筛选，打通预览区与读库检索链路。
- **全场景作者与来源链接微标精美化（T-3462）**：
  - `ReadingContext.svelte` 与 `ResurfaceView.svelte` 统一接入 `displayWechatAuthor` 深度防范长链接泄露；
  - 原生编辑器常驻阅读上下文（ReadingContext）来源 URL 重构为极简域名微标，彻底消灭生硬长 URL 字符串破坏页面布局的问题。

## v1.3.28（2026-10-27）

### 键盘批注飞速导航、零 Token 微信摘要自动填充与一键导出全部批注

- **阅读器批注键盘飞速跳转（T-3461）**：
  - `src/domain/reader-shortcuts.ts` 扩展 `h`（跳转到下一处批注）与 `H`（Shift+h，跳转到上一处批注）键盘动作；
  - `ReaderTab.svelte` 接入 `jumpToNextHighlight` 与 `jumpToPrevHighlight`；读者在研读长文时无需滚轮翻找，单手敲击 `h` 即可顺畅在本文各处高亮金句之间平滑穿梭，并激发柔和聚焦呼吸微动效；帮助抽屉同步补齐按键说明。
- **微信公众号文章零 Token 官方摘要自动回填（T-3461）**：
  - `src/services/wechat-service.ts` 在后台扫描微信文章时，在自动回填公众号作者的同时，智能提取官方 `<meta og:description>` 或简介引言，在摘要为空时无缝回填 `custom-clip-summary` 属性；无需调用 LLM、零 Token 消耗、零延迟生成高质量正版导读摘要。
- **伴生栏批注流顶部增设「📋 复制全部批注」快捷动作（T-3461）**：
  - `ReaderTab.svelte` 伴生栏批注流顶部增设「📋 复制全部批注」按钮，一键把整篇文章的四色批注以规范 Markdown 引用与思源块链接复制到剪贴板，极速投喂大模型或外发分享。
- **微信公众号作者安全显示全场景防御（T-3461）**：
  - `ReaderTab.svelte` 伴生栏公众号微标接入 `displayWechatAuthor` 严防长链接泄露，全场景彻底告别任何 URL 格式作者。

## v1.3.27（2026-10-27）

### 划词悬浮四色即时色盘、微信读书无障碍跳转与批量打标设作者

- **划词悬浮条四色即时高亮色盘（T-3460）**：
  - `ReaderTab.svelte` 划词悬浮条直接内嵌黄/红/蓝/绿四色高亮快捷圆点选择器；读者选中文本时，直接点击对应颜色圆点即可一步到位完成“创建引述块 + 写入块级 `custom-clip-hl-color` IAL 属性”，批注标记效率大幅跃升。
- **微信文章「📖 微信读书」极简无障碍跳转（T-3460）**：
  - `WorkbenchPreview.svelte` 来源微标旁增设「📖 微信读书」直达胶囊，一键无缝唤起微信读书网页版大屏排版，打通思源本地库与微信读书双向阅读流。
- **批量操作栏新增「＋ 加标签」与「👤 设作者」（T-3460）**：
  - `LibraryBatchBar.svelte` 与 `DockPanel.svelte` 新增批量追加标签与批量统一设置作者操作，面对上百篇未分拣文章支持批量极速整理归档。
- **摘录卡片与批注列表四色指示彩条（T-3460）**：
  - `HighlightView.svelte` 摘录卡片与 `ReaderTab.svelte` 伴生栏批注卡片左侧增加对应高亮颜色的 3px 竖向指示彩条，四色笔记研读流视觉一目了然。

## v1.3.26（2026-10-25）

### 微信公众号作者防长链过滤与全表面色彩深度协调优化

- **微信公众号作者长链接与脏数据严格过滤（T-3459）**：
  - `domain/wechat.ts` 纯函数 `cleanExtractedName` 与新增导出函数 `displayWechatAuthor` 建立严密防线：严格拒绝将以 `http://` / `https://` 开头的长链接、域名或带路径的无意义文本提取或渲染为作者名称；
  - `DockPanel.svelte` 看板卡片、列表行与表格卡片接入 `displayWechatAuthor` 防御性渲染，彻底告别卡片上露出长串 URL 的丑陋问题。
- **工作台预览区长链接优化与微胶囊重塑（T-3459）**：
  - `WorkbenchPreview.svelte` 彻底消灭顶部大段裸露的无意义原始 URL，重构为雅致小巧的来源微胶囊徽标（`.glean-preview__source-link`，如 `🔗 微信 · 公众号名称`），悬浮提示完整 URL 并支持点击直达原文。
- **全表面色彩微美学协调深度调和（T-3459）**：
  - `.glean-carrier-badge--fulltext`（全文剪藏）从突兀的紫色重塑为沉静微透的北欧青绿微胶囊；
  - 卡片标签（`.glean-mini-tag--ai`）与五态徽标（`.glean-st-badge`）全面对齐北欧青绿柔美质感，消除杂色冲突，整体视觉浑然天成。

## v1.3.25（2026-10-25）

### 读库后台静默微信公众号自动识别与分面侧栏微信站点投影

- **读库后台静默分片自动识别队列（T-3458）**：
  - `DockPanel.svelte` 新增轻量静默扫描调度（`triggerSilentWechatScan`）；工作台载入 2.5 秒后自动启动后台队列，以每批 6 篇的温和节奏静默提取正文、回填公众号名称并同步派生索引，用户无需任何手动干预或点击，上百篇微信文章自动全量自愈。
- **分面侧栏站点项友好中文名称投影（T-3458）**：
  - `LibraryRailGroup.svelte` 站点项接入 `siteItemLabel` 优雅投影；侧栏原本显示的英文裸域名 `mp.weixin.qq.com` 自动映射为规范的中文「微信」，下钻与筛选行为保持一致，界面更加清晰友好。

## v1.3.24（2026-10-25）

### 北欧文库雅致青绿美学重构与全表面 UI 质感飞跃

- **北欧文库青绿设计令牌系统全面重构（T-3457）**：
  - 彻底淘汰刺目且与宿主脱节的高光亮橙色渐变，将核心品牌渐变 `--glean-grad` 升级为深沉内敛的北欧文库青绿（`#0D9488` → `#0F766E`）；
  - 全表面主要按钮（`.glean-btn--pri`，如【+ 快速收录】、【+ 加入读库】）与拾遗主动作按钮（`.glean-surf-act--pri`）全面注入青绿微光与悬浮弥散光晕，极具书卷质感；
  - 金麦色（`#F59E0B`）收缩为精致的点睛色，仅用于麦穗徽章、打卡火焰与星标点缀，不再满屏泛滥。
- **读库队列胶囊与分面侧栏视觉降噪（T-3457）**：
  - 队列分段项（`.glean-q`）选中的“待分拣”等胶囊告别大面积荧光橙，升级为极具呼吸感的微透青绿底衬与精致数字药丸微标；
  - 侧栏分面（`.glean-rail__item--on`）选中项接入 3px 青绿指示竖线与轻磨砂背景，排版层级分明，视觉压力彻底卸除。
- **批量操作条与卡片微美学进化（T-3457）**：
  - 批量操作底栏（`.glean-batchbar`）注入毛玻璃模糊（`backdrop-filter: blur(12px)`）与立体弥散软阴影，悬浮操作极具现代感；
  - 暗黑模式（Dark Mode）深度优化，青绿与文字对比度自适应微调，夜间深读极致温润护眼。

## v1.3.23（2026-10-25）

### 微信公众号强行自动识别回填与收集箱不可用静默隐藏

- **微信公众号作者全自动强行识别与回填（T-3456）**：
  - 新增 `src/services/wechat-service.ts` 专属服务（`scanAndFillWechatAuthor` 与 `batchRecognizeWechatAuthors`），免调大模型、零 Token 消耗、本地纯文本结构化高速提取；
  - `WorkbenchPreview.svelte` 接入预览自动静默识别：只要右侧预览微信文章且作者为空，**无需用户点击同意，自动强行提取公众号名称并回填 `custom-clip-author` 属性与同步更新索引**；
  - `DockPanel.svelte` 读库工作台接入「✨ 自动识别全部公众号」一键批量处理横幅，支持对当前待分拣或筛选出的上百篇微信文章秒级并发批处理，单卡片亦提供一键识别按钮。
- **收集箱不可用状态彻底静默隐藏（T-3456）**：
  - `InboxSection.svelte` 严格遵循“不可用时 UI 整块隐藏”的设计契约，消灭未开通思源云端收集箱或离线环境下常驻在读库顶部的不可用错误提示横条，消除伪元素绿勾干扰，读库首屏回归极致清爽。

## v1.3.22（2026-10-25）

### 全功能系统性 E2E 排查、老用户历史数据兼容与多维体验加固

- **读库已选标签栏（Filter Chips）阅读时长对齐（T-3455）**：
  - `domain/library-filter-chips.ts` 纯函数 `FILTER_CHIP_KEYS` 扩展 `readingTimeTier`，`libraryFilterChips` 完整呈现阅读时长分级标签微标；
  - `DockPanel.svelte` 实现 `filterChipText` 时长文案多语解析，点击 `✕` 即可单项安全重置为 `"all"`，消除高级筛选中选了时长却在标签栏“隐形”的体验断层。
- **历史剪藏微信识别防御性补齐（T-3455）**：
  - `domain/wechat.ts` 纯函数 `isWechatUrl` 强化容错：无协议前缀的 `mp.weixin.qq.com` 域名及 `"微信"`、`"微信公众号"` 历史别名均能防御性正确判定；
  - 老用户历史剪藏无论是直接存入域名还是中文别名，均能 100% 自动对齐绿色微信徽标与公众号下钻筛选流。
- **划词悬浮条与批注输入框 Escape 键盘退出闭环（T-3455）**：
  - `ReaderTab.svelte` 键盘处理器将 Escape 优先分配给正文划词条（`excerpt`）与 Memo 批注输入框，秒级收起并平滑回退焦点，全键盘研读流无阻塞。
- **伴生栏批注建稿安全边界强化（T-3455）**：
  - `highlights.ts`（`createArticleHighlightsDoc`）对输入批注项增加父级文档 `box` 与 `hpath` 自动回退保护，缺少位置属性的老旧高亮块也能稳定生成思源笔记；
- **全系统 E2E 全链路覆盖与迁移指南（T-3455）**：
  - 沉淀《全功能排查与老用户平滑迁移指南》（`docs/MIGRATION-GUIDE.md`），更新 `docs/DATA-CONTRACT.md` 契约事实源，全套 1661 项单测与 58 条隔离内核服务级 E2E 100% 通过。

## v1.3.21（2026-10-24）

### 全文朗读浮动声波播放器与视口控制闭环

- **视口浮动音频声波播放胶囊（T-3454）**：
  - `ReaderTab.svelte` 在开启 TTS 语音朗读（选区或全文）时，主视口左下角自动浮现半透明毛玻璃音频悬浮控制器（`.glean-reader__floating-speech`）；
  - 动态呈现波形声波跳动微动效（`@keyframes glean-speech-wave`）、段落进度指示（`X/Y`）、就地播放/暂停切换（`⏯`）与一键停止动作（`⏹`），朗读结束自动隐退；
  - 彻底解决伴生栏折叠或沉浸模式下无法便捷控制朗读播放的体验痛点，边听边读随时把控。

## v1.3.20（2026-10-24）

### 沉浸阅读浮动进度微胶囊与剩余时长预估

- **毛玻璃浮动阅读进度微胶囊（T-3453）**：
  - `ReaderTab.svelte` 深度借鉴微信读书与 Readwise Reader，当伴生栏折叠或开启全屏沉浸阅读且进度超过 12% 时，右下角自动浮现半透明毛玻璃药丸微胶囊（`.glean-reader__floating-progress`）；
  - 动态计算并展示当前已读进度百分比与剩余预估阅读分钟数（`reader.remainingMinutes`，如 `45% · 余 3 分钟`），读者在专注正文研读的同时随时掌控篇幅进度。

## v1.3.19（2026-10-24）

### 全局摘录墙多色高亮筛选与批注体系全线贯通

- **全局摘录墙多色高亮筛选闭环（T-3452）**：
  - `domain/highlights.ts` 纯函数 `HighlightFilter` 扩展 `color` 字段，`filterHighlights` 纯函数接入高亮色彩严格匹配与专项单测覆盖；
  - `HighlightView.svelte` 筛选工具栏在存在多种颜色摘录时自动呈现高亮颜色下拉筛选器（`reader.filterByColor`），支持在“黄/红/蓝/绿”高亮分类之间秒级切换筛选，并支持一键清空重置；
  - 彻底打通单篇伴生栏与全库摘录墙的色彩管理体系，四色研读流全线贯通。

## v1.3.18（2026-10-24）

### 微信公众号智能下钻筛选与读库卡片交互闭环

- **读库卡片微信来源徽标与公众号下钻筛选闭环（T-3451）**：
  - `DockPanel.svelte` 实现 `handleSiteClick` 智能路由；当读者点击卡片上的微信微标时，若该文章已识别出公众号作者（`entry.author`），优先直接触发按该微信公众号进行精准全库筛选；若无作者则按 `mp.weixin.qq.com` 站点筛选；
  - 彻底消灭因部分剪藏文章 `entry.site` 为空而导致点击传入 `undefined` 无法筛选的问题，读库卡片与微信公众号的交互流转完全闭环。

## v1.3.17（2026-10-24）

### 伴生栏读书笔记一键创建与排版微信双向识别

- **伴生栏批注一键生成思源读书笔记文档（T-3450）**：
  - `ReaderTab.svelte` 伴生栏批注流顶部标题区增设「创建摘录笔记」一键导出动作（`highlight.createArticleDoc`）；
  - 读者在阅读器中读完长文后，无需退回全局摘录墙，就地一键将本文所有批注以原生块引用格式导出沉淀为格式标准的思源读书笔记文档并自动打开，自动打标 `internal: true` 保证读库纯净。
- **排版分析服务微信文章判定双向对齐（T-3450）**：
  - `formatting-service.ts` 微信判定升级为对 `attrs.url` 与 `attrs.site` 双向探测 `isWechatUrl`，确保无论来源链接记录在哪个属性中，排版清洗均能完整触发正文懒加载图片修复、代码块提取与公式还原。

## v1.3.16（2026-10-24）

### 拾遗卡片元数据丰富与热力图直达下钻联动

- **今日拾遗卡片多维元数据呈现全面对齐（T-3449）**：
  - `ResurfaceView.svelte` 拾遗推荐卡片全面引入微信公众号绿色来源徽标（`.glean-source-wechat`）、预估阅读时长分级色彩徽标（短文/中篇/长篇圆点）以及用户主题标签（`#tag`）与 AI 标签（`✨aiTag`），多维度扫视预期清晰直观。
- **回顾统计页全年热力图直达下钻交互（T-3449）**：
  - `StatsView.svelte` 年度热力图单元格（`glean-stats__day`）升级为可聚焦与可交互单元，支持读者点击或键盘 `Enter`/`Space` 直接联动下方完成文章清单下钻筛选（`selectedDayDate`），再次点击取消，多日阅读回顾更加直观生动。

## v1.3.15（2026-10-24）

### 原生阅读胶囊微信标识与读库主题标签微标

- **思源原生编辑器阅读上下文胶囊微信深度对齐（T-3448）**：
  - `ReadingContext.svelte` 接入 `isWechatUrl` 智能识别；当打开微信剪藏笔记时，顶部阅读上下文胶囊自动浮现微信绿色微标（`.glean-source-wechat`）与作者公众号名称；
  - 操作栏新增「📖 在拾遗阅读器打开」（`reading.openInReader`）直达按钮，一键从思源原生笔记平滑跳转至具备专属提纯排版与伴读流的专业拾遗阅读器。
- **读库全卡片主题与 AI 标签微胶囊展台（T-3448）**：
  - `DockPanel.svelte` 看板卡片、列表行与表格卡片全面呈现用户主题标签（`#tag`）与 AI 标签（`✨aiTag`）胶囊微标（`.glean-mini-tag`）；
  - 接入 `selectTag` 与 `selectAiTag` 交互动作，点击任意标签即可秒级在工作台按该标签钻取筛选，再次点击取消，多维标签探索极度顺畅。

## v1.3.14（2026-10-24）

### 阅读交互深度打磨与全生态联动拓展

- **微信文章在读库工作台的专属识别增强（T-3447）**：
  - `DockPanel.svelte` 引入 `isWechatUrl`，看板、列表、表格全面支持 URL 级别的微信文章深度判定，消除 `entry.site` 为空或未规范时被误报为“未知来源”的问题，统一对齐绿色品牌微标并支持按公众号一键筛选。
- **现代化阅读器空格翻页快捷键（T-3447）**：
  - `ReaderTab.svelte` 深度借鉴 Readwise Reader / Cubox / Kindle 等顶级阅读器操作习惯，在阅读模式下新增 `Space`（向下平滑翻屏）与 `Shift+Space`（向上平滑翻屏）；并在快捷键浮层（`?`）同步展示。
- **全局摘录墙接入小驴考试生态联动（T-3447）**：
  - `HighlightView.svelte` 摘录卡片工具栏（平铺时间线与按文章聚类双视图）全量接入「📝 AI 出题」动作，智能探测小驴考试（`LvExam`），未安装时保持 45% 幽灵态并提示引导气泡，已安装时调用公开桥接口直达生成考题。

## v1.3.13（2026-10-23）

### 生态统领指令深度贯彻与全仓样式隔离

- **消除全局 `.dialog-content input` 裸类样式污染与强化选择器边界**：`src/index.scss` 全面清除针对原生弹窗表单的裸类选择器，严格包裹至 `.lv-glean`、`.glean-dialog`、`[class*="glean"]` 专属作用域内，杜绝污染原生思源弹窗及其他插件；
- **全仓摘录墙制卡幽灵态降级对齐**：`HighlightView.svelte` 平铺时间线与按文章聚类双视图下的制卡按钮全面接入 `hasCardsInstalled` 智能探测，未安装小驴闪卡时保持 45% 幽灵态并浮现引导安装气泡；
- **跨平台自适应快捷键纠偏**：`src/index.ts` 快捷键纠偏为自适应平台语法（Mac 使用 `⌥⌘G`，Windows/Linux 使用跨平台标准 `Ctrl+Alt+G`），彻底免疫非 Mac 环境下的修饰符解析异常；
- **严格保护 256×256 高清新版 `icon.png` 资产不变**。

## v1.3.12（2026-10-23）

### 微信公众号深度识别与批注研读体验升级

- **微信公众号文章全自动识别与一键重新扫描（T-3445）**：
  - 伴生栏智能探测与回填：打开微信剪藏文章时，若作者为空，自动深度扫描正文 DOM（`#js_name`、`.profile_nickname`、`.profile_meta_value`、正文前置文本）精准提取微信公众号名称，免调 AI 零成本自动回填文档属性 `custom-clip-author`；
  - 微信专属展台快捷动作：公众号名称右侧提供「重新识别公众号」按钮（`wechat.rescanAuthor`），支持随时一键重新探测并即时刷新专栏姊妹章节与同作者文集。
- **伴生栏批注研读流增强（T-3445）**：
  - 批注列表即时关键词检索：当本文批注数量达到 4 条以上时，伴生栏自动浮现过滤检索栏（`highlightFilter`），支持按关键词即时查找特定引述句子；
  - 批注一键 AI 出题联动（小驴考试生态）：批注卡片底部新增「📝 AI 出题」动作，智能探测小驴考试（`LvExam`），未安装时保持 45% 幽灵态并提示引导气泡，已安装时调用公开桥接口直达出题；闪卡按钮同步对齐幽灵态规范。

## v1.3.11（2026-10-23）

### 弹窗品牌标题栏与微交互升级

- **统一 `.lv-dialog-title-wrap` 品牌弹窗标题栏规范**：`dialog.ts` 实现 `mountPlatformDialogTitleWrap`，全仓通过 `svelteDialog` / `simpleDialog` 打开的设置面板、排版优化、引导、迁移、导入、制卡与工作台弹窗全面接入 22×22 青绿底白麦穗标 + 标题文字 + 紧凑版本胶囊，视觉高度统一且保持幂等。
- **微交互与深层排雷加固**：加固 `seriesArticles` 專欄檢索的空值韧性与可选链护卫，彻底消灭未定义路径引发的边缘空指针隐患。

## v1.3.10（2026-10-23）

### 跨插件生态联邦与规范加固（Epoch 6 标准）

- **全生态跨插件联邦联动与打卡自动化**：深度接入 `ecosystem-bridge-kit` 标准 SDK；文章标记为 `done`（读完）时，自动安全联动小驴打卡记录阅读事实，零强依赖静默降级；四别名挂载与注销（`siyuanGlean`, `xiaolvGlean`, `lvGlean`, `LvGlean`）强化身份核验与安全守卫。
- **高亮转闪卡与考试出题幽灵态降级**：阅读器划词工具栏智能探测小驴闪卡（`window.xiaolvCards`）与小驴考试（`window.LvExam`），未安装时呈现 45% 幽灵态并提示一键安装气泡，已安装时调用公开桥接口直达出题；向小驴雷切工作台注册 `glean-later-list` 稍后读待读流小组件。
- **顶栏矢量图标全新升级**：`iconGleanWheat` 重构为与新版 Logo 1:1 映射的 32×32 单色矢量图标（展卷书页基座 + 麦穗茎秆两对麦粒 + 顶部智慧麦珠），16px 视网膜屏下依然锐利清晰。
- **消除顶层 CSS 裸类污染与北欧青绿美学注入**：彻底消除 `.dialog-content` 顶层裸类对思源原生弹窗的样式污染；注入 `--lv-brand: #0D9488`（北欧文库青绿）与 `--lv-accent-wheat: #FB923C`（金杏麦穗色）品牌色；按钮接入 `:active` 物理微触感动效。
- **集市检索与工程排雷加固**：`plugin.json` 前置补齐“小驴”、“小驴拾遗”、“xiaolv”、“lv”核心关键词，集市搜索即刻触达；开启 `"settingsWindow": true` 独立桌面大面板；补齐根目录 `CHANGELOG.md` 与 `.github/workflows/release.yml`。

## v1.3.9（2026-10-22）

### 新增与体验增强

- **思源官方 Petal 生命周期契约深度对齐（T-3441）**：覆盖实现 `onDataChanged(reason?: "sync" | "overwrite")`，彻底免疫思源底层多端云同步或外部覆写时将插件暴力注销重载（`requestReload`）的体验缺陷；`onLayoutReady` 增加 `topBarElement` 引用守护与单实例幂等防护，杜绝二次触发重复挂载顶栏按钮；接入官方 `open-siyuan-url-plugin` 自定义协议与 `sync-end` 云同步完成秒级就地刷新。
- **伴生栏阅读指标分级与批注色彩管理（T-3439 / T-3440）**：伴读四维指标看板接入 `resolveReadingTimeTier` 预估时长分档圆点（短文绿色/中篇蓝色/长篇橙色）；伴生栏批注卡片高亮色点支持点击直接循环切换四色（黄/红/蓝/绿）并写入思源块级 IAL，提供就地微型颜色筛选器；指标胶囊下方呈现用户标签（`#tag`）与 AI 标签（`✨aiTag`）胶囊展台。
- **长文深读平滑回到顶部悬浮胶囊（T-3442）**：阅读器在阅读进度超过 12% 时，右下角平滑浮现极简圆环回到顶部悬浮按钮（`.glean-reader__back-to-top`），点击平滑平移至文章开头，极大方便万字长文往返导航。
- **摘录聚类视图一键全部折叠/展开（T-3442）**：全局摘录墙在按文章聚类视图模式下，工具栏提供「全部折叠 / 全部展开」动作按钮（`allGroupsOpen`），轻松浏览多篇文章汇编。

## v1.3.8（2026-10-22）

### 新增与体验增强

- **微信公众号文章垂直深度体验优化（T-3420 / T-3422 / T-3430 / T-3431 / T-3432）**：
  - 智能识别与回填：自动识别具体微信公众号名称（`author`）、解析真实发布时间（`timeSource="source"`），免调 AI 自动从元数据提取作者引言作为高质量摘要；
  - 格式提纯与逆向还原：自动修复图片 `data-src` 懒加载防空白、提取抢救 CSS `background-image` 全景长图、转换 `<mpvideo>` 与腾讯视频内嵌条为引述卡片、逆向还原 LaTeX 公式为标准 Markdown 语法（`$inline$` / `$$block$$`）、提纯代码块并剥离行号；
  - 深度清洗与防盗链：`ProtyleHost` 自动注入 `no-referrer` 解决 403 裂图；深度过滤赞赏码、阅读原文、往期推荐等模板噪点；
  - 互通与连贯阅读：伴生栏接入微信专属品牌卡片（头像、Biz ID、一键直达微信读书网页版、复制纯净短链）；基于只读目录层级自动聚合同一专栏合集姊妹章节（`seriesArticles`）与同公众号其他文章，支持连续流畅研读；读库微标支持一键按微信来源快速分面聚合。
- **深度阅读器与伴读体验升级（T-3419 / T-3421 / T-3423 / T-3424 / T-3429）**：
  - 正文全文搜索：基于非侵入式 `CSS.highlights` API 提供现代高亮查找与 `Enter/Shift+Enter` 双向导航，快捷键 `Ctrl/Cmd+F` 呼出与 `Escape` 退出；
  - 划词悬浮胶囊工具条：正文划词即时浮现高频胶囊（`glean-reader__selection-bar`），提供引述、制卡、翻译，并新增「💬 批注」（Quote with Memo）内联快速记录思考；
  - 外观与沉浸阅读：工具栏新增主题循环切换按钮（跟随思源 / 纸感 / 护眼绿）；沉浸模式顶栏支持呼吸隐退，并接入按 `Escape` 零成本平滑恢复；主视口顶部提供 3px 阅读进度条。
- **剪藏批注与双向知识回流（T-3421 / T-3415 / T-3434）**：
  - 伴生栏新增【本篇批注与摘录】列表，点击卡片平滑滚动并对目标块触发 1.2 秒脉冲高亮反馈；
  - 摘录墙「打开原文」支持精准制导，直接定位到具体引述块（`focusBlockId`）并触发脉冲高亮；
  - 摘录墙平铺时间线接入立体竖向导轨与动态圆环锚点；支持一键将文章所有摘录以思源原生块引用格式（`((blockId "原文引述"))`）沉淀为同目录下的双链笔记文档。
- **今日拾遗与统计成就系统（T-3427 / T-3428 / T-3426 / T-3434）**：
  - 参考图 Bento 美学落地：今日拾遗顶部新增暖琥珀火焰卡片（`Streak` 连续天数）与水平 7 日打卡轨迹胶囊步进器（`Stepper`）；
  - 统计回顾页落地阅读阶段印记（`Achievements` 勋章墙，涵盖起步、开卷、读家、持之以恒、博采众长、万字阅览等 6 大徽章）；
  - 读库列表行、看板卡片与移动端条目依据预估时长赋予翡翠绿（短文）、蔚蓝（中篇）、琥珀橙（长篇）分级色彩；看板超长标题接入 `line-clamp: 3` 收敛。
- **设置页大面板重构（T-3433）**：
  - 弹窗扩容至宽屏 920×720px，消除排版拥挤；彻底修复新手提示卡片在 Flex 容器下的纵向挤压截断问题；
  - 左侧导航重构为 220px 并为 8 大核心分类全量引入专属 SVG 语义图标。
- **分面侧栏折叠与全键盘工作流（T-3425 / T-3417 / T-3392–T-3413）**：
  - 分面侧栏支持一键收起折叠（`railCollapsed`），顶栏提供一键展开恢复，画布自适应填满 100%；
  - 读库、今日拾遗、摘录墙与全弹窗全量支持纯键盘无鼠标分拣流与 Escape 无障碍退出。

- **读库导出服务全链路容灾与边界测试补全（T-3406）**：为 `src/services/library-export-service.ts` 补齐原生模块隔离服务级回归测试 `tests/library-export-service.test.mjs`；覆盖 CSV 导出特殊字符转义/BOM/内部与未收录文档过滤、单篇 Markdown 导出与 YAML Frontmatter/未入库拒止、Markdown 全库归档 ZIP 分卷切分（`ARCHIVE_PART_MAX_BYTES`）以及单篇文档读取异常时的容灾捕获（不中断归档并在 `index.json` 中记录 failure）、匿名诊断指标聚合与对账异常时的安全降级报告；单测与门禁完备，不改变导出契约或破坏分层架构。
- **设置弹窗快捷保存与脏草稿退出键盘交互（T-3405）**：设置视图（`SettingsView`）挂载 `Ctrl/Cmd+Enter` 快捷保存；Esc 按键优先清空笔记本搜索框过滤，在有脏修改时激活放弃草稿确认条并引导焦点至“继续编辑”按钮，干净草稿时正常关闭；放弃确认条支持 Esc 键取消与 Enter 键确认。
- **标签别名管理弹窗回车快捷保存与重置交互（T-3404）**：标签别名管理弹窗（`tagAliasDialog`）在别名输入框与来源标签下拉框接入键盘快捷键，按 `Enter` 或 `Ctrl/Cmd+Enter` 自动校验并保存别名；编辑已有别名时按 `Escape` 安全重置草稿并退出编辑状态回到新建表单，未编辑草稿时按 `Escape` 正常关闭弹窗。
- **读库分面筛选器单项 Escape 清空与键盘交互闭环（T-3403）**：读库分面筛选器（`LibraryFilters`）的站点、标签以及高级筛选浮层内的作者、AI 标签、来源、时间源、载体类型、预计时长共 8 项下拉选择框全部接入 Escape 快捷键；在下拉框获焦时按 Escape 立即将该项重置为默认值并阻断事件冒泡。
- **阅读伴读 AI 结果卡片可关闭与问答输入 Escape 清空（T-3402）**：阅读页签（`ReaderTab`）AI 伴读结果（`aiResult`，总结/翻译）与文章提问问答（`questionResult`）卡片内提供明确的关闭按钮（`action.close`）；问答输入框监听 Escape 快捷清空草稿；主键盘事件处理 `Escape` 时同步关闭常驻的 AI 结果卡片。
- **阅读器全键盘工作流对齐（T-3401）**：阅读页签（`ReaderTab`）单键快捷流增加 `a` 转稍后读（保留已累计阅读时长）、`o` 在新标签页打开外部原文；`a`/`o` 同样禁止长按重复；按 `Escape` 支持退出快捷键帮助浮层或关闭外观/更多工具弹层；快捷键帮助列表（`<dl>`）展示新键位并同步双语。
- **今日拾遗桌面端全键盘分拣流（T-3400）**：今日拾遗（`ResurfaceView`）每日重浮卡片支持桌面端纯键盘操作——`J`/`K` 移动卡片光标，`Enter`/`R` 开始阅读，`A` 改天，`E` 归档，`H` 换一篇（今日拾遗专属备用池替补）；顶部提供 `glean-kbdhint` 行内快捷键提示与读屏播报，卡片具有高亮光标描边与 `aria-current` 标记；按 `Escape` 支持多层退出（先关撤销/换文提示，再退光标）。
- **摘录墙行级键盘导航（T-3399）**：摘录墙当前页卡片支持键盘操作——`J`/`K` 移动光标、`X` 勾选、`Enter` 打开原文、`Escape` 退出光标（导出预览打开时优先关闭预览）；方向键仍保留列表原生滚动，翻页或切换筛选后光标自动失效。键盘规则复用读库的同一套仲裁层，输入法、修饰键与输入框内一律让出。
- **读库键盘流批量选择收尾键位（T-3398）**：读库键盘操作新增 `S` 选择已显示（需键盘光标）、`F` 仅保留当前筛选、`C` 清空选择；`F`/`C` 只要存在勾选即可触发，按 `Esc` 退出光标后仍能顺手收拢或清空批量集合，长按不会重复执行。行内快捷键提示条同步展示三条新键位，批量条既有的读屏范围摘要继续播报选择变化。
- **情境选文标签别名贯通与 Escape 快捷清空（T-3397）**：情境选文面板（`ContextSelectionPanel`）接入 `tagAliases` 偏好观察与实时更新，标签下拉选项与理由卡片（`reasonText`）统一投影用户友好的标签别名；控件区域接入 Escape 快捷键清空已选主题标签，保持会话纯投影与数据主权不变。
- **今日拾遗撤销与换篇提示 Escape 快捷关闭与焦点闭环（T-3396）**：今日拾遗视图（`ResurfaceView`）挂载 `<svelte:window>` Escape 快捷退出，在非忙碌时按 Escape 即可快捷关闭操作撤销条（`undoNotice`，将焦点安全回退至可用卡片标题）并清空换文提示（`replacementNotice`）。
- **统计回顾预览与日期过滤 Escape 退出交互（T-3395）**：统计视图（`StatsView`）回顾预览区接入 `<svelte:window>` Escape 快捷退出，在非忙碌时按 Escape 即可放弃并退出预览草稿；在热力图或近期趋势表格中按日期联动过滤已完成文章列表时，按 Escape 快捷清除单日过滤回到完整完成文章列表。
- **摘录墙全库制卡贯通与导出预览 Escape 退出交互（T-3394）**：解除原先在全库摘录墙浏览时制卡按钮被隐藏的限制，浏览全库高亮时也可一键为任意金句或要点制作思源 riff 闪卡；导出预览区接入 `<svelte:window>` Escape 快捷退出，并在搜索框支持按 Escape 一键清空搜索词与筛选。
- **智能聚合视图与动态规则过滤器（T-3393）**：保存视图契约扩展纳入 `readingTimeTier`（预计时长分档短/中/长篇）与 `favoriteOnly`（星标收藏）；新增 `SMART_VIEW_PRESETS` 动态规则预设（短文速读、深度长文、星标收藏、最久待办）与 `instantiateSmartViewPreset` 纯函数，支持去重命名与 20 个视图容量安全约束；Dock 工作台保存视图栏增设“智能预设”一键创建选择器，创建后即刻切换并异步落盘；保存视图加载与应用支持完整恢复预计时长分档。
- **读库全键盘操作流（T-3392）**：列表行、候选行与看板卡片支持无鼠标分拣——`J`/`K`（或上下方向键）移动光标，`Enter` 查看，`O` 打开原文，`R` 开始阅读，`A` 转稍后读，`E` 归档，`X` 切换选择，`Esc` 退出光标；`glean-kbdhint` 行内提示条说明键位，`aria-current` 与读屏播报标记当前条目。键位仲裁会主动让出输入法组合、Ctrl/Meta/Alt、Shift 组合、文本输入框、按钮原生回车与已打开的弹层，长按不会重复执行写入类动作；移动端不注册。纯会话状态，不写文章属性、偏好或端点。

## v1.3.7（2026-10-19）

### 新增与体验增强

- **预计阅读时长分档筛选（T-3391）**：读库分面筛选器新增“预计阅读时长”分档选项（短文 ≤5 分钟、中篇 6-15 分钟、长篇 >15 分钟），满足碎片时间短读与深度长文的不同情境需求；支持与站点、作者、标签、载体等任意维度组合。
- **全弹窗无障碍与全键盘快捷流（T-3390 / T-3389 / T-3384）**：排版整理对话框（`FormattingDialog`）、制卡对话框（`FlashcardDialog`）、归档与恢复对话框全面接入 `<svelte:window>` 级别 Escape 快捷关闭；支持 `Ctrl+Enter` / `Cmd+Enter` 快捷保存草案与确认制卡。
- **会话阅读连续性与门面路由贯通（T-3388 / T-3369 / T-3379 / T-3383）**：收集箱已有文章打开统一走阅读门面路由（`facade.openReadingDocument`），完整融入会话最近阅读记录与实验性内嵌阅读页签；今日拾遗首屏增设会话内“继续阅读”卡片；TTS 朗读支持语速偏好记忆（0.75x–1.5x）与分句断点续听；继续阅读命令增强支持在多篇历史与当前文章间往返切换。
- **高频站点品牌名友好映射（T-3381）**：新增 `displaySiteName` 纯函数，对微信公众号、知乎、B站、少数派、掘金、GitHub 等高频主流站点映射为直观品牌名称，同时严格保护 `custom-clip-site` 底层原始域名不变。
- **摘录管理与统计回顾升级（T-3387 / T-3374 / T-3371 / T-3376）**：摘录墙增加“清空选择”快捷操作与一键复制格式化 Markdown 引用；支持选中引述批量导出独立 `.md` 文件；统计视图热力图方格与按日明细支持点击日期联动过滤已完成文章列表；统计视图新增平静原则的收录与阅读转化漏斗卡片。
- **数据主权与安全健壮性（T-3372 / T-3378 / T-3385）**：URL 追踪参数规范化查重，智能识别不同分享变体；自定义 AI 通道公网明文 HTTP 安全提示；导出备份包采用标准时间戳命名规范（`siyuan-glean-backup-YYYYMMDD-HHmmss.json`）并提供元信息摘要；高对比度与强制颜色系统变量映射加固。

### 修复与优化

- **读库布局与标题密度（T-3356 / T-3357）**：已收录与候选标题独立排版，按列表容器实际可用宽度自适应紧凑动作，彻底避免窄屏长标题横向挤压与溢出。
- **候选分拣可达性（T-3382 / T-3373）**：待分拣候选站点支持分面聚合与来源聚类分组；候选补来源输入框接入 Enter 提交与 Escape 退出键盘交互。
- **批量操作焦点与移动安全区（T-3367 / T-3368）**：批量条支持跨筛选选择保留，清理/仅保留当前筛选后安全回归焦点；修正移动顶栏/底栏直接子代 CSS 选择器并适配全面屏安全区。
- **生命周期与恢复容错（T-3384 / T-3380）**：恢复对话框支持半成功就地重试，避免重复调用移出端点；书签面板支持视口阅读百分比轻量估算。

### 发布边界

- 自动化门禁通过：完整单测 1540/1540、`tsc` 与 `svelte-check` 0 错误 0 警告、生产构建与发布包校验、任务账本与差异检查全部通过。真实原工作区、触控与宿主视觉仍归 B-0002。本次发布 GitHub Release，不提交集市 PR。

## v1.3.6（2026-10-16）

### 修复

- **阅读上下文重复刷新（[#16](https://github.com/ai68298100/siyuan-glean/issues/16)）**：同一原生编辑器的重复加载/切换事件复用现有阅读上下文，避免重复挂载和加载骨架闪动。
- **后台刷新显示稳定**：保留已判定的文章内容或无阅读栏状态，后台重新确认期间不重放加载骨架；摘录页、阅读页签和设置页也保留已有内容，减少卡片、加载条和用量数字跳动。
- **内嵌阅读入口隔离**：独立阅读页签和工作台预览的内嵌编辑器不再额外挂载原生阅读上下文；补充控制器与刷新状态回归。

### 发布边界

- 自动门禁、生产构建和隔离宿主证据见[发布候选复核](RELEASE-CANDIDATE.md)；原反馈设备、真实思源主工作区、读屏、移动端、模型和外部能力仍按 B-0002、B-0004–B-0008 单独验收。本次只发布 GitHub，不提交集市 PR。

## v1.3.5（2026-10-16）

### 修复

- **索引同步反馈贯通**：当文章属性已经写入但派生索引保存失败时，收录、状态、评分/优先级、作者编辑、阅读 AI、今日拾遗、归档/恢复、快照和工作台预览统一显示“索引待同步”，不再伪报普通成功或把索引问题误报为快照失败。
- **数据主权保持**：索引失败不会回滚已写入的 `custom-clip-*` 属性，也不会覆盖用户手填字段；服务与 UI 回归覆盖主要写入口。

### 文档

- 补齐本文问答、作者建议、AV 单向投影、闪卡恢复、Pocket HTML/CSV 和自动快照的真实验收矩阵与失败边界。

### 发布边界

- 自动门禁、生产构建、性能/视觉登记和隔离内核证据已更新；真实思源宿主、读屏、移动端、模型和外部能力仍按 B-0002、B-0004–B-0008 单独验收。本次只发布 GitHub，不提交集市 PR。

## v1.3.4（2026-10-14）

### 一句话汇总

在保持功能和视觉意图不变的前提下，统一全局设计令牌，并提升异步操作、索引写入和迁移恢复的可靠性。

### 新增

- **三层设计令牌与审计**：增加原始值、语义值、组件值三层令牌，覆盖色彩、4px 间距、字体、圆角、阴影、层级和动效；新增 `pnpm tokens:audit` 与 [`docs/UI-STANDARD.md`](UI-STANDARD.md)。
- **迁移任务恢复保护**：检查点保存任务 ID、阶段、确切文档 ID 和游标；失败行可根据当前文档事实重新确认和重试。

### 优化

- **样式一致性**：间距令牌覆盖率 36.7%→96.7%，字号/行高/字重/字距 31.6%→99.8%，圆角、阴影、层级和动效达到 100%；颜色字面量由 32 处/27 种降至 24 处/20 种，令牌声明由 231 个降至 210 个。
- **异步操作反馈**：内核请求、迁移、批量动作和 AI 标签整理统一忙碌锁、超时、竞态保护、失败分类、焦点定位和可重试入口。
- **恢复与刷新**：增量迁移按批次更新界面；AV 刷新容忍短暂索引延迟；今日拾遗、设置和筛选的空态、错误态与文案保持一致。

### 修复

- **索引一致性**：索引读取/保存异常不再静默成功；事实源回读失败会提示刷新或重建，完整对账/重建可解除损坏保护。
- **写入边界**：修复检查点压缩、任务身份竞态、表单校验与无效入口禁用，避免重复提交、旧响应覆盖新结果和重复 AV 绑定。

### 发布边界

- 自动门禁、生产构建、性能基线、视觉登记和独立内核验证按候选文档执行；真实思源宿主视觉、读屏、移动端和外部能力仍待 B-0002/B-0005，不能写作全平台已验证。本次只发布 GitHub，不提交集市 PR。

## v1.3.3（2026-10-10）

### 优化

- **阅读伴读性能与反馈**：同篇正文导出使用会话级缓存和进行中请求合并；结果范围、隐私说明、配置引导和摘要保存状态更明确。

### 修复

- **读库 AV 刷新竞态**：思源数据库事务刚写入时可能短暂返回空行；刷新现在等待已有行可见后再判断缺失，避免重复绑定文章。

### 发布边界

- `pnpm check`、全量测试、生产构建、发布门禁、性能/视觉登记、任务账本、独立内核 S1 E2E 58/58 均通过；真实宿主视觉、读屏、大库和外部能力仍按 B-0002/B-0005 及能力矩阵验收。本次只发布 GitHub，不提交集市 PR。

## v1.3.2（2026-10-10）

### 新增

- **失败操作的明确回执**：导入失败项重试增加确认，AI 通道测试异常给出本地化反馈，批量归档保留失败项并支持再次重试。
- **小驴系列导航信息**：双语 README 增加八款小驴插件、仓库链接、四款内测标记和 QQ 群反馈入口。

### 优化

- **操作入口与忙碌状态**：文章预览/打开统一使用标题按钮；设置保存和批量操作期间锁定相关控件，减少重复提交和误操作。
- **今日拾遗与统计层级**：动作区固定两列并居中文案，缺失来源保留等宽占位；筛选文字居中，统计“期间完成”说明恢复小字号。
- **README 信息结构**：当前版本更新摘要前置，历史版本记录折叠，中文说明补齐剪藏、稍后读、阅读管理、收件箱和读库关键词。

### 修复

- **摘录制卡前置条件**：没有可定位来源块时禁用制卡并在处理函数再次校验。
- **视觉与批量反馈**：修正今日拾遗、筛选和统计的对齐/字号问题，补齐批量归档部分失败反馈。

### 发布边界

- `pnpm check`、全量测试、生产构建、发布门禁、任务账本和 GitHub Quality gates/CodeQL 通过；真实宿主视觉、读屏、大库和外部能力仍按 B-0002/B-0005 及能力矩阵验收。本次只发布 GitHub，不提交集市 PR。

## v1.3.1（2026-10-09）

### 优化

- **大库刷新性能**：读库数据库绑定刷新使用 `Set` 做已有文档查重，避免大库场景下逐篇扫描列表；看板列在一次筛选排序后单遍按状态分桶，减少重复计算。

### 发布边界

- 类型/Svelte 检查、全量测试 1226/1226、生产构建、性能基线、发布产物和任务账本检查通过；真实宿主首屏、滚动、内存与低端设备收益仍需按 B-0002/B-0005 验收。

## v1.3.0（2026-10-09）

### 新增

- **设置页分类导航**：11 个平铺分组归并为工作区、每日拾遗、阅读、AI 增强、AI 通道、集成、数据与恢复、维护 8 个大类，"左侧导航 + 右侧内容"版式，每类配职责说明；对话框加宽至 720×640，窄容器/移动端自动降级为顶部横向标签。
- **读库笔记本筛选**：设置页选择笔记本支持搜索、已选计数与一键清空，多笔记本场景不再滚动寻找。
- **AI 标签规范化入口**：设置页按需扫描相似 AI 标签，逐组选择保留名称后合并；只改 AI 标签字段。

### 优化

- **保存视图跨画布保护**：保存视图改为条目级精确写回，一个画布新建/删除/设默认不再被另一画布的旧快照覆盖或复活；重名给出提示；工作台偏好读取失败时暂停自动保存。
- **导入防御加固**：导入解析对畸形导出文件的防御（超大字段截断、畸形时间戳拒绝、CSV 行上限）；损坏的导入进度文件可在界面"重置导入状态"（此前需手动删数据文件）；进度明细不再因上万条目卡顿；导入文件 32 MiB 上限。
- **分类导航键盘与触控**：方向键/Home/End 切换分类；44px 触控命中区在宽视口窄面板下同样生效；键盘焦点指示更完整。
- **收集箱**：查询失败提供重试入口；云端删除失败不再弹出互相覆盖的提示；已删条目即时从列表移除。

### 修复

- **阅读页签**：切文后"继续朗读"不再读出上一篇；阅读计时不再因瞬时读取失败被清零；外观按钮可正常开合；标题查询失败不再误报"加载失败"。
- **多编辑器定位**：分屏/多页签时"标记已读、收录、AI 摘要"等当前文档动作定位到正在看的文档；思源"设置→插件"齿轮入口恢复可用。
- **每日拾遗**：有"今日置顶"时不再坍缩为只剩置顶一篇；"读完并下一篇"正常推荐；滑动提示标签方向与实际动作对齐。
- **数据与并发**：派生索引并发写入互斥；设置保存多窗口冲突保护；存量迁移防双击并发回填；备份文件可重新选择、预览取消不再显示为错误。
- **筛选与显示**：筛选无结果时显示"没有符合当前筛选的文章"并提供清除筛选；候选行操作忙碌防护；本地文档来源列显示"本地笔记"；统计标签计数不因同篇重复标签虚增。
- **长操作健壮性**：大文档导出/快照上传改用 180 秒长超时；内核请求回退分支补超时与失败回调。
- **文案与显示**：修正约 30 处中英文表述（AI 调用量口径、导入确认措辞、快照写入位置等）；清理 30 个无引用文案键；多处原始英文错误改为本地化提示。

### 发布边界

- 静态门禁（类型/Svelte 0 错误 0 警告）、全量测试 1226/1226、隔离内核 S1 服务级 E2E 58/58、性能基线与发布产物检查通过；真实桌面、移动端、AI、外部集成和宿主视觉案例仍按能力矩阵与 BLOCKERS 待作者验收。

## v1.2.1（2026-10-08）

### 新增

- **主线补丁发布**：将当前 `main` 的浮窗排版修复、README 更新摘要约定和已合并的可靠性改进统一发布为 `v1.2.1`。

### 优化

- **宽画布与浮窗布局**：今日拾遗卡片保持底部对齐；独立工作台和设置浮窗内容区沿横轴铺满，中文文本与操作按钮保持正常布局。

### 修复

- **窄布局误触发**：修复宿主弹窗内容区收缩导致的容器查询误判；制卡恢复与来源块归属校验行为保持不变。

### 发布边界

- 自动门禁和隔离 S1 服务级 E2E 继续按能力矩阵执行；真实桌面、移动端、AI、外部集成和宿主视觉案例仍需作者按 BLOCKERS 验收。

## v1.2.0（2026-10-08）

### 新增与改进

- **可靠性与恢复闭环**：收集箱迁入、导入、备份恢复和制卡均保留最小恢复检查点；按确切对象 ID 继续，未知结果不猜测、不重复创建，用户手填字段和正文保持主权。
- **阅读与整理能力扩展**：补齐阅读位置、真实阅读分钟、全库摘录墙、阅读回顾、作者视图、批量 AI、排版整理稿、对外桥和 AV 投影等服务与隔离回归。
- **跨平台入口收口**：桌面工作台、独立浮窗和移动首页补齐快速收录、搜索、候选等主动作；中英文文案、无障碍语义和窄屏命中区同步收口。
- **工程发布基线**：Quality gates、CodeQL、性能退化检查、任务账本、视觉矩阵和独立 S1 内核 E2E 纳入主线验证。

### 修复

- **制卡恢复 E2E**：插入响应丢失后先显式恢复遗留检查点，再执行来源块归属校验；恢复按原卡片 ID 登记并清理检查点，不重复插入，来源归属错误继续返回 `sourceChanged`。
- **隔离 E2E token**：兼容当前思源内核在 `conf.api.token` 生成的随机 API token，保持旧字段回退。

### 发布边界

- 隔离 S1 服务级 E2E 通过 58/58 条断言，其中制卡恢复 10 条；真实桌面、移动端、AI、外部集成和 24 个宿主视觉案例仍按能力矩阵与 BLOCKERS 待作者验收。

## v1.1.0（2026-09-30）

### 新增

- **可信收录**：候选凭来源证据入列，普通笔记与插件内部文档不再误报；跨笔记本 #剪藏 老文档纳入；URL 规范化查重，同来源冲突先核对再决定是否保留第二份
- **迁移器重做**：扫描→预览→确认→持久化任务→分批执行，支持暂停/恢复/失败重试，逐篇真实结果落盘
- **统一阅读时间线**：状态、站点、用户标签、来源、时间来源、载体与关键词筛选，排序稳定；Dock 侧栏、工作台、看板同一套动作
- **载体徽章与打开策略**：全文优先读思源正文，仅链接明确打开原文，本地文档不显示网页动作
- **内嵌阅读页签（实验，默认关）**：把思源编辑器嵌入插件页签——左侧正文（只读预览/编辑切换），右侧伴生栏集成状态动作、优先级评分、正文诊断、原文、快照
- **摘录与 AI 伴读（页签伴生栏）**：选中文本一键摘录为引述块/制卡/复制；总结全文、翻译选区、相关旧文以"动作+结果卡"呈现，可复制，总结可显式保存为 AI 摘要；AI 额度与富化共享
- **读完并下一篇**：显式动作，完成写入成功才切下一篇，不自动前进
- **排版优化**：长链接显示缩短、普通段落空行整理、可选推广/图片清理、乱码诊断和默认关闭的 AI 结构排版；原文对照确认后保存独立阅读整理稿。原文/属性不改，原文变更阻止旧预览保存，建稿后失败重试复用文档 ID；真实宿主与模型仍待 B-0002/B-0004
- **命令面板阅读动作**：标记已读/打开下一篇/稍后读/归档/打开原文/摘录选区/帮助（快捷键可在思源设置自定义）
- **完成时间**：显式标记已读写入完成时间，归档保留"读过"事实；"本周完成"与周报只认可信完成时间，不再用文档更新时间凑数
- **今日拾遗**：卡片注明"为什么出现"（吃灰天数/优先级/来源/近期未读主题）；改天幂等
- **超龄归档**：先展开候选清单逐篇勾选，确认后只归档勾选篇目
- **✨AI 标签独立筛选**：与用户标签分面分开并带来源标记；关键词搜索仍可同时命中
- **首启引导扫描预览**：只读展示已收录/待确认候选/缺来源计数，说明普通笔记不入库
- 数据主权验收用例进入自动化（16 项隔离内核断言）

- **全库摘录墙**：搜索、站点与两类标签分面、分页多选、原块回跳和校验后复制/CSV/Markdown 导出；内部导出稿不进入读库。
- **阅读回顾**：周/月/年、年度可信完成热力图、未知日期说明、独立候选快照及报告预览；报告失败恢复复用文档 ID。
- **对外桥接 v1**：属性投影读取、默认关闭的五态写入、注册冲突保护和卸载失效。

### 改进

- **首启引导更专注**：不再询问 AI 自动化（保持默认仅手动），能力卡提示可稍后在设置开启；有待确认候选时一键直达工作台逐篇确认；导入器入口降级为文字链接
- **设置页瘦身**：AI 设置拆为「常用」与「通道 · 进阶」两段；"每批写入条数"移到迁移器执行现场
- **队列术语更清晰**："新剪藏"队列更名为"待分拣"，与"待确认候选"区分
- **管理密度收敛**：工作台行表与看板卡不再内联优先级/评分控件（卡片视图与阅读页签伴生栏仍可设置）；Dock 窄栏搜索默认折叠为图标；候选横幅在所有队列视图常驻；阅读条次级按钮收为图标
- **今日拾遗回执**：点"开始阅读"后当天显示"今天已开始"清单，一键继续阅读并顺路标记已读

### 修复

- AI 总结/翻译与富化/排版统一队列内检查额度；模型调用成功但解析/保存失败仍计调用消耗；相关旧文开关与建议读库范围守门。

- 选了读库笔记本却查不出候选（SQL 条件错误）
- 单篇/批量/看板改状态看似成功实则被写入保护拦截；现按真实成功数反馈
- 开启自动富化后队列互相等待、富化无法完成
- 迁移任务暂停被误标完成、进度丢失；现可暂停恢复与失败重试
- 迁移器与导入器绕过统一属性服务导致的属性/索引不一致
- Pocket CSV 行短于表头时解析崩溃
- 设置页打卡开关不生效（保存遗漏该字段）


## v1.0.4（2026-09-29）

### 新增

- **工作台独立浮窗**：面板头部 ⧉ 按钮可把完整工作台弹出为独立浮窗（1020×680），与侧栏/工作台 tab 三形态并存

### 修复

- 对账查询失败不再拖垮整个面板（单条失败保留部分结果并在控制台留痕）

## v1.0.3（2026-09-29）

### 修复

- 设置里改完读库笔记本后，侧边栏/工作台不自动刷新（事件派发方向错误，已改到 document 级）

### 改进

- **老文档纳入**：任意笔记本里带 #剪藏 标签的老文档自动算作待收录候选（无需迁移即可管理）
- 设置里「新文档」措辞移除，锚点规则说明更新

## v1.0.2（2026-09-29）

### 改进

- 入口分工：**顶栏图标/命令 = 完整工作台**（全宽 tab：筛选侧栏+表格+看板），
  **右下角 Dock 图标 = 轻量速览侧栏**——此前两者都只开侧栏，浪费桌面画布

## v1.0.1（2026-09-29）

### 修复

- 点击顶栏/命令入口的「打开读库面板」无反应：合成点击未冒泡导致 Dock 委托监听器收不到，
  现改走思源 Dock 的 toggleModel(dockId, true) 直接展开面板

## v1.0.0（2026-09-29 · 首个公开版本）

### 新功能

- **读库管理**：剪藏文章五态状态机（新剪藏/稍后读/阅读中/已读/归档），状态写入文档属性，卸载插件数据不丢
- **Dock 读库面板**：库/今日拾遗/统计/高亮 四视图；五队列 + 站点/标签筛选 + 排序 + 搜索 + 批量操作
- **存量迁移器**：dry-run 报告先行，分批回填（≤50/批）可暂停续跑，永不覆盖手填字段
- **收录入口三件套**：面板一键收录（含批量）/ 编辑器右键"加入读库" / 命令面板
- **今日拾遗（抗吃灰）**：每日确定性重浮 N 篇（吃灰权重 + 优先级 + 多样性降权），读了/改天/归档零成本
- **队列配额与超龄归档**：收件箱超上限温和提醒，超龄文章一键批量归档
- **AI 富化**（走思源自带 AI，可选免费模型）：一句话摘要 + AI 标签；三态触发（关闭/仅手动/收录时自动）+ 每日次数上限 + 今日用量显示；失败静默降级不阻断收录
- **语义查重与相关旧文**：嵌入模型检索（不耗 LLM token），重复收藏提醒、阅读时推荐库内相关文章
- **预置 AI 动作**：拾遗·总结 / 要点 / 反方观点（可改 prompt）
- **智能体工具**：list_unread / archive_stale / weekly_digest，思源 AI 可直接调用
- **读库数据库（看板）**：一键挂载，看板列即状态机，拖卡改状态
- **阅读统计**：Bento 概览 + 近 7 天收录趋势 + 站点/标签分布 + 一键生成 Markdown 周报
- **高亮聚合**：当前文档引述块自动聚合
- **桌面画布**：筛选侧栏 + 行式表格 + 五列看板（拖卡改状态）+ 全宽统计

### 数据主权

- 一切文章状态写入文档属性（`custom-clip-*`）；插件卸载后数据原样保留
- AI 摘要/标签与用户标签完全隔离，永不覆盖手填字段

## 0.4.0（工作版本，未发布）

- M4 抗吃灰内核：每日重浮 + 今日拾遗视图 + 配额超龄

## 0.3.0（工作版本，未发布）

- M3 AI 富化：富化管线 / 相关旧文 / 预置动作 / 智能体工具
- 桌面 rail + 行式表格

## 0.2.0（工作版本，未发布）

- M2：挂库向导（读库数据库看板）/ 统计视图与周报 / 高亮视图
- UI 设计系统定稿（docs/UI-STANDARD.md）

## 0.1.0（工作版本，未发布）

- M1：属性服务层 / 迁移器 / Dock 面板 / 收录三件套 / 设置 / 派生索引
- M0：隔离内核 spike 7/7 + AV spike 6/6（契约全实证）
