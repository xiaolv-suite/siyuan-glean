import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";

const require = createRequire(import.meta.url);
require("../public/lv-kit-compass.js");
// W5-B3 Stage B: compass 内部经 host.window.__LV_KIT_CHUNKS__ 查找 daily 子分包；
// Node ESM 测试无 window，提供最小 window 桥接预注册的 sharedSlots/chunk 注册表。
if (typeof globalThis.window === "undefined") {
    globalThis.window = { __LV_KIT_CHUNKS__: globalThis.__LV_KIT_CHUNKS__ || {} };
}

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-v41-sec:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-v41-sec:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanV41SecPost(...args); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const {
    createDailyNote,
    createDocWithMd,
    getBlockKramdown,
} = await import("../src/api/client.ts");
const {
    findDailyNoteReadingEntryId,
    recordDailyNoteReading,
    recordBatchDailyNotePlan,
} = await import("../src/services/daily-note-service.ts");
const { invalidateTodayDailyNoteCache } = await import("../src/libs/lv-notice-kit.ts");
const { LaunchpadBadgeCoordinator } = await import("../src/coordinators/launchpad-badge.ts");
const {
    enqueuePendingClip,
    flushPendingClips,
    getPendingClips,
    removePendingClip,
} = await import("../src/services/clip-sync-queue.ts");
const { captureUrlToTriage } = await import("../src/services/clip-store.ts");
const { assertNotebookWritable, clearEncryptedNotebookCache } = await import("../src/services/encrypted-notebook.ts");
const { ensureLibraryAnchor, LIBRARY_DOC_TITLE } = await import("../src/services/library-db.ts");
const { createStarterArticles } = await import("../src/services/starter-service.ts");
const { exportHighlightOutlineAsDoc } = await import("../src/services/highlight-outline-service.ts");
const { loadFormattingSession, saveFormattingDraft } = await import("../src/services/formatting-service.ts");
const { prepareHighlightExport, updateHighlightMemo } = await import("../src/services/highlights.ts");
const { syncMetaCalloutToDocument } = await import("../src/services/meta-callout-service.ts");
const { buildMetaCalloutMarkdown } = await import("../src/domain/meta-callout.ts");
const { renderStructuredOutlineMarkdown } = await import("../src/domain/highlight-outline.ts");
const { buildOutlineMindmapMarkdown, formatSliceMarkdown } = await import("../src/domain/doc-slicing.ts");
const { formatGhostreaderCalloutMarkdown } = await import("../src/domain/ghostreader.ts");
const { sanitizeDocTitleSegment, sanitizeRootPrefix, sanitizeSafeHttpUrl } = await import("../src/domain/path-sanitize.ts");
const { invalidateGleanChunk, loadGleanChunk } = await import("../src/libs/chunk-loader.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");

function makePlugin() {
    const files = new Map();
    return {
        async loadData(name) { return structuredClone(files.get(name)); },
        async saveData(name, val) { files.set(name, structuredClone(val)); },
    };
}

