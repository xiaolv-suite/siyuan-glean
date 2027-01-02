# 发布候选复核

> **v2027.1.1 发布候选（2027-01-02）**：v2027.1.1 收尾发版之拾遗仓（PR #137–#142）：T-W4-07 PR4 共享内核端点契约（#138）；四原语第二批——`inbox-recovery` 手写 `BroadcastChannel` 迁 `lv-window-bus`（storage 降级 / dispose 真解绑）+ settings / migrate-progress / index / backup 兼容读门禁（6 份真实历史快照 + 未知/未来版本 fail-closed 隔离，#139）；`index.css` 等价瘦身 569,422→569,319 B / gzip 76,962→76,909 B + `chunk-budget` 33 文件按实测只降收紧（#140/#142）；根仓 #109 kit PR2 投影同步（#141）；`playwright` 1.66.1 对齐（#137）。不改用户原始 Markdown、预算阈值/tag；tracked `package.zip.sha256` 保持 `v2027.1.0` 官方 sidecar（78 B asset SHA-256 `a821e1f73e9310589f72699cbb6364acbc07c7fdc8851ecf2c89c62fd2b25234`；内容 `d8a3a37ebbc220754318bf8cb2988ef36d2dd832aaa7d473d961f86f6c7aad60  package.zip`），待 `v2027.1.1` Release 后回写。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2027.1.1`；正式产物与集市授权口径保持不变。
>

> **v2027.1.0 发布候选（2027-01-01）**：v2027.1.0 统一发版之拾遗仓——O6 SQL 无 LIMIT 9 处清零并纳入根仓 O6 默认 strict（PR #132）；四原语首批接入（PR #134）：`clip-store.ts` / `ReaderTab.svelte` 宿主只读统一 `isHostReadOnly(window)`，`enrich-service.ts` ai-log、`diagnostic-ring.ts`、`backup-service.ts`、`inbox-recovery.ts` 接 `trimBoundedLogEntries`；同步 kit #99/#100 四原语加固 + B8 bridge fail-closed 与 kit #102 host-readonly 收口投影（PR #132/#133，generated=54 不变）；`!important` 基线同步 6,697/138（PR #131）。不改用户原始 Markdown、预算阈值；tracked `package.zip.sha256` 已按 v2027.1.0 Release 实际资产回写（78 B asset SHA-256 `a821e1f73e9310589f72699cbb6364acbc07c7fdc8851ecf2c89c62fd2b25234`；内容 `d8a3a37ebbc220754318bf8cb2988ef36d2dd832aaa7d473d961f86f6c7aad60  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2027.1.0`；正式产物与集市授权口径保持不变。
>

> **v2026.12.75 发布候选（2027-01-01）**：v2026.12.75 统一发版之拾遗仓——Stage B sync-kit 投影同步（PR #128）：同步根仓 kit #94 投影 `lv-batch-write.ts` / `lv-http.ts` / `lv-sync-safe-persist.ts` 与 lock 哈希（generated=54，sourceCommit 保持 `2397956b`）；根仓 PR #95 O6 `sql-select-without-limit` 静态门禁（默认 warn + strict 开关）纳入生态基线。本仓 12.75 无业务源码改动，不改用户原始 Markdown、预算阈值；tracked `package.zip.sha256` 已按 v2026.12.75 Release 实际资产回写（78 B asset SHA-256 `11af25de98b0dfdeda82eaa505b06ca054f70add0d15263a7a2043113ba9ba89`；内容 `c3076d5c6188b2b2c23291bf1769cac9d71f24d3a9dfba82cd0b677caa8cf764  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.75`；正式产物与集市授权口径保持不变。
>

> **v2026.12.74 发布候选（2027-01-01）**：v2026.12.74 统一发版之拾遗仓——WP2 共享 kit 收尾：同步根仓 PR #90 与 Stage B sync-kit（本仓 PR #125，lv-ui 浅色 muted `#26262ea3 → #26262eb0` 对比度 4.48→5.23，notice-kit 7 处小字号统一 12px，lock generated=54 哈希更新）；根仓 wp2 白名单 8→4。不改用户原始 Markdown、业务代码与预算阈值；tracked `package.zip.sha256` 已按 v2026.12.74 Release 实际资产回写（78 B asset SHA-256 `53f326a49b00a1785db93008fb5bdead357d9b0f99dfd4f1b216326a73539033`；内容 `f7d1036e458b145e6955f457d66cb46750e84a2c3ca180430675715a6f6a8709  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.74`；正式产物与集市授权口径保持不变。
>

> **v2026.12.72 发布候选（2027-01-01）**：v2026.12.72 统一发版之拾遗仓——清零 39 处无 key Svelte `{#each}`（PR #115）、统一 `isImeComposing`/fetch 超时/外链安全及 `lv-ial`/`lv-http`（PR #116/#118/#121）、同步 `ecosystem-reliability` 5 分片 + 薄 shim（PR #117，lock generated=54）、WP2 胶囊热区 `-8px`（PR #119）、补 `repro:audit` 确定性双构建审计（PR #120）、收敛 `kernel-readonly`/`isKernel38Host` 薄壳（PR #122）。不改用户原始 Markdown 与预算阈值；tracked `package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `5fda5da15bac1b359e24f65a82a658516a79b8cd710b62c5115a57d8b3fee0f8`；内容 `b7433477e7010ca450562ee0f6f12b505f99e3028c747afeee0e48702a7941fe  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.72`；正式产物与集市授权口径保持不变。
>

> **v2026.12.71 发布候选（2026-12-31）**：v2026.12.71 统一发版之拾遗仓——补齐 `__lvGleanNoticeKit` 懒分包外部化命名空间 13 个缺失导出（PR #111）；基于根仓 `4dd62d07` Stage B lv-kit 同步与 lock 同步（generated=45，PR #112，更新 `lv-notice-kit.ts` / `core/lv-doctor.ts` / `core/lv-shared-slots.ts` 与 6 个重建 chunk；无新增 public 文件名，`publish.resources` 不变）；同步 W5-B3 P3-2a–2g sharedSlots 公共底座；经孙堃批准仅刷新 `chunks/settings.js` 预算例外（raw 234,551 / gzip 64,680）并记为后续 settings 瘦身待办。不改用户原始 Markdown；tracked `package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `9b3fe06cf68b07e1dfd6ccb6c6ef0aba1f7af244bc0c90963c99e3d89efd0dc2`；内容 `6c21d3f69909c926d0e773fa96a838112c8873e0ec3126634d1d24a45d841318  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.71`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability`、`pnpm perf:check`、`pnpm visual:check`、`pnpm test:ui` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>

> **v2026.12.70 发布候选（2026-12-31）**：v2026.12.70 统一发版之拾遗仓——新增 `public/lv-kit-compass-daily.js` 共享分包（lock generated=45）；W5-B2 路径 C 三轮 `dock-panel` 复用主包 canonical `lv-ui-prefs`（PR #107）；基于根仓 `7bee932a` Stage B lv-kit 同步与 lock 同步（generated=45，PR #108，含 notice-kit host bridge `extractAppendIds` 修复，R10-GLEAN-1 转绿）；记录 12.70 公共项（daily 分包、P2 四波/P3-0 契约、A5 夜间体检基线）。不改用户原始 Markdown、预算 JSON 门禁与测试基线；tracked `package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `fcc8623fa52262a4e9da33a2e228fcf3fbc324308dd97b58e1815c30186e2032`；内容 `6b6591070eed529ec1149bd638378b794c542071105acfd4a8d1451b8c6ad2c5  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.70`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>

