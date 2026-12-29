# 小驴拾遗当前状态

更新：2026-12-29（已发布 `v2026.12.33`、`v2026.12.33.1`、`v2026.12.34`、`v2026.12.36`、`v2026.12.37`、`v2026.12.38`、`v2026.12.39`、`v2026.12.40`、`v2026.12.41`、`v2026.12.42`、`v2026.12.43`、`v2026.12.48`、`v2026.12.50`、`v2026.12.51`、`v2026.12.52`、`v2026.12.53`；v2026.12.52 Release 实际资产已回写 sidecar，本机 live 待同步；v2026.12.53 release id 500586615，published 2026-12-28T08:54:02Z，run success，Release 实际资产已回写 sidecar，本机 live 待同步；v2026.12.54 release id 501165022，published 2026-12-28T16:41:22Z，run success，Release 实际资产已回写 sidecar，本机 live 待同步；v2026.12.56 release id 501754043，published 2026-12-29T02:16:08Z，run success，Release 实际资产已回写 sidecar，本机 live 待同步）。本文件是当前状态入口；旧 STATUS/HANDOFF 与路线文档保留历史，不作为当前测试或发布结论。
- 本地构建（2026-12-29，Windows，v2026.12.57 发版准备）：`dist/index.js` 766498 B（gzip 252667 B）、`dist/index.css` 570886 B、`package.zip` 2197750 B / SHA-256 `933e1f53d61a5b5b8920fb9f1f3a5a85d8112830979bcfe0f25111bc13d9a3ed`（本地快照；tracked `package.zip.sha256` 保持 v2026.12.56 官方值，Release 实际资产以 tag CI 为准并回写）；`check:bundle` PASS（主包 252667 B ≤ 277868 B，ratchet 余 25201 B；31 个分包/CSS 文件 raw 3543565 B / gzip 901426 B 全 PASS）；全量 `pnpm test` 2277 tests / 2276 pass / 0 fail / 1 skipped；`pnpm check` PASS、`node scripts/check-redlines.mjs` exit 0、`pnpm test:ecosystem:reliability` 81/81、bazaar preflight/bazaar-check 见发版记录。
- `v2026.12.57` 发版准备（2026-12-29，未发布）：T-W1-12 诊断环/导入进度迁出同步盘（localStorage ≤50KB + 独立 IndexedDB LRU，静置 60s/连续错误/进度读写同步盘 `saveData`/`loadData`=0）+ T-W1-02 共享 Svelte 运行时桥懒分包/Svelte 5.63/CSS 预算解死锁/测试动态发现 + Wave 1b 共享 lv-kit/`check-redlines.mjs`/CI 对齐；本地构建与门禁实测见 `docs/CHANGELOG.md` / `docs/release-readiness.md` 顶部。
- Release 实际构建（2026-12-29，v2026.12.56 tag CI Linux，release id 501754043，published 2026-12-29T02:16:08Z）：`package.zip` 2372446 B / SHA-256 `a77c3114d083bfb44ac72644394b3c0e250dcb2bbc5283a6bddb443a06143464`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `9615af42d51d93874a8c61c33bb4f179bd1f22793686003d28181048a58f954a`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2372446 B / SHA-256 `bd7e58fc5539ba77627816c62e04a380176431a5d1fdf47231c13523349955af`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `69f9ed947be6a47e2298716f7a67cea49e9966ae80b5c8edc2b95e7208ab8272`。
- 本地候选构建（2026-12-29，v2026.12.56 本地 Windows 构建，分支 `release/2026.12.56-glean`，基于 `c39a271b`）：`dist/index.js` 675946 B（gzip 220476 B）、`dist/index.css` 570898 B（gzip 77045 B）、`package.zip` 2372446 B / SHA-256 `bd7e58fc5539ba77627816c62e04a380176431a5d1fdf47231c13523349955af`（本地快照留档；Release 实际资产已回写 sidecar，见上条）；`check:bundle` 主包 220476 B ≤ 277868 B（ratchet 272420 +2%，hard 320000，余 57392 B），31 个分包/CSS 门禁文件全 PASS（raw 3928582 B、gzip 1108922 B）；未改 `bundle-budget.json`/`chunk-budget.json`；`pnpm test` 2252 tests / 2251 pass / 0 fail / 1 skipped；`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability` 81/81、`bazaar-release-preflight --tag v2026.12.56` BAZAAR_PREFLIGHT_OK（listed=2026.12.54）、`release.py bazaar-check` BAZAAR_GATE_OK 均通过。
- Release 实际构建（2026-12-28，v2026.12.54 tag CI Linux，release id 501165022，published 2026-12-28T16:41:22Z）：`package.zip` 2360294 B / SHA-256 `d657f0c2fe3b73f926ed75a774899d29f7fe3b1bd71b4feda9b4e7688b3cd455`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `eab5ee7c096b71e525ebcd2f89c8ae7fe0e695be0202f9c65af0ea3dfae7c34c`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2360294 B / SHA-256 `c184220e166e31a618f1c4e380070f6e187fae975d03176266538770247caaa7`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `2d2c6b868db589698fb0b0d52a04e2fa5313c010846a545b62df4f7a413e0c5c`。
- 本地候选构建（2026-12-28，v2026.12.54 本地 Windows 构建，分支 `release/2026.12.54-glean`，基于 `9899d4e0`）：`dist/index.js` 673076 B（gzip 219273 B）、`dist/index.css` 570898 B（gzip 77045 B）、`package.zip` 2360294 B / SHA-256 `c184220e166e31a618f1c4e380070f6e187fae975d03176266538770247caaa7`（本地快照留档；Release 实际资产已回写 sidecar，见上条）；`check:bundle` 主包 219273 B ≤ 277868 B（ratchet 272420 +2%，hard 320000，余 58595 B），31 个分包/CSS 门禁文件全 PASS（raw 3904084 B、gzip 1098334 B）；未改 `bundle-budget.json`/`chunk-budget.json`；`pnpm test` 2244 tests / 2243 pass / 0 fail / 1 skipped；`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability` 81/81、bazaar preflight BAZAAR_PREFLIGHT_OK（listed=2026.12.53）均通过。
- Release 实际构建（2026-12-28，v2026.12.53 tag CI Linux，release id 500586615，published 2026-12-28T08:54:02Z）：`package.zip` 2361390 B / SHA-256 `5a9c51e85046921d559c23a2dd3acdd33d37c9fd78f7be12260c60a567f4d00c`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `9874f5dad2923f035e39e4d75d19861eb5aeac3ced0ca22028f37064f0c3867f`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2361390 B / SHA-256 `e37aa05572377b6029bbd8f8325e442869f795961105ec09b47e15fc6e4cd5d9`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `a1896b5580f070b45a720917f610d593965cb10373d2dc8b29578b0f21079922`。
- 本地候选构建（2026-12-28，v2026.12.53 本地 Windows 构建，分支 `release/2026.12.53-glean`，基于 `4a73631`）：`dist/index.js` 676719 B（gzip 220576 B）、`dist/index.css` 568754 B（gzip 76648 B）、`package.zip` 2361390 B / SHA-256 `e37aa05572377b6029bbd8f8325e442869f795961105ec09b47e15fc6e4cd5d9`（本地快照留档；Release 实际资产已回写 sidecar，见上条）；`check:bundle` 主包 220576 B ≤ 277868 B（ratchet 272420 +2%，hard 320000，余 57292 B），31 个分包/CSS 门禁文件全 PASS（raw 3896383 B、gzip 1100798 B）；未改 `bundle-budget.json`/`chunk-budget.json`；`pnpm test` 2236 tests / 2235 pass / 0 fail / 1 skipped；`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability` 81/81、`tests/release-candidate.test.ts` 3/3、bazaar preflight BAZAAR_PREFLIGHT_OK 均通过。
- Release 实际构建（2026-12-28，v2026.12.52 tag CI Linux，release id 500408658，published 2026-12-28T05:43:57Z）：`package.zip` 2358364 B / SHA-256 `5520b89c1059060d1c2fd339ded5c74e297eaff37c2d272f37d4fd8b4448fb47`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `43cfaaa01c041082941a2f07afa6f62015243e8d8935f9832b07743ac10c47ff`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2358364 B / SHA-256 `399080dac157f2f875e0b85c4657e2b9bfbced961d05f0a8db63c5d8e3801939`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `b294a72fba9669a949334b282ef2cde756459624adf3d5a1edab67dd67f7c3f8`。
- 本地候选构建（2026-12-28，v2026.12.52 本地 Windows 构建，分支 `release/2026.12.52-glean`，基于 `f50370ed`）：`dist/index.js` 676468 B（gzip 220468 B）、`dist/index.css` 566999 B（gzip 76265 B）、`package.zip` 2358364 B / SHA-256 `399080dac157f2f875e0b85c4657e2b9bfbced961d05f0a8db63c5d8e3801939`（本地快照留档；Release 实际资产已回写 sidecar，见上条）；`check:bundle` 主包 220468 B ≤ 277868 B（ratchet 272420 +2%，hard 320000，余 57400 B），31 个分包/CSS 门禁文件全 PASS（raw 3887773 B、gzip 1098357 B）；未改 `bundle-budget.json`/`chunk-budget.json`；`pnpm test` 2235 tests / 2234 pass / 0 fail / 1 skipped；`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test:ecosystem:reliability` 81/81、`tests/release-candidate.test.ts` 3/3、bazaar preflight BAZAAR_PREFLIGHT_OK 均通过。
- Release 实际构建（2026-12-28，v2026.12.51 tag CI Linux，release id 500171030，published 2026-12-28T00:34:03Z）：`package.zip` 2354316 B / SHA-256 `5960f98420f5b2835dbe12d53de2a9865ed19d8eb6f5a650d1ffb5bd0e87e44c`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `16ce395fb248d13596997e8d8d3b2745cccd8b5fa35e3e84cc9b69f5c26c4a52`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2354316 B / SHA-256 `c541fc7288c7e089f9331203230c9280e4626f90b0cdc7a96ebb1cbff7349052`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `52ce207bd1522ad70a0c722d3d57cc71ea9489e2e732f86b3502c50e6dd274d8`。
- 本地候选构建（2026-12-28，v2026.12.51 本地 Windows 构建，分支 `release/v2026.12.51`）：`dist/index.js` 676468 B（gzip 220468 B）、`dist/index.css` 566999 B（gzip 76265 B）、`package.zip` 2354316 B / SHA-256 `c541fc7288c7e089f9331203230c9280e4626f90b0cdc7a96ebb1cbff7349052`（本地快照留档；Release 实际资产已回写 sidecar，见上条）；`check:bundle` 主包 220468 B ≤ 277868 B（ratchet 272420 +2%，hard 320000，余 57400 B），31 个分包/CSS 门禁文件全 PASS（raw 3875224 B、gzip 1094398 B）；未改 `bundle-budget.json`（A3 已同步 `chunk-budget.json` CSS 条目）；`pnpm test` 2232 tests / 2231 pass / 0 fail / 1 skipped；`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:chunks`、`pnpm check:release`、`pnpm test:ecosystem:reliability` 81/81、`tests/release-candidate.test.ts` 3/3、`bazaar-check` BAZAAR_GATE_OK 均通过。
- Release 实际构建（2026-12-27，v2026.12.50 tag CI Linux，release id 499498658，published 2026-12-27T11:55:16Z）：`package.zip` 2353820 B / SHA-256 `fa5a5cd31b24717426990ec5d583e071e9f818f8253c43ebcb4daba23dad3d4c`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `8aa0cb1f3124ce0a3e76d05f1aaf92aee5d6b2475c89597742a03736d06809fa`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2353820 B / SHA-256 `13f73db1b8de4b455f7e95b179fc579505f4dc327086165008f5ee1c6f560384`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,792 B / SHA-256 `a99cd77b26b8c30d49e1389e5d1f1018a2cf9ff953bcc499fbd735b62fd0871d`。
- 本地候选构建（2026-12-27，v2026.12.50 本地 Windows 构建，分支 `chore/release-2026.12.50`，基于本仓升版准备提交）：`dist/index.js` 676468 B（gzip 220468 B）、`dist/index.css` 571015 B（gzip 77197 B）、`package.zip` 2353820 B / SHA-256 `13f73db1b8de4b455f7e95b179fc579505f4dc327086165008f5ee1c6f560384`（本地快照留档）；`check:bundle` 主包 220468 B ≤ 277868 B（ratchet 272420 +2%，hard 320000，余 57400 B），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3688990 B、gzip 1062331 B，均低于已批准基线）；未改 chunk-budget.json/bundle-budget.json；`pnpm test` 2228 tests / 2227 pass / 0 fail / 1 skipped。
- Release 实际构建（2026-12-27，v2026.12.48 tag CI Linux，release id 499214720，published 2026-12-27T05:33:14Z）：`package.zip` 2339632 B / SHA-256 `558b9dc9538d500dcc94a9b98541239618a9b72b087d7e2ec8f994215ce7c173`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `1850a3ba36065af5d4f0c34d1219c8ecc22d59f90dd38bfd256f49dda152318c`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2339632 B / SHA-256 `70de6b79efcf5800591109551ab4570c9f5eb98477b6ea384a17a12d484c28bc`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `f7a300065547678c27d5ff66d2e67e4ccfe214e59830b8fac05e86d0effa23cf`。
- 本地候选构建（2026-12-27，v2026.12.48 本地 Windows 构建，分支 `chore/release-2026.12.48`，基于本仓升版准备提交）：`dist/index.js` 676419 B（gzip 220484 B）、`dist/index.css` 570603 B（gzip 77148 B）、`package.zip` 2339632 B / SHA-256 `70de6b79efcf5800591109551ab4570c9f5eb98477b6ea384a17a12d484c28bc`（本地快照留档）；`check:bundle` 主包 220484 B ≤ 277868 B（ratchet 272420 +2%，hard 320000，余 57384 B），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3688232 B、gzip 1062188 B，均低于已批准基线）；未改 chunk-budget.json/bundle-budget.json；`pnpm test` 2219 tests / 2218 pass / 0 fail / 1 skipped。
- Release 实际构建（2026-12-25，v2026.12.43 tag CI Linux，release id 496884465，published 2026-12-25T03:23:49Z）：`package.zip` 2339510 B / SHA-256 `cad84e2fbe19eea5245a243e8b69ca599065455a792676d77bae7be203df43ab`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `f5905263c55cb3d0a39cb963c9eb89a678553fe5394a756234ab6d61d3174460`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2339510 B / SHA-256 `3cf9ed68d030f9a021c715ef700cea40ca766754483395658f97b082ffed3f09`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `b57de83f087185e51bc6ab5a1f3bc0dc7c5c3ce33421f4fcea87b8fb2c7c9ff9`。
- 本地候选构建（2026-12-25，v2026.12.43 本地 Windows 构建，分支 `release/2026.12.43`，基于 `433f688`）：`dist/index.js` 679519 B（gzip 220459 B）、`dist/index.css` 574352 B（gzip 77216 B）、`package.zip` 2339510 B / SHA-256 `3cf9ed68d030f9a021c715ef700cea40ca766754483395658f97b082ffed3f09`（本地快照留档）；`check:bundle` 主包 220459 B ≤ 277868 B（ratchet 272420 +2%，hard 320000，余 57409 B），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3692422 B、gzip 1062305 B，均低于已批准基线）；未改 chunk-budget.json/bundle-budget.json；`pnpm test` 2219/2219 pass；`lv-encrypted-notebook` 已外置到 `__lvGleanEncryptedNotebook`，4 个分包越线全部消除。
- Release 实际构建（2026-12-25，v2026.12.42 tag CI Linux，release id 496753363，published 2026-12-25T00:18:26Z）：`package.zip` 2344775 B / SHA-256 `b28e3a639560ec78c524e7dac3accc079ecd52c2fb40d0757cfbb1f203f4e18b`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `a86dcce7de33e2dbfdec370e386811938f8bb617156f63f8cf00860c51fd723c`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2344775 B / SHA-256 `f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `75a4d645bef15c6a7b01affb766919a63b3d925533c9612e496c0e40ab037c5d`。
- 本地候选构建（2026-12-25，v2026.12.42 本地 Windows 构建，分支 `release/2026.12.42`，基于 `5cc1e50`）：`dist/index.js` 674722 B（gzip 218651 B）、`dist/index.css` 574352 B（gzip 77216 B）、`package.zip` 2344775 B / SHA-256 `f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d`（本地快照留档）；`check:bundle` 主包 218651 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3729078 B、gzip 1074912 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）；
- Release 实际构建（2026-12-25，v2026.12.41 tag CI Linux，release id 496456736，published 2026-12-24T18:09:45Z）：`package.zip` 2345748 B / SHA-256 `9a61a72165e520198e3d2ab093a2c0be82782131e236f76498199b44122a6dae`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `bde30206a4d77e14fb782d199abcab184c7ca369df8574ca1d697cf180861339`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2345748 B / SHA-256 `fc1b27dc7bb2c4fcc0edad753fad4994e6ae431c686b850ee85aee0bf1066aa6`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `ee6cae028c277929b630f56eda92404aa56f6667cec1e93cb7f6c67362fef902`。
- 本地候选构建（2026-12-25，v2026.12.41 本地 Windows 构建，分支 `feat/1241-glean-2.0`，基于 `d26b010`）：`dist/index.js` 674722 B（gzip 218650 B）、`dist/index.css` 574352 B（gzip 77216 B）、`package.zip` 2345748 B / SHA-256 `fc1b27dc7bb2c4fcc0edad753fad4994e6ae431c686b850ee85aee0bf1066aa6`（本地快照留档）；`check:bundle` 主包 218650 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3729078 B、gzip 1074912 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）；
- Release 实际构建（2026-12-24，v2026.12.40 tag CI Linux，release id 496084654，published 2026-12-24T12:27:23Z）：`package.zip` 2336098 B / SHA-256 `302621981de5f57e4ae1ebc6a457e27d55519575bbea43a4bd43874e0db8b704`；`package.zip.sha256` 已按 Release 实际资产回写（78 B asset SHA-256 `6987904cc7f663e05e30df8a615f46147b04f54d237874d133b2c2bd7be20a11`），发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2336098 B / SHA-256 `0bdbf87ab8563a9b65f5306bd498fae036903d23cef860cec7bc08aba8ccd0a1`，平台构建差异，大小相同、哈希不同，以 Release 为准）；provenance `release-provenance.json` 13,549 B / SHA-256 `46b20d85aa8abca3e7695c6449f749a794f848f70f971288a3a263dfc1ab8eff`。
- 本地候选构建（2026-12-24，v2026.12.40 本地 Windows 构建，含 `8dd26ee` 复核 P2 修正重建）：`dist/index.js` 668448 B（gzip 216333 B）、`dist/index.css` 574352 B（gzip 77216 B）、`package.zip` 2336098 B / SHA-256 `0bdbf87ab8563a9b65f5306bd498fae036903d23cef860cec7bc08aba8ccd0a1`（本地快照留档）；`check:bundle` 主包 216333 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3712951 B、gzip 1069516 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）；`pnpm test` 2207/2207 pass；
- Release 实际构建（2026-12-24，v2026.12.39 tag CI Linux，release id 495808537）：`package.zip` 2323717 B / SHA-256 `66e0d106ae7c62a48a5f5c645b9cc49603492e2c779c1b9a61b9e773747a3e35`；`package.zip.sha256` 已按 Release 实际资产回写，发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2323717 B / SHA-256 `3ce3e7a8cd47d51948c1314dde106e686745af3a9b5f80058c9e1352472e9bda`，平台构建差异，大小相同、哈希不同，以 Release 为准）。
- 本地候选构建（2026-12-24，v2026.12.39 本地 Windows 构建）：`dist/index.js` 667907 B（gzip 215969 B）、`dist/index.css` 574371 B、`package.zip` 2323717 B / SHA-256 `3ce3e7a8cd47d51948c1314dde106e686745af3a9b5f80058c9e1352472e9bda`（本地快照留档）；`check:bundle` 主包 215969 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3695747 B、gzip 1063479 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）；
- Release 实际构建（2026-12-24，v2026.12.38 tag CI Linux，release id 495464219）：`package.zip` 2320071 B / SHA-256 `b432171a9b067436c77c3302c824d5091b88d91ee0a5674c2bd89ff32bca7eb7`；`package.zip.sha256` 已按 Release 实际资产回写，发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2320071 B / SHA-256 `ed2a1a73a093b5987b0cabee8f928512c3ff99ad3d050fc8dc72c26ae679bd93`，平台构建差异，大小相同、哈希不同，以 Release 为准）。
- 上一版本地候选构建（2026-12-24，v2026.12.38 本地 Windows 构建）：`dist/index.js` 666944 B（gzip 215709 B）、`dist/index.css` 574731 B、`package.zip` 2320071 B / SHA-256 `ed2a1a73a093b5987b0cabee8f928512c3ff99ad3d050fc8dc72c26ae679bd93`（本地快照留档）；`check:bundle` 主包 215709 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3688797 B、gzip 1060770 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）；
- Release 实际构建（2026-12-23，v2026.12.37 tag CI Linux，release id 494511315）：`package.zip` 2318883 B / SHA-256 `fee53d9051964706491c353ff726afa16a7748bf5090553c2309a87889ad06f6`；`package.zip.sha256` 已按 Release 实际资产回写，发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2318883 B / SHA-256 `f96d59d9c9cae307378129c0b4128fad8d8d1db9512627f4e4d35eb652b94897`，平台构建差异，大小相同、哈希不同，以 Release 为准）。
- 上一版本地候选构建（2026-12-23，v2026.12.37 本地 Windows 构建）：`dist/index.js` 666586 B（gzip 215600 B）、`dist/index.css` 574731 B、`package.zip` 2318883 B / SHA-256 `f96d59d9c9cae307378129c0b4128fad8d8d1db9512627f4e4d35eb652b94897`（本地快照留档）；`check:bundle` 主包 215600 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3686619 B、gzip 1060045 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）；
- 上一版本地候选构建（2026-12-22，v2026.12.36 本地 Windows 构建）：`dist/index.js` 667960 B（gzip 215903 B）、`dist/index.css` 574731 B、`package.zip` 2318582 B / SHA-256 `d00c464223e0c8d94fe79122b5f660d7e86bc2d34750b46cab2cc73a9d8a5dfc`（本地快照留档）；`check:bundle` 主包 215903 B ≤ 277868 B（ratchet 272420 +2%，hard 320000），16 分包与全局 `index.css` 全 PASS（16 文件 raw 3686619 B、gzip 1060045 B，均低于已批准基线；未改 chunk-budget.json/bundle-budget.json）；Release 实际构建（2026-12-22，v2026.12.36 tag CI Linux，release id 493091349）：`package.zip` 2318582 B / SHA-256 `cfc3565b8378dda465b597354b581ed0a2acfd54c16aad369facada19eb31b5d`；`package.zip.sha256` 已按 Release 实际资产回写，发行校验以 GitHub Release 实际资产为准（本地 Windows 快照 2318582 B / SHA-256 `d00c464223e0c8d94fe79122b5f660d7e86bc2d34750b46cab2cc73a9d8a5dfc`，平台构建差异，大小相同、哈希不同，以 Release 为准）；已发布 v2026.12.34 Release 实际构建（2026-12-21，tag CI Linux，release id 491277558）：`package.zip` 2331829 B / SHA-256 `55be77761a2b7300398da2ba75911994f9d28fd1aa147e2a4bcba918da754ad3`（`package.zip.sha256` 已按 Release 实际资产回写）；已发布 v2026.12.33.1 Release 实际构建（2026-12-21，tag CI Linux，release id 490781030）：`package.zip` 2330781 B / SHA-256 `68a2e586ef1a050054914074b99257d08b69838777b783f7fada40874fa65f7b`；已发布 v2026.12.33 Release 实际构建（2026-12-21，tag CI Linux，release id 490178005）：`dist/index.js` 670218 B（gzip 215554 B）、`dist/index.css` 574641 B、`package.zip` 2334842 B / SHA-256 `e48d9f04a8b870a10a3c0898a469e2d166b0150a460bf71fc62889393a5d0bcc`（留档）。

> **发布状态口径（2026-12-29）**：已发布的是 `v2026.12.56`（GitHub Release，Release id 501754043，published 2026-12-29T02:16:08Z）。本地提交与 tag `v2026.12.56` 对齐，`package.zip.sha256` 已按 Release 实际资产回写；本机 live 同步由后续发布流程执行，公开 Release 与已安装版本须分别实查。

## v2026.12.56 发布记录（已发布，live 待同步）

- 源码版本：`2026.12.56`（已发布；live 待同步；承接 `v2026.12.54`）。
- 发布/安装：v2026.12.56 已发布 GitHub Release（`package.zip` 2372446 B / SHA-256 `a77c3114d083bfb44ac72644394b3c0e250dcb2bbc5283a6bddb443a06143464`）；本机 live 同步由后续发布流程执行，公开 Release 与已安装版本须分别实查。
- 本版内容：P0-3 三项真缺陷修复——① 官方默认剪藏模板头（标题/站点、来源链接、摘要、日期）仅在文档开头元数据区跳过，空正文不再虚报 34 字/fulltext、10 字正文不再虚高为 46 字；② URL 提取/对比兼容成对括号（Wikipedia `Mercury_(planet)`）与 `%28/%29` 百分号编码（pixnet 模板正确匹配 `clipper-template`）；③ `stripMarkdown` 保留围栏/行内代码语义文本，剥离 HTML 标签/属性与实体、引用定义等并按可见文本计数。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test`、`pnpm test:ecosystem:reliability`、`node scripts/bazaar-release-preflight.mjs --tag v2026.12.56`、`release.py bazaar-check --version 2026.12.56`；本地构建与门禁结果见 `docs/CHANGELOG.md` / `docs/release-readiness.md`。
- 发布资产：Release `package.zip` 2372446 B / `a77c3114d083bfb44ac72644394b3c0e250dcb2bbc5283a6bddb443a06143464`；sidecar 78 B / asset `9615af42d51d93874a8c61c33bb4f179bd1f22793686003d28181048a58f954a`；provenance 13,792 B / `69f9ed947be6a47e2298716f7a67cea49e9966ae80b5c8edc2b95e7208ab8272`；本地 Windows 快照 2372446 B / `bd7e58fc5539ba77627816c62e04a380176431a5d1fdf47231c13523349955af`（以 Release 为准）。

