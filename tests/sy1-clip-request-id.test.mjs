/**
 * SY1 回归：拾遗建文超时只认本次凭证，同名旧文零写入/零删除。
 * 真实源码 + 内存假内核（node --test），覆盖手动入口、队列重试与三条自动触发路径。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "sy1-hotfix:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "sy1-hotfix:siyuan") {
            return {
                format: "module",
                source: `
                    export const fetchSyncPost = (route, body) => globalThis.__sy1Kernel(route, body);
                    export const fetchPost = (route, body, ok, headers, fail) => {
                        try { ok(globalThis.__sy1Kernel(route, body)); } catch (e) { fail?.(e); }
                    };
                    export const getFrontend = () => "desktop";
                    export const getActiveEditor = () => null;
                    export const getAllEditor = () => [];
                    export const Dialog = class {};
                    export const showMessage = () => {};
                    export const openTab = () => {};
                `,
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const {
    enqueuePendingClip,
    getPendingClips,
    flushPendingClips,
    installClipSyncQueue,
} = await import("../src/services/clip-sync-queue.ts");
const { captureUrlToTriage } = await import("../src/services/clip-store.ts");

const NB = "nb1";
const OLD_ID = "20200101000000-oldold1";
const CONFLICT_ID = "20250101000000-clip001";
const TARGET_TITLE = "测试同名文章";
const TARGET_H_PATH = `/04-小驴拾遗/剪藏/${TARGET_TITLE}`;
const URL = "https://example.com/a";

function installLocalStorage() {
    const store = new Map();
    globalThis.localStorage = {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => { store.set(key, String(value)); },
        removeItem: (key) => { store.delete(key); },
    };
    return store;
}

function makePlugin(settings = {}) {
    const saved = new Map();
    return {
        settings: {
            anchorNotebooks: [NB],
            rootPath: "",
            autoTriageEnabled: false,
            snapshotOnCapture: false,
            ...settings,
        },
        async loadData(name) { return saved.get(name) ?? null; },
        async saveData(name, value) { saved.set(name, value); },
    };
}

function makeFacade(plugin) {
    return {
        pluginInstance: plugin,
        settings: plugin.settings,
        openReadingDocument: () => {},
        notifyDataChanged: () => {},
    };
}

function makeKernel({ createMode = "success", withConflict = false } = {}) {
    const docs = new Map();
    const attrs = new Map();
    const markdowns = new Map();
    const removed = [];
    const writes = [];
    const calls = [];
    let createCount = 0;

    function addDoc(id, hpath, markdown, ial = {}) {
        docs.set(id, { id, content: markdown.replace(/^#+\s*/, "").split("\n")[0] || id, hpath, box: NB, updated: "20261214000000" });
        attrs.set(id, { ...ial });
        markdowns.set(id, markdown);
    }

    // 同名旧文：没有 custom-clip-* 属性，正文是用户旧内容。
    addDoc(OLD_ID, TARGET_H_PATH, "# 旧文章\n\n旧正文不能被覆盖");
    if (withConflict) {
        addDoc(CONFLICT_ID, `/04-小驴拾遗/剪藏/已存在文章`, "# 已存在文章\n\n同一 URL 的旧收录", {
            "custom-clip-status": "done",
            "custom-clip-url": URL,
        });
    }

    const ok = (data) => ({ code: 0, msg: "", data });
    const fail = (msg = "request timeout") => ({ code: -1, msg, data: null });

    const kernel = (route, body = {}) => {
        calls.push({ route, body });
        switch (route) {
            case "/api/notebook/lsNotebooks":
                return ok({ notebooks: [{ id: NB, name: "小驴生态", closed: false }] });
            case "/api/filetree/getIDsByHPath": {
                const ids = [...docs.values()]
                    .filter((doc) => doc.box === body.notebook && doc.hpath === body.path)
                    .map((doc) => doc.id)
                    .sort();
                return ok(ids);
            }
            case "/api/filetree/createDocWithMd": {
                createCount += 1;
                const id = typeof body.id === "string" && /^\d{14}-[0-9a-z]{7}$/.test(body.id)
                    ? body.id
                    : `20261214090000-fbk${String(createCount).padStart(4, "0")}`;
                if (createMode === "not-applied") return fail();
                addDoc(id, body.path, String(body.markdown ?? ""));
                if (createMode === "applied-lost") return fail();
                return ok(id);
            }
            case "/api/query/sql": {
                const sql = String(body.stmt ?? "");
                const byId = sql.match(/id = '([^']+)'/);
                if (byId) {
                    const doc = docs.get(byId[1]);
                    if (!doc) return ok([]);
                    if (/SELECT box, path FROM blocks/.test(sql)) return ok([{ box: doc.box, path: doc.hpath }]);
                    if (/SELECT content, hpath FROM blocks/.test(sql)) return ok([{ content: doc.content, hpath: doc.hpath }]);
                    return ok([{ id: doc.id, content: doc.content, hpath: doc.hpath, box: doc.box, updated: doc.updated, tag: "" }]);
                }
                if (sql.includes("ial LIKE") && (sql.includes("custom-clip-status") || sql.includes("custom-clip-url"))) {
                    return ok([...docs.values()].filter((doc) => {
                        const ial = attrs.get(doc.id) ?? {};
                        return Boolean(ial["custom-clip-status"] || ial["custom-clip-url"]);
                    }).map((doc) => ({ ...doc, tag: "" })));
                }
                const pathMatch = sql.match(/hpath = '([^']+)'/);
                if (pathMatch) {
                    const rows = [...docs.values()].filter((doc) => doc.hpath === pathMatch[1] && doc.box === NB);
                    if (/SELECT id FROM blocks/.test(sql)) return ok(rows.map((doc) => ({ id: doc.id })));
                    return ok(rows.map((doc) => ({ id: doc.id, content: doc.content, hpath: doc.hpath, box: doc.box, updated: doc.updated })));
                }
                return ok([]);
            }
            case "/api/attr/getBlockAttrs":
                return ok({ ...(attrs.get(body.id) ?? {}) });
            case "/api/attr/batchGetBlockAttrs": {
                const out = {};
                for (const id of body.ids ?? []) if (attrs.has(id)) out[id] = { ...attrs.get(id) };
                return ok(out);
            }
            case "/api/attr/setBlockAttrs": {
                const next = { ...(attrs.get(body.id) ?? {}) };
                for (const [key, value] of Object.entries(body.attrs ?? {})) {
                    if (value === null) delete next[key];
                    else next[key] = value;
                }
                attrs.set(body.id, next);
                writes.push({ id: body.id, attrs: { ...body.attrs } });
                return ok(null);
            }
            case "/api/export/exportMdContent": {
                const doc = docs.get(body.id);
                return doc
                    ? ok({ hPath: doc.hpath, content: markdowns.get(body.id) ?? `# ${doc.content}` })
                    : fail("not found");
            }
            case "/api/filetree/removeDocByID": {
                if (docs.has(body.id)) {
                    docs.delete(body.id);
                    attrs.delete(body.id);
                    markdowns.delete(body.id);
                    removed.push({ id: body.id, via: "removeDocByID" });
                }
                return ok(null);
            }
            case "/api/filetree/removeDoc": {
                const hit = [...docs.values()].find((doc) => doc.box === body.notebook && doc.hpath === body.path);
                if (hit) {
                    docs.delete(hit.id);
                    attrs.delete(hit.id);
                    markdowns.delete(hit.id);
                    removed.push({ id: hit.id, via: "removeDoc", path: body.path });
                }
                return ok(null);
            }
            case "/api/block/deleteBlock": {
                if (docs.has(body.id)) {
                    docs.delete(body.id);
                    attrs.delete(body.id);
                    markdowns.delete(body.id);
                    removed.push({ id: body.id, via: "deleteBlock" });
                }
                return ok(null);
            }
            default:
                return ok(null);
        }
    };

    return {
        kernel,
        docs,
        attrs,
        markdowns,
        removed,
        writes,
        calls,
        createCount: () => createCount,
        setCreateMode(mode) { createMode = mode; },
    };
}

