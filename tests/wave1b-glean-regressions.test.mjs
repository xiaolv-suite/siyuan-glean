import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
require("../public/lv-kit-compass.js");

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-wave1b:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-wave1b:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanWave1bPost(...args); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const root = resolve(import.meta.dirname, "..");
const readSrc = (rel) => readFileSync(resolve(root, "src", rel), "utf8");

const {
    INBOX_RECOVERY_BROADCAST_CHANNEL,
    INBOX_RECOVERY_STORE_FILE,
    loadAllInboxRecoveries,
    subscribeInboxRecoverySync,
} = await import("../src/services/inbox-recovery.ts");
const { migrateShorthand } = await import("../src/services/inbox-service.ts");
const { hasCardedBlockAttrs, readInPlaceCardQuestion } = await import("../src/domain/flashcard.ts");
const { readBlockCardedState } = await import("../src/services/clip-store.ts");
const { selectBodySearchCandidateDocIds } = await import("../src/domain/library-qa.ts");
const { runLocalLibraryQa, synthesizeLibraryQaWithAi } = await import("../src/services/library-qa-service.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");
const {
    QUOTE_CARD_METRICS,
    computeQuoteCardLayoutMetrics,
    resolveQuoteCardTheme,
    resolveQuoteColorHex,
    wrapMeasuredLines,
} = await import("../src/domain/quote-card.ts");
const {
    enqueuePendingClip,
    flushPendingClips,
    discardPendingClip,
    getPendingClips,
    bindPendingClipPlugin,
} = await import("../src/services/clip-sync-queue.ts");
const { lvNotify, showNotice, notifyClipSuccess } = await import("../src/libs/notice.ts");

