import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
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
    assert.match(dock, /chunkName="workbench-preview"[\s\S]*?kind: "preview"/);
    assert.match(dock, /chunkName="stats-view"/);
    // 今日拾遗与统计回顾同属「统计与工具」工具中心的两页，共用同一个按需加载分包；
    // 主包不再静态引入 ResurfaceView（发布体积门禁，见 tests/v4-slim-glean-chunks-qa.test.mjs）。
    assert.match(dock, /chunkName="stats-view"[\s\S]*?view: "resurface"/);
    assert.doesNotMatch(dock, /import ResurfaceView from/);
    assert.match(dock, /<LibraryBatchBar/);
    assert.match(dock, /chunkName="ai-batch"/);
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
    assert.match(reader, /reader\.companionTabAi/);
    assert.match(reader, /reader\.companionTabFold/);
    assert.doesNotMatch(reader, /glean-gm-subnav/);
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

test("石墨清雾 SCSS 令牌与样式：明暗双色完整、0 全局 :root、0 :has(、0 blur>=15px", async () => {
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

    const compiledCss = (await sass.compileAsync(resolve(root, "src/index.scss"), { style: "compressed" })).css;
    assert.equal((compiledCss.match(/:has\(/g) ?? []).length, 0);
    assert.equal(/(?:^|[},])\s*:root\b/.test(compiledCss), false);
    for (const m of compiledCss.matchAll(/blur\((\d+(?:\.\d+)?)px\)/g)) {
        assert.ok(Number(m[1]) < 15, `Found blur >= 15px: ${m[0]}`);
    }
});

