import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compile } from "svelte/compiler";
import * as sass from "sass-embedded";
import { filterAndSortLibrary, type LibraryItem } from "../src/domain/library-view.ts";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

test("阅读清单流转：filterAndSortLibrary 支持 ['later', 'reading'] 统一阅读清单与待分拣/已归档隔离", () => {
    const items: LibraryItem[] = [
        { kind: "candidate", id: "cand-1", title: "候选笔记", hpath: "/c1", updated: "20261127010000" },
        { kind: "clip", id: "inbox-1", title: "新收录", hpath: "/i1", updated: "20261127010100", status: "inbox", time: "20261127010100" },
        { kind: "clip", id: "later-1", title: "稍后读文章", hpath: "/l1", updated: "20261127010200", status: "later", time: "20261127010200" },
        { kind: "clip", id: "reading-1", title: "正在读长文", hpath: "/r1", updated: "20261127010300", status: "reading", time: "20261127010300" },
        { kind: "clip", id: "done-1", title: "已读完", hpath: "/d1", updated: "20261127010400", status: "done", time: "20261127010400" },
        { kind: "clip", id: "arch-1", title: "已归档", hpath: "/a1", updated: "20261127010500", status: "archived", time: "20261127010500" },
    ];

    const triage = filterAndSortLibrary(items, { status: "inbox", includeCandidates: true });
    assert.deepEqual(triage.map((x) => x.id).sort(), ["cand-1", "inbox-1"]);

    const readingList = filterAndSortLibrary(items, { status: ["later", "reading"], includeCandidates: false });
    assert.deepEqual(readingList.map((x) => x.id).sort(), ["later-1", "reading-1"]);

    const readingOnly = filterAndSortLibrary(items, { status: "reading", includeCandidates: false });
    assert.deepEqual(readingOnly.map((x) => x.id), ["reading-1"]);

    const doneOnly = filterAndSortLibrary(items, { status: "done", includeCandidates: false });
    assert.deepEqual(doneOnly.map((x) => x.id), ["done-1"]);

    const archived = filterAndSortLibrary(items, { status: "archived", includeCandidates: false });
    assert.deepEqual(archived.map((x) => x.id), ["arch-1"]);
});

test("DockPanel 石墨清雾 4 主入口、底部收口与原有功能合理化收纳", () => {
    const dock = read("src/ui/DockPanel.svelte");

    // 1. 左侧精简导航：+ 收录文章 + 4 个主入口 + 底部 3 项收口
    assert.match(dock, /openCaptureModal/);
    assert.match(dock, /openBucket\("triage"\)/);
    assert.match(dock, /openBucket\("list"\)/);
    assert.match(dock, /view = "highlights"/);
    assert.match(dock, /openBucket\("archived"\)/);
    assert.match(dock, /openUnregisteredDocsDialog/);
    assert.match(dock, /openStatsAndTools\("stats"\)/);
    assert.match(dock, /facade\.openSettings\(\)/);

    // 2. 阅读清单顶部轻量状态切换 + 64/36 速览与正文切换 + 筛选抽屉
    assert.match(dock, /selectReadingListSub\("active"\)/);
    assert.match(dock, /selectReadingListSub\("reading"\)/);
    assert.match(dock, /selectReadingListSub\("later"\)/);
    assert.match(dock, /selectReadingListSub\("done"\)/);
    assert.match(dock, /filterDrawerOpen/);
    assert.match(dock, /glean-gm-lib-sheet/);
    assert.match(dock, /glean-gm-preview-pane/);
    assert.match(dock, /fullPreviewMode/);

    // 3. 原有专业功能全部合理收纳、零硬删
    assert.match(dock, /<LibraryFilters/);
    assert.match(dock, /<LibraryRailGroup/);
    assert.match(dock, /<WorkbenchPreview/);
    assert.match(dock, /<StatsView/);
    assert.match(dock, /<ResurfaceView/);
    assert.match(dock, /<LibraryBatchBar/);
    assert.match(dock, /<AiBatchPanel/);
    assert.match(dock, /openUnregisterDialog/);

    // 4. 移动端 4 项底部触控导航
    assert.match(dock, /type MobileNavKey = "triage" \| "list" \| "highlights" \| "archived"/);
    assert.match(dock, /class="glean-mobile-nav"/);
});

test("ReaderTab & HighlightView 清爽减负与制卡持久化/撤出保留", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    const highlights = read("src/ui/HighlightView.svelte");

    // 阅读器默认聚焦本文摘录、3 个精简伴生页签（含三级子切换）、680px 正文与 ··· 收纳
    assert.match(reader, /let companionTab = \$state<[^>]+>\("notes"\)/);
    assert.match(reader, /reader\.companionHighlights/);
    assert.match(reader, /reader\.companionOutline/);
    assert.match(reader, /reader\.companionMore/);
    assert.match(reader, /glean-gm-subnav/);
    assert.match(reader, /openUnregisterDialog/);
    assert.match(reader, /enrolledFlashcardKeys/);

    // 高亮摘录墙：3 格摘要带、制卡状态筛选、批量一键制卡与精简单卡动作
    assert.match(highlights, /cardStatusFilter/);
    assert.match(highlights, /batchMakeFlashcards/);
    assert.match(highlights, /copyFilteredHighlights/);
    assert.match(highlights, /glean-gm-hl-foot/);
    assert.match(highlights, /enrolledFlashcardIds\.has\(item\.id\)/);

    for (const [name, src] of [
        ["DockPanel.svelte", read("src/ui/DockPanel.svelte")],
        ["ReaderTab.svelte", reader],
        ["HighlightView.svelte", highlights],
    ] as const) {
        const compiled = compile(src, { filename: name, generate: "client" });
        assert.ok(compiled.js.code.length > 0, `${name} 应通过 Svelte 5 编译`);
    }
});

test("石墨清雾 SCSS 令牌与样式：明暗双色完整、0 全局 :root、0 :has(、0 blur>=15px", () => {
    const tokens = read("src/styles/tokens.scss");
    const indexScss = read("src/index.scss");
    for (const token of [
        "--glean-gm-canvas",
        "--glean-gm-surface",
        "--glean-gm-rail",
        "--glean-gm-primary-bg",
        "--glean-gm-accent-wash",
        "--glean-gm-fresh-wash",
    ]) {
        assert.ok(tokens.includes(token), `tokens.scss missing ${token}`);
        assert.ok(indexScss.includes(token), `index.scss missing ${token}`);
    }

    const compiledCss = sass.compile(resolve(root, "src/index.scss"), { style: "compressed" }).css;
    assert.equal((compiledCss.match(/:has\(/g) ?? []).length, 0);
    assert.equal(/(?:^|[},])\s*:root\b/.test(compiledCss), false);
    for (const m of compiledCss.matchAll(/blur\((\d+(?:\.\d+)?)px\)/g)) {
        assert.ok(Number(m[1]) < 15, `Found blur >= 15px: ${m[0]}`);
    }
});