## v2026.12.54 发布记录（已发布，live 待同步）

- 源码版本：`2026.12.54`（已发布；live 待同步；承接 `v2026.12.53`）。
- 发布/安装：v2026.12.54 已发布 GitHub Release（`package.zip` 2360294 B / SHA-256 `d657f0c2fe3b73f926ed75a774899d29f7fe3b1bd71b4feda9b4e7688b3cd455`）；本机 live 同步由后续发布流程执行，公开 Release 与已安装版本须分别实查。
- 本版内容：设置页全局搜索（`/` 或 `Ctrl/Cmd+K`，8 分类 43 个主设置项，键盘导航/跳转高亮/只读定位）；SiYuan 1.3.0 `openTab` 可空适配（阅读页签失败回退原文档、工作台页签 null+提示）；5 项 minor/patch devDependencies 升级（Svelte 单包暂缓留 OPEN，不改预算 JSON/门禁/测试基线）；过期状态指针修正。不改用户原始 Markdown，不改 lv-kit。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test`、`pnpm test:ecosystem:reliability`、`node scripts/bazaar-release-preflight.mjs --tag v2026.12.54`；本地构建与门禁结果见 `docs/CHANGELOG.md` / `docs/release-readiness.md`。
- 发布资产：Release `package.zip` 2360294 B / `d657f0c2fe3b73f926ed75a774899d29f7fe3b1bd71b4feda9b4e7688b3cd455`；sidecar 78 B / asset `eab5ee7c096b71e525ebcd2f89c8ae7fe0e695be0202f9c65af0ea3dfae7c34c`；provenance 13,792 B / `2d2c6b868db589698fb0b0d52a04e2fa5313c010846a545b62df4f7a413e0c5c`；本地 Windows 快照 2360294 B / `c184220e166e31a618f1c4e380070f6e187fae975d03176266538770247caaa7`（以 Release 为准）。

## v2026.12.53 发布记录（已发布，live 待同步）

- 源码版本：`2026.12.53`（已发布；live 待同步）。
- 发布/安装：v2026.12.53 已发布 GitHub Release（`package.zip` 2361390 B / SHA-256 `5a9c51e85046921d559c23a2dd3acdd33d37c9fd78f7be12260c60a567f4d00c`）；本机 live 同步由后续发布流程执行，公开 Release 与已安装版本须分别实查。
- 本版内容：阅读器正文段落两端对齐（仅正文段落）；阅读列宽自由拉伸——纸面左右拖拽手柄 + 外观面板自由宽度滑块（640–1600px）、px 读数、恢复默认并持久化到既有 ui prefs；移动/粗指针隐藏手柄与滑块。不改用户原始 Markdown，不改预算 JSON/门禁/测试基线，不改 lv-kit。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test`、`node scripts/bazaar-release-preflight.mjs --tag v2026.12.53`；本地构建与门禁结果见 `docs/CHANGELOG.md` / `docs/release-readiness.md`。
- 发布资产：Release `package.zip` 2361390 B / `5a9c51e85046921d559c23a2dd3acdd33d37c9fd78f7be12260c60a567f4d00c`；sidecar 78 B / asset `9874f5dad2923f035e39e4d75d19861eb5aeac3ced0ca22028f37064f0c3867f`；provenance 13,792 B / `a1896b5580f070b45a720917f610d593965cb10373d2dc8b29578b0f21079922`；本地 Windows 快照 2361390 B / `e37aa05572377b6029bbd8f8325e442869f795961105ec09b47e15fc6e4cd5d9`（以 Release 为准）。

