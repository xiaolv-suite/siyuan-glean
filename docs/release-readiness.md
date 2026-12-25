# Release readiness

当前发布状态：`v2026.12.41` 已发布 GitHub Release（2026-12-25，release id 496456736，published 2026-12-24T18:09:45Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；本机 live 待同步。`v2026.12.42` 维护补丁已完成版本、文档与本地候选构建（分支 `release/2026.12.42`，未打 tag/未发布）；本版为 8 仓统一维护性版本同步，无功能改动。发行校验最终以 GitHub Release 实际资产为准。

## v2026.12.42 候选产物快照（本地 Windows，未发布）

| 项目 | 实测值 |
| --- | --- |
| 本地候选 `package.zip` | 2,344,775 B / SHA-256 `f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d`（52 个条目；`plugin.json.version = 2026.12.42`；含 `README.md`，本地快照留档） |
| 本地候选 `package.zip.sha256` | 78 B（`f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d  package.zip\n`），已按本地构建回填 |
| 本地快照 `dist/index.js` | 674,722 B raw / 218,651 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 574,352 B raw（-539） / 77,216 B gzip（-106） |
| 本地快照 16 个懒分包 + 全局 CSS | raw 3,729,078 B / gzip 1,074,912 B，全部 within only-decrease ratchet（最紧 `chunks/onboarding.js` gzip 39,340 B ≤ 39,345 B，余 5 B） |
| 主包预算 | 218,651 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 59,217 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## v2026.12.42 门禁结果（发版前本地）

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2216 tests / 2216 pass / 0 fail |
| `pnpm build` | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 218,651 B ≤ 277,868 B；`index.css` raw 574,352（-539）/ gzip 77,216（-106）；16 文件 PASS |
| `pnpm check:chunks` | PASS | 16 files within only-decrease ratchet（raw 3,729,078 B / gzip 1,074,912 B） |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.42` |
| GitHub Release | 未发布 | 仅本地候选；tag/Release 由 lead 统一执行，需通过集市规则与发布门禁 |

## v2026.12.41 已发布资产（历史留档）

- Release `package.zip`：2,345,748 B / SHA-256 `9a61a72165e520198e3d2ab093a2c0be82782131e236f76498199b44122a6dae`（tag CI Linux，release id 496456736，published 2026-12-24T18:09:45Z）；`package.zip.sha256` 78 B，asset SHA-256 `bde30206a4d77e14fb782d199abcab184c7ca369df8574ca1d697cf180861339`，内容已按 Release 实际资产回写。
- Release `release-provenance.json`：13,549 B / SHA-256 `ee6cae028c277929b630f56eda92404aa56f6667cec1e93cb7f6c67362fef902`。
- 本地 Windows 快照 `package.zip`：2,345,748 B / SHA-256 `fc1b27dc7bb2c4fcc0edad753fad4994e6ae431c686b850ee85aee0bf1066aa6`（平台构建差异，大小相同、哈希不同，以 Release 为准）。

## 风险与边界

- 本地 Windows 候选快照与 Release 实际资产分别留档；正式 `package.zip` 以 tag CI Linux 构建与 GitHub Release 资产为准，平台构建差异会致哈希不同。
- 本版为 8 仓统一维护补丁（无功能改动）；未执行隔离真机 live 走查，未写入用户思源库/真实库/线上工作区；发布与集市授权仍由作者/lead 单独确认。
- 未改预算 JSON 与测试基线，未放宽任何门禁；新版本仅变更版本字面量与文档，功能代码无改动。
