import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerHooks } from "node:module";
import { compile } from "svelte/compiler";
import * as sass from "sass-embedded";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

const apiStub = `
export const getBlockAttrs = (...args) => globalThis.__w2Api.getBlockAttrs(...args);
export const batchGetBlockAttrs = (...args) => globalThis.__w2Api.batchGetBlockAttrs(...args);
export const setBlockAttrs = (...args) => globalThis.__w2Api.setBlockAttrs(...args);
export const querySql = (...args) => globalThis.__w2Api.querySql(...args);
export const exportMdContent = (...args) => globalThis.__w2Api.exportMdContent(...args);
export const kernelPost = (...args) => globalThis.__w2Api.kernelPost(...args);
export const embeddingStat = async () => ({ enabled: false });
export const semanticSearchBlock = async () => [];
export const insertBlockMarkdownAfter = async () => "20261128000001-callout";
export const appendBlock = async () => "20261128000001-callout";
export const prependBlockDom = async () => "20261128000001-callout";
export const insertBlockDomIds = async () => ["20261128000001-card001"];
export const createDocWithMd = async () => "20261128000001-doc0002";
export const newClipRequestId = () => "20261128000001-req0001";
export const registerDocWriteGuard = () => {};
export const newNodeId = () => "20261128000001-node001";
export const listAllNotebookAccess = async () => [];
export const kernelErrorKind = () => "kernel";
export const formatKernelErrorForUser = (e, fb = "操作未完成") => String(e?.message ?? e ?? fb);
`;

