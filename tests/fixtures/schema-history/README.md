# 兼容读历史快照 fixtures（T-W3-13 第二批 / 2027.1.1 收尾）

本目录保存拾遗主持久化边界的**真实历史版本快照**，供兼容读门禁与加载器回归使用；
不凭空构造版本号：只覆盖仓库历史中实际存在过的 schema 形态。

| 文件 | 边界 | 版本 | 来源与说明 |
|---|---|---|---|
| `settings.v1-legacy.json` | `settings.json` | v1（历史旧字段形态） | 取自仓库最早提交 `76d01ede` 的 `GleanSettings` 形态：`ai.enrichOnCapture`（布尔）与无 `reader`/`integration` 等字段；当前 `normalizeSettings` 仍读取（`enrichOnCapture` → `enrichMode`）。 |
| `settings.v1-current.json` | `settings.json` | v1（当前） | 取当前 `DEFAULT_SETTINGS` 字段集（含 `reader`/`integration`/`ai.enrichMode`）。仓内 `version` 始终为 1，无 v0/v2 历史版本。 |
| `migrate-progress.v1.json` | `migrate-progress.json` | v1（旧） | `migrate-service.ts` 历史 v1 检查点形态（行含 title/hpath/box/url/… 与 `resolution`/`conflictDocId` 决策），由 `parseVersionOneProgress` 迁移到 v2。 |
| `migrate-progress.v2.json` | `migrate-progress.json` | v2（当前） | 当前 `MigrateProgress` 形态（仅 `id/state/conflictDocId` 行 + `taskId`）。 |
| `backup.v1.json` | 备份包 `siyuan-glean-backup` | v1（当前） | 当前 `BackupPackage` 形态（`format`/`version=1`/documents/settings/uiPrefs/index）。仓内该格式只有 v1；更早的 `app: "siyuan-glean"` 草稿格式不属于同一 `format`，解析器按 fail-closed 拒绝。 |
| `index.v1.json` | `glean-index.json` | v1（当前） | 当前 `GleanIndex` 形态。历史旧索引可能缺少 `version` 字段，读取时按兼容版本 `v0` 迁移为 v1。 |

读取规则：
- 未知/未来版本（如 `version: 2` 设置、`version: 99` 迁移进度/索引）一律 fail-closed，
  原文隔离到对应 `*.quarantine.json`，不按当前 schema 静默读写。
- 合法旧版本（设置历史旧字段、migrate v1、无 version 索引 v0）继续可读/可迁移。
