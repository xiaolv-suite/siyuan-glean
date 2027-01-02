import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { createSourceFile, isFunctionDeclaration, ScriptTarget, transpileModule } from "typescript";
import { auditTaskLedger } from "../scripts/task-ledger.mjs";

if (typeof globalThis.document === "undefined") {
    globalThis.document = {
        createElement: () => ({
            style: {}, dataset: {},
            setAttribute() {}, appendChild() {},
            addEventListener() {}, removeEventListener() {},
            querySelector: () => null, querySelectorAll: () => [],
        }),
        head: { appendChild() {} },
        body: { appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {}, removeEventListener() {},
    };
}

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-tp007:siyuan", shortCircuit: true };
        if (specifier.endsWith(".svelte")) return { url: "glean-tp007:svelte", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-tp007:siyuan") {
            return {
                format: "module",
                source: [
                    "export const fetchSyncPost = async () => ({ code: 0, data: {} });",
                    "export const getFrontend = () => 'desktop';",
                    "export const openTab = () => undefined;",
                    "export const showMessage = () => undefined;",
                    "export const getAllEditor = () => [];",
                    "export class Menu { addItem() {} addSeparator() {} open() {} close() {} }",
                    "export class Dialog { element = globalThis.document.createElement('div'); destroy() {} }",
                    "export class Plugin { constructor(options) { Object.assign(this, options); this.eventBus = { on() {}, off() {} }; } }",
                ].join("\n"),
                shortCircuit: true,
            };
        }
        if (url === "glean-tp007:svelte") {
            return { format: "module", source: "export default {};", shortCircuit: true };
        }
        if (url.endsWith(".json")) {
            return { format: "module", source: `export default ${readFileSync(fileURLToPath(url), "utf8")};`, shortCircuit: true };
        }
        return nextLoad(url, context);
    },
});

const ROOT = resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const { rememberLibraryReturn, libraryReturnState, clearLibraryReturn } = await import("../src/domain/library-return.ts");
const { InboxSyncCoordinator } = await import("../src/coordinators/inbox-sync.ts");
const { ReaderActionsCoordinator } = await import("../src/coordinators/reader-actions.ts");

test("T-NB-02：当前执行板 ◐ 压至 <= 30，验收债表诚实标 ⏸ 且账本门禁全绿", () => {
    const todo = read("TODO.md");
    const handoff = read("docs/HANDOFF.md");
    const boardStart = todo.indexOf("## 当前执行板");
    const debtStart = todo.indexOf("### 待真机集中验收债表");
    const m0Start = todo.indexOf("## M0 尖刺验证");
    assert.ok(boardStart >= 0 && debtStart > boardStart && m0Start > debtStart);

    const fullBoard = todo.slice(boardStart, m0Start);
    const activeHalfCount = (fullBoard.match(/^- \[◐\]/gm) ?? []).length;
    assert.ok(activeHalfCount <= 30, `当前执行板 ◐ 数量应 <= 30，实际 ${activeHalfCount}`);

    const debtSection = todo.slice(debtStart, m0Start);
    const deferredCount = (debtSection.match(/^- \[⏸\]/gm) ?? []).length;
    assert.ok(deferredCount >= 140, `验收债表应承接迁入项，实际 ${deferredCount}`);

    const boardDeferred = todo.slice(debtStart, todo.indexOf("### 先闭环"));
    assert.equal((boardDeferred.match(/^- \[x\]/gm) ?? []).length, 0, "验收债表禁止将待真机项伪标为 [x]");

    const audit = auditTaskLedger(todo, handoff);
    assert.equal(audit.ok, true);
    assert.ok(audit.tasks.length >= 150);
    assert.deepEqual(audit.currentDuplicates, []);
    assert.deepEqual(audit.missingFields, []);
    assert.deepEqual(audit.staleNextTaskMentions, []);
});

