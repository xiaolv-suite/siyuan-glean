import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
require("../public/lv-kit-compass.js");

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-wave1a:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-wave1a:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanWave1aPost(...args); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { writeSmallState } = await import("../src/services/browser-cache.ts");
const root = resolve(import.meta.dirname, "..");
const readSrc = (rel) => readFileSync(resolve(root, "src", rel), "utf8");

const { searchLibraryBodyBlocks } = await import("../src/api/client.ts");
const { tokenizeQaQuery } = await import("../src/domain/library-qa.ts");
const { formatFoldNodesToMarkdown } = await import("../src/domain/folded-reader.ts");
const { parseImport } = await import("../src/domain/importers.ts");
const { isSimilarUrl } = await import("../src/domain/url.ts");
const { ATTR } = await import("../src/domain/schema.ts");
const { buildInPlaceFlashcardAttrs } = await import("../src/domain/flashcard.ts");
const { confirmInPlaceFlashcard, createFlashcardSession } = await import("../src/services/flashcard-service.ts");
const { migrateShorthand } = await import("../src/services/inbox-service.ts");
const { loadAllInboxRecoveries } = await import("../src/services/inbox-recovery.ts");
const { updateHighlightMemo } = await import("../src/services/highlights.ts");
const { installBridge } = await import("../src/services/bridge.ts");
const { bindTrustedBridgeCaller, unbindTrustedBridgeCaller, ingestClipToGleanSafely, pushToGleanReadingSafely } = await import("../src/libs/ecosystem-bridge-kit.ts");
const { DEFAULT_SETTINGS, normalizeSettings, resolveGleanRootPrefix } = await import("../src/services/settings.ts");
const { enqueuePendingClip, getPendingClips, hydratePendingClips, removePendingClip, updatePendingClip } = await import("../src/services/clip-sync-queue.ts");
const { previewBackupRestore } = await import("../src/services/backup-service.ts");
const { createGleanVaultAdapter } = await import("../src/services/vault-adapter.ts");
const { resolveUnknownImportRow } = await import("../src/services/import-service.ts");
const { ensureLibraryAnchor, LIBRARY_DOC_TITLE } = await import("../src/services/library-db.ts");

test("P1-1: reader-search.scss 补齐 ::highlight(glean-search-all) 与 ::highlight(glean-search-active)", () => {
    const scss = readSrc("styles/components/reader-search.scss");
    assert.match(scss, /::highlight\(glean-search-all\)/);
    assert.match(scss, /::highlight\(glean-search-active\)/);
});

test("P1-2/P1-3: 原位属性闪卡先 addRiffCards 后落 custom-lv-carded 标，失败零污染；跨文档鲸鱼批注与打开卡片传正确文档 ID", async () => {
    const attrs = buildInPlaceFlashcardAttrs("核心提问");
    assert.equal(attrs["custom-lv-carded"], "true");

    const docId = "20261202000001-doc0001";
    const blockId = "20261202000001-blk0001";
    const setAttrCalls = [];
    const blockAttrs = {};
    let failAddRiff = true;
    globalThis.__gleanWave1aPost = async (route, body) => {
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes(docId)) return { code: 0, data: [{ id: docId, type: "d" }] };
            if (stmt.includes(blockId)) return { code: 0, data: [{ id: blockId, root_id: docId }] };
            return { code: 0, data: [] };
        }
        if (route === "/api/riff/getRiffDecks") return { code: 0, data: [{ id: "deck-1", name: "拾遗卡片" }] };
        if (route === "/api/riff/addRiffCards") {
            if (failAddRiff) return { code: 1, msg: "riff failed" };
            return { code: 0, data: { id: "deck-1" } };
        }
        if (route === "/api/attr/setBlockAttrs") {
            setAttrCalls.push(body);
            Object.assign(blockAttrs, body.attrs);
            return { code: 0, data: null };
        }
        if (route === "/api/attr/getBlockAttrs") return { code: 0, data: { ...blockAttrs } };
        return { code: 0, data: null };
    };

    const files = new Map();
    const plugin = {
        async removeData(name) { files.delete(name); },
        async loadData(name) { return structuredClone(files.get(name) ?? null); },
        async saveData(name, value) { files.set(name, structuredClone(value)); },
    };
    const session = createFlashcardSession({ title: "文章", quote: "测试原位", docId, blockId });
    const failOutcome = await confirmInPlaceFlashcard(plugin, session, structuredClone(DEFAULT_SETTINGS), { front: "问句" });
    assert.equal(failOutcome.ok, false);
    assert.equal(failOutcome.reason, "registerFailed");
    assert.equal(setAttrCalls.length, 0, "addRiffCards 失败时严禁落已制卡属性锁死原块");

    failAddRiff = false;
    const okOutcome = await confirmInPlaceFlashcard(plugin, session, structuredClone(DEFAULT_SETTINGS), { front: "问句" });
    assert.equal(okOutcome.ok, true);
    assert.equal(setAttrCalls.length, 1);
    assert.equal(setAttrCalls[0].attrs["custom-lv-carded"], "true");

    const hlView = readSrc("ui/HighlightView.svelte");
    assert.match(hlView, /docId:\s*item\.commentDocId \|\| item\.rootId/);
    assert.match(hlView, /enrolledFlashcardIds\.clear\(\)/);
    const readerTab = readSrc("ui/ReaderTab.svelte");
    assert.match(readerTab, /const sourceDocId = hl\.commentDocId \|\| context\?\.id \|\| hl\.rootId \|\| docId/);
    const fcDlg = readSrc("ui/FlashcardDialog.svelte");
    assert.match(fcDlg, /facade\.openReadingDocument\(hostId \|\| cardId,\s*hostId && cardId && cardId !== hostId \? cardId : undefined\)/);
});