> **v2026.12.69 发布候选（2026-12-31）**：v2026.12.69 统一发版之拾遗仓——W5-B2 路径 C 主包精简（`lv-notice-kit` / `lv-encrypted-notebook` 改具名导入并保留同名 `__lvGlean*` 注册表，PR #103）；基于根仓 `d993d1eb` Stage B lv-kit 同步与 lock 同步（generated=44，新增 `core/lv-shared-slots.ts` / `core/lv-runtime-v2.ts`）。不改用户原始 Markdown、预算 JSON 门禁与测试基线；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `ce008a5dc84d35e49b2603c8d2c43948648c7bdece45740444eab13db8045ddb`；内容 `0db46829727aa8206b1f9a09afb5810efa482d1e71da05ed21484fed16e4be86  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.69`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；v2026.12.69 Release 实际构建（2026-12-31，tag CI Linux，release id 504794598，published 2026-12-31T02:08:45Z）：`package.zip` 2183244 B / SHA-256 `0db46829727aa8206b1f9a09afb5810efa482d1e71da05ed21484fed16e4be86`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `ce008a5dc84d35e49b2603c8d2c43948648c7bdece45740444eab13db8045ddb`；provenance `release-provenance.json` 14573 B / SHA-256 `34f6c0f767dc1c697b5097f6cf017e0a2990b04fbf5a25524dad9fb0c11ffb36`）。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.68 发布候选（2026-12-31）**：v2026.12.68 统一发版之拾遗仓——8 个 lv-kit 分包外层 IIFE 去全局泄漏（root #54）；修复 Doctor 结果卡片浅色主题对比度（root #53）；`lv-notice-kit` 顶栏哨兵改名；根仓 `526bf5dc` Stage B lv-kit 同步与 lock 同步。不改用户原始 Markdown、预算 JSON 门禁与测试基线；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `b959676f81d97c3c85f6068b6579dbee242d19da6893734bf97d16009eb852d3`；内容 `e64cf7bd8b2c0419f8b7448b6a3b07e38c4e6f16de1ef6110d4952b85275f0e5  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.68`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；v2026.12.68 Release 实际构建（2026-12-31，tag CI Linux，release id 504529757，published 2026-12-30T21:17:18Z）：`package.zip` 2180645 B / SHA-256 `e64cf7bd8b2c0419f8b7448b6a3b07e38c4e6f16de1ef6110d4952b85275f0e5`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `b959676f81d97c3c85f6068b6579dbee242d19da6893734bf97d16009eb852d3`；provenance `release-provenance.json` 14573 B / SHA-256 `465906edcf424b8193a78a6c2a60729f60daf16fcc59dc4f0ee943d24e0cf949`）。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.67 发布候选（2026-12-31）**：v2026.12.67 统一发版之拾遗仓——修复罗盘设置台与 Doctor 区无障碍问题（root #48）；补全 Doctor/关于页真实版本显示；微核 runtime 注入改为 DOM/全局 Promise 单例（root #50）；含 W5-A3 fast-check 属性回归（PR #96）；根仓 `794fb398` Stage B lv-kit 同步与 12.67-A 微核产物/测试基线同步。不改用户原始 Markdown、预算 JSON 门禁与测试基线；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `922345c6aa253ce1ba87f1411736708acc553f7db9abc3888f2e4d6c2f7e0058`；内容 `ec81992b624a6201544a1124e4f651f8085613132b35932163de649c405ccbb6  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.67`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；v2026.12.67 Release 实际构建（2026-12-31，tag CI Linux，release id 504386604，published 2026-12-30T18:59:49Z）：`package.zip` 2180826 B / SHA-256 `ec81992b624a6201544a1124e4f651f8085613132b35932163de649c405ccbb6`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `922345c6aa253ce1ba87f1411736708acc553f7db9abc3888f2e4d6c2f7e0058`；provenance `release-provenance.json` 14573 B / SHA-256 `86b301f69d08a8b94b22ce105352e5a40c3b488baa57cc497e860a5f88d81f67`）。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.66 发布候选（2026-12-30）**：v2026.12.66 统一发版之拾遗仓——接入真实组件 axe-core 无障碍门禁（W5-A2，6 视图 × 桌面/移动 × 浅/深共 24 场景 critical/serious=0）并修复真实对比度问题（CSS 预算只降不升）；接入微核 `lv-kit-runtime.js` 与 shim 金丝雀（W5-B1）；根仓 `88387c20` Stage B lv-kit 同步（罗盘设置 Doctor 8 仓 SLA 反馈闭环与移动端适配）。不改用户原始 Markdown、预算 JSON 门禁与测试基线；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `d2de4a772da03a5502f08273f38048c6c4eeb3d01afea0374eea262aac5e3e1b`；内容 `e6045185f990779c72d9ff5433c489f8bab3d0bad328cd2790757f6ed7b2ecae  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.66`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；v2026.12.66 Release 实际构建（2026-12-30，tag CI Linux，release id 504163149，published 2026-12-30T15:56:06Z）：`package.zip` 2179774 B / SHA-256 `e6045185f990779c72d9ff5433c489f8bab3d0bad328cd2790757f6ed7b2ecae`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `d2de4a772da03a5502f08273f38048c6c4eeb3d01afea0374eea262aac5e3e1b`；provenance `release-provenance.json` 14573 B / SHA-256 `c4ac03b6983692ab064140bb46d71d873a543ca7d137d61a7b5a650c469c05cb`）。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.65 发布候选（2026-12-30）**：v2026.12.65 统一发版之拾遗仓——中英文 README 增加根仓 MCP 统一指南互链；设置页新增只读死链体检（T-W4-06②，当前文档 / 拾遗库来源链接离线判定与清单复制导出）；接入 Playwright 浏览器 UI Regression（W5-A1，onboarding 触控回归 + strict 守卫）；根仓 `11d555b8` Stage B lv-kit 同步（罗盘动作坞恢复到插件磁贴上方）。不改用户原始 Markdown、预算 JSON 门禁与测试基线；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `ae1b0b10db605000a63921c200dcbd551674dda33597466b053530cf26544ccd`；内容 `68fd1557d125ceb37802ecdfacc163bccffa1b8dfe2050b6e616f1c41022ae6e  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.65`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；v2026.12.65 Release 实际构建（2026-12-30，tag CI Linux，release id 503817506，published 2026-12-30T11:17:03Z）：`package.zip` 2170475 B / SHA-256 `68fd1557d125ceb37802ecdfacc163bccffa1b8dfe2050b6e616f1c41022ae6e`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `ae1b0b10db605000a63921c200dcbd551674dda33597466b053530cf26544ccd`；provenance `release-provenance.json` 14314 B / SHA-256 `6186355277005ae8d1c6654e08b57244bdb37f8b5c4ffaa6eb3ea3678c38c063`）。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.64 发布候选（2026-12-30）**：v2026.12.64 统一发版之拾遗仓——topic#203 移动端 44px 审计次级胶囊精调（30px 视觉 + 透明 44px 热区，并净零通过 chunk-budget）；Wave 4 P1 分包 `__lvChunks` 16 个裸键 `siyuan-glean:` 前缀化与 DOM id `lv-glean-chunk-*` 收口；根仓 `30d1624d` Stage B lv-kit 同步（含 44px 精调）。不改用户原始 Markdown、预算 JSON 门禁与测试基线；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `ca8dbe7a2248452c2ecacb69627a1994a5756c0934f5d7e65a80e2d1775963a3`；内容 `75f40c909cb8335b1a6d82ef618df3ada41aed4925a670ad5150893e80e0f6db  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.64`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；v2026.12.64 Release 实际构建（2026-12-30，tag CI Linux，release id 503612966，published 2026-12-30T08:08:53Z）：`package.zip` 2165210 B / SHA-256 `75f40c909cb8335b1a6d82ef618df3ada41aed4925a670ad5150893e80e0f6db`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `ca8dbe7a2248452c2ecacb69627a1994a5756c0934f5d7e65a80e2d1775963a3`；provenance `release-provenance.json` 14314 B / SHA-256 `1b159af486afbd107a37ec7d801eccc0e292444a235c9814c569f138c1aea25d`）。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.62 发布候选（2026-12-30）**：v2026.12.62 统一发版之拾遗仓——T-W4-08 lv-doctor 脱敏诊断摘要与 Bug 反馈模板闭环（0 Key / 0 正文，导出前自检 fail-closed）；Wave 4 Stage B lv-kit 42 项 lock（根仓 `440b5494`，`lv-kit-compass.js` 300,102 B、`lv-kit-compass-settings.js` 121,535 B、`lv-kit-capture.js` 57,473 B）；`npm-run-all → npm-run-all2@^9.1.0` 单变量切换；A0 投影对齐。不改用户原始 Markdown、预算 JSON 门禁与测试基线；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `adedc6b61b42f01485cc62955d9b4d6cb821a5b15da683cd9984dd4156477ab8`；内容 `4346e038d0a1d30abfce6363a01e5e92a94c80079236f74cd6668e057cb0c082  package.zip`）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.62`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs`、`pnpm test:ecosystem:reliability` 为发版前校验命令；本地构建与门禁实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；v2026.12.62 Release 实际构建（2026-12-30，tag CI Linux，release id 503382722，published 2026-12-30T03:38:57Z）：`package.zip` 2163992 B / SHA-256 `4346e038d0a1d30abfce6363a01e5e92a94c80079236f74cd6668e057cb0c082`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `adedc6b61b42f01485cc62955d9b4d6cb821a5b15da683cd9984dd4156477ab8`；provenance `release-provenance.json` 14314 B / SHA-256 `7bc2655b67d80c7b26297cfa0b9934f210c0ef9105f15c65ffb193e682d13327`）。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.61 发布候选（2026-12-30）**：v2026.12.61 统一发版之拾遗仓——同步 Wave 3 Stage B 共享 lv-kit 基线（`.lv-kit.lock.json generated=42`，含 `lv-async-scope`、`lv-batch-write`、`lv-boundary-schema`、`lv-bounded-log`、`lv-host-readonly`、`lv-window-bus` 6 个新 core 原语）与新版 `check-redlines.mjs`；`package.zip` 确定性打包（T-W3-03，固定条目日期/顺序、`SOURCE_DATE_EPOCH` 优先、CalVer 月内锚定 mtime 不跨月）；T-W3-08 拆 `reader-dialogs.js` 为独立 `reader-tab` 懒分包（reader-dialogs 654,682 B → 192,596 B，-71%；reader-tab 519,924 B），ReaderTab/DockPanel 抽出 `reader-keyboard.ts`/`reader-speech.ts`/`dock-batch-copy.ts`，清理 `index.scss` 尾部叠层 `!important`（1455/1459，只降不升），DockPanel 读库列表分页窗口保留。不改用户原始 Markdown、预算 JSON 门禁与测试基线；`package.zip.sha256` 已按 Release 实际资产回写。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.61`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs` 为发版前校验命令；`pnpm test:ecosystem:reliability` 81/81；本地构建（2026-12-30，Windows）：`dist/index.js` 770,571 B（gzip 254,048 B）、`dist/index.css` 570,603 B、`dist/kernel.js` 33,165 B、`dist/plugin.json` 3,539 B（version 2026.12.61）、`package.zip` 2,229,137 B / SHA-256 `eb6541c87c6be8000c654ede7b084b298fa2a00e65d7d46ef2179baaed9a16f5`（本地快照，平台差异以 Release 为准），33 文件 raw 3,639,868 B / gzip 935,352 B 全 PASS，主包 254,048 B ≤ 277,868 B，全量 `pnpm test` 2279 tests / 2278 pass / 0 fail / 1 skipped，`pnpm check` PASS、`pnpm check:bundle` PASS、`pnpm check:release` PASS、`node scripts/check-redlines.mjs` exit 0（`!important 1455/1459`，position:fixed 17/17）、`bazaar-release-preflight --tag v2026.12.61` BAZAAR_PREFLIGHT_OK（listed=2026.12.60，zip=2229137B）、`release.py bazaar-check --repo siyuan-glean --version 2026.12.61 --path <worktree>` BAZAAR_GATE_OK（issues=0，entries=55）；v2026.12.61 Release 实际构建（2026-12-29，tag CI Linux，release id 503122075，published 2026-12-29T22:36:35Z）：`package.zip` 2,229,137 B / SHA-256 `eb6541c87c6be8000c654ede7b084b298fa2a00e65d7d46ef2179baaed9a16f5`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `d703f984987c39894c5968df2f5b979b91e45a095bfce5f377b193292db3e4cb`；provenance `release-provenance.json` 14,314 B / SHA-256 `0301e1a25ee7d42e1a496f8e12d353b9e2c04f24d6c708f6794b4b86e7562a4a`）；实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.60 发布候选（2026-12-29）**：v2026.12.60 统一发版之拾遗仓——URL 查重单次 SQL 联查/规范化倒排索引 O(1)（T-W2-08，告别全库分页扫与逐篇属性回读）+ 迁移文案清理裸 “dry-run” + DockPanel 3 处残中清零；Stage B 共享 lv-kit（`.lv-kit.lock.json generated=36`，含 6 个新 core 原语）与新版 `check-redlines.mjs`；CI/元数据切片（`readme.default=README.md`、MCP 关键词、`upload-artifact` 40 位 SHA、`run-provenance: true` + 附加资产、`release-provenance.mjs`）。不改用户原始 Markdown、预算 JSON/门禁与测试基线。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.60`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs` 为发版前校验命令；`pnpm test:ecosystem:reliability` 81/81；本地构建（2026-12-29，Windows）：`dist/index.js` 769,601 B（gzip 253,689 B）、`dist/index.css` 570,886 B、`package.zip` 2,196,910 B / SHA-256 `7a3e4d2e99e0888c6f90c5da6094d7d72cfb4a643841608fbfd4efe862fa2c5f`（本地快照，平台差异以 Release 为准），31 文件 raw 3,550,500 B / gzip 903,615 B 全 PASS，全量 `pnpm test` 2279 tests / 2278 pass / 0 fail / 1 skipped，`pnpm test:ecosystem:reliability` 81/81、`node scripts/check-redlines.mjs` exit 0、`pnpm check:release` PASS、`bazaar-release-preflight --tag v2026.12.60` BAZAAR_PREFLIGHT_OK（listed=2026.12.39）、`release.py bazaar-check --repo siyuan-glean --version 2026.12.60` BAZAAR_GATE_OK；v2026.12.60 Release 实际构建（2026-12-29，tag CI Linux，release id 502703339，published 2026-12-29T16:45:53Z）：`package.zip` 2,196,910 B / SHA-256 `242a6f93bbf7114c25a1a16b0a1ac4ba45c746e465470979d3bc45914f26f197`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `26bc9e7c9771e30302d7ee3a68caf259fb2b26ad9e3fc44639c9725c6540dfbe`；provenance `release-provenance.json` 13,780 B / SHA-256 `b284cb153532a534e51fdc5419776ee3e99dc0f039b23583456af3886b356951`）；实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.57 发布候选（2026-12-29）**：v2026.12.57 统一发版之拾遗仓——诊断环/导入临时进度迁出 `petal/` 同步盘（localStorage 小状态 ≤50KB + 独立 IndexedDB LRU，同步盘 `saveData`/`loadData` 归零，覆盖静置 60s/连续错误/大进度）；拆出共享 Svelte 运行时桥懒分包、升级 Svelte 5.63、解除 CSS 预算死锁与测试动态发现；同步 Wave 1b 共享 lv-kit（vault 60min/内容哈希、compass 迁出 petal、encrypted-notebook fail-closed、`lv-ui` 修复）、`check-redlines.mjs`（未抬基线，4 处 empty-catch-risky 改具名 catch+debug）与 CI Node `"24"`/eco 对齐。不改用户原始 Markdown、预算 JSON/门禁与测试基线。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.57`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs` 为发版前校验命令；`pnpm test:ecosystem:reliability` 81/81；本地构建（2026-12-29，Windows）：`dist/index.js` 766,498 B（gzip 252,667 B）、`dist/index.css` 570,886 B、`package.zip` 2,197,750 B / SHA-256 `933e1f53d61a5b5b8920fb9f1f3a5a85d8112830979bcfe0f25111bc13d9a3ed`（本地快照，平台差异以 Release 为准），31 文件 raw 3,543,565 B / gzip 901,426 B 全 PASS，全量 `pnpm test` 2277 tests / 2276 pass / 0 fail / 1 skipped，`pnpm test:ecosystem:reliability` 81/81、`node scripts/check-redlines.mjs` exit 0；v2026.12.57 Release 实际构建（2026-12-29，tag CI Linux，release id 502143962，published 2026-12-29T09:24:45Z）：`package.zip` 2,197,750 B / SHA-256 `e67fb5b0063269ddd3e09bb9e06c866842f053e724598e90c46666d39c820da6`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `ba489f33861da217fbe74fca9380e39c510dd8bd1a59c9341a6347d2c8d73e10`；provenance `release-provenance.json` 13,780 B / SHA-256 `3745638e91d015d668fde0e835a646fe0f8863097a42513d47bdfa4ff89f9199`；独立资产 `index.css` 570,886 B / `64fb748605314e52a31688e7c3cedfe5e2f05389fe0752c1049d6fe8cb75b35d`、`index.js` 766,498 B / `b231f2d15286b4e215ad71bbbe86e4066f71f73daf24cd58734560020ae447a7`、`plugin.json` 3,452 B / `31fbb30f2632cda0da3d8f6c6cbb41992ff523abbf8dc8419bd8832b1b3cee50`）；实测见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.56 发布候选（2026-12-29）**：v2026.12.56 统一发版之拾遗仓——修复家机 P0-3 实测并经复核的 3 项真缺陷：官方默认剪藏模板头（`- 标题 - 站点`、来源链接、摘要、`- YYYY-MM-DD HH:mm:ss`）不再误计正文（空正文 34→0 字、10 字正文 46→10 字）；URL 提取/对比兼容成对括号（Wikipedia `Mercury_(planet)` 不再截断 `)`）与 `%28/%29` 百分号编码（pixnet 模板解码文字与编码 href 匹配为 `clipper-template`）；`stripMarkdown` 保留围栏/行内代码（含 4 反引号嵌套）并按可见文本剥离 HTML 标签/属性/实体、引用定义与自动链接。不改用户原始 Markdown、不改预算 JSON/门禁/测试基线、不改 lv-kit。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.56`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；本地 Windows 候选构建（2026-12-29）：`dist/index.js` 675,946 B（gzip 220,476 B）、`dist/index.css` 570,898 B（gzip 77,045 B）、`package.zip` 2,372,446 B / SHA-256 `bd7e58fc5539ba77627816c62e04a380176431a5d1fdf47231c13523349955af`（本地快照留档，平台构建差异致哈希不同，以 Release 为准），31 个分包/CSS 门禁文件 PASS（raw 3,928,582 B / gzip 1,108,922 B），全量 `pnpm test` 2252 tests / 2251 pass / 0 fail / 1 skipped，`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.56` BAZAAR_PREFLIGHT_OK、`release.py bazaar-check --repo siyuan-glean --version 2026.12.56` BAZAAR_GATE_OK；v2026.12.56 Release 实际构建（2026-12-29，tag CI Linux，release id 501754043，published 2026-12-29T02:16:08Z）：`package.zip` 2,372,446 B / SHA-256 `a77c3114d083bfb44ac72644394b3c0e250dcb2bbc5283a6bddb443a06143464`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `9615af42d51d93874a8c61c33bb4f179bd1f22793686003d28181048a58f954a`；provenance `release-provenance.json` 13,792 B / SHA-256 `69f9ed947be6a47e2298716f7a67cea49e9966ae80b5c8edc2b95e7208ab8272`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.54 发布候选（2026-12-28）**：v2026.12.54 统一发版之拾遗仓——设置页全局搜索（`/` 或 `Ctrl/Cmd+K`，覆盖 8 分类 43 个主设置项，键盘导航/切换分类/滚动聚焦/约 1.8s 高亮，只读定位、不写设置不清草稿）；SiYuan 1.3.0 `openTab` 可空适配（阅读页签失败回退同一篇原生文档、工作台页签失败返回 null 并提示）；5 项 minor/patch devDependencies 升级（Svelte 单包暂缓留 OPEN，守分包只降棘轮）；状态指针修正（G-01/G-02/G-03/G-12/Q-01 已随 v2026.12.29 发布）。不改用户 Markdown、不改预算 JSON/门禁/测试基线、不改 lv-kit。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.54`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；本地 Windows 候选构建（2026-12-28）：`dist/index.js` 673,076 B（gzip 219,273 B）、`dist/index.css` 570,898 B（gzip 77,045 B）、`package.zip` 2,360,294 B / SHA-256 `c184220e166e31a618f1c4e380070f6e187fae975d03176266538770247caaa7`（本地快照留档，平台构建差异致哈希不同，以 Release 为准），31 个分包/CSS 门禁文件 PASS（raw 3,904,084 B / gzip 1,098,334 B），全量 `pnpm test` 2244 tests / 2243 pass / 0 fail / 1 skipped，`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.54` BAZAAR_PREFLIGHT_OK；v2026.12.54 Release 实际构建（2026-12-28，tag CI Linux，release id 501165022，published 2026-12-28T16:41:22Z）：`package.zip` 2,360,294 B / SHA-256 `d657f0c2fe3b73f926ed75a774899d29f7fe3b1bd71b4feda9b4e7688b3cd455`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `eab5ee7c096b71e525ebcd2f89c8ae7fe0e695be0202f9c65af0ea3dfae7c34c`；provenance `release-provenance.json` 13,792 B / SHA-256 `2d2c6b868db589698fb0b0d52a04e2fa5313c010846a545b62df4f7a413e0c5c`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.53 发布候选（2026-12-28）**：v2026.12.53 三仓热修发版之拾遗仓——阅读器正文段落两端对齐（仅阅读模式正文段落，标题/引用/列表/代码块/表格与编辑模式不受影响）；阅读列宽自由拉伸（纸面左右拖拽手柄 pointer + 键盘 ←/→/Shift/Home、外观面板自由宽度滑块 640–1600px、px 读数、恢复默认，持久化到既有 ui prefs，移动/粗指针隐藏手柄与滑块）；不改用户 Markdown、不改预算 JSON/门禁/测试基线、不改 lv-kit。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.53`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；本地 Windows 候选构建（2026-12-28）：`dist/index.js` 676,719 B（gzip 220,576 B）、`dist/index.css` 568,754 B（gzip 76,648 B）、`package.zip` 2,361,390 B / SHA-256 `e37aa05572377b6029bbd8f8325e442869f795961105ec09b47e15fc6e4cd5d9`（本地快照留档，平台构建差异致哈希不同，以 Release 为准），31 个分包/CSS 门禁文件 PASS（raw 3,896,383 B / gzip 1,100,798 B），全量 `pnpm test` 2236 tests / 2235 pass / 0 fail / 1 skipped，`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.53` BAZAAR_PREFLIGHT_OK；v2026.12.53 Release 实际构建（2026-12-28，tag CI Linux，release id 500586615，published 2026-12-28T08:54:02Z）：`package.zip` 2,361,390 B / SHA-256 `5a9c51e85046921d559c23a2dd3acdd33d37c9fd78f7be12260c60a567f4d00c`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `9874f5dad2923f035e39e4d75d19861eb5aeac3ced0ca22028f37064f0c3867f`；provenance `release-provenance.json` 13,792 B / SHA-256 `a1896b5580f070b45a720917f610d593965cb10373d2dc8b29578b0f21079922`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.52 发布候选（2026-12-28）**：v2026.12.52 统一发版之拾遗仓——高亮/划线直转原位属性闪卡（G-07：闪卡已安装且来源文档/块合法时复用既有 `confirmInPlaceFlashcard` 写 `custom-riff-title` 并入组、免建独立卡片文档；保留未装闪卡与来源变化降级，原位写链失败不回退独立卡片），清理 `docs/CURRENT-STATUS.md` 过期遗留指针并升级 GitHub Actions 依赖组 6 项（PR #23）；不改用户 Markdown、不改预算 JSON/门禁/测试基线。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.52`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；本地 Windows 候选构建（2026-12-28）：`dist/index.js` 676,468 B（gzip 220,468 B）、`dist/index.css` 566,999 B（gzip 76,265 B）、`package.zip` 2,358,364 B / SHA-256 `399080dac157f2f875e0b85c4657e2b9bfbced961d05f0a8db63c5d8e3801939`（本地快照留档，平台构建差异致哈希不同，以 Release 为准），31 个分包/CSS 门禁文件 PASS（raw 3,887,773 B / gzip 1,098,357 B），全量 `pnpm test` 2235 tests / 2234 pass / 0 fail / 1 skipped，`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.52` BAZAAR_PREFLIGHT_OK；v2026.12.52 Release 实际构建（2026-12-28，tag CI Linux，release id 500408658，published 2026-12-28T05:43:57Z）：`package.zip` 2,358,364 B / SHA-256 `5520b89c1059060d1c2fd339ded5c74e297eaff37c2d272f37d4fd8b4448fb47`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `43cfaaa01c041082941a2f07afa6f62015243e8d8935f9832b07743ac10c47ff`；provenance `release-provenance.json` 13,792 B / SHA-256 `b294a72fba9669a949334b282ef2cde756459624adf3d5a1edab67dd67f7c3f8`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.51 发布候选（2026-12-28）**：v2026.12.51 统一发版之拾遗仓——移动端/粗指针自动聚焦守卫与阅读条/搜索/顶栏间距精修，A3 审计返修并瘦身全局 CSS、将分包 CSS 纳管只读预算门禁，同步 `lv-kernel-mcp` union `schema.type` 校验与 `lv-kit` 548af397 加固；不改用户 Markdown、不改 `bundle-budget.json`。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.51`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；本地 Windows 候选构建（2026-12-28）：`dist/index.js` 676,468 B（gzip 220,468 B）、`dist/index.css` 566,999 B（gzip 76,265 B）、`package.zip` 2,354,316 B / SHA-256 `c541fc7288c7e089f9331203230c9280e4626f90b0cdc7a96ebb1cbff7349052`（本地快照留档，平台构建差异致哈希不同，以 Release 为准），31 个分包/CSS 门禁文件 PASS（raw 3,875,224 B / gzip 1,094,398 B），全量 `pnpm test` 2232 tests / 2231 pass / 0 fail / 1 skipped；v2026.12.51 Release 实际构建（2026-12-28，tag CI Linux，release id 500171030，published 2026-12-28T00:34:03Z）：`package.zip` 2,354,316 B / SHA-256 `5960f98420f5b2835dbe12d53de2a9865ed19d8eb6f5a650d1ffb5bd0e87e44c`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `16ce395fb248d13596997e8d8d3b2745cccd8b5fa35e3e84cc9b69f5c26c4a52`；provenance `release-provenance.json` 13,792 B / SHA-256 `52ce207bd1522ad70a0c722d3d57cc71ea9489e2e732f86b3502c50e6dd274d8`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.50 发布候选（2026-12-27）**：v2026.12.50 统一发版之拾遗仓——清零剩余 20 处裸中文（`20→0`）、修复移动端大纲复制按钮 `44×44` 真实触控热区，并新增只读内核 MCP 能力 `lv_glean`（`stats` / `list_inbox` / `search_items` / `get_item` 四个只读 action，SQL 实时属性为准、`get_item` 实时复核归属，思源 3.9.1 隔离 `/mcp` E2E 60/60 通过）；不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.50`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`；本地 Windows 候选构建（2026-12-27）：`dist/index.js` 676,468 B（gzip 220,468 B）、`dist/index.css` 571,015 B（gzip 77,197 B）、`package.zip` 2,353,820 B / SHA-256 `13f73db1b8de4b455f7e95b179fc579505f4dc327086165008f5ee1c6f560384`（本地快照留档，平台构建差异致哈希不同，以 Release 为准），16 分包与全局 CSS 全 PASS（raw 3,688,990 B / gzip 1,062,331 B），全量 `pnpm test` 2228 tests / 2227 pass / 0 fail / 1 skipped；v2026.12.50 Release 实际构建（2026-12-27，tag CI Linux，release id 499498658，published 2026-12-27T11:55:16Z）：`package.zip` 2,353,820 B / SHA-256 `fa5a5cd31b24717426990ec5d583e071e9f818f8253c43ebcb4daba23dad3d4c`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `8aa0cb1f3124ce0a3e76d05f1aaf92aee5d6b2475c89597742a03736d06809fa`；provenance `release-provenance.json` 13,792 B / SHA-256 `a99cd77b26b8c30d49e1389e5d1f1018a2cf9ff953bcc499fbd735b62fd0871d`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.48 发布候选（2026-12-27）**：v2026.12.48 统一发版之拾遗仓——UI 现代化缩范围试点（级联等价去重、暖纸令牌化与裸琥珀收口、图标体系安全拆分与大纲热区、非外壳重模糊收敛）、移动端 390 实拍修复（设置开关/焦点环与阅读同步浮标）与共享 lv-kit T0 同步（document 实时 getDoc 瘦身、新增 lv-kernel-mcp 封装）；不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.48`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；v2026.12.48 Release 实际构建（2026-12-27，tag CI Linux，release id 499214720，published 2026-12-27T05:33:14Z）：`package.zip` 2,339,632 B / SHA-256 `558b9dc9538d500dcc94a9b98541239618a9b72b087d7e2ec8f994215ce7c173`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `1850a3ba36065af5d4f0c34d1219c8ecc22d59f90dd38bfd256f49dda152318c`；本地 Windows 快照 `package.zip` 2,339,632 B / SHA-256 `70de6b79efcf5800591109551ab4570c9f5eb98477b6ea384a17a12d484c28bc`、`dist/index.js` 676,419 B（gzip 220,484 B）、`dist/index.css` 570,603 B（gzip 77,148 B），16 分包与全局 CSS 全 PASS（16 文件 raw 3,688,232 B / gzip 1,062,188 B），全量 `pnpm test` 2219 tests / 2218 pass / 0 fail / 1 skipped，平台构建差异致哈希不同、以 Release 为准；provenance `release-provenance.json` 13,549 B / SHA-256 `f7a300065547678c27d5ff66d2e67e4ccfe214e59830b8fac05e86d0effa23cf`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.43 发布候选（2026-12-25）**：2026.12.43 第一波核心流程打磨（模式切换防重入与取消令牌、抓取兜底粘贴全文与待核查导出/批量重试、长文截断提示与剪藏同步队列兜底，另将 `lv-encrypted-notebook` 外置到 `__lvGleanEncryptedNotebook` 消除分包重复内联）；不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.43`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；v2026.12.43 Release 实际构建（2026-12-25，tag CI Linux，release id 496884465，published 2026-12-25T03:23:49Z）：`package.zip` 2,339,510 B / SHA-256 `cad84e2fbe19eea5245a243e8b69ca599065455a792676d77bae7be203df43ab`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `f5905263c55cb3d0a39cb963c9eb89a678553fe5394a756234ab6d61d3174460`；本地 Windows 快照 `package.zip` 2,339,510 B / SHA-256 `3cf9ed68d030f9a021c715ef700cea40ca766754483395658f97b082ffed3f09`、`dist/index.js` 679,519 B（gzip 220,459 B）、`dist/index.css` 574,352 B（gzip 77,216 B），16 分包与全局 CSS 全 PASS（16 文件 raw 3,692,422 B / gzip 1,062,305 B），全量 `pnpm test` 2219/2219 pass，平台构建差异致哈希不同、以 Release 为准；provenance `release-provenance.json` 13,549 B / SHA-256 `b57de83f087185e51bc6ab5a1f3bc0dc7c5c3ce33421f4fcea87b8fb2c7c9ff9`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.42 发布候选（2026-12-25）**：2026.12.42 维护补丁（8 仓统一，维护性版本同步，无功能改动）；承接 `v2026.12.41` 拾遗 2.0，不改功能/行为，不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.42`；v2026.12.42 Release 实际构建（2026-12-25，tag CI Linux，release id 496753363，published 2026-12-25T00:18:26Z）：`package.zip` 2,344,775 B / SHA-256 `b28e3a639560ec78c524e7dac3accc079ecd52c2fb40d0757cfbb1f203f4e18b`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `a86dcce7de33e2dbfdec370e386811938f8bb617156f63f8cf00860c51fd723c`；本地 Windows 快照 `package.zip` 2,344,775 B / SHA-256 `f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d`、`dist/index.js` 674,722 B（gzip 218,651 B）、`dist/index.css` 574,352 B（gzip 77,216 B），16 分包与全局 CSS 全 PASS（16 文件 raw 3,729,078 B / gzip 1,074,912 B），全量 `pnpm test` 2216/2216 pass，平台构建差异致哈希不同、以 Release 为准；provenance `release-provenance.json` 13,549 B / SHA-256 `75a4d645bef15c6a7b01affb766919a63b3d925533c9612e496c0e40ab037c5d`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.41 发布候选（2026-12-25）**：承接 `v2026.12.40`，拾遗 2.0 暖纸阅读主题（浅/深）、阅读工具栏自动收放状态机与动态高度无障碍、崩溃面包屑诊断环（跨 chunk 单例/有界 60 条/脱敏与 `github_pat_`/设置页导出清空/error 立即落盘）、可靠性根因修复（统一候选对象键序根治周期索引全量重写，保留索引未变跳过与同 tick 写合并）；不涉及共享底座代码变更，不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.41`；v2026.12.41 Release 实际构建（2026-12-25，tag CI Linux，release id 496456736，published 2026-12-24T18:09:45Z）：`package.zip` 2,345,748 B / SHA-256 `9a61a72165e520198e3d2ab093a2c0be82782131e236f76498199b44122a6dae`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `bde30206a4d77e14fb782d199abcab184c7ca369df8574ca1d697cf180861339`；本地 Windows 快照 `package.zip` 2,345,748 B / SHA-256 `fc1b27dc7bb2c4fcc0edad753fad4994e6ae431c686b850ee85aee0bf1066aa6`、`dist/index.js` 674,722 B（gzip 218,650 B）、`dist/index.css` 574,352 B（gzip 77,216 B），16 分包与全局 CSS 全 PASS（16 文件 raw 3,729,078 B / gzip 1,074,912 B），全量 `pnpm test` 2216/2216 pass，平台构建差异致哈希不同、以 Release 为准；provenance `release-provenance.json` 13,549 B / SHA-256 `ee6cae028c277929b630f56eda92404aa56f6667cec1e93cb7f6c67362fef902`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.40 发布候选（2026-12-24）**：承接 `v2026.12.39`，拾遗阅读页现代化、统计热力流体与 roving 复核修复、索引写放大治理、备份差异卡片与 AI 批量容器查询紧凑布局——桌面四档 16/18/21/24（默认 18px）/移动四档 15/16/18/21 与外观 pill/更多菜单焦点归还与 Alt 拦截、热力图可读横滚与闰年 54 列、索引未变跳过与同 tick 写合并、读完合并属性/索引写、备份 ≤600px 字段卡片、AI 批量 320px Dock/390px 移动紧凑触控 ≥44px；不涉及共享底座代码变更，不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.40`；v2026.12.40 Release 实际构建（2026-12-24，tag CI Linux，release id 496084654，published 2026-12-24T12:27:23Z）：`package.zip` 2336098 B / SHA-256 `302621981de5f57e4ae1ebc6a457e27d55519575bbea43a4bd43874e0db8b704`（`package.zip.sha256` 已按 Release 实际资产回写，78 B asset SHA-256 `6987904cc7f663e05e30df8a615f46147b04f54d237874d133b2c2bd7be20a11`；本地 Windows 快照 `package.zip` 2336098 B / SHA-256 `0bdbf87ab8563a9b65f5306bd498fae036903d23cef860cec7bc08aba8ccd0a1`、`dist/index.js` 668448 B（gzip 216333 B）、`dist/index.css` 574352 B（gzip 77216 B），平台构建差异致哈希不同、以 Release 为准；provenance `release-provenance.json` 13,549 B / SHA-256 `46b20d85aa8abca3e7695c6449f749a794f848f70f971288a3a263dfc1ab8eff`）；结果见 `docs/CURRENT-STATUS.md` / `docs/release-readiness.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.39 发布候选（2026-12-24）**：承接 `v2026.12.38`，拾遗阅读与编辑体验修复——摘录卡整卡不再劫持键盘、暗色待读/改天文字对比度提升、伴生栏一级直达 AI 伴读与五阶分层、批注/闪卡/作者编辑三处脏稿关闭三选一并拦截外层 X/遮罩/Esc；不涉及共享底座代码变更，不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.39`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；v2026.12.39 Release 实际构建（2026-12-24，tag CI Linux）：`dist/index.js` 667907 B（gzip 215969 B）、`dist/index.css` 574371 B、`package.zip` 2323717 B / SHA-256 `66e0d106ae7c62a48a5f5c645b9cc49603492e2c779c1b9a61b9e773747a3e35`（`package.zip.sha256` 已按 Release 实际资产回写，release id 495808537；本地 Windows 快照 2323717 B / SHA-256 `3ce3e7a8cd47d51948c1314dde106e686745af3a9b5f80058c9e1352472e9bda`，平台构建差异致哈希不同、以 Release 为准；`check:bundle` 主包 215969 B ≤ 277868 B，16 分包与全局 CSS 全 PASS，16 文件 raw 3695747 B、gzip 1063479 B，未改 chunk-budget.json/bundle-budget.json）；结果见 `docs/CURRENT-STATUS.md`。
>
> **v2026.12.38 发布候选（2026-12-24）**：承接 `v2026.12.37`，拾遗阅读与待复核体验修复——切换文章保持伴生栏选择（含 fold 折叠页签自动刷新折叠节点）、待复核队列移除二次确认与 8 秒撤销恢复、复制摘录失败真实提示不再假成功；不涉及共享底座代码变更，不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.38`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；v2026.12.38 Release 实际构建（2026-12-24，tag CI Linux）：`dist/index.js` 666944 B（gzip 215709 B）、`dist/index.css` 574731 B、`package.zip` 2320071 B / SHA-256 `b432171a9b067436c77c3302c824d5091b88d91ee0a5674c2bd89ff32bca7eb7`（`package.zip.sha256` 已按 Release 实际资产回写，release id 495464219；本地 Windows 快照 2320071 B / SHA-256 `ed2a1a73a093b5987b0cabee8f928512c3ff99ad3d050fc8dc72c26ae679bd93`，平台构建差异致哈希不同、以 Release 为准；`check:bundle` 主包 215709 B ≤ 277868 B，16 分包与全局 CSS 全 PASS，16 文件 raw 3688797 B、gzip 1060770 B，未改 chunk-budget.json/bundle-budget.json），结果见 `docs/CURRENT-STATUS.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.37 发布候选（2026-12-23）**：承接 `v2026.12.36`，同步小驴共享底座 AI 安全修复（显式/共享 Key 一律过 source 白名单、错误脱敏、等待浮层唯一 id/栈与焦点陷阱恢复）、8 个 legacy 分包 TypeScript 重建清零、B-01 速记安全加固、focus-trap 修复与 reusable 发布工作流；不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.37`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；v2026.12.37 Release 实际构建（2026-12-23，tag CI Linux）：`dist/index.js` 666586 B（gzip 215600 B）、`dist/index.css` 574731 B、`package.zip` 2318883 B / SHA-256 `fee53d9051964706491c353ff726afa16a7748bf5090553c2309a87889ad06f6`（`package.zip.sha256` 已按 Release 实际资产回写，release id 494511315；本地 Windows 快照 2318883 B / SHA-256 `f96d59d9c9cae307378129c0b4128fad8d8d1db9512627f4e4d35eb652b94897`，平台构建差异致哈希不同、以 Release 为准；`check:bundle` 主包 215600 B ≤ 277868 B，16 分包与全局 CSS 全 PASS，16 文件 raw 3686619 B、gzip 1060045 B，未改 chunk-budget.json/bundle-budget.json），结果见 `docs/CURRENT-STATUS.md`。正式产物、真实宿主证据与集市授权口径仍按能力矩阵保守表述（默认手动、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.36 发布候选（2026-12-22）**：承接 `v2026.12.34`，同步共享底座批次 0 安全热修与发布门禁修复（vault/reconcile/块助手/AI 隐私/通知静默留档），并按 files-schema hardBytes/棘轮口径修复 release-gate 常用主包预算判定；不改用户 Markdown、不改预算 JSON（`chunk-budget.json`/`bundle-budget.json` 未改）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.36`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；v2026.12.36 Release 实际构建（2026-12-22，tag CI Linux）：`dist/index.js` 667960 B（gzip 215903 B）、`dist/index.css` 574731 B、`package.zip` 2318582 B / SHA-256 `cfc3565b8378dda465b597354b581ed0a2acfd54c16aad369facada19eb31b5d`（`package.zip.sha256` 已按 Release 实际资产回写，release id 493091349；本地 Windows 快照 2318582 B / SHA-256 `d00c464223e0c8d94fe79122b5f660d7e86bc2d34750b46cab2cc73a9d8a5dfc`，平台构建差异致哈希不同、以 Release 为准；`check:bundle` 主包 215903 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS，16 文件 raw 3686619 B、gzip 1060045 B，未改 chunk-budget.json/bundle-budget.json）；正式产物与 SHA 以 GitHub Release 实际资产为准，素材能力矩阵与公开口径仍保守（默认手动、真实宿主证据待补、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.33.1 发布候选（2026-12-21）**：承接 `v2026.12.33` 的单仓小版本（仅小驴拾遗，其它 7 仓保持 `2026.12.33`），包含鲸鱼批注（HaoCeans/siyuan-comment v3.1.0）适配 P0+P1（分支 `e504e4b`）：可用性门禁（已装 + `isActivated()` 激活/试用 + 非 `siyuanVersionBlocked` + `handleAddComment`）与未激活/版本不兼容伴生栏降级提示；阅读态主批注按「鲸鱼可用→单个 🐋 批注，否则→拾遗原生批注」路由；写回收敛到公开方法（`setCommentTag`/`addReply`/`deleteReply`/`openCommentEditorForBlock` 等）+ 3 处无公开 API 的受控 IAL/删块降级 + 颜色映射统一（default/cyan/红→pink）+ 孤儿/原文档已删提示 + `AnnotationEditorDialog` 回调注入；不改用户 Markdown、不改预算数值（`chunk-budget.json`/`bundle-budget.json` 未改）、不改共享 kit 与生态测试计数。已知边界：读态点鲸鱼仍需切编辑并恢复锚点；3 处直接 IAL 降级保留；group 删除仅目标块；历史拾遗批注不进鲸鱼侧栏；本版不含 3.9.0 编辑→阅读崩溃防御性加固（重启后未复现，评估留后续）。家电脑真实思源 3.9.0 Electron `glean-whale` 自动实机验收（分支 `e504e4b` dist）PASS（22 项检查/7 图：未装原生批注真实写入、未激活降级+原生可用、试用/激活单一 🐋 批注+切编辑+锚点可见+`handleAddComment` 调用、编辑↔阅读 3 轮无崩溃/console/pageerror）。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.33.1`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 为发版前校验命令；v2026.12.33.1 Release 实际构建（2026-12-21，tag CI Linux）：`dist/index.js` 670222 B（gzip 215555 B）、`dist/index.css` 574641 B、`package.zip` 2330781 B / SHA-256 `68a2e586ef1a050054914074b99257d08b69838777b783f7fada40874fa65f7b`（`package.zip.sha256` 已按 Release 实际资产回写，release id 490781030；本地 Windows 快照 SHA-256 `7775080f5b6f6b1c1a65df227c2924aa4a53dfb65916e1c7efe8b644c554c794` 字节数相同、哈希不同、内容等价；`check:bundle` 主包与 16 分包/全局 CSS 全 PASS）；正式产物与 SHA 以 GitHub Release 实际资产为准，素材能力矩阵与公开口径仍保守（默认手动、真实宿主证据待补、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.33 发布候选（2026-12-20）**：承接 `v2026.12.32`，落地移动端空间与密度规范 v1 第二批（小驴拾遗）：待分拣/阅读库顶栏 53→48px、筛选摘要 46→40px、筛选触发器视觉 34px 配真实 44px 热区，卡片 126.4/147.1→109px、首屏可见卡片 3→5 张、底部三按钮同行不换行，修复 320px 与 130% 字号横溢，深色回归通过，桌面 1440×900 像素一致；新增移动规则仅进入按需分包 `dist/chunks/dock-panel.css`（+4,484 B raw / 877 B gzip，未入 chunk-budget.json），主入口 `dist/index.css` 保持 574,641 B 不变；不改用户 Markdown，不改预算数值。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.33`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；v2026.12.33 Release 实际构建（2026-12-21，tag CI Linux）：`dist/index.js` 670218 B（gzip 215554 B）、`dist/index.css` 574641 B、`package.zip` 2334842 B / SHA-256 `e48d9f04a8b870a10a3c0898a469e2d166b0150a460bf71fc62889393a5d0bcc`（`package.zip.sha256` 已按 Release 实际资产回写，release id 490178005；本地 Windows 快照 SHA-256 `e43203c53637267f35a1e5d58976e84f040856dbd9a4bb28ecf757c35be67a90` 字节数相同、哈希不同、内容等价；`check:bundle` 主包与 16 分包/全局 CSS 全 PASS；按需分包 `dist/chunks/dock-panel.css` 4484 B（gzip 877 B，未入 chunk-budget.json））；正式产物与 SHA 以 GitHub Release 实际资产为准，素材能力矩阵与公开口径仍保守（默认手动、真实宿主证据待补、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.32 发布候选（2026-12-20）**：承接 `v2026.12.31`，包含 KIT P1 共享层/CI 收口（KIT-01/06/07/08/13、统一 secret-host 单写入口、拾遗分包外置共享套件）与补充批 KIT-09/10/11/04/05（流式 reader 释放与仅 404/405 回退、router/gate/ui-prefs 显式 owner 生命周期、notice 监听随 owner 启停、snackbar 先投递后隐藏、外部弹窗收拢默认关闭且只隐藏不代点）；不改用户 Markdown，不改预算数值。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.32`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；v2026.12.32 Release 实际构建（2026-12-20，tag CI Linux）：`dist/index.js` 670218 B（gzip 215554 B）、`dist/index.css` 574641 B、`package.zip` 2333107 B / SHA-256 `6df995a8c1ce4f80afdc2a4f0c5edfd37737065778c84f70d5ef299dbfa99ac7`（`package.zip.sha256` 已按 Release 实际资产回写，release id 490011804；本地 Windows 快照 SHA-256 `3fd63fb115a2b1449cba9c972942c36c227dfeb87e90534262003b5f91a489f8` 字节数相同、哈希不同、内容等价；`check:bundle` 主包与 16 分包/全局 CSS 全 PASS）；正式产物与 SHA 以 GitHub Release 实际资产为准，素材能力矩阵与公开口径仍保守（默认手动、真实宿主证据待补、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.31 发布候选（2026-12-20）**：承接 `v2026.12.30`，吸收代码审查清单：KIT-02 共享快照/DR 脱敏无损化；GL-01 对账无证据锚点文档 `row.updated` 负探针缓存；GL-02 批量导入预收集 URL 集合查重；GL-03 批量写入/导入/flush/归档接入 `isLoaded` 卸载中断检查；不改用户 Markdown，不增主包/分包预算。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.31`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；v2026.12.31 Release 实际构建（2026-12-20，tag CI Linux）：`dist/index.js` 610868 B（gzip 198050 B）、`dist/index.css` 574641 B、`package.zip` 2492951 B / SHA-256 `277d6878b1f84b3d813829bb4a8273bd34bf0bf47735aef2a72b2da9834c5024`（`package.zip.sha256` 已按 Release 实际资产回写；本地 Windows 快照 SHA-256 `b060339b56c027951870ebb7a964dcc6f82a153e16b2e2e7dafd957044a42490` 字节数相同、哈希不同、内容等价；chunk 预算经孙堃 2026-12-20 批准一次性上调 6 条目，`check:bundle` 16/16 PASS）；正式产物与 SHA 以 GitHub Release 实际资产为准，素材能力矩阵与公开口径仍保守（默认手动、真实宿主证据待补、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.30 发布候选（2026-12-20）**：承接 `v2026.12.29`，八插件整体 UI 走查修复：阅读清单列表保底 700px 与速览浮层折叠、全仓 <12px 字号清零到 12px 与静态门禁、设置弹窗标题去重与工作区徽标可读说明、首次引导步骤 1 2×2 路线卡与页脚单一退出、移动 ≤560 引导/导入/迁移/设置按钮 44px 触控（P1 复核返工）；同步共享 lv-kit B 方案浮层按钮/控件与 44px 热区；不改用户 Markdown，不增主包/分包预算。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.30`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；v2026.12.30 Release 实际构建（2026-12-20，tag CI Linux）：`dist/index.js` 611741 B（gzip 198335 B）、`dist/index.css` 574641 B、`package.zip` 2492486 B / SHA-256 `b69e5ee9c7186cc6874ff5c9393517d67401bd4acad7ff0b3f3f83eb7c15fda4`（`package.zip.sha256` 已按 Release 实际资产回写；本地 Windows 快照 SHA-256 `27ec7a44fd73a72664b251c7bf88a4bd2a074ebdeffd80302483274c4632f65e` 字节不同、内容等价）；正式产物与 SHA 以 GitHub Release 实际资产为准，素材能力矩阵与公开口径仍保守（默认手动、真实宿主证据待补、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.29 发布候选（2026-12-19）**：承接 `v2026.12.28`，Q 波体验修复：阶段 1 G-01/G-02/G-03/G-12（阅读器上下文、标注锁、44px 触控）、Q-01 拾遗弹层映射共享 `lv-z-modal 1300`、Q-02 移动端字号 ≥12px 与站点按钮/粗指针下拉 44px、`dock-panel`/`highlight-view` 日志文案精简与被覆盖 CSS 去重回补预算；不改用户 Markdown，不增主包/分包预算。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.29`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；v2026.12.29 本地构建实测（2026-12-19）：`dist/index.js` 611741 B（gzip 198336 B）、`dist/index.css` 573727 B、`package.zip` 2487023 B / SHA-256 `24eb85c81f4e39e11b8ebaff17a5bf996da7acb6d28559d9455451e8e7879377`（`package.zip.sha256` 已按本地构建回填）；正式产物与 SHA 以 GitHub Release 实际资产为准，素材能力矩阵与公开口径仍保守（默认手动、真实宿主证据待补、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.28 发布候选（2026-12-18）**：承接 `v2026.12.22`，不新增功能：同步共享 lv-kit K-01 通知套件零行为瘦身与 K-02 罗盘 `lv-kit-capture.js` 懒分包（备份/恢复族并入 `lv-kit-vault.js`），发布门禁白名单同步登记 `lv-kit-capture.js`；等量置换日志文案使 `dock-panel`/`highlight-view` 分包回到预算内；不改用户 Markdown，不增主包/分包预算，阶段 1 项按 cut line 顺延。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.28`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 为发版前校验命令；v2026.12.28 Release 实际构建（Linux CI，2026-12-18）：`dist/index.js` 609308 B、`dist/index.css` 574378 B、`package.zip` 2492848 B / SHA-256 `770af1ddccde5d2f4d4808e9c8c9f5ddb93b7f177e684d2fc7788fabcd05015e`（`package.zip.sha256` 已按 Release 回填）；正式产物与 SHA 以 GitHub Release 实际资产为准，素材能力矩阵与公开口径仍保守（默认手动、真实宿主证据待补、不写“全平台已验证”，集市/发布需作者单独授权）。
>
> **v2026.12.22 发布候选（2026-12-17）**：承接 `v2026.12.21`，包含 GL-B1 移动触控 ≥44px、GL-B2 阅读清单空态主 CTA 去待分拣、GL-B3 桌面排序图标修复、GL-B5 `scripts/visual` 预览 mock 修复；不改用户 Markdown，不增主包/分包预算。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.22`；v2026.12.22 Release 实际构建（Linux CI，2026-12-17）：`dist/index.js` 615303 B（gzip 197973 B）、`dist/index.css` 574378 B（gzip 77305 B）、`package.zip` 2487691 B / SHA-256 `ac6c4d3296139067066de384f86e9687034e99b9866436f1d4a7e2affda8ec30`（`package.zip.sha256` 已按 Release 回填）；正式产物与 SHA 以 GitHub Release 实际资产为准。
>
> **v2026.12.21 发布候选（2026-12-17）**：承接 `v2026.12.19`，以共享 lv-kit 底座同步为主（P0 确认框键盘安全与「完成全部今日待办」诚实口径/回执；通知/搜索/速记/设置 9 分区/恢复校验与结果面板/AI 诚实文案与清除 Key；块助手多候选与冲突处理/Alt+B 改绑；治理门禁与全产物基线），同时包含拾遗同步 churn 修复（sync-end/onDataChanged 不排 vault 备份、导出移除易变 exportedAt 并稳定排序、`saveUiPrefs`/视图偏好等值短路、`saveIndex` 保持原行为、每日备份按实际目录清理孤儿并 compact 落盘）与手机首页 UI 修复（分段筛选单行横滑、底栏 16px 安全区，CSS 预算净降）；不改用户 Markdown。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.21`；v2026.12.21 Release 实际构建（Linux CI，2026-12-17）：`dist/index.js` 615,303 B（gzip 197,973 B）、`dist/index.css` 574,345 B（gzip 77,292 B）、`package.zip` 2,486,233 B / SHA-256 `b96dc19282ed9bf50141ac55df4ff53f3be627e8b2f73042bf22fb8ae92a548e`（`package.zip.sha256` 已同步），`pnpm check:bundle` 16 文件全 PASS、`pnpm check:release` 通过；正式构建产物与 SHA 以 GitHub Release 实际资产为准，`package.zip.sha256` 已按 Release 回写。
>
> **v2026.12.19 发布候选（2026-12-16）**：承接 `v2026.12.18`，完成桌面端【开始阅读/继续阅读】默认直达拾遗阅读器（D-0427）、GL-07 主包瘦身与分包只降不升预算门禁、`ingestClip` 冲突不写属性（M-11）与罗盘 D4 同步。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.19`；正式构建产物与 SHA 由 tag CI 回填，本地 sidecar 不作为发行哈希。
>
> **v2026.12.18 发布候选（2026-12-15）**：在 `v2026.12.17.1` 基线上补齐 SY2 分页完整性、SY3 原位制卡中断续做、SY4 生产分页接线/显式 LIMIT/滚动恢复、GH2 发布产物溯源、GH6 3.8 限制提示与 lv-kit 同步；LP5 仍 blocked 不在本版。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 `2026.12.18`；正式构建产物与 SHA 由 tag CI 回填，本地 sidecar 不作为发行哈希。
>
> **v2026.12.17.1 SY1 热修候选（2026-12-14）**：只修拾遗剪藏建文超时的数据安全——建文前预生成 `requestId` 作为显式文档 ID，超时回查只认凭证，删除前自证并按 ID 清理；同名旧文零写入、零删除，旧队列无凭证转待确认。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 统一为 2026.12.17.1；正式构建与 SHA 由本轮候选构建回填，不 tag/不 Release/不同步。
>
> **v2026.12.17 上一版收口（2026-12-17）**：8 仓统一稳定版；Wave 1b EN-wire（Doctor 统计/探针、批量状态修复快照、导入选库加密横幅）、读库 AV 200/页分页根治、ReaderTab 懒分包（主包 879.6 KB）、OPT-11a 移动交互与 OPT-11b i18n 兼容。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 2026.12.17；正式构建产物与 SHA 由 CI 回填。
>
> **v2026.12.14 本次收口（2026-12-11）**：Wave 1 主包瘦身 -162,641 B（隔离构建副本 1,134,280 B），新增 `reader-dialogs` / `workbench-preview` 两个 0-require 分包；3.9 闪卡 V2 真接线与加密本共享守卫。`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 2026.12.14；正式构建产物与 SHA 由 WO-09 回填。
>
> **v2026.12.13 本次收口（2026-12-11）**：统一版本号与生态同步，本仓无功能改动；`package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、根目录与 docs 下的 CHANGELOG 及发布候选材料统一为 2026.12.13。全生态 8 款插件同步晋级 2026.12.13；功能承接 2026.12.12。
>
> **v2026.12.12 本次收口（2026-12-11）**：加密本写入口全覆盖、导入进度显示真实原因与第 5 级「离线草稿」标注（D-0426）；全生态 8 款插件同步晋级 2026.12.12。
>
> **v2026.12.11 本次收口（2026-12-10）**：写开关守卫、来源回流 block 定位、高亮→闪卡降级与微信读书 Markdown 导入（走查 P1）；全生态 8 款插件同步晋级 2026.12.11。
>
> **v2026.12.10 收口（2026-12-09）**：候选批量选择守卫与跨端续读统一（走查 P1-7/P1-8）。

