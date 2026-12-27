当前发布状态：`v2026.12.48` 已发布 GitHub Release（2026-12-27，release id 499214720，published 2026-12-27T05:33:14Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；本机 live 待同步。`v2026.12.50` 统一发版正在进行版本与文档升版（分支 `chore/release-2026.12.50`，未打 tag/未发布）；本地候选构建与发布回写见下文。
## v2026.12.50 候选产物快照（本地 Windows，未发布）

| 项目 | 实测值 |
| --- | --- |
| 本地候选 `package.zip` | 2353820 B / SHA-256 `13f73db1b8de4b455f7e95b179fc579505f4dc327086165008f5ee1c6f560384` |
| 本地候选 `package.zip.sha256` | 78 B（与 `package.zip` 实算一致） |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.50`，`dist/plugin.json` 含 2026.12.50） |
| 本地快照 `dist/index.js` | 676468 B raw / 220468 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 571015 B raw / 77197 B gzip |
| 本地快照 16 个懒分包 + 全局 CSS | raw 3688990 B / gzip 1062331 B，全部 within only-decrease ratchet |
| 主包预算 | 220468 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 57400 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## v2026.12.50 门禁结果（发版前本地）

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2228 tests / 2227 pass / 0 fail / 1 skipped |
| `pnpm build` | PASS | 生成 `dist/`（含 `dist/kernel.js`）+ `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 220468 B ≤ 277,868 B；16 文件 raw 3688990 B / gzip 1062331 B |
| `pnpm check:chunks` | PASS | 16 files within only-decrease ratchet（raw 3688990 B / gzip 1062331 B） |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.50` |
| GitHub Release | 未发布 | 仅本地候选；tag/Release 由 lead 统一执行 |

## v2026.12.48 已发布资产与门禁（历史留档）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2339632 B / SHA-256 `558b9dc9538d500dcc94a9b98541239618a9b72b087d7e2ec8f994215ce7c173` |
| 本地 Windows 快照 `package.zip` | 2339632 B / SHA-256 `70de6b79efcf5800591109551ab4570c9f5eb98477b6ea384a17a12d484c28bc`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `1850a3ba36065af5d4f0c34d1219c8ecc22d59f90dd38bfd256f49dda152318c`；内容已按 Release 实际资产回写（`558b9dc9538d500dcc94a9b98541239618a9b72b087d7e2ec8f994215ce7c173  package.zip\n`） |
| Release `release-provenance.json` | 13,549 B / SHA-256 `f7a300065547678c27d5ff66d2e67e4ccfe214e59830b8fac05e86d0effa23cf` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.48`，`dist/plugin.json` 3391 B） |
| 本地快照 `dist/index.js` | 676419 B raw / 220484 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 570603 B raw / 77,148 B gzip |
| 本地快照 16 个懒分包 + 全局 CSS | raw 3688232 B / gzip 1062188 B，全部 within only-decrease ratchet |
| 主包预算 | 220484 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 57384 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| GitHub Release | 已发布 | v2026.12.48，release id 499214720（tag CI Linux），published 2026-12-27T05:33:14Z |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2219 tests / 2218 pass / 0 fail / 1 skipped |
| `pnpm build` | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 220484 B ≤ 277,868 B；16 文件 raw 3688232 B / gzip 1062188 B |
| `pnpm check:chunks` | PASS | 16 files within only-decrease ratchet（raw 3688232 B / gzip 1062188 B） |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.48` |
## v2026.12.43 已发布资产与门禁（历史留档）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,339,510 B / SHA-256 `cad84e2fbe19eea5245a243e8b69ca599065455a792676d77bae7be203df43ab` |
| 本地 Windows 快照 `package.zip` | 2,339,510 B / SHA-256 `3cf9ed68d030f9a021c715ef700cea40ca766754483395658f97b082ffed3f09`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `f5905263c55cb3d0a39cb963c9eb89a678553fe5394a756234ab6d61d3174460`；内容已按 Release 实际资产回写（`cad84e2fbe19eea5245a243e8b69ca599065455a792676d77bae7be203df43ab  package.zip\n`） |
| Release `release-provenance.json` | 13,549 B / SHA-256 `b57de83f087185e51bc6ab5a1f3bc0dc7c5c3ce33421f4fcea87b8fb2c7c9ff9` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.43`，`dist/plugin.json` 3391 B） |
| 本地快照 `dist/index.js` | 679519 B raw / 220459 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 574352 B raw / 77,216 B gzip |
| 本地快照 16 个懒分包 + 全局 CSS | raw 3692422 B / gzip 1062305 B，全部 within only-decrease ratchet |
| 主包预算 | 220459 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 57409 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| GitHub Release | 已发布 | v2026.12.43，release id 496884465（tag CI Linux），published 2026-12-25T03:23:49Z |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2219 tests / 2219 pass / 0 fail |
| `pnpm build` | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 220459 B ≤ 277,868 B；16 文件 raw 3692422 B / gzip 1062305 B |
| `pnpm check:chunks` | PASS | 16 files within only-decrease ratchet（raw 3692422 B / gzip 1062305 B） |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.43` |

## v2026.12.42 已发布资产（历史留档）

- Release `package.zip`：2,344,775 B / SHA-256 `b28e3a639560ec78c524e7dac3accc079ecd52c2fb40d0757cfbb1f203f4e18b`（tag CI Linux，release id 496753363，published 2026-12-25T00:18:26Z）；`package.zip.sha256` 78 B，asset SHA-256 `a86dcce7de33e2dbfdec370e386811938f8bb617156f63f8cf00860c51fd723c`，内容已按 Release 实际资产回写。
- Release `release-provenance.json`：13,549 B / SHA-256 `75a4d645bef15c6a7b01affb766919a63b3d925533c9612e496c0e40ab037c5d`。
- 本地 Windows 快照 `package.zip`：2,344,775 B / SHA-256 `f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d`（平台构建差异，大小相同、哈希不同，以 Release 为准）。

## v2026.12.41 已发布资产（历史留档）

- Release `package.zip`：2,345,748 B / SHA-256 `9a61a72165e520198e3d2ab093a2c0be82782131e236f76498199b44122a6dae`（tag CI Linux，release id 496456736，published 2026-12-24T18:09:45Z）；`package.zip.sha256` 78 B，asset SHA-256 `bde30206a4d77e14fb782d199abcab184c7ca369df8574ca1d697cf180861339`，内容已按 Release 实际资产回写。
- Release `release-provenance.json`：13,549 B / SHA-256 `ee6cae028c277929b630f56eda92404aa56f6667cec1e93cb7f6c67362fef902`。
- 本地 Windows 快照 `package.zip`：2,345,748 B / SHA-256 `fc1b27dc7bb2c4fcc0edad753fad4994e6ae431c686b850ee85aee0bf1066aa6`（平台构建差异，大小相同、哈希不同，以 Release 为准）。

## 风险与边界

- 本文件同时保留本地 Windows 候选快照与 Release 实际资产；v2026.12.50 的 tag CI Linux `package.zip` 哈希将在 Release 产出后回写 `package.zip.sha256` 与发布文档，本地快照仅作留档（平台构建差异致哈希不同，以 Release 为准）。
- 本版为 v2026.12.50 统一发版之拾遗仓（裸中文清零 20→0、移动端大纲复制真实热区与只读内核 MCP `lv_glean`）；未执行隔离真机 live 走查，未写入用户思源库/真实库/线上工作区；发布与集市授权仍由作者/lead 单独确认。
- 未改预算 JSON（`chunk-budget.json`/`bundle-budget.json`）与测试基线，未放宽任何门禁。
