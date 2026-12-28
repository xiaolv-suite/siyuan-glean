import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// 为 siyuan 端点提供替身
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-test:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-test:siyuan") {
            return {
                format: "module",
                source: "export const showMessage = (msg) => msg; export const getFrontend = () => 'desktop'; export const fetchSyncPost = (...args) => globalThis.__gleanG07Post(...args);",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { dispatchHighlightToFlashcard } = await import("../src/services/highlight-pipeline-service.ts");
const { initGleanBridgeCallerProof, clearGleanBridgeCallerProof } = await import("../src/services/bridge-caller-proof.ts");
const { buildHighlightFlashcardPayload } = await import("../src/domain/highlight-pipeline.ts");
const { buildQuoteCard } = await import("../src/domain/flashcard.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");
const { clearEncryptedNotebookCache } = await import("../src/services/encrypted-notebook.ts");
const { clearFlashcardV2DetectionCache } = await import("../src/api/riff.ts");
const { lvAutomation } = await import("../src/libs/notice.ts");

const dummyPayload = buildHighlightFlashcardPayload({
    highlightText: "知识飞轮核心要点",
    contextText: "在沉淀体系中，知识飞轮核心要点是快速制卡与间隔复习。",
    sourceBlockId: "20261104-block01",
    sourceTitle: "精读实践",
    docTags: ["学习方法"],
});

test("highlight-pipeline-service: public atomic receipt confirms creation", async () => {
    const originalWindow = globalThis.window;
    const testPlugin = { name: "siyuan-glean", loadData: async () => null, saveData: async () => {} };
    (globalThis as any).window = { siyuan: { ws: { app: { plugins: [testPlugin] } } }, addEventListener: () => {}, removeEventListener: () => {}, xiaolvCards: { protocol: 1, capabilities: ["createCard"], whenReady: async () => true, hasCapability: () => true, createCard: async () => ({ok:true,data:{createdBlockID:"new-card",kind:"atomic",enrolled:true}}) } };
    initGleanBridgeCallerProof(testPlugin);

    // 注册一条模拟闪卡规则
    const unregister = lvAutomation.registerRule({
        id: "mock-cards-rule",
        name: "拾遗高亮转闪卡",
        desc: "测试高亮自动转闪卡规则",
        triggerSource: "siyuan-glean",
        triggerType: "create-card-request",
        actionPlugin: "siyuan-lv-cards",
        actionName: "create-card",
        enabled: true,
        execute: async (_payload) => true,
    });

    try {
        const mockFacade = {
            i18n: {
                "pipeline.cardCreatedSuccess": "已成功派发至小驴闪卡",
            },
        } as any;

        const result = await dispatchHighlightToFlashcard(mockFacade, dummyPayload);
        assert.equal(result.success, true);
        assert.equal(result.mode, "automated");
    } finally {
        clearGleanBridgeCallerProof(testPlugin);
        unregister();
        globalThis.window = originalWindow;
    }
});

test("highlight-pipeline-service: 闪卡未安装（unavailable）时优雅降级为复制 Markdown 到剪贴板", async () => {
    let copiedText = "";
    const originalWindow = globalThis.window;
    const testPlugin = { name: "siyuan-glean", loadData: async () => null, saveData: async () => {} };
    (globalThis as any).window = { siyuan: { ws: { app: { plugins: [testPlugin] } } }, addEventListener: () => {}, removeEventListener: () => {} };
    initGleanBridgeCallerProof(testPlugin);
    const originalDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", {
        value: {
            clipboard: {
                writeText: async (text: string) => {
                    copiedText = text;
                },
            },
        },
        configurable: true,
        writable: true,
    });

    try {
        const mockFacade = {
            i18n: {
                "pipeline.cardCopiedFallback": "未安装闪卡规则，已复制闪卡 Markdown 到剪贴板",
            },
        } as any;

        const result = await dispatchHighlightToFlashcard(mockFacade, dummyPayload);
        assert.equal(result.success, true);
        assert.equal(result.mode, "clipboard");
        assert.ok(copiedText.includes("# 拾遗闪卡"));
        assert.ok(copiedText.includes("知识飞轮核心要点"));
        assert.ok(copiedText.includes("(( 20261104-block01 '查看文章原块' ))"));
    } finally {
        clearGleanBridgeCallerProof(testPlugin);
        globalThis.window = originalWindow;
        if (originalDesc) Object.defineProperty(globalThis, "navigator", originalDesc);
        else delete (globalThis as any).navigator;
    }
});