## v2026.12.52 发布记录（已发布，live 待同步）

- 源码版本：`2026.12.52`（已发布；live 待同步）。
- 发布/安装：v2026.12.52 已发布 GitHub Release（`package.zip` 2358364 B / SHA-256 `5520b89c1059060d1c2fd339ded5c74e297eaff37c2d272f37d4fd8b4448fb47`）；本机 live 同步由后续发布流程执行，公开 Release 与已安装版本须分别实查。
- 本版内容：高亮/划线直转原位属性闪卡（G-07）；`docs/CURRENT-STATUS.md` 过期遗留指针清理（旧 §六 作废、`G-07` 已交付、`G-11` 保留待重评、已闭环项移除）；GitHub Actions 依赖组 6 项升级。不改用户原始 Markdown，不改预算 JSON/门禁/测试基线。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test`、`node scripts/bazaar-release-preflight.mjs --tag v2026.12.52`；本地构建与门禁结果见 `docs/CHANGELOG.md` / `docs/release-readiness.md`。
- 发布资产：Release `package.zip` 2358364 B / `5520b89c1059060d1c2fd339ded5c74e297eaff37c2d272f37d4fd8b4448fb47`；sidecar 78 B / asset `43cfaaa01c041082941a2f07afa6f62015243e8d8935f9832b07743ac10c47ff`；provenance 13,792 B / `b294a72fba9669a949334b282ef2cde756459624adf3d5a1edab67dd67f7c3f8`；本地 Windows 快照 2358364 B / `399080dac157f2f875e0b85c4657e2b9bfbced961d05f0a8db63c5d8e3801939`（以 Release 为准）。

## v2026.12.51 发布记录（已发布，live 待同步）

- 源码版本：`2026.12.51`（已发布；live 待同步）。
- 本版内容：v2026.12.51 统一发版之拾遗仓——移动端/粗指针自动聚焦守卫与阅读条/搜索/顶栏间距精修，A3 审计返修并瘦身全局 CSS、将分包 CSS 纳管只读预算门禁，同步 `lv-kernel-mcp` union `schema.type` 校验与 `lv-kit` 548af397 加固；不改用户原始 Markdown、不改 `bundle-budget.json`。

## v2026.12.50 发布记录（已发布，live 待同步）

- 源码版本：`2026.12.50`（已发布；live 待同步）。
- 本版内容：v2026.12.50 统一发版之拾遗仓——清零剩余 20 处裸中文（20→0）、修复移动端大纲复制按钮 44×44 真实触控热区，并新增只读内核 MCP 能力 `lv_glean`（`stats` / `list_inbox` / `search_items` / `get_item` 四个只读 action，SQL 实时属性为准、`get_item` 实时复核归属，思源 3.9.1 隔离 `/mcp` E2E 60/60 通过）；不改用户 Markdown、不改预算数值（`chunk-budget.json`/`bundle-budget.json` 未改）。

## v2026.12.48 发布记录（已发布，live 待同步）

- 源码版本：`2026.12.48`（已发布；live 待同步）。
- 本版内容：v2026.12.48 统一发版之拾遗仓——UI 现代化缩范围试点（级联等价去重、暖纸令牌化与裸琥珀收口、图标体系安全拆分与大纲热区、非外壳重模糊收敛）、移动端 390 实拍修复（设置开关/焦点环与阅读同步浮标）、共享 lv-kit T0 同步（document 实时 getDoc 瘦身、新增 lv-kernel-mcp 封装）；不改用户 Markdown、不改预算数值（`chunk-budget.json`/`bundle-budget.json` 未改）。

## v2026.12.43 发布记录（已发布，live 待同步）

- 源码版本：`2026.12.43`（已发布；live 待同步）。
- 发布/安装：v2026.12.28 已发布 GitHub Release（`package.zip` 2492848 B / SHA-256 `770af1ddccde5d2f4d4808e9c8c9f5ddb93b7f177e684d2fc7788fabcd05015e`）；本机 live 同步由后续发布流程执行，公开 Release 与已安装版本须分别实查。
- 本版内容：2026.12.43 第一波核心流程打磨——阅读/编辑模式切换防重入与取消令牌（记录 `reader.modeSwitch` 诊断事件）、抓取兜底粘贴全文与待核查导出/批量重试、长文截断提示与剪藏同步队列兜底；不改用户 Markdown，不改预算数值。
- v2026.12.42 历史本版内容：维护补丁（8 仓统一，维护性版本同步，无功能改动）；仅升级版本字段与发布文档。
- v2026.12.28 Release 实际构建（Linux CI，2026-12-18）：`dist/index.js` 609308 B、`dist/index.css` 574378 B、`package.zip` 2492848 B / SHA-256 `770af1ddccde5d2f4d4808e9c8c9f5ddb93b7f177e684d2fc7788fabcd05015e`（`package.zip.sha256` 已按 Release 回填）。
- 历史：v2026.12.22 Release 实际构建（Linux CI，2026-12-17）：`dist/index.js` 615303 B（gzip 197973 B）、`dist/index.css` 574378 B（gzip 77305 B）、`package.zip` 2487691 B / SHA-256 `ac6c4d3296139067066de384f86e9687034e99b9866436f1d4a7e2affda8ec30`。
- 验证口径：`pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`pnpm test` 结果以发版记录/CI 为准；本地构建 sidecar 仅供本地门禁，发行哈希以 tag CI 为准。
- 已知边界：隔离真机走查未在本轮执行（遵守不碰 6806/6807/live）；LP5（块助手/低频工作台拆包）仍 blocked，不在本版；`chunks/dock-panel.js` gzip 145,884 B vs 基线 173,650 B（余 27,766 B）；16 个分包与 `index.css` 全部低于已批准基线（raw 3,729,078 B、gzip 1,074,912 B），无预算调整；按需分包 `chunks/dock-panel.css` +4,484 B raw（877 B gzip）未纳入 chunk-budget.json。
- 下一步：live 同步与发版后复核由 lead 另行安排。

