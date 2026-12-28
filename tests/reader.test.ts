/** domain/reader 纯函数单测（T-1730d/e，D-0030）：摘录 DOM 与伴读 prompt。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
    buildAiCalloutBlockDom,
    buildQuoteBlockDom,
    buildSummarizePrompt,
    buildTranslatePrompt,
    clampExcerpt,
    EXCERPT_MAX_LENGTH,
} from "../src/domain/reader.ts";
import { chunkSpeechText, clampSpeechRate, normalizeSpeechText, speechLanguage } from "../src/domain/speech.ts";
import { readerShortcut, type ReaderKeyInput, type ReaderShortcut } from "../src/domain/reader-shortcuts.ts";
import { createLatestRequestGate } from "../src/libs/latest-request.ts";
import { createFlashcardCloseController } from "../src/ui/flashcard-close-controller.ts";
import { shouldRestorePopoverFocus } from "../src/domain/popover-focus.ts";

const escape = (value: string) => value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

test("clampExcerpt：保留必要换行并压缩行内空白后截断", () => {
    assert.equal(clampExcerpt("  a\n\n b  "), "a\n\nb");
    assert.equal(clampExcerpt("  a\r\n\r\n\r\n  b  \t c  "), "a\n\nb c");
    assert.equal(clampExcerpt("x".repeat(EXCERPT_MAX_LENGTH + 10)).length, EXCERPT_MAX_LENGTH);
    assert.equal(clampExcerpt("   "), "");
});

test("buildQuoteBlockDom：引述块 DOM，逐行段落，空文本拒绝", () => {
    const dom = buildQuoteBlockDom("第一行\n\n第二行 <b>", escape);
    assert.ok(dom.startsWith('<div data-type="NodeBlockquote" class="bq">'));
    assert.ok(dom.includes(escape("第一行")));
    assert.ok(dom.includes("&lt;b&gt;"));
    assert.equal((dom.match(/NodeParagraph/g) ?? []).length, 2);
    assert.equal(buildQuoteBlockDom("   \n  ", escape), "");
});

test("buildSummarizePrompt / buildTranslatePrompt：只输出正文的指令式 prompt", () => {
    const summarize = buildSummarizePrompt("深度文章", "正文内容");
    assert.ok(summarize.includes("《深度文章》"));
    assert.ok(summarize.includes("正文内容"));
    assert.ok(!buildSummarizePrompt("", "内容").includes("《》"));
    const translate = buildTranslatePrompt("hello world");
    assert.ok(translate.includes("hello world"));
    assert.ok(translate.includes("只输出译文"));
});

test("speech：规范化文本并按句子拆分，长句不会超过上限", () => {
    assert.equal(normalizeSpeechText("  第一行\n\n 第二行  "), "第一行 第二行");
    assert.deepEqual(chunkSpeechText("第一句。第二句！", 20), ["第一句。 第二句！"]);
    assert.deepEqual(chunkSpeechText("一二三四五六七八", 3), ["一二三", "四五六", "七八"]);
});

test("speech：朗读速度限制在支持的档位", () => {
    assert.equal(clampSpeechRate(Number.NaN), 1);
    assert.equal(clampSpeechRate(0.1), 0.75);
    assert.equal(clampSpeechRate(1.13), 1.25);
    assert.equal(clampSpeechRate(2), 1.5);
});

test("speech：按当前段落选择中英文 voice 语言", () => {
    assert.equal(speechLanguage("这是中文文章"), "zh-CN");
    assert.equal(speechLanguage("This is an English article"), "en-US");
});

const readerKey: ReaderKeyInput = { key: "j", mode: "read", focused: true, blocked: false };

test("阅读单键：只在当前阅读页签焦点内执行映射", () => {
    const mappings: Array<[string, ReaderShortcut]> = [
        ["j", "scrollDown"], ["k", "scrollUp"], ["e", "edit"],
        ["m", "done"], ["a", "later"], ["o", "openSource"], ["x", "excerpt"], ["?", "help"],
        ["F", "toggleImmersive"],
        ["y", "copyBlockRef"],
    ];
    for (const [key, action] of mappings) {
        assert.equal(readerShortcut({ ...readerKey, key }), action);
        assert.equal(readerShortcut({ ...readerKey, key, focused: false }), null);
        assert.equal(readerShortcut({ ...readerKey, key, mode: "edit" }), null);
        assert.equal(readerShortcut({ ...readerKey, key, blocked: true }), null);
    }
    for (const key of ["J", "M", "Enter", "ArrowDown", " ", "/", "Escape", "Unidentified"]) {
        assert.equal(readerShortcut({ ...readerKey, key }), null);
    }
});

test("阅读单键：IME、宿主已处理事件和组合修饰键不会写入或滚动", () => {
    for (const patch of [
        { isComposing: true }, { keyCode: 229 }, { defaultPrevented: true },
        { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true },
    ]) {
        for (const key of ["j", "k", "e", "m", "a", "o", "x", "h"]) {
            assert.equal(readerShortcut({ ...readerKey, key, ...patch }), null);
        }
        if (!patch.shiftKey) {
            assert.equal(readerShortcut({ ...readerKey, key: "H", ...patch }), null);
        }
    }
    assert.equal(readerShortcut({ ...readerKey, key: "h" }), "nextHighlight");
    assert.equal(readerShortcut({ ...readerKey, key: "H", shiftKey: true }), "prevHighlight");
    assert.equal(readerShortcut({ ...readerKey, key: "?", shiftKey: true }), "help");
    assert.equal(readerShortcut({ ...readerKey, key: "?", shiftKey: true, ctrlKey: true }), null);
});

test("阅读单键：长按只允许滚动，不重复状态、编辑和摘录动作", () => {
    assert.equal(readerShortcut({ ...readerKey, repeat: true }), "scrollDown");
    assert.equal(readerShortcut({ ...readerKey, key: "k", repeat: true }), "scrollUp");
    for (const key of ["e", "m", "a", "o", "x", "?", "h", "H"]) {
        assert.equal(readerShortcut({ ...readerKey, key, repeat: true }), null);
    }
});

test("上下文请求：迟到的旧文响应不能覆盖新文，卸载使当前请求失效", async () => {
    const requests = createLatestRequestGate();
    let displayed = "";
    let completeOld: (value: string) => void = () => undefined;
    const oldResponse = new Promise<string>((resolve) => { completeOld = resolve; });
    const oldCurrent = requests.begin();
    const oldRead = oldResponse.then((value) => { if (oldCurrent()) displayed = value; });
    const newCurrent = requests.begin();
    if (newCurrent()) displayed = "new-document";
    completeOld("old-document");
    await oldRead;
    assert.equal(displayed, "new-document");
    requests.invalidate();
    assert.equal(newCurrent(), false);
    assert.equal(requests.begin()(), true);
    assert.equal(oldCurrent(), false);
});

test("ReaderTab 快捷键接线：稍后读(A)、打开原文(O)与帮助浮层Escape关闭（T-3401）", () => {
    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    assert.match(tab, /if \(action === "later"\) \{[\s\S]*?void writeStatus\("later"\);/);
    assert.match(tab, /if \(action === "openSource"\) \{[\s\S]*?openSource\(\);/);
    assert.match(tab, /if \(event\.key === "Escape"\) \{[\s\S]*?shortcutHelp = false;/);
    assert.match(tab, /<div><dt><kbd>a<\/kbd><\/dt><dd>\{t\(i18n, "reader\.shortcutLater"\)\}<\/dd><\/div>/);
    assert.match(tab, /<div><dt><kbd>o<\/kbd><\/dt><dd>\{t\(i18n, "reader\.shortcutOpenSource"\)\}<\/dd><\/div>/);
    assert.match(tab, /<div><dt><kbd>Esc<\/kbd><\/dt><dd>\{t\(i18n, "reader\.shortcutEscape"\)\}<\/dd><\/div>/);
});

test("ReaderTab 伴读 AI 结果卡片可关闭与问答输入 Escape 清空（T-3402）", () => {
    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    assert.match(tab, /if \(aiResult \|\| questionResult\) \{[\s\S]*?aiResult = null;[\s\S]*?questionResult = null;/);
    assert.match(tab, /if \(immersive\) \{[\s\S]*?void exitImmersive\(\);/);
    assert.match(tab, /if \(event\.key === "Escape" && question\) \{ event\.stopPropagation\(\); question = ""; \}/);
    assert.match(tab, /onclick=\{\(\) => \{ aiResult = null; \}\}>[\s\S]*?\{t\(i18n, "action\.close"\)\}/);
    assert.match(tab, /onclick=\{\(\) => \{ questionResult = null; \}\}>[\s\S]*?\{t\(i18n, "action\.close"\)\}/);
});

test("buildAiCalloutBlockDom 格式化与 ReaderTab 插入正文开头接线（T-3416）", () => {
    const dom = buildAiCalloutBlockDom("第一段核心观点。\n第二段补充说明。", {
        title: "全文总结",
        source: "Claude 3.5",
    }, escape);
    assert.ok(dom.includes('<div data-type="NodeBlockquote" class="bq">'));
    assert.ok(dom.includes('<strong>✨ 全文总结（Claude 3.5）</strong>'));
    assert.ok(dom.includes('<div data-type="NodeParagraph" class="p">第一段核心观点。</div>'));
    assert.ok(dom.includes('<div data-type="NodeParagraph" class="p">第二段补充说明。</div>'));

    // 空文本安全返回空串
    assert.equal(buildAiCalloutBlockDom("", { title: "空" }, escape), "");
    assert.equal(buildAiCalloutBlockDom("   \n\n  ", { title: "空" }, escape), "");

    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    assert.match(tab, /insertAiCalloutToDocument/);
    assert.match(tab, /insertAiResultCallout/);
    assert.match(tab, /insertQuestionCallout/);
    assert.match(tab, /\{t\(i18n, "reader\.aiInsertCallout"\)\}/);
});

test("ReaderTab 正文搜索与高亮批注伴生栏接线（T-3419 与批注优化）", () => {
    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    assert.match(tab, /import ReaderSearch from "\.\/ReaderSearch\.svelte";/);
    assert.match(tab, /import \{ isFindShortcut \} from "\.\.\/domain\/reader-search";/);
    assert.match(tab, /import \{ listDocHighlights, type HighlightItem \} from "\.\.\/services\/highlights";/);
    assert.match(tab, /import \{ estimateReadingPercentage \} from "\.\.\/domain\/reading-position";/);
    assert.match(tab, /<ReaderSearch bind:open=\{searchOpen\}/);
    assert.match(tab, /class="glean-reader__progress-bar"/);
    assert.match(tab, /class="glean-reader__highlights-list"/);
    assert.match(tab, /scrollToHighlight\(hl\.id\)/);
    assert.match(tab, /class="glean-reader__selection-bar"/);
    assert.match(tab, /\{t\(i18n, "reader\.selectionToolbar"\)\}/);
    assert.match(tab, /class="[^"]*glean-reader__toolbar-theme[^"]*"/);
    assert.match(tab, /\{t\(i18n, "reader\.themeToggle"\)\}/);
    assert.match(tab, /class="glean-wechat-publisher"/);
    assert.match(tab, /class="glean-wechat-publisher__head"/);
    assert.match(tab, /\{t\(i18n, "wechat\.badge"\)\}/);
    assert.match(tab, /\{t\(i18n, "reader\.openWeread"\)\}/);
    assert.match(tab, /\{t\(i18n, "reader\.copyCleanUrl"\)\}/);
    assert.match(tab, /\{t\(i18n, "wechat\.moreFromAuthor", \{ n: authorArticles\.length \}\)\}/);
    assert.match(tab, /\{t\(i18n, "wechat\.seriesTitle", \{ n: seriesArticles\.length \}\)\}/);
    assert.match(tab, /onclick=\{\(\) => startSpeech\("selection"\)\}/);
    assert.match(tab, /class="glean-reader__side-nav"/);
    assert.match(tab, /class="glean-reader__preset-prompts"/);
    assert.match(tab, /\{t\(i18n, "reader\.quickPromptPoints"\)\}/);
    assert.match(tab, /\{t\(i18n, "reader\.copyAllHighlights"\)\}/);
    assert.match(tab, /class="glean-reader__metric-capsule"/);
    assert.match(tab, /class="glean-reader__tags-bar"/);
    assert.match(tab, /class="glean-reader__highlight-dot-btn"/);
    assert.match(tab, /class="glean-reader__back-to-top"/);
    assert.match(tab, /\{t\(i18n, "reader\.backToTop"\)\}/);
    assert.match(tab, /onclick=\{scrollToTop\}/);
    assert.match(tab, /glean-wechat-publisher__rescan-btn/);
    assert.match(tab, /\{t\(i18n, "wechat\.rescanAuthor"\)\}/);
    assert.match(tab, /\{t\(i18n, "reader\.highlightFilterPlaceholder"\)\}/);
    assert.match(tab, /examFromHighlight\(hl\)/);
    assert.match(tab, /class="glean-reader__floating-progress"/);
    assert.match(tab, /\{t\(i18n, "reader\.remainingMinutes", \{ n: remainingMinutes \}\)\}/);
    assert.match(tab, /if \(excerpt \|\| memoInputOpen\) \{/);
    assert.match(tab, /class="glean-reader__floating-speech"/);
    assert.match(tab, /class="glean-reader__speech-pulse"/);
    assert.match(tab, /onclick=\{toggleSpeechPause\}/);
    assert.match(tab, /class="glean-reader__selection-colors"/);
    assert.match(tab, /class="glean-reader__selection-color-btn"/);
    assert.match(tab, /onclick=\{\(\) => void quoteExcerpt\(undefined, color\)\}/);
    assert.match(tab, /action === "nextHighlight"/);
    assert.match(tab, /action === "prevHighlight"/);
    assert.match(tab, /onclick=\{stopSpeech\}/);
});

test("ReaderTab 顶栏红心收藏按钮、Alt+F/Alt+C 快捷键与帮助说明（T-3498 / T-3516）", () => {
    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    assert.match(tab, /glean-reader__toolbar-fav/);
    assert.match(tab, /toggleFavorite/);
    assert.match(tab, /event\.altKey && \(event\.key === "f" \|\| event\.key === "F"\)/);
    assert.match(tab, /event\.altKey && \(event\.key === "c" \|\| event\.key === "C"\)/);
    assert.match(tab, /copyCitation\("bibtex"\)/);
    assert.match(tab, /copyCitation\("gbt"\)/);
    assert.match(tab, /event\.altKey && \(event\.key === "s" \|\| event\.key === "S"\)/);
    assert.match(tab, /event\.altKey && \(event\.key === "p" \|\| event\.key === "P"\)/);
    assert.match(tab, /event\.altKey && \(event\.key === "e" \|\| event\.key === "E"\)/);
    assert.match(tab, /event\.altKey && \(event\.key === "q" \|\| event\.key === "Q"\)/);
    assert.match(tab, /quoteCardFromExcerpt/);
    assert.match(tab, /cycleTheme\(\)/);
    assert.match(tab, /<kbd>Alt\+F<\/kbd>/);
    assert.match(tab, /<kbd>Alt\+C<\/kbd>/);
    assert.match(tab, /<kbd>Alt\+Shift\+C<\/kbd>/);
    assert.match(tab, /<kbd>Alt\+Q<\/kbd>/);
    assert.match(tab, /<kbd>Alt\+S<\/kbd>/);
    assert.match(tab, /<kbd>Alt\+P<\/kbd>/);
    assert.match(tab, /<kbd>Alt\+E<\/kbd>/);
});

test("ReaderTab 大纲项章节块引用复制与过滤框 Escape 清空接线（T-3506）", () => {
    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    assert.match(tab, /copyOutlineBlockRef/);
    assert.match(tab, /glean-reader__outline-copy-ref/);
    assert.match(tab, /glean-reader__outline-row/);
    assert.match(tab, /if \(e\.key === "Escape" && outlineFilter\)/);
});

test("GL-UX-03: ReaderTab 切文不重置 companionTab，加载/保存伴生栏偏好", () => {
    const reader = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    assert.doesNotMatch(reader, /readingPercentage = null;\s*companionTab = "notes";/, "文档加载重置块不得强制回到 notes");
    assert.match(reader, /prefs\.readerCompanionTab/, "ReaderTab 应读取持久化的 readerCompanionTab");
    assert.match(reader, /readerCompanionTab:\s*next/, "ReaderTab 切换 tab 应保存 readerCompanionTab");
    assert.match(reader, /function persistCompanionTab\(/, "ReaderTab 应有统一的 tab 切换持久化函数");
    assert.match(reader, /foldNodes = \[\];[\s\S]{0,1200}if \(companionTab === "fold"\) void refreshFoldNodes\(id\);/, "切文时若停留在 fold 伴生栏应重载折叠节点");
});

test("GL-UX-11: 摘录卡移除整卡 role=button，原文按钮与更多菜单不再互相劫持", () => {
    const reader = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    assert.doesNotMatch(reader, /glean-reader__highlight-card[^>]*role="button"/, "摘录卡容器不得再是 role=button");
    assert.doesNotMatch(reader, /glean-reader__highlight-card[^>]*tabindex="0"/, "摘录卡容器不得再整卡进入 Tab 顺序");
    assert.doesNotMatch(reader, /glean-reader__highlight-card[^>]*onclick=/, "摘录卡容器不得再绑定整卡点击");
    assert.doesNotMatch(reader, /glean-reader__highlight-card[^>]*onkeydown=/, "摘录卡容器不得再绑定整卡 keydown");
    assert.match(reader, /<button[^>]*class="glean-reader__highlight-text"[^>]*onclick=\{\(\) => openHighlightSource\(hl\)\}/, "原文正文改为独立按钮打开原文");
});

test("GL-UX-04: 伴生栏一级直达 AI 伴读与五阶分层", () => {
    const reader = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    const navStart = reader.indexOf('<div class="glean-reader__side-nav" role="tablist"');
    const navEnd = reader.indexOf("{#if isWechatArticle", navStart);
    const nav = reader.slice(navStart, navEnd);
    assert.ok(navStart > 0 && navEnd > navStart, "side-nav 片段存在");
    assert.match(nav, /reader\.companionTabAi/, "一级 tab 应直接渲染 AI 伴读");
    assert.match(nav, /reader\.companionTabFold/, "一级 tab 应直接渲染五阶分层");
    assert.match(nav, /reader\.companionTabTools/, "一级 tab 保留属性与工具");
    assert.doesNotMatch(nav, /glean-gm-subnav/, "不再需要先点伴读与工具才展开二级");
    assert.match(reader, /aria-controls=\{aiPanelId\}/);
    assert.match(reader, /aria-controls=\{foldPanelId\}/);
});

test("GL-UX-09: 批注/闪卡/作者编辑 dirty 关闭走三选一，保存中禁关且保留输入", () => {
    const annotation = readFileSync(new URL("../src/ui/AnnotationEditorDialog.svelte", import.meta.url), "utf8");
    const flashcard = readFileSync(new URL("../src/ui/FlashcardDialog.svelte", import.meta.url), "utf8");
    const author = readFileSync(new URL("../src/ui/AuthorEditor.svelte", import.meta.url), "utf8");
    const bar = readFileSync(new URL("../src/ui/DirtyCloseBar.svelte", import.meta.url), "utf8");

    assert.match(bar, /dialog\.saveAndClose/);
    assert.match(bar, /dialog\.discardChanges/);
    assert.match(bar, /dialog\.keepEditing/);
    assert.match(annotation, /DirtyCloseBar/);
    assert.match(annotation, /function requestClose\(\): void/);
    assert.match(annotation, /if \(isDirty\) \{ closeConfirmOpen = true; return; \}/);
    assert.match(annotation, /async function saveAndClose\(\)/);
    assert.doesNotMatch(annotation, /onclick=\{onClose\}/, "批注关闭按钮不得直接丢弃修改");
    assert.match(annotation, /saving \|\| deleting/, "保存/删除中禁关");
    assert.match(flashcard, /DirtyCloseBar/);
    assert.match(flashcard, /function requestClose\(\): void/);
    assert.match(flashcard, /const isDirty = \$derived\(front !== initialFront \|\| back !== initialBack\)/);
    assert.match(flashcard, /async function confirm\(closeAfter = false\)/);
    assert.match(flashcard, /onclick=\{requestClose\}/);
    assert.match(author, /DirtyCloseBar/);
    assert.match(author, /function requestClose\(\): void/);
    assert.match(author, /const isDirty = \$derived\(Boolean\(editing && snapshot && draft !== snapshot\.raw\)\)/);
    assert.match(author, /onclick=\{requestClose\}/);
    assert.doesNotMatch(author, /if \(event\.key === "Escape" && editing && !busy\) \{[\s\S]{0,300}\bclose\(\);/);
    assert.match(flashcard, /createFlashcardCloseController/);
    assert.match(flashcard, /registerCloseGuard\?\.\(closeController\.guard\)/);
});

test("GL-UX-09 behavior: FlashcardDialog dirty guard blocks outer X, opens DirtyCloseBar and keep-editing preserves draft", async () => {
    const state = {
        busy: false,
        confirming: false,
        closeConfirmOpen: false,
        front: "Original question",
        initialFront: "Original question",
        back: "Original answer",
        initialBack: "Original answer",
        saveState: "ready",
        hasValidation: false,
        closed: 0,
        saved: 0,
    };
    const controller = createFlashcardCloseController({
        getState: () => ({
            busy: state.busy,
            confirming: state.confirming,
            closeConfirmOpen: state.closeConfirmOpen,
            isDirty: state.front !== state.initialFront || state.back !== state.initialBack,
            saveState: state.saveState,
            hasValidation: state.hasValidation,
        }),
        openDirtyBar: () => { state.closeConfirmOpen = true; },
        closeDirtyBar: () => { state.closeConfirmOpen = false; },
        close: () => { state.closed += 1; },
        save: async (closeAfter) => {
            state.saved += 1;
            if (closeAfter) state.closed += 1;
        },
    });
    const registeredGuard = controller.guard;

    // Clean draft: outer dialog X / mask / Esc may close immediately.
    assert.equal(registeredGuard(), true);
    assert.equal(state.closeConfirmOpen, false);
    assert.equal(state.closed, 0);

    // Dirty draft: outer close path calls the registered guard, gets false and shows DirtyCloseBar.
    state.back = "Edited answer";
    assert.equal(registeredGuard(), false);
    assert.equal(state.closeConfirmOpen, true, "dirty guard must open the three-choice DirtyCloseBar");
    assert.equal(state.closed, 0, "dirty outer close must not drop the draft");
    assert.equal(registeredGuard(), false, "outer close stays blocked while DirtyCloseBar is open");

    // Keep editing: bar closes, draft text is preserved and dialog remains open.
    controller.keepEditing();
    assert.equal(state.closeConfirmOpen, false);
    assert.equal(state.back, "Edited answer");
    assert.equal(state.closed, 0);

    // Busy/confirming blocks outer close without opening the bar; component close button follows requestClose.
    state.busy = true;
    assert.equal(registeredGuard(), false);
    assert.equal(state.closeConfirmOpen, false);
    state.busy = false;
    controller.requestClose();
    assert.equal(state.closeConfirmOpen, true);
    assert.equal(state.closed, 0);

    // Save-and-close uses the shared save path; invalid draft keeps dialog open and dismisses the bar.
    await controller.saveAndClose();
    assert.equal(state.saved, 1);
    assert.equal(state.closed, 1);
    assert.equal(state.closeConfirmOpen, false);
    state.back = "Another edit";
    state.hasValidation = true;
    controller.requestClose();
    assert.equal(state.closeConfirmOpen, true);
    await controller.saveAndClose();
    assert.equal(state.saved, 1, "validation failure must not save");
    assert.equal(state.closed, 1, "validation failure must not close");
    assert.equal(state.closeConfirmOpen, false);
    assert.equal(state.back, "Another edit", "invalid draft text is preserved after blocked save");

    // Discard path closes after dismissing the bar.
    controller.requestClose();
    assert.equal(state.closeConfirmOpen, true);
    controller.discardAndClose();
    assert.equal(state.closeConfirmOpen, false);
    assert.equal(state.closed, 2);
});

test("12.40 阅读排版：桌面 16/18/21/24 默认 18px、行高 1.78、宽度 680/820/960 与标题层级", () => {
    const scss = readFileSync(new URL("../src/index.scss", import.meta.url), "utf8");
    const typographyScss = readFileSync(new URL("../src/styles/components/reader-typography.scss", import.meta.url), "utf8");
    const uiPrefs = readFileSync(new URL("../src/domain/ui-prefs.ts", import.meta.url), "utf8");
    const prefs = readFileSync(new URL("../src/services/prefs.ts", import.meta.url), "utf8");
    assert.match(uiPrefs, /READER_FONT_SIZES = \["small", "normal", "large", "xlarge"\] as const/);
    assert.match(uiPrefs, /small:\s*16,\s*normal:\s*18,\s*large:\s*21,\s*xlarge:\s*24/);
    assert.match(uiPrefs, /compact:\s*1\.55,\s*normal:\s*1\.78,\s*relaxed:\s*1\.95/);
    assert.match(uiPrefs, /narrow:\s*680,\s*normal:\s*820,\s*wide:\s*960/);
    assert.match(uiPrefs, /MOBILE_READER_FONT_SIZES = \[15, 16, 18, 21\] as const/);
    assert.match(uiPrefs, /DEFAULT_MOBILE_READER_FONT_SIZE = 16/);
    assert.match(prefs, /Math\.round\(num\(obj\.lineHeight, 1\.2, 2\.4, 1\.78\) \* 100\) \/ 100/);
    assert.match(scss, /--glean-reader-font-size:\s*18px;/);
    assert.match(scss, /--glean-reader-line-height:\s*1\.78;/);
    assert.match(scss, /--glean-reader-width:\s*min\(100%,\s*820px\);/);
    for (const [tier, px] of [["small", 16], ["normal", 18], ["large", 21], ["xlarge", 24]] as const) {
        assert.match(scss, new RegExp(`\\.glean-reader\\[data-reader-font-size="${tier}"\\]\\s*\\{\\s*--glean-reader-font-size:\\s*${px}px;\\s*\\}`));
    }
    assert.equal((scss.match(/data-reader-font-size="(?:small|normal|large|xlarge)"/g) ?? []).length, 4, "桌面四档字号只保留一处事实源");
    assert.doesNotMatch(scss, /\.glean-reader\[data-reader-font-size="small"\] \.protyle-wysiwyg/);
    assert.match(typographyScss, /\.glean-reader__host :is\(\.protyle-preview > \.b3-typography h1, \.protyle-wysiwyg \[data-subtype="h1"\]\)\s*\{\s*font-size:\s*calc\(var\(--glean-reader-font-size,\s*18px\)\s*\*\s*1\.5556\);[\s\S]*?line-height:\s*1\.3;/);
    assert.match(typographyScss, /data-subtype="h2"[\s\S]*?font-size:\s*calc\(var\(--glean-reader-font-size,\s*18px\)\s*\*\s*1\.2222\);/);
    assert.match(typographyScss, /data-subtype="h3"[\s\S]*?font-size:\s*calc\(var\(--glean-reader-font-size,\s*18px\)\s*\*\s*1\.0556\);/);
    assert.match(typographyScss, /NodeBlockquote[\s\S]*?font-size:\s*calc\(var\(--glean-reader-font-size,\s*18px\)\s*\*\s*1(?:\.0+)?\);/);
    assert.match(typographyScss, /NodeCode[\s\S]*?font-size:\s*0\.9em;/);
    // 默认 18px 近似 28/22/19/18；引用系数 ≥1 与正文等大，四档字号均随 --glean-reader-font-size 缩放不倒挂。
    const factors = { h1: 1.5556, h2: 1.2222, h3: 1.0556, quote: 1 };
    assert.ok(Math.abs(18 * factors.h1 - 28) < 0.05);
    assert.ok(Math.abs(18 * factors.h2 - 22) < 0.05);
    assert.ok(Math.abs(18 * factors.h3 - 19) < 0.05);
    assert.equal(factors.quote, 1);
    for (const px of [16, 18, 21, 24]) {
        assert.ok(px * factors.h3 > px, "任意字号下 h3 都必须大于正文");
        assert.ok(px * factors.quote >= px, "任意字号下 blockquote 都不得小于正文");
        assert.ok(px * factors.h2 > px * factors.h3 && px * factors.h1 > px * factors.h2);
    }
});

test("12.40 外观面板：原生 select 改分段 pill，可键盘操作且 390 触控不低于 44px", () => {
    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    const scss = readFileSync(new URL("../src/styles/components/reader-typography.scss", import.meta.url), "utf8");
    const popoverStart = tab.indexOf("id={appearancePanelId}");
    const popoverEnd = tab.indexOf("</details>", popoverStart);
    assert.ok(popoverStart > 0 && popoverEnd > popoverStart);
    const popover = tab.slice(popoverStart, popoverEnd);
    assert.doesNotMatch(popover, /<select\b/, "外观弹层字号/行距/栏宽不再使用原生 select");
    assert.match(popover, /class="glean-reader__appearance-seg" role="group" aria-label=\{t\(i18n, "reader\.appearanceFontSize"\)\}/);
    assert.match(popover, /class="glean-reader__appearance-seg-btn"/);
    assert.match(popover, /aria-pressed=\{readerAppearance\.fontSize === tier\.value\}/);
    assert.match(popover, /onclick=\{\(\) => void updateAppearance\("lineHeight", tier\.value\)\}/);
    assert.match(scss, /\.glean-reader__appearance-seg-btn\s*\{[\s\S]*?min-height:\s*28px;/);
    assert.match(scss, /@media \(max-width: 640px\), \(pointer: coarse\)\s*\{[\s\S]*?\.glean-reader__appearance-popover \.glean-reader__appearance-seg-btn\s*\{[\s\S]*?min-height:\s*44px;/);
});

test("12.52 阅读器：正文两端对齐 + 自由栏宽（滑块/拖拽手柄，移动隐藏，不改编辑与原网页）", () => {
    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    const scss = readFileSync(new URL("../src/index.scss", import.meta.url), "utf8");
    // 仅阅读模式正文段落两端对齐；标题/列表/代码块/表格/引用/编辑模式不被该规则命中。
    assert.match(scss, /\.glean-reader\[data-reader-mode="read"\]\s+\.glean-reader__host\s+\.protyle-preview > \.b3-typography\s+:is\(p, \[data-type="NodeParagraph"\]\):not\(blockquote \*, li \*, td \*, th \*, pre \*\)\s*\{[^}]*text-align:\s*justify;[^}]*text-justify:\s*inter-ideograph;/);
    assert.doesNotMatch(scss, /text-align:\s*justify[^}]*\.protyle-wysiwyg/s, "编辑模式 .protyle-wysiwyg 不启用两端对齐");
    // 自定义宽度变量与 640–1600 clamp 事实源。
    assert.match(scss, /\.glean-reader\[data-reader-width="custom"\]\s*\{\s*--glean-reader-width:\s*min\(100%,\s*var\(--glean-reader-width-custom,\s*820px\)\);\s*\}/);
    assert.match(tab, /style=\{`--glean-reader-toolbar-height: \$\{toolbarHeight\}px; --glean-reader-width-custom: \$\{readerAppearance\.widthPx \?\? READER_WIDTH_PX\.normal\}px`\}/);
    assert.match(tab, /READER_WIDTH_MIN_PX/);
    assert.match(tab, /READER_WIDTH_MAX_PX/);
    // 左右拖拽手柄 + 滑杆 + 恢复默认，且移动端不渲染手柄。
    assert.match(tab, /class="glean-reader__width-handle glean-reader__width-handle--left"/);
    assert.match(tab, /class="glean-reader__width-handle glean-reader__width-handle--right"/);
    assert.match(tab, /\{#if !facade\.isMobile\}\s*<button\s+type="button"\s+class="glean-reader__width-handle glean-reader__width-handle--left"\s+aria-label=/);
    assert.match(tab, /onpointerdown=\{\(event\) => onWidthHandlePointerDown\(event, "right"\)\}/);
    assert.match(tab, /onkeydown=\{onWidthHandleKeydown\}/);
    assert.match(tab, /type="range"\s+class="glean-reader__width-slider"/);
    assert.match(tab, /onclick=\{resetReaderWidth\}/);
    assert.match(tab, /await saveUiPrefs\(facade\.pluginInstance, \{ readerAppearance: next \}\);/);
    assert.match(scss, /\.glean-reader__width-handle\s*\{[\s\S]*?cursor:\s*col-resize;/);
    assert.match(scss, /@media \(pointer: coarse\), \(max-width: 680px\)\s*\{[\s\S]*?\.glean-reader__width-handle\s*\{\s*display:\s*none !important;\s*\}[\s\S]*?\.glean-reader__width-free\s*\{\s*display:\s*none !important;\s*\}/);
    // 中英词条对齐。
    for (const [file, key] of [["zh_CN.json", "reader.appearanceWidthCustom"], ["en_US.json", "reader.appearanceWidthCustom"], ["zh_CN.json", "reader.appearanceWidthReset"], ["en_US.json", "reader.appearanceWidthReset"], ["zh_CN.json", "reader.widthHandleLabel"], ["en_US.json", "reader.widthHandleLabel"]] as const) {
        const dict = JSON.parse(readFileSync(new URL(`../public/i18n/${file}`, import.meta.url), "utf8"));
        assert.ok(dict[key], `${file} 缺 ${key}`);
    }
});

test("12.40 移动端阅读外观：四档 15/16/18/21 与统一 CSS 变量映射", () => {
    const mobileBar = readFileSync(new URL("../src/ui/MobileReadingBar.svelte", import.meta.url), "utf8");
    const scss = readFileSync(new URL("../src/styles/components/mobile-reader.scss", import.meta.url), "utf8");
    assert.match(mobileBar, /MOBILE_READER_FONT_SIZES/);
    assert.match(mobileBar, /MOBILE_READER_LINE_HEIGHTS/);
    assert.match(mobileBar, /class="glean-mobile-typography-seg"/);
    assert.match(mobileBar, /use:domEvents=\{\{ click: \(\) => updateAppearance\(\{ fontSize: size \}\) \}\}/);
    assert.match(mobileBar, /target\.style\.setProperty\("--glean-mobile-reader-side-pad", "20px"\)/);
    assert.match(scss, /\.protyle\.glean-protyle--has-mobile-bar \.protyle-wysiwyg,[\s\S]*?padding-inline:\s*var\(--glean-mobile-reader-side-pad,\s*20px\)\s*!important/);
    assert.doesNotMatch(mobileBar, /min="12"[\s\S]{0,160}max="26"/, "移动端不再用 12–26 连续拖动条替代四档字号");
});

test("12.40 ActionPopover 现代化：分组/图标/kbd/aria-checked/菜单焦点与 roving 键盘", () => {
    const pop = readFileSync(new URL("../src/ui/ActionPopover.svelte", import.meta.url), "utf8");
    const tab = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    const scss = readFileSync(new URL("../src/styles/components/action-popover.scss", import.meta.url), "utf8");
    const indexScss = readFileSync(new URL("../src/index.scss", import.meta.url), "utf8");
    assert.match(pop, /menu\?: boolean;/);
    assert.match(pop, /role=\{menu \? "menu" : "dialog"\}/);
    assert.match(pop, /aria-haspopup=\{menu \? "menu" : "dialog"\}/);
    assert.match(pop, /focusInitialItem\(\)/);
    assert.match(pop, /setRovingTabIndex\(items, 0\)/);
    assert.match(pop, /\["ArrowDown", "ArrowUp", "Home", "End"\]/);
    assert.match(pop, /event\.key === "ArrowDown"[\s\S]*?event\.key === "ArrowUp"[\s\S]*?event\.key === "Home"[\s\S]*?event\.key === "End"/);
    assert.match(pop, /event\.key === "Escape"[\s\S]*?close\(true\)/);
    // P2 复核：菜单项激活后焦点回触发器；打开新弹层的动作不抢焦点；菜单打开时 Alt 快捷键被拦截。
    assert.match(pop, /shouldRestorePopoverFocus\(\{/);
    assert.match(pop, /const opensLayer = Boolean\(btn\.closest\("\[data-opens-layer\]"\)\)/);
    assert.match(pop, /queueMicrotask\(\(\) => close\(false, \{ keepFocusForLayer: opensLayer \}\)\)/);
    assert.match(tab, /data-opens-layer[^>]*glean-reader__toolbar-unregister/);
    assert.match(tab, /\.b3-dialog, \.b3-menu, \[role="menu"\], \[role="dialog"\], \[aria-modal="true"\]/);
    const focusBase = { restoreRequested: false, opensLayer: false, activeInsideRoot: true, activeIsBody: false, triggerConnected: true };
    assert.equal(shouldRestorePopoverFocus(focusBase), true, "activeElement 仍在 root 内 → 归还触发器");
    assert.equal(shouldRestorePopoverFocus({ ...focusBase, activeInsideRoot: false, activeIsBody: true }), true, "隐藏后落 body → 归还触发器");
    assert.equal(shouldRestorePopoverFocus({ ...focusBase, activeInsideRoot: false, activeIsBody: false }), false, "焦点已被外部新控件接管 → 不抢");
    assert.equal(shouldRestorePopoverFocus({ ...focusBase, opensLayer: true }), false, "打开新弹层的动作不抢焦点");
    assert.equal(shouldRestorePopoverFocus({ ...focusBase, activeInsideRoot: false, activeIsBody: true, opensLayer: true }), false);
    assert.equal(shouldRestorePopoverFocus({ ...focusBase, restoreRequested: true, activeInsideRoot: false, activeIsBody: false }), true, "Esc/外部栈关闭显式归还");
    assert.equal(shouldRestorePopoverFocus({ ...focusBase, restoreRequested: true, triggerConnected: false }), false, "触发器已卸载则安全跳过");
    assert.match(indexScss, /\.glean-action-popover__body \{\s*display:\s*none;[^}]*width:\s*min\(288px,\s*calc\(100vw - 16px\)\)/);
    assert.match(scss, /\.glean-action-popover__body \.glean-action-popover__group-label\s*\{[\s\S]*?font-size:\s*12px;[\s\S]*?font-weight:\s*600/);
    assert.match(scss, /\.glean-action-popover__body \.glean-action-popover__item\s*\{[\s\S]*?min-height:\s*36px/);
    assert.match(scss, /\.glean-action-popover__body \.glean-action-popover__kbd\s*\{/);
    assert.match(scss, /\.glean-action-popover__body \.glean-action-popover__item--danger\s*\{[\s\S]*?color:\s*var\(--glean-danger\)\s*!important/);
    assert.match(scss, /@media \(max-width: 680px\), \(pointer: coarse\)\s*\{[\s\S]*?\.glean-action-popover__body \.glean-action-popover__item\s*\{[\s\S]*?min-height:\s*44px/);
    assert.match(indexScss, /\.glean-reader__toolbar :where\(\.glean-btn, \.glean-seg__btn\):not\(\.glean-action-popover__body \*\)/);
    assert.match(tab, /<ActionPopover label=\{t\(i18n, "reader\.moreActions"\)\} compact menu>/);
    assert.match(tab, /class="glean-action-popover__group"/);
    assert.match(tab, /role="menuitemcheckbox" aria-checked=\{context\.favorite\}/);
    assert.match(tab, /glean-action-popover__item--danger/);
    assert.match(tab, /{#if !facade\.isMobile}<kbd class="glean-action-popover__kbd">Alt\+F<\/kbd>\{\/if\}/);
});

test("12.40 ProtyleHost 加载态使用 4-6 行骨架并保留 aria live", () => {
    const protyle = readFileSync(new URL("../src/ui/ProtyleHost.svelte", import.meta.url), "utf8");
    const scss = readFileSync(new URL("../src/styles/components/protyle-loading.scss", import.meta.url), "utf8");
    assert.match(protyle, /class="glean-protyle-skeleton" aria-hidden="true"/);
    assert.ok((protyle.match(/class="glean-protyle-skeleton__line/g) ?? []).length >= 4, "加载骨架至少 4 行");
    assert.ok((protyle.match(/class="glean-protyle-skeleton__line/g) ?? []).length <= 6, "加载骨架最多 6 行");
    assert.match(protyle, /role="status" aria-live=\{stage === "failed" \? "assertive" : "polite"\}/);
    assert.match(protyle, /glean-protyle-status__loading-row/);
    assert.match(scss, /\.glean-protyle-skeleton__line\s*\{/);
    assert.match(scss, /@keyframes glean-protyle-skeleton-shimmer/);
});

test("12.40 P2 移动端：备份 diff 表格成字段卡片、AI 批量按容器宽度紧凑且触控 ≥44px", () => {
    const backup = readFileSync(new URL("../src/ui/BackupPanel.svelte", import.meta.url), "utf8");
    assert.match(backup, /<span class="glean-backup__cell-label">\{t\(i18n, "backup\.before"\)\}<\/span><pre>/);
    assert.match(backup, /<span class="glean-backup__cell-label">\{t\(i18n, "backup\.after"\)\}<\/span><pre>/);
    assert.match(backup, /@media \(max-width: 600px\)\s*\{[\s\S]*?\.glean-backup__table thead \{ display: none; \}[\s\S]*?\.glean-backup__table tbody \{ display: grid;/);
    assert.match(backup, /\.glean-backup__table tr \{ box-sizing: border-box; padding: var\(--glean-space-2\);/);
    assert.match(backup, /\.glean-backup__table th,\s*\.glean-backup__table td \{ box-sizing: border-box; max-width: none;/);
    assert.match(backup, /\.glean-backup__table th label \{[^}]*min-height: 44px/);
    assert.match(backup, /\.glean-backup__cell-label \{ display: block;/);

    const aiBatch = readFileSync(new URL("../src/ui/AiBatchPanel.svelte", import.meta.url), "utf8");
    assert.match(aiBatch, /@container glean-content \(max-width: 600px\)\s*\{/);
    assert.match(aiBatch, /\.glean-ai-batch__head > \.glean-btn \{ min-height: 44px; min-width: 44px; \}/);
    assert.match(aiBatch, /\.glean-ai-batch button \{ min-height: 44px; \}/);
    assert.match(aiBatch, /\.glean-ai-batch__pager \{ display: grid; grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\); width: 100%; \}/);
    assert.match(aiBatch, /\.glean-ai-batch__pager > span \{ min-width: 0; padding-inline: 4px; overflow-wrap: anywhere; \}/);
    assert.match(aiBatch, /@container glean-content \(max-width: 360px\)/);
    assert.doesNotMatch(aiBatch, /@media \(max-width: 600px\)/, "AI 批量不再按视口宽度响应，320px Dock 下也走紧凑布局");
});