async function runQueueScenario({ createMode, withConflict = false, legacy = false, force = true }) {
    installLocalStorage();
    const kernel = makeKernel({ createMode, withConflict });
    globalThis.__sy1Kernel = kernel.kernel;
    const plugin = makePlugin();
    const facade = makeFacade(plugin);
    let requestId;
    if (legacy) {
        // 模拟 12.17 旧队列：没有 requestId，且 createdDocId 可能是同名旧文。
        localStorage.setItem("glean_pending_clip_queue", JSON.stringify([{
            id: "pend_legacy_1",
            notebookId: NB,
            title: TARGET_TITLE,
            md: "# 旧队列正文\n\n用户唯一正文",
            url: URL,
            isUrl: true,
            createdAt: "2026-12-14T00:00:00.000Z",
            createdDocId: OLD_ID,
            status: "pending",
        }]));
    } else {
        const item = enqueuePendingClip({
            notebookId: NB,
            title: TARGET_TITLE,
            md: "# 新剪藏正文\n\n用户新正文",
            url: URL,
            isUrl: true,
        });
        requestId = item.requestId;
    }
    const synced = await flushPendingClips(facade, { force });
    return { kernel, synced, queue: getPendingClips(), requestId };
}

async function runManualScenario({ createMode }) {
    installLocalStorage();
    const kernel = makeKernel({ createMode });
    globalThis.__sy1Kernel = kernel.kernel;
    const plugin = makePlugin();
    const result = await captureUrlToTriage(plugin, plugin.settings, URL, TARGET_TITLE);
    return { kernel, result };
}

