当前发布状态：`v2027.1.1` 已发布 GitHub Release（2027-01-02，release id 507092652，published 2027-01-02T01:02:53Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；上一版 `v2027.1.0` 已发布 GitHub Release（2027-01-01，release id 506655805，published 2027-01-01T16:20:03Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；本机 live 待同步。发行校验以 GitHub Release 实际资产为准。

## v2027.1.1 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,238,785 B / SHA-256 `823a40d4a4d2ba634b6c34b69038fb2ec725913d66f2142497747bb88398392e` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `c9ba03f8f7dcb6659bc1f94429c0535cd9eb41ccf613c6046e71cbe00469c0e0`；内容已按 Release 实际资产回写（`823a40d4a4d2ba634b6c34b69038fb2ec725913d66f2142497747bb88398392e  package.zip`） |
| Release `release-provenance.json` | 14,842 B / SHA-256 `13aaa0b64c373de31aa6f78e7dc9d293fd06b78a1184a7863d1dfdcf81291b49` |
| Release `index.css` / `index.js` | 569,319 B / digest `6b246dcf735275439979697705df9e19249f0160e1ec37249b04ba9e1a81dd86`；794,805 B / digest `d47375b7c1863e15f2b866703305b163248be3361a94f6a6a16f8a01b0d0bd83` |
| Release `plugin.json` | 3,597 B / digest `6cb5772b2de87950d9ef541a2525d9264aca4475f7fa17f9885eaaca99ed7557` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；本地门禁：`pnpm check`、`pnpm build`、`pnpm check:bundle`（chunk-budget 33 文件 PASS，raw 3,520,585 / gzip 902,223；bundle gzip 263,493 ≤ 277,868）、`GLEAN_REQUIRE_DIST=1 pnpm test` 2345/2345、ecosystem reliability 81/81、`repro:audit`、`perf:check`、`visual:check`、`check:release`、`test:ui`；预算配置未改动 |




## v2027.1.0 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,234,628 B / SHA-256 `d8a3a37ebbc220754318bf8cb2988ef36d2dd832aaa7d473d961f86f6c7aad60` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `a821e1f73e9310589f72699cbb6364acbc07c7fdc8851ecf2c89c62fd2b25234`；内容已按 Release 实际资产回写（`d8a3a37ebbc220754318bf8cb2988ef36d2dd832aaa7d473d961f86f6c7aad60  package.zip`） |
| Release `release-provenance.json` | 14,842 B / SHA-256 `219082b6e35d9a5bff53c897420936b64730fb16ff2941bf500832726e7b853a` |
| Release `index.css` / `index.js` | 569,422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`；784,913 B / digest `6b31c169208eeb9a6a411047ee2427d738de94e4d0bbf42688ea7f289095c934` |
| Release `plugin.json` | 3,597 B / digest `c09a550860cbf4f677b22d80dc996f3bb6afd34f8841b8307a3a9a3a7f7e61ab` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；本地 Windows TZ=UTC 快照 `package.zip` 2,234,635 B / SHA-256 `b8672ef910c8f52c6cfef1387a859f487a64cb37961539cbc6875bbad0098817`（与 Release 字节数差 7 B、散列不同，以 Release 为准）；预算配置未改动（仅经批准的 `chunks/settings.js` 例外） |



## v2026.12.75 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,228,663 B / SHA-256 `c3076d5c6188b2b2c23291bf1769cac9d71f24d3a9dfba82cd0b677caa8cf764` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `11af25de98b0dfdeda82eaa505b06ca054f70add0d15263a7a2043113ba9ba89`；内容已按 Release 实际资产回写（`c3076d5c6188b2b2c23291bf1769cac9d71f24d3a9dfba82cd0b677caa8cf764  package.zip`） |
| Release `release-provenance.json` | 14,846 B / SHA-256 `6b59caf64dacb5982fc31cf8eb34bc6b28b704d6490e6f976c93be0c99cbd15e` |
| Release `index.css` / `index.js` | 569,422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`；780,719 B / digest `8a71f7946f1522b43c318b3b76b7d37ae6b15a417c83ef5712ceb67919c3cc37` |
| Release `plugin.json` | 3,599 B / digest `9932f0a4e7eab9dc6407307db0bbdaf555224c22e91c6169d22d123a7df9293f` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；本地 Windows TZ=UTC 快照 `package.zip` 2,228,371 B / SHA-256 `ce825193ad6bc270405ba78ff2dd1e5740173d8b3b1e086d1fec4ac13d39e9f7`（与 Release 字节数差 292 B、散列不同，以 Release 为准）；预算配置未改动（仅经批准的 `chunks/settings.js` 例外） |