> **v2026.12.8 本次收口（2026-12-07）**：移动端阅读动作条默认收起/按需展开、下滑隐藏与上滑恢复、首点冻结修复（topic#71），以及全生态手机端字号与控件尺寸统一（topic#75）；本地提交、统一升版与构建后在隔离真核 E2E 复核。

> **v2026.12.7 收口（2026-12-05）**：移动阅读横条来源页显示/切页隐藏/弹窗遮挡/关闭恢复（topic#52），以及全生态 lv-kit 通知卡片移动端避让同步（topic#50）。

> **v2026.12.6 发布候选（2026-12-03）**：本次发布完成【`doc#68` 读库/伴读器 10 项缺陷清零与 `lv-kit` 底座罗盘 Phase 3 组合宏/精选预设包/底座 7 项修复同步】。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v2026.12.6，2026-12-03 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `2026.12.6` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v2026.12.6` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 全部通过 | `pnpm test` |
| 类型与 Svelte 检查 | 通过，0 错误 | `pnpm check` |
| 生产构建 | 通过 | `pnpm build` & `pnpm check:release` |

> **v2026.12.5 发布候选（2026-12-03）**：本次发布完成【罗盘快捷动作坞 Phase 1/2、实机宣传焕新与全生态集成加固】。

> **v2026.12.4 发布候选（2026-12-02）**：本次发布完成【生态 Wave 2（2026.12.4）UI 专项 P0 修复（导入裁切 / 760px 导航真空）与 `lv-kit` 底座升级（AV 主键分流、诊断分离、3.9 原生闪卡图标避让、桌面块助手去延迟、端口防复位与 390px 防溢出）】。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v2026.12.4，2026-12-02 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `2026.12.4` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v2026.12.4` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 全部通过 | `pnpm test` |
| 类型与 Svelte 检查 | 通过，0 错误 | `pnpm check` |
| 生产构建 | 通过 | `pnpm build` & `pnpm check:release` |