test("Item 1 [P0]: daily-note-service 探查 unknown 严格 fail-closed、禁止回退 notebooks[0]，批次共享外层探针与锁", async () => {
    invalidateTodayDailyNoteCache();
    let createDailyNoteCalls = 0;

    // 1. SQL 探查失败 -> status=unknown -> 绝不回退 notebooks[0] 或裸调 createDailyNote
    globalThis.__gleanV41SecPost = async (route) => {
        if (route === "/api/query/sql") return { code: 1, msg: "sql offline" };
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "nb-other", name: "其它本", closed: false }] } };
        }
        if (route === "/api/filetree/createDailyNote") {
            createDailyNoteCalls += 1;
            return { code: 0, data: { id: "20261201000001-daily01" } };
        }
        return { code: 0, data: null };
    };

    try {
        const res = await recordDailyNoteReading("nb-target", "20261201000001-art0001");
        assert.equal(res.ok, false);
        assert.equal(createDailyNoteCalls, 0, "probe unknown 时严禁调用 createDailyNote 或回退 notebooks[0]");

        // 2. findDailyNoteReadingEntryId 对 SQL / getChildBlocks / getBlockAttrs 失败严格抛出（fail-closed）
        await assert.rejects(
            () => findDailyNoteReadingEntryId("20261201000001-daily01", "20261201000001-art0001"),
            /sql offline|code=1/,
        );

        globalThis.__gleanV41SecPost = async (route) => {
            if (route === "/api/query/sql") return { code: 0, data: [] };
            if (route === "/api/block/getChildBlocks") return { code: 1, msg: "child read error" };
            return { code: 0, data: null };
        };
        await assert.rejects(
            () => findDailyNoteReadingEntryId("20261201000001-daily01", "20261201000001-art0001"),
        );

        // 3. recordBatchDailyNotePlan 共享外层探针：仅探查一次每日日记，不逐篇重建
        let dailyProbeSqlCount = 0;
        const dailyId = "20261201000002-daily02";
        const headingId = "20261201000003-head001";
        globalThis.__gleanV41SecPost = async (route, body) => {
            if (route === "/api/notebook/lsNotebooks") {
                return { code: 0, data: { notebooks: [{ id: "nb-target", name: "DailyNote", closed: false }] } };
            }
            if (route === "/api/query/sql") {
                const stmt = String(body?.stmt ?? "");
                if (stmt.includes("SELECT id FROM blocks") && stmt.includes("custom-dailynote-")) {
                    dailyProbeSqlCount += 1;
                    return { code: 0, data: [{ id: dailyId }] };
                }
                if (stmt.includes("🐴 小驴记录")) {
                    return { code: 0, data: [{ id: headingId, type: "h", subtype: "h4", content: "🐴 小驴记录" }] };
                }
                const docMatch = stmt.match(/id = '([^']+)'/);
                if (docMatch) {
                    return { code: 0, data: [{ id: docMatch[1], content: "测试文章", hpath: "/测试文章", box: "nb-target", updated: "20261201000000" }] };
                }
                return { code: 0, data: [] };
            }
            if (route === "/api/block/getBlockDOM") return { code: 0, data: { id: body.id } };
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: { "custom-clip-status": "done" } };
            if (route === "/api/block/getChildBlocks") return { code: 0, data: [] };
            if (route === "/api/block/insertBlock") return { code: 0, data: [{ doOperations: [{ id: "20261201000009-ent0001" }] }] };
            if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
            return { code: 0, data: null };
        };

        invalidateTodayDailyNoteCache();
        const batchRes = await recordBatchDailyNotePlan("nb-target", [
            "20261201000001-art0001",
            "20261201000001-art0002",
            "20261201000001-art0003",
        ]);
        assert.equal(batchRes.ok, true);
        assert.equal(batchRes.count, 3);
        assert.equal(dailyProbeSqlCount, 1, "批次写入应仅在外层探查一次今日日记");
    } finally {
        invalidateTodayDailyNoteCache();
        delete globalThis.__gleanV41SecPost;
    }
});

test("Item 2 [P0]: client.createDailyNote 写异常零自动重试；ensureNotebookAndParentMetadata 异常 fail-closed 不继续建子文", async () => {
    let createDailyCalls = 0;
    let createDocPaths = [];

    globalThis.__gleanV41SecPost = async (route, body) => {
        if (route === "/api/filetree/createDailyNote") {
            createDailyCalls += 1;
            throw new Error("network timeout");
        }
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "nb-meta-1", name: "测试", closed: false }] } };
        }
        if (route === "/api/query/sql") {
            return { code: 1, msg: "sql unavailable during parent check" };
        }
        if (route === "/api/filetree/createDocWithMd") {
            createDocPaths.push(body.path);
            return { code: -1, msg: "document metadata is not ready" };
        }
        return { code: 0, data: null };
    };

    try {
        await assert.rejects(() => createDailyNote("nb-meta-1"), /network timeout/);
        assert.equal(createDailyCalls, 1, "createDailyNote 超时/未知结果严禁自动重试");

        await assert.rejects(
            () => createDocWithMd("nb-meta-1", "/父目录/子文档", "# 子文档"),
            /sql unavailable|code=1/,
        );
        assert.deepEqual(createDocPaths, ["/父目录/子文档"], "父级 SQL 失败后严禁继续向子文档重试建文");
    } finally {
        delete globalThis.__gleanV41SecPost;
    }
});

