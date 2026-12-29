import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { registerHooks } from "node:module";
import { compile } from "svelte/compiler";
import { keepNonLegacyWarnings } from "./helpers/svelte-legacy-warnings.mjs";

const require = createRequire(import.meta.url);
// lv-notice-kit 以模块级快照（const DOC）判断 DOM 能力：测试在各用例里才安装 fake DOM，
// 若导入时没有 document，chunk 桥接会拿到 undefined document，AI 等待卡片与通知 Hub 全部降级。
// 这里在导入前放置最小 document 哨兵并保留为基线；用例仍可各自替换 window/document，
// 纯 Node 降级用例也仍因 window 不存在而走 getNodeHub。
const hadDocumentAtImport = typeof globalThis.document !== "undefined";
if (!hadDocumentAtImport) {
    globalThis.document = {
        createElement: () => ({
            style: {},
            dataset: {},
            setAttribute() {},
            appendChild() {},
            addEventListener() {},
            removeEventListener() {},
            querySelector: () => null,
            querySelectorAll: () => [],
        }),
        head: { appendChild() {} },
        body: { appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
    };
}
require("../public/lv-kit-ai-hub.js");

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-ai-wait:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-ai-wait:siyuan") {
            return {
                format: "module",
                source: `
                    export const fetchSyncPost = (...args) => {
                        if (typeof globalThis.__gleanAiWaitFetchSyncPost === "function") {
                            return globalThis.__gleanAiWaitFetchSyncPost(...args);
                        }
                        throw new Error("fetchSyncPost must not be called for non-blocking routes");
                    };
                    export const getFrontend = () => "desktop";
                `,
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { semanticSearchBlock, isKernelRequestError } = await import("../src/api/client.ts");
const { chatGPT } = await import("../src/api/ai.ts");
const { dispatchUnifiedAiChat } = await import("../src/services/ai-gateway.ts");
const { findRelatedOutcome } = await import("../src/services/enrich-service.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");
const { InboxSyncCoordinator } = await import("../src/coordinators/inbox-sync.ts");
const { LaunchpadBadgeCoordinator } = await import("../src/coordinators/launchpad-badge.ts");
const { mountLvAiThinkingCard, withLvAiWait, lvAi } = await import("../src/libs/notice.ts");

const root = resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(resolve(root, file), "utf8");

function makeDomStub() {
    const elements = [];
    const makeEl = (tag) => {
        const listeners = new Map();
        const children = [];
        const el = {
            tagName: tag.toUpperCase(),
            id: "",
            className: "",
            textContent: "",
            innerHTML: "",
            type: "",
            style: {},
            dataset: {},
            attributes: new Map(),
            children,
            childNodes: children,
            parentNode: null,
            setAttribute(k, v) { el.attributes.set(k, String(v)); },
            getAttribute(k) { return el.attributes.get(k) ?? null; },
            addEventListener(type, fn) {
                const list = listeners.get(type) ?? [];
                list.push(fn);
                listeners.set(type, list);
            },
            removeEventListener(type, fn) {
                listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn));
            },
            dispatchEvent(ev) {
                for (const fn of [...(listeners.get(ev.type) ?? [])]) fn(ev);
                return true;
            },
            click() {
                el.dispatchEvent({ type: "click", stopPropagation() {} });
            },
            appendChild(child) {
                child.parentNode = el;
                children.push(child);
                return child;
            },
            removeChild(child) {
                const idx = children.indexOf(child);
                if (idx >= 0) children.splice(idx, 1);
                child.parentNode = null;
            },
            remove() {
                el.parentNode?.removeChild(el);
            },
            querySelector(sel) {
                const match = (node) => {
                    if (sel.startsWith(".")) return String(node.className || "").split(/\s+/).includes(sel.slice(1));
                    if (sel.startsWith("#")) return node.id === sel.slice(1);
                    return false;
                };
                for (const c of children) {
                    if (match(c)) return c;
                    const deep = c.querySelector?.(sel);
                    if (deep) return deep;
                }
                return null;
            },
        };
        elements.push(el);
        return el;
    };
    const head = makeEl("head");
    const body = makeEl("body");
    const doc = {
        head,
        body,
        createElement: makeEl,
        getElementById(id) {
            return elements.find((e) => e.id === id && e.parentNode) ?? null;
        },
        querySelector() { return null; },
    };
    return { doc, body, head, elements };
}