## v2026.12.74 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,228,363 B / SHA-256 `f7d1036e458b145e6955f457d66cb46750e84a2c3ca180430675715a6f6a8709` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `53f326a49b00a1785db93008fb5bdead357d9b0f99dfd4f1b216326a73539033`；内容已按 Release 实际资产回写（`f7d1036e458b145e6955f457d66cb46750e84a2c3ca180430675715a6f6a8709  package.zip`） |
| Release `release-provenance.json` | 14,846 B / SHA-256 `295eb661717b6b4dd808d5ceea1f4fb707d5df8ccfc3333f437026cb8f09a2cb` |
| Release `index.css` / `index.js` | 569,422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`；780,676 B / digest `0bd2ad8f62f884cc1b6c0e546042d31261e47498b016327b57636ebf1ebdd935` |
| Release `plugin.json` | 3,599 B / digest `1313ee455ffd1ef4f772ffe6cfc16fa40254e33685e9c17cc626b90c9d454102` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；本地 Windows TZ=UTC 快照 `package.zip` 2,228,157 B / SHA-256 `22d304d689c60f1429beea9f141cd8228c6581a5c2c7ff5542d51c48655df86f`（与 Release 字节数差 206 B、散列不同，以 Release 为准）；预算配置未改动（仅经批准的 `chunks/settings.js` 例外） |



## v2026.12.72 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,228,169 B / SHA-256 `b7433477e7010ca450562ee0f6f12b505f99e3028c747afeee0e48702a7941fe` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `5fda5da15bac1b359e24f65a82a658516a79b8cd710b62c5115a57d8b3fee0f8`；内容已按 Release 实际资产回写（`b7433477e7010ca450562ee0f6f12b505f99e3028c747afeee0e48702a7941fe  package.zip`） |
| Release `release-provenance.json` | 14,846 B / SHA-256 `b79e14d4bf9a5622fb8a1b4ddcff810985f244be67050444c0399bfcac403d45` |
| Release `index.css` / `index.js` | 569,422 B / digest `e18db821190472ff0e301c9aa8c97182b75e0686d1e073d549d733730436d6f1`；780,680 B / digest `67bf852ffba50e09925d965d01b504f78ddb887a4e2a650aeaed0bff7d3bc09d` |
| Release `plugin.json` | 3,599 B / digest `58e36b5ea32869b609f8e7aa4303f0092df804e06bf50d333b1a11f0fe95408f` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动（仅经批准的 `chunks/settings.js` 例外） |

## v2026.12.71 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,219,053 B / SHA-256 `6c21d3f69909c926d0e773fa96a838112c8873e0ec3126634d1d24a45d841318` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `9b3fe06cf68b07e1dfd6ccb6c6ef0aba1f7af244bc0c90963c99e3d89efd0dc2`；内容已按 Release 实际资产回写（`6c21d3f69909c926d0e773fa96a838112c8873e0ec3126634d1d24a45d841318  package.zip`） |
| Release `release-provenance.json` | 14,846 B / SHA-256 `9d26f064d8fb710aa7ea2747bdfc81beea4db75110b57781b36fdece7f6335c8` |
| Release `index.css` / `index.js` | 569,419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`；777,158 B / digest `2d5a2af9d8aa3ed391a594cb8eac7d82ea4958faa5f35434bcfd93208e509b69` |
| Release `plugin.json` | 3,599 B / digest `cc5fc586e6ca6fdec7eb93e6bd56b190c67dbba925fb893fcfa9f0226fd7a48f` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动（仅经批准的 `chunks/settings.js` 例外） |
## v2026.12.70 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,189,653 B / SHA-256 `6b6591070eed529ec1149bd638378b794c542071105acfd4a8d1451b8c6ad2c5` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `fcc8623fa52262a4e9da33a2e228fcf3fbc324308dd97b58e1815c30186e2032`；内容已按 Release 实际资产回写（`6b6591070eed529ec1149bd638378b794c542071105acfd4a8d1451b8c6ad2c5  package.zip`） |
| Release `release-provenance.json` | 14,844 B / SHA-256 `eb179999762e06ef4f178598c986b3007f50aa604d8a9d017acf8b22e106e55b` |
| Release `index.css` / `index.js` | 569,419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`；773,941 B / digest `138eb2c06dea9090a03344f63bc2ba9f7d3aaabff7b85ae7e8f75498f77bd76e` |
| Release `plugin.json` | 3,599 B / digest `509fce361ef4db0ed86322be8838fcd5b5d52ce46822133abadac368f4885d57` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |
## v2026.12.69 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,183,244 B / SHA-256 `0db46829727aa8206b1f9a09afb5810efa482d1e71da05ed21484fed16e4be86` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `ce008a5dc84d35e49b2603c8d2c43948648c7bdece45740444eab13db8045ddb`；内容已按 Release 实际资产回写（`0db46829727aa8206b1f9a09afb5810efa482d1e71da05ed21484fed16e4be86  package.zip`） |
| Release `release-provenance.json` | 14,573 B / SHA-256 `34f6c0f767dc1c697b5097f6cf017e0a2990b04fbf5a25524dad9fb0c11ffb36` |
| Release `index.css` / `index.js` | 569,419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`；775,732 B / digest `21f2f7a3cfc2e557e24d6188bfef524b6235ba062b5b235e4041fd6625cd8441` |
| Release `plugin.json` | 3,566 B / digest `28c2ca7d5592ead824aac7b97fd9c33f8bfc33837f6b00f8d729bb3805c42703` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |

## v2026.12.68 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,180,645 B / SHA-256 `e64cf7bd8b2c0419f8b7448b6a3b07e38c4e6f16de1ef6110d4952b85275f0e5` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `b959676f81d97c3c85f6068b6579dbee242d19da6893734bf97d16009eb852d3`；内容已按 Release 实际资产回写（`e64cf7bd8b2c0419f8b7448b6a3b07e38c4e6f16de1ef6110d4952b85275f0e5  package.zip`） |
| Release `release-provenance.json` | 14,573 B / SHA-256 `465906edcf424b8193a78a6c2a60729f60daf16fcc59dc4f0ee943d24e0cf949` |
| Release `index.css` / `index.js` | 569,419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`；781,532 B / digest `832e9df500828d68b9fbd471b1f427b2c8d26072833e369135fa1e8f6011a1bb` |
| Release `plugin.json` | 3,566 B / digest `d60a6f12df765c70da7e4e4ecd967f5bc6ce7203862d8cde0a58c174b9bc16ee` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |

## v2026.12.67 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,180,826 B / SHA-256 `ec81992b624a6201544a1124e4f651f8085613132b35932163de649c405ccbb6` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `922345c6aa253ce1ba87f1411736708acc553f7db9abc3888f2e4d6c2f7e0058`；内容已按 Release 实际资产回写（`ec81992b624a6201544a1124e4f651f8085613132b35932163de649c405ccbb6  package.zip`） |
| Release `release-provenance.json` | 14,573 B / SHA-256 `86b301f69d08a8b94b22ce105352e5a40c3b488baa57cc497e860a5f88d81f67` |
| Release `index.css` / `index.js` | 569,419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`；781,535 B / digest `665ab91149bcd83fdf2bec9a06e4190b8dc7b2317b0dd0215078f3c65f9d4b5e` |
| Release `plugin.json` | 3,566 B / digest `063479589bd978bbcba80d7e85e173e34191bc214aa483778e1384a554b07269` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |

## v2026.12.66 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,179,774 B / SHA-256 `e6045185f990779c72d9ff5433c489f8bab3d0bad328cd2790757f6ed7b2ecae` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `d2de4a772da03a5502f08273f38048c6c4eeb3d01afea0374eea262aac5e3e1b`；内容已按 Release 实际资产回写（`e6045185f990779c72d9ff5433c489f8bab3d0bad328cd2790757f6ed7b2ecae  package.zip`） |
| Release `release-provenance.json` | 14,573 B / SHA-256 `c4ac03b6983692ab064140bb46d71d873a543ca7d137d61a7b5a650c469c05cb` |
| Release `index.css` / `index.js` | 569,419 B / digest `fb2e83c95cbfd3edde579d9aa008ee1bd91e200f2c5280446609a782213b7a8d`；779,733 B / digest `0fb11417bffdd9684231388f5e1266326f6b2883dd53af433eff293f8fedcaf5` |
| Release `plugin.json` | 3,566 B / digest `9e9ce14910624e29db378f4382701e377b6f5abc856f64e1519638179eefd001` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |

## v2026.12.65 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,170,475 B / SHA-256 `68fd1557d125ceb37802ecdfacc163bccffa1b8dfe2050b6e616f1c41022ae6e` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `ae1b0b10db605000a63921c200dcbd551674dda33597466b053530cf26544ccd`；内容已按 Release 实际资产回写（`68fd1557d125ceb37802ecdfacc163bccffa1b8dfe2050b6e616f1c41022ae6e  package.zip`） |
| Release `release-provenance.json` | 14,314 B / SHA-256 `6186355277005ae8d1c6654e08b57244bdb37f8b5c4ffaa6eb3ea3678c38c063` |
| Release `index.css` / `index.js` | 569,457 B / digest `d5c2498df7dd910ee7954f221d57a2f658d4894f4b4412080f9e3866b7451fd5`；772,567 B / digest `48decff77caea1e4ff0a72cf58216ac2f9700ab14b9eafe02f7bacdfa765176a` |
| Release `plugin.json` | 3,539 B / digest `7a8c63797b5bf1aacd04347837296dca4a4644de4abc9bcfea747000dd697d73` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |

## v2026.12.64 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,165,210 B / SHA-256 `75f40c909cb8335b1a6d82ef618df3ada41aed4925a670ad5150893e80e0f6db` |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `ca8dbe7a2248452c2ecacb69627a1994a5756c0934f5d7e65a80e2d1775963a3`；内容已按 Release 实际资产回写（`75f40c909cb8335b1a6d82ef618df3ada41aed4925a670ad5150893e80e0f6db  package.zip`） |
| Release `release-provenance.json` | 14,314 B / SHA-256 `1b159af486afbd107a37ec7d801eccc0e292444a235c9814c569f138c1aea25d` |
| Release `index.css` / `index.js` | 569,457 B / digest `d5c2498df7dd910ee7954f221d57a2f658d4894f4b4412080f9e3866b7451fd5`；765,930 B / digest `05d10d08453ec6b503ccc291c591013cfcb72c1080bc5f994f873569df75cf74` |
| Release `plugin.json` | 3,539 B / digest `3bd99fc3694c4a923412d695a0004f10fe86d498a82dce59acc079d95e903a1d` |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |

## v2026.12.62 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,163,992 B / SHA-256 `4346e038d0a1d30abfce6363a01e5e92a94c80079236f74cd6668e057cb0c082` |
| 本地 Windows 快照 `package.zip` | 2,163,992 B / SHA-256 `4346e038d0a1d30abfce6363a01e5e92a94c80079236f74cd6668e057cb0c082`（与 Release 跨平台逐字节一致） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `adedc6b61b42f01485cc62955d9b4d6cb821a5b15da683cd9984dd4156477ab8`；内容已按 Release 实际资产回写（`4346e038d0a1d30abfce6363a01e5e92a94c80079236f74cd6668e057cb0c082  package.zip`） |
| Release `release-provenance.json` | 14,314 B / SHA-256 `7bc2655b67d80c7b26297cfa0b9934f210c0ef9105f15c65ffb193e682d13327` |
| 本地 `dist/index.js` / `dist/index.css` | 765,777 B raw / 252,408 B gzip；570,603 B raw |
| 本地 `dist/kernel.js` / `dist/plugin.json` | 33,165 B；3,539 B（version 2026.12.62） |
| 分包/CSS 文件 + 全局 CSS | 33 文件 raw 3,428,057 B / gzip 870,863 B，全部 only-decrease PASS |
| 主包预算 | 252,408 B ≤ 277,868 B（ratchet 余 25,460 B；hard 320,000 B 余 67,592 B） |
| 全量测试 | `pnpm test` 2284 tests / 2283 pass / 0 fail / 1 skipped |
| 门禁 | `pnpm check`（0 errors / 0 warnings）、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs` exit 0（`!important 1455/1459`，position:fixed 17/17）、`bazaar-release-preflight --tag v2026.12.62` BAZAAR_PREFLIGHT_OK（listed=2026.12.61，zip=2163992B）、devkit `bazaar-check --version 2026.12.62` BAZAAR_GATE_OK（issues=0，entries=55） |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |


## v2026.12.61 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,229,137 B / SHA-256 `eb6541c87c6be8000c654ede7b084b298fa2a00e65d7d46ef2179baaed9a16f5` |
| 本地 Windows 快照 `package.zip` | 2,229,137 B / SHA-256 `eb6541c87c6be8000c654ede7b084b298fa2a00e65d7d46ef2179baaed9a16f5`（与 Release 跨平台逐字节一致） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `d703f984987c39894c5968df2f5b979b91e45a095bfce5f377b193292db3e4cb`；内容已按 Release 实际资产回写（`eb6541c87c6be8000c654ede7b084b298fa2a00e65d7d46ef2179baaed9a16f5  package.zip`） |
| Release `release-provenance.json` | 14,314 B / SHA-256 `0301e1a25ee7d42e1a496f8e12d353b9e2c04f24d6c708f6794b4b86e7562a4a` |
| 本地 `dist/index.js` / `dist/index.css` | 770,571 B raw / 254,048 B gzip；570,603 B raw |
| 本地 `dist/kernel.js` / `dist/plugin.json` | 33,165 B；3,539 B（version 2026.12.61） |
| 分包/CSS 文件 + 全局 CSS | 33 文件 raw 3,639,868 B / gzip 935,352 B，全部 only-decrease PASS |
| 主包预算 | 254,048 B ≤ 277,868 B（ratchet 余 23,820 B；hard 320,000 B 余 65,952 B） |
| 全量测试 | `pnpm test` 2279 tests / 2278 pass / 0 fail / 1 skipped；`pnpm test:ecosystem:reliability` 81/81 |
| 门禁 | `pnpm check`（0 errors / 0 warnings）、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs` exit 0（`!important 1455/1459`，position:fixed 17/17）、`bazaar-release-preflight --tag v2026.12.61` BAZAAR_PREFLIGHT_OK（listed=2026.12.60，zip=2229137B）、devkit `bazaar-check --version 2026.12.61` BAZAAR_GATE_OK（issues=0，entries=55） |
| 说明 | Release 实际资产与 `package.zip.sha256` 已回写；预算配置未改动 |

