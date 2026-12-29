/**
 * doc#68 小驴拾遗 10 项 UI/交互/文档缺陷修复回归测试 + P0 竖排挤压守门
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { resolveLibraryShortcut } from "../src/domain/library-keyboard.ts";
import { QUOTE_CARD_METRICS } from "../src/domain/quote-card.ts";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

test("1. 移动端 mobileMoreMenu 补入「有据问答（library-qa）」入口", () => {
    const dock = read("src/ui/DockPanel.svelte");
    const mobileMenuStart = dock.indexOf('id="glean-mobile-more-menu"');
    const mobileMenuEnd = dock.indexOf("</header>", mobileMenuStart);
    const mobileMenuSlice = dock.slice(mobileMenuStart, mobileMenuEnd);
    assert.match(mobileMenuSlice, /qaOpen\s*=\s*!qaOpen/);
    assert.match(mobileMenuSlice, /t\(i18n,\s*"qa\.toggleBtn"\)/);
});

test("2. DockPanel keyboardContext 检测 .glean-preview-pane 时跳过列表单键快捷键", () => {
    const dock = read("src/ui/DockPanel.svelte");
    assert.match(dock, /target\?\.closest\("\.glean-preview-pane"\)/);
    assert.match(dock, /previewPane/);

    for (const key of ["b", "s", "f", "r", "o", "c", "y"]) {
        assert.equal(
            resolveLibraryShortcut({ key }, { cursorActive: true, hasSelection: true, previewPane: true }),
            null,
            `previewPane 聚焦时不应拦截 ${key}`,
        );
    }
    assert.equal(
        resolveLibraryShortcut({ key: "C", shiftKey: true }, { cursorActive: true, previewPane: true }),
        null,
    );
});

test("3. ReaderTab 按 Esc 在清空 excerpt 之前先关闭 Ghostreader 并调用 cancelGhostreader()", () => {
    const reader = read("src/ui/ReaderTab.svelte") + "\n" + read("src/ui/reader/reader-keyboard.ts");
    const escBlockStart = reader.indexOf('if (event.key === "Escape")');
    const escBlockEnd = reader.indexOf("if (isFindShortcut(event)", escBlockStart);
    const escBlock = reader.slice(escBlockStart, escBlockEnd);

    const ghostIdx = escBlock.indexOf("ctx.ghostreaderOpen || ctx.ghostreaderResult");
    const excerptIdx = escBlock.indexOf("if (ctx.excerpt || ctx.memoInputOpen)");
    assert.ok(ghostIdx >= 0, "Escape 分支必须检查 ghostreaderOpen || ghostreaderResult");
    assert.ok(excerptIdx > ghostIdx, "Ghostreader 关闭优先级必须高于清空 excerpt");
    assert.match(escBlock.slice(ghostIdx, excerptIdx), /cancelGhostreader\(\)/);
    assert.ok(excerptIdx > ghostIdx, "excerpt 分支需带 ctx 前缀并位于 Ghostreader 之后");
});

test("4. ReaderTab 伴生栏在 all 分支下消除 <details> 与 <summary> 重复 id={highlightsTitleId}", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    assert.doesNotMatch(reader, /<details[^>]*id=\{highlightsTitleId\}/);
    const matches = reader.match(/id=\{highlightsTitleId\}/g) ?? [];
    assert.equal(matches.length, 2, "id={highlightsTitleId} 仅应出现在互斥两个分支的标题节点上");
});

test("5. ReaderTab 伴生栏一/二级 tablist 按钮补齐 role=\"tab\"、aria-selected 与 tabpanel 关联", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    const sideNavStart = reader.indexOf('<div class="glean-reader__side-nav" role="tablist"');
    const sideNavEnd = reader.indexOf("{#if isWechatArticle", sideNavStart);
    const navSlice = reader.slice(sideNavStart, sideNavEnd);

    const tabCount = (navSlice.match(/role="tab"/g) ?? []).length;
    const ariaSelectedCount = (navSlice.match(/aria-selected=/g) ?? []).length;
    const ariaControlsCount = (navSlice.match(/aria-controls=/g) ?? []).length;
    assert.equal(tabCount, 5, "一级直达 5 项（本文摘录/目录/AI 伴读/五阶分层/属性与工具）均须带 role=\"tab\"");
    assert.equal(ariaSelectedCount, 5, "5 个 tab 均须带 aria-selected");
    assert.equal(ariaControlsCount, 5, "5 个 tab 均须带 aria-controls");

    assert.match(reader, /id=\{highlightsPanelId\}\s+role="tabpanel"/);
    assert.match(reader, /id=\{outlinePanelId\}\s+role="tabpanel"/);
    assert.match(reader, /id=\{foldPanelId\}\s+role="tabpanel"/);
    assert.match(reader, /id=\{moreToolsId\}\s+role="tabpanel"/);
    assert.match(reader, /role=\{companionTab === "ai" \? "tabpanel" : undefined\}/);
});

test("6. ReaderTab 帮助面板拆分 Alt+E（读/写切换）与 Alt+X（摘录到闪卡）", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    assert.doesNotMatch(reader, /settings\.readerMode.*extractToCards/);
    assert.match(reader, /<dt><kbd>Alt\+E<\/kbd><\/dt><dd>\{t\(i18n,\s*"reader\.shortcutToggleMode"\)\}<\/dd>/);
    assert.match(reader, /<dt><kbd>Alt\+X<\/kbd><\/dt><dd>\{t\(i18n,\s*"reader\.extractToCards"\)\}<\/dd>/);
});

test("7. 伴生栏总开关可见文字统一为「伴生栏 / 收起伴生栏」", () => {
    const zh = JSON.parse(read("public/i18n/zh_CN.json"));
    assert.equal(zh["reader.toggleHighlightsShow"], "伴生栏");
    assert.equal(zh["reader.toggleHighlightsHide"], "收起伴生栏");
});

test("8. README.md 与 README.en-US.md 同步 6 态生命周期、当前面板名与真实快捷键（含 ⌥⌘R）", () => {
    const zhReadme = read("README.md");
    const enReadme = read("README.en-US.md");

    assert.match(zhReadme, /6 阶生命周期/);
    assert.match(zhReadme, /参考备查/);
    assert.match(zhReadme, /待分拣/);
    assert.match(zhReadme, /阅读清单/);
    assert.match(zhReadme, /高亮摘录/);
    assert.match(zhReadme, /参考·归档/);
    assert.match(zhReadme, /已移出文档/);
    assert.match(zhReadme, /阅读统计与工具/);
    assert.match(zhReadme, /⌥⌘R/);
    assert.doesNotMatch(zhReadme, /`Alt \+ P`\s*\|\s*打开小驴拾遗设置弹窗/);

    assert.match(enReadme, /6-Stage Reading Lifecycle/);
    assert.match(enReadme, /Triage/);
    assert.match(enReadme, /Reading List/);
    assert.match(enReadme, /Reference & Archive/);
    assert.match(enReadme, /Unregistered Docs/);
    assert.match(enReadme, /Reading Stats & Tools/);
    assert.match(enReadme, /⌥⌘R/);
    assert.doesNotMatch(enReadme, /`Alt\+P`\s*\|\s*Open plugin Settings modal/);
});

test("9. QuoteCardDialog 个人印章 maxlength 与 QUOTE_CARD_METRICS.stampMaxChars 一致", () => {
    const dialog = read("src/ui/QuoteCardDialog.svelte");
    assert.equal(QUOTE_CARD_METRICS.stampMaxChars, 4);
    assert.match(dialog, /class="b3-text-field glean-quote-card-seal-input"\s+maxlength="4"/);
});

test("10. DockPanel 消除硬编码 20% / 45% entryProgressPct 假百分比，改用真实状态/续读徽章", () => {
    const dock = read("src/ui/DockPanel.svelte");
    assert.doesNotMatch(dock, /entryProgressPct/);
    assert.doesNotMatch(dock, /return 45;/);
    assert.doesNotMatch(dock, /return 20;/);
    assert.match(dock, /t\(i18n,\s*"library\.statusResuming"\)/);
});

test("P0 守门：.glean-gm-row 动作条强制换行独立成行，不与正文挤压成竖排", () => {
    const scss = read("src/index.scss");
    assert.match(scss, /\.glean-panel \.glean-drow\.glean-gm-row[\s\S]*?\.glean-drow__ops\s*\{[\s\S]*?flex:\s*0 0 100%;[\s\S]*?width:\s*100%;/);
});

test("11. 阅读器默认 820px 与 680/820/960 三档宽度随窗口/容器自适应（12.40 排版规格）", () => {
    const scss = read("src/index.scss");
    assert.doesNotMatch(scss, /--glean-reader-width:\s*min\(100%,\s*clamp\(740px,\s*82cqi,\s*1180px\)\)/);
    assert.match(scss, /--glean-reader-width:\s*min\(100%,\s*820px\);/);
    assert.match(scss, /\.glean-reader\[data-reader-width="narrow"\]\s*\{\s*--glean-reader-width:\s*min\(100%,\s*680px\);\s*\}/);
    assert.match(scss, /\.glean-reader\[data-reader-width="normal"\]\s*\{\s*--glean-reader-width:\s*min\(100%,\s*820px\);\s*\}/);
    assert.match(scss, /\.glean-reader\[data-reader-width="wide"\]\s*\{\s*--glean-reader-width:\s*min\(100%,\s*960px\);\s*\}/);
    assert.equal((scss.match(/\.glean-reader\[data-reader-width="normal"\]/g) ?? []).length, 1, "桌面宽度档位只保留一处事实源");
    assert.match(scss, /\.glean-reader__host \.protyle-wysiwyg,\s*[\r\n]+\.glean-reader__host \.protyle-preview > \.b3-typography\s*\{[\s\S]*?max-width:\s*var\(--glean-reader-width,\s*min\(100%,\s*820px\)\)\s*!important;/);
});