const aiApiStub = `
export const chatGPT = async (...args) => globalThis.__w2AiApi.chatGPT(...args);
export const listAIEditorActions = async () => [];
export const saveAIEditorAction = async () => ({});
`;

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "wave2-test:siyuan", shortCircuit: true };
        const parent = context.parentURL ?? "";
        if (specifier.startsWith("../api/client") && (parent.includes("/services/") || parent.includes("/api/"))) {
            return { url: `data:text/javascript,${encodeURIComponent(apiStub)}`, shortCircuit: true };
        }
        if (specifier.startsWith("../api/ai") && !specifier.includes("ai-direct") && parent.includes("/services/")) {
            return { url: `data:text/javascript,${encodeURIComponent(aiApiStub)}`, shortCircuit: true };
        }
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "wave2-test:siyuan") {
            return {
                format: "module",
                source: "export const getFrontend = () => 'desktop'; export const openTab = () => {}; export const openMobileFileById = () => {}; export const showMessage = () => {};",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { ATTR } = await import("../src/domain/schema.ts");
const {
    lvSnapshotVault,
    lvAi,
    setLvEcosystemToggles,
    getLvEcosystemToggles,
    resolveLvAiDestinationLabel,
} = await import("../src/libs/notice.ts");
const { createGleanVaultAdapter, installGleanVaultAdapter } = await import("../src/services/vault-adapter.ts");
const { saveIndex, loadIndex } = await import("../src/services/index-store.ts");
const { saveSettings, DEFAULT_SETTINGS, normalizeSettings } = await import("../src/services/settings.ts");
const { saveUiPrefs } = await import("../src/services/prefs.ts");
const { markHighlightCarded } = await import("../src/services/clip-store.ts");
const { dispatchUnifiedAiChat, resolveGleanAiDestination } = await import("../src/services/ai-gateway.ts");
const { chatCompletionDirect, testDirectChannel } = await import("../src/api/ai-direct.ts");
const { enrichClip } = await import("../src/services/enrich-service.ts");
const { readerSummarize } = await import("../src/services/reader-ai.ts");
const { createFlashcardSession, draftQuestionCard } = await import("../src/services/flashcard-service.ts");
const { executeGhostreader } = await import("../src/services/ghostreader-service.ts");

function createMemoryStorage(): Storage {
    const map = new Map<string, string>();
    return {
        get length() { return map.size; },
        clear() { map.clear(); },
        getItem(k: string) { return map.has(k) ? map.get(k)! : null; },
        key(i: number) { return Array.from(map.keys())[i] ?? null; },
        removeItem(k: string) { map.delete(k); },
        setItem(k: string, v: string) { map.set(String(k), String(v)); },
    };
}

function createPluginHarness() {
    const files = new Map<string, unknown>();
    const attrs = new Map<string, Record<string, string>>();
    const storage = createMemoryStorage();
    let notifyCount = 0;
    let refreshCount = 0;

    (globalThis as Record<string, unknown>).__w2Api = {
        async getBlockAttrs(id: string) { return { ...(attrs.get(id) ?? {}) }; },
        async batchGetBlockAttrs(ids: string[]) {
            return ids.filter((id) => attrs.has(id)).map((id) => ({ id, attrs: { ...(attrs.get(id) ?? {}) } }));
        },
        async setBlockAttrs(id: string, patch: Record<string, string | null>) {
            const cur = { ...(attrs.get(id) ?? {}) };
            for (const [k, v] of Object.entries(patch)) {
                if (v === null) delete cur[k];
                else cur[k] = v;
            }
            attrs.set(id, cur);
        },
        async querySql() { return []; },
        async exportMdContent() { return { hPath: "/test", content: "# 测试文章\n\n这里是一段测试正文内容。" }; },
        async kernelPost() { return {}; },
    };

    (globalThis as Record<string, unknown>).__w2AiApi = {
        async chatGPT() { return "思源内置 AI 返回"; },
    };

    const plugin = {
        loaded: true,
        settings: normalizeSettings(DEFAULT_SETTINGS),
        getSecret: () => "sk-test-secret-1234567890",
        async loadData(name: string) {
            return structuredClone(files.get(name) ?? null);
        },
        async saveData(name: string, val: unknown) {
            files.set(name, structuredClone(val));
        },
        async removeData(name: string) {
            files.delete(name);
        },
        notifyDataChanged() { notifyCount += 1; },
        async refreshUnreadCount() { refreshCount += 1; },
    };

    return {
        plugin,
        files,
        attrs,
        storage,
        get notifyCount() { return notifyCount; },
        get refreshCount() { return refreshCount; },
    };
}

test("Wave2-Vault-1: lvSnapshotVault 注册/空库计数0/完整导出/零明文Key/diff预览/幂等合并/onunload清理", async () => {
    const h = createPluginHarness();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: Storage }).localStorage = h.storage;

    try {
        // 1. 注册并检查空库 countRecords === 0
        const unregister = installGleanVaultAdapter(h.plugin as never, {
            getStorage: () => h.storage,
            queryCardedBlockIds: async () => [],
            queryHighlightIndex: async () => [],
        });
        const registered = lvSnapshotVault.getAdapters().find((a) => a.pluginId === "siyuan-glean");
        assert.ok(registered, "lvSnapshotVault 应已注册 siyuan-glean");
        assert.equal(registered.label, "小驴拾遗");
        assert.equal(registered.schemaVersion, 1);

        const emptySnap = await registered.exportSnapshot();
        assert.equal(registered.countRecords(emptySnap), 0, "空库 countRecords 必须返回 0");

        // 2. 写入真实队列/归档/已制卡/阅读进度/偏好/含敏感凭证噪音的数据
        await saveSettings(h.plugin as never, normalizeSettings({
            anchorNotebooks: ["nb-1"],
            ai: {
                channel: "custom",
                customBaseUrl: "https://api.example.com/v1?api_key=sk-querysecret123456&model=qwen",
                customModel: "qwen-max",
                customSecretName: "glean",
                apiKey: "sk-leakedkey1234567890",
                token: "ghp_leakedtoken1234567890",
                webhookUrl: "https://hooks.example.com/abc",
            } as never,
        }));
        await saveUiPrefs(h.plugin as never, {
            lastView: "library",
            themePalette: "slate",
            savedViews: [{ id: "sv-1", name: "精读视图", layout: "list", filter: { status: "reading" } }],
            tagAliases: [{ id: "ta-1", tag: "tech", alias: "技术" }],
            mobileReaderAppearance: { fontSize: 18, lineHeight: 1.9 },
        });
        await saveIndex(h.plugin as never, {
            version: 1,
            updatedAt: "2026-11-28T05:00:00.000Z",
            clips: {
                "20261128000001-clip001": {
                    id: "20261128000001-clip001", title: "在读长文", hpath: "/g/1", box: "nb-1", status: "reading",
                    url: "https://example.com/1", site: "example.com", tags: ["AI"], src: "manual",
                    time: "20261128000001", doneTime: "", words: 1200, minutes: 4, priority: 1, rating: 5,
                    favorite: true, surfaced: "", summary: "摘要 Bearer should-not-leak-token123", snapshot: "",
                    aiTags: ["llm"], contentType: "fulltext", timeSource: "capture", updated: "20261128010000",
                    readingPosition: { version: 1, blockId: "20261128000001-blk0001", offset: 120, at: "2026-11-28T04:00:00.000Z" },
                },
                "20261128000002-clip002": {
                    id: "20261128000002-clip002", title: "已归档文", hpath: "/g/2", box: "nb-1", status: "archived",
                    url: "https://example.com/2", site: "example.com", tags: [], src: "manual",
                    time: "20261128000002", doneTime: "20261128001000", words: 800, minutes: 3, priority: 3, rating: 0,
                    favorite: false, surfaced: "", summary: "", snapshot: "",
                    aiTags: [], contentType: "fulltext", timeSource: "capture", updated: "20261128010000",
                },
            },
            candidates: {
                "20261128000003-cand003": {
                    id: "20261128000003-cand003", title: "待确认", hpath: "/g/3", box: "nb-1", updated: "20261128010000",
                    url: "https://example.com/3", site: "example.com", tags: [], evidence: ["url"], missing: ["status"],
                },
            },
        });
        h.storage.setItem("glean_pos_20261128000001-clip001", JSON.stringify({
            version: 1, blockId: "20261128000001-blk0002", offset: 240, at: "2026-11-28T05:30:00.000Z",
        }));

        const fullAdapter = createGleanVaultAdapter(h.plugin as never, {
            getStorage: () => h.storage,
            queryCardedBlockIds: async () => ["20261128000001-cardhl1"],
            queryHighlightIndex: async () => [{ id: "20261128000001-cardhl1", rootId: "20261128000001-clip001", carded: true }],
        });
        const snap = await fullAdapter.exportSnapshot();
        const serialized = JSON.stringify(snap);

        // 零明文 Key/Token 检查
        assert.doesNotMatch(serialized, /sk-leakedkey|sk-querysecret|ghp_leakedtoken|Bearer\s+should-not-leak|hooks\.example\.com/);
        assert.equal((snap.settings as { ai: { apiKey?: string; token?: string; webhookUrl?: string } }).ai.apiKey, undefined);
        assert.equal((snap.settings as { ai: { apiKey?: string; token?: string; webhookUrl?: string } }).ai.webhookUrl, undefined);

        // 精确统计: 1 reading + 1 candidate + 1 archived + 1 carded = 4
        assert.equal(fullAdapter.countRecords(snap), 4);

        // 3. 在空库上下文中测试 previewDiff 与幂等 importMerge
        const fresh = createPluginHarness();
        fresh.attrs.set("20261128000001-cardhl1", { [ATTR.gleanHighlight]: "true" });
        const freshAdapter = createGleanVaultAdapter(fresh.plugin as never, {
            getStorage: () => fresh.storage,
            queryCardedBlockIds: async () => [],
            queryHighlightIndex: async () => [],
            batchGetBlockAttrs: async (ids) => ids.filter((id) => fresh.attrs.has(id)).map((id) => ({ id, attrs: fresh.attrs.get(id)! })),
            markHighlightCarded: async (id) => {
                fresh.attrs.set(id, { ...(fresh.attrs.get(id) ?? {}), [ATTR.gleanCarded]: "true" });
            },
        });

        const diff = await freshAdapter.previewDiff(snap);
        assert.equal(diff.currentCount, 0);
        assert.equal(diff.incomingCount, 4);
        assert.match(diff.summary, /当前：待读 0 \/ 已读 0 \/ 已归档 0 \/ 已制卡 0/);
        assert.match(diff.summary, /快照：待读 2 \/ 已读 0 \/ 已归档 1 \/ 已制卡 1/);

        // 连续两次 importMerge 幂等合并
        assert.equal(await freshAdapter.importMerge(snap), true);
        assert.equal(await freshAdapter.importMerge(snap), true);
        assert.ok(fresh.notifyCount >= 2);
        const restoredIdx = await loadIndex(fresh.plugin as never);
        assert.equal(Object.keys(restoredIdx.clips).length, 2);
        assert.equal(Object.keys(restoredIdx.candidates).length, 1);
        assert.equal(fresh.attrs.get("20261128000001-cardhl1")?.[ATTR.gleanCarded], "true");
        assert.ok(fresh.storage.getItem("glean_pos_20261128000001-clip001"));

        // 4. 核心保存触发 scheduleAutoBackup；未变化索引保存不重复写盘/不排备份；onunload 注销清理
        let scheduleCalls = 0;
        const origSchedule = lvSnapshotVault.scheduleAutoBackup;
        lvSnapshotVault.scheduleAutoBackup = (pid?: string) => {
            if (pid === "siyuan-glean") scheduleCalls += 1;
        };
        try {
            await saveSettings(h.plugin as never, normalizeSettings(DEFAULT_SETTINGS));
            await saveUiPrefs(h.plugin as never, { lastView: "highlights" });
            const unchangedIndex = await loadIndex(h.plugin as never);
            const unchangedAt = unchangedIndex.updatedAt;
            const unchangedResult = await saveIndex(h.plugin as never, unchangedIndex);
            assert.equal(unchangedResult.updatedAt, unchangedAt, "未变化索引保存不得刷新 updatedAt");
            const scheduledByWrites = scheduleCalls;
            const changedIndex = await loadIndex(h.plugin as never);
            changedIndex.candidates["20261128000099-cand999"] = {
                id: "20261128000099-cand999", title: "新候选", hpath: "/g/9", box: "nb-1", updated: "20261128010000",
                url: "https://example.com/9", site: "example.com", tags: [], evidence: ["url"], missing: ["status"],
            };
            await saveIndex(h.plugin as never, changedIndex);
            await markHighlightCarded("20261128000001-cardhl1");
            assert.equal(scheduleCalls - scheduledByWrites >= 2, true, "真实索引/高亮写入后应节流调度 lvSnapshotVault.scheduleAutoBackup");
            assert.equal(scheduledByWrites >= 2, true, "设置/偏好真实写入应调度备份");
        } finally {
            lvSnapshotVault.scheduleAutoBackup = origSchedule;
        }

        unregister();
        assert.equal(lvSnapshotVault.getAdapters().some((a) => a.pluginId === "siyuan-glean"), false, "onunload 清理后应注销适配器");
    } finally {
        if (prevStorage === undefined) delete (globalThis as { localStorage?: Storage }).localStorage;
        else (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
});

test("Wave2-Vault-SyncChurn-1: exportSnapshot 无 exportedAt、相同数据稳定序列化、旧快照 exportedAt 容错", async () => {
    const h = createPluginHarness();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: Storage }).localStorage = h.storage;
    try {
        await saveSettings(h.plugin as never, normalizeSettings(DEFAULT_SETTINGS));
        await saveUiPrefs(h.plugin as never, { lastView: "library" });
        await saveIndex(h.plugin as never, {
            version: 1,
            updatedAt: "2026-11-28T05:00:00.000Z",
            clips: {
                "20261128000001-clip001": {
                    id: "20261128000001-clip001", title: "文章", hpath: "/g/1", box: "nb-1", status: "reading",
                    url: "https://example.com/1", site: "example.com", tags: [], src: "manual", time: "20261128000001",
                    doneTime: "", words: 0, minutes: 0, priority: 3, rating: 0, favorite: false, surfaced: "",
                    summary: "", snapshot: "", aiTags: [], contentType: "", timeSource: "", updated: "20261128010000",
                },
            },
            candidates: {
                "20261128000002-cand001": {
                    id: "20261128000002-cand001", title: "候选一", hpath: "/g/2", box: "nb-1", updated: "20261128010000",
                    url: "https://example.com/2", site: "example.com", tags: [], evidence: ["url"], missing: ["status"],
                },
            },
        });
        let carded = ["20261128000009-cardb", "20261128000008-carda"];
        let highlights = [
            { id: "20261128000009-cardb", rootId: "20261128000001-clip001", carded: true },
            { id: "20261128000008-carda", rootId: "20261128000001-clip001", carded: false },
        ];
        const adapter = createGleanVaultAdapter(h.plugin as never, {
            getStorage: () => h.storage,
            queryCardedBlockIds: async () => carded.slice(),
            queryHighlightIndex: async () => highlights.map((item) => ({ ...item })),
        });
        const first = await adapter.exportSnapshot();
        assert.equal(Object.hasOwn(first, "exportedAt"), false, "快照 payload 不应包含易变 exportedAt");
        carded = carded.slice().reverse();
        highlights = highlights.slice().reverse();
        const second = await adapter.exportSnapshot();
        assert.equal(JSON.stringify(first), JSON.stringify(second), "相同数据每次序列化应稳定");
        assert.deepEqual(first.cardedBlockIds, ["20261128000008-carda", "20261128000009-cardb"]);

        const legacy = { ...first, exportedAt: "2026-01-01T00:00:00.000Z" };
        const diff = await adapter.previewDiff(legacy);
        assert.equal(diff.incomingCount, adapter.countRecords(first));
        const fresh = createPluginHarness();
        const freshAdapter = createGleanVaultAdapter(fresh.plugin as never, {
            getStorage: () => fresh.storage,
            queryCardedBlockIds: async () => [],
            queryHighlightIndex: async () => [],
        });
        assert.equal(await freshAdapter.importMerge(legacy), true, "旧快照中的 exportedAt 应被安全忽略");
    } finally {
        if (prevStorage === undefined) delete (globalThis as { localStorage?: Storage }).localStorage;
        else (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
});

test("Wave2-Vault-SyncChurn-2: saveIndex 未变化不改 updatedAt/不写盘/不排备份，变化才写", async () => {
    const h = createPluginHarness();
    let indexSaves = 0;
    const originalSave = h.plugin.saveData.bind(h.plugin);
    h.plugin.saveData = async (name: string, value: unknown) => {
        if (name === "glean-index.json") indexSaves += 1;
        await originalSave(name, value);
    };
    const { registerVaultAutoBackupHook } = await import("../src/services/vault-schedule.ts");
    let backups = 0;
    registerVaultAutoBackupHook(() => { backups += 1; });
    try {
        const initial = await saveIndex(h.plugin as never, {
            version: 1,
            updatedAt: "old",
            clips: {},
            candidates: {
                "20261128000002-cand001": {
                    id: "20261128000002-cand001", title: "候选一", hpath: "/g/2", box: "nb-1", updated: "",
                    url: "", site: "", tags: [], evidence: [], missing: ["status"],
                },
                "20261128000003-cand002": {
                    id: "20261128000003-cand002", title: "候选二", hpath: "/g/3", box: "nb-1", updated: "",
                    url: "", site: "", tags: [], evidence: [], missing: ["status"],
                },
            },
        });
        assert.equal(indexSaves, 1);
        assert.equal(backups, 1);
        const storedUpdatedAt = initial.updatedAt;
        await new Promise((resolve) => setTimeout(resolve, 5));
        const loaded = await loadIndex(h.plugin as never);
        const reordered = {
            version: loaded.version,
            updatedAt: "should-not-bump",
            clips: loaded.clips,
            candidates: Object.fromEntries(Object.entries(loaded.candidates).reverse()),
        };
        const same = await saveIndex(h.plugin as never, reordered);
        assert.equal(indexSaves, 1, "未变化索引不得重复写盘");
        assert.equal(backups, 1, "未变化索引不得排 vault 备份");
        assert.equal(same.updatedAt, storedUpdatedAt, "未变化索引不得改 updatedAt");

        const changed = await saveIndex(h.plugin as never, {
            ...loaded,
            candidates: { ...loaded.candidates, "20261128000004-cand003": { id: "20261128000004-cand003", title: "候选三", hpath: "/g/4", box: "nb-1", updated: "", url: "", site: "", tags: [], evidence: [], missing: ["status"] } },
        });
        assert.equal(indexSaves, 2, "内容变化仍应落盘");
        assert.equal(backups, 2, "内容变化仍应排 vault 备份");
        assert.notEqual(changed.updatedAt, storedUpdatedAt, "变化索引应刷新 updatedAt");
    } finally {
        registerVaultAutoBackupHook(null);
    }
});

test("Wave2-AI-Gate: aiSiyuanOnly=true 与未勾选共享 Key 硬拦截 + resolveLvAiDestinationLabel", async () => {
    const h = createPluginHarness();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    const prevFetch = globalThis.fetch;
    (globalThis as { localStorage?: Storage }).localStorage = h.storage;

    let externalFetchCount = 0;
    globalThis.fetch = (async () => {
        externalFetchCount += 1;
        return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200 });
    }) as typeof fetch;

    const customSettings = normalizeSettings({
        anchorNotebooks: ["nb-1"],
        ai: {
            enrichMode: "manual",
            channel: "custom",
            customBaseUrl: "https://api.siliconflow.cn/v1",
            customModel: "Qwen/Qwen2.5-7B-Instruct",
            customSecretName: "glean",
            questionCardEnabled: true,
        },
    });

    try {
        // 1. resolveLvAiDestinationLabel 正确识别去向
        const customDest = resolveGleanAiDestination(customSettings);
        assert.equal(customDest.kind, "user_custom");
        assert.match(customDest.label, /api\.siliconflow\.cn/);
        assert.equal(resolveLvAiDestinationLabel({ channel: "siyuan", url: "/api/ai/chatGPT" }).kind, "siyuan");

        // 2. 开启 aiSiyuanOnly=true：硬拦截所有外部自配 AI 调用，0 外部 fetch
        h.plugin.settings = customSettings;
        setLvEcosystemToggles({ aiSiyuanOnly: true });
        assert.equal(getLvEcosystemToggles().aiSiyuanOnly, true);

        const directRes = await chatCompletionDirect(h.plugin as never, customSettings, "ping");
        assert.equal(directRes.ok, false);
        assert.equal(directRes.kind, "permission");
        assert.match(directRes.reason ?? "", /仅允许思源本体 AI/);

        const testRes = await testDirectChannel(h.plugin as never, customSettings);
        assert.equal(testRes.ok, false);
        assert.match(testRes.message, /仅允许思源本体 AI/);

        const gwRes = await dispatchUnifiedAiChat(h.plugin as never, customSettings, "摘要");
        assert.equal(gwRes.ok, false);
        assert.equal(gwRes.failure, "permission");
        assert.match(gwRes.policyReason ?? "", /仅允许思源本体 AI/);

        const enrichRes = await enrichClip(h.plugin as never, "20261128000001-doc0001", customSettings);
        assert.equal(enrichRes.ok, false);
        assert.equal(enrichRes.skipped, "permission");
        assert.match(enrichRes.policyReason ?? "", /仅允许思源本体 AI/);

        const readerRes = await readerSummarize(h.plugin as never, "20261128000001-doc0001", customSettings);
        assert.equal(readerRes.ok, false);
        assert.equal(readerRes.skipped, "permission");
        assert.match(readerRes.policyReason ?? "", /仅允许思源本体 AI/);

        const fcSession = createFlashcardSession({ docId: "", blockId: "", title: "文章", quote: "测试引用文本内容" });
        const fcRes = await draftQuestionCard(h.plugin as never, fcSession, customSettings);
        assert.equal(fcRes.ok, false);
        assert.equal(fcRes.reason, "permission");
        assert.match(fcRes.policyReason ?? "", /仅允许思源本体 AI/);

        const ghostRes = await executeGhostreader("explain", "选中文本", undefined, "文章标题", undefined, undefined, {
            plugin: h.plugin as never,
            settings: customSettings,
        });
        assert.equal(ghostRes.status, "failed");
        assert.equal(ghostRes.skipped, "permission");
        assert.match(ghostRes.error ?? "", /仅允许思源本体 AI/);

        assert.equal(externalFetchCount, 0, "aiSiyuanOnly=true 时绝不能发出任何外部 fetch 请求");

        // 3. 关闭 aiSiyuanOnly，但取消勾选 siyuan-glean 共享 Key 授权：走生态共享网关时硬拦截并给清晰说明
        setLvEcosystemToggles({
            aiSiyuanOnly: false,
            aiSharedKeyAllowedPlugins: { "siyuan-glean": false },
        });
        lvAi.setConfig({ endpoint: "https://api.deepseek.com/v1", model: "deepseek-chat", apiKey: "sk-shared-1234567890" });
        const siyuanSettings = normalizeSettings({ anchorNotebooks: ["nb-1"], ai: { enrichMode: "manual", channel: "siyuan" } });
        h.plugin.settings = siyuanSettings;
        const sharedBlocked = await dispatchUnifiedAiChat(h.plugin as never, siyuanSettings, "摘要");
        assert.equal(sharedBlocked.ok, false);
        assert.equal(sharedBlocked.failure, "permission");
        assert.match(sharedBlocked.policyReason ?? "", /未在生态 AI 授权中勾选共享密钥权限/);
        assert.equal(externalFetchCount, 0, "未授权共享 Key 时绝不能发出任何外部 fetch 请求");
    } finally {
        setLvEcosystemToggles({ aiSiyuanOnly: false, aiSharedKeyAllowedPlugins: { "siyuan-glean": true } });
        globalThis.fetch = prevFetch;
        if (prevStorage === undefined) delete (globalThis as { localStorage?: Storage }).localStorage;
        else (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
});

test("Wave2-UX-Static: 容灾设置按钮 / Aa恢复默认 / 5s撤销 / >40篇默认前5篇 / IME与样式红线", async () => {
    const settingsSrc = read("src/ui/SettingsView.svelte");
    const mobileBarSrc = read("src/ui/MobileReadingBar.svelte");
    const highlightSrc = read("src/ui/HighlightView.svelte");
    const dockSrc = read("src/ui/DockPanel.svelte");
    const unregisterSrc = read("src/ui/UnregisterDialog.svelte");
    const readerSrc = read("src/ui/ReaderTab.svelte");
    const workbenchPreviewSrc = read("src/ui/WorkbenchPreview.svelte");
    const migrateSrc = read("src/ui/MigrateDialog.svelte");
    const readmeZh = read("README.md");
    const readmeEn = read("README.en-US.md");

    // 1. SettingsView 容灾中心与恢复向导入口 + AI 去向提示
    assert.match(settingsSrc, /lvSnapshotVault\.runBackupNow\("siyuan-glean"\)/);
    assert.match(settingsSrc, /lvSnapshotVault\.openRestoreWizardDialog\(\)/);
    assert.match(settingsSrc, /resolveLvAiDestinationLabel/);
    assert.match(settingsSrc, /settings\.aiSiyuanOnlyNotice/);

    // 2. MobileReadingBar Aa 一键恢复默认 + 滚动防抖持久化
    assert.match(mobileBarSrc, /resetAppearance/);
    assert.match(mobileBarSrc, /mobile\.readingBar\.resetDefault/);
    assert.match(mobileBarSrc, /persistLocalReadingPosition/);

    // 3. HighlightView >40 篇文章默认仅展开前 5 篇
    assert.match(highlightSrc, /LARGE_ARTICLE_GROUP_THRESHOLD\s*=\s*40/);
    assert.match(highlightSrc, /DEFAULT_EXPANDED_GROUP_LIMIT\s*=\s*5/);
    assert.match(highlightSrc, /index < DEFAULT_EXPANDED_GROUP_LIMIT/);

    // 4. 键盘分拣 / 批量状态 / 安全移出 5 秒可撤销轻提示
    assert.match(dockSrc, /lvNotify\.undo\(\{/);
    assert.match(dockSrc, /library\.triageUndoPrompt/);
    assert.match(dockSrc, /library\.undoBatchDone/);
    assert.match(unregisterSrc, /lvNotify\.undo\(\{/);
    assert.match(unregisterSrc, /unregister\.undone/);

    // 5. IME 组合态保护（ReaderTab / DockPanel / WorkbenchPreview / MigrateDialog）
    const onReaderKeyMatch = readerSrc.slice(readerSrc.indexOf("function onReaderKey"), readerSrc.indexOf("function onReaderKey") + 220);
    assert.match(onReaderKeyMatch, /event\.isComposing \|\| event\.keyCode === 229/);
    assert.match(workbenchPreviewSrc, /event\.isComposing \|\| event\.keyCode === 229/);
    assert.match(migrateSrc, /event\.isComposing \|\| event\.keyCode === 229/);

    // 6. README 与容灾/AI 隐私实际行为对齐
    assert.match(readmeZh, /\/data\/storage\/petal\/xiaolv-suite\/vault\/devices\//);
    assert.match(readmeZh, /仅允许思源本体 AI/);
    assert.match(readmeEn, /\/data\/storage\/petal\/xiaolv-suite\/vault\/devices\//);

    // 7. Svelte 5 编译与 CSS 零 :has( / 零 blur>=15px / 零裸 :root
    for (const [name, src] of [
        ["SettingsView.svelte", settingsSrc],
        ["MobileReadingBar.svelte", mobileBarSrc],
        ["HighlightView.svelte", highlightSrc],
        ["DockPanel.svelte", dockSrc],
        ["UnregisterDialog.svelte", unregisterSrc],
        ["ReaderTab.svelte", readerSrc],
        ["WorkbenchPreview.svelte", workbenchPreviewSrc],
        ["MigrateDialog.svelte", migrateSrc],
    ] as const) {
        const compiled = compile(src, { filename: name, generate: "client" });
        assert.ok(compiled.js.code.length > 0, `${name} 应通过 Svelte 5 编译`);
    }

    const compiledCss = (await sass.compileAsync(resolve(root, "src/index.scss"), {
        loadPaths: [resolve(root, "src/styles")],
        style: "compressed",
    })).css;
    assert.equal((compiledCss.match(/:has\(/g) ?? []).length, 0);
    assert.equal(/(?:^|[},])\s*:root\b/.test(compiledCss), false);
    for (const m of compiledCss.matchAll(/blur\((\d+(?:\.\d+)?)px\)/g)) {
        assert.ok(Number(m[1]) < 15, `Found blur >= 15px: ${m[0]}`);
    }
});
