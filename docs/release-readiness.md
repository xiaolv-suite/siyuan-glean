# Release readiness

当前工作树快照：`v2026.12.40` 本地 Windows 候选构建（2026-12-24，分支 `release/1240`，基于 `9d30f13`，含 `8dd26ee` 复核 P2 修正后重建；**未打 tag、未创建 Release、未同步 live**；线上已发布版本仍为 `v2026.12.39`，release id 495808537）。本文件记录 build 回填后的实际数字，供发布复核；发行校验最终以 tag CI Linux 构建与 GitHub Release 实际资产为准。

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| `package.zip` | 2,336,098 B / SHA-256 `0bdbf87ab8563a9b65f5306bd498fae036903d23cef860cec7bc08aba8ccd0a1` |
| `package.zip.sha256` | 78 B（`<sha256>  package.zip\n`），已按本地构建回填 |
| 包内元数据 | 52 个条目；`plugin.json.version = 2026.12.40`；含 `README.md` |
| `dist/index.js` | 668,448 B raw / 216,333 B gzip（node:zlib level 6） |
| `dist/index.css` | 574,352 B raw（-539） / 77,216 B gzip（-106） |
| 16 个懒分包 + 全局 CSS | raw 3,712,951 B / gzip 1,069,516 B，全部 within only-decrease ratchet |
| 主包预算 | 216,333 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2207 tests / 2207 pass / 0 fail |
| `pnpm build` | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 216,333 B ≤ 277,868 B；`index.css` raw 574,352（-539）/ gzip 77,216（-106）；16 文件 PASS |
| `pnpm check:chunks` | PASS | 16 files within only-decrease ratchet（raw 3,712,951 B / gzip 1,069,516 B） |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.40` |

## 风险与边界

- 本文件是本地 Windows 候选快照；tag CI Linux 的 `package.zip` 哈希与本地可能不同，发布后由发布流程按 Release 实际资产回写 sidecar。
- 本轮未执行隔离真机 live 走查，未写入用户思源库/真实库/线上工作区；发布与集市授权仍由作者/lead 单独确认。
- 未改预算 JSON 与测试基线，未放宽任何门禁。