test("highlight-pipeline-service: 剪贴板异常时进入失败分支并给出提示", async () => {
    const originalDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", {
        value: {
            clipboard: {
                writeText: async () => {
                    throw new Error("Clipboard permission denied");
                },
            },
        },
        configurable: true,
        writable: true,
    });

    try {
        const mockFacade = {
            i18n: {
                "pipeline.copyFailed": "复制到剪贴板失败，请检查剪贴板权限",
            },
        } as any;

        const result = await dispatchHighlightToFlashcard(mockFacade, dummyPayload);
        assert.equal(result.success, false);
        assert.equal(result.mode, "failed");
    } finally {
        if (originalDesc) Object.defineProperty(globalThis, "navigator", originalDesc);
        else delete (globalThis as any).navigator;
    }
});


/* ---------- 失败态与请求身份（msg#11706 #2/#3 回归） ---------- */

function installClipboardSpy() {
    const originalDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    const writes = [];
    Object.defineProperty(globalThis, "navigator", {
        value: { clipboard: { writeText: async (text) => { writes.push(String(text)); } } },
        configurable: true,
        writable: true,
    });
    return {
        writes,
        restore: () => {
            if (originalDesc) Object.defineProperty(globalThis, "navigator", originalDesc);
            else delete globalThis.navigator;
        },
    };
}

async function withCardsBridge(bridge, run) {
    const originalWindow = globalThis.window;
    const testPlugin = { name: "siyuan-glean", loadData: async () => null, saveData: async () => {} };
    globalThis.window = {
        siyuan: { ws: { app: { plugins: [testPlugin] } } },
        addEventListener: () => {},
        removeEventListener: () => {},
        xiaolvCards: { protocol: 1, capabilities: ["createCard"], whenReady: async () => true, hasCapability: () => true, ...bridge },
    };
    initGleanBridgeCallerProof(testPlugin);
    try {
        await run({ i18n: {}, settings: {} });
    } finally {
        clearGleanBridgeCallerProof(testPlugin);
        globalThis.window = originalWindow;
    }
}

test("highlight-pipeline-service: rejected（联动关闭/身份冲突）不覆盖剪贴板、不返回成功", async () => {
    const clipboard = installClipboardSpy();
    try {
        await withCardsBridge({
            createCard: async () => ({ ok: false, code: "request-conflict", message: "Request identity belongs to different content" }),
        }, async (facade) => {
            const result = await dispatchHighlightToFlashcard(facade, dummyPayload);
            assert.equal(result.success, false, "被拒绝不得返回 success:true");
            assert.equal(result.mode, "failed");
        });
        assert.equal(clipboard.writes.length, 0, "被拒绝不得覆盖用户剪贴板");
    } finally {
        clipboard.restore();
    }
});

test("highlight-pipeline-service: unsupported / not_ready 属于失败态，同样不降级剪贴板", async () => {
    const clipboard = installClipboardSpy();
    try {
        await withCardsBridge({ capabilities: [], hasCapability: () => false }, async (facade) => {
            assert.deepEqual(await dispatchHighlightToFlashcard(facade, dummyPayload), { success: false, mode: "failed" });
        });
        await withCardsBridge({ whenReady: async () => false }, async (facade) => {
            assert.deepEqual(await dispatchHighlightToFlashcard(facade, dummyPayload), { success: false, mode: "failed" });
        });
        assert.equal(clipboard.writes.length, 0, "未就绪/版本不支持都不得覆盖剪贴板");
    } finally {
        clipboard.restore();
    }
});

test("highlight-pipeline-service: requestId 对齐闪卡 identity（含 sourceDocId 与 tags）", async () => {
    const seen = [];
    const make = (sourceDocId, docTags) => buildHighlightFlashcardPayload({
        highlightText: "第一处划线",
        contextText: "第一处划线所在段落。",
        sourceBlockId: "20261104-block01",
        sourceDocId,
        sourceTitle: "精读实践",
        docTags,
    });
    try {
        await withCardsBridge({
            createCard: async (options) => {
                seen.push(String(options.requestId || ""));
                return { ok: true, data: { createdBlockID: "card-" + seen.length, kind: "atomic", enrolled: true } };
            },
        }, async (facade) => {
            await dispatchHighlightToFlashcard(facade, make("20261104-doc01", ["学习方法"]));
            await dispatchHighlightToFlashcard(facade, make("20261104-doc01", ["学习方法"]));
            await dispatchHighlightToFlashcard(facade, make("20261104-doc02", ["学习方法"]));
            await dispatchHighlightToFlashcard(facade, make("20261104-doc01", ["学习方法", "深读"]));
        });
    } finally {
        // withCardsBridge 已恢复 window
    }
    assert.equal(seen.length, 4);
    assert.equal(seen[0], seen[1], "同一划线重试必须复用同一 requestId");
    assert.notEqual(seen[2], seen[0], "不同 sourceDocId 必须产生不同 requestId");
    assert.notEqual(seen[3], seen[0], "不同 tags 必须产生不同 requestId");
    assert.ok(seen[0].startsWith("glean:extract:"), "requestId 应带 glean 命名空间前缀");
});