## v2026.12.60 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,196,910 B / SHA-256 `242a6f93bbf7114c25a1a16b0a1ac4ba45c746e465470979d3bc45914f26f197` |
| 本地 Windows 快照 `package.zip` | 2,196,910 B / SHA-256 `7a3e4d2e99e0888c6f90c5da6094d7d72cfb4a643841608fbfd4efe862fa2c5f`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `26bc9e7c9771e30302d7ee3a68caf259fb2b26ad9e3fc44639c9725c6540dfbe`；内容已按 Release 实际资产回写（`242a6f93bbf7114c25a1a16b0a1ac4ba45c746e465470979d3bc45914f26f197  package.zip\n`） |
| Release `release-provenance.json` | 13,780 B / SHA-256 `b284cb153532a534e51fdc5419776ee3e99dc0f039b23583456af3886b356951` |
| Release 独立资产 | `index.css` 570,886 B / `64fb748605314e52a31688e7c3cedfe5e2f05389fe0752c1049d6fe8cb75b35d`；`index.js` 769,601 B / `dcd515b77d84b59ab5f4925da4223945f3907d17f735a7155b64e8a998f73325`；`plugin.json` 3,478 B / `a7ac9c2a001d6a1969615fd62a822936feab462b9754a60c169669285793622e` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.60`，`dist/plugin.json` 含 2026.12.60） |
| 本地快照 `dist/index.js` | 769601 B raw / 253689 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 570886 B raw |
| 本地快照 31 个分包/CSS 文件 + 全局 CSS | raw 3550500 B / gzip 903615 B，全部 within only-decrease ratchet |
| 主包预算 | 253689 B ≤ 277,868 B（ratchet 余 24,179 B） |
| 全量测试 | `pnpm test` 2279 tests / 2278 pass / 0 fail / 1 skipped；`pnpm test:ecosystem:reliability` 81/81 |
| 门禁 | `pnpm check`、`pnpm build`、`pnpm check:bundle`、`pnpm check:release`、`node scripts/check-redlines.mjs` exit 0、bazaar preflight BAZAAR_PREFLIGHT_OK、devkit bazaar-check BAZAAR_GATE_OK |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## v2026.12.57 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,197,750 B / SHA-256 `e67fb5b0063269ddd3e09bb9e06c866842f053e724598e90c46666d39c820da6` |
| 本地 Windows 快照 `package.zip` | 2,197,750 B / SHA-256 `933e1f53d61a5b5b8920fb9f1f3a5a85d8112830979bcfe0f25111bc13d9a3ed`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `ba489f33861da217fbe74fca9380e39c510dd8bd1a59c9341a6347d2c8d73e10`；内容已按 Release 实际资产回写（`e67fb5b0063269ddd3e09bb9e06c866842f053e724598e90c46666d39c820da6  package.zip\n`） |
| Release `release-provenance.json` | 13,780 B / SHA-256 `3745638e91d015d668fde0e835a646fe0f8863097a42513d47bdfa4ff89f9199` |
| Release 独立资产 | `index.css` 570,886 B / `64fb748605314e52a31688e7c3cedfe5e2f05389fe0752c1049d6fe8cb75b35d`；`index.js` 766,498 B / `b231f2d15286b4e215ad71bbbe86e4066f71f73daf24cd58734560020ae447a7`；`plugin.json` 3,452 B / `31fbb30f2632cda0da3d8f6c6cbb41992ff523abbf8dc8419bd8832b1b3cee50` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.57`，`dist/plugin.json` 含 2026.12.57） |
| 本地快照 `dist/index.js` | 766498 B raw / 252667 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 570886 B raw / 77045 B gzip |
| 本地快照 31 个分包/CSS 文件 + 全局 CSS | raw 3543565 B / gzip 901426 B，全部 within only-decrease ratchet |
| 主包预算 | 252667 B ≤ 277,868 B（ratchet 余 25,201 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## v2026.12.56 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,372,446 B / SHA-256 `a77c3114d083bfb44ac72644394b3c0e250dcb2bbc5283a6bddb443a06143464` |
| 本地 Windows 快照 `package.zip` | 2,372,446 B / SHA-256 `bd7e58fc5539ba77627816c62e04a380176431a5d1fdf47231c13523349955af`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `9615af42d51d93874a8c61c33bb4f179bd1f22793686003d28181048a58f954a`；内容已按 Release 实际资产回写（`a77c3114d083bfb44ac72644394b3c0e250dcb2bbc5283a6bddb443a06143464  package.zip\n`） |
| Release `release-provenance.json` | 13,792 B / SHA-256 `69f9ed947be6a47e2298716f7a67cea49e9966ae80b5c8edc2b95e7208ab8272` |
| Release 独立资产 | `index.css` 570,898 B / `0551981b638c50683e0ad321147a5065473d1054afdcb503545e4b828baa240c`；`index.js` 675,946 B / `5301f86542b6278bd2e7f53436be5aa8b1cf6aaf09e9f6b36e008af3bd8d8029`；`plugin.json` 3,452 B / `61e7440286e21f5467ef0c763e9a84ab6ce9aab378a2b1e921a4a160e0f084ff` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.56`，`dist/plugin.json` 含 2026.12.56） |
| 本地快照 `dist/index.js` | 675946 B raw / 220476 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 570898 B raw / 77045 B gzip |
| 本地快照 31 个分包/CSS 文件 + 全局 CSS | raw 3928582 B / gzip 1108922 B，全部 within only-decrease ratchet |
| 主包预算 | 220476 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 57392 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar（2372446 B / `bd7e58fc…`） |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2252 tests / 2251 pass / 0 fail / 1 skipped |
| `pnpm build` | PASS | 生成 `dist/`（含 `dist/kernel.js`）+ `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 220476 B ≤ 277,868 B；31 文件 raw 3928582 B / gzip 1108922 B |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| `pnpm test:ecosystem:reliability` | PASS | 81/81 |
| `release.py bazaar-check --version 2026.12.56` | PASS | `BAZAAR_GATE_OK`（repo xiaolv-suite/siyuan-glean，listedVersion 2026.12.54，entries=53，bytes=2372446） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.56` |
| GitHub Release | 已发布 | v2026.12.56，release id 501754043（tag CI Linux），published 2026-12-29T02:16:08Z |

当前发布状态：`v2026.12.54` 已发布 GitHub Release（2026-12-28，release id 501165022，published 2026-12-28T16:41:22Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；本机 live 待同步。本地 Windows 候选构建（2026-12-28，分支 `release/2026.12.54-glean`）快照留档如下，发行校验最终以 GitHub Release 实际资产为准。

## v2026.12.54 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,360,294 B / SHA-256 `d657f0c2fe3b73f926ed75a774899d29f7fe3b1bd71b4feda9b4e7688b3cd455` |
| 本地 Windows 快照 `package.zip` | 2,360,294 B / SHA-256 `c184220e166e31a618f1c4e380070f6e187fae975d03176266538770247caaa7`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `eab5ee7c096b71e525ebcd2f89c8ae7fe0e695be0202f9c65af0ea3dfae7c34c`；内容已按 Release 实际资产回写（`d657f0c2fe3b73f926ed75a774899d29f7fe3b1bd71b4feda9b4e7688b3cd455  package.zip\n`） |
| Release `release-provenance.json` | 13,792 B / SHA-256 `2d2c6b868db589698fb0b0d52a04e2fa5313c010846a545b62df4f7a413e0c5c` |
| Release 独立资产 | `index.css` 570,898 B / `0551981b638c50683e0ad321147a5065473d1054afdcb503545e4b828baa240c`；`index.js` 673,076 B / `373635a2211c4635f561e380903e49e816741250c27a1edb90c198d3fba96eda`；`plugin.json` 3,452 B / `32d2793c9a293252d1f2f957b1678486758417f04ca2b7979251d7dec31ed7a9` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.54`，`dist/plugin.json` 含 2026.12.54） |
| 本地快照 `dist/index.js` | 673076 B raw / 219273 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 570898 B raw / 77045 B gzip |
| 本地快照 31 个分包/CSS 文件 + 全局 CSS | raw 3904084 B / gzip 1098334 B，全部 within only-decrease ratchet |
| 主包预算 | 219273 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 58595 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar（2360294 B / `c184220e…`） |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2244 tests / 2243 pass / 0 fail / 1 skipped |
| `pnpm build` | PASS | 生成 `dist/`（含 `dist/kernel.js`）+ `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 219273 B ≤ 277,868 B；31 文件 raw 3904084 B / gzip 1098334 B |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| `pnpm test:ecosystem:reliability` | PASS | 81/81 |
| `bazaar-release-preflight --tag v2026.12.54` | PASS | `BAZAAR_PREFLIGHT_OK repo=xiaolv-suite/siyuan-glean version=2026.12.54 listed=2026.12.53 zip=2360294B` |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.54` |
| GitHub Release | 已发布 | v2026.12.54，release id 501165022（tag CI Linux），published 2026-12-28T16:41:22Z |

