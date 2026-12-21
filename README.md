<div align="center">

<img src="icon.png" width="88" alt="小驴拾遗图标" />

# 小驴拾遗 · Lv Glean

**围绕思源剪藏，提供候选确认、稍后读、阅读管理、收件箱分拣与长文深度读库中枢**

100% 数据主权 · 结构化阅读生命周期 · 视线同焦注记 · 划词金句海报 · 学术文献著录

**当前版本：v2026.12.34** ｜ [📖 官网文档](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) ｜ [English Documentation](README.en-US.md) ｜ [更新日志](CHANGELOG.md)

[![Quality gates](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/ci.yml/badge.svg)](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/ci.yml)
[![思源笔记](https://img.shields.io/badge/思源笔记-%3E%3D%203.8.4-brightgreen.svg)](https://b3log.org/siyuan)
[![Docs](https://img.shields.io/badge/官网文档-docs.68298100.xyz-5e59cb)](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇)
[![Latest release](https://img.shields.io/github/v/release/xiaolv-suite/siyuan-glean?label=latest%20release)](https://github.com/xiaolv-suite/siyuan-glean/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

[📖 官网文档](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) · [⬇️ 下载安装](#-安装方式) · [🚀 快速上手](#-快速上手三步跑通第一个场景) · [🖥️ 面板指南](#-各面板用途与界面指南) · [⚙️ 设置参考](#-设置项全参考分类选项默认值业务影响) · [⌨️ 快捷键](#-全键盘极速工作流与快捷键一览) · [🔒 隐私说明](#-数据存放生命周期与本地优先隐私说明)

<br/>

<img src="preview.png" alt="小驴拾遗实机界面预览" width="880" />

</div>

---

## 📝 最近更新｜2026.12.34 可访问性与样式卫生收口：WP2 对比度 AA、reduced-motion 统一与死 token 清理

**v2026.12.34（2026-12-21）**

> 承接 `v2026.12.33.1`。本版聚焦可访问性与样式卫生：WP2 对比度 5 项达 AA 4.5、reduced-motion 统一关闭动画并保留 opacity 淡入、清理死 token `--glean-gm-faint`、待复核标题改用已定义 `--glean-ink-2`（保留回退）；不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`），不改共享 kit 与生态测试计数。

- **WP2 对比度 AA 4.5**：teal 品牌强调色 `#5B6AD0→#5564CE`；新增 `--glean-color-wechat-ink`（浅 `#0B7A3E` / 深 `#34D399`）替换微信生态绿文字；状态文本改用 `--glean-st-inbox-text` / `--glean-st-done-text` / `--glean-gm-muted`；新增 `tests/a11y-glean-styles.test.ts` 对比度矩阵并更新主题色测试。
- **reduced-motion 统一**：`prefers-reduced-motion` 统一 `animation: none !important` 并保留 `opacity` 淡入，`transition: all` 清理为显式属性过渡；`tests/accessibility.test.ts` 守卫。
- **死 token 与标题回退**：移除零引用 `--glean-gm-faint`；待复核标题改用 `--glean-ink-2` 并保留 `var(--glean-ink-1, var(--glean-ink-2))` 回退。
- **验证**：`pnpm check`、全量 `pnpm test`（2181 tests / 2180 pass / 0 fail / 1 skipped）、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 全绿，未调预算 JSON；本地构建实测值在 build commit 回填，结果见 `docs/CURRENT-STATUS.md` / `docs/RELEASE-CANDIDATE.md`。

## 📝 上一版｜2026.12.33.1 鲸鱼批注 v3.1.0 深度适配：可用性门禁、主批注路由与写回收敛

**v2026.12.33.1（2026-12-21）**

> 承接 `v2026.12.33` 的单仓小版本（仅小驴拾遗，其它 7 仓保持 `2026.12.33`）。本版把鲸鱼快速批注（HaoCeans/siyuan-comment v3.1.0）的集成推进到「可用才走鲸鱼、不可用无感降级」：不改用户原始 Markdown，不改预算数值（未改 `chunk-budget.json`/`bundle-budget.json`），不改共享 kit 与生态测试计数。

- **可用性门禁与降级提示**：已安装 + `isActivated()` 激活/试用 + 非版本阻断 + 具备 `handleAddComment` 才视为可用；未装/未激活/版本阻断/异常时 🐋 批注、AI 解释、滑动批注、边距注记与编辑入口全部关闭且不抛错；未激活时伴生栏提示「鲸鱼快速批注未激活或与当前思源版本不兼容，已使用小驴拾遗内置批注」，原生批注照常可用。
- **阅读态主批注按可用性路由**：鲸鱼可用时选择条只显示**单个「🐋 批注」**（不再与原生批注并存），原生入口隐藏；不可用时走拾遗原生「批注」输入与保存。读态点 🐋 批注按路由切编辑并恢复阅读锚点（v3.1.0 限制，定位失败有提示不死循环）。
- **写回收敛与数据安全**：标签/追记/删追记/打开鲸鱼编辑器优先用公开方法（`setCommentTag`/`addReply`/`deleteReply`/`openCommentEditorForBlock` 等），仅 3 处无公开 API 的写回保留受控 IAL/删块降级；颜色映射统一（default/cyan/红→pink）；孤儿「原文档已删」在边距注记与伴生栏提示；`AnnotationEditorDialog` 改回调注入并传齐两处父组件。
- **已知边界**：读态点鲸鱼仍需切编辑并恢复锚点；3 处无公开 API 写回为受控降级；group 批注删除仅目标块；历史拾遗批注不进鲸鱼侧栏；本版不含 3.9.0「编辑→阅读」崩溃防御性加固（重启后未再复现，候选评估留后续）；验收只验证路由切编辑+锚点可见+`handleAddComment` 被调用（该 Promise 在完成批注编辑前保持 pending）。
- **验证**：`pnpm check`、全量 `pnpm test`（单元 2175 + 生态 81）、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release` 全绿，未调预算 JSON；真实思源 3.9.0 Electron 自动实机验收 `glean-whale` 场景 PASS（未装原生批注可用、未激活降级、试用/激活单一 🐋 批注、编辑↔阅读 3 轮无崩溃，22 项检查/7 图），结果见 `docs/CURRENT-STATUS.md` 与 `docs/RELEASE-CANDIDATE.md`。

## 📝 上一版｜2026.12.33 移动端空间与密度规范 v1 第二批：顶栏/筛选/卡片收紧与 44px 真热区

**v2026.12.33（2026-12-20）**

> 承接 `v2026.12.32`。本版落地小驴拾遗移动端空间与密度规范 v1 第二批：待分拣/阅读库顶栏 53→48px、筛选摘要 46→40px、筛选触发器视觉 34px 配真实 44px 热区，卡片 126.4/147.1→109px、首屏可见 3→5 张、底部三按钮同行不换行；修复 320px 与 130% 字号横溢，深浅主题回归通过，桌面 1440×900 像素一致；新增规则只进入按需分包 `dist/chunks/dock-panel.css`（+4,484 B，未入 chunk-budget.json），不改用户 Markdown，不改预算数值。

- **卡片与顶栏密度**：移动端顶栏 48px、筛选摘要 40px、筛选触发器/底部按钮视觉 34px、卡片 109px、标题两行 44px 截断；390 首屏可见卡片 3→5 张，浅色/深色/阅读库三视图一致。
- **44px 命中与窄屏**：触发器、底部三按钮与列表更多按钮以真实 `::after` 维持 44px 热区，390×844 命中矩阵 20 控件 × 9 点 bad=0；320px 与 130% 字号无横向溢出；桌面 1440×900 截图 Before/After 字节一致。
- **门禁与验证**：新增 `tests/topic151-mobile-density.test.ts`；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## 📝 上一版｜2026.12.32 共享层生命周期与安全收口：KIT P1 + KIT-09/10/11/04/05

**v2026.12.32（2026-12-20）**

> 承接 `v2026.12.31`。本版完成 KIT P1 共享层与 CI 收口，并纳入补充批 KIT-09/10/11/04/05：流式 reader 释放与仅 404/405 回退、router/gate/ui-prefs 显式 owner 生命周期、notice 监听随 owner 启停、snackbar 先投递后隐藏、外部弹窗收拢默认关闭且只隐藏不代点；拾遗同步完成共享套件分包外置与回归；不改用户 Markdown，不改预算数值。

- **KIT P1 共享底座**：KIT-01 顶栏收敛与最后 owner 恢复；KIT-06 AI 路由策略拒绝降级不中断；KIT-13 bridge 重入防护与 caller-proof；KIT-07/08 统一 secret-host 单写入口、gate 默认拒绝、router/notice 接入与 12px 对齐。
- **KIT-09/10/11 生命周期**：流式 reader 在 finally cancel/releaseLock 且仅 404/405 回退；router/gate/ui-prefs 显式 install 与最后 owner 恢复全局/跨 bundle 兼容；notice 监听与副作用随 owner 清理并可重载。
- **KIT-04/05 安全收口**：原生 snackbar 先投递后仅在替代可见时隐藏；外部弹窗收拢默认关闭、显式开启，压缩块删除自动 `.click()` 代点并保留可恢复隐藏。
- **拾遗分包与回归**：共享套件外置到主入口全局，r9 `hasSecret` 语义与 bridge stub 对齐 KIT-10 多导入；`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## 📝 上一版｜2026.12.28 共享底座 K-01/K-02 分包同步与发布门禁白名单对齐
**v2026.12.28（2026-12-18）**

> 承接 `v2026.12.22`。本版不新增功能：同步共享 lv-kit 的 K-01 通知套件零行为瘦身与 K-02 罗盘 `lv-kit-capture.js` 懒分包（备份/恢复族并入 `lv-kit-vault.js`），发布门禁白名单同步登记新分包；等量置换日志文案使 `dock-panel`/`highlight-view` 分包回到预算内；不改用户 Markdown，不改预算基线。

- **共享底座（K-01/K-02）**：`lv-notice-kit` 零行为瘦身；罗盘拆出 `lv-kit-capture.js` 懒分包、备份/恢复族并入 `lv-kit-vault.js`；`publish.resources` 与 `scripts/check-release.mjs` 白名单同步登记。
- **分包预算守卫**：等量置换 `dock-panel`/`highlight-view` 日志文案，回到 gzip/raw 预算内，无行为变化。
- **验证**：`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## 📝 上一版｜2026.12.22 移动触控与空态收口、阅读清单主 CTA 与预览夹具修复

**v2026.12.22（2026-12-17）**

> 承接 `v2026.12.21`。本版聚焦拾遗移动端触控/空态收口与预览夹具测试债修复（GL-B1/B2/B3/B5）：移动空态、设置 8 tabs、恢复默认/隐藏提示等关键目标 ≥44px；阅读清单空态有待分拣时主 CTA 直去待分拣确认；桌面工具栏排序图标修复；`scripts/visual` 预览 mock 过期修复；不改用户 Markdown，不增主包与分包预算。

- **GL-B1 触控 ≥44px**：移动空态引导按钮、设置 8 个 tab、底部恢复默认/取消/保存、查看完整引导、隐藏提示统一 44px 高；390 实测空态按钮 44、8 tabs 44、底栏 3 键 44、隐藏提示 68×44，无横向溢出。
- **GL-B2 阅读清单空态主 CTA**：`triageCount>0`（inbox + 候选）时桌面/移动空态主按钮显示「去待分拣确认 N 篇」并 `openBucket("triage")`，无待分拣回退「查看使用引导」；新增中英 `library.triage`。
- **GL-B3 桌面工具栏空白排序按钮**：根因是预览脚本从注释提取到空 SVG symbol；改为从 `src/bootstrap/icons.ts` 提取完整 symbol，1440 桌面阅读清单升/降序箭头现正常渲染。
- **GL-B5 预览 mock 修复**：补齐 `Menu` 导出、更新 `initialView` 传参、中间件从 `dist/chunks` 提供懒分包、注入 `__lvSiyuan/__lvGleanNoticeKit` 与 data favicon；9 个预览视图 0 pageerror / 0 console.error / 0 HTTP≥400。
- **验证**：`pnpm check`、`pnpm test`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release` 结果见发版记录。

## 📝 上一版｜2026.12.21 共享底座同步：确认框键盘安全、通知/搜索/设置/恢复/AI 诚实文案与块助手修复

**v2026.12.21（2026-12-17）**

> 承接 `v2026.12.19`。本版含共享 lv-kit 底座同步（P0 确认框键盘安全与「完成全部今日待办」诚实口径/回执；通知/搜索/速记/设置 9 分区/恢复校验与结果面板/AI 诚实文案与清除 Key；块助手多候选与冲突处理/Alt+B 改绑；治理门禁与全产物基线），同时包含拾遗同步 churn 修复（sync-end/onDataChanged 不排 vault 备份、导出移除易变 exportedAt 并稳定排序、UI 偏好等值不写盘、每日备份按实际目录清理孤儿并 compact 落盘）与手机首页 UI 修复（分段筛选单行横滑、底栏 16px 安全区，CSS 预算净降）；不改用户 Markdown。

- **确认框键盘安全（P0）**：危险确认初始焦点落在「取消」，焦点在取消/关闭/弹窗外按 Enter 不确认，Esc 仍取消。
- **「完成全部今日待办」诚实口径/回执**：不拿含补卡机会的徽标数冒充将完成数，0 待办不提供继续执行；成功带真实打开打卡入口，失败给错误回执，不承诺批量撤销。
- **通知/搜索/速记/设置/恢复**：通知来源筛选与清空已读（保留未读）、动作按钮字号/触控达标；搜索接力可点并恢复查询词；速记入口改名分流保留旧别名；设置中心 9 分区与移动端去重；恢复校验 M-23 修复、导出失败清单入口与恢复结果面板。
- **AI 与块助手与治理**：AI 诚实说明 Key 存储/清除 Key、公开池掩码范围与自配通道脱敏边界；块助手联系人多候选/冲突状态分派、AI 伴读去拾遗与 Alt+B 改绑让位原生反链；release-gate 真话修复、真实 dist-chunk 冒烟、全产物基线与 artifact-meta 校验。

- **拾遗同步 churn 修复**：`onSyncEnd`/`onDataChanged` 刷新不排 vault 备份，真实写入仍排程；vault 导出移除易变 `exportedAt` 并排序 `cardedBlockIds`/`highlightIndex`/`readingPositions`；`saveUiPrefs`/视图偏好等值短路（`saveIndex` 保持原行为）；每日自动备份按实际目录枚举保留最新 7 份并清孤儿（含索引外旧文件）、以 compact JSON 落盘（跨设备同名后缀按派工暂缓，未做）。
- **拾遗手机首页 UI 修复**：移动分段筛选条作用域内单行 `nowrap` + 可横滑（360/390 四项不换行）；移动底栏与 panel 底部间距加 `max(..., 16px)` 安全区下限并同步 max-height；清理重复 CSS 后同管线估算 raw -546 B / gzip -43 B。
- **验证**：`pnpm check`（0 error / 0 warning）、`pnpm build`、`pnpm check:bundle`（主包与 16 个分包/样式全 PASS）、`pnpm check:release`、`pnpm test` 均通过；本地产物字节与 SHA-256 见 `CHANGELOG.md` 与 `docs/CURRENT-STATUS.md`（正式发行哈希以 tag CI 重构建为准）。

## 📝 上一版｜2026.12.19 桌面直达阅读器、主包瘦身与分包预算

**v2026.12.19（2026-12-16）**

> 承接 `v2026.12.18`。本版默认直达拾遗阅读器、主包 gzip -80 KB 并新增分包只降不升预算门禁，同时修正剪藏冲突语义并同步罗盘 D4。

- **桌面阅读直达（D-0427）**：桌面端点击【开始阅读/继续阅读】默认进入拾遗阅读器页签并恢复上次断点；移动端保持原生文档 + `MobileReadingBar`，仅链接载体外跳原文；设置改 `reader.nativeTab`（默认 `false`，旧 `openInTab` 忽略零迁移）。
- **主包瘦身与分包预算（GL-07）**：工作台壳 `DockPanel` 移入 `dock-panel` 懒分包（加载/失败重试），主包 gzip 277,604 → 197,493 B（-80,111 B / -28.9%）；新增分包只降不升门禁并接入 `check:bundle`。
- **剪藏冲突语义（M-11）**：外部 `ingestClip` 遇到冲突不再写属性，直接返回 `conflict` / `already`。
- **底座同步**：同步小驴罗盘 D4（快捷栏确认、通知条数清空确认、搜索范围截断说明）。

## 📝 上一版｜2026.12.18 读库分页/SY3 制卡续做/大库分批与返回定位

**v2026.12.18（2026-12-15）**

> 承接已发布的 `v2026.12.17.1`（SY1 热修，详见下方历史节）。本版补齐 SY2、SY3、SY4 与 GH2/GH6，并同步 lv-kit；LP5 仍 blocked，不在本版。

- **SY2 分页完整性**：读库 AV 以 200 行/页读取并自证范围；忽略翻页、重叠页、25 页满页后仍有数据均标记不完整，保留原绑定、零绑定/零状态写入，设置页提示已读行数。
- **SY3 原位制卡中断续做**：恢复检查点记录模式/来源文档/来源块/牌组（不存正文或引文）；写属性、入组、回读中断后按原记录续做，V2 按源块复用已有活跃卡不重复建卡；源块移走或删除停止恢复并提示。
- **SY4 大库分批与返回定位**：主列表冷启动按 200 行/页增量读取，切换筛选/排序/重载取消旧读取并丢弃迟到页；`listDocsByIds` 显式 `LIMIT` 避免 SQL 默认 64 行截断；详情返回保留筛选/排序/选中/滚动位置（桌面页签返回与移动重建）。
- **GH2/GH6 与底座**：发布产物溯源脚本接入 CI/发版；3.8 宿主在导入剪藏/锚定写入横幅显示加密本降级限制提示；同步 lv-kit 2026-12-14 与 LP3 返回/对话框/焦点修复。

## 📝 上一版热修｜2026.12.17.1 SY1 热修：剪藏建文超时数据安全

**v2026.12.17.1（2026-12-14）**

> 只修 SY1：建文超时不再按同路径最大 ID 猜“新建文档”；同名旧文零写入、零删除。

- **创建凭证**：建文前预生成 `requestId`，作为显式文档 ID 传给内核，并写入 `custom-lv-clip-request-id`；队列项在建文前先把 `requestId / notebook / hPath / URL` 持久化到本地 journal。
- **超时回查只认凭证**：只接受本次 `requestId` 命中的文档；同路径只有同名旧文时返回候选并保留队列，**0 写入、0 删除**，不再把最大 ID 当新建文档。
- **删除自证**：冲突清理改用 `removeDocByID` 按 ID 删除，删除前校验本次凭证且目标未带收录状态；同 URL 重复时不会 `removeDoc` 掉旧文。
- **自动触发**：插件加载约 3 秒、恢复联网、切回前台三条旧队列路径都走同一自证逻辑；旧队列没有凭证的条目一律转为待确认，只读回查、不写不删，提供“查看候选 / 新建副本”。
- **四入口隔离**：手动 URL、剪贴板、网页全文、离线队列只按本次 `requestId` 合并建文；任何打标/写入前校验归属，出队前核对完整正文，无法自证保留待确认。
- **正文完整性**：只有完整正文回读一致才标记成功；截断、缺尾、空正文、旧文同 ID 均 0 写 0 删，并进入持久待确认条。
- **验证**：新增 32 条真实行为回归，覆盖同名旧文两种超时、同 URL 重复、旧队列、三条自动触发、四入口并发、截断注入与持久待确认恢复；全量测试与隔离内核 E2E 结果见 CHANGELOG。

[完整更新日志（CHANGELOG.md）](CHANGELOG.md)

## 🚀 上一版要点（v2026.12.17）｜生态稳定版：EN-wire、读库分页修复与 i18n 兼容

> 本次为 8 仓统一稳定版，功能冻结：补齐 Wave 1b EN-wire（Doctor 统计/探针、修复前快照、导入选库加密横幅），根治 AV 分页 >50 截断，完成 OPT-11a 移动交互精修与 OPT-11b i18n 兼容。

### 2026.12.17 本版要点

- **EN-wire 生态接线（EN-01/03/04）**：Doctor 注入 50 行分页/剪藏/孤儿索引统计，新增加密锚点与 AI 通道探针；批量状态修复与存量剪藏迁移前强制 `withPreMigrationSnapshot`（fail-closed，适配器缺失时降级）；设置页与导入弹窗复用 `annotateNotebookOptions` + `getWorkspaceWriteBanner`。
- **读库 AV 分页根治（OPT-06）**：`renderView` 改 `pageSize:200` + 显式翻页（按行 ID 去重、最多 25 页），超过 50/200 篇的读库不再被默认 50 行截断并把已绑定文章反复重绑；新增 120 篇 0 重绑、205 行翻页两条例例。
- **加密本与数据安全**：`createDocWithMd` 写前统一过 `assertNotebookWritable`，收集箱迁入守卫前置到检查点之前；`JSON.parse` 损坏转 `InboxRecoveryError("invalid")`；hpath 改转义感知分段，标题内 `/` 不再把「A/B」写进别的目录。
- **读库主包再瘦身**：ReaderTab 移入 `reader-dialogs` 懒分包，主包 1,135.6 KB → 879.6 KB（-255,959 B，门禁 1,140,000 B），阅读页签按需挂载且跳转锚点不丢。
- **移动交互精修（OPT-11a）**：14 处 `vh` 后补 `dvh` 回退（4 个样式文件，桌面取值不变）；390 宽主触控目标补齐 44×44；移动 16px 防缩放规则收窄到拾遗容器，不再污染思源本体与其它插件。
- **i18n 兼容（OPT-11b）**：构建期产出 `zh-CN/zh_CN`、`en/en_US` 四份 locale（别名与本体逐字节一致，源单一权威），`plugin.json` 补 `zh_CN`/`en_US`/`en` 语言键；gzip 270,296 B（棘轮 277,868，余 7,572 B）。
- **门禁**：`pnpm test` 2067/2067（`GLEAN_REQUIRE_DIST=1`），`check` / `build` / `check:bundle` / `check:release` / `visual:check` / `perf:check` 全过。

### v2026.12.14 原有发布内容

> 本版完成 Wave 1：主包降到 1.14 MB 目标以内，读库弹窗与工作台预览拆成确定性分包，闪卡 API 支持 3.9 V2。

- **主包瘦身 -162.6 KB**：`index.js` 1,296,921 → 1,134,280 B（-162,641 B），低于 1,140,000 B 目标；对 1,344,032 B 硬门禁余量 209,752 B（隔离构建副本实测，正式 `dist` 由 WO-09 重建复核）。
- **两个新分包**：`reader-dialogs` 与 `workbench-preview`，均为确定性 IIFE、0 require、0 `:has(`；`vite.config.ts`、`package.json`、`plugin.json`、`scripts/check-release.mjs`、`src/libs/chunk-loader.ts`、`tests/v4-slim-glean-chunks-qa.test.mjs` 六处清单同步。
- **阅读与工作台按需挂载**：ReaderTab 的 AiThinkingCard / ClipRankControls / ReadingPositionControls / FoldedReaderView / AuthorEditor / AiThinking，以及 DockPanel 的 InboxSection / AuthorEditor / WorkbenchPreview 改走分包懒挂载。
- **3.9 闪卡 V2 真接线**：Active 时走 `listEntities` / `mutateEntities` / `createQuickSources` + `setReviewSetMemberships`（带 `createdAt`）；Preparing / Legacy / LegacyDiverged / 404 回退旧 riff，V2 缓存失效。
- **3.9 加密本共享守卫**：`src/services/encrypted-notebook.ts` 委托 `src/libs/lv-encrypted-notebook.ts`，保留 `assertNotebookWritable` / `assertOwnersWritable` 等全部旧导出与本地错误子类。
- **Host 状态优化**：全部 Host 组件（含既有 11 个）改为 `$state.raw`，减少大对象深度代理。
- **验证口径**：真实仓 `pnpm run check` 0 error / 0 warning；定向 `flashcard-service` + `encrypted-notebook` 60/60，其余相关 193/193；隔离副本主包 1,134,280 B、`reader-dialogs.js` 292,462 B、`workbench-preview.js` 403,162 B、`package.zip` 2,191,368 B，全量 2057/2057。正式 `dist` 与 6807 真机验证由 WO-09 构建后复核。

![实机演示](assets/demo-siyuan-glean.webp)

> 📺 查看完整交互教程与高清视频演示：[小驴拾遗官网文档中心](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) · [全生态联动指南](https://docs.68298100.xyz/40-插件联动指南)

<details>
<summary>展开查看历史版本更新记录（v2026.12.3 及更早版本 · 完整记录见 CHANGELOG.md）</summary>

- **v2026.12.3**：生态 2026.12.3 紧急热修 · 跨版本混载 `lv-kit` 样式隔离与罗盘自愈。

- **v2026.12.2**：生态 Wave 1B（2026.12.2）写月分片、跨窗收集箱同步恢复、读库正文问答检索与 `doc#59` 通知极简改造。

- **v2026.12.1**：生态 Wave 1A（2026.12.1）安全加固与底座全链路收口 · 不可伪造 `siyuanGlean` 生态桥门禁闭环与 `12-01` 空日记安全清理向导。

- **v2026.12.0**：生态 2026.12.0 安全止血与底座一致性升级 · P0 每日日记 Fail-Closed 与建文超时回查、P1 路径消毒/受控区校验/分包来源门禁及 `listOpenNotebooksStrict` 严格闭库拦截。

- **v2026.11.1**：生态 v4.1 统一日历版本里程碑 · AI 记账异常隔离、标签 SQL/按需开库/阅读断点防抖修复与「原位直转属性闪卡」。

- **v1.4.18**：v4.0.1 底座开关思源磁盘持久化、块助手上架「超级块制卡」与待分拣列表上下结构排版精修。

- **v1.4.17**：第四版（v4.0）主包净瘦身 431.0 KB（12 路确定性 IIFE 分包）、读库级有据本地检索问答与 `lv-kit` 底座升级。

- **v1.4.16**：v3.1 跨插件闭环、图标合规、AI 路由统一、底座块助手方案 B 与安卓真机/桌面窄分栏 Bug 全量清零。

- **v1.4.15**：落地参考归档零负债模型、只读阅读态 TTS 与回顶、移动底栏避让、原生 `memo` 保护及 `lv-kit` v210 三轮 UI/块助手深扫清零。

- **v1.4.14**：全生态底座 v200 瘦身与原生罗盘图标恢复、`lvSnapshotVault` 跨机容灾、`lvAiGate` 隐私闸门与 R9 深度修复。

- **v1.4.13**：石墨雾灰极简 4 入口导航与阅读/摘录重塑、安全移出读库（不删正文）、走查盲区清零与 `lv-kit` 零 Protyle DOM 残留治理。

- **v1.4.12**：全生态大重构正式版，预览态划词摘录与 Ghostreader、全 15 处 `.lv-ai-thinking` 等待卡、`#### 🐴 小驴记录` 四级折叠日记区、三大共享中枢与 60fps 性能重构。
- **v1.4.11**：轮转备份延后调度、索引代际守卫与上下文过滤、冷启优化回归验证。

- **v1.4.8**：思源 3.8.10+ 原生适配（专注模式折叠停靠栏、原生文档树菜单）、标签别名 Escape 退出、移动端状态组修复。
- **v1.4.6**：顶栏右键快捷菜单官方化，罗盘与弹层层级接入全生态 Protocol v1.7.6 治理。
- **v1.4.5**：手机端完整体验闭环——罗盘双入口、全屏面板、五态快捷悬浮条。
</details>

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