## 开放待办与历史归档（G0-3，2026-12-17）

- 当前开放待办只在本文件维护；历史 TODO/ROADMAP/backlog 池已移至 [docs/archive/README.md](archive/README.md)，原路径（除特殊说明外）保留短指针。
- 归档注记：已落地/需重评代表项：T-3548（阅读断点写回已接入 ReaderTab.svelte）已落地不再排期；T-3327 OCR 原「等待 3.8.7 正式版」条件已过时（当前宿主 3.9.0），仍属未开发但需重评。开放待办只在 docs/CURRENT-STATUS.md 维护。说明：`TODO.md` 因 CI `task:ledger --check` 契约已在发布前恢复原路径。

## v2026.12.42 发布记录（已发布，live 待同步）

- 承接 `v2026.12.41`：2026.12.42 维护补丁（8 仓统一，维护性版本同步，无功能改动）；本仓仅升级 `package.json`/`plugin.json`/`PLUGIN_VERSION`、中英文 README、CHANGELOG、当前状态、发布候选与就绪文档，不改功能/行为/预算。
- 以上为 v2026.12.42 已发布内容记录；Release 资产 `package.zip` 2344775 B / SHA-256 `b28e3a639560ec78c524e7dac3accc079ecd52c2fb40d0757cfbb1f203f4e18b`（tag CI Linux，release id 496753363，published 2026-12-25T00:18:26Z；`package.zip.sha256` 已按 Release 实际资产回写；provenance `release-provenance.json` 13,549 B / SHA-256 `75a4d645bef15c6a7b01affb766919a63b3d925533c9612e496c0e40ab037c5d`）；本地 Windows 快照 `package.zip` 2344775 B / SHA-256 `f23545ed236138b22fc60f3b3746cae3fd4c7b55169b14298e9228a55efb197d`（平台构建差异致哈希不同、以 Release 为准）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.41 发布记录（已发布，live 待同步）