test("semanticSearchBlock 与 chatGPT 在浏览器环境中绕过 fetchSyncPost 并透传 AbortSignal", async () => {
    const prevWindow = globalThis.window;
    const prevFetch = globalThis.fetch;
    let fetchSyncCalls = 0;
    const fetchCalls = [];

    globalThis.__gleanAiWaitFetchSyncPost = () => {
        fetchSyncCalls += 1;
        return Promise.resolve({ code: 0, data: {} });
    };
    globalThis.window = {};
    globalThis.fetch = async (route, init) => {
        fetchCalls.push({ route, init });
        if (route === "/api/search/semanticSearchBlock") {
            return {
                ok: true,
                status: 200,
                text: async () => JSON.stringify({ code: 0, msg: "", data: { blocks: [{ id: "20261126000000-hit0001", content: "相关笔记" }] } }),
            };
        }
        return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ code: 0, msg: "", data: "模型回复" }),
        };
    };

    try {
        const ac1 = new AbortController();
        const hits = await semanticSearchBlock({ query: "测试检索", signal: ac1.signal });
        assert.equal(hits.length, 1);
        assert.equal(hits[0].id, "20261126000000-hit0001");
        assert.equal(fetchSyncCalls, 0, "semanticSearchBlock 不得调用 fetchSyncPost");
        assert.equal(fetchCalls[0].route, "/api/search/semanticSearchBlock");
        assert.ok(fetchCalls[0].init.signal instanceof AbortSignal);

        const ac2 = new AbortController();
        const reply = await chatGPT("hello", { signal: ac2.signal });
        assert.equal(reply, "模型回复");
        assert.equal(fetchSyncCalls, 0, "chatGPT 不得调用 fetchSyncPost");
        assert.equal(fetchCalls[1].route, "/api/ai/editor/chat");
        assert.ok(fetchCalls[1].init.signal instanceof AbortSignal);

        // 验证主动 AbortSignal 能真实取消挂起的 semanticSearchBlock 请求
        globalThis.fetch = (_route, init) => new Promise((_resolve, reject) => {
            init.signal.addEventListener("abort", () => {
                reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
            }, { once: true });
        });
        const ac3 = new AbortController();
        const pending = semanticSearchBlock({ query: "挂起请求", signal: ac3.signal });
        ac3.abort();
        await assert.rejects(pending, (err) => isKernelRequestError(err) && err.kind === "aborted");
    } finally {
        globalThis.window = prevWindow;
        globalThis.fetch = prevFetch;
        delete globalThis.__gleanAiWaitFetchSyncPost;
    }
});

test("dispatchUnifiedAiChat 在取消时立即停止，不回退触发 chatGPT", async () => {
    const prevFetch = globalThis.fetch;
    let chatGptCalls = 0;
    globalThis.__gleanAiWaitFetchSyncPost = (route) => {
        if (route === "/api/ai/chatGPT") chatGptCalls += 1;
        return Promise.resolve({ code: 0, data: "should-not-run" });
    };
    const origGetConfig = lvAi.getConfig;
    const origChat = lvAi.chat;
    lvAi.getConfig = () => ({ endpoint: "https://example.test/v1", hasSecret: true, model: "m1" });
    lvAi.chat = async ({ signal }) => {
        if (signal?.aborted) throw new Error("aborted");
        return { content: "ok", model: "m1" };
    };

    try {
        const ac = new AbortController();
        ac.abort();
        const res = await dispatchUnifiedAiChat({ getSecret: () => "" }, DEFAULT_SETTINGS, "prompt", { signal: ac.signal });
        assert.equal(res.ok, false);
        assert.equal(res.aborted, true);
        assert.equal(chatGptCalls, 0);
    } finally {
        lvAi.getConfig = origGetConfig;
        lvAi.chat = origChat;
        globalThis.fetch = prevFetch;
        delete globalThis.__gleanAiWaitFetchSyncPost;
    }
});