test("Item 3 [P0]: launchpad-badge 并发单飞 + 超时回查恢复 vs 未知结果严禁无 ID 入队；ensureLibraryAnchor 防重名误命中", async () => {
    const origNav = globalThis.navigator;
    const origLocalStorage = globalThis.localStorage;
    const lsStore = new Map();
    Object.defineProperty(globalThis, "navigator", {
        value: { clipboard: { readText: async () => "一段等待剪藏的独特文本" } },
        configurable: true,
    });
    globalThis.localStorage = {
        getItem: (k) => lsStore.get(k) ?? null,
        setItem: (k, v) => { lsStore.set(k, String(v)); },
        removeItem: (k) => { lsStore.delete(k); },
    };

    try {
        // 3a. createDocWithMd 超时且同本回查未找到文档 -> 严禁无 ID 入队 enqueuePendingClip
        let createDocCount = 0;
        globalThis.__gleanV41SecPost = async (route) => {
            if (route === "/api/notebook/lsNotebooks") {
                return { code: 0, data: { notebooks: [{ id: "nb-1", name: "测试", closed: false }] } };
            }
            if (route === "/api/filetree/createDocWithMd") {
                createDocCount += 1;
                throw new Error("create timeout unknown");
            }
            if (route === "/api/filetree/getIDsByHPath") return { code: 0, data: [] };
            if (route === "/api/query/sql") return { code: 0, data: [] };
            return { code: 0, data: null };
        };

        const coordinator = new LaunchpadBadgeCoordinator({
            plugin: makePlugin(),
            getI18n: () => ({}),
            getSettings: () => ({ ...DEFAULT_SETTINGS, anchorNotebooks: ["nb-1"] }),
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
        assert.equal(createDocCount, 1);
        assert.equal(getPendingClips().length, 0, "createDocWithMd 写结果未知且回查未确认时严禁无 ID 入队重放");

        // 3b. createDocWithMd 返回畸形 ID 后只读回查发现同路径候选：无凭证不得入队、不得写旧文
        const recoveredDocId = "20261201100001-recov01";
        let recoveredWrites = 0;
        globalThis.__gleanV41SecPost = async (route) => {
            if (route === "/api/notebook/lsNotebooks") {
                return { code: 0, data: { notebooks: [{ id: "nb-1", name: "测试", closed: false }] } };
            }
            if (route === "/api/filetree/createDocWithMd") {
                return { code: 0, data: "malformed-id" };
            }
            if (route === "/api/filetree/getIDsByHPath") {
                return { code: 0, data: [recoveredDocId] };
            }
            if (route === "/api/attr/getBlockAttrs") {
                throw new Error("capture offline");
            }
            if (route === "/api/attr/setBlockAttrs") {
                recoveredWrites += 1;
                return { code: 0, data: null };
            }
            return { code: 0, data: null };
        };

        await coordinator.handleQuickAction("剪藏剪贴板内容");
        assert.equal(getPendingClips().length, 0, "无本次凭证的候选不得入队重放");
        assert.equal(recoveredWrites, 0, "无本次凭证的候选不得写入属性");

        // 3c. flushPendingClips：create 超时后只读回查只看到同路径旧候选，不得冒充同步
        let flushCreateCalls = 0;
        let flushHPath = "";
        let flushWrites = 0;
        const flushedRecoveredId = "20261201100002-flsh001";
        const flushItem = enqueuePendingClip({
            notebookId: "nb-1",
            title: "待恢复剪藏",
            md: "正文",
            isUrl: false,
        });
        globalThis.__gleanV41SecPost = async (route, body) => {
            if (route === "/api/notebook/lsNotebooks") {
                return { code: 0, data: { notebooks: [{ id: "nb-1", name: "测试", closed: false }] } };
            }
            if (route === "/api/filetree/createDocWithMd") {
                flushCreateCalls += 1;
                flushHPath = body.path;
                throw new Error("ack lost");
            }
            if (route === "/api/filetree/getIDsByHPath" && body.path === flushHPath) {
                return { code: 0, data: [flushedRecoveredId] };
            }
            if (route === "/api/export/exportMdContent") return { code: 0, data: { content: "正文" } };
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
            if (route === "/api/attr/setBlockAttrs") {
                flushWrites += 1;
                return { code: 0, data: null };
            }
            if (route === "/api/query/sql") {
                return { code: 0, data: [{ id: flushedRecoveredId, content: "待恢复剪藏", hpath: flushHPath, box: "nb-1", updated: "20261201100002" }] };
            }
            return { code: 0, data: null };
        };
        const synced = await flushPendingClips({
            pluginInstance: makePlugin(),
            settings: { ...DEFAULT_SETTINGS, anchorNotebooks: ["nb-1"] },
            openReadingDocument() {},
            notifyDataChanged() {},
        }, { force: true });
        assert.equal(synced, 0, "无本次凭证的回查命中不得冒充同步");
        assert.equal(flushCreateCalls, 1);
        const flushRemaining = getPendingClips();
        assert.equal(flushRemaining.length, 1, "无法自证时队列必须保留");
        assert.equal(flushRemaining[0].id, flushItem.id);
        assert.equal(flushRemaining[0].status, "needs-review");
        assert.equal(flushRemaining[0].reviewReason, "create-unconfirmed");
        assert.ok(flushRemaining[0].reviewCandidates?.some((candidate) => candidate.id === flushedRecoveredId), "候选必须回填同路径旧文");
        assert.equal(flushWrites, 0, "无法自证时 0 写入");
        removePendingClip(flushItem.id);

        // 3c2. 只有凭证命中（已生效但响应丢失）才允许继续同步，且只写本次凭证文档
        let recoverCreateCalls = 0;
        let recoverHPath = "";
        const recoverWrites = [];
        const recoverItem = enqueuePendingClip({
            notebookId: "nb-1",
            title: "凭证命中剪藏",
            md: "正文",
            isUrl: false,
        });
        globalThis.__gleanV41SecPost = async (route, body) => {
            if (route === "/api/notebook/lsNotebooks") {
                return { code: 0, data: { notebooks: [{ id: "nb-1", name: "测试", closed: false }] } };
            }
            if (route === "/api/filetree/createDocWithMd") {
                recoverCreateCalls += 1;
                recoverHPath = body.path;
                throw new Error("ack lost");
            }
            if (route === "/api/filetree/getIDsByHPath" && body.path === recoverHPath) {
                return { code: 0, data: [recoverItem.requestId] };
            }
            if (route === "/api/export/exportMdContent") return { code: 0, data: { content: "正文" } };
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
            if (route === "/api/attr/setBlockAttrs") {
                recoverWrites.push(body);
                return { code: 0, data: null };
            }
            if (route === "/api/query/sql") return { code: 0, data: [] };
            return { code: 0, data: null };
        };
        const recoveredSynced = await flushPendingClips({
            pluginInstance: makePlugin(),
            settings: { ...DEFAULT_SETTINGS, anchorNotebooks: ["nb-1"] },
            openReadingDocument() {},
            notifyDataChanged() {},
        }, { force: true });
        assert.equal(recoveredSynced, 1, "凭证命中后应继续同步");
        assert.equal(recoverCreateCalls, 1, "凭证命中后不得重复建文");
        assert.equal(getPendingClips().length, 0);
        assert.ok(recoverWrites.some((write) => write.id === recoverItem.requestId && write.attrs?.["custom-clip-status"]), "只允许写入本次凭证文档");

        // 3d. ensureLibraryAnchor：用户普通同名文档（无 custom-clip-internal 且不在目标路径）不得被误命中
        const userHomonymId = "20261201100003-user001";
        const newHostId = "20261201100004-host002";
        const avId = "20261201100005-av00001";
        const dbBlockId = "20261201100006-db00001";
        let createdHostCount = 0;
        globalThis.__gleanV41SecPost = async (route, body) => {
            if (route === "/api/query/sql") {
                const stmt = String(body?.stmt ?? "");
                if (stmt.includes(LIBRARY_DOC_TITLE)) {
                    return { code: 0, data: [{ id: userHomonymId, content: LIBRARY_DOC_TITLE, hpath: `/用户笔记/${LIBRARY_DOC_TITLE}`, box: "nb-1", updated: "20261201" }] };
                }
                if (stmt.includes("type = 'av'")) {
                    if (stmt.includes(newHostId)) {
                        return { code: 0, data: [{ id: dbBlockId, parent_id: newHostId, markdown: `<div data-av-id="${avId}"></div>` }] };
                    }
                    return { code: 0, data: [] };
                }
                if (stmt.includes(`WHERE id = '${newHostId}'`)) {
                    return { code: 0, data: [{ id: newHostId, content: LIBRARY_DOC_TITLE, hpath: `/${LIBRARY_DOC_TITLE}`, box: "nb-1", updated: "20261201" }] };
                }
                return { code: 0, data: [] };
            }
            if (route === "/api/attr/batchGetBlockAttrs") {
                return { code: 0, data: { [userHomonymId]: { tags: "普通笔记" } } };
            }
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
            if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
            if (route === "/api/export/exportMdContent") return { code: 0, data: { content: "# 读库数据库" } };
            if (route === "/api/filetree/createDocWithMd") {
                createdHostCount += 1;
                return { code: 0, data: newHostId };
            }
            if (route === "/api/av/renderAttributeView") {
                return {
                    code: 0,
                    data: {
                        view: {
                            columns: [
                                { id: "k1", name: "状态", type: "select" },
                                { id: "k2", name: "字数", type: "number" },
                                { id: "k3", name: "时长", type: "number" },
                                { id: "k4", name: "来源", type: "url" },
                            ],
                            rows: [],
                        },
                    },
                };
            }
            return { code: 0, data: null };
        };
        const anchor = await ensureLibraryAnchor({ ...DEFAULT_SETTINGS, anchorNotebooks: ["nb-1"] }, makePlugin());
        assert.equal(anchor.hostDocId, newHostId, "不得劫持用户同名普通文档");
        assert.equal(createdHostCount, 1);

        // 3e. captureUrlToTriage：并发单飞锁与块 ID 校验
        let urlCreateCalls = 0;
        globalThis.__gleanV41SecPost = async (route) => {
            if (route === "/api/notebook/lsNotebooks") {
                return { code: 0, data: { notebooks: [{ id: "nb-1", name: "测试", closed: false }] } };
            }
            if (route === "/api/query/sql") return { code: 0, data: [] };
            if (route === "/api/filetree/createDocWithMd") {
                urlCreateCalls += 1;
                await new Promise((r) => setTimeout(r, 15));
                return { code: 0, data: "not-a-block-id" };
            }
            if (route === "/api/filetree/getIDsByHPath") return { code: 0, data: [] };
            return { code: 0, data: null };
        };
        const [u1, u2] = await Promise.all([
            captureUrlToTriage(makePlugin(), { ...DEFAULT_SETTINGS, anchorNotebooks: ["nb-1"], rootPath: "../../%bad%" }, "https://example.com/a", "../.."),
            captureUrlToTriage(makePlugin(), { ...DEFAULT_SETTINGS, anchorNotebooks: ["nb-1"], rootPath: "../../%bad%" }, "https://example.com/a", "../.."),
        ]);
        assert.equal(urlCreateCalls, 2, "不同 requestId 的手动剪藏必须隔离，不得串用凭证或文档");
        assert.equal(u1.ok, false);
        assert.equal(u2.ok, false);

        // 3f. createStarterArticles：并发单飞 + SQL fail-closed
        let starterSqlCalls = 0;
        globalThis.__gleanV41SecPost = async (route) => {
            if (route === "/api/query/sql") {
                starterSqlCalls += 1;
                return { code: 1, msg: "sql error" };
            }
            return { code: 0, data: null };
        };
        const starterFail = await createStarterArticles(makePlugin(), "nb-1");
        assert.equal(starterFail.ok, false);
        assert.equal(starterSqlCalls, 1);
    } finally {
        if (origNav === undefined) delete globalThis.navigator;
        else Object.defineProperty(globalThis, "navigator", { value: origNav, configurable: true });
        globalThis.localStorage = origLocalStorage;
        delete globalThis.__gleanV41SecPost;
    }
});

test("Item 4 [P1]: 标题与路径消毒（拦截 /、\\、%、控制字符、. / .. 与空标题）", async () => {
    assert.equal(sanitizeDocTitleSegment("../..\x00\r\n", "默认标题"), "默认标题");
    assert.equal(sanitizeDocTitleSegment("..", "默认标题"), "默认标题");
    assert.equal(sanitizeDocTitleSegment(".", "默认标题"), "默认标题");
    assert.equal(sanitizeDocTitleSegment("%%%", "默认标题"), "默认标题");
    assert.equal(sanitizeDocTitleSegment("正常/标题%测试\u0007\n行", "默认标题"), "正常 标题 测试 行");
    assert.equal(sanitizeRootPrefix("/../%a/./b\r\n/..", ""), "/a/b");
    assert.equal(sanitizeSafeHttpUrl("javascript:alert(1)"), "");
    assert.equal(sanitizeSafeHttpUrl("https://example.com/path?a=1"), "https://example.com/path?a=1");

    // prepareHighlightExport 对清洗后为空或 ".." 的标题抛出 invalid
    const sampleHighlight = {
        id: "20261201110000-hl00001",
        rootId: "20261201110000-doc0001",
        text: "摘要句子",
        markdown: "> 摘要句子",
        title: "原文",
        box: "nb-1",
        hpath: "/目录/原文",
        site: "example.com",
        tags: [],
        aiTags: [],
        url: "https://example.com",
        source: { content: "摘要句子", markdown: "> 摘要句子", type: "b", highlight: "yellow" },
    };
    globalThis.__gleanV41SecPost = async (route, body) => {
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes("FROM blocks WHERE id IN")) {
                return { code: 0, data: [{ id: sampleHighlight.id, content: "摘要句子", markdown: "> 摘要句子", type: "b", root_id: sampleHighlight.rootId, box: "nb-1", ial: '{: custom-clip-highlight="yellow"}' }] };
            }
            return { code: 0, data: [{ id: sampleHighlight.rootId, content: "原文", hpath: "/目录/原文", box: "nb-1", updated: "20261201" }] };
        }
        if (route === "/api/attr/batchGetBlockAttrs") {
            return { code: 0, data: { [sampleHighlight.rootId]: { "custom-clip-status": "reading", "custom-clip-url": "https://example.com", "custom-clip-site": "example.com" } } };
        }
        return { code: 0, data: null };
    };
    try {
        await assert.rejects(
            () => prepareHighlightExport([sampleHighlight], [sampleHighlight.id], { title: "../..%%%", original: "o", source: "s" }),
            { reason: "invalid" },
        );

        let outlinePath = "";
        globalThis.__gleanV41SecPost = async (route, body) => {
            if (route === "/api/query/sql") return { code: 0, data: [{ id: sampleHighlight.rootId, box: "nb-1", hpath: "/../%父目录%/原文" }] };
            if (route === "/api/filetree/createDocWithMd") {
                outlinePath = body.path;
                return { code: 0, data: "20261201110001-out0001" };
            }
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
            if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
            return { code: 0, data: null };
        };
        const outRes = await exportHighlightOutlineAsDoc(makePlugin(), {
            docId: sampleHighlight.rootId,
            docTitle: "../..%%%\r\n",
            totalHighlights: 1,
            sections: [{ highlights: [sampleHighlight] }],
        });
        assert.equal(outRes.ok, true);
        assert.match(outlinePath, /^\/父目录\/\[划线大纲\] 阅读大纲 \d{14}-[0-9a-z]{7}$/);

        // saveFormattingDraft 消毒标题与父路径
        let fmtPath = "";
        globalThis.__gleanV41SecPost = async (route, body) => {
            if (route === "/api/query/sql") return { code: 0, data: [{ id: sampleHighlight.rootId, content: "../..%%%", hpath: "/../%父目录%/原文", box: "nb-1", updated: "20261201" }] };
            if (route === "/api/attr/getBlockAttrs") return { code: 0, data: { "custom-clip-status": "reading" } };
            if (route === "/api/export/exportMdContent") return { code: 0, data: { hPath: "/../%父目录%/原文", content: "第一段正文内容" } };
            if (route === "/api/filetree/createDocWithMd") {
                fmtPath = body.path;
                return { code: 0, data: "20261201110002-fmt0001" };
            }
            if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
            return { code: 0, data: null };
        };
        const fmtSession = await loadFormattingSession(sampleHighlight.rootId);
        const fmtRes = await saveFormattingDraft(makePlugin(), fmtSession, [], { suffix: "%%%", original: "原文", source: "来源" });
        assert.equal(fmtRes.ok, true);
        assert.ok(!fmtPath.includes("..") && !fmtPath.includes("%"));
    } finally {
        delete globalThis.__gleanV41SecPost;
    }
});