test("T-3366：返回列表第 40 篇恢复筛选、选中、键盘焦点行、renderLimit 与 scrollTop（0 偏移）", () => {
    clearLibraryReturn();
    const dock = read("src/ui/DockPanel.svelte");
    const script = dock.match(/<script lang="ts">([\s\S]*?)<\/script>/)[1];
    const ast = createSourceFile("DockPanel.ts", script, ScriptTarget.Latest, true);
    const names = [
        "listScroller",
        "captureLibraryReturn",
        "restoreReturnSelection",
        "applyReturnFilter",
        "restoreReturnView",
        "restoreReturnScroll",
        "focusRowIndex",
    ];
    const code = transpileModule(
        names.map((name) => ast.statements.find((item) => isFunctionDeclaration(item) && item.name?.text === name).getText(ast)).join("\n")
        + "\nglobalThis.api = { captureLibraryReturn, restoreReturnView, restoreReturnScroll };",
        { compilerOptions: { target: ScriptTarget.ESNext } },
    ).outputText;

    const clips = {};
    for (let i = 1; i <= 50; i += 1) {
        clips[`clip-${i}`] = { id: `clip-${i}`, title: `Article ${i}`, status: "reading" };
    }
    const focusCalls = [];
    const scroller = { scrollTop: 1840 };
    const row40Title = { focus: (opts) => focusCalls.push({ id: "clip-40", opts }) };
    const row40 = {
        getAttribute: (name) => (name === "data-glean-clip-id" ? "clip-40" : null),
        querySelector: (sel) => (sel.includes("glean-drow__ti") ? row40Title : null),
    };
    const rootEl = {
        querySelector: (sel) => {
            if (sel === ".glean-lib__main, .glean-kanban, .glean-list") return scroller;
            if (sel === '[data-glean-clip-id="clip-40"]') return row40;
            return null;
        },
    };
    const scope = {
        isTabCanvas: true,
        facade: { isMobile: false },
        rootEl,
        document: {
            activeElement: {
                closest: (sel) => (sel === "[data-glean-clip-id]" ? row40 : null),
            },
        },
        CSS: { escape: (v) => v },
        index: { clips, candidates: {} },
        rows: Object.values(clips),
        kanbanCols: [],
        selection: new Set(["clip-40", "clip-41"]),
        keyboardCursorId: "clip-40",
        renderLimit: 45,
        prefsUserTouched: false,
        view: "library",
        navBucket: "list",
        listSubFilter: "reading",
        archivedSubFilter: "reference",
        selectedSite: "",
        selectedAuthor: "",
        selectedTag: "deep-read",
        selectedAiTag: "",
        selectedSource: "",
        selectedTimeSource: "",
        selectedContentType: "",
        selectedReadingTimeTier: "all",
        selectedFavoriteOnly: false,
        keyword: "",
        sortBy: "time",
        sortDirection: "desc",
        activeQueue: "reading",
        authorTimeline: false,
        layoutMode: "list",
        rememberLibraryReturn,
        libraryReturnState,
        clearLibraryReturn,
    };
    Object.defineProperty(scope, "activeFilterKey", {
        get: () => `${scope.selectedTag}|${scope.activeQueue}|${scope.layoutMode}`,
    });
    runInNewContext(code, scope);

    // 1. Capture before opening row #40
    scope.api.captureLibraryReturn();
    const saved = libraryReturnState();
    assert.ok(saved);
    assert.equal(saved.scrollTop, 1840);
    assert.equal(saved.focusedId, "clip-40");
    assert.equal(saved.renderLimit, 45);
    assert.deepEqual(Array.from(saved.selection), ["clip-40", "clip-41"]);

    // 2. Simulate tab hide / mobile remount losing filter, selection, cursor, renderLimit & scrollTop
    scope.selectedTag = "";
    scope.selection = new Set();
    scope.keyboardCursorId = "";
    scope.renderLimit = 20;
    scroller.scrollTop = 0;

    // 3. Restore view then scroll+focus
    scope.api.restoreReturnView(saved);
    assert.equal(scope.selectedTag, "deep-read");
    assert.deepEqual(Array.from(scope.selection), ["clip-40", "clip-41"]);
    assert.equal(scope.keyboardCursorId, "clip-40");
    assert.equal(scope.renderLimit, 45);

    scope.api.restoreReturnScroll(saved, scope.activeFilterKey);
    assert.equal(scroller.scrollTop, 1840);
    assert.equal(focusCalls.length, 1);
    assert.equal(focusCalls[0].id, "clip-40");
    assert.equal(focusCalls[0].opts.preventScroll, true);
    assert.equal(libraryReturnState(), null);

    // 4. Filter reset $effect must keep expanded renderLimit while returning to the matching filterKey
    assert.match(dock, /const pendingReturn = libraryReturnState\(\);\s*if \(!pendingReturn \|\| pendingReturn\.filterKey !== activeFilterKey\) \{\s*renderLimit = LIBRARY_RENDER_PAGE;\s*\}/);
});

