# 小驴拾遗当前状态

更新：2026-12-16（v2026.12.19 发布候选准备）。本文件是当前状态入口；旧 STATUS/HANDOFF 与路线文档保留历史，不作为当前测试或发布结论。

- 源码版本：`2026.12.19`；候选分支 `release/2026.12.19` 基线 `origin/main` `19cd4a5`（含罗盘 D4 同步）。
- 发布/安装：本版仅准备发布候选；未 tag、未 Release、未同步 6806/6807。公开 Release 与已安装版本须分别实查。
- 本版内容：桌面端开始/继续阅读默认直达拾遗阅读器（D-0427，`reader.nativeTab` 反转默认值）；GL-07 主包瘦身（`dock-panel` 懒分包，主包 gzip 197,493 B / raw 613,930 B，-80,111 B）与分包只降不升预算门禁；M-11 `ingestClip` 冲突不写属性并返回 `conflict/already`；罗盘 D4（lv-kit）同步。
- 验证口径：`pnpm check`（0 error / 0 warning）、`pnpm build`、`pnpm check:bundle`（主包 197,493 B ≤ ratchet 277,868 B；分包 16 项只降不升 PASS）、`pnpm check:release`、`pnpm test` 全绿；本地构建 `package.zip` 2,467,770 B（SHA-256 `c53f0973535311c8000562ec864dd3f3f4320003c0966c28cbff311331c52876`，本地 sidecar 仅供本地门禁，发行哈希以 tag CI 为准）。
- 已知边界：隔离真机走查未在本轮执行（遵守不碰 6806/6807/live）；LP5（块助手/低频工作台拆包）仍 blocked，不在本版。
- 下一步：等待发版授权，由 tag CI 生成正式产物与 sidecar 后再同步 6806。
