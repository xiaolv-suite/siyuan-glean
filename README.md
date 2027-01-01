<div align="center">

<img src="icon.png" width="88" alt="小驴拾遗图标" />

# 小驴拾遗 · Lv Glean

**围绕思源剪藏，提供候选确认、稍后读、阅读管理、收件箱分拣与长文深度读库中枢**

100% 数据主权 · 结构化阅读生命周期 · 视线同焦注记 · 划词金句海报 · 学术文献著录

**当前版本：v2027.1.0** ｜ [📖 官网文档](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) ｜ [English Documentation](README.en-US.md) ｜ [更新日志](CHANGELOG.md)

[![Quality gates](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/ci.yml/badge.svg)](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/ci.yml)
[![思源笔记](https://img.shields.io/badge/思源笔记-%3E%3D%203.8.4-brightgreen.svg)](https://b3log.org/siyuan)
[![Docs](https://img.shields.io/badge/官网文档-docs.68298100.xyz-5e59cb)](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇)
[![Latest release](https://img.shields.io/github/v/release/xiaolv-suite/siyuan-glean?label=latest%20release)](https://github.com/xiaolv-suite/siyuan-glean/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

[📖 官网文档](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) · [⬇️ 下载安装](#-安装方式) · [🚀 快速上手](#-快速上手三步跑通第一个场景) · [🖥️ 面板指南](#-各面板用途与界面指南) · [⚙️ 设置参考](#-设置项全参考分类选项默认值业务影响) · [⌨️ 快捷键](#-全键盘极速工作流与快捷键一览) · [🔒 隐私说明](#-数据存放生命周期与本地优先隐私说明)

🔌 [小驴生态 MCP 接入与统一规范指南](https://github.com/xiaolv-suite/xiaolv-ecosystem-workspace/blob/master/docs/MCP-GUIDE.md)

<br/>

<img src="preview.png" alt="小驴拾遗实机界面预览" width="880" />

</div>

---

## 📝 最近更新｜2027.1.0 统一大版本：O6 SQL 清零 + 宿主只读/有界日志四原语接入 + kit #99/#100/#102 同步

**v2027.1.0（2027-01-01）**

> 本版为 2027.1.0 统一发版之拾遗仓：O6 SQL 无 LIMIT 9 处清零并纳入根仓 O6 默认 strict；四原语首批接入（宿主只读判断统一 `isHostReadOnly(window)`，ai-log / 诊断环 / 备份轮转 / inbox 回收槽接 `trimBoundedLogEntries`）；同步根仓 kit #99/#100 四原语加固 + B8 bridge fail-closed 与 kit #102 host-readonly 收口投影；同步 `!important` 基线 6,697/138。不改用户原始 Markdown、预算阈值；tracked `package.zip.sha256` 保持 v2026.12.75 Release 值。

- **O6 SQL 无 LIMIT 清零（PR #132）**：`av.ts`、`client.ts`、`dead-link-audit-service.ts`、`enrich-service.ts`、`excerpt-service.ts`、`highlights.ts`、`library-paged-reader.ts`、`lifecycle-service.ts` 等 9 处改分片/分页 ≤64 或显式 `LIMIT`，新增 `tests/o6-sql-limit-202710.test.mjs`；根仓 O6 门禁默认 strict，8 仓实跑 0 命中。
- **四原语首批接入（PR #134）**：`clip-store.ts` 与 `ReaderTab.svelte` 宿主只读检查改 `isHostReadOnly(window)`（保留文档 IAL / Protyle disabled 语义）；`enrich-service.ts` ai-log（50 条）、`diagnostic-ring.ts`（capacity 1..200）、`backup-service.ts`（每日备份 7 份轮转）、`inbox-recovery.ts`（50 槽保护当前保存项）接 `trimBoundedLogEntries`。
- **kit 投影同步（PR #132 / #133）**：同步 `lv-boundary-schema`/`lv-bounded-log`/`lv-host-readonly`/`lv-window-bus`、B8 `ecosystem-bridge-kit` unknown fail-closed 与 `lv-ai-router`/`lv-secret-host` host-readonly 收口投影；`.lv-kit.lock.json` 刷新（generated=54 不变）。
- **红线基线（PR #131）**：`scripts/important-baseline.json` 同步 `!important` 6,697/138。
- **生态同发版（2027.1.0）**：SQL 无 LIMIT 清零 + O6 默认 strict、B8 unknown fail-closed、四原语加固与 8 仓首批接入、雷切 JS→TS 70/70、T-W4-07 PR4 共享契约 fixture 与 speed 首仓接入、`!important` 6,697/138、lv-cards kernel timeout 清理。
- **实测体积与验证**：`dist/index.js` 784,913 raw / 260,064 gzip；`dist/index.css` 569,422 B；`dist/kernel.js` 37,442 B；`dist/plugin.json` 3,597 B（version 2027.1.0）；`package.zip` 2,234,635 B / SHA-256 `b8672ef910c8f52c6cfef1387a859f487a64cb37961539cbc6875bbad0098817`（本地 Windows TZ=UTC 快照；最终大小与 SHA-256 以 `v2027.1.0` tag CI Release 实际资产为准，tracked `package.zip.sha256` 保持 v2026.12.75 Release 值）；chunk-budget 33 文件 PASS（raw 3,518,566 / gzip 901,602）；`pnpm check`、全量 `pnpm test`、`build`、`check:bundle`、`check:release`、`repro:audit`、`test:ui`（axe 0 critical/serious）、`check-redlines`、`bazaar-release-preflight` 与 `bazaar-check` 见 `docs/CURRENT-STATUS.md`。

<details>
<summary>📜 历史版本更新日志摘要（点击展开 / 收起）</summary>

- **v2026.12.75（2027-01-01）**：Stage B sync-kit（kit #94）共享底座投影与 lock 同步（PR #128），无业务源码改动。

- **v2026.12.74（2027-01-01）**：WP2 共享 kit 收尾——lv-ui 浅色 muted 对比度 `#26262ea3 → #26262eb0`、notice-kit 7 处小字号统一 12px 与 Stage B sync-kit（PR #125）。

- **v2026.12.72（2027-01-01）**：共享原语全收口、39 处无 key `{#each}` 清零、WP2 热区与确定性审计。

- **v2026.12.71（2026-12-31）**：P3 公共底座同步与 12.71 Stage B 同步。

- **v2026.12.70（2026-12-31）**：daily 分包、sharedSlots 三轮去重与 12.70 Stage B 同步。

- **v2026.12.69（2026-12-31）**：主包路径 C 瘦身与 12.69 Stage B 同步。

- **v2026.12.68（2026-12-31）**：分包导出去全局泄漏、Doctor 结果卡片对比度与 Stage B 同步。

- **v2026.12.67（2026-12-31）**：设置台无障碍、真实版本注入与微核注入去重。
- **v2026.12.66（2026-12-30）**：无障碍门禁、微核接入与 Stage B 同步。
- **v2026.12.65（2026-12-30）**：README MCP 指南互链、只读死链体检、Playwright UI Regression 与 Stage B 同步。
- **v2026.12.64（2026-12-30）**：Wave 4 移动端 44px 精调、分包命名空间与 Stage B 同步。
- **v2026.12.62（2026-12-30）**：Wave 4 lv-doctor 脱敏诊断闭环、Stage B 新底座与依赖收敛。
- **v2026.12.61（2026-12-30）**：Wave 3 共享底座同步、确定性打包与拾遗拆巨石。
- **v2026.12.60（2026-12-29）**：剪藏 URL 查重改为单次 SQL 联查 `blocks`+`attributes` 与规范/微信倒排索引 O(1) 查重；迁移文案去裸 “dry-run”、DockPanel 英文界面残中清零；同步 Wave 2 Stage B 共享 lv-kit（36 项 lock、6 个新 core 原语）与 CI/元数据切片。
- **v2026.12.57（2026-12-29）**：诊断环/导入临时进度迁出 `petal/` 同步盘（localStorage ≤50KB + 独立 IndexedDB LRU，同步盘写入归零）；共享 Svelte 运行时桥懒分包与 Svelte 5.63、CSS 预算解死锁；Wave 1b 共享 lv-kit/`check-redlines.mjs`/CI 对齐。
- **v2026.12.56（2026-12-29）**：P0-3 剪藏模板元数据头不误计正文、URL 成对括号/`%28/%29` 百分号编码来源证据、`stripMarkdown` 保留代码并剥离 HTML 标签/属性文本。
- **v2026.12.54（2026-12-28）**：设置页全局搜索、SiYuan 1.3.0 适配与依赖维护——设置页头部搜索支持 `/` 或 `Ctrl/Cmd+K` 聚焦、8 分类 43 个主设置项键盘导航与约 1.8s 高亮（只读、不写设置）；`openTab()` 可空返回守卫（阅读页签失败回退原文档、工作台返回 null 并提示）；升级 5 项 minor/patch devDependencies，Svelte 升级暂缓留 OPEN；修正过期状态指针；不改用户原始 Markdown、预算 JSON 与测试基线。
- **v2026.12.53（2026-12-28）**：阅读器正文两端对齐与阅读列宽自由拉伸（热修）——仅阅读模式正文段落启用两端对齐，标题/引用/列表/代码块/表格与编辑模式不受影响；纸面左右拖拽手柄与外观面板自由宽度滑块（640–1600px）、px 读数、恢复默认并持久化，移动端保持全宽隐藏手柄与滑块；不改用户原始 Markdown、预算 JSON 与测试基线。
- **v2026.12.52（2026-12-28）**：高亮/划线直转原位属性闪卡（G-07）与维护收口——闪卡已安装且来源文档/块合法时直转原位属性闪卡（免建独立卡片文档），保留未装闪卡与来源变化降级；清理 CURRENT-STATUS 过期遗留指针并升级 GitHub Actions 依赖组 6 项；不改用户原始 Markdown、预算 JSON 与测试基线。
- **v2026.12.51（2026-12-28）**：移动端/粗指针自动聚焦守卫与阅读条/搜索/顶栏间距精修，A3 审计返修与全局 CSS 瘦身并将分包 CSS 纳管只读预算门禁，同步 lv-kernel-mcp 与 lv-kit 加固；不改用户原始 Markdown、预算 JSON 与共享 kit。
- **v2026.12.50（2026-12-27）**：裸中文清零（20→0）、移动端大纲复制按钮 44×44 真实触控热区，并新增只读内核 MCP 能力 `lv_glean`（`stats` / `list_inbox` / `search_items` / `get_item`，思源 3.9.1 隔离 `/mcp` E2E 60/60 通过）；不改用户原始 Markdown、预算 JSON 与共享 kit。
- **v2026.12.48（2026-12-27）**：UI 现代化试点（级联等价去重、暖纸令牌化与裸琥珀收口、线性图标拆分与大纲热区、非外壳重模糊收敛）、移动端 390 实拍修复（设置开关/焦点环与阅读同步浮标）与共享 lv-kit T0 同步（document 实时 getDoc 瘦身、内核 MCP 封装）；不改用户原始 Markdown、预算 JSON 与共享 kit。
- **v2026.12.43（2026-12-25）**：第一波核心流程打磨之拾遗仓——阅读/编辑模式切换防重入与取消令牌、抓取兜底粘贴全文与待核查导出/批量重试、长文截断提示与剪藏同步队列兜底；不改用户原始 Markdown、预算 JSON 与共享 kit。
- **v2026.12.42（2026-12-25）**：维护补丁（8 仓统一版本同步，无功能改动）；仅升级版本字段与发布文档，不改用户 Markdown 与预算数值。
- **v2026.12.41（2026-12-25）**：拾遗 2.0 与可靠性根因修复——暖纸阅读主题浅/深、阅读工具栏自动收放与动态高度、崩溃面包屑诊断环（跨 chunk 单例/有界 60 条/脱敏/导出清空/error 立即落盘）、统一候选对象键序根治周期索引全量重写；不改用户 Markdown、预算 JSON 与共享 kit。
- **v2026.12.40（2026-12-24）**：阅读页现代化、索引写合并与移动端适配——桌面/移动四档排版与外观 pill/更多菜单 roving/焦点归还与 Alt 拦截、统计热力流体可读横滚与切年 roving/闰年 54 列、索引未变跳过与同 tick 写合并、读完合并属性/索引写、备份差异卡片与 AI 批量容器查询紧凑布局及复核修复；不涉及共享底座代码变更，不改用户 Markdown、预算 JSON 与共享 kit。
- **v2026.12.39（2026-12-24）**：摘录卡键盘安全、暗色对比度与防丢稿体验——摘录卡整卡不再劫持键盘、暗色待读/改天文字对比度提升至 AA、伴生栏一级直达 AI 伴读与五阶分层、批注/闪卡/作者编辑脏稿关闭三选一并拦截外层 X/遮罩/Esc；不涉及共享底座代码变更，不改用户 Markdown、预算 JSON 与共享 kit。
- **v2026.12.38（2026-12-24）**：伴生栏切文保持、待复核防误删与复制反馈——切换文章保持伴生栏选择并对 fold 页签自动刷新折叠节点，待复核移除二次确认与 8 秒撤销恢复，复制摘录失败给出真实错误提示；不涉及共享底座代码变更，不改用户 Markdown、预算 JSON 与共享 kit。
- **v2026.12.37（2026-12-23）**：共享底座 AI 安全加固、legacy 清零与发布工作流收口——显式/共享 API Key 一律过已授权 source 白名单、错误脱敏、AI 等待浮层每实例唯一 id/只清自身栈层并支持初始焦点与焦点陷阱恢复；8 个 legacy 分包全部由 TypeScript 重建清零（`legacyPatches: []`），`lv-kit-compass` 对齐 B-02 只隐藏不代点并修复 C-08 51 处多余右括号，`lv-kit-capture` 补 title/data-doc-id 转义与上传扩展名白名单；8 仓 `release.yml` 切换 `reusable-plugin-release` 模板并完成 dry-run 演练；不改用户 Markdown、预算 JSON 与共享 kit。
- **v2026.12.36（2026-12-22）**：共享底座批次 0 安全热修与发布门禁修复——vault 跨年联合备份/坏行隔离 quarantine/fail-closed、reconcile 空壳分批核验与 SQL fail-closed、块助手 3.9 加密本写入 fail-closed/只读/保留属性/排版回滚、AI 官方 ID 白名单/缓存源隔离/secret 写入 fail-closed/Tier2 allowedHosts/URL 私网重定向路径校验/公共池 expectedOrigin 外发绑定、原生/第三方 `#message` snackbar 保留显示并由通知中心静默归档、release-gate files-schema 预算口径；不改用户 Markdown、预算 JSON 与共享 kit。
- **v2026.12.34（2026-12-21）**：可访问性与样式卫生收口——WP2 对比度 5 项达 AA 4.5（teal 品牌与微信生态绿/状态文本收敛）、reduced-motion 统一与 `transition: all` 清理、移除死 token `--glean-gm-faint`、待复核标题改用 `--glean-ink-2` 回退；不改用户 Markdown、预算 JSON 与共享 kit；`pnpm check`/全量 `pnpm test`（2181 tests）/`pnpm build`/`check:bundle`/`check:chunks`/`check:release` 全绿。
- **v2026.12.33.1（2026-12-21）**：单仓版本：鲸鱼快速批注 v3.1.0 深度适配——已安装、激活/试用有效、非版本阻断且具备 `handleAddComment` 才走鲸鱼，否则无感降级并提示内置批注；读态主批注单一 🐋 路由并恢复锚点；公开方法优先、3 处无公开 API 写回保留受控 IAL/块降级；真实思源 3.9.0 Electron 验收 22 项通过。
- **v2026.12.33（2026-12-20）**：移动端空间与密度规范 v1 第二批：顶栏 53→48px、筛选摘要 46→40px、筛选触发器 34px 视觉 + 44px 真热区、卡片 109px、首屏可见 3→5 张、底部三按钮同行；320px 与 130% 字号无横溢。
- **v2026.12.32（2026-12-20）**：KIT P1 与补充批（KIT-09/10/11/04/05）：流式 reader 释放与仅 404/405 回退、router/gate/ui-prefs 显式 owner 生命周期、notice 监听随 owner 启停、snackbar/外部弹窗收拢；共享套件外置与回归对齐。
- **v2026.12.28（2026-12-18）**：同步共享 K-01/K-02：通知套件零行为瘦身、罗盘 `lv-kit-capture.js` 懒分包、备份/恢复族并入 `lv-kit-vault.js`；发布白名单与 `dock-panel`/`highlight-view` 文案等量置换回到预算内。
- **v2026.12.22（2026-12-17）**：GL-B1 移动端触控 ≥44px；GL-B2 阅读清单空态主 CTA 直达待分拣确认；GL-B3 桌面工具栏排序图标修复；GL-B5 预览 mock 与 9 视图零错误。
- **v2026.12.21（2026-12-17）**：共享底座同步（确认框键盘安全、待办诚实口径、通知/搜索/设置/恢复/AI/块助手/治理门禁）；拾遗同步 churn 修复（备份排程、稳定导出排序、偏好等值短路、每日备份清理孤儿并 compact 落盘）与手机首页 UI 修复。
- **v2026.12.19（2026-12-16）**：桌面默认直达拾遗阅读器（`reader.nativeTab` 默认 `false`）；`DockPanel` 移入懒分包使主包 gzip 277,604→197,493 B；剪藏冲突返回 `conflict`/`already`；同步罗盘 D4。
- **v2026.12.18（2026-12-15）**：SY2 读库 AV 分页完整性自证；SY3 原位制卡中断续做与 V2 源块复用；SY4 大库 200 行分批与返回定位；GH2 发布溯源、GH6 3.8 降级提示与 lv-kit 同步。
- **v2026.12.17.1（2026-12-14）**：SY1 剪藏建文超时数据安全：创建前预生成 `requestId` 并持久化，超时只认本次凭证，同名旧文零写零删；删除前自证、旧队列转待确认、四入口隔离、正文完整回读校验。
- **v2026.12.17（2026-12-17）**：统一稳定版：EN-wire 接线、读库 AV 分页 >50 截断根治、加密本与数据安全、ReaderTab 移入 `reader-dialogs` 分包（-255,959 B）、OPT-11a 移动交互与 OPT-11b i18n 兼容。
- **v2026.12.14（2026-12-11）**：Wave 1：主包降至 1,134,280 B、新增 `reader-dialogs` 与 `workbench-preview` 分包、3.9 闪卡 V2 真接线、共享加密守卫委托、Host `$state.raw`。
- **v2026.12.13（2026-12-11）**：八仓统一版本号，本仓无业务行为变化，承接上一版并同步文档与变更日志。
- **v2026.12.12（2026-12-11）**：所有写入路径纳入加密本准入、导入进度返回真实原因、第 5 级“离线规则草稿”标注、阅读锚点排除加密本、数据契约 D-0426 与 lv-kit 路由协议 v2。
- **v2026.12.3 ~ v2026.12.0（2026-12-02 ~ 12-01）**：跨版本混载样式隔离与罗盘自愈；Wave 1B 写月分片、`clip-sync-queue` 恢复、读库正文问答与 `doc#59` 通知；Wave 1A 不可伪造桥凭据/跨窗安全；安全止血、日记 fail-closed 与严格闭库。
- **v2026.11.1（2026-11-30）**：v4.1 统一日历版：AI 记账异常隔离、标签 SQL/按需开库/断点防抖修复与原位属性闪卡。
- **v1.4.18（2026-11-30）**：v4.0.1 底座开关磁盘持久化、块助手「超级块制卡」与待分拣列表上下结构精修。
- **v1.4.17（2026-11-30）**：v4.0 主包净瘦身 431.0 KB（12 路确定性 IIFE 分包）、读库级有据本地问答与底座升级。
- **v1.4.16（2026-11-30）**：v3.1 跨插件闭环、图标合规、AI 路由统一、块助手方案 B 与安卓真机/桌面窄分栏修复。
- **v1.4.15（2026-11-29）**：参考归档零负债模型、只读阅读态 TTS 与回顶、移动底栏避让、原生 `memo` 保护与 v210 三轮清理。
- **v1.4.14（2026-11-28）**：v200 底座瘦身、原生罗盘图标、跨机容灾、AI 隐私闸门与 R9 深度修复。
- **v1.4.13（2026-11-27）**：石墨雾灰 4 入口导航与阅读/摘录重塑、安全移出读库（不删正文）、走查盲区清零与零 Protyle DOM 残留治理。
- **v1.4.12（2026-11-26）**：全生态大重构里程碑：预览态划词摘录与 Ghostreader、15 处 `.lv-ai-thinking` 等待卡、四级折叠日记区、三大共享中枢与 60fps 性能重构。
- **v1.4.11 ~ v1.4.5（2026-11-23 ~ 11-04）**：轮转备份延后与索引代际守卫；思源 3.8.10+ 原生文档树菜单/专注模式折叠停靠栏、标签别名 Esc；顶栏右键菜单与层级治理；手机端双入口/全屏面板/五态快捷条闭环。

> 📌 完整历史记录见 [CHANGELOG.md](CHANGELOG.md)。

</details>

![实机演示](assets/demo-siyuan-glean.webp)

> 📺 查看完整交互教程与高清视频演示：[小驴拾遗官网文档中心](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) · [全生态联动指南](https://docs.68298100.xyz/40-插件联动指南)

---

## 🐴 小驴思源全家桶生态矩阵与交流

本插件为「小驴思源生态」8 大官方集市插件之一。所有插件共享小驴罗盘（顶栏常驻中枢）、全域穿透搜索与统一备份恢复：

| 插件名称 | 核心用途 | 官方集市 / 仓库 |
| :--- | :--- | :--- |
| **小驴打卡** | 本地优先习惯打卡、日程提醒与多维人生热力图工作台 | [`siyuan-checkin`](https://github.com/xiaolv-suite/siyuan-checkin) |
| **小驴管家** | 一物一档家庭档案、证照保单到期预警与 LifeLog 流水协同 | [`siyuan-home`](https://github.com/xiaolv-suite/siyuan-home) |
| **小驴人脉** | 一人一文档人际管理、离线人脉地图与会前破冰速览 | [`siyuan-contacts`](https://github.com/xiaolv-suite/siyuan-contacts) |
| **小驴拾遗** | 剪藏文章深度消化、读库正文有据问答与 4 大学术著录 | [`siyuan-glean`](https://github.com/xiaolv-suite/siyuan-glean) |
| **小驴闪卡** | 原生 FSRS 算法调度、SiYuan 3.9 V2 双轨兼容与全场景极速制卡 | [`siyuan-lv-cards`](https://github.com/xiaolv-suite/siyuan-lv-cards) |
| **小驴考试** | 全真模拟考场环境、错题靶向归因复训与 A4 双栏印卷 | [`siyuan-exam`](https://github.com/xiaolv-suite/siyuan-exam) |
| **小驴常用** | 思源原生块级常用语、动态变量模板、片段嵌套与安全剪贴板历史 | [`xiaolv-common`](https://github.com/xiaolv-suite/xiaolv-common) |
| **小驴雷切** | 极速页签切换、连续切片暂存栈、片段实验室与智能悬浮球 | [`siyuan-speed-switch`](https://github.com/xiaolv-suite/siyuan-speed-switch) |

💬 **官方交流与需求反馈 QQ 群**：**871707735**（开发者实时在线，欢迎反馈问题、交流使用体验与提交新功能构想）。

---

## 🎯 插件定位与核心理念

小驴拾遗是思源笔记中**本地优先（Local-First）的稍后读（Read-it-Later）与长文深度消化中枢**，致力于终结“剪藏一时爽，收集即吃灰”的困境：

| 痛点场景 | 传统剪藏扩展 / 外部稍后读 App | 小驴拾遗解决方案 |
| :--- | :--- | :--- |
| **数据孤岛与服务停摆** | 剪藏到第三方商业服务器，排版失真、图片失效，更无法在笔记中双链串联 | **100% 数据主权**：基于思源原生文档属性（`custom-clip-*`），文章在本地笔记本内，卸载插件数据零损失 |
| **只存不读，死积如山** | 收集了几百篇文章却从未点开，收件箱越来越重导致心理负担爆棚 | **结构化 6 阶生命周期**：**待分拣/收件箱 (Inbox) ➔ 稍后读 (Later) ➔ 阅读中 (Reading) ➔ 参考备查 (Reference) / 已读 (Done) ➔ 归档 (Archived)** |
| **读完没有沉淀产出** | 读完全文随手划线，过几天全忘，无法形成自己的卡片或结构化知识 | **深度伴读沉淀闭环**：视线同焦边距注记、划词胶囊一键制作金句海报卡片、一键流转到小驴闪卡（FSRS制卡） |
| **学术引文繁琐不标准** | 引用论文或行业报告时，格式杂乱，手动抄写引文作者与日期极其耗时 | **四大国际文献著录**：一键生成国标 GB/T 7714、BibTeX、APA、MLA 9th 规范学术引文与块引用反链 |

---

## ✨ 核心能力体系

- **📚 读库工作台与正文有据问答（Library Workbench & Q&A）**：表格、看板、卡片三大视图与自适应调宽分面侧栏（180-420px）；内置**读库正文有据问答检索（`library-qa.ts`）**与 `clip-sync-queue` 跨窗收集箱异步同步恢复；支持空格多词逻辑与（AND）全文检索、导轨右键快捷菜单与全键盘二维流转。
- **📖 沉浸伴读与原位转闪卡（Companion Reader）**：三区平衡顶栏与 5 专一伴生 Tab；预览态划词胶囊支持一键「摘录为引述」、4 色高亮、批注、**Ghostreader 行内伴读**、选区翻译、金句卡片与**原位直转免侵入属性闪卡**；内置排版优化弹窗、禅意全屏（`F11`）、5 阶语义折叠阅读（`Alt+Z`）与语音朗读高亮跟踪。
- **🐴 小驴全家桶共享底座与生态联动**：接入**小驴罗盘与快捷动作坞**（20 项动作 / 3 套场景 / 短别名直触发 / 自定义工坊）、极简统一通知中心、`Alt+B` 块助手与 `lvAiGate` 隐私闸门；与小驴闪卡（划线/摘要一键制卡）、小驴人脉（作者档案识别）、小驴常用（一键沉淀常用语）及小驴打卡（阅读时长对账）全方位互通。
- **📱 移动端与全屏触控优化**：专为手机端打造的 100vw/100dvh 全屏阅读宿主，支持五态底部快捷条、Aa 排版滑块调节正文字号行距、手势下拉关闭与软键盘避让防误触。

---

## 📦 安装方式

1. **思源集市安装（推荐）**：打开思源笔记 `设置` → `集市` → `插件`，搜索 **「小驴拾遗」**（或 `siyuan-glean`），点击安装并启用；
2. **发行包手动安装**：
   - 从 [GitHub Releases](https://github.com/xiaolv-suite/siyuan-glean/releases/latest) 下载 `package.zip`；
   - 解压至思源工作空间的 `data/plugins/siyuan-glean` 目录；
   - 在思源笔记 `设置` → `插件` 中启用「小驴拾遗」。

---

## 🚀 快速上手：三步跑通第一个场景

1. **第一步：确认剪藏或将既有文章加入读库**：点击顶栏小驴罗盘中的「小驴拾遗」磁贴（或按 `Ctrl + Alt + G` / macOS `⌥⌘G`）打开读库，切换到「待分拣」，选择一篇你剪藏进思源的文章，点击卡片上的「加入读库」；
2. **第二步：沉浸伴读、划词批注与 Ghostreader**：进入伴读阅读器（点击「开始阅读 / 继续阅读」默认直达；也可在速览窗或原生阅读条点「在拾遗阅读器打开」；在设置开启「阅读时使用思源原生页签」后改走思源原生页签）。在预览态直接选中正文精彩段落，即可使用划词胶囊一键「摘录为引述」、4 色高亮、添加「批注」或唤起 **Ghostreader** 进行行内伴读问答；
3. **第三步：一键完成并沉淀知识**：读毕点击右上角「⋯ → ✓→ 已读并下一篇」，文章自动推进至已读并记入当日日记 `#### 🐴 小驴记录` 折叠区；点击「金句卡片」导出高清图片，或点击「转为闪卡」生成间隔复习卡片。

---

## 🖥️ 各面板用途与界面指南

| 面板名称 | 入口 / 唤起方式 | 核心定位与业务场景 |
| :--- | :--- | :--- |
| **待分拣 (Triage)** | 读库左侧栏「待分拣」 | 剪藏缓冲池：聚合候选剪藏与新收录文章（Inbox），核对来源 URL 并一键收入阅读清单、移入参考备查或移出读库。 |
| **阅读清单 (Reading List)** | 读库左侧栏「阅读清单」 | 核心阅读工作区：顶部子切换「全部待读 / 正在读 / 稍后读 / 已读」，支持列表与看板视图、全文检索、分面筛选与右侧速览窗格。 |
| **高亮摘录 (Highlights)** | 读库左侧栏「高亮摘录」 | 全库灵感聚合区：集中回看各篇文章的高亮划线与批注，支持按颜色与制卡状态筛选，一键导出读书笔记或转为闪卡。 |
| **参考·归档 (Reference & Archive)** | 读库左侧栏「参考·归档」 | 双态沉淀区：分为「参考备查」（纯收藏零未读催促）与「已归档」（知识封存），支持随时放回阅读清单。 |
| **已移出文档 (Unregistered Docs)** | 读库左侧栏底部「已移出文档」 | 安全撤回列表：记录主动移出拾遗管理但保留思源原文档的条目，支持一键恢复收录。 |
| **阅读统计与工具 (Stats & Tools)** | 读库左侧栏底部「阅读统计与工具」 | 个人认知数据与工具箱：整合「阅读统计」（365 天热力图、完读漏斗）与「每日拾遗建议」（今日轻读推荐、漫游盲盒、旧剪藏迁移、批量导入）。 |
| **伴读阅读器 (Companion Reader)** | 读库点「开始阅读 / 继续阅读」默认直达；速览窗 / 原生阅读条点「在拾遗阅读器打开」；设置开启「阅读时使用思源原生页签」后改走思源原生页签 | 沉浸阅读中枢：三区顶栏与可折叠伴生栏（本文摘录、目录、伴读与工具：属性与工具 / AI 伴读 / 五阶分层），支持划词胶囊与 Ghostreader。 |
| **漫游盲盒 (Roaming Drawer)** | 工作台菜单 / `Shift+B` / `B`（无光标） | 灵感偶遇器：按时间预算与标签随机漫游抽取一篇未读或参考旧文，打破信息茧房。 |

---

## ⚙️ 设置项全参考（分类/选项/默认值/业务影响）

| 分类 | 设置项名称 | 配置键 | 默认值 | 业务影响与推荐说明 |
| :--- | :--- | :--- | :---: | :--- |
| **工作区与存储** | 读库锚点笔记本 | `anchorNotebooks` | `[] (空)` | 仅扫描勾选笔记本中的剪藏来源证据，不污染其他私人笔记 |
| **每日拾遗** | 每日推荐篇数 | `resurface.dailyCount` | `3` | 每日在「今日拾遗」优先推荐的待读篇数（建议 3–5 篇） |
| **阅读体验** | 阅读时使用思源原生页签 | `reader.nativeTab` | `false` | 关闭（默认）时「开始阅读 / 继续阅读」在插件内嵌编辑器的拾遗阅读器页签中打开（左正文、右伴生栏，自动恢复断点）；开启后改用思源原生页签，仍可从「在拾遗阅读器打开」进入伴读页签；移动端始终原生 |
| **阅读体验** | 阅读器默认模式 | `reader.defaultMode` | `"read"` | `"read"` 为伴读预览态（支持划词摘录/Ghostreader），`"edit"` 为原生编辑态 |
| **AI 增强** | AI 富化模式 | `ai.enrichMode` | `"manual"` | 默认仅手动触发（`"off"` / `"manual"` / `"auto"`），严守零静默外发 |
| **AI 增强** | 伴读 AI / 本文选区问答 | `ai.readerAiEnabled` / `ai.articleQuestionEnabled` | `true` / `false` | 前者控制伴读页签的总结、翻译与 Ghostreader（默认开启，受 AI 通道与每日额度约束）；后者单独控制「本文问答」里针对选区的提问 |
| **AI 通道** | AI 服务通道 | `ai.channel` | `"siyuan"` | `"siyuan"` 直连思源内置 AI，`"custom"` 支持自定义 OpenAI 兼容接口（密钥存思源密钥库） |

---

## ⌨️ 全键盘极速工作流与快捷键一览

| 快捷键 | 功能描述 | 适用上下文 |
| :--- | :--- | :--- |
| `Ctrl + Alt + G` / `⌥⌘G` | 快速唤出 / 切换小驴拾遗读库工作台 | 思源全局任意界面 |
| `Ctrl + Alt + R` / `⌥⌘R` | 继续阅读最近打开或正在阅读的文章 | 思源全局任意界面 |
| `/` 或 `Ctrl + F` | 快速聚焦搜索框（工作台支持空格多词 AND 搜索，阅读器内为正文搜索） | 拾遗读库工作台 / 伴读阅读器 |
| `J` / `K` 或 `↑` / `↓` | 列表/看板移动键盘光标（阅读器内 `J`/`K` 为滚动正文） | 读库列表 / 伴读阅读器 |
| `P` / `1` ~ `5` | 轮转或直接设置当前聚焦文章优先级（`P1` ~ `P5`） | 读库列表（光标激活） |
| `M` | 读库列表中轮转 `1★~5★` 评分；伴读阅读器内将当前文章标记为已读 | 读库列表 / 伴读阅读器 |
| `D` | 将当前聚焦文章标记为已读 | 读库列表（光标激活） |
| `Alt + E` / `Alt + X` | `Alt + E` 切换读/写模式；`Alt + X` 将当前划词摘录到小驴闪卡 | 伴读阅读器内 |
| `Alt + P` | 轮转切换阅读主题（跟随思源 / 纸感 / 护眼） | 伴读阅读器内 |
| `Alt + Z` | 开启 / 关闭 5 阶语义大纲折叠阅读模式 | 伴读阅读器内 |
| `F11` | 进入 / 退出禅意全屏阅读模式（Zen Mode） | 伴读阅读器内 |
| `Esc` | 依次关闭正文搜索、Ghostreader、选区摘录、禅意模式或清空列表光标 | 全局浮层 / 读库 / 阅读器 |

---

## 🔒 数据存放、生命周期与本地优先隐私说明

- **本地存储位置**：`data/storage/petal/siyuan-glean/`
  - `settings.json`：工作区锚点、阅读器与 AI 通道偏好配置（绝不存放 API 密钥明文）；
  - `ui-prefs.json`：工作台视图、标签别名与移动端/桌面端阅读排版偏好；
  - `glean-index.json`：读库待读队列、归档状态、候选清单与阅读断点索引（可随时由文档属性重建）；
  - `daily-backup-index.json`：每日轮转快照索引；
  - `ai-usage.json` / `ai-batch.json`：AI 用量记录与批处理作业日志。
- **跨机容灾底座（`lvSnapshotVault`）**：已接入全生态共享容灾底座，按变更防抖压缩保存阅读队列、已制卡状态、断点进度与偏好至设备独占分片 `/data/storage/petal/xiaolv-suite/vault/devices/<deviceId>/`（`manifest.json` + `siyuan-glean.lvsnap.gz`，随思源工作空间同步带走；导出前自动剥离一切 API 密钥与令牌，并设有空库防覆盖保护）。
- **批注不另存索引**：边距注记与高亮批注本身是原生思源块，随文档保存，不存在 `annotations.json` 这类跨文档索引文件。
- **正文纯本地**：所有被拾遗管理文章均为思源原生文档，元数据通过标准块属性存储，绝不修改正文 Markdown，随工作空间自由备份。
- **AI 外发透明与隐私可控**：无任何遥测回传。AI 摘要、翻译与伴读默认仅在手动触发时运行，优先走思源内置 AI；仅在您显式配置外部接口或授权生态共享密钥时才会向对应服务发送请求，并可在小驴罗盘一键开启「仅允许思源本体 AI」或按插件收回共享密钥授权。

---

## ❓ 常见问题与故障排查 (FAQ)

- **Q1：拾遗会自动把我的所有笔记变成文章吗？**  
  **答：绝对不会。** 拾遗坚守“明确确认”原则：每篇文章都需用户点击「收录」或符合用户自定义的剪藏规则才会纳入管理，普通生活笔记绝不被污染。
- **Q2：如果以后停用或卸载拾遗插件，我的文章和批注会丢失吗？**  
  **答：完全不会丢失。** 文章本体始终是标准的思源笔记文档，划线与批注也是原生思源块。即使彻底删除插件，文档依然完好、内容零损失。
- **Q3：手机端打开文章后，工作台会挡在前面吗？**  
  **答：不会。** 当前版本已实现移动端全屏工作台优雅退场：点击具体文章后，工作台自动收起，底层笔记即刻呈现，无需手动二次关闭。

---

## 社区反馈与开发指南

请通过 [GitHub Issues](https://github.com/xiaolv-suite/siyuan-glean/issues/new/choose) 提交反馈，并附上思源版本、插件版本、前端类型和可复现步骤。截图或日志请先移除标题、正文、URL 和密钥等隐私内容。

- 完整开发与测试规范：阅读 [AGENTS.md](AGENTS.md) 与 [CONTRIBUTING.md](CONTRIBUTING.md)
- 能力边界与环境矩阵：参考 [docs/CAPABILITY-MATRIX.md](docs/CAPABILITY-MATRIX.md)
- 真实宿主与已知阻塞：参考 [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) 与 [docs/BLOCKERS.md](docs/BLOCKERS.md)
- 源码工程构建与交付：需要 Node.js `>=24` 和 pnpm，常用命令 `pnpm check`、`pnpm test`、`pnpm build`

---

## 许可证 (License)

[MIT](LICENSE)