test("T-1802：普通编辑器选区右键菜单提供摘录为引述与朗读选区，卸载取消朗读", async () => {
    const spoken = [];
    let cancelled = 0;
    const prevWindow = globalThis.window;
    const prevUtterance = globalThis.SpeechSynthesisUtterance;
    globalThis.SpeechSynthesisUtterance = class FakeUtterance {
        constructor(text) {
            this.text = text;
            this.lang = "";
            this.onend = null;
            this.onerror = null;
        }
    };
    globalThis.window = {
        speechSynthesis: {
            cancel() { cancelled += 1; },
            speak(u) { spoken.push(u); },
        },
    };
    try {
        let excerptCalls = 0;
        const actions = new ReaderActionsCoordinator({
            i18n: {
                "pluginName": "小驴拾遗",
                "reader.excerptQuote": "摘录为引述",
                "reader.speechSelection": "朗读选区",
                "reader.speechNoText": "没有可朗读的正文",
                "reader.speechFailed": "朗读失败",
            },
            requireCurrentDoc: () => "",
        });
        const items = [];
        const inboxSync = new InboxSyncCoordinator({
            pluginInstance: {},
            i18n: {
                "pluginName": "小驴拾遗",
                "reader.excerptQuote": "摘录为引述",
                "reader.speechSelection": "朗读选区",
                "flashcard.menuMake": "制卡 ${n}",
                "action.addToInbox": "加入拾遗库",
            },
            settings: {},
            currentDocId: () => "doc-1",
            openReadingDocument: () => {},
            notifyDataChanged: () => {},
            openPanel: () => {},
            openSettings: () => {},
            cardSelection: () => ({ quote: "你好世界测试选区", docId: "doc-1", blockId: "blk-1" }),
            makeCardFromSelection: async () => {},
            excerptQuoteFromSelection: async () => { excerptCalls += 1; },
            speakSelectionText: (text) => actions.speakSelectionText(text),
        });

        inboxSync.onMenuContent({
            detail: { protyle: { block: { rootID: "doc-1" } }, menu: { addItem: (item) => items.push(item) } },
        });
        const ids = items.map((x) => x.id);
        assert.ok(ids.includes("glean-excerpt-quote"));
        assert.ok(ids.includes("glean-speak-selection"));

        await items.find((x) => x.id === "glean-excerpt-quote").click();
        assert.equal(excerptCalls, 1);

        items.find((x) => x.id === "glean-speak-selection").click();
        assert.equal(cancelled, 1);
        assert.equal(spoken.length, 1);
        assert.equal(spoken[0].lang, "zh-CN");

        // Stop speech prevents queued chunk from playing on late onend
        actions.stopSelectionSpeech();
        assert.equal(cancelled, 2);
        spoken[0].onend?.();
        assert.equal(spoken.length, 1);

        // No selection -> neither excerpt nor speech entry added
        const emptyItems = [];
        const emptySync = new InboxSyncCoordinator({
            pluginInstance: {},
            i18n: {},
            settings: {},
            currentDocId: () => "doc-1",
            openReadingDocument: () => {},
            notifyDataChanged: () => {},
            openPanel: () => {},
            openSettings: () => {},
            cardSelection: () => null,
            makeCardFromSelection: async () => {},
            excerptQuoteFromSelection: async () => {},
            speakSelectionText: () => {},
        });
        emptySync.onMenuContent({
            detail: { protyle: { block: { rootID: "doc-1" } }, menu: { addItem: (item) => emptyItems.push(item) } },
        });
        assert.ok(!emptyItems.some((x) => x.id === "glean-excerpt-quote" || x.id === "glean-speak-selection"));

        // Lifecycle cleanup wired in src/index.ts onunload
        assert.match(read("src/index.ts"), /this\.readerActions\?\.stopSelectionSpeech\?\.\(\);/);
    } finally {
        if (prevWindow === undefined) delete globalThis.window;
        else globalThis.window = prevWindow;
        if (prevUtterance === undefined) delete globalThis.SpeechSynthesisUtterance;
        else globalThis.SpeechSynthesisUtterance = prevUtterance;
    }
});

test("390×844 移动端选区浮条接入 visualViewport 键盘避让与安全区且清除冗余 38px 覆盖", () => {
    const readerTab = read("src/ui/ReaderTab.svelte");
    const styles = read("src/index.scss");
    assert.match(readerTab, /import \{ installMobileViewportVars \} from "\.\.\/libs\/mobile-viewport";/);
    assert.match(readerTab, /const cleanupViewport = installMobileViewportVars\(root, facade\.isMobile\);/);
    assert.match(readerTab, /cleanupViewport\(\);/);
    assert.match(
        styles,
        /\.glean-reader__selection-bar\s*\{[\s\S]*?@media \(max-width: 640px\)\s*\{\s*bottom:\s*max\(16px,\s*calc\(12px \+ env\(safe-area-inset-bottom, 0px\) \+ var\(--glean-keyboard-inset, 0px\)\)\)\s*!important;/,
    );
    const mobileBlock = styles.match(/\.glean-reader__selection-bar\s*\{[\s\S]*?@media \(max-width: 640px\)\s*\{([\s\S]*?)\n    \}/);
    assert.ok(mobileBlock);
    assert.doesNotMatch(mobileBlock[1], /min-height:\s*38px|min-width:\s*38px/);
});
