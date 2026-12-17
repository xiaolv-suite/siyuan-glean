# 小驴拾遗当前状态

更新：2026-12-17（v2026.12.22 发布候选准备）。本文件是当前状态入口；旧 STATUS/HANDOFF 与路线文档保留历史，不作为当前测试或发布结论。

- 源码版本：`2026.12.22`。
- 发布/安装：当前为本地发布候选，尚未 tag / Release / 同步 6806/6807；公开 Release 与已安装版本须分别实查。
- 本版内容：GL-B1 移动空态/设置 8 tabs/恢复默认/隐藏提示关键目标 ≥44px；GL-B2 阅读清单空态有待分拣时主 CTA 改为「去待分拣确认 N 篇」；GL-B3 桌面阅读清单工具栏排序图标修复（预览脚本从 icons.ts 提取完整 symbol）；GL-B5 `scripts/visual` 预览 mock 过期修复（Menu 导出、initialView、懒分包中间件、favicon）；不改用户 Markdown，不增预算。
- 本轮本地构建（Windows 快照，2026-12-17）：`dist/index.js` 615303 B（gzip 197973 B，棘轮 277,868 B）、`dist/index.css` 574378 B（gzip 77305 B）、`package.zip` 2487691 B / SHA-256 `6fe3da22d9a13478ed4b106e8ead4c2bf43c67589817566a1898873f50807dca`（`package.zip.sha256` 已按本地构建回填）；`pnpm check:bundle` 主包与 16 项分包只降不升 PASS；正式发行哈希以 tag CI Release 资产为准。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test` 结果以发版记录/CI 为准；本地构建 sidecar 仅供本地门禁，发行哈希以 tag CI 为准。
- 已知边界：隔离真机走查未在本轮执行（遵守不碰 6806/6807/live）；LP5（块助手/低频工作台拆包）仍 blocked，不在本版；`chunks/dock-panel.js` gzip 与基线持平（+0 余量）。
- 下一步：等待发版授权，由 tag CI 生成正式产物与 sidecar 后再同步 6806。