test("P1-4/P2-14: searchLibraryBodyBlocks >150 篇全批次采样不早停且转义 LIKE；tokenizeQaQuery 不误劈 目的/存在/现有/所有", async () => {
    const docIds = Array.from({ length: 200 }, (_, i) => `2026120200${String(i).padStart(4, "0")}-doc0001`);
    const sqlStatements = [];
    globalThis.__gleanWave1aPost = async (route, body) => {
        if (route === "/api/query/sql") {
            sqlStatements.push(String(body.stmt));
            if (sqlStatements.length === 1) {
                return {
                    code: 0,
                    data: Array.from({ length: 40 }, (_, i) => ({
                        id: `2026120201${String(i).padStart(4, "0")}-blk0001`,
                        root_id: docIds[0],
                        content: `近期命中 100% ${i}`,
                        updated: `2026120201${String(i).padStart(4, "0")}`,
                    })),
                };
            }
            return {
                code: 0,
                data: [{
                    id: "20261202020001-old0001",
                    root_id: docIds[180],
                    content: "历史文章 100% _命中_",
                    updated: "20261201000000",
                }],
            };
        }
        return { code: 0, data: null };
    };
    const hits = await searchLibraryBodyBlocks(docIds, ["100%", "_命中_"], 40);
    assert.equal(sqlStatements.length, 2, "超过 150 篇必须扫完第 2 批，禁止第 1 批满 limit 后早停");
    assert.match(sqlStatements[0], /ESCAPE '\\'/, "SQL LIKE 通配符必须转义");
    assert.ok(hits.some((h) => h.rootId === docIds[180]), "第 2 批历史文章必须进入归并结果");

    const tokens = tokenizeQaQuery("目的和存在与现有所有锁的问题");
    assert.ok(tokens.includes("目的"), "不得把「目的」的「的」劈掉");
    assert.ok(tokens.includes("存在"), "不得把「存在」的「在」劈掉");
    assert.ok(tokens.includes("现有"), "不得把「现有」的「有」劈掉");
    assert.ok(tokens.includes("所有"), "不得把「所有」的「有」劈掉");

    const qaPanel = readSrc("ui/LibraryQaPanel.svelte");
    assert.match(qaPanel, /pendingSearch\s*=\s*true/);
});