test("Item 5 [P1]: 受控区写回读失败 fail-closed 与 Markdown/IAL/URL 转义", async () => {
    // 5a. meta-callout-service: getBlockAttrs 失败 fail-closed，严禁以 {} 抹除标签或覆写卡片
    let metaUpdates = 0;
    globalThis.__gleanV41SecPost = async (route, body) => {
        if (route === "/api/query/sql") return { code: 0, data: [{ id: "20261201120000-doc0001", content: "标题", hpath: "/标题", box: "nb-1", updated: "20261201" }] };
        if (route === "/api/attr/getBlockAttrs") {
            if (body.id === "20261201120000-doc0001") return { code: 1, msg: "attr read failed" };
            return { code: 0, data: {} };
        }
        if (route === "/api/block/updateBlock") {
            metaUpdates += 1;
            return { code: 0, data: [] };
        }
        return { code: 0, data: null };
    };
    try {
        const metaRes = await syncMetaCalloutToDocument(makePlugin(), "20261201120000-doc0001");
        assert.equal(metaRes.ok, false);
        assert.equal(metaUpdates, 0);

        // 5b. highlights.ts: getBlockKramdown 失败 fail-closed，严禁回退 item.markdown 覆写；多行 memo 不逃逸 > 引述
        let quoteUpdateCount = 0;
        globalThis.__gleanV41SecPost = async (route) => {
            if (route === "/api/block/getBlockKramdown") return { code: 1, msg: "kramdown read failed" };
            if (route === "/api/block/updateBlock") {
                quoteUpdateCount += 1;
                return { code: 0, data: [] };
            }
            return { code: 0, data: null };
        };
        const hlItem = {
            id: "20261201120001-hl00001",
            rootId: "20261201120000-doc0001",
            text: "旧纯文本",
            markdown: "> 旧缓存",
            title: "标题",
            box: "nb-1",
            hpath: "/标题",
            site: "",
            tags: [],
            aiTags: [],
            url: "",
            source: { content: "旧纯文本", markdown: "> 旧缓存", type: "b", highlight: "yellow" },
        };
        await assert.rejects(() => updateHighlightMemo(hlItem, "新批注"));
        assert.equal(quoteUpdateCount, 0);
        await assert.rejects(() => getBlockKramdown(hlItem.id));

        let savedQuoteMd = "";
        globalThis.__gleanV41SecPost = async (route, body) => {
            if (route === "/api/block/getBlockKramdown") return { code: 0, data: { kramdown: "> 手修 **富文本** 原文" } };
            if (route === "/api/block/updateBlock") {
                savedQuoteMd = body.data;
                return { code: 0, data: [] };
            }
            if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
            return { code: 0, data: null };
        };
        await updateHighlightMemo(hlItem, "第一行批注\n第二行{: custom-evil=\"1\"}逃逸测试");
        assert.ok(savedQuoteMd.includes("> 手修 **富文本** 原文"));
        assert.ok(savedQuoteMd.includes("> 💡 第一行批注\n> 第二行逃逸测试"));
        assert.ok(!savedQuoteMd.includes("{: custom-evil"));

        // 5c. domain 转义：URL 协议白名单 + IAL/Markdown 转义
        const calloutMd = buildMetaCalloutMarkdown({
            id: "20261201120000-doc0001",
            url: "javascript:alert(1)",
            tags: ["正常", "evil\n{: id=\"x\" }"],
            summary: "第一行\n{: custom-x=\"1\" }\n*斜体*",
        });
        assert.ok(!calloutMd.includes("javascript:"));
        assert.ok(!calloutMd.includes('\n{: custom-x="1" }'));

        const outlineMd = renderStructuredOutlineMarkdown({
            docId: "20261201120000-doc0001",
            docTitle: "标题\n{: id=\"x\" }",
            site: "bad[site](x)",
            url: "javascript:alert(2)",
            totalHighlights: 1,
            sections: [{
                heading: { id: "h1", text: "节标题\n{: custom-h=\"1\" }", level: 2 },
                highlights: [{ ...hlItem, text: "正文 {: custom-x=\"1\" }" }],
            }],
        });
        assert.ok(!outlineMd.includes("javascript:"));
        assert.ok(!outlineMd.includes("\n{: id="));
        assert.ok(outlineMd.includes("\\{: custom-x="));

        const sliceMd = formatSliceMarkdown({
            index: 1,
            title: "切片\n{: custom-s=\"1\" }",
            startBlockId: "20261201120002-blk0001",
            sectionIds: [],
            sectionTitles: ["小节\n{: custom-t=\"1\" }"],
            estimatedWords: 100,
            estimatedMinutes: 1,
        }, "文章\n{: custom-a=\"1\" }", "20261201120000-doc0001", "javascript:alert(3)");
        assert.ok(!sliceMd.includes("javascript:"));
        assert.ok(!sliceMd.includes("\n{: custom-"));

        const mindmapMd = buildOutlineMindmapMarkdown("导图\n{: custom-m=\"1\" }", "20261201120000-doc0001", [
            { id: "blk-1", title: "节点\n{: custom-n=\"1\" }", level: 1, depth: 1, count: 1 },
        ]);
        assert.ok(!mindmapMd.includes("\n{: custom-m="));
        assert.ok(!mindmapMd.includes("\n{: custom-n="));

        const ghostMd = formatGhostreaderCalloutMarkdown({
            action: "explain",
            actionLabel: "解释",
            sourceText: "原句\n{: custom-g=\"1\" }",
            sourceBlockId: "20261201120002-blk0001",
            answer: "解释内容 [点击](javascript:alert(4))\n{: custom-a=\"1\" }",
            timestamp: "2026-12-01T00:00:00Z",
            status: "ready",
        });
        assert.ok(!ghostMd.includes("javascript:"));
        assert.ok(!ghostMd.includes("\n{: custom-"));
        assert.ok(ghostMd.includes("> \\{: custom-a=\"1\" }"));
    } finally {
        delete globalThis.__gleanV41SecPost;
    }
});

