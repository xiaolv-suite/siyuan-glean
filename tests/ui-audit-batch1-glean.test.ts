/**
 * UI 专项审计（Batch 1）小驴拾遗 P0/P1 回归门禁测试：
 * 1. ImportDialog (.glean-import) 纵向滚动与底部「开始导入」可见性
 * 2. 760px 断点双向导航（窄 TabCanvas < 760px 显示顶部导航，宽 Dock >= 760px 保持单列与顶部导航）
 * 3. forced-colors: active 下 .glean-icon / svg 不被涂成 background: currentColor 实心块
 * 4. icons.ts 所有线性 <symbol> 的描边子路径显式带 fill="none"
 * 5. .glean-drow__ops 在 391–480px 列表窗格下允许换行防右侧裁切
 * 6. LibraryQaPanel 消除 5 个未定义 CSS 变量
 * 7. ReaderTab 大纲区消除重复 DOM id={outlineTitleId}
 * 8. 核心视图硬编码中文走 t(i18n, ...)
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as sass from "sass-embedded";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

test("ImportDialog (.glean-import) 允许纵向滚动，防止长表预览裁切「开始导入」主按钮", async () => {
    const dialogsScss = read("src/styles/components/dialogs.scss");
    assert.match(dialogsScss, /\.glean-onboarding,\s*\.glean-import\s*\{[\s\S]*?overflow-y:\s*auto\s*!important;[\s\S]*?min-height:\s*0;/);
    const compiled = (await sass.compileAsync(resolve(root, "src/index.scss"))).css;
    assert.match(compiled, /\.glean-import\s*\{[\s\S]*?overflow-y:\s*auto\s*!important;/);
});

test("工作台 760px 断点消除双向导航真空（无 :has( 零漂移）", () => {
    const dock = read("src/ui/DockPanel.svelte");
    const scss = read("src/index.scss");
    assert.match(dock, /class:glean-panel--has-rail=\{!facade\.isMobile && isTabCanvas\}/);
    assert.match(dock, /<header class="glean-panel__head" class:glean-panel__head--rail-fallback=\{!facade\.isMobile && isTabCanvas\}>/);
    assert.match(scss, /\.glean-panel--shell\.glean-panel--has-rail:not\(\.glean-panel--mobile\) \.glean-views\s*\{\s*display:\s*none;\s*\}/);
    assert.match(scss, /@container glean-shell \(min-width: 760px\)[\s\S]*?\.glean-panel--shell:not\(\.glean-panel--has-rail\):not\(\.glean-panel--mobile\)\s*\{[\s\S]*?display:\s*flex;/);
    assert.match(scss, /@container glean-shell \(min-width: 760px\)[\s\S]*?\.glean-panel--shell\.glean-panel--has-rail:not\(\.glean-panel--mobile\) \.glean-panel__head--rail-fallback\s*\{\s*display:\s*none;\s*\}/);
    assert.match(scss, /\.glean-panel--shell\.glean-gm-shell\.glean-panel--has-rail:not\(\.glean-panel--mobile\)\s*\{/);
});

test("forced-colors: active 不得给 .glean-icon 与 svg 设 background: currentColor", () => {
    const scss = read("src/index.scss");
    const forcedBlock = scss.slice(scss.indexOf("@media (forced-colors: active)"));
    const bgCurrentRules = forcedBlock.match(/[^{}]*\{\s*background:\s*currentColor;/g) ?? [];
    assert.ok(bgCurrentRules.length >= 1);
    for (const rule of bgCurrentRules) {
        assert.doesNotMatch(rule, /\.glean-icon\b/, "forced-colors 禁止对 .glean-icon 设 background: currentColor");
        assert.doesNotMatch(rule, /\bsvg\b/, "forced-colors 禁止对 svg 设 background: currentColor");
    }
    assert.match(forcedBlock, /\.glean-icon,[\s\S]*?svg\s*\{[\s\S]*?background:\s*transparent;[\s\S]*?forced-color-adjust:\s*none;/);
});

test("icons.ts 所有线性 <symbol> 的描边图形子元素必须显式声明 fill=\"none\"", () => {
    const iconsSrc = read("src/bootstrap/icons.ts");
    const symbols = [...iconsSrc.matchAll(/<symbol\s+([^>]+)>([\s\S]*?)<\/symbol>/g)];
    assert.ok(symbols.length >= 25, "应解析出全量图标 symbol");
    for (const [, attrs, body] of symbols) {
        if (!/fill="none"/.test(attrs)) continue;
        const shapes = [...body.matchAll(/<(path|circle|rect|polyline|polygon|line|ellipse)\b([^>]*)\/?>/g)];
        for (const [fullTag, tag, shapeAttrs] of shapes) {
            if (/fill="currentColor"/.test(shapeAttrs) && tag === "circle" && /r="\.5"/.test(shapeAttrs)) {
                continue; // iconGleanTag 中心实心小圆点允许 currentColor
            }
            assert.match(shapeAttrs, /fill="none"/, `线性图标子元素缺失 fill="none": ${fullTag}`);
        }
    }
});

test(".glean-drow__ops 在 391–480px 列表窗格下允许换行防裁切", () => {
    const scss = read("src/index.scss");
    assert.match(scss, /@container glean-list-pane \(max-width: 480px\)[\s\S]*?\.glean-drow__ops\s*\{[\s\S]*?flex-wrap:\s*wrap\s*!important;[\s\S]*?white-space:\s*normal\s*!important;/);
});

test("LibraryQaPanel 消除 5 个未定义 CSS 变量", () => {
    const qa = read("src/ui/LibraryQaPanel.svelte");
    for (const badToken of ["--glean-color-border", "--glean-color-surface", "--glean-color-surface-2", "--glean-color-text", "--glean-color-muted"]) {
        assert.ok(!qa.includes(badToken), `LibraryQaPanel 不得引用未定义令牌 ${badToken}`);
    }
    assert.match(qa, /--glean-border-soft/);
    assert.match(qa, /--glean-card-surface/);
    assert.match(qa, /--glean-inset-surface/);
    assert.match(qa, /--glean-ink\b/);
    assert.match(qa, /--glean-ink-2/);
});

test("ReaderTab 大纲区消除重复 id={outlineTitleId}", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    const outlineIdMatches = reader.match(/id=\{outlineTitleId\}/g) ?? [];
    // all 模式在 summary 上 1 次，单页签模式在 flat title 上 1 次（互斥分支）
    assert.equal(outlineIdMatches.length, 2, "id={outlineTitleId} 仅应出现在互斥两个分支的标题节点上");
    assert.doesNotMatch(reader, /<details[^>]*id=\{outlineTitleId\}/);
    assert.doesNotMatch(reader, /<div[^>]*class="glean-reader__section glean-reader__section--card glean-reader__tab-panel"[^>]*id=\{outlineTitleId\}/);
});

test("核心视图高频文案已接入 t(i18n, ...)", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    const fold = read("src/ui/FoldedReaderView.svelte");
    const qa = read("src/ui/LibraryQaPanel.svelte");
    const preview = read("src/ui/WorkbenchPreview.svelte");
    const flash = read("src/ui/FlashcardDialog.svelte");
    const stats = read("src/ui/StatsView.svelte");
    const chunkMount = read("src/ui/ChunkHostMount.svelte");
    const lazyHost = read("src/ui/LazyDialogChunkHost.svelte");

    assert.match(reader, /t\(i18n,\s*"ghost\.explainLabel"\)/);
    assert.match(reader, /t\(i18n,\s*"reader\.companionTabTools"\)/);
    assert.match(reader, /t\(i18n,\s*"reader\.outlineModeHeadings"\)/);
    assert.match(fold, /t\(i18n,\s*"foldReader\.aiEnrichBtn"\)/);
    assert.match(qa, /t\(i18n,\s*KIND_LABEL_KEYS\[c\.evidenceKind\]\)/);
    assert.match(preview, /t\(i18n,\s*"preview\.readerBtn"\)/);
    assert.match(flash, /t\(i18n,\s*"flashcard\.modeAria"\)/);
    assert.match(stats, /t\(i18n,\s*"stats\.exportReadAt"/);
    assert.match(chunkMount, /t\(resolvedI18n,\s*"chunk\.retryLoad"\)/);
    assert.match(lazyHost, /t\(resolvedI18n,\s*"chunk\.loadFailedTitle"/);
});
