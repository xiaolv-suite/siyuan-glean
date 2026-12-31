// topic#203 / 孙堃 msg#23143：小驴拾遗移动端 44px 审计后次级胶囊紧凑化契约。
// 视觉 30px + 透明 ::after 44px 热区；主按钮/输入/关闭/导航保持 44px。
// 为满足 CSS chunk only-decrease 预算，组件 chunk 内不新增规则，紧凑化覆盖统一落在全局 index.scss。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const indexScss = readFileSync(new URL("../src/index.scss", import.meta.url), "utf8");
const foldedScss = readFileSync(new URL("../src/styles/components/folded-reader.scss", import.meta.url), "utf8");
const slicingScss = readFileSync(new URL("../src/styles/components/slicing.scss", import.meta.url), "utf8");

test("topic#203 glean: 筛选/阅读状态/折叠/切片胶囊 30px 视觉 + 44px 透明热区", () => {
    assert.match(indexScss, /\.glean-panel--mobile \.glean-filter-chip\s*\{[^}]*position:\s*relative;[^}]*min-height:\s*30px;/);
    assert.match(indexScss, /\.glean-panel--mobile \.glean-filter-chip::after\s*\{[^}]*content:\s*"";[^}]*position:\s*absolute;[^}]*inset:\s*-7px 0;/);
    assert.match(indexScss, /\.glean-mobile-reading-bar-capsule,\s*\.glean-reading-context--pill\s*\{[^}]*min-height:\s*30px !important;[^}]*height:\s*30px !important;/);
    assert.match(indexScss, /\.glean-mobile-reading-bar-capsule::after,\s*\.glean-reading-context--pill::after\s*\{[^}]*content:\s*"";[^}]*position:\s*absolute;[^}]*inset:\s*-8px 0;/);
    assert.match(foldedScss, /\.glean-fold-reader__pill\s*\{[^}]*position:\s*relative;[^}]*min-height:\s*30px;/);
    assert.match(foldedScss, /\.glean-fold-reader__pill::after\s*\{[^}]*content:\s*"";[^}]*position:\s*absolute;[^}]*inset:\s*-7px 0;/);
    assert.match(slicingScss, /\.glean-slicing-pill\s*\{[^}]*position:\s*relative;[^}]*min-height:\s*30px;/);
    assert.match(slicingScss, /\.glean-slicing-pill::after\s*\{[^}]*content:\s*"";[^}]*position:\s*absolute;[^}]*inset:\s*-7px 0;/);
});

test("topic#203 glean: 外观分段 / AI 标签合并 / 纯展示计数 在全局 index.scss 覆盖并保留 44px 热区", () => {
    assert.match(indexScss, /@media \(max-width: 640px\), \(pointer: coarse\)\s*\{\s*body \.glean-reader__appearance-popover \.glean-reader__appearance-seg-btn\s*\{[^}]*min-width:\s*36px;[^}]*min-height:\s*30px;[^}]*height:\s*30px;/);
    assert.match(indexScss, /body \.glean-reader__appearance-popover \.glean-reader__appearance-seg-btn::after\s*\{[^}]*inset:\s*-8px -4px;/);
    assert.match(indexScss, /@media \(max-width: 600px\)\s*\{\s*\.glean-ai-tag-merge button\.glean-btn\.glean-btn\s*\{[^}]*min-height:\s*30px;[^}]*height:\s*30px;/);
    assert.match(indexScss, /\.glean-ai-tag-merge button\.glean-btn\.glean-btn::after\s*\{[^}]*inset:\s*-7px 0;/);
    const readerSearch = readFileSync(new URL("../src/ui/ReaderSearch.svelte", import.meta.url), "utf8");
    assert.match(readerSearch, /\.glean-reader-search__count\s*\{[^}]*min-width:\s*26px;/);
});