/* ---------- G-07 划线直转原位属性闪卡 ---------- */

async function withInPlaceHarness(run, options = {}) {
    clearEncryptedNotebookCache();
    clearFlashcardV2DetectionCache();
    const docId = "20261004120000-doc0001";
    const blockId = "20261004120000-blk0001";
    const calls = [];
    const attrsStore = new Map();
    const files = new Map();
    let createCardCalls = 0;
    let addRiffFail = options.addRiffFail === true;
    const originalWindow = globalThis.window;
    const originalPost = globalThis.__gleanG07Post;
    const plugin = {
        name: "siyuan-glean",
        async loadData(name) { return structuredClone(files.get(name) ?? null); },
        async saveData(name, value) { files.set(name, structuredClone(value)); },
        async removeData(name) { files.delete(name); },
    };
    const bridge = options.cardsInstalled === false ? {} : {
        xiaolvCards: {
            protocol: 1,
            capabilities: ["createCard"],
            whenReady: async () => true,
            hasCapability: () => true,
            createCard: async () => {
                createCardCalls += 1;
                return { ok: true, data: { createdBlockID: "standalone-card", kind: "atomic", enrolled: true } };
            },
        },
    };
    globalThis.window = {
        siyuan: { ws: { app: { plugins: [plugin] } } },
        addEventListener: () => {},
        removeEventListener: () => {},
        ...bridge,
    };
    initGleanBridgeCallerProof(plugin);
    globalThis.__gleanG07Post = async (route, body) => {
        calls.push({ route, body: structuredClone(body) });
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes(`id='${docId}'`)) {
                return { code: 0, msg: "", data: [{ id: docId, type: "d", box: "test-box", content: "精读实践", hpath: "/精读实践" }] };
            }
            if (stmt.includes(`id='${blockId}'`)) {
                return { code: 0, msg: "", data: [{ id: blockId, root_id: docId, type: "p", box: "test-box" }] };
            }
            return { code: 0, msg: "", data: [] };
        }
        if (route === "/api/notebook/lsNotebooks") return { code: 0, msg: "", data: { notebooks: [{ id: "test-box", name: "读库" }] } };
        if (route === "/api/riff/getRiffDecks") return { code: 0, msg: "", data: [{ id: "deck-glean-1", name: "拾遗卡片", size: 3 }] };
        if (route === "/api/riff/createRiffDeck") return { code: 0, msg: "", data: { id: "deck-glean-1", name: "拾遗卡片", size: 0 } };
        if (route === "/api/riff/addRiffCards") {
            return addRiffFail ? { code: 1, msg: "riff fail", data: null } : { code: 0, msg: "", data: { id: body?.deckID, name: "拾遗卡片", size: 4 } };
        }
        if (route === "/api/attr/setBlockAttrs") {
            attrsStore.set(body.id, { ...(attrsStore.get(body.id) ?? {}), ...body.attrs });
            return { code: 0, msg: "", data: null };
        }
        if (route === "/api/attr/getBlockAttrs") return { code: 0, msg: "", data: { ...(attrsStore.get(body?.id) ?? {}) } };
        return { code: 0, msg: "", data: null };
    };
    const facade = {
        i18n: {
            "flashcard.inPlaceDone": "原位属性制卡成功，已直接加入复习卡组",
            "flashcard.save.registerFailed": "牌组登记失败",
            "pipeline.cardCopiedFallback": "未安装闪卡规则，已复制闪卡 Markdown 到剪贴板",
            "pipeline.copyFailed": "复制失败",
        },
        settings: structuredClone(DEFAULT_SETTINGS),
        pluginInstance: plugin,
    };
    try {
        await run({
            facade, calls, attrs: attrsStore, docId, blockId,
            createCardCalls: () => createCardCalls,
            setAddRiffFail: (value) => { addRiffFail = value; },
        });
    } finally {
        clearGleanBridgeCallerProof(plugin);
        clearEncryptedNotebookCache();
        clearFlashcardV2DetectionCache();
        globalThis.window = originalWindow;
        globalThis.__gleanG07Post = originalPost;
    }
}