当前发布状态：`v2026.12.53` 已发布 GitHub Release（2026-12-28，release id 500586615，published 2026-12-28T08:54:02Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；本机 live 待同步。本地 Windows 候选构建（2026-12-28，分支 `release/2026.12.53-glean`）快照留档如下，发行校验最终以 GitHub Release 实际资产为准。

## v2026.12.53 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,361,390 B / SHA-256 `5a9c51e85046921d559c23a2dd3acdd33d37c9fd78f7be12260c60a567f4d00c` |
| 本地 Windows 快照 `package.zip` | 2,361,390 B / SHA-256 `e37aa05572377b6029bbd8f8325e442869f795961105ec09b47e15fc6e4cd5d9`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `9874f5dad2923f035e39e4d75d19861eb5aeac3ced0ca22028f37064f0c3867f`；内容已按 Release 实际资产回写（`5a9c51e85046921d559c23a2dd3acdd33d37c9fd78f7be12260c60a567f4d00c  package.zip\n`） |
| Release `release-provenance.json` | 13,792 B / SHA-256 `a1896b5580f070b45a720917f610d593965cb10373d2dc8b29578b0f21079922` |
| Release 独立资产 | `index.css` 568,754 B / `5720091802e1ef5d47812cd289d7dc80c4c5cdcf622d9eb17e2f6da6f227954b`；`index.js` 676,719 B / `af90bad497161e68626e6800ae91963603a5aa7999c23fc748b99902d58b35d9`；`plugin.json` 3,452 B / `272bfe2ddb8413eeec1c45d3c3a7fbbd8deb4f656bbff7148cec3d29e635c97c` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.53`，`dist/plugin.json` 含 2026.12.53） |
| 本地快照 `dist/index.js` | 676719 B raw / 220576 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 568754 B raw / 76648 B gzip |
| 本地快照 31 个分包/CSS 文件 + 全局 CSS | raw 3896383 B / gzip 1100798 B，全部 within only-decrease ratchet |
| 主包预算 | 220576 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 57292 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar（2361390 B / `e37aa055…`） |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2236 tests / 2235 pass / 0 fail / 1 skipped |
| `pnpm build` | PASS | 生成 `dist/`（含 `dist/kernel.js`）+ `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 220576 B ≤ 277,868 B；31 文件 raw 3896383 B / gzip 1100798 B |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| `pnpm test:ecosystem:reliability` | PASS | 81/81 |
| `bazaar-release-preflight --tag v2026.12.53` | PASS | `BAZAAR_PREFLIGHT_OK repo=xiaolv-suite/siyuan-glean version=2026.12.53 listed=2026.12.52 zip=2361390B` |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.53` |
| GitHub Release | 已发布 | v2026.12.53，release id 500586615（tag CI Linux），published 2026-12-28T08:54:02Z |

当前发布状态：`v2026.12.52` 已发布 GitHub Release（2026-12-28，release id 500408658，published 2026-12-28T05:43:57Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；本机 live 待同步。本地 Windows 候选构建（2026-12-28，分支 `release/2026.12.52-glean`）快照留档如下，发行校验最终以 GitHub Release 实际资产为准。

## v2026.12.52 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,358,364 B / SHA-256 `5520b89c1059060d1c2fd339ded5c74e297eaff37c2d272f37d4fd8b4448fb47` |
| 本地 Windows 快照 `package.zip` | 2,358,364 B / SHA-256 `399080dac157f2f875e0b85c4657e2b9bfbced961d05f0a8db63c5d8e3801939`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `43cfaaa01c041082941a2f07afa6f62015243e8d8935f9832b07743ac10c47ff`；内容已按 Release 实际资产回写（`5520b89c1059060d1c2fd339ded5c74e297eaff37c2d272f37d4fd8b4448fb47  package.zip\n`） |
| Release `release-provenance.json` | 13,792 B / SHA-256 `b294a72fba9669a949334b282ef2cde756459624adf3d5a1edab67dd67f7c3f8` |
| Release 独立资产 | `index.css` 566,999 B / `5c758733daf0c5151fccd4b2c312ddd6fc1515a3a3a88f20c341022bd395290f`；`index.js` 676,468 B / `4e9efaa1957f6c5f879dd8f49bb69c1305f5f235deb38dae1d3269798d5b826b`；`plugin.json` 3,452 B / `c6ec7f2f60756b5c9bb6b1b40028c4fb041f6efb01fd74a9146b4fcb1d31c9ba` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.52`，`dist/plugin.json` 含 2026.12.52） |
| 本地快照 `dist/index.js` | 676468 B raw / 220468 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 566999 B raw / 76265 B gzip |
| 本地快照 31 个分包/CSS 文件 + 全局 CSS | raw 3887773 B / gzip 1098357 B，全部 within only-decrease ratchet |
| 主包预算 | 220468 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 57400 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar（2358364 B / `399080da…`） |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2235 tests / 2234 pass / 0 fail / 1 skipped |
| `pnpm build` | PASS | 生成 `dist/`（含 `dist/kernel.js`）+ `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 220468 B ≤ 277,868 B；31 文件 raw 3887773 B / gzip 1098357 B |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| `pnpm test:ecosystem:reliability` | PASS | 81/81 |
| `bazaar-release-preflight --tag v2026.12.52` | PASS | `BAZAAR_PREFLIGHT_OK repo=xiaolv-suite/siyuan-glean version=2026.12.52 listed=2026.12.51 zip=2358364B` |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.52` |
| GitHub Release | 已发布 | v2026.12.52，release id 500408658（tag CI Linux），published 2026-12-28T05:43:57Z |