- 承接 `v2026.12.40`：拾遗 2.0 阅读体验与可靠性根因修复——暖纸阅读主题浅/深、阅读工具栏自动收放状态机与动态高度无障碍、崩溃面包屑诊断环（global 单例/有界脱敏导出清空/error 即落盘）、统一候选对象键序根治周期 `dataChanges=[siyuan-glean]` 写索引循环（保留 0/1/1 写合并）；不改用户 Markdown，不改预算值；`package.json`/`plugin.json`/`PLUGIN_VERSION`/中英文 README/CHANGELOG/发布候选材料统一升级 `2026.12.41`。
- 以上为 v2026.12.41 已发布内容记录；Release 资产 `package.zip` 2345748 B / SHA-256 `9a61a72165e520198e3d2ab093a2c0be82782131e236f76498199b44122a6dae`（tag CI Linux，release id 496456736，published 2026-12-24T18:09:45Z；`package.zip.sha256` 已按 Release 实际资产回写；provenance `release-provenance.json` 13,549 B / SHA-256 `ee6cae028c277929b630f56eda92404aa56f6667cec1e93cb7f6c67362fef902`）；本地 Windows 快照 `package.zip` 2345748 B / SHA-256 `fc1b27dc7bb2c4fcc0edad753fad4994e6ae431c686b850ee85aee0bf1066aa6`（平台构建差异致哈希不同、以 Release 为准）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.40 发布记录（已发布，live 待同步）