test("highlight-pipeline-service: G-07 高亮直转原位属性闪卡，写 custom-riff-title 并入组且不新建独立卡片文档", async () => {
    await withInPlaceHarness(async ({ facade, calls, attrs, docId, blockId, createCardCalls }) => {
        const payload = buildHighlightFlashcardPayload({
            highlightText: "<mark>原位直转核心要点</mark>",
            contextText: "原位直转核心要点所在段落。",
            sourceBlockId: blockId,
            sourceDocId: docId,
            sourceTitle: "精读实践",
            deckName: "拾遗卡片",
            docTags: ["学习方法"],
        });
        const result = await dispatchHighlightToFlashcard(facade, payload);
        assert.deepEqual(result, { success: true, mode: "automated", inPlace: true });
        assert.equal(createCardCalls(), 0, "原位直转不应调用独立卡片桥");
        assert.equal(
            calls.some((call) => call.route === "/api/block/insertBlock" || call.route === "/api/block/updateBlock" || call.route === "/api/filetree/createDocWithMd"),
            false,
            "原位直转严禁篡改正文 Markdown 或创建独立卡片文档",
        );
        const blockAttrs = attrs.get(blockId) ?? {};
        assert.equal(blockAttrs["custom-riff-title"], buildQuoteCard("精读实践", "原位直转核心要点").front);
        assert.equal(blockAttrs["custom-lv-source"], "siyuan-glean");
        assert.equal(blockAttrs["custom-lv-carded"], "true");
        assert.equal(blockAttrs["custom-lv-glean-carded"], "true");
        const riffCalls = calls.filter((call) => call.route === "/api/riff/addRiffCards");
        assert.equal(riffCalls.length, 1);
        assert.equal(riffCalls[0].body.deckID, "deck-glean-1");
        assert.deepEqual(riffCalls[0].body.blockIDs, [blockId]);
    });
});

test("highlight-pipeline-service: G-07 未安装闪卡时入口不写入原位属性，保持复制降级", async () => {
    const clipboard = installClipboardSpy();
    try {
        await withInPlaceHarness(async ({ facade, calls, docId, blockId }) => {
            const payload = buildHighlightFlashcardPayload({
                highlightText: "未装闪卡降级校验",
                contextText: "未装闪卡降级校验所在段落。",
                sourceBlockId: blockId,
                sourceDocId: docId,
                sourceTitle: "精读实践",
            });
            const result = await dispatchHighlightToFlashcard(facade, payload);
            assert.equal(result.success, true);
            assert.equal(result.mode, "clipboard");
            assert.equal(result.inPlace, undefined);
            assert.equal(calls.some((call) => call.route === "/api/attr/setBlockAttrs"), false, "未安装闪卡不得写入原位属性");
            assert.equal(calls.some((call) => call.route === "/api/riff/addRiffCards"), false, "未安装闪卡不得登记牌组");
            assert.ok(clipboard.writes[0]?.includes("# 拾遗闪卡"));
        }, { cardsInstalled: false });
    } finally {
        clipboard.restore();
    }
});

test("highlight-pipeline-service: G-07 原位入组失败如实失败，不偷偷回退新建独立卡片", async () => {
    await withInPlaceHarness(async ({ facade, calls, attrs, docId, blockId, createCardCalls, setAddRiffFail }) => {
        setAddRiffFail(true);
        const payload = buildHighlightFlashcardPayload({
            highlightText: "原位入组失败校验",
            contextText: "原位入组失败校验所在段落。",
            sourceBlockId: blockId,
            sourceDocId: docId,
            sourceTitle: "精读实践",
        });
        const result = await dispatchHighlightToFlashcard(facade, payload);
        assert.deepEqual(result, { success: false, mode: "failed" });
        assert.equal(createCardCalls(), 0, "原位部分失败不得再建独立卡片");
        assert.equal(attrs.get(blockId)?.["custom-riff-title"], undefined, "入组失败不得写入原位提问");
        assert.equal(calls.some((call) => call.route === "/api/block/insertBlock" || call.route === "/api/filetree/createDocWithMd"), false);
    });
});