> **v2026.12.3 发布候选（2026-12-02）**：本次发布完成【生态 2026.12.3 紧急热修 · 跨版本混载 `lv-kit` 样式隔离与罗盘自愈（独立 `<style id="lv-chunk-style-...">`、严格版本单调防降级、旧版迁移与打开入口自愈重注）】。

> **v2026.12.2 发布候选（2026-12-02）**：本次发布完成【生态 Wave 1B（2026.12.2）写月分片、跨窗收集箱同步恢复、读库正文问答检索、金句排版与 `doc#59` 通知极简收口】。

> **v2026.12.1 发布候选（2026-12-02）**：本次发布完成【生态 Wave 1A（2026.12.1）安全加固与底座全链路收口 · 不可伪造 `siyuanGlean` 生态桥门禁闭环、跨仓 `WeakMap` `callerProof` 透传、可重入跨窗锁与局域网 HTTP 降级、目录唯一源、12-01 空日记安全清理向导与全生态 8 P0 + 75 P1 收口】。

> **v2026.12.0 发布候选（2026-12-01）**：本次发布完成【生态 2026.12.0 安全止血与底座一致性升级 · P0 每日日记 Fail-Closed 与单飞建文、P1 路径消毒/受控区校验/分包来源门禁与全生态 `lv-kit` 严格闭库拦截】。