test("findRelatedOutcome 透传 AbortSignal 且可在中途取消", async () => {
    const prevWindow = globalThis.window;
    const prevFetch = globalThis.fetch;
    globalThis.window = {};
    const ac = new AbortController();
    globalThis.fetch = (route, init) => {
        if (route === "/api/ai/embeddingStat") {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: async () => JSON.stringify({ code: 0, msg: "", data: { enabled: true } }),
            });
        }
        return new Promise((_resolve, reject) => {
            ac.abort();
            if (init.signal?.aborted) reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            else init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
        });
    };

    try {
        const settings = {
            ...DEFAULT_SETTINGS,
            ai: { ...DEFAULT_SETTINGS.ai, enrichMode: "manual", relatedWhileReading: true },
        };
        const outcome = await findRelatedOutcome("20261126000000-doc0001", "检索主题", [], {
            plugin: { settings },
            settings,
            signal: ac.signal,
        });
        assert.equal(outcome.aborted, true);
        assert.deepEqual(outcome.items, []);
    } finally {
        globalThis.window = prevWindow;
        globalThis.fetch = prevFetch;
    }
});

test("mountLvAiThinkingCard 与 withLvAiWait 挂载 .lv-ai-thinking 卡片并支持点击取消触发 AbortSignal", async () => {
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const { doc, body } = makeDomStub();
    globalThis.document = doc;
    globalThis.window = {
        setTimeout,
        clearTimeout,
        addEventListener() {},
        removeEventListener() {},
        __LV_KIT_CHUNKS__: globalThis.__LV_KIT_CHUNKS__,
    };

    try {
        const container = doc.createElement("div");
        let cancelCalled = false;
        const handle = mountLvAiThinkingCard(container, {
            scenario: "socratic",
            title: "Ghostreader · 用人话解释",
            compact: true,
            onCancel: () => { cancelCalled = true; },
        });
        const card = container.querySelector(".lv-ai-thinking");
        assert.ok(card, "应挂载 .lv-ai-thinking 卡片");
        assert.ok(container.querySelector(".lv-ai-thinking__stage"));
        assert.ok(container.querySelector(".lv-ai-thinking__timer"));
        assert.ok(container.querySelector(".lv-ai-thinking__progress"));
        const cancelBtn = container.querySelector(".lv-ai-thinking__cancel");
        assert.ok(cancelBtn);
        assert.equal(handle.aborted, false);
        cancelBtn.click();
        assert.equal(cancelCalled, true);
        assert.equal(handle.aborted, true);
        handle.destroy();

        // withLvAiWait 居中浮层挂载并可从关闭/取消按钮中止 signal
        let capturedSignal = null;
        let finishTask;
        const waitPromise = withLvAiWait(
            { scenario: "general", title: "测试等待浮层" },
            (signal) => new Promise((resolve) => {
                capturedSignal = signal;
                finishTask = resolve;
            }),
        );
        const mask = body.querySelector(".lv-ai-wait-mask");
        assert.ok(mask, "withLvAiWait 应向 body 挂载 .lv-ai-wait-mask");
        assert.ok(mask.querySelector(".lv-ai-thinking"));
        const overlayCancel = mask.querySelector(".lv-ai-thinking__cancel");
        overlayCancel.click();
        assert.equal(capturedSignal.aborted, true);
        finishTask("done");
        await waitPromise;
        assert.equal(body.querySelector(".lv-ai-wait-mask"), null, "完成后应清理浮层");
    } finally {
        globalThis.document = prevDoc;
        globalThis.window = prevWin;
    }
});

