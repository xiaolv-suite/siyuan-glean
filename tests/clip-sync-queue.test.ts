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
    restorePendingClip,
    updatePendingClip,
    flushPendingClips,
    exportPendingReviewMarkdown,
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

test("clip-sync-queue: 待核查队列可集中导出 Markdown（含标题/原因/候选/原正文）", () => {
    const originalLocalStorage = globalThis.localStorage;
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };
    try {
        const item = enqueuePendingClip({
            notebookId: "nb-001",
            title: "付费墙短文",
            md: "用户粘贴的完整正文",
            url: "https://example.com/paywall",
            isUrl: true,
        });
        updatePendingClip(item.id, {
            status: "needs-review",
            reviewReason: "create-unconfirmed",
            lastError: "建文超时",
            reviewCandidates: [{ id: "20261119100000-doc0001", title: "旧文", hpath: "/剪藏/旧文" }],
        });
        const exported = exportPendingReviewMarkdown();
        assert.match(exported, /# 小驴拾遗 · 待核查剪藏队列/);
        assert.match(exported, /付费墙短文/);
        assert.match(exported, /用户粘贴的完整正文/);
        assert.match(exported, /旧文/);
        assert.match(exported, /create-unconfirmed/);
        removePendingClip(item.id);
        assert.match(exportPendingReviewMarkdown(), /没有待核查/);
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
    const createdMarkdown = new Map<string, string>();
    globalThis.__gleanQueuePost = async (route, body) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "nb-001", name: "测试", closed: false }] } };
        }
        if (route === "/api/filetree/getIDsByHPath") {
            return { code: 0, data: String(body.path).includes(failTitle) ? [] : [] };
        }
        if (route === "/api/filetree/createDocWithMd") {
            if (String(body.path).includes(failTitle)) {
                throw new Error("temporary kernel timeout");
            }
            const id = body.id || "20261125101010-ok00001";
            createdTitles.push(body.path);
            createdMarkdown.set(id, String(body.markdown ?? ""));
            return { code: 0, data: id };
        }
        if (route === "/api/export/exportMdContent") {
            return { code: 0, data: { content: createdMarkdown.get(body.id) ?? "正文" } };
        }
        if (route === "/api/attr/getBlockAttrs") {
            return { code: 0, data: {} };
        }
        if (route === "/api/attr/setBlockAttrs") {
            return { code: 0, data: null };
        }
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes(failTitle)) return { code: 0, data: [] };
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

