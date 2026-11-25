import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerHooks } from "node:module";
import { compile } from "svelte/compiler";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-wave5:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-wave5:siyuan") {
            return {
                format: "module",
                source: [
                    "export const fetchSyncPost = (...args) => globalThis.__gleanWave5Post(...args);",
                    "export const getFrontend = () => 'desktop';",
                ].join("\n"),
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { findTextRangeInWysiwyg } = await import("../src/services/siyuan-comment-bridge.ts");
const { LaunchpadBadgeCoordinator } = await import("../src/coordinators/launchpad-badge.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");

const root = resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(resolve(root, file), "utf8");

test("P1 弹窗 closeGuard 自锁修复：DocSlicingDialog / ArchiveDialog / RestoreDialog 均先重置状态再调用 onClose", () => {
    const slicing = read("src/ui/DocSlicingDialog.svelte");
    const archive = read("src/ui/ArchiveDialog.svelte");
    const restore = read("src/ui/RestoreDialog.svelte");

    assert.match(slicing, /creating\s*=\s*false;\s*onClose\?\.\(\);/);
    assert.match(archive, /pending\s*=\s*false;\s*purgeConfirmOpen\s*=\s*false;\s*onClose\(\);/);
    assert.match(restore, /pending\s*=\s*false;\s*onClose\(\);/);

    for (const [name, src] of [
        ["DocSlicingDialog.svelte", slicing],
        ["ArchiveDialog.svelte", archive],
        ["RestoreDialog.svelte", restore],
    ]) {
        const compiled = compile(src, { filename: name, generate: "client" });
        assert.ok(compiled.js.code.length > 0, `${name} 应编译通过`);
    }
});

test("P1 阅读器断点恢复与非入库文档支持：ProtyleHost 实节点判定 + ReaderTab 写入冻结 + AI 伴读不空白 + 无 raw ID + 设置同步", () => {
    const protyleHost = read("src/ui/ProtyleHost.svelte");
    const readerTab = read("src/ui/ReaderTab.svelte");
    const indexTs = read("src/index.ts");

    assert.match(protyleHost, /function hasRenderedBodyContent/);
    assert.match(protyleHost, /render:\s*\{\s*breadcrumb:\s*false,\s*background:\s*false,\s*title:\s*false\s*\}/);

    assert.match(readerTab, /isWriteFrozen:\s*\(\)\s*=>\s*writeFrozen/);
    assert.match(readerTab, /unfreezeOnUserScroll/);
    assert.match(readerTab, /let docTitle = \$state<string>\(""\);/);
    assert.match(readerTab, /async function loadDocTitle/);
    assert.match(readerTab, /async function addCurrentNoteToLibrary/);
    assert.match(readerTab, /let activeSettings = \$state<GleanSettings>/);
    assert.match(readerTab, /const onData = \(\) => \{\s*activeSettings = facade\.settings;/);
    // 5 个伴生页签底部不得再残留 reader.emptyHint
    assert.doesNotMatch(readerTab, /<div class="glean-reader__issue"><span>\{t\(i18n, "reader\.emptyHint"\)\}<\/span><\/div>/);
    // 最近打开项禁止回退渲染 item.id
    assert.doesNotMatch(readerTab, />\{item\.title \|\| item\.id\}<\/button>/);
    // 阅读外观折叠标题包裹 span 确保左对齐不分离
    assert.match(readerTab, /id=\{toolsAppearanceTitleId\} class="glean-reader__section-title"><span>\{t\(i18n, "reader\.appearanceTitle"\)\}<\/span><\/summary>/);
    // 编辑切回阅读自动刷新大纲与高亮
    assert.match(readerTab, /if \(next === "read" && switchDocId\) \{[\s\S]*?void loadOutline\(switchDocId\);/);

    // presetActions 死开关已接通 ensurePresetActions
    assert.match(indexTs, /this\.settings\.ai\.presetActions && this\.settings\.ai\.enrichMode !== "off"[\s\S]*?ensurePresetActions/);
});

test("P2 看板窄卡按钮防截断、高亮墙全库文案、设置去重底栏与每日日记无空参数", () => {
    const styles = read("src/index.scss");
    const highlightView = read("src/ui/HighlightView.svelte");
    const settingsView = read("src/ui/SettingsView.svelte");
    const dailyNote = read("src/services/daily-note-service.ts");
    const launchpad = read("src/coordinators/launchpad-badge.ts");

    assert.match(styles, /\.glean-kcard \.glean-status-actions__btn\s*\{[\s\S]*?min-width:\s*max-content;/);
    assert.match(styles, /\.glean-kcard__foot\s*\{[\s\S]*?flex-direction:\s*column;/);
    assert.match(highlightView, /scope === "current" \? t\(i18n, "highlight\.title"\) : t\(i18n, "highlight\.allLibrary"\)/);
    assert.match(highlightView, /scope === "library" \? "highlight\.allLibraryEmpty" : "highlight\.empty"/);
    assert.doesNotMatch(settingsView, /glean-settings__nav-ecosystem/);
    assert.doesNotMatch(dailyNote, /createDailyNote\(\)/);
    assert.match(launchpad, /actions:\s*\["剪藏剪贴板内容",\s*"今日阅读池"/);
    assert.match(launchpad, /createdDocId\s*=\s*docId/);

    for (const [name, src] of [
        ["HighlightView.svelte", highlightView],
        ["SettingsView.svelte", settingsView],
        ["ReaderTab.svelte", read("src/ui/ReaderTab.svelte")],
    ]) {
        const compiled = compile(src, { filename: name, generate: "client" });
        assert.ok(compiled.js.code.length > 0, `${name} 应编译通过`);
    }
});

test("P2 siyuan-comment-bridge: 重复段落优先按块 ID 精准定位，无块 ID 且多处命中时拒绝误选首处", () => {
    const prevDocument = globalThis.document;
    const prevNodeFilter = globalThis.NodeFilter;
    const prevText = globalThis.Text;

    class MockText {
        nodeType = 3;
        nodeValue;
        parentElement;
        constructor(value, parent) {
            this.nodeValue = value;
            this.parentElement = parent;
        }
    }
    class MockBlock {
        attrs;
        children = [];
        constructor(id, text) {
            this.attrs = { "data-node-id": id };
            this.children.push(new MockText(text, this));
        }
        closest() { return null; }
    }

    const b1 = new MockBlock("20261125120000-block01", "重复出现的段落内容");
    const b2 = new MockBlock("20261125120000-block02", "重复出现的段落内容");
    const blocks = [b1, b2];

    const wysiwyg = {
        querySelector(sel) {
            const m = /data-node-id="([^"]+)"/.exec(sel);
            return m ? (blocks.find((b) => b.attrs["data-node-id"] === m[1]) ?? null) : null;
        },
        querySelectorAll() {
            return blocks;
        },
    };

    globalThis.Text = MockText;
    globalThis.NodeFilter = { SHOW_TEXT: 4 };
    globalThis.document = {
        createTreeWalker(rootNode) {
            const list = rootNode === wysiwyg
                ? blocks.flatMap((b) => b.children)
                : (rootNode.children ?? []);
            let idx = 0;
            return { nextNode: () => list[idx++] ?? null };
        },
        createRange() {
            let startNode = null;
            let startOffset = 0;
            let endNode = null;
            let endOffset = 0;
            return {
                setStart(n, o) { startNode = n; startOffset = o; },
                setEnd(n, o) { endNode = n; endOffset = o; },
                get collapsed() { return startNode === endNode && startOffset === endOffset; },
                get startContainer() { return startNode; },
                get endContainer() { return endNode; },
            };
        },
    };

    try {
        const exact = findTextRangeInWysiwyg(wysiwyg, "重复出现的段落内容", "20261125120000-block02");
        assert.ok(exact, "传入目标块 ID 时应精确命中第 2 段");
        assert.equal(exact.startContainer, b2.children[0]);

        const ambiguous = findTextRangeInWysiwyg(wysiwyg, "重复出现的段落内容");
        assert.equal(ambiguous, null, "重复段落无块 ID 时不得静默选到首处");
    } finally {
        globalThis.document = prevDocument;
        globalThis.NodeFilter = prevNodeFilter;
        globalThis.Text = prevText;
    }
});

test("P2 LaunchpadBadgeCoordinator: 断网查询笔记本失败仍安全入队离线队列", async () => {
    const origNav = globalThis.navigator;
    const origStorage = globalThis.localStorage;
    const store = new Map();
    globalThis.localStorage = {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: (k) => { store.delete(k); },
    };
    Object.defineProperty(globalThis, "navigator", {
        value: { clipboard: { readText: async () => "https://example.com/offline-clip" } },
        configurable: true,
    });
    globalThis.__gleanWave5Post = async () => {
        throw new Error("network offline");
    };

    try {
        const coordinator = new LaunchpadBadgeCoordinator({
            plugin: { name: "test-plugin" },
            getI18n: () => ({}),
            getSettings: () => ({ ...DEFAULT_SETTINGS, anchorNotebooks: [] }),
            isLoaded: () => true,
            getTopBarElement: () => undefined,
            openPanel: () => {},
            openInbox: () => {},
            openReadingDocument: () => {},
            currentDocId: () => "",
            addCurrentDocToLibrary: async () => {},
            notifyDataChanged: () => {},
            syncKnownClipDocIds: () => {},
            getRecentReadings: () => [],
            getLastReadingDocId: () => "",
        });
        await coordinator.handleQuickAction("剪藏剪贴板内容");
        const queued = JSON.parse(store.get("glean_pending_clip_queue") ?? "[]");
        assert.equal(queued.length, 1);
        assert.equal(queued[0].url, "https://example.com/offline-clip");
    } finally {
        if (origNav === undefined) delete globalThis.navigator;
        else Object.defineProperty(globalThis, "navigator", { value: origNav, configurable: true });
        globalThis.localStorage = origStorage;
        delete globalThis.__gleanWave5Post;
    }
});