async function settle(predicate, timeoutMs = 800) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (predicate()) return true;
        await new Promise((resolve) => setTimeout(resolve, 15));
    }
    return predicate();
}

test("SY1-a 队列：同名旧文 + 请求未生效超时 → 旧文零改删，队列保留并提示候选", async () => {
    const { kernel, queue } = await runQueueScenario({ createMode: "not-applied" });
    assert.equal(kernel.createCount(), 1, "应尝试建文一次");
    assert.equal(kernel.docs.size, 1, "不得新增文档");
    assert.deepEqual(kernel.attrs.get(OLD_ID), {}, "旧文属性必须零写入");
    assert.equal(kernel.removed.length, 0, "不得删除任何文档");
    assert.equal(queue.length, 1, "队列必须保留");
    assert.equal(queue[0].status, "needs-review");
    assert.equal(queue[0].reviewReason, "create-unconfirmed");
    assert.ok(queue[0].reviewCandidates?.some((candidate) => candidate.id === OLD_ID), "候选应包含同名旧文");
});

test("SY1-b 队列：同名旧文 + 已生效但响应丢失 → 只认凭证，旧文零改动，新增一份", async () => {
    const { kernel, queue, requestId } = await runQueueScenario({ createMode: "applied-lost" });
    assert.equal(kernel.docs.size, 2, "旧文 + 新文");
    assert.ok(requestId && kernel.docs.has(requestId), "新文必须使用预生成凭证 ID");
    assert.deepEqual(kernel.attrs.get(OLD_ID), {}, "旧文属性必须零写入");
    assert.equal(queue.length, 0, "成功后队列清空");
    assert.equal(kernel.attrs.get(requestId)?.["custom-clip-status"], "inbox", "新文已写入收录状态");
    assert.equal(kernel.removed.length, 0, "不得删除旧文");
});

test("SY1-c 队列：同 URL 已在库 + 请求未生效 → 旧文与冲突文都不得删除", async () => {
    const { kernel, queue } = await runQueueScenario({ createMode: "not-applied", withConflict: true });
    assert.ok(kernel.docs.has(OLD_ID), "同名旧文必须保留");
    assert.ok(kernel.docs.has(CONFLICT_ID), "同 URL 冲突文必须保留");
    assert.equal(kernel.removed.length, 0, "不得 removeDoc/deleteBlock");
    assert.deepEqual(kernel.attrs.get(OLD_ID), {}, "旧文属性必须零写入");
    assert.equal(queue.length, 1);
    assert.equal(queue[0].status, "needs-review");
});

test("SY1-d 队列：同 URL 重复且本次已建文 → 只清理本次凭证占位文档", async () => {
    const { kernel, requestId } = await runQueueScenario({ createMode: "applied-lost", withConflict: true });
    assert.ok(kernel.docs.has(OLD_ID), "同名旧文必须保留");
    assert.ok(kernel.docs.has(CONFLICT_ID), "冲突文必须保留");
    assert.ok(requestId && !kernel.docs.has(requestId), "本次占位文档应被清理");
    assert.deepEqual(kernel.removed.map((entry) => entry.id), [requestId], "只允许删除本次凭证命中的文档");
});

test("SY1-e 旧队列（无凭证，createdDocId 指向同名旧文）→ 自动与手动重试都不得写入", async () => {
    const { kernel, queue } = await runQueueScenario({ createMode: "success", legacy: true, force: true });
    assert.equal(kernel.createCount(), 0, "旧队列不得自动建文");
    assert.equal(kernel.docs.size, 1, "不得新增文档");
    assert.deepEqual(kernel.attrs.get(OLD_ID), {}, "旧文属性必须零写入");
    assert.equal(kernel.removed.length, 0, "不得删除旧文");
    assert.equal(queue[0].status, "needs-review");
    assert.equal(queue[0].reviewReason, "legacy-no-credential");
    assert.ok(queue[0].reviewCandidates?.some((candidate) => candidate.id === OLD_ID));
});

test("SY1-f 手动入口：同名旧文 + 请求未生效超时 → 0 写入 + 候选", async () => {
    const { kernel, result } = await runManualScenario({ createMode: "not-applied" });
    assert.equal(result.ok, false);
    assert.equal(result.errorKey, "msg.captureUnconfirmed");
    assert.ok(result.candidates?.some((candidate) => candidate.id === OLD_ID));
    assert.deepEqual(kernel.attrs.get(OLD_ID), {}, "旧文属性必须零写入");
    assert.equal(kernel.removed.length, 0, "不得删除旧文");
    assert.equal(kernel.docs.size, 1, "不得新增文档");
});