test("Item 6 [P1]: chunk-loader 运行时白名单、同源 baseCandidates 约束与拒绝未验证预置 __lvChunks", async () => {
    const prevWin = globalThis.window;
    globalThis.window = {
        location: {
            protocol: "https:",
            origin: "https://siyuan.local",
            href: "https://siyuan.local/stage/build/app/",
            pathname: "/stage/build/app/",
        },
        __lvChunks: {
            settings: { mount: () => ({ destroy: () => {} }) },
            "siyuan-glean:settings": { mount: () => ({ destroy: () => {} }) },
        },
    };
    try {
        // 1. 拒绝未在白名单的 chunk 名
        await assert.rejects(
            () => loadGleanChunk("../evil"),
            /rejected unapproved chunk/,
        );

        // 2. 拒绝外域/协议相对/目录穿越 baseCandidates
        await assert.rejects(
            () => loadGleanChunk("settings", {
                baseCandidates: ["https://evil.example.com/", "//evil.example.com/", "javascript:alert(1)", "../escape/"],
                scriptInjector: async () => {},
            }),
            /rejected untrusted base candidates/,
        );

        // 3. 即使预置了 window.__lvChunks.settings，未走本 loader 校验前不得直接采信
        await assert.rejects(
            () => loadGleanChunk("settings", {
                baseCandidates: ["/plugins/siyuan-glean/"],
                scriptInjector: async () => {
                    // 脚本未真正重新写入导出
                },
            }),
            /缺少有效注册导出/,
        );
    } finally {
        invalidateGleanChunk("settings");
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
    }
});