> **v2026.11.1 发布候选（2026-11-30）**：本次发布完成【生态 v4.1 统一日历版本里程碑 · AI 记账异常隔离、标签 SQL/按需开库/阅读断点防抖修复、划线/摘录「原位直转属性闪卡」与全生态 `lv-kit` v4.1 底座升级】（全生态 8 款插件自本版起统一启用 `YYYY.M.N` 日历版本号）。

> **v1.4.18 发布候选（2026-11-30）**：本次发布完成【v4.0.1 `lv-kit` 底座开关思源磁盘持久化（防动态端口重启复位）与块助手资产库上架「超级块制卡」】。

> **v1.4.17 发布候选（2026-11-30）**：本次发布完成【v4.0 二级确定性分包 `-431 KB`、读库级有据本地检索问答与全生态 `lv-kit` 底座大瘦身/Task Horizon 兼容/块助手右槽走廊】。

> **v1.4.16 发布候选（2026-11-30）**：本次发布完成【v3.1 跨插件闭环、图标合规、AI 路由统一、全生态 `lv-kit` 块助手方案 B 及安卓真机/桌面窄分栏同类 Bug 全量清零】。

> **v1.4.15 发布候选（2026-11-29）**：本次发布完成【第三版参考归档零负担模型、阅读/批注/收集箱/跨插件联动闭环、全生态 `lv-kit` v210 与三轮 UI/块助手深扫清零】。