test("走查回归：P0 Dock/移动端治理与子状态/来源编辑、暗黑纸感护眼、P1 制卡/680px/对比度/44px/冷启动克制", () => {
    const dock = read("src/ui/DockPanel.svelte");
    const reader = read("src/ui/ReaderTab.svelte");
    const highlights = read("src/ui/HighlightView.svelte");
    const tokens = read("src/styles/tokens.scss");
    const indexScss = read("src/index.scss");
    const entry = read("src/index.ts");

    // P0-1: Dock 窄侧栏 ActionPopover 与移动端 mobileMore 菜单均包含 governanceToolsOpen 开关，云端收集箱不屏蔽移动端
    assert.equal((dock.match(/governanceToolsOpen = !governanceToolsOpen/g) ?? []).length >= 3, true, "Tab/Dock/移动端三端均应可切换 governanceToolsOpen");
    assert.doesNotMatch(dock, /\{#if !facade\.isMobile && facade\.settings\.cloudInboxEnabled\}/);
    assert.match(dock, /\{#if facade\.settings\.cloudInboxEnabled\}/);

    // P0-2: 暗黑模式 + 编辑态纸感/护眼背景补齐 !important 与变量覆写
    assert.match(indexScss, /\.glean-reader\[data-reader-theme="paper"\] \.protyle-wysiwyg\s*\{[\s\S]*?background:\s*#24211d\s*!important;[\s\S]*?color:\s*#ede8df\s*!important;/);
    assert.match(indexScss, /\.glean-reader\[data-reader-theme="eye"\] \.protyle-wysiwyg\s*\{[\s\S]*?background:\s*#1b2520\s*!important;[\s\S]*?color:\s*#ddebe3\s*!important;/);

    // P0-3: Dock 窄侧栏子状态切换条与候选卡片修正来源 URL
    assert.match(dock, /class="glean-gm-dock-subbar"[\s\S]*?class="glean-gm-seg"/);
    assert.equal((dock.match(/startCandidateUrlEdit\(entry\)/g) ?? []).length, 2, "桌面行表与卡片视图均应提供修正来源入口");
    assert.equal((dock.match(/editingCandidateId === entry\.id/g) ?? []).length, 2, "桌面行表与卡片视图均应提供内联编辑表单");

    // P1: 未入库阅读器高亮制卡走 FSRS dispatchHighlightToFlashcard + flashcardPipelineBusy 防连点 + 移除 3-tab 无效 moreToolsOpen = true
    assert.match(reader, /async function pushHighlightToCards[\s\S]*?dispatchHighlightToFlashcard\(facade,\s*payload\)/);
    assert.match(reader, /disabled=\{enrolledFlashcardKeys\.has\(hl\.id\)\s*\|\|\s*flashcardPipelineBusy\}/);
    assert.doesNotMatch(reader, /companionTab\s*=\s*"tools";\s*moreToolsOpen\s*=\s*true/);

    // P1: HighlightView 批量制卡禁用单卡制卡按钮（平铺与按文章聚合）
    assert.equal((highlights.match(/disabled=\{batchCarding \|\| Boolean\(cardingPipelineId\)/g) ?? []).length, 2);
    assert.match(highlights, /if \(batchCarding \|\| cardingPipelineId \|\| exportBusy\) return;/);

    // 12.40 阅读排版规格：默认 820px 舒适宽度，680/820/960 三档且仅保留单一事实源
    assert.match(indexScss, /\.glean-reader\[data-reader-width="normal"\]\s*\{\s*--glean-reader-width:\s*min\(100%,\s*820px\);\s*\}/);
    assert.doesNotMatch(indexScss, /\.glean-reader\[data-reader-width="normal"\] \.protyle-wysiwyg\s*\{/);
    assert.equal((indexScss.match(/\.glean-reader\[data-reader-width="(?:narrow|normal|wide)"\]/g) ?? []).length, 3, "三档宽度只保留一处事实源");

    // P1: WCAG 对比度与作者名色彩收敛
    assert.match(tokens, /--glean-gm-muted:\s*#5A6275;/);
    assert.match(indexScss, /--glean-gm-muted:\s*#5A6275;/);
    assert.match(indexScss, /\.glean-gm-count-dot\s*\{[\s\S]*?color:\s*var\(--glean-gm-primary-fg,\s*#ffffff\)/);
    assert.match(indexScss, /\.glean-source-author\s*\{[\s\S]*?color:\s*var\(--glean-gm-accent-ink/);

    // P1: 390x844 移动端顶栏返回/收录按钮 >= 44px 触控热区
    assert.match(indexScss, /\.glean-mobile-topbar__back\s*\{[\s\S]*?width:\s*44px\s*!important;[\s\S]*?height:\s*44px\s*!important;/);
    assert.match(indexScss, /\.glean-gm-mobile-cap-btn\s*\{[\s\S]*?min-width:\s*44px\s*!important;[\s\S]*?min-height:\s*44px\s*!important;/);

    // P1: 冷启动不自动弹出全屏欢迎引导，收口至首次打开拾遗工作台时再温和触发
    const onLayoutReadyBlock = entry.slice(entry.indexOf("onLayoutReady()"), entry.indexOf("async onDataChanged("));
    assert.doesNotMatch(onLayoutReadyBlock, /openOnboarding|onboardingTimer/);
    assert.match(entry, /maybePromptOnboardingOnWorkspaceOpen/);
});

test("石墨清雾家族像素对齐与旧青绿清零守门（glean 20261127-04）", () => {
    const tokens = read("src/styles/tokens.scss");
    const indexScss = read("src/index.scss");
    const settings = read("src/ui/SettingsView.svelte");
    const dock = read("src/ui/DockPanel.svelte");
    const reader = read("src/ui/ReaderTab.svelte");
    const stats = read("src/ui/StatsView.svelte");
    const highlights = read("src/ui/HighlightView.svelte");
    const quoteCard = read("src/domain/quote-card.ts");
    const quoteCardDialog = read("src/ui/QuoteCardDialog.svelte");
    const themePalette = read("src/domain/theme-palette.ts");

    // 1. 清零 #0D9488 / #14B8A6 / #0F766E / #2DD4BF 泄漏与冲突多色板面板
    for (const [label, src] of [
        ["tokens.scss", tokens],
        ["index.scss", indexScss],
        ["SettingsView.svelte", settings],
        ["DockPanel.svelte", dock],
        ["ReaderTab.svelte", reader],
        ["quote-card.ts", quoteCard],
        ["QuoteCardDialog.svelte", quoteCardDialog],
        ["theme-palette.ts", themePalette],
    ] as const) {
        assert.doesNotMatch(src, /#0D9488|#14B8A6|#0F766E|#2DD4BF|20,\s*184,\s*166|13,\s*148,\s*136/i, `${label} 不得残留旧版亮青绿`);
    }
    const distJsPath = resolve(root, "dist/index.js");
    if (existsSync(distJsPath)) {
        const distJs = readFileSync(distJsPath, "utf8");
        assert.doesNotMatch(distJs, /#0D9488|#0F766E|#2DD4BF|20,\s*184,\s*166|13,\s*148,\s*136/i, "dist/index.js 不得残留旧版亮青绿");
        const distJsWithoutSiblingCommonBadge = distJs.replace(/(?:"xiaolv-common"|common)\s*:\s*["'`]#14b8a6["'`]/gi, "");
        assert.doesNotMatch(distJsWithoutSiblingCommonBadge, /#14B8A6/i, "dist/index.js 不得残留拾遗旧版 #14B8A6");
    }
    const distCssPath = resolve(root, "dist/index.css");
    if (existsSync(distCssPath)) {
        const distCss = readFileSync(distCssPath, "utf8");
        assert.doesNotMatch(distCss, /#0D9488|#14B8A6|#0F766E|#2DD4BF/i, "dist/index.css 不得残留旧版亮青绿");
    }
    assert.doesNotMatch(settings, /glean-theme-palette-group|glean-palette-card/);
    assert.doesNotMatch(dock, /glean-gm-palette-row|THEME_PALETTES/);
    assert.doesNotMatch(reader, /glean-reader__palette-picker|THEME_PALETTES/);

    // 2. 读库列表行主按钮实心、不折行、移动端触控 >= 36px；待分拣列表上下结构标题满宽不被 4 按钮挤压
    assert.doesNotMatch(indexScss, /:has\(/, "index.scss 严禁使用 :has(");
    assert.match(dock, /class="glean-btn glean-gm-btn glean-gm-btn--primary"[^<]*>\{primaryActionLabel\(entry\)\}/);
    assert.match(indexScss, /\.glean-gm-shell \.glean-card__foot-right \.glean-btn--pri/);
    assert.match(indexScss, /\.glean-gm-shell \.glean-card__foot-right\s*\{[\s\S]*?flex-wrap:\s*nowrap\s*!important;[\s\S]*?white-space:\s*nowrap\s*!important;/);
    assert.match(indexScss, /\.glean-panel \.glean-drow\.glean-gm-row\s*\{[\s\S]*?flex-wrap:\s*wrap;[\s\S]*?\.glean-drow__body\s*\{[\s\S]*?flex:\s*1\s+1\s+0%;[\s\S]*?min-width:\s*0;[\s\S]*?\.glean-drow__ti\s*\{[\s\S]*?width:\s*100%;[\s\S]*?-webkit-line-clamp:\s*2;[\s\S]*?\.glean-drow__ops\s*\{[\s\S]*?flex:\s*0\s+0\s+100%;[\s\S]*?width:\s*100%;[\s\S]*?opacity:\s*1\s*!important;[\s\S]*?flex-wrap:\s*nowrap\s*!important;[\s\S]*?white-space:\s*nowrap\s*!important;/);
    assert.match(indexScss, /@container\s+glean-list-pane\s*\(max-width:\s*390px\)[\s\S]*?\.glean-drow__ops[\s\S]*?flex-wrap:\s*wrap\s*!important;/);

    // 3. 标题阶梯（主屏 20px / 650、统计概览 h2 16px / 600）、高亮无孤立竖线且等高、阅读器无双 H1
    assert.match(indexScss, /\.glean-gm-heading\s*\{[\s\S]*?font-size:\s*20px;[\s\S]*?font-weight:\s*650;/);
    assert.match(stats, /\.glean-stats__overview h2\s*\{[\s\S]*?font-size:\s*16px;[\s\S]*?font-weight:\s*600;/);
    assert.match(indexScss, /\.glean-gm-highlights[\s\S]*?\.glean-highlights__items:not\(\.glean-highlights__items--grouped\)\s*\{[\s\S]*?padding-left:\s*0\s*!important;/);
    assert.match(highlights, /\.glean-highlights__items\s*\{\s*display:\s*grid;[\s\S]*?align-items:\s*stretch;/);
    assert.match(highlights, /\.glean-highlights__item\s*\{[\s\S]*?height:\s*100%;/);
    assert.match(indexScss, /\.glean-reader__host \.protyle-title\s*\{\s*display:\s*none\s*!important;\s*\}/);
});