- 承接 `v2026.12.39`：阅读页桌面四档 16/18/21/24（默认 18px）/移动四档 15/16/18/21 与外观 pill/更多菜单现代化，统计热力图流体可读横滚与切年 roving/闰年 54 列，派生索引未变跳过与同 tick 写合并、读完合并写，备份差异卡片与 AI 批量容器查询紧凑布局，以及复核修复；不改用户 Markdown，不改预算值；`package.json`/`plugin.json`/`PLUGIN_VERSION`/中英文 README/CHANGELOG/发布候选材料统一升级 `2026.12.40`。
- 以上为 v2026.12.40 已发布内容记录；Release 资产 `package.zip` 2336098 B / SHA-256 `302621981de5f57e4ae1ebc6a457e27d55519575bbea43a4bd43874e0db8b704`（tag CI Linux，release id 496084654；`package.zip.sha256` 已按 Release 实际资产回写；provenance `release-provenance.json` 13,549 B / SHA-256 `46b20d85aa8abca3e7695c6449f749a794f848f70f971288a3a263dfc1ab8eff`）；本地 Windows 快照 `package.zip` 2336098 B / SHA-256 `0bdbf87ab8563a9b65f5306bd498fae036903d23cef860cec7bc08aba8ccd0a1`（平台构建差异致哈希不同、以 Release 为准）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.39 发布记录（已发布，live 待同步）