## v2026.12.51 已发布资产与门禁（Release 回写）

## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2,354,316 B / SHA-256 `5960f98420f5b2835dbe12d53de2a9865ed19d8eb6f5a650d1ffb5bd0e87e44c` |
| 本地 Windows 快照 `package.zip` | 2,354,316 B / SHA-256 `c541fc7288c7e089f9331203230c9280e4626f90b0cdc7a96ebb1cbff7349052`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `16ce395fb248d13596997e8d8d3b2745cccd8b5fa35e3e84cc9b69f5c26c4a52`；内容已按 Release 实际资产回写（`5960f98420f5b2835dbe12d53de2a9865ed19d8eb6f5a650d1ffb5bd0e87e44c  package.zip\n`） |
| Release `release-provenance.json` | 13,792 B / SHA-256 `52ce207bd1522ad70a0c722d3d57cc71ea9489e2e732f86b3502c50e6dd274d8` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.51`，`dist/plugin.json` 含 2026.12.51） |
| 本地快照 `dist/index.js` | 676468 B raw / 220468 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 566999 B raw / 76265 B gzip |
| 本地快照 31 个分包/CSS 文件 + 全局 CSS | raw 3875224 B / gzip 1094398 B，全部 within only-decrease ratchet |
| 主包预算 | 220468 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 57400 B） |
| 预算配置 | `bundle-budget.json` 未改动；A3 同步 `chunk-budget.json` CSS 条目 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| GitHub Release | 已发布 | v2026.12.51，release id 500171030（tag CI Linux），published 2026-12-28T00:34:03Z |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2232 tests / 2231 pass / 0 fail / 1 skipped |
| `pnpm build` | PASS | 生成 `dist/`（含 `dist/kernel.js`）+ `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 220468 B ≤ 277,868 B；31 文件 raw 3875224 B / gzip 1094398 B |
| `pnpm check:chunks` | PASS | 31 files within only-decrease ratchet（raw 3875224 B / gzip 1094398 B） |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.51` |

历史发布状态：`v2026.12.50` 已发布 GitHub Release（2026-12-27，release id 499498658，published 2026-12-27T11:55:16Z；tag CI Linux），`package.zip.sha256` 已按 Release 实际资产回写；本机 live 待同步。本地 Windows 候选构建（2026-12-27，分支 `chore/release-2026.12.50`）快照留档如下，发行校验最终以 GitHub Release 实际资产为准。
## 产物快照

| 项目 | 实测值 |
| --- | --- |
| Release `package.zip` | 2353820 B / SHA-256 `fa5a5cd31b24717426990ec5d583e071e9f818f8253c43ebcb4daba23dad3d4c` |
| 本地 Windows 快照 `package.zip` | 2353820 B / SHA-256 `13f73db1b8de4b455f7e95b179fc579505f4dc327086165008f5ee1c6f560384`（平台构建差异，大小相同、哈希不同，以 Release 为准） |
| Release `package.zip.sha256` | 78 B，asset SHA-256 `8aa0cb1f3124ce0a3e76d05f1aaf92aee5d6b2475c89597742a03736d06809fa`；内容已按 Release 实际资产回写（`fa5a5cd31b24717426990ec5d583e071e9f818f8253c43ebcb4daba23dad3d4c  package.zip\n`） |
| Release `release-provenance.json` | 13,792 B / SHA-256 `a99cd77b26b8c30d49e1389e5d1f1018a2cf9ff953bcc499fbd735b62fd0871d` |
| 本地快照包内元数据 | 已回填（`plugin.json.version = 2026.12.50`，`dist/plugin.json` 3391 B） |
| 本地快照 `dist/index.js` | 676468 B raw / 220468 B gzip（node:zlib level 6） |
| 本地快照 `dist/index.css` | 571015 B raw / 77,197 B gzip |
| 本地快照 16 个懒分包 + 全局 CSS | raw 3688990 B / gzip 1062331 B，全部 within only-decrease ratchet |
| 主包预算 | 220468 B ≤ 277,868 B（ratchet 272,420 B +2%，hard 320,000 B，余 57400 B） |
| 预算配置 | `chunk-budget.json` / `bundle-budget.json` 未改动 |

## 门禁结果

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| GitHub Release | 已发布 | v2026.12.50，release id 499498658（tag CI Linux），published 2026-12-27T11:55:16Z |
| 本地构建 | PASS | 生成 `dist/` + `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check` | PASS | tsc + svelte-check 0 errors / 0 warnings |
| `pnpm test` | PASS | 2228 tests / 2227 pass / 0 fail / 1 skipped |
| `pnpm build` | PASS | 生成 `dist/`（含 `dist/kernel.js`）+ `package.zip`，`package-checksum.mjs` 回填 sidecar |
| `pnpm check:bundle` | PASS | 主包 220468 B ≤ 277,868 B；16 文件 raw 3688990 B / gzip 1062331 B |
| `pnpm check:chunks` | PASS | 16 files within only-decrease ratchet（raw 3688990 B / gzip 1062331 B） |
| `pnpm check:release` | PASS | 发布门禁全部通过（含 `package.zip` 非空与 SHA-256 校验） |
| 版本元数据 | PASS | `package.json`、`plugin.json`、`PLUGIN_VERSION`、中英文 README、CHANGELOG、CURRENT-STATUS、RELEASE-CANDIDATE 统一为 `2026.12.50` |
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

- 本文件同时保留本地 Windows 候选快照与 Release 实际资产；tag CI Linux 的 `package.zip` 哈希 `a77c3114d083bfb44ac72644394b3c0e250dcb2bbc5283a6bddb443a06143464` 已回写 `package.zip.sha256` 与发布文档，本地快照仅作留档（平台构建差异致哈希不同，以 Release 为准）。
- 本版为 v2026.12.56 统一发版之拾遗仓（P0-3 模板头误计正文、URL 括号与百分号编码来源证据、stripMarkdown 保留代码/剥离 HTML 标签属性）；未执行隔离真机 live 走查，未写入用户思源库/真实库/线上工作区；发布与集市授权仍由作者/lead 单独确认。
- 未改 `bundle-budget.json` 与测试基线，未放宽任何门禁。