> **v1.4.14 发布候选（2026-11-28）**：本次发布完成【全生态第二版统一底座 `v200` 瘦身、恢复原版思源线性罗盘图标、`lvSnapshotVault` 跨机容灾、`lvAiGate` 隐私闸门与 R9 深度修复】。

> **v1.4.13 发布候选（2026-11-27）**：本次发布完成【石墨雾灰 4 入口导航、安全移出读库、多轮走查 UI/UX 专项清零与 `lv-kit` 零 Protyle DOM 残留合龙】。

> **v1.4.12 发布候选（2026-11-26）**：本次发布为【全生态大重构正式里程碑版】（三大共享中枢深度融合、`#### 🐴 小驴记录` 四级折叠日记区、`.lv-ai-thinking` 统一等待卡片与 `AbortSignal`、预览态划词摘录与 Ghostreader、`custom-sy-readonly` 只读属性兼容、零 `:has()` / 零高模糊 60fps 性能优化、历史内部标识清理与正式版本号晋级）。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v1.4.12，2026-11-26 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `1.4.12` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v1.4.12` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 全部通过 | `pnpm test` |
| 类型与 Svelte 检查 | 通过，0 错误 | `pnpm check` |
| 生产构建 | 通过 | `pnpm build` & `pnpm check:release` |

> **v1.4.11 发布候选（2026-11-23）**：本次发布完成【轮转备份延后调度与 Phase 1 启动优化减负】（轮转备份延后调度：将启动热路径上的 7 份每日轮转备份移至 60s 后空闲调度，减轻冷启磁盘 I/O；索引代际守卫与上下文过滤：为 loadIndex 引入代际标识与卸载清理，优化未读角标与阅读上下文路径；新增启动优化自动化回归测试）。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v1.4.11，2026-11-23 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `1.4.11` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v1.4.11` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 全部通过 | `pnpm test` |
| 类型与 Svelte 检查 | 通过，0 错误 | `pnpm check` |
| 生产构建 | 通过 | `pnpm build` & `pnpm check:release` |