- 承接 `v2026.12.38`：摘录卡整卡不再劫持键盘（正文/操作各自可达），暗色待读/改天文字对比度提升，伴生栏一级直达 AI 伴读与五阶分层，批注/闪卡/作者编辑脏稿关闭三选一并拦截外层关闭（`DirtyCloseBar`、`createFlashcardCloseController`）；不改用户 Markdown，不改预算值；`package.json`/`plugin.json`/`PLUGIN_VERSION`/中英文 README/CHANGELOG/发布候选材料统一升级 `2026.12.39`。
- 以上为 v2026.12.39 已发布内容记录；Release 资产 `package.zip` 2323717 B / SHA-256 `66e0d106ae7c62a48a5f5c645b9cc49603492e2c779c1b9a61b9e773747a3e35`（tag CI Linux，release id 495808537；`package.zip.sha256` 已按 Release 实际资产回写）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.38 发布记录（已发布，live 待同步）

- 承接 `v2026.12.37`：阅读与待复核体验修复——切换文章保持伴生栏选择（`readerCompanionTab` 持久化，fold 折叠页签自动刷新折叠节点），待复核队列移除二次确认与 8 秒撤销恢复（`restorePendingClip`），复制失败真实错误提示不再假成功；不改用户 Markdown，不改预算值；`package.json`/`plugin.json`/`PLUGIN_VERSION`/中英文 README/CHANGELOG/发布候选材料统一升级 `2026.12.38`。
- 以上为 v2026.12.38 已发布内容记录；Release 资产 `package.zip` 2320071 B / SHA-256 `b432171a9b067436c77c3302c824d5091b88d91ee0a5674c2bd89ff32bca7eb7`（tag CI Linux，release id 495464219；`package.zip.sha256` 已按 Release 实际资产回写）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.37 发布记录（已发布，live 待同步）

- 承接 `v2026.12.36`：同步小驴共享底座 AI 安全修复（显式/共享 Key 一律过 source 白名单、错误脱敏、等待浮层唯一 id/栈与焦点陷阱恢复）、8 个 legacy 分包 TypeScript 重建清零、B-01 速记安全加固与 focus-trap 修复；8 仓 `release.yml` 切换 `reusable-plugin-release` 模板；`package.json`/`plugin.json`/`PLUGIN_VERSION`/中英文 README/CHANGELOG/发布候选材料统一升级 `2026.12.37`。
- 以上为 v2026.12.37 已发布内容记录；Release 资产 `package.zip` 2318883 B / SHA-256 `fee53d9051964706491c353ff726afa16a7748bf5090553c2309a87889ad06f6`（tag CI Linux，release id 494511315；`package.zip.sha256` 已按 Release 实际资产回写）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.36 发布记录（已发布，live 待同步）

- 承接 `v2026.12.34`：同步共享底座批次 0 安全热修（vault/reconcile/块助手/AI 隐私/通知静默留档）与 release-gate files-schema hardBytes/棘轮预算修复；`package.json`/`plugin.json`/`PLUGIN_VERSION`/中英文 README/CHANGELOG/发布候选材料统一升级 `2026.12.36`。
- 以上为 v2026.12.36 已发布内容记录；Release 资产 `package.zip` 2318582 B / SHA-256 `cfc3565b8378dda465b597354b581ed0a2acfd54c16aad369facada19eb31b5d`（tag CI Linux，release id 493091349；`package.zip.sha256` 已按 Release 实际资产回写）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.34 发布记录（已发布，live 待同步）

- tag `v2026.12.33.1` 之后的本地提交：拾遗 12.34 四分支集成（`chore/158-glean-dead-tokens` + `fix/158-glean-reduced-motion` + `fix/158-glean-contrast` + `fix/158-glean-ink-fallback`，集成 HEAD `e94960a5`）——WP2 对比度 5 项达 AA 4.5、reduced-motion 统一与 `transition: all` 清理、死 token `--glean-gm-faint` 清理、待复核标题 `--glean-ink-2` 回退；不改用户 Markdown、不改预算 JSON/共享 kit。
- 以上为 v2026.12.34 已发布内容记录；Release 资产 `package.zip` 2331829 B / SHA-256 `55be77761a2b7300398da2ba75911994f9d28fd1aa147e2a4bcba918da754ad3`（tag CI Linux，release id 491277558；`package.zip.sha256` 已按 Release 实际资产回写）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.33.1 发布记录（已发布，live 待同步）

