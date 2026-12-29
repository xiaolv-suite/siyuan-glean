import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compile } from "svelte/compiler";
import * as sass from "sass-embedded";
import { keepNonLegacyWarnings } from "./helpers/svelte-legacy-warnings.mjs";

const root = resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(resolve(root, rel), "utf8");

test("r2-P0: ReadingContext 移动端胶囊态抬高避让 MobileReadingBar 且防左溢出", async () => {
    const src = read("src/ui/ReadingContext.svelte");
    const res = compile(src, { filename: "ReadingContext.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(res.warnings, [], "ReadingContext 不得产生编译警告");

    assert.match(src, /class:glean-reading-context--mobile=\{facade\.isMobile\}/);

    const compiledCss = (await sass.compileAsync(resolve(root, "src/index.scss"), {
        loadPaths: [resolve(root, "src/styles")],
        style: "compressed",
    })).css;

    assert.match(
        compiledCss,
        /\.glean-reading-context--pill \.glean-reading-context__main,\s*\.glean-reading-context--pill \.glean-reading-context__actions>:not\(\.glean-reading-context__pill-toggle\)\{display:none\s*!important\}/,
        "折叠胶囊必须用 !important 真正隐藏主信息与非切换按钮，避免被基础 flex !important 撑宽左溢出",
    );
    assert.match(
        compiledCss,
        /\.glean-reading-context--pill\.glean-reading-context--mobile,\.glean-protyle--has-mobile-bar \.glean-reading-context--pill\{bottom:calc\(74px \+ env\(safe-area-inset-bottom,\s*12px\) \+ var\(--glean-keyboard-inset,\s*0px\)\)\s*!important;right:12px\s*!important;max-width:calc\(100vw - 24px\)\s*!important\}/,
    );
});

test("r2-P1-1: AnnotationEditorDialog 接入 lvSurfaceStack 顶层句柄且 Esc 仅调用 onClose", () => {
    const src = read("src/ui/AnnotationEditorDialog.svelte");
    const res = compile(src, { filename: "AnnotationEditorDialog.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(res.warnings, [], "AnnotationEditorDialog 不得产生编译警告");

    assert.match(src, /import \{ lvSurfaceStack, showMessage \} from "\.\.\/libs\/notice"/);
    assert.match(src, /const popSurface = lvSurfaceStack\.push\(\{\s*id: `glean-ann-editor-\$\{instanceId\}`[\s\S]*?type: "dialog"[\s\S]*?dismiss: \(\) => \{[\s\S]*?onClose\(\);[\s\S]*?return true;[\s\S]*?\}/);
    assert.match(src, /popSurface\(\);\s*dispose\(\);/);
});

test("r2-P1-2: workbenchPopup hasBlockingOverlay 忽略自身宿主且搜索框/行内编辑框优先消费 Esc", () => {
    const dock = read("src/ui/DockPanel.svelte");
    const hl = read("src/ui/HighlightView.svelte");
    const stats = read("src/ui/StatsView.svelte");
    const resurface = read("src/ui/ResurfaceView.svelte");
    const dialogTs = read("src/libs/dialog.ts");

    for (const [name, src] of [
        ["DockPanel.svelte", dock],
        ["HighlightView.svelte", hl],
        ["StatsView.svelte", stats],
        ["ResurfaceView.svelte", resurface],
    ]) {
        const res = compile(src, { filename: name, generate: "client", warningFilter: keepNonLegacyWarnings });
        assert.deepEqual(res.warnings, [], `${name} 不得产生编译警告`);
    }

    assert.match(dock, /!\(rootEl && element\.contains\(rootEl\)\)/);
    assert.match(hl, /!\(rootEl && element\.contains\(rootEl\)\)/);
    assert.match(stats, /!\(rootEl && element\.contains\(rootEl\)\)/);
    assert.match(resurface, /!\(panelRoot && element\.contains\(panelRoot\)\)/);

    assert.match(dialogTs, /consumeModalEscape\(modalRoot\)/);
    assert.match(dock, /installEscapeHandler\(root,/);
    assert.match(hl, /installEscapeHandler\(root,/);
    assert.match(stats, /installEscapeHandler\(root,/);
    assert.match(resurface, /installEscapeHandler\(root,/);

    assert.match(hl, /if \(editingMemoId\) \{\s*editingMemoId = "";\s*return true;/);
    assert.match(hl, /if \(replyingId\) \{\s*replyingId = "";\s*return true;/);
    assert.match(hl, /if \(search\) \{\s*search = "";\s*page = 1;\s*return true;/);
    assert.match(stats, /if \(completedSearch\) \{\s*completedSearch = "";\s*return true;/);
});

test("r2-P2-1: HighlightView 删除批注待二次确认态保留 data-keep-popover-open 且 ActionPopover 捕获阶段判定", () => {
    const popover = read("src/ui/ActionPopover.svelte");
    const hl = read("src/ui/HighlightView.svelte");
    const popRes = compile(popover, { filename: "ActionPopover.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(popRes.warnings, [], "ActionPopover 不得产生编译警告");

    assert.match(popover, /element\.addEventListener\("click",\s*handleClick,\s*true\)/);
    assert.match(popover, /element\.removeEventListener\("click",\s*handleClick,\s*true\)/);

    const matches = hl.match(/data-keep-popover-open=\{confirmDeleteId !== item\.id && !item\.sourceMissing \? "true" : undefined\}/g) ?? [];
    assert.equal(matches.length, 2, "时间线与按文章聚合视图的删除批注按钮均需保留 data-keep-popover-open");
});

test("r2-P2-2: 390x844 移动端 HighlightView 顶栏与分段筛选按钮最小高度 >= 44px", async () => {
    const compiledCss = (await sass.compileAsync(resolve(root, "src/index.scss"), {
        loadPaths: [resolve(root, "src/styles")],
        style: "compressed",
    })).css;

    assert.match(
        compiledCss,
        /\.glean-panel--mobile\.glean-gm-shell \.glean-gm-highlights \.glean-gm-btn,[\s\S]*?min-height:44px\s*!important/,
    );
    assert.match(
        compiledCss,
        /@media\s*\(max-width:\s*600px\)\{[\s\S]*?\.glean-gm-highlights \.glean-gm-btn,\.glean-gm-highlights \.glean-gm-seg-btn,\.glean-gm-highlights \.glean-action-popover__trigger[\s\S]*?min-height:44px\s*!important/,
    );
});

test("r2-P2-3: MobileReadingBar 清理 2600ms 气泡定时器并按视口钳制 activeBubble.x", async () => {
    const bar = read("src/ui/MobileReadingBar.svelte");
    const res = compile(bar, { filename: "MobileReadingBar.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(res.warnings, [], "MobileReadingBar 不得产生编译警告");

    assert.match(bar, /let bubbleTimer: number \| null = null;/);
    assert.match(bar, /if \(bubbleTimer !== null\) clearTimeout\(bubbleTimer\);/);
    assert.match(bar, /bubbleTimer = window\.setTimeout\(\(\) => \{\s*bubbleTimer = null;\s*activeBubble = null;\s*\}, 2600\);/);
    assert.match(bar, /const clampedX = Math\.max\(halfMargin,\s*Math\.min\(rawCenter,/);

    const compiledCss = (await sass.compileAsync(resolve(root, "src/index.scss"), {
        loadPaths: [resolve(root, "src/styles")],
        style: "compressed",
    })).css;
    assert.match(compiledCss, /\.glean-mobile-reading-bar__bubble\{[^}]*max-width:calc\(100vw - 16px\)/);
    assert.equal((compiledCss.match(/:has\(/g) ?? []).length, 0);
    assert.doesNotMatch(compiledCss, /#0D9488/i);
    for (const m of compiledCss.matchAll(/blur\((\d+(?:\.\d+)?)px\)/g)) {
        assert.ok(Number(m[1]) < 15, `存在 blur >= 15px: ${m[0]}`);
    }
});