> **v1.4.10 发布候选（2026-11-17）**：本次发布完成【性能调优、日记防冲突归宿统一与设置规范化】（阅读足迹与今日日记落盘全面适配多级探测机制，优先复用全库既有日记正身，并自动回退思源原生默认日记创建，双重过滤冲突副本；打字性能优化；设置页 UX 规范化收敛）。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v1.4.10，2026-11-17 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `1.4.10` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v1.4.10` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 全部通过 | `pnpm test` |
| 类型与 Svelte 检查 | 通过，0 错误 | `pnpm check` |
| 生产构建 | 通过 | `pnpm build` & `pnpm check:release` |

> **v1.4.9 发布候选（2026-11-15）**：本次发布完成【移动端空间优化与罗盘中枢】（紧凑收敛移动端工具栏空间，升级悬浮批注横条在高密度文档下的视觉排版与伴生栏分层交互，彻底锁定罗盘顶栏防横跳与通知去重长效免打扰）。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v1.4.9，2026-11-15 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `1.4.9` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v1.4.9` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 全部通过 | `pnpm test` |
| 类型与 Svelte 检查 | 通过，0 错误 | `pnpm check` |
| 生产构建 | 通过 | `pnpm build` & `pnpm check:release` |

> **v1.4.8 发布候选（2026-11-13）**：本次发布完成【全生态基础设施升级与交互打磨】（罗盘顶栏严格对齐根治闪烁、LifeLog 照片流与原子多块撤销、双向联合灾备恢复、单例通知总线及移动端全面去电脑化）。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v1.4.8，2026-11-13 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `1.4.8` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v1.4.8` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 全部通过 | `pnpm test` |
| 类型与 Svelte 检查 | 通过，0 错误 | `pnpm check` |
| 生产构建 | 通过 | `pnpm build` & `pnpm check:release` |

> **v1.4.7 发布候选（2026-11-12）**：本次发布完成【思源 3.8.10+ 原生特性适配】（专注模式折叠原生停靠栏、预览与阅读器原生文档树菜单）与【双端全面打磨】（别名管理器 Escape、移动端状态组/安全区/16px 伴随条、passive 滚动、罗盘 IME 守卫及剪贴板防御契约）。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v1.4.7，2026-11-12 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `1.4.7` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v1.4.7` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 全部通过 | `pnpm test` |
| 类型与 Svelte 检查 | 通过，0 错误 | `pnpm check` |
| 生产构建 | 通过 | `pnpm build` & `pnpm check:release` |