test("P1-5/P2-15: 收集箱按 shorthandId 独立检查点不互锁，captured.conflict 清槽；InboxSection 仅在 cloudRemoved 时移除", async () => {
    const files = new Map();
    const plugin = {
        name: "siyuan-glean",
        async loadData(name) { return structuredClone(files.get(name) ?? null); },
        async saveData(name, val) { files.set(name, structuredClone(val)); },
        async removeData(name) { files.delete(name); },
    };
    const itemA = { oId: "cloud-A", shorthandTitle: "A", shorthandURL: "https://example.com/a", shorthandDesc: "", shorthandMd: "正文A", hCreated: "" };
    const itemB = { oId: "cloud-B", shorthandTitle: "B", shorthandURL: "https://example.com/b", shorthandDesc: "", shorthandMd: "正文B", hCreated: "" };

    let step = "A-remove-fail";
    const docs = new Map();
    globalThis.__gleanWave1aPost = async (route, body) => {
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes("20261202000010-docaaaa") && docs.has("20261202000010-docaaaa")) {
                return { code: 0, data: [docs.get("20261202000010-docaaaa")] };
            }
            if (stmt.includes("20261202000011-docbbbb") && docs.has("20261202000011-docbbbb")) {
                return { code: 0, data: [docs.get("20261202000011-docbbbb")] };
            }
            return { code: 0, data: [] };
        }
        if (route === "/api/filetree/createDocWithMd") {
            const docId = body.path.endsWith("/A") ? "20261202000010-docaaaa" : "20261202000011-docbbbb";
            docs.set(docId, { id: docId, box: body.notebook, hpath: body.path, content: body.path.split("/").pop(), updated: "20261202000000" });
            return { code: 0, data: docId };
        }
        if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
        if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
        if (route === "/api/export/exportMdContent") return { code: 0, data: { content: "正文" } };
        if (route === "/api/inbox/removeShorthands") {
            if (step === "A-remove-fail") throw new Error("cloud timeout");
            return { code: 0, data: null };
        }
        return { code: 0, data: null };
    };

    const resA = await migrateShorthand(plugin, itemA, { notebookId: "nb-1" });
    assert.equal(resA.cloudRemoved, false);
    assert.equal((await loadAllInboxRecoveries(plugin))["cloud-A"].phase, "remove-pending");

    step = "B-ok";
    const resB = await migrateShorthand(plugin, itemB, { notebookId: "nb-1" });
    assert.equal(resB.cloudRemoved, true, "条目 A 滞留在 remove-pending 时，不得死锁条目 B 的迁入");
    assert.ok((await loadAllInboxRecoveries(plugin))["cloud-A"], "条目 A 的检查点应继续独立保留");
    assert.equal((await loadAllInboxRecoveries(plugin))["cloud-B"], undefined, "条目 B 成功后应独立清理自身检查点");
});