test("SY1-g 手动入口：同名旧文 + 已生效但响应丢失 → 凭证命中且只新增一份", async () => {
    const { kernel, result } = await runManualScenario({ createMode: "applied-lost" });
    assert.equal(result.ok, true);
    assert.ok(result.docId && kernel.docs.has(result.docId), "应命中预生成凭证文档");
    assert.deepEqual(kernel.attrs.get(OLD_ID), {}, "旧文属性必须零写入");
    assert.equal(kernel.docs.size, 2, "旧文 + 新文");
    assert.equal(kernel.removed.length, 0, "不得删除旧文");
});

for (const trigger of ["startup", "online", "visibility"]) {
    test(`SY1-h 自动触发（${trigger}）：旧队列 + 同名旧文不得误写误删`, async () => {
        installLocalStorage();
        const kernel = makeKernel({ createMode: "success" });
        globalThis.__sy1Kernel = kernel.kernel;
        const plugin = makePlugin();
        const facade = makeFacade(plugin);
        localStorage.setItem("glean_pending_clip_queue", JSON.stringify([{
            id: "pend_legacy_auto",
            notebookId: NB,
            title: TARGET_TITLE,
            md: "# 旧队列正文\n\n用户唯一正文",
            url: URL,
            isUrl: true,
            createdAt: "2026-12-14T00:00:00.000Z",
            createdDocId: OLD_ID,
            status: "pending",
        }]));

        const listeners = {};
        const timers = [];
        const previousWindow = globalThis.window;
        const previousDocument = globalThis.document;
        globalThis.window = {
            setTimeout: (callback) => { timers.push(callback); return timers.length; },
            clearTimeout: () => {},
            addEventListener: (type, callback) => { listeners[type] = callback; },
            removeEventListener: () => {},
        };
        globalThis.document = {
            hidden: false,
            addEventListener: (type, callback) => { listeners[type] = callback; },
            removeEventListener: () => {},
        };

        try {
            const dispose = installClipSyncQueue(facade);
            await new Promise((resolve) => setTimeout(resolve, 30)); // 等 hydrate 完成
            if (trigger === "startup") {
                assert.equal(timers.length, 1);
                timers[0]();
            } else if (trigger === "online") {
                listeners.online();
            } else {
                globalThis.document.hidden = false;
                listeners.visibilitychange();
            }
            await settle(() => getPendingClips()[0]?.status === "needs-review");
            assert.equal(kernel.createCount(), 0, `${trigger} 不得自动建文`);
            assert.equal(kernel.docs.size, 1, `${trigger} 不得新增文档`);
            assert.deepEqual(kernel.attrs.get(OLD_ID), {}, `${trigger} 旧文属性必须零写入`);
            assert.equal(kernel.removed.length, 0, `${trigger} 不得删除旧文`);
            assert.equal(getPendingClips()[0]?.status, "needs-review");
            dispose();
        } finally {
            globalThis.window = previousWindow;
            globalThis.document = previousDocument;
        }
    });
}

test("SY1-i 自动触发（startup）：带凭证的已生效丢失项可恢复，且不重复建文", async () => {
    installLocalStorage();
    const kernel = makeKernel({ createMode: "applied-lost" });
    globalThis.__sy1Kernel = kernel.kernel;
    const plugin = makePlugin();
    const facade = makeFacade(plugin);
    const item = enqueuePendingClip({
        notebookId: NB,
        title: TARGET_TITLE,
        md: "# 新剪藏正文\n\n用户新正文",
        url: URL,
        isUrl: true,
    });

    const listeners = {};
    const timers = [];
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    globalThis.window = {
        setTimeout: (callback) => { timers.push(callback); return timers.length; },
        clearTimeout: () => {},
        addEventListener: (type, callback) => { listeners[type] = callback; },
        removeEventListener: () => {},
    };
    globalThis.document = {
        hidden: false,
        addEventListener: (type, callback) => { listeners[type] = callback; },
        removeEventListener: () => {},
    };

    try {
        const dispose = installClipSyncQueue(facade);
        await new Promise((resolve) => setTimeout(resolve, 30));
        timers[0]();
        await settle(() => getPendingClips().length === 0);
        assert.equal(kernel.docs.size, 2, "旧文 + 一份新文");
        assert.ok(kernel.docs.has(item.requestId), "必须复用预生成凭证 ID");
        assert.deepEqual(kernel.attrs.get(OLD_ID), {}, "旧文属性必须零写入");

        // 联网恢复 / 切前台再触发：队列已空，不得新增第二份
        listeners.online();
        globalThis.document.hidden = false;
        listeners.visibilitychange();
        await new Promise((resolve) => setTimeout(resolve, 100));
        assert.equal(kernel.docs.size, 2, "重试不得新增第二份");
        assert.equal(kernel.createCount(), 1, "只允许一次建文尝试");
        dispose();
    } finally {
        globalThis.window = previousWindow;
        globalThis.document = previousDocument;
    }
});