test("走查 P1-1: captureUrlToTriage 目标为锁定加密本时 0 次 createDocWithMd + 中文加密本提示", async () => {
    clearEncryptedNotebookCache();
    let createCalls = 0;
    globalThis.__gleanV41SecPost = async (route) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "enc-box", name: "私密本", encrypted: true, state: "Locked", closed: true }] } };
        }
        if (route === "/api/query/sql") return { code: 0, data: [] };
        if (route === "/api/filetree/createDocWithMd") {
            createCalls += 1;
            return { code: 0, data: "20261212000001-doc0001" };
        }
        return { code: 0, data: null };
    };
    try {
        const res = await captureUrlToTriage(
            makePlugin(),
            { ...DEFAULT_SETTINGS, anchorNotebooks: ["enc-box"], rootPath: "/" },
            "https://example.com/enc-locked",
            "锁定加密本",
        );
        assert.equal(res.ok, false);
        assert.equal(res.errorKey, "import.progress.error.encrypted");
        const zh = JSON.parse(readFileSync(new URL("../public/i18n/zh_CN.json", import.meta.url), "utf8"));
        assert.match(zh["import.progress.error.encrypted"], /加密笔记本/);
        assert.match(zh["import.progress.error.encrypted"], /普通笔记本/);
        assert.equal(createCalls, 0, "锁定加密本必须在任何 createDocWithMd 之前 fail-closed");
    } finally {
        clearEncryptedNotebookCache();
        delete globalThis.__gleanV41SecPost;
    }
});