- tag `v2026.12.33` 之后的本地提交：鲸鱼批注 v3.1.0 适配 P0+P1（分支 `feat/glean-whale-comment-p0p1` `e504e4b` ff 并入，9 文件 +262/−72）——可用性门禁（已装 + `isActivated()` + 非版本阻断 + `handleAddComment`）与未激活/版本不兼容伴生栏降级提示；阅读态主批注路由（鲸鱼可用时选择条仅单个「🐋 批注」+ 点击切编辑恢复锚点，否则拾遗原生批注）；写回收敛（`setCommentTag`/`addReply`/`deleteReply`/`openCommentEditorForBlock` 等公开方法 + 3 处无公开 API 的受控 IAL/删块降级）、颜色映射统一（default/cyan/红→pink）、孤儿/原文档已删提示、`AnnotationEditorDialog` 回调注入；不改用户 Markdown、不改预算 JSON/共享 kit。
- 实机验证：家电脑真实思源 3.9.0 Electron `glean-whale` 自动实机验收场景（分支 `e504e4b` dist）PASS：22 项检查、7 张截图；未装鲸鱼原生批注可用并真实写入、未激活伴生栏降级+原生可用、试用/永久激活时选择条仅单个 🐋 批注并路由切编辑+选中文本锚点可见+`handleAddComment` 被调用、编辑↔阅读 3 轮切换无崩溃与 console/pageerror。
- 以上为 v2026.12.33.1 已发布内容记录；Release 资产 `package.zip` 2330781 B / SHA-256 `68a2e586ef1a050054914074b99257d08b69838777b783f7fada40874fa65f7b`（tag CI Linux，release id 490781030）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.33 发布记录（已发布，live 待同步）

- tag `v2026.12.32` 之后的本地提交：移动端空间与密度规范 v1 第二批（小驴拾遗）——待分拣/阅读库顶栏 53→48px、筛选摘要 46→40px、筛选触发器视觉 34px（真实 44px `::after` 热区）、卡片 126.4/147.1→109px、首屏可见 3→5 张、底部三按钮同行不换行、标题两行截断；320px 与 130% 字号无横向溢出，深浅主题回归通过，桌面 1440×900 像素一致；新增规则仅进入按需分包 `dist/chunks/dock-panel.css`（+4,484 B raw，未入 chunk-budget.json），新增 `tests/topic151-mobile-density.test.ts`。
- 以上为 v2026.12.33 已发布内容记录；Release 资产 `package.zip` 2334842 B / SHA-256 `e48d9f04a8b870a10a3c0898a469e2d166b0150a460bf71fc62889393a5d0bcc`（tag CI Linux，release id 490178005）；本机 live 同步与发布后复核由后续发布流程执行。

## v2026.12.32 发布记录（已发布，live 待同步）

- tag `v2026.12.31` 之后的本地提交：KIT P1 共享层与 CI 收口（KIT-01/06/07/08/13、统一 secret-host 单写入口、拾遗分包外置共享套件）；补充批 KIT-09/10/11/04/05（reader 释放与仅 404/405 回退、router/gate/ui-prefs 显式 owner 生命周期、notice 监听随 owner 启停、snackbar 先投递后隐藏、外部弹窗收拢默认关闭且只隐藏不代点）；拾遗 r9 hasSecret 语义与 bridge 多导入 stub 对齐。
- 以上为 v2026.12.32 已发布内容记录；Release 资产 `package.zip` 2333107 B / SHA-256 `6df995a8c1ce4f80afdc2a4f0c5edfd37737065778c84f70d5ef299dbfa99ac7`（tag CI Linux，release id 490011804）；本机 live 同步与发布后复核由后续发布流程执行。

## 遗留编号速查（本仓相关）

- 已发布 `v2026.12.28`：`K-01` 通知套件零行为瘦身、`K-02` 罗盘拆 `lv-kit-capture.js` 懒分包（备份/恢复归 `lv-kit-vault.js`）；`LP5`（块助手/低频工作台拆包）仍 blocked，不在本版。
- 已交付（本版 v2026.12.52 维护，PR #44 / main `c59a39e`）：`G-07` 划线直转原位属性闪卡（高亮/划线在闪卡已安装时复用 `confirmInPlaceFlashcard` 写 `custom-riff-title` 并入组、免建独立卡片文档；未安装闪卡与来源变化保留既有降级，原位写链失败不回退独立卡片）。
- 已发布 `v2026.12.29`：`G-01` ReaderTab 命令上下文（登记 `editors` 或读上下文注册表，不依赖 `{proto:true}`）、`G-02` 批注回复/清键改 `null` + 三处读改写补 `withDocLock`、`G-03`「读下一篇」排除当前篇 + 阅读条/上下文胶囊 44px、`G-12` `.glean-card__site-btn` ≥44px（阶段 1 G 系列，commit `85155a88`）；`Q-01` 层级令牌统一（弹层映射共享 `lv-z-modal 1300`，commit `435f2abb`）；以上均自 `v2026.12.29` 起已发布，不再列为本地候选。
- 后移/待重评：`G-11` OCR 复评仍后移（旧「等 3.8.7」条件已过时，需重评）；`P-08`（人脉）无原始定义，按 12.52 核对表建议作废/待 owner 重列。
- 旧闭环项（从旧后移清单移除）：`F-07`/`F-08` 已随 v2026.12.49（闪卡）、`E-06` 已随 v2026.12.49（考试）、`X-04` 已随 v2026.12.50（常用）交付；旧《12.22 遗留与验证债》§六 原件缺失，**已作废**，以 v2026.12.52 旧遗留核对表为准。

## 验收债 / NOT_TESTED 与已知验证边界

以下均为验证债，**不得写成 PASS**：
- 旧《12.22 遗留与验证债》§六 已作废（以 v2026.12.52 核对表为准）；旧「等 3.8.7」等条件性指针不再沿用，以下真机/真实服务缺口仍保留为未验收债。
- 12.22 走查 NOT_TESTED 清单（闪卡移动复习空态、管家引导横滑、桌面 3 子项）无拾遗专属夹具；本仓 12.22 隔离真机走查未执行（遵守不碰 6806/6807/live）。
- 真机/Android 模拟器：软键盘、返回键、旋转/安全区、`(hover:none)`、真实触摸惯性未验收（AVD `coolapk` 可用，Chrome 访问评审内核待试）。
- 真实服务与多端：真实 AI provider/额度、真实高德 Key（按既有裁定暂缓）、跨设备同步冲突、双物理设备验证未验收；不得用自动化/隔离夹具替代。
- `chunks/dock-panel.js` gzip 余量为零余量收口项（12.28 发布时余 61 B；本地候选先置换等量字节，不抬基线）。