test("Wave1B-1: inbox-recovery-store.json 跨窗 BroadcastChannel 状态同步与防重复迁入", async () => {
    const channels = new Map();
    const prevBC = globalThis.BroadcastChannel;
    class MockBroadcastChannel {
        constructor(name) {
            this.name = name;
            this.listeners = new Set();
            this.onmessage = null;
            this.closed = false;
            if (!channels.has(name)) channels.set(name, new Set());
            channels.get(name).add(this);
        }
        addEventListener(type, fn) {
            if (type === "message") this.listeners.add(fn);
        }
        removeEventListener(type, fn) {
            if (type === "message") this.listeners.delete(fn);
        }
        postMessage(data) {
            if (this.closed) return;
            const peers = channels.get(this.name) ?? new Set();
            for (const peer of peers) {
                if (peer === this || peer.closed) continue;
                const evt = { data: structuredClone(data) };
                for (const fn of peer.listeners) fn(evt);
                if (typeof peer.onmessage === "function") peer.onmessage(evt);
            }
        }
        close() {
            this.closed = true;
            channels.get(this.name)?.delete(this);
        }
    }
    globalThis.BroadcastChannel = MockBroadcastChannel;

    const files = new Map();
    const makePlugin = () => ({
        name: "siyuan-glean",
        async loadData(name) { return structuredClone(files.get(name) ?? null); },
        async saveData(name, val) { files.set(name, structuredClone(val)); },
        async removeData(name) { files.delete(name); },
    });
    const pluginA = makePlugin();
    const pluginB = makePlugin();

    const winBEvents = [];
    const winAEvents = [];
    const unsubB = subscribeInboxRecoverySync((msg) => winBEvents.push(msg), { senderId: "win-B" });
    const unsubA = subscribeInboxRecoverySync((msg) => winAEvents.push(msg), { senderId: "win-A" });

    try {
        assert.equal(INBOX_RECOVERY_BROADCAST_CHANNEL, "siyuan-glean-inbox-recovery-v1");
        const docs = new Map();
        globalThis.__gleanWave1bPost = async (route, body) => {
            if (route === "/api/query/sql") {
                const stmt = String(body?.stmt ?? "");
                if (stmt.includes("20261202100001-docaaaa") && docs.has("20261202100001-docaaaa")) {
                    return { code: 0, data: [docs.get("20261202100001-docaaaa")] };
                }
                return { code: 0, data: [] };
            }
            if (route === "/api/filetree/createDocWithMd") {
                const docId = "20261202100001-docaaaa";
                docs.set(docId, { id: docId, box: body.notebook, hpath: body.path, content: "文章A", updated: "20261202100001" });
                return { code: 0, data: docId };
            }
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
            if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
            if (route === "/api/export/exportMdContent") return { code: 0, data: { content: "正文" } };
            if (route === "/api/inbox/removeShorthands") return { code: 0, data: null };
            return { code: 0, data: null };
        };

        const itemA = {
            oId: "cloud-sync-1",
            shorthandTitle: "文章A",
            shorthandURL: "https://example.com/sync-1",
            shorthandDesc: "",
            shorthandMd: "正文A",
            hCreated: "",
        };

        const resA = await migrateShorthand(pluginA, itemA, { notebookId: "nb-1", senderId: "win-A" });
        assert.equal(resA.cloudRemoved, true);
        assert.equal(winAEvents.length, 0, "发起窗口应忽略自身 senderId 广播回环");
        assert.ok(winBEvents.some((e) => e.type === "saved" && e.shorthandId === "cloud-sync-1" && e.recovery?.phase === "creating"));
        assert.ok(winBEvents.some((e) => e.type === "saved" && e.shorthandId === "cloud-sync-1" && e.recovery?.phase === "capture-pending"));
        assert.ok(winBEvents.some((e) => e.type === "saved" && e.shorthandId === "cloud-sync-1" && e.recovery?.phase === "remove-pending"));
        const clearedEvt = winBEvents.find((e) => e.type === "cleared" && e.shorthandId === "cloud-sync-1");
        assert.ok(clearedEvt, "窗 A 完成迁入清槽后窗 B 必须收到 cleared 同步事件");
        assert.equal(clearedEvt.removedFromCloud, true);
        assert.deepEqual(clearedEvt.map, {});

        // 模拟窗 A 创建失败进入 unknown 阻塞态 -> 窗 B 立即同步到 unknown，且再次触发 migrateShorthand 绝不重复创建
        globalThis.__gleanWave1bPost = async (route) => {
            if (route === "/api/query/sql") return { code: 0, data: [] };
            if (route === "/api/filetree/createDocWithMd") throw new Error("network unknown");
            return { code: 0, data: null };
        };
        const itemB = {
            oId: "cloud-sync-2",
            shorthandTitle: "文章B",
            shorthandURL: "https://example.com/sync-2",
            shorthandDesc: "",
            shorthandMd: "正文B",
            hCreated: "",
        };
        await assert.rejects(() => migrateShorthand(pluginA, itemB, { notebookId: "nb-1", senderId: "win-A" }), /createUnknown/);
        const unknownEvt = [...winBEvents].reverse().find((e) => e.type === "saved" && e.shorthandId === "cloud-sync-2");
        assert.equal(unknownEvt?.recovery?.phase, "unknown");
        assert.equal(unknownEvt?.map["cloud-sync-2"]?.phase, "unknown");

        const mapOnB = await loadAllInboxRecoveries(pluginB);
        assert.equal(mapOnB["cloud-sync-2"]?.phase, "unknown");
        await assert.rejects(() => migrateShorthand(pluginB, itemB, { notebookId: "nb-1", senderId: "win-B" }), /createUnknown/);

        assert.equal(INBOX_RECOVERY_STORE_FILE, "inbox-recovery-store.json");
        const inboxSvelte = readSrc("ui/InboxSection.svelte");
        assert.match(inboxSvelte, /subscribeInboxRecoverySync\(/);
        assert.match(inboxSvelte, /msg\.type === "cleared" && msg\.removedFromCloud/);
    } finally {
        unsubA();
        unsubB();
        globalThis.BroadcastChannel = prevBC;
    }
});

test("Wave1B-2: ReaderTab 划词栏与 FlashcardDialog 透出已制卡状态（读 custom-lv-carded 兼容 custom-lv-glean-carded）", async () => {
    assert.equal(hasCardedBlockAttrs({ "custom-lv-carded": "true" }), true);
    assert.equal(hasCardedBlockAttrs({ "custom-lv-glean-carded": "true" }), true);
    assert.equal(hasCardedBlockAttrs({ "custom-lv-carded": "false" }), false);
    assert.equal(readInPlaceCardQuestion({ "custom-riff-title": "  核心问题？  " }), "核心问题？");

    const blockId = "20261202100010-blk0001";
    globalThis.__gleanWave1bPost = async (route, body) => {
        if (route === "/api/attr/getBlockAttrs" && body?.id === blockId) {
            return {
                code: 0,
                data: {
                    "custom-lv-glean-carded": "true",
                    "custom-riff-title": "旧版兼容提问",
                },
            };
        }
        return { code: 0, data: {} };
    };
    const state = await readBlockCardedState(blockId);
    assert.equal(state.carded, true);
    assert.equal(state.riffTitle, "旧版兼容提问");

    const invalidState = await readBlockCardedState("invalid-id");
    assert.deepEqual(invalidState, { carded: false, riffTitle: "", source: "" });

    const readerTab = readSrc("ui/ReaderTab.svelte");
    assert.match(readerTab, /excerptIsCarded/);
    assert.match(readerTab, /readBlockCardedState/);
    assert.match(readerTab, /glean-reader__selection-btn--enrolled=\{excerptIsCarded\}/);
    assert.match(readerTab, /inPlaceSelectionTitle/);

    const fcDialog = readSrc("ui/FlashcardDialog.svelte");
    assert.match(fcDialog, /hasCardedBlockAttrs\(attrs\)/);
    assert.match(fcDialog, /readInPlaceCardQuestion\(attrs\)/);
});

test("Wave1B-3: 本地有据问答两阶段检索 + AiThinkingCard 中途取消 + 统一 AI 每日额度闭环", async () => {
    const docs = Array.from({ length: 500 }, (_, i) => ({
        docId: `2026120210${String(i).padStart(4, "0")}-doc0001`,
        title: i === 420 ? "分布式一致性 Raft 共识论文笔记" : `普通文章 ${i}`,
        summary: i === 310 ? "包含 Raft 共识算法选举过程" : "日常随笔",
        status: "later",
        updatedAt: `20261202${String(500 - i).padStart(6, "0")}`,
    }));
    const { candidateDocIds, metadataMatchedDocIds } = selectBodySearchCandidateDocIds("Raft 共识", docs, { maxCandidates: 300 });
    assert.equal(metadataMatchedDocIds.length, 2, "Stage-1 元信息初筛应命中 2 篇");
    assert.equal(candidateDocIds[0], docs[420].docId, "标题高相关文章应排在首位");
    assert.equal(candidateDocIds[1], docs[310].docId, "摘要相关文章应紧随其后");
    assert.equal(candidateDocIds.length, 300, "超大规模读库应在元信息命中之后均匀限额采样其余文章");

    const receivedCandidateOrders = [];
    const fakeIndex = {
        version: 1,
        updatedAt: new Date().toISOString(),
        candidates: {},
        clips: Object.fromEntries(docs.slice(0, 10).map((d, idx) => [d.docId, {
            id: d.docId,
            title: idx === 7 ? "Rust 所有权模型" : d.title,
            hpath: `/doc/${idx}`,
            box: "nb1",
            status: "later",
            url: "",
            site: "",
            tags: idx === 7 ? ["Rust", "借用检查"] : [],
            src: "clip",
            time: "20261202100000",
            doneTime: "",
            words: 500,
            minutes: 2,
            priority: 2,
            rating: 0,
            favorite: false,
            surfaced: "",
            summary: idx === 7 ? "深入理解生命周期与借用检查器" : "",
            snapshot: "",
            aiTags: [],
            contentType: "article",
            timeSource: "created",
            updated: d.updatedAt,
        }])),
    };

    const qaRes = await runLocalLibraryQa(
        { pluginInstance: {}, settings: DEFAULT_SETTINGS },
        fakeIndex,
        "Rust 所有权 借用检查",
        {
            loadHighlights: async () => [],
            loadBodyBlocks: async (ids) => {
                receivedCandidateOrders.push(...ids);
                return [{ id: "20261202100007-blk0001", rootId: docs[7].docId, content: "所有权转移与借用规则" }];
            },
        },
    );
    assert.equal(qaRes.status, "grounded");
    assert.equal(receivedCandidateOrders[0], docs[7].docId, "runLocalLibraryQa 必须把元信息初筛命中文章置于 Stage-2 正文检索首位");

    // 额度耗尽拦截 + 成功扣减 + 取消不扣减
    const now = new Date();
    const todayStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const storeMap = new Map([["ai-usage.json", { date: todayStr, count: 5 }]]);
    const quotaPlugin = {
        async loadData(name) { return structuredClone(storeMap.get(name) ?? null); },
        async saveData(name, val) { storeMap.set(name, structuredClone(val)); },
    };
    const cappedSettings = {
        ...DEFAULT_SETTINGS,
        ai: { ...DEFAULT_SETTINGS.ai, enrichMode: "manual", readerAiEnabled: true, enrichDailyCap: 5 },
    };
    let llmCalls = 0;
    const capOutcome = await synthesizeLibraryQaWithAi(
        { pluginInstance: quotaPlugin, settings: cappedSettings },
        "Rust 所有权",
        qaRes.citations,
        {
            chatFn: async () => {
                llmCalls += 1;
                return { ok: true, text: "should not run" };
            },
        },
    );
    assert.equal(capOutcome.ok, false);
    assert.equal(capOutcome.status, "cap");
    assert.equal(llmCalls, 0, "达到每日额度上限时严禁调用 LLM");

    // 放宽额度后：取消不扣额度，成功才扣 1 次
    const openSettings = {
        ...DEFAULT_SETTINGS,
        ai: { ...DEFAULT_SETTINGS.ai, enrichMode: "manual", readerAiEnabled: true, enrichDailyCap: 10 },
    };
    const ctrl = new AbortController();
    ctrl.abort();
    const abortedOutcome = await synthesizeLibraryQaWithAi(
        { pluginInstance: quotaPlugin, settings: openSettings },
        "Rust 所有权",
        qaRes.citations,
        {
            signal: ctrl.signal,
            chatFn: async (_p, signal) => (signal?.aborted ? { ok: false, aborted: true } : { ok: true, text: "ans" }),
        },
    );
    assert.equal(abortedOutcome.status, "aborted");
    assert.equal(storeMap.get("ai-usage.json").count, 5, "中途取消不得扣减每日 AI 额度");

    const okOutcome = await synthesizeLibraryQaWithAi(
        { pluginInstance: quotaPlugin, settings: openSettings },
        "Rust 所有权",
        qaRes.citations,
        {
            chatFn: async () => ({ ok: true, text: "依据 [1] 总结如下" }),
        },
    );
    assert.equal(okOutcome.ok, true);
    assert.equal(okOutcome.status, "synthesized");
    assert.equal(storeMap.get("ai-usage.json").count, 6, "综合总结成功后应记账 1 次额度");

    const qaPanel = readSrc("ui/LibraryQaPanel.svelte");
    assert.match(qaPanel, /import AiThinkingCard from "\.\/AiThinkingCard\.svelte"/);
    assert.match(qaPanel, /onCancel=\{cancelAiSynthesis\}/);
});

test("Wave1B-4: 金句卡片统一度量（domain/quote-card.ts 驱动主题色板、印章留白与长出处折行）", () => {
    const darkTheme = resolveQuoteCardTheme("teal");
    assert.equal(darkTheme.isDark, true);
    assert.equal(darkTheme.badgeBackground, "rgba(255, 255, 255, 0.12)");
    assert.deepEqual(darkTheme.canvasGradientStops, ["#0F172A", "#064E3B"]);

    const lightTheme = resolveQuoteCardTheme("paper");
    assert.equal(lightTheme.isDark, false);
    assert.equal(lightTheme.badgeBackground, "rgba(0, 0, 0, 0.06)");
    assert.equal(resolveQuoteColorHex("red"), "#EF4444");

    const noStampNoWm = computeQuoteCardLayoutMetrics({ showWatermark: false, signature: "" });
    assert.equal(noStampNoWm.hasStamp, false);
    assert.equal(noStampNoWm.stampReserveWidth, 0);
    assert.equal(noStampNoWm.footerHeight, QUOTE_CARD_METRICS.footerHeightCompact);
    assert.equal(noStampNoWm.previewFooterReservePx, 0);

    const withStampNoWm = computeQuoteCardLayoutMetrics({ showWatermark: false, signature: "  小驴印章ABC  " });
    assert.equal(withStampNoWm.hasStamp, true);
    assert.equal(withStampNoWm.stampText, "小驴印章");
    assert.equal(withStampNoWm.stampReserveWidth, QUOTE_CARD_METRICS.stampSize + QUOTE_CARD_METRICS.stampGap);
    assert.equal(withStampNoWm.attrMaxWidth, withStampNoWm.maxTextWidth - withStampNoWm.stampReserveWidth);
    assert.equal(withStampNoWm.footerHeight, QUOTE_CARD_METRICS.footerHeightWithExtras);
    assert.equal(withStampNoWm.previewFooterReservePx, QUOTE_CARD_METRICS.footerHeightWithExtras);

    const wrappedAttr = wrapMeasuredLines(
        "—— 《这是一本标题非常非常长需要折行避让右下角印章的书》 · 作者名字很长",
        200,
        (s) => s.length * 14,
    );
    assert.ok(wrappedAttr.length >= 2, "长出处必须按度量宽度折行");

    const wrappedParas = wrapMeasuredLines("第一段正文\n\n第二段正文", 1000, (s) => s.length * 16, { splitParagraphs: true });
    assert.deepEqual(wrappedParas, ["第一段正文", "第二段正文"]);

    const quoteDlg = readSrc("ui/QuoteCardDialog.svelte");
    assert.match(quoteDlg, /computeQuoteCardLayoutMetrics/);
    assert.match(quoteDlg, /wrapMeasuredLines/);
    assert.match(quoteDlg, /resolveQuoteCardTheme/);
});

test("Wave1B-5: doc#59 通知瘦身去重（单 error 卡/汇总同步/allowMute:false）与 MobileReadingBar 底栏偏移绑定", async () => {
    const mobileBar = readSrc("ui/MobileReadingBar.svelte");
    assert.match(mobileBar, /style:--glean-mobile-bar-bottom="\{nativeBarOffset\}px"/, "MobileReadingBar must bind --glean-mobile-bar-bottom to nativeBarOffset");
    assert.doesNotMatch(mobileBar, /style:--glean-mobile-bar-bottom="0px"/, "hardcoded 0px bottom offset must be removed");

    const indexScss = readSrc("index.scss");
    assert.match(indexScss, /\.glean-mobile-reading-bar\s*\{[^}]*bottom:\s*var\(--glean-mobile-bar-bottom,\s*0px\)/, ".glean-mobile-reading-bar must consume --glean-mobile-bar-bottom");

    const queueSrc = readSrc("services/clip-sync-queue.ts");
    assert.doesNotMatch(queueSrc, /离线队列保存失败/, "duplicate showNotice after error card in enqueuePendingClip must be removed");

    const origCard = lvNotify.card;
    const origCapsule = lvNotify.capsule;
    const origLocalStorage = globalThis.localStorage;
    const capturedCards = [];
    const capturedCapsules = [];
    lvNotify.card = (opts) => {
        capturedCards.push(opts);
        return `card-${capturedCards.length}`;
    };
    lvNotify.capsule = (opts) => {
        capturedCapsules.push(opts);
        return `cap-${capturedCapsules.length}`;
    };

    try {
        // 1. showNotice error 与 notifyClipSuccess 均显式传递 allowMute: false
        showNotice("网络异常", 3000, "error");
        assert.equal(capturedCards.length, 1);
        assert.equal(capturedCards[0].level, "error");
        assert.equal(capturedCards[0].allowMute, false);

        notifyClipSuccess({ docId: "20261202100001-doc0001", title: "测试文章", openAction: () => {} });
        assert.equal(capturedCards.length, 2);
        assert.equal(capturedCards[1].category, "clip-success");
        assert.equal(capturedCards[1].allowMute, false);

        // 2. enqueuePendingClip 持久化失败：仅发 1 张 error 卡，不再双弹 showNotice
        capturedCards.length = 0;
        capturedCapsules.length = 0;
        bindPendingClipPlugin(null);
        globalThis.localStorage = undefined;
        assert.throws(() => enqueuePendingClip({
            notebookId: "nb-1",
            title: "失败草稿",
            md: "正文",
            isUrl: false,
        }));
        assert.equal(capturedCards.length, 1, "持久化失败仅允许 1 张 error 卡");
        assert.equal(capturedCards[0].category, "clip-queue-error");
        assert.equal(capturedCards[0].allowMute, false);
        assert.equal(capturedCapsules.length, 0, "禁止紧接调用 showNotice 造成双弹");

        // 3. flushPendingClips 多条成功合并为 1 条汇总胶囊，不再按条循环轰炸
        const memStore = new Map();
        globalThis.localStorage = {
            getItem: (k) => memStore.get(k) ?? null,
            setItem: (k, v) => { memStore.set(k, String(v)); },
            removeItem: (k) => { memStore.delete(k); },
        };
        capturedCards.length = 0;
        capturedCapsules.length = 0;
        enqueuePendingClip({ notebookId: "nb-1", title: "批量篇一", md: "正文1", isUrl: false });
        enqueuePendingClip({ notebookId: "nb-1", title: "批量篇二", md: "正文2", isUrl: false });
        capturedCards.length = 0;
        capturedCapsules.length = 0;

        let seq = 0;
        const wave1bMarkdown = new Map();
        globalThis.__gleanWave1bPost = async (route, body) => {
            if (route === "/api/notebook/lsNotebooks") return { code: 0, data: { notebooks: [{ id: "nb-1", name: "读库", closed: false }] } };
            if (route === "/api/filetree/createDocWithMd") {
                const id = body.id || `2026120210000${++seq}-sync001`;
                wave1bMarkdown.set(id, String(body.markdown ?? ""));
                return { code: 0, data: id };
            }
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
            if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
            if (route === "/api/export/exportMdContent") return { code: 0, data: { content: wave1bMarkdown.get(body.id) ?? "正文" } };
            return { code: 0, data: null };
        };
        const fakeFacade = {
            pluginInstance: { async loadData() { return null; }, async saveData() {} },
            settings: { ...DEFAULT_SETTINGS, anchorNotebooks: ["nb-1"] },
            openReadingDocument() {},
            notifyDataChanged() {},
        };
        const synced = await flushPendingClips(fakeFacade, { force: true });
        assert.equal(synced, 2);
        assert.equal(capturedCards.length, 0, "多条离线同步成功不再逐篇弹卡轰炸");
        assert.equal(capturedCapsules.length, 1, "多条离线同步合并为 1 条汇总胶囊");
        assert.equal(capturedCapsules[0].category, "clip-sync-summary");
        assert.match(capturedCapsules[0].message, /2 篇/);

        // 4. 多条失败同样合并为 1 张重试卡，且包含 3 按钮 + allowMute: false
        capturedCards.length = 0;
        capturedCapsules.length = 0;
        const p1 = enqueuePendingClip({ notebookId: "nb-1", title: "重试篇一", md: "正文A", isUrl: false });
        const p2 = enqueuePendingClip({ notebookId: "nb-1", title: "重试篇二", md: "正文B", isUrl: false });
        capturedCards.length = 0;
        capturedCapsules.length = 0;
        globalThis.__gleanWave1bPost = async (route) => {
            if (route === "/api/notebook/lsNotebooks") return { code: 0, data: { notebooks: [{ id: "nb-1", name: "读库", closed: false }] } };
            if (route === "/api/filetree/createDocWithMd") throw new Error("offline");
            return { code: 0, data: null };
        };
        await flushPendingClips(fakeFacade, { force: true });
        assert.equal(capturedCards.length, 1, "多条失败也只发 1 张汇总重试卡");
        assert.equal(capturedCards[0].category, "clip-queue-retryable");
        assert.equal(capturedCards[0].allowMute, false);
        assert.deepEqual(capturedCards[0].actions?.map((a) => a.label), ["立即重试", "复制正文", "丢弃副本"]);
        assert.equal(capturedCards[0].actions?.[0]?.primary, true);
        discardPendingClip(p1.id);
        discardPendingClip(p2.id);
        assert.equal(getPendingClips().length, 0);
    } finally {
        lvNotify.card = origCard;
        lvNotify.capsule = origCapsule;
        globalThis.localStorage = origLocalStorage;
    }
});

test("W1-1243 读库问答：正文块命中达到 80 块上限时显式提示未覆盖全文", async () => {
    const qaIndex = {
        version: 1,
        updatedAt: new Date().toISOString(),
        candidates: {},
        clips: {
            "20261202100000-doc0001": {
                id: "20261202100000-doc0001",
                title: "读取测试文章",
                hpath: "/doc/1",
                box: "nb1",
                status: "later",
                url: "",
                site: "",
                tags: [],
                src: "clip",
                time: "20261202100000",
                doneTime: "",
                words: 500,
                minutes: 2,
                priority: 2,
                rating: 0,
                favorite: false,
                surfaced: "",
                summary: "",
                snapshot: "",
                aiTags: [],
                contentType: "article",
                timeSource: "created",
                updated: "20261202100000",
            },
        },
    };
    const hits = Array.from({ length: 80 }, (_, index) => ({
        id: `20261202100000-hit${String(index).padStart(4, "0")}`,
        rootId: "20261202100000-doc0001",
        content: "读取测试正文命中内容",
    }));
    const qaRes = await runLocalLibraryQa(
        { pluginInstance: {}, settings: DEFAULT_SETTINGS },
        qaIndex,
        "读取测试",
        {
            loadHighlights: async () => [],
            loadBodyBlocks: async () => hits,
        },
    );
    assert.equal(qaRes.bodySqlOk, true);
    assert.equal(qaRes.bodyHitsCapped, true);
    assert.match(qaRes.partialEvidenceWarning ?? "", /80 块上限/);
    assert.match(qaRes.partialEvidenceWarning ?? "", /未覆盖全文/);
});