test("P2-R9-GLEAN: 冲洗期间点立即重试排队不丢，且 URL 冲突时清理未标记空文档", async () => {
    const originalLocalStorage = globalThis.localStorage;
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };

    const existingDocId = "20261125120000-exist01";
    const tempConflictDocId = "20261125120001-temp001";
    const removedDocs: Array<{ id: string; via: string }> = [];
    let createdTempId = "";
    let createdTempPath = "";
    let attemptCount = 0;
    let releaseFirstAttempt!: () => void;
    const firstAttemptEntered = new Promise<void>((resolve) => {
        globalThis.__gleanQueuePost = async (route, body) => {
            if (route === "/api/notebook/lsNotebooks") {
                return { code: 0, data: { notebooks: [{ id: "nb-001", name: "测试", closed: false }] } };
            }
            if (route === "/api/filetree/getIDsByHPath") {
                const path = String(body.path ?? "");
                return { code: 0, data: path === createdTempPath && createdTempId ? [createdTempId] : [] };
            }
            if (route === "/api/filetree/createDocWithMd") {
                attemptCount += 1;
                if (attemptCount === 1) {
                    resolve();
                    await new Promise<void>((r) => { releaseFirstAttempt = r; });
                    throw new Error("first pass timeout");
                }
                createdTempId = typeof body.id === "string" ? body.id : tempConflictDocId;
                createdTempPath = String(body.path ?? "");
                return { code: 0, data: createdTempId };
            }
            if (route === "/api/export/exportMdContent") {
                return { code: 0, data: { content: "[来源](https://dup.example.com/a)" } };
            }
            if (route === "/api/attr/getBlockAttrs") {
                return { code: 0, data: {} };
            }
            if (route === "/api/attr/batchGetBlockAttrs") {
                return { code: 0, data: { [existingDocId]: { "custom-clip-status": "later", "custom-clip-url": "https://dup.example.com/a" } } };
            }
            if (route === "/api/query/sql") {
                const stmt = String(body?.stmt ?? "");
                if (createdTempId && stmt.includes(createdTempId)) {
                    return { code: 0, data: [{ box: "nb-001", path: createdTempPath }] };
                }
                if (stmt.includes("hpath =") && stmt.includes("重复链接文章")) {
                    return {
                        code: 0,
                        data: createdTempId
                            ? [{ id: createdTempId, content: "重复链接文章", hpath: createdTempPath, box: "nb-001", updated: "20261125120001" }]
                            : [],
                    };
                }
                return { code: 0, data: [{ id: existingDocId, content: "已存在文章", hpath: "/剪藏/已存在文章", box: "nb-001", updated: "20261125120000" }] };
            }
            if (route === "/api/filetree/removeDocByID") {
                removedDocs.push({ id: String(body.id), via: "removeDocByID" });
                return { code: 0, data: null };
            }
            if (route === "/api/filetree/removeDoc") {
                removedDocs.push({ id: String(body.path), via: "removeDoc" });
                return { code: 0, data: null };
            }
            return { code: 0, data: null };
        };
    });

    try {
        const item = enqueuePendingClip({
            notebookId: "nb-001",
            title: "重复链接文章",
            md: "[来源](https://dup.example.com/a)",
            url: "https://dup.example.com/a",
            isUrl: true,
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

        const firstFlush = flushPendingClips(fakeFacade);
        await firstAttemptEntered;
        // 在第一轮冲洗尚未结束时触发 force 立即重试：必须排队在第一轮之后补跑，不能丢单
        const queuedRetry = flushPendingClips(fakeFacade, { force: true });
        releaseFirstAttempt();

        await Promise.all([firstFlush, queuedRetry]);
        assert.equal(attemptCount, 2, "冲洗期间触发的立即重试必须接续执行第二轮");
        assert.equal(getPendingClips().length, 0, "URL 冲突项已处理并出队");
        assert.deepEqual(removedDocs, [{ id: item.requestId, via: "removeDocByID" }], "URL 冲突时只按本次凭证 ID 清理未标记空文档");
    } finally {
        globalThis.localStorage = originalLocalStorage;
        delete globalThis.__gleanQueuePost;
    }
});

test("GL-03 flushPendingClips：循环中途 isLoaded=false 即停，不继续建文，余项保留可续跑", async () => {
    const originalLocalStorage = globalThis.localStorage;
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };
    let loaded = true;
    let createCount = 0;
    const createdIds: string[] = [];
    const createdMarkdown = new Map<string, string>();
    globalThis.__gleanQueuePost = async (route, body) => {
        if (route === "/api/notebook/lsNotebooks") return { code: 0, data: { notebooks: [{ id: "nb-001", name: "测试", closed: false }] } };
        if (route === "/api/filetree/getIDsByHPath") return { code: 0, data: [] };
        if (route === "/api/filetree/createDocWithMd") {
            createCount += 1;
            const id = body.id || `20261125101010-ok0000${createCount}`;
            createdIds.push(id);
            createdMarkdown.set(id, String(body.markdown ?? ""));
            if (createCount === 1) loaded = false; // 第一篇建文后模拟插件卸载
            return { code: 0, data: id };
        }
        if (route === "/api/export/exportMdContent") return { code: 0, data: { content: createdMarkdown.get(body.id) ?? "正文" } };
        if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
        if (route === "/api/attr/batchGetBlockAttrs") return { code: 0, data: {} };
        if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
        if (route === "/api/query/sql") return { code: 0, data: [] };
        return { code: 0, data: null };
    };
    try {
        enqueuePendingClip({ notebookId: "nb-001", title: "卸载前第一篇", md: "正文一", isUrl: false });
        enqueuePendingClip({ notebookId: "nb-001", title: "卸载后第二篇", md: "正文二", isUrl: false });
        const fakeFacade = {
            pluginInstance: { async loadData() { return undefined; }, async saveData() {} },
            settings: { anchorNotebooks: ["nb-001"] },
            openReadingDocument() {},
            notifyDataChanged() {},
        } as any;

        const first = await flushPendingClips(fakeFacade, { force: true, isLoaded: () => loaded });
        assert.equal(first, 1, "卸载后只同步已处理的上一篇");
        assert.equal(createCount, 1, "isLoaded=false 后必须停止，不得为第二篇建文");
        const remaining = getPendingClips();
        assert.equal(remaining.length, 1, "未处理项必须保留在队列中");
        assert.equal(remaining[0].title, "卸载后第二篇");

        loaded = true;
        const second = await flushPendingClips(fakeFacade, { force: true, isLoaded: () => loaded });
        assert.equal(second, 1, "重新加载后续跑处理剩余项");
        assert.equal(createCount, 2, "续跑只为剩余项建文一次，不重复处理已同步项");
        assert.equal(new Set(createdIds).size, 2);
        assert.equal(getPendingClips().length, 0);
    } finally {
        globalThis.localStorage = originalLocalStorage;
        delete globalThis.__gleanQueuePost;
    }
});

test("GL-UX-10: discard + restorePendingClip 恢复撤回条目且字段完整", () => {
    const originalLocalStorage = globalThis.localStorage;
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };
    try {
        const first = enqueuePendingClip({ notebookId: "nb-001", title: "待确认一", md: "正文一", isUrl: false });
        updatePendingClip(first.id, { status: "needs-review", reviewReason: "legacy-no-credential" });
        const second = enqueuePendingClip({ notebookId: "nb-001", title: "待确认二", md: "正文二", isUrl: false });
        updatePendingClip(second.id, { status: "needs-review" });
        const snapshot = getPendingClips().find((item: any) => item.id === first.id);
        assert.ok(snapshot);
        discardPendingClip(first.id);
        assert.equal(getPendingClips().some((item: any) => item.id === first.id), false);
        assert.equal(restorePendingClip(snapshot), true);
        const restored = getPendingClips().find((item: any) => item.id === first.id);
        assert.ok(restored, "restorePendingClip 应恢复被移除的条目");
        assert.equal(restored.title, "待确认一");
        assert.equal(restored.md, "正文一");
        assert.equal(restored.status, "needs-review");
        assert.deepEqual(restored.reviewReason, "legacy-no-credential");
        assert.ok(getPendingClips().some((item: any) => item.id === second.id), "不得影响其它队列条目");
    } finally {
        globalThis.localStorage = originalLocalStorage;
    }
});