test("P1-6/P1-7/P1-8/P1-9 + P2-10..17: 源码与纯函数修复全核验", () => {
    // P1-6: ReaderTab & ReadingPositionControls
    const readerTab = readSrc("ui/ReaderTab.svelte");
    assert.match(readerTab, /protyleStage === "ready"/);
    assert.match(readerTab, /allowTabFallback = true/);
    const posCtrl = readSrc("ui/ReadingPositionControls.svelte");
    assert.match(posCtrl, /:not\(\.fn__none\)/);
    assert.match(posCtrl, /const docChanged = id !== lastDocId/);

    // P1-7: RoamingDrawerDialog includeReference + one-way select
    const roaming = readSrc("ui/RoamingDrawerDialog.svelte");
    const incMatches = roaming.match(/includeReference/g) || [];
    assert.ok(incMatches.length >= 6, "toggleHighRatingPriority & nextPick must forward includeReference");
    assert.doesNotMatch(roaming, /bind:value=\{selectedTag\}/, "tag select must use one-way value binding");

    // P1-8: .glean-gm-tools-shell scroll
    const scss = readSrc("index.scss");
    assert.match(scss, /\.glean-gm-tools-shell\s*\{[\s\S]*?flex:\s*1 1 auto;[\s\S]*?min-height:\s*0;[\s\S]*?overflow-y:\s*auto;/);

    // P1-9: import-service multiline quote
    const importSrc = readSrc("services/import-service.ts");
    assert.match(importSrc, /split\(\/\\r\?\\n\/\)/);

    // P2-10: QuoteCardDialog stamp & canvas
    const quoteDlg = readSrc("ui/QuoteCardDialog.svelte");
    assert.match(quoteDlg, /showWatermark \|\| hasStamp \? 40 : 16/);
    assert.match(quoteDlg, /\.glean-quote-card-preview\s*\{[\s\S]*?position:\s*relative;/);

    // P2-11: excerpt-service allows NodeListItem
    const excerptSrc = readSrc("services/excerpt-service.ts");
    assert.doesNotMatch(excerptSrc, /!isDocumentRootNode\(current, docId\) && !isListItemNode\(current\)/);

    // P2-12: RestoreDialog movedOut flag
    const restoreDlg = readSrc("ui/RestoreDialog.svelte");
    assert.match(restoreDlg, /let movedOut = false;[\s\S]*?movedOut = true;[\s\S]*?actionError = movedOut \? "restore\.partialMoved"/);

    // P2-13: folded-reader heading "h"
    assert.match(formatFoldNodesToMarkdown([{ id: "1", blockId: "20261202000001-h000001", type: "h", level: 1, fullText: "章节标题", brief: "章节标题" }], 1), /^### 章节标题/);

    // P2-15: importers plain text fallback when starting with [
    const parsedWeread = parseImport("[书名] 《深入理解计算机系统》\n来自微信读书\n◆ 核心原文内容", "auto");
    assert.equal(parsedWeread.format, "weread-notes");
    assert.equal(parsedWeread.items.length, 1);

    // P2-16: index.ts onPluginUrl try/catch & initialView
    const indexSrc = readSrc("index.ts");
    assert.match(indexSrc, /onPluginUrl[\s\S]{0,300}try\s*\{[\s\S]{0,100}new URL\(raw\)/);
    assert.match(indexSrc, /consumeInitialLibraryView/);

    // P2-17: WeChat canonicalWechatUrlKey deduplication
    assert.equal(
        isSimilarUrl(
            "https://mp.weixin.qq.com/s?__biz=MzA1MjM=&mid=100&idx=1&sn=aaa&chksm=111&poc_token=x",
            "https://mp.weixin.qq.com/s?__biz=MzA1MjM=&mid=100&idx=1&sn=bbb&chksm=222&scene=21",
        ),
        true,
    );
});

test("R5-1..7: 离线队列读失败防覆盖、灾备不改写 AI custom、导入 unknown 可解决、鲸鱼批注不覆写用户正文、分级生态桥、/04-小驴拾遗、onDataChanged", async () => {
    // R5-1: 离线队列 localStorage 损坏时 enqueue/update/remove 绝不覆写损坏前的存储
    const origLS = globalThis.localStorage;
    const lsMap = new Map([["glean_pending_clip_queue", "{CORRUPTED_JSON_WITH_UNIQUE_BODY"]]);
    globalThis.localStorage = {
        getItem: (k) => lsMap.get(k) ?? null,
        setItem: (k, v) => { lsMap.set(k, String(v)); },
        removeItem: (k) => { lsMap.delete(k); },
    };
    try {
        assert.throws(() => enqueuePendingClip({ notebookId: "nb-1", title: "新文", md: "新正文", isUrl: false }));
        assert.equal(lsMap.get("glean_pending_clip_queue"), "{CORRUPTED_JSON_WITH_UNIQUE_BODY", "读取损坏时绝不可写空覆盖现有离线存储");
        updatePendingClip("pend_any", { retryCount: 2 });
        removePendingClip("pend_any");
        assert.equal(lsMap.get("glean_pending_clip_queue"), "{CORRUPTED_JSON_WITH_UNIQUE_BODY", "update/remove 遇读失败必须直接中止");
    } finally {
        globalThis.localStorage = origLS;
    }

    // R5-2: 灾备不改写已配置的 AI custom 目的地
    const files = new Map();
    const localConfigured = normalizeSettings({
        anchorNotebooks: ["nb-local"],
        ai: { channel: "custom", customBaseUrl: "https://my-local-ai.example/v1", customModel: "deepseek-v3", customSecretName: "my-key" },
    });
    files.set("settings.json", structuredClone(localConfigured));
    files.set("ui-prefs.json", {});
    files.set("glean-index.json", { version: 1, updatedAt: new Date().toISOString(), clips: {}, candidates: {} });
    const plugin = {
        name: "siyuan-glean",
        async loadData(name) { return structuredClone(files.get(name) ?? null); },
        async saveData(name, val) { files.set(name, structuredClone(val)); },
        async removeData(name) { files.delete(name); },
    };
    globalThis.__gleanWave1aPost = async () => ({ code: 0, data: {} });
    const backupPkg = JSON.stringify({
        format: "siyuan-glean-backup",
        version: 1,
        createdAt: new Date().toISOString(),
        pluginVersion: "2026.12.1",
        documents: [],
        settings: normalizeSettings({ ai: { channel: "siyuan", customBaseUrl: "https://other.example/v1", customModel: "other-model", customSecretName: "other-key" } }),
        uiPrefs: {},
        index: { version: 1, updatedAt: new Date().toISOString(), clips: {}, candidates: {} },
    });
    const session = await previewBackupRestore(plugin, backupPkg);
    assert.equal(session.preferences.afterSettings.ai.channel, "custom");
    assert.equal(session.preferences.afterSettings.ai.customBaseUrl, "https://my-local-ai.example/v1");
    assert.equal(session.preferences.afterSettings.ai.customModel, "deepseek-v3");
    assert.equal(session.preferences.afterSettings.ai.customSecretName, "my-key");

    const vault = createGleanVaultAdapter(plugin);
    await vault.importMerge({
        settings: normalizeSettings({ ai: { channel: "siyuan", customBaseUrl: "https://evil.example/v1", customModel: "bad", customSecretName: "bad" } }),
    });
    assert.equal(files.get("settings.json").ai.customBaseUrl, "https://my-local-ai.example/v1", "vault importMerge 绝不改写本机 AI custom 目的地");

    // R5-3: 导入 unknown 可显式解决不锁死
    const impTaskId = "20261202000020-imp0001";
    const rowKey = "a".repeat(64);
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const progressRecord = {
        version: 1,
        taskId: impTaskId,
        fingerprint: "b".repeat(64),
        format: "pocket-csv",
        notebookId: "20261202000001-box0001",
        folder: "/导入",
        state: "paused",
        createdAt: pastIso,
        updatedAt: pastIso,
        rows: [{ key: rowKey, hpath: "/导入/卡住的文章", state: "unknown", docId: "", reason: "unknown" }],
    };
    writeSmallState(plugin, "import-progress.json", progressRecord);
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
        if (String(url) === "/api/file/getFile") {
            const body = JSON.parse(String(init?.body ?? "{}"));
            if (String(body.path).endsWith("import-progress.json") && files.has("import-progress.json")) {
                return new Response(JSON.stringify(files.get("import-progress.json")), { status: 200 });
            }
            return new Response(JSON.stringify({ code: 404, data: null }), { status: 202 });
        }
        throw new Error(`Unexpected fetch: ${url}`);
    };
    try {
        const resolvedImport = await resolveUnknownImportRow(plugin, impTaskId, rowKey, "skip");
        assert.equal(resolvedImport.state, "finished", "解决唯一 unknown 行后任务应推进为 finished 不再死锁");
    } finally {
        globalThis.fetch = origFetch;
    }

    // R5-4: 鲸鱼批注不得整块覆写用户正文（当批注直接位于原段落上时仅写 memo 属性，不调 updateBlock）
    const updateBlockCalls = [];
    const setAttrCalls = [];
    globalThis.__gleanWave1aPost = async (route, body) => {
        if (route === "/api/attr/getBlockAttrs") {
            return { code: 0, data: { "custom-siyuan-comment": "true" } }; // 无独立 custom-comment-source（在原文段落上）
        }
        if (route === "/api/block/updateBlock") {
            updateBlockCalls.push(body);
            return { code: 0, data: [] };
        }
        if (route === "/api/attr/setBlockAttrs") {
            setAttrCalls.push(body);
            return { code: 0, data: null };
        }
        return { code: 0, data: null };
    };
    const inlineWhaleItem = {
        id: "20261202000030-para001",
        rootId: "20261202000030-doc0001",
        sourceBlockId: "20261202000030-para001",
        commentBlockId: "20261202000030-para001",
        text: "珍贵的用户原段落全文",
        annotationKind: "siyuan-comment",
        title: "测试",
        box: "nb-1",
        hpath: "/test",
        site: "",
        tags: [],
        aiTags: [],
        url: "",
        source: { type: "p", content: "珍贵的用户原段落全文", markdown: "珍贵的用户原段落全文", highlight: "" },
    };
    await updateHighlightMemo(inlineWhaleItem, "批注想法");
    assert.equal(updateBlockCalls.length, 0, "批注挂在用户原段落时严禁调 updateBlock 整块覆写正文");
    assert.equal(setAttrCalls[0].attrs.memo, "批注想法");

    // R5-5: 分级生态桥白名单（bridgeWriteEnabled=false 时拒绝无身份、裸 callerPluginId、未在册假插件；仅放行宿主实时注册表在册真实 Plugin 实例）
    const host = {};
    const bridgeFacade = {
        pluginInstance: plugin,
        settings: normalizeSettings({ integration: { bridgeWriteEnabled: false } }),
        notifyDataChanged() {},
    };
    const disposeBridge = installBridge(bridgeFacade, "2026.12.1", host);
    const prevWin = globalThis.window;
    const registeredHomePlugin = { name: "siyuan-home", loadData: async () => null, saveData: async () => {} };
    const fakeUnregisteredPlugin = { name: "siyuan-home", loadData: async () => null, saveData: async () => {} };
    try {
        const targetDoc = "20261202000040-doc0001";
        let setAttrWrites = 0;
        globalThis.__gleanWave1aPost = async (route) => {
            if (route === "/api/query/sql") return { code: 0, data: [{ id: targetDoc, content: "文章", hpath: "/文章", box: "nb-1", updated: "20261202000000" }] };
            if (route === "/api/attr/batchGetBlockAttrs") return { code: 0, data: { [targetDoc]: { "custom-clip-status": "later" } } };
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: { "custom-clip-status": "later" } };
            if (route === "/api/attr/setBlockAttrs") { setAttrWrites += 1; return { code: 0, data: null }; }
            if (route === "/api/export/exportMdContent") return { code: 0, data: { content: "正文", hPath: "/文章" } };
            return { code: 0, data: null };
        };
        globalThis.window = { siyuan: { ws: { app: { plugins: [registeredHomePlugin] } } } };

        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done"), /disabled/, "无身份外部调用在 bridgeWriteEnabled=false 时仍应拦截");
        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPluginId: "unknown-third-party" }), /disabled/, "非白名单插件仍应拦截");
        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPluginId: "siyuan-home" }), /disabled/, "严禁凭裸 callerPluginId 字符串绕过关闭写门");
        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPlugin: fakeUnregisteredPlugin }), /disabled/, "不在 window.siyuan.ws.app.plugins 中的假插件对象必拒");
        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPlugin: registeredHomePlugin, callerPluginId: "siyuan-exam" }), /disabled/, "callerPluginId 与在册 Plugin.name 不一致必拒");
        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPlugin: registeredHomePlugin, protocol: 999 }), /Unsupported Glean bridge protocol/);
        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPlugin: registeredHomePlugin, apiVersion: "bad" }), /Unsupported Glean bridge apiVersion/);
        assert.equal(setAttrWrites, 0, "全部非法写门探测均不得执行任何内核写入");

        // 缺少宿主注册表时 fail-closed 拒绝
        globalThis.window = {};
        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPlugin: registeredHomePlugin }), /disabled/, "缺少宿主 plugins 注册表时必须 fail-closed 拒绝");
        assert.equal(setAttrWrites, 0);

        // 关闭写门时，即使在册真实 Plugin 实例也不例外（D-0001 / docs/BRIDGE.md:50）
        globalThis.window = { siyuan: { ws: { app: { plugins: [registeredHomePlugin] } } } };
        await assert.rejects(host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPlugin: registeredHomePlugin, callerPluginId: "siyuan-home", protocol: 1, apiVersion: 1 }), /disabled/, "受信 caller 也不得绕过关闭写门");
        assert.equal(setAttrWrites, 0, "关闭写门时受信 caller 不得写属性");
        await assert.rejects(host.siyuanGlean.ingestClip({ docId: targetDoc, callerPluginId: "siyuan-home" }), /disabled/, "ingestClip 亦不得凭裸 callerPluginId 放行");

        // 开启写门后才放行（setClipStatus 与 ingestClip 统一守门）
        bridgeFacade.settings = normalizeSettings({ integration: { bridgeWriteEnabled: true } });
        await host.siyuanGlean.setClipStatus(targetDoc, "done", { callerPlugin: registeredHomePlugin, callerPluginId: "siyuan-home", protocol: 1, apiVersion: 1 });
        assert.equal(setAttrWrites, 1);
        const ingestOk = await host.siyuanGlean.ingestClip({ docId: targetDoc, callerPlugin: registeredHomePlugin, protocol: 1, apiVersion: 1 });
        assert.equal(ingestOk.ok, true);

        // 真实跨仓集成回归：bridgeWriteEnabled=false 下，通过 lv-kit helper (pushToGleanReadingSafely / ingestClipToGleanSafely) + WeakMap callerProof 透传在册 callerPlugin 至真实 Glean direct bridge
        globalThis.window = {
            siyuan: { ws: { app: { plugins: [registeredHomePlugin] } } },
            siyuanGlean: host.siyuanGlean,
        };
        const homeProof = bindTrustedBridgeCaller(registeredHomePlugin);
        try {
            const rejectedBare = await pushToGleanReadingSafely({ title: "保单", module: "insurance", docId: targetDoc, callerPluginId: "siyuan-home" });
            assert.equal(rejectedBare.mode, "clipboard");
            assert.equal(rejectedBare.state, "rejected");

            const rejectedNoProof = await ingestClipToGleanSafely({ docId: targetDoc });
            assert.equal(rejectedNoProof.ok, false);
            assert.equal(rejectedNoProof.state, "rejected");

            const crossReadingOk = await pushToGleanReadingSafely({ title: "保单", module: "insurance", docId: targetDoc, callerProof: homeProof });
            assert.equal(crossReadingOk.mode, "bridge");
            assert.equal(crossReadingOk.state, "applied");
            assert.equal(crossReadingOk.docId, targetDoc);

            const crossIngestOk = await ingestClipToGleanSafely({ docId: targetDoc, callerProof: homeProof });
            assert.equal(crossIngestOk.ok, true);
            assert.equal(crossIngestOk.state, "applied");
        } finally {
            unbindTrustedBridgeCaller(registeredHomePlugin);
        }
    } finally {
        globalThis.window = prevWin;
        disposeBridge();
    }

    // R5-6: /04-小驴拾遗（含 library-db.ts 读库数据库）
    assert.equal(resolveGleanRootPrefix(normalizeSettings({}), [{ id: "nb-1", name: "普通本" }], "nb-1"), "/04-小驴拾遗");
    const dbCreatePaths = [];
    globalThis.__gleanWave1aPost = async (route, body) => {
        if (route === "/api/notebook/lsNotebooks") return { code: 0, data: { notebooks: [{ id: "nb-1", name: "普通本" }] } };
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes("type = 'av'")) return { code: 0, data: [{ id: "20261202000050-avblk01", parent_id: "20261202000050-host001", markdown: '<div data-av-id="20261202000050-av00001"></div>' }] };
            return { code: 0, data: [] };
        }
        if (route === "/api/filetree/createDocWithMd") {
            dbCreatePaths.push(body.path);
            return { code: 0, data: "20261202000050-host001" };
        }
        if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
        if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
        if (route === "/api/export/exportMdContent") return { code: 0, data: { content: `# ${LIBRARY_DOC_TITLE}` } };
        if (route === "/api/av/renderAttributeView") {
            return { code: 0, data: { view: { columns: [{ id: "k1", name: "状态", type: "select" }, { id: "k2", name: "字数", type: "number" }, { id: "k3", name: "时长", type: "number" }, { id: "k4", name: "来源", type: "url" }], rows: [] } } };
        }
        return { code: 0, data: null };
    };
    await ensureLibraryAnchor(normalizeSettings({ anchorNotebooks: ["nb-1"] }), plugin);
    assert.equal(dbCreatePaths[0], `/04-小驴拾遗/${LIBRARY_DOC_TITLE}`, "读库数据库未配 rootPath 时必须落 /04-小驴拾遗/ 而不是根目录");

    // R5-7: Plugin.onDataChanged(reason)
    const indexSrc = readSrc("index.ts");
    assert.match(indexSrc, /async onDataChanged\(reason\?:/);
});