test("走查 P1-1: 普通本通过加密本守卫并继续原有 createDocWithMd 链路", async () => {
    clearEncryptedNotebookCache();
    let createCalls = 0;
    globalThis.__gleanV41SecPost = async (route) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "nb-normal", name: "普通本", closed: false }] } };
        }
        if (route === "/api/query/sql") return { code: 0, data: [] };
        if (route === "/api/filetree/createDocWithMd") {
            createCalls += 1;
            return { code: 0, data: "not-a-block-id" };
        }
        if (route === "/api/filetree/getIDsByHPath") return { code: 0, data: [] };
        return { code: 0, data: null };
    };
    try {
        await assertNotebookWritable("nb-normal");
        const res = await captureUrlToTriage(
            makePlugin(),
            { ...DEFAULT_SETTINGS, anchorNotebooks: ["nb-normal"], rootPath: "/" },
            "https://example.com/normal",
            "普通本",
        );
        assert.equal(createCalls, 1, "普通本必须继续原有 createDocWithMd 链路，不得被加密本守卫误伤");
        assert.notEqual(res.errorKey, "import.progress.error.encrypted");
    } finally {
        clearEncryptedNotebookCache();
        delete globalThis.__gleanV41SecPost;
    }
});

test("走查 P2-1: 收录弹层 footer 允许换行，按钮不再被 overflow-x:hidden 裁切（静态）", () => {
    const dock = readFileSync(new URL("../src/ui/DockPanel.svelte", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../src/index.scss", import.meta.url), "utf8");
    assert.match(styles, /\.glean-gm-modal__foot\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
    assert.match(styles, /\.glean-gm-modal__foot-right\s*\{[\s\S]*?margin-left:\s*auto;/);
    assert.match(dock, /class="glean-gm-modal__foot"[\s\S]{0,1200}capture\.urlSubmit/);
});

test("走查 P2-2: ActionPopover 不再 bind:open 到可能 undefined 的行内状态（props_invalid_value 回归）", () => {
    const dock = readFileSync(new URL("../src/ui/DockPanel.svelte", import.meta.url), "utf8");
    const popover = readFileSync(new URL("../src/ui/ActionPopover.svelte", import.meta.url), "utf8");
    assert.doesNotMatch(dock, /bind:open=\{entryPopoverOpen\[/);
    assert.match(dock, /open=\{entryPopoverOpen\[entry\.id\] \?\? false\}/);
    assert.match(dock, /onOpenChange=\{\(open\) => \{ entryPopoverOpen\[entry\.id\] = open; \}\}/);
    assert.match(popover, /onOpenChange\?: \(open: boolean\) => void;/);
});
