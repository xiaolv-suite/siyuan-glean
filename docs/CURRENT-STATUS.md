# 小驴拾遗当前状态

更新：2026-12-17（v2026.12.21 发布候选准备）。本文件是当前状态入口；旧 STATUS/HANDOFF 与路线文档保留历史，不作为当前测试或发布结论。

- 源码版本：`2026.12.21`。
- 发布/安装：本版仅准备发布候选；未 tag、未 Release、未同步 6806/6807。公开 Release 与已安装版本须分别实查。
- 本版内容：共享 lv-kit 底座同步（P0 确认框键盘安全与「完成全部今日待办」诚实口径/回执；通知/搜索/速记/设置 9 分区/恢复校验与结果面板/AI 诚实文案与清除 Key；块助手多候选与冲突处理/Alt+B 改绑；治理门禁与全产物基线）；同时包含拾遗同步 churn 修复（sync-end/onDataChanged 不排 vault 备份、导出移除易变 exportedAt 并稳定排序、saveIndex/预设置等值不写盘、每日备份按实际目录清理孤儿并 compact 落盘）与手机首页 UI 修复（分段筛选单行横滑、底栏 16px 安全区，CSS 预算净降）；不改用户 Markdown。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test` 结果以发版记录/CI 为准；本地构建 sidecar 仅供本地门禁，发行哈希以 tag CI 为准。
- 已知边界：隔离真机走查未在本轮执行（遵守不碰 6806/6807/live）；LP5（块助手/低频工作台拆包）仍 blocked，不在本版。
- 下一步：等待发版授权，由 tag CI 生成正式产物与 sidecar 后再同步 6806。