> **v1.4.6 发布候选（2026-11-08）**：本次发布收口【顶栏右键菜单官方 contextMenu 通道迁移】与【全生态 Protocol v1.7.6 同步】；右键菜单并入思源原生顶栏条目菜单，罗盘获原生条目公民身份并锚定 `#barMore`。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 0. 发布产物与门禁核验（v1.4.6，2026-11-08 工作树）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `1.4.6` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v1.4.6` 条目 | `docs/CHANGELOG.md` |
| 全量测试 | 1828/1828 通过 | `node --test tests/*.test.ts tests/*.test.mjs` |
| 类型检查 | 通过，0 错误 | `npx tsc --noEmit` |
| 生产构建 | 通过 | 2026-11-08 工作树构建 |

> **v1.4.5 发布候选（2026-11-04）**：本次发布落地【小驴生态 · 手机端完整开发 · Mobile Spec v1】，打通移动端统一入口、全屏面板、小驴罗盘手机直办动作、手机阅读五态快捷悬浮条、Aa 排版设置与智能键盘避让。
>
> 真实宿主、读屏、移动端和外部能力仍按能力矩阵及 B-0002、B-0004–B-0008 验收。

## 1. 发布产物与门禁核验（v1.4.5）

| 项目 | 结果 | 证据 |
|---|---|---|
| 源版本 | `1.4.5` | `package.json`、`plugin.json`、`README.md` 与 `PLUGIN_VERSION` 一致 |
| 变更记录 | 已有 `v1.4.5` 条目 | `docs/CHANGELOG.md` |
| 类型与 Svelte 检查 | 通过，0 错误/0 警告 | `pnpm check` |
| 全量测试 | 1794/1794 通过；覆盖全套架构、i18n、无障碍、全键盘、切片与生态联邦回归 | `pnpm test` |
| 生产构建 | 通过 | `pnpm build` |
| 发布产物 | `package.zip` 验证通过（含 `output/release-v1.4.1-rollback/package.zip` 回滚备份） | `pnpm check:release` 通过 |
| 隔离主链与浏览器实测 | 12/12 通过（思源 3.8.9 隔离内核 + Chrome CDP 交互截图，含生态联动深度断言） | `pnpm e2e:isolated` |
| 性能门禁 | 通过；10k 合成输入均在预算内 | `pnpm perf:check` |
| 视觉矩阵 | 登记检查通过；24 个案例等待真实宿主 | `pnpm visual:check` |
| 任务账本与差异 | 通过 | `pnpm task:ledger -- --check`、`git diff --check` |
| 本地构建包 | `v1.4.4` 已打包 | `package.zip` (本地发版，等待通知推送) |
| GitHub 工作流 | 本轮未触发：严格本地构建与提交，待作者通知后推送 | 本轮无任何远程调用 |

本轮变更重点在伴读阅读器架构升级与生态联邦联动：
1. **顶栏三区平衡重构**：左区标题与元数据、中区双态切换、右区核心阅读控制组与一键「✓→ 完成并下一篇」；
2. **伴生栏 5 模块分流**：大纲、批注、折叠、AI 伴读、工具与档案独立 Tab，彻底杜绝元素拥挤与遮挡；
3. **小驴全生态深度联动（D-0248）**：打通小驴闪卡（receiveExtract 渐进学习入库与待复习看板）、小驴人脉（作者人脉探测、直达、一键建档与阅读事实追加）、小驴常用（金句片段一键入库）与小驴打卡（读完上报真实阅读时长）；
4. **ActionPopover 事件委托阻断修复**：清除 `stopPropagation` 阻断，彻底解决 Svelte 5 document 委托事件拦截问题。
AI 仍默认手动且需要用户配置通道；详细前置条件以[能力矩阵](CAPABILITY-MATRIX.md)为准。

## 2. 仍需真实环境证据

- 在隔离工作区做覆盖安装和重启，确认旧索引/设置兼容；真实工作区不做破坏性试验。
- 禁用或卸载后检查文档 `custom-clip-*` 属性仍在，重装后重建索引；该项沿用 B-0002 数据主权验收。
- 用真实思源宿主采集截图/GIF，补齐视觉矩阵要求与今日拾遗、筛选和统计的真实观感；不能用原型图或 SSR fixture 替代。
- 本轮特别检查普通笔记、已收录文章、独立阅读页签与工作台预览的切换/刷新：重复事件不重挂阅读栏，已判定无栏的普通笔记不反复出现加载骨架。
- 按 B-0001、B-0002、B-0004–B-0008 完成真实剪藏、界面、AI、导入、快照、收集箱和打卡验收。
- 集市 PR 仍需作者单独授权。

## 3. v1.3.6 已执行的发布顺序（历史）

1. 同步 `package.json`、`plugin.json`、双语 README 和 CHANGELOG，确认版本为 `1.3.6`。
2. 运行 `pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:release`、`pnpm perf:check`、`pnpm visual:check`、`pnpm task:ledger -- --check` 与 `git diff --check`。
3. 门禁通过后提交并推送 `main`，创建 annotated tag `v1.3.6` 并推送。
4. 创建 `v1.3.6` GitHub Release 并上传本轮 `package.zip`，核对远端大小与 SHA-256 后回填证据。

以上为已完成的历史发布步骤，不是当前待执行指令。后续发布须先确定新版本及范围，重新生成候选和产物证据，不移动 `v1.3.6` tag，也不替换其附件。

## 4. 不得提前承诺

- README 和能力矩阵继续使用保守口径：AI 可选、默认手动、需要配置模型；收集箱、外部导入、快照和打卡桥分别注明订阅/文件、assets、双插件和协议前提。
- 真实证据未回填前，不写“全平台已验证”或“自动同步”；GitHub workflow、单元测试和隔离 E2E 不替代真实宿主、真实模型和外部服务验收。
