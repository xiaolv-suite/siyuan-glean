# Release readiness

当前发布状态：`v2026.12.40` 已发布 GitHub Release（2026-12-24，release id 496084654，published 2026-12-24T12:27:23Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；本机 live 待同步。本地 Windows 候选构建（2026-12-24，分支 `release/1240`，基于 `9d30f13`，含 `8dd26ee` 复核 P2 修正重建）快照留档如下，发行校验最终以 GitHub Release 实际资产为准。

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,336,098 B / SHA-256 `302621981de5f57e4ae1ebc6a457e27d55519575bbea43a4bd43874e0db8b704` |
| 本地 Windows 快照 `package.zip` | 2,336,098 B / SHA-256 `0bdbf87ab8563a9b65f5306bd498fae036903d23cef860cec7bc08aba8ccd0a1`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `6987904cc7f663e05e30df8a615f46147b04f54d237874d133b2c2bd7be20a11`；内容已按 Release 实际资产回写（`302621981de5f57e4ae1ebc6a457e27d55519575bbea43a4bd43874e0db8b704  package.zip\n`） |
| Release `release-provenance.json` | 13,549 B / SHA-256 `46b20d85aa8abca3e7695c6449f749a794f848f70f971288a3a263dfc1ab8eff` |
| 本地快照包内元数据 | 52 个条目；`plugin.json.version = 2026.12.40`；含 `README.md` |
| 本地快照 `dist/index.js` | 668,448 B raw / 216,333 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 574,352 B raw（-539） / 77,216 B gzip（-106） |
| 本地快照 16 个懒分包 + 全局 CSS | raw 3,712,951 B / gzip 1,069,516 B，全部 within only-decrease ratchet |
| 主包预算 | 216,333 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| GitHub Release | 已发布 | v2026.12.40，release id 496084654（tag CI Linux），published 2026-12-24T12:27:23Z |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2207 tests / 2207 pass / 0 fail |
| `pnpm build` | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 216,333 B ≤ 277,868 B；`index.css` raw 574,352（-539）/ gzip 77,216（-106）；16 文件 PASS |
| `pnpm check:chunks` | PASS | 16 files within only-decrease ratchet（raw 3,712,951 B / gzip 1,069,516 B） |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.40` |

## 风险与边界

- 本文件同时保留本地 Windows 候选快照与 Release 实际资产；tag CI Linux 的 `package.zip` 哈希 `302621981de5f57e4ae1ebc6a457e27d55519575bbea43a4bd43874e0db8b704` 已回写 `package.zip.sha256` 与发布文档，本地快照仅作留档（平台构建差异致哈希不同，以 Release 为准）。
- 本轮未执行隔离真机 live 走查，未写入用户思源库/真实库/线上工作区；发布与集市授权仍由作者/lead 单独确认。
- 未改预算 JSON 与测试基线，未放宽任何门禁。