test("coordinators/inbox-sync 与 launchpad-badge 使用 withLvAiWait 挂载标准等待浮层而非 3 秒消失 toast", async () => {
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const { doc, body } = makeDomStub();
    const timers = new Set();
    const fakeSetTimeout = (fn, ms) => {
        const id = setTimeout(() => {
            timers.delete(id);
            fn();
        }, ms);
        timers.add(id);
        return id;
    };
    const fakeClearTimeout = (id) => {
        timers.delete(id);
        clearTimeout(id);
    };
    globalThis.document = doc;
    globalThis.window = {
        setTimeout: fakeSetTimeout,
        clearTimeout: fakeClearTimeout,
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() { return true; },
        __LV_KIT_CHUNKS__: globalThis.__LV_KIT_CHUNKS__,
    };

    try {
        const settings = { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai, enrichMode: "manual" } };
        const inboxSync = new InboxSyncCoordinator({
            pluginInstance: {
                settings,
                loadData: async () => null,
                saveData: async () => {},
            },
            i18n: {
                "ai.actionEnrich": "AI 摘要与标签",
                "ai.enriching": "AI 富化中…",
                "ai.enrichFailed": "AI 暂不可用",
            },
            settings,
            currentDocId: () => "20261126000000-doc0001",
            openReadingDocument: () => {},
            notifyDataChanged: () => {},
            openPanel: () => {},
            openSettings: () => {},
            cardSelection: () => null,
            makeCardFromSelection: async () => {},
        });

        let sawOverlayDuringEnrich = false;
        globalThis.__gleanAiWaitFetchSyncPost = async (route) => {
            const mask = body.querySelector(".lv-ai-wait-mask");
            if (mask && mask.querySelector(".lv-ai-thinking")) {
                sawOverlayDuringEnrich = true;
            }
            if (route === "/api/export/exportMdContent") {
                return { code: 0, data: { hPath: "/doc", content: "" } };
            }
            return { code: 0, data: null };
        };

        await inboxSync.enrichCurrentDoc();
        assert.equal(sawOverlayDuringEnrich, true, "enrichCurrentDoc 执行期间必须渲染 .lv-ai-thinking 等待浮层");
        assert.equal(body.querySelector(".lv-ai-wait-mask"), null, "enrichCurrentDoc 结束后应销毁浮层");

        // LaunchpadBadgeCoordinator 一键批量生成AI结构化摘要
        let sawBatchOverlay = false;
        const badgeCoord = new LaunchpadBadgeCoordinator({
            plugin: {
                settings,
                loadData: async (name) => {
                    if (name === "glean-index.json") {
                        return {
                            version: 1,
                            updatedAt: "",
                            clips: {
                                "20261126000000-clip001": { id: "20261126000000-clip001", title: "待摘要文章", status: "inbox", summary: "" },
                            },
                            candidates: {},
                        };
                    }
                    return null;
                },
                saveData: async () => {},
            },
            getI18n: () => ({}),
            getSettings: () => settings,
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
        globalThis.__gleanAiWaitFetchSyncPost = async (route) => {
            const mask = body.querySelector(".lv-ai-wait-mask");
            if (mask && mask.querySelector(".lv-ai-thinking")) {
                sawBatchOverlay = true;
            }
            if (route === "/api/export/exportMdContent") {
                return { code: 0, data: { hPath: "/clip", content: "" } };
            }
            return { code: 0, data: null };
        };
        await badgeCoord.handleQuickAction("一键批量生成AI结构化摘要");
        assert.equal(sawBatchOverlay, true, "罗盘一键批量生成摘要必须挂载 .lv-ai-thinking 等待浮层");
        assert.equal(body.querySelector(".lv-ai-wait-mask"), null);
    } finally {
        for (const id of timers) clearTimeout(id);
        delete globalThis.__gleanAiWaitFetchSyncPost;
        globalThis.document = prevDoc;
        globalThis.window = prevWin;
    }
});

test("全仓 15 处 AI/语义检索入口全部接入标准 .lv-ai-thinking 与 AbortSignal 取消，且 Svelte 组件 0 警告编译", () => {
    const svelteFiles = [
        "src/ui/AiThinkingCard.svelte",
        "src/ui/ReaderTab.svelte",
        "src/ui/HighlightView.svelte",
        "src/ui/FoldedReaderView.svelte",
        "src/ui/AuthorEditor.svelte",
        "src/ui/FlashcardDialog.svelte",
        "src/ui/FormattingDialog.svelte",
        "src/ui/DockPanel.svelte",
        "src/ui/AiBatchPanel.svelte",
        "src/ui/SettingsView.svelte",
    ];
    for (const file of svelteFiles) {
        const src = read(file);
        const res = compile(src, { filename: file, generate: "client", warningFilter: keepNonLegacyWarnings });
        assert.ok(res.js.code.length > 0, `${file} 编译失败`);
        assert.equal(res.warnings.length, 0, `${file} 存在 Svelte 编译警告: ${res.warnings.map((w) => w.message).join("; ")}`);
    }

    const reader = read("src/ui/ReaderTab.svelte");
    assert.match(reader, /scenario: "socratic"[\s\S]{0,300}onCancel: cancelGhostreader/);
    assert.doesNotMatch(reader, /正在深度思考与剖析\.\.\./);
    assert.match(reader, /kind: "ai-thinking"[\s\S]{0,420}onCancel: cancelAiTask/);
    assert.match(reader, /runTranslate[\s\S]{0,600}(?:companionTab\s*=\s*"ai"|persistCompanionTab\("ai"\))/);
    assert.match(reader, /runTranslate[\s\S]{0,700}withLvAiWait/);
    assert.match(reader, /onCancelAiEnrich: cancelFoldAiEnrich/);

    const folded = read("src/ui/FoldedReaderView.svelte");
    assert.match(folded, /\{#if aiBusy\}[\s\S]{0,300}<AiThinkingCard[\s\S]{0,300}onCancel=\{onCancelAiEnrich\}/);

    const highlight = read("src/ui/HighlightView.svelte");
    assert.match(highlight, /\{#if relatedLoading\}[\s\S]{0,300}<AiThinkingCard[\s\S]{0,300}onCancel=\{cancelRelated\}/);

    const author = read("src/ui/AuthorEditor.svelte");
    assert.match(author, /\{#if suggesting\}[\s\S]{0,300}<AiThinkingCard[\s\S]{0,300}onCancel=\{clearSuggestion\}/);

    const flashcard = read("src/ui/FlashcardDialog.svelte");
    assert.match(flashcard, /\{#if aiDrafting\}[\s\S]{0,300}<AiThinkingCard[\s\S]{0,300}onCancel=\{cancelQuestionDraft\}/);
    assert.match(flashcard, /if \(aiDrafting\) \{[\s\S]{0,200}cancelQuestionDraft\(\);/);

    const formatting = read("src/ui/FormattingDialog.svelte");
    assert.match(formatting, /\{#if aiFormatting\}[\s\S]{0,300}<AiThinkingCard[\s\S]{0,300}onCancel=\{cancelFormatAi\}/);

    const dock = read("src/ui/DockPanel.svelte");
    assert.match(dock, /async function enrich[\s\S]{0,550}withLvAiWait\(/);

    const aiBatch = read("src/ui/AiBatchPanel.svelte");
    assert.match(aiBatch, /\{#if busy\}[\s\S]{0,360}<AiThinkingCard/);

    const settings = read("src/ui/SettingsView.svelte");
    assert.match(settings, /\{#if testBusy\}[\s\S]{0,300}<AiThinkingCard[\s\S]{0,300}onCancel=\{cancelTestChannel\}/);

    // 2026-11-26 走查根治：ReaderTab docId/protyleHost $effect 内的重置与 aiAbort/ghostreaderAbort/foldAiAbort
    // 必须处于 untrack(...) 内部，禁止因设置 AbortController 而自触发重跑、当场中止 AI 请求并弹回 outline。
    assert.match(
        reader,
        /\$effect\(\(\)\s*=>\s*\{\s*const id = docId;\s*const host = protyleHost;\s*if \(!id \|\| !host\) return;[\s\S]{0,300}untrack\(\(\)\s*=>\s*\{[\s\S]*aiAbort\?\.abort\(\);[\s\S]*outlineMode = "headings";[\s\S]*\}\);/,
    );
});
