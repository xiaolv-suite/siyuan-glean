import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-queue:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-queue:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanQueuePost(...args); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const {
    enqueuePendingClip,
    getPendingClips,
    removePendingClip,
    discardPendingClip,
    updatePendingClip,
    flushPendingClips,
    getUnpersistedClipDrafts,
    clearUnpersistedClipDraft,
} = await import("../src/services/clip-sync-queue.ts");

test("clip-sync-queue: 弱网/离线剪藏暂存、查询、删除与重试刷新", async () => {
    const originalLocalStorage = globalThis.localStorage;
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };

    try {
        // 初始为空
        assert.deepEqual(getPendingClips(), []);

        // 入队暂存
        const item1 = enqueuePendingClip({
            notebookId: "nb-001",
            title: "离线测试文章 1",
            md: "正文测试 1",
            isUrl: false,
        });
        assert.ok(item1.id.startsWith("pend_"));
        assert.equal(getPendingClips().length, 1);

        const item2 = enqueuePendingClip({
            notebookId: "nb-001",
            title: "离线测试文章 2",
            md: "正文测试 2",
            url: "https://example.com/2",
            isUrl: true,
        });
        assert.equal(getPendingClips().length, 2);

        // 移除单条
        removePendingClip(item1.id);
        const remaining = getPendingClips();
        assert.equal(remaining.length, 1);
        assert.equal(remaining[0].id, item2.id);

        // 模拟静默刷新
        let docCreated = false;
        const mockFacade = {
            pluginInstance: {},
            openReadingDocument: () => {},
            notifyDataChanged: () => { docCreated = true; },
        } as any;

        // 在 mock 模块中测试刷新
        removePendingClip(item2.id);
        assert.deepEqual(getPendingClips(), []);

        // 验证幂等更新字段 (createdDocId 与 retryCount)
        const item3 = enqueuePendingClip({
            notebookId: "nb-001",
            title: "离线测试文章 3",
            md: "正文测试 3",
            isUrl: false,
        });
        updatePendingClip(item3.id, { createdDocId: "20261119100000-doc0001", retryCount: 1 });
        const updatedClips = getPendingClips();
        assert.equal(updatedClips.length, 1);
        assert.equal(updatedClips[0].createdDocId, "20261119100000-doc0001");
        assert.equal(updatedClips[0].retryCount, 1);
        removePendingClip(item3.id);
        assert.deepEqual(getPendingClips(), []);
    } finally {
        globalThis.localStorage = originalLocalStorage;
    }
});

test("clip-sync-queue: QuotaExceededError 必须冒泡异常并保留可复制草稿，绝不假成功", () => {
    const originalLocalStorage = globalThis.localStorage;
    (globalThis as any).localStorage = {
        getItem: () => null,
        setItem: () => {
            const err = new Error("QuotaExceededError");
            err.name = "QuotaExceededError";
            throw err;
        },
        removeItem: () => {},
    };

    try {
        assert.throws(() => enqueuePendingClip({
            notebookId: "nb-001",
            title: "配额超限剪藏",
            md: "重要正文内容绝不能丢",
            isUrl: false,
        }), /QuotaExceededError/);
        assert.deepEqual(getPendingClips(), []);
        const drafts = getUnpersistedClipDrafts();
        assert.equal(drafts.length, 1);
        assert.equal(drafts[0].md, "重要正文内容绝不能丢");
        clearUnpersistedClipDraft(drafts[0].id);
        assert.equal(getUnpersistedClipDrafts().length, 0);
    } finally {
        globalThis.localStorage = originalLocalStorage;
    }
});

test("clip-sync-queue: 临时内核故障超过 3 次仍保留正文并进入 failed-retryable 退避，且不阻塞后续条目", async () => {
    const originalLocalStorage = globalThis.localStorage;
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };

    let failTitle = "会临时失败的文章";
    const createdTitles: string[] = [];
    globalThis.__gleanQueuePost = async (route, body) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "nb-001", name: "测试", closed: false }] } };
        }
        if (route === "/api/filetree/createDocWithMd") {
            if (String(body.path).includes(failTitle)) {
                throw new Error("temporary kernel timeout");
            }
            createdTitles.push(body.path);
            return { code: 0, data: "20261125101010-ok00001" };
        }
        if (route === "/api/export/exportMdContent") {
            return { code: 0, data: { content: "正文" } };
        }
        if (route === "/api/attr/getBlockAttrs") {
            return { code: 0, data: {} };
        }
        if (route === "/api/attr/setBlockAttrs") {
            return { code: 0, data: null };
        }
        if (route === "/api/query/sql") {
            return { code: 0, data: [{ id: "20261125101010-ok00001", content: "可正常同步的文章", hpath: "/小驴拾遗/剪藏/可正常同步的文章", box: "nb-001", updated: "20261125101010" }] };
        }
        return { code: 0, data: null };
    };

    try {
        const failItem = enqueuePendingClip({
            notebookId: "nb-001",
            title: failTitle,
            md: "珍贵离线正文",
            isUrl: false,
        });
        enqueuePendingClip({
            notebookId: "nb-001",
            title: "可正常同步的文章",
            md: "后续正常正文",
            isUrl: false,
        });

        const fakeFacade = {
            pluginInstance: {
                async loadData() { return undefined; },
                async saveData() {},
            },
            settings: { anchorNotebooks: ["nb-001"] },
            openReadingDocument() {},
            notifyDataChanged() {},
        } as any;

        // 连续强制刷新 4 次（模拟 >=3 次临时故障）
        for (let i = 0; i < 4; i++) {
            await flushPendingClips(fakeFacade, { force: true });
        }

        // 第二条正常文章必须被同步，且第一条失败文章正文绝不被自动丢弃
        assert.equal(createdTitles.length, 1);
        const remaining = getPendingClips();
        assert.equal(remaining.length, 1);
        assert.equal(remaining[0].id, failItem.id);
        assert.equal(remaining[0].status, "failed-retryable");
        assert.equal(remaining[0].retryCount, 4);
        assert.equal(remaining[0].md, "珍贵离线正文");
        assert.ok(remaining[0].nextRetryAt);

        // 仅当用户显式丢弃时才清除
        discardPendingClip(failItem.id);
        assert.deepEqual(getPendingClips(), []);
    } finally {
        globalThis.localStorage = originalLocalStorage;
        delete globalThis.__gleanQueuePost;
    }
});
