/**
 * v4.1 小驴拾遗 P1/P2 清零 + 高 ROI 亮点「划线原位直转属性闪卡」TDD 回归测试
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");

function readSrc(rel: string): string {
    return fs.readFileSync(path.join(SRC, rel), "utf8");
}

let kernelHandler: (route: string, body: Record<string, any>) => any = () => ({ code: 0, msg: "", data: null });
const kernelCalls: Array<{ route: string; body: Record<string, any> }> = [];
let aiFetchHandler: ((url: string, init?: RequestInit) => Promise<any>) | null = null;

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") {
            return { url: "virtual:siyuan-glean-v41", shortCircuit: true };
        }
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "virtual:siyuan-glean-v41") {
            return {
                format: "module",
                shortCircuit: true,
                source: `
                    export const fetchSyncPost = async (route, body) => await globalThis.__v41GleanKernel(route, body);
                    export const getFrontend = () => "desktop";
                    export const showMessage = () => {};
                    export class Plugin {}
                `,
            };
        }
        return nextLoad(url, context);
    },
});

(globalThis as any).__v41GleanKernel = async (route: string, body: Record<string, any> = {}) => {
    kernelCalls.push({ route, body: structuredClone(body) });
    return await kernelHandler(route, body);
};

const origFetch = globalThis.fetch;
globalThis.fetch = async (url: any, init?: RequestInit) => {
    if (aiFetchHandler && (url === "/api/ai/editor/chat" || url === "/api/ai/chat")) {
        return await aiFetchHandler(String(url), init);
    }
    return origFetch ? origFetch(url, init) : ({ ok: false, status: 404, text: async () => "" } as any);
};

test("P1 · AI 记账异常隔离：recordAiUsage 落盘失败仅 warn，绝不吞掉已生成的 Ghostreader 与阅读 AI 答案", async () => {
    const { executeGhostreader } = await import("../src/services/ghostreader-service.ts");
    const { readerSummarize, readerTranslate, readerArticleQuestion, clearReaderMarkdownCache } = await import("../src/services/reader-ai.ts");
    const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");
    const { getSharedAiRouter } = await import("../src/libs/lv-ai-router.ts");

    const docId = "20261130000001-doc0001";
    const settings = structuredClone(DEFAULT_SETTINGS);
    settings.ai.readerAiEnabled = true;
    settings.ai.articleQuestionEnabled = true;
    settings.ai.channel = "siyuan";
    settings.ai.dedupOnEnrich = false;

    const makeFailingUsagePlugin = () => {
        const files = new Map<string, unknown>();
        return {
            async loadData(name: string) {
                return structuredClone(files.get(name) ?? null);
            },
            async saveData(name: string, value: unknown) {
                if (name === "ai-usage.json") {
                    throw new Error("simulated disk full on ai-usage.json");
                }
                files.set(name, structuredClone(value));
            },
            async getSecret() {
                return "sk-test-secret";
            },
        } as any;
    };

    kernelHandler = (route) => {
        if (route === "/api/export/exportMdContent") {
            return { code: 0, msg: "", data: { content: "# 测试文章\n\n这是足够用于总结和提问的正文内容。", hPath: "/测试文章" } };
        }
        if (route === "/api/attr/getBlockAttrs") {
            return { code: 0, msg: "", data: { "custom-clip-status": "later", "custom-clip-url": "https://example.test/a" } };
        }
        if (route === "/api/query/sql") {
            return { code: 0, msg: "", data: [{ id: docId, content: "测试文章", hpath: "/测试文章", box: "nb1", updated: "20261130000001" }] };
        }
        if (route === "/api/ai/chatGPT") {
            return { code: 0, msg: "", data: "这是完整生成的 AI 解读回答" };
        }
        return { code: 0, msg: "", data: null };
    };
    aiFetchHandler = async () => {
        getSharedAiRouter().clearCache();
        return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ code: 0, data: JSON.stringify({ answer: "精准解答", evidence: ["这是足够用于总结和提问的正文内容。"], insufficient: false }) }),
        };
    };

    const warnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: any[]) => { warnings.push(args.map(String).join(" ")); };
    try {
        const p1 = makeFailingUsagePlugin();
        clearReaderMarkdownCache(p1);
        getSharedAiRouter().clearCache();

        // 1. readerSummarize / readerTranslate
        aiFetchHandler = async () => {
            getSharedAiRouter().clearCache();
            return {
                ok: true,
                status: 200,
                text: async () => JSON.stringify({ code: 0, data: "这是完整生成的 AI 总结" }),
            };
        };
        const sumRes = await readerSummarize(p1, docId, settings);
        assert.equal(sumRes.ok, true, "recordAiUsage 失败不应吞掉 readerSummarize 答案");
        assert.equal(sumRes.text, "这是完整生成的 AI 总结");

        const p2 = makeFailingUsagePlugin();
        const trRes = await readerTranslate(p2, docId, "Hello world", settings);
        assert.equal(trRes.ok, true, `recordAiUsage 失败不应吞掉 readerTranslate 答案: ${JSON.stringify(trRes)}`);

        // 2. readerArticleQuestion
        const p3 = makeFailingUsagePlugin();
        aiFetchHandler = async () => {
            getSharedAiRouter().clearCache();
            return {
                ok: true,
                status: 200,
                text: async () => JSON.stringify({ code: 0, data: JSON.stringify({ answer: "文章核心结论", evidence: ["这是足够用于总结和提问的正文内容。"], insufficient: false }) }),
            };
        };
        const qaRes = await readerArticleQuestion(p3, docId, "核心结论是什么？", settings);
        assert.equal(qaRes.ok, true, `recordAiUsage 失败不应吞掉 readerArticleQuestion 答案: ${JSON.stringify(qaRes)}`);
        assert.equal(qaRes.result?.answer, "文章核心结论");

        // 3. Ghostreader (shared router)
        const p4 = makeFailingUsagePlugin();
        const grRouterRes = await executeGhostreader("explain", "选中的原句", "20261130000001-blk0001", "测试文章", undefined, undefined, { plugin: p4, settings, docId });
        assert.equal(grRouterRes.status, "ready", "recordAiUsage 失败不应吞掉 Ghostreader (router) 答案");
        assert.ok(grRouterRes.answer.length > 0);

        // 4. Ghostreader 源码与日志核实
        const ghostSrc = readSrc("services/ghostreader-service.ts");
        const readerAiSrc = readSrc("services/reader-ai.ts");
        assert.equal((ghostSrc.match(/recordAiUsage\(plugin\)/g) ?? []).length, 2);
        assert.equal((readerAiSrc.match(/recordAiUsage\(plugin\)/g) ?? []).length, 2);
        assert.ok(warnings.length >= 4, `recordAiUsage 失败应记录本地 warn 日志，实际 ${warnings.length}`);
    } finally {
        console.warn = origWarn;
        aiFetchHandler = null;
    }
});

test("P2-1 · listTaggedDocs 使用思源真实 kramdown IAL 格式 tags= 匹配", async () => {
    const { listTaggedDocs } = await import("../src/services/clip-store.ts");
    kernelCalls.length = 0;
    kernelHandler = () => ({ code: 0, msg: "", data: [] });
    await listTaggedDocs("深度思考");
    const sqlCall = kernelCalls.find((c) => c.route === "/api/query/sql");
    assert.ok(sqlCall);
    const stmt = String(sqlCall.body.stmt || "");
    assert.match(stmt, /ial LIKE '%tags="深度思考%'/);
    assert.equal(stmt.includes('%"tags":"%'), false, "不得使用永远不命中的 JSON 样式 tags 匹配");
});

test("P2-2 · createDocWithMd 重试禁止强关已打开笔记本，按 lsNotebooks closed 状态按需打开并失败清缓存", async () => {
    const { createDocWithMd } = await import("../src/api/client.ts");
    kernelCalls.length = 0;
    const nbId = "20261130000002-nb00001";
    let createAttempt = 0;

    // 场景 A：笔记本已处于打开状态 (closed: false)，重试不得调用 closeNotebook，也不应调 openNotebook
    kernelHandler = (route, body) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, msg: "", data: { notebooks: [{ id: nbId, name: "拾遗", closed: false }] } };
        }
        if (route === "/api/query/sql") {
            return { code: 0, msg: "", data: [] };
        }
        if (route === "/api/filetree/createDocWithMd") {
            if (body.path === "/文件夹/文章" && createAttempt === 0) {
                createAttempt += 1;
                return { code: -1, msg: "document metadata is not ready", data: null };
            }
            return { code: 0, msg: "", data: "20261130000002-doc0001" };
        }
        return { code: 0, msg: "", data: null };
    };

    const createdId = await createDocWithMd(nbId, "/文件夹/文章", "# 文章");
    assert.equal(createdId, "20261130000002-doc0001");
    assert.equal(kernelCalls.some((c) => c.route === "/api/notebook/closeNotebook"), false, "绝对禁止强关用户已打开笔记本");
    assert.equal(kernelCalls.some((c) => c.route === "/api/notebook/openNotebook"), false, "已打开笔记本无需再调 openNotebook");
    assert.ok(kernelCalls.some((c) => c.route === "/api/notebook/lsNotebooks"), "应先通过 lsNotebooks 检查 closed 状态");

    // 场景 B：笔记本处于 closed: true 且建父路径失败后清理缓存，下次调用仍会重新补建父路径
    kernelCalls.length = 0;
    const closedNbId = "20261130000003-nb00002";
    let isClosed = true;
    let failChild = true;
    kernelHandler = (route, body) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, msg: "", data: { notebooks: [{ id: closedNbId, name: "加密本", closed: isClosed }] } };
        }
        if (route === "/api/notebook/openNotebook") {
            isClosed = false;
            return { code: 0, msg: "", data: null };
        }
        if (route === "/api/query/sql") {
            return { code: 0, msg: "", data: [] };
        }
        if (route === "/api/filetree/createDocWithMd") {
            if (body.path === "/子目录/文章" && failChild) {
                return { code: -1, msg: "permission denied", data: null };
            }
            return { code: 0, msg: "", data: "20261130000003-doc0002" };
        }
        return { code: 0, msg: "", data: null };
    };

    // 第一次触发 notReady 补建父路径 /子目录 后，目标路径报错失败，应清理 /子目录 缓存
    let triggerOnce = true;
    const origHandler = kernelHandler;
    kernelHandler = (route, body) => {
        if (route === "/api/filetree/createDocWithMd" && body.path === "/子目录/文章" && triggerOnce) {
            triggerOnce = false;
            return { code: -1, msg: "document metadata is not ready", data: null };
        }
        return origHandler(route, body);
    };
    await assert.rejects(() => createDocWithMd(closedNbId, "/子目录/文章", "# 测试"));
    assert.equal(kernelCalls.some((c) => c.route === "/api/notebook/openNotebook" && c.body.notebook === closedNbId), true, "closed 笔记本应调用 openNotebook");

    // 恢复正常后第二次触发 notReady 应重新检查/补建 /子目录（证明失败清理了缓存）
    kernelCalls.length = 0;
    failChild = false;
    triggerOnce = true;
    const retryDocId = await createDocWithMd(closedNbId, "/子目录/文章", "# 测试");
    assert.equal(retryDocId, "20261130000003-doc0002");
    assert.ok(kernelCalls.some((c) => c.route === "/api/query/sql" && String(c.body.stmt).includes("/子目录")), "失败后应清理对应父路径缓存并重新核实");
});

test("P2-3 · 阅读断点防抖短路：断点未变更立即短路，且更新 readPoint 不清空全部 SQL 缓存", async () => {
    const { saveReadPoint } = await import("../src/services/clip-store.ts");
    const { querySql, setBlockAttrs } = await import("../src/api/client.ts");

    const docId = "20261130000004-doc0001";
    const blockA = "20261130000004-blk0001";
    const blockB = "20261130000004-blk0002";
    const files = new Map<string, unknown>();
    const plugin: any = {
        async loadData(name: string) { return structuredClone(files.get(name) ?? null); },
        async saveData(name: string, val: unknown) { files.set(name, structuredClone(val)); },
    };

    const currentAttrs: Record<string, string> = { "custom-clip-status": "reading" };
    kernelCalls.length = 0;
    kernelHandler = (route, body) => {
        if (route === "/api/attr/getBlockAttrs") {
            return { code: 0, msg: "", data: { ...currentAttrs } };
        }
        if (route === "/api/attr/setBlockAttrs") {
            Object.assign(currentAttrs, body.attrs);
            return { code: 0, msg: "", data: null };
        }
        if (route === "/api/query/sql") {
            return { code: 0, msg: "", data: [{ id: docId, content: "文章", hpath: "/文章", box: "nb1", updated: "20261130000004" }] };
        }
        return { code: 0, msg: "", data: null };
    };

    // 1. 首次写入 blockA
    const ok1 = await saveReadPoint(plugin, docId, blockA);
    assert.equal(ok1, true);
    const setCalls1 = kernelCalls.filter((c) => c.route === "/api/attr/setBlockAttrs").length;
    assert.equal(setCalls1, 1);

    // 2. 相同 blockA 立即短路，零内核写入
    kernelCalls.length = 0;
    const ok2 = await saveReadPoint(plugin, docId, blockA);
    assert.equal(ok2, true);
    assert.equal(kernelCalls.filter((c) => c.route === "/api/attr/setBlockAttrs").length, 0, "相同断点应立即短路，零写属性");

    // 3. 即使新插件实例缓存冷启动，若远端属性已是 blockA，也立即短路不写 setBlockAttrs
    const coldPlugin: any = {
        async loadData(name: string) { return structuredClone(files.get(name) ?? null); },
        async saveData(name: string, val: unknown) { files.set(name, structuredClone(val)); },
    };
    kernelCalls.length = 0;
    const okCold = await saveReadPoint(coldPlugin, docId, blockA);
    assert.equal(okCold, true);
    assert.equal(kernelCalls.filter((c) => c.route === "/api/attr/setBlockAttrs").length, 0, "属性未实际变更时应立即短路");

    // 4. 更新 readPoint 不应驱逐在途的其他 SQL 查询（单飞合并仍生效）
    let resolvePendingSql: (val: any) => void = () => {};
    let sqlDispatchCount = 0;
    kernelHandler = (route, body) => {
        if (route === "/api/query/sql") {
            sqlDispatchCount += 1;
            return new Promise((resolve) => { resolvePendingSql = resolve; });
        }
        return { code: 0, msg: "", data: null };
    };
    const sqlPromise1 = querySql("SELECT * FROM blocks WHERE type='d' LIMIT 5");
    await setBlockAttrs(docId, { "custom-lv-read-point": blockB });
    const sqlPromise2 = querySql("SELECT * FROM blocks WHERE type='d' LIMIT 5");
    assert.equal(sqlDispatchCount, 1, "仅更新 custom-lv-read-point 不应清空全部在途 SQL 缓存");
    resolvePendingSql({ code: 0, msg: "", data: [] });
    await Promise.all([sqlPromise1, sqlPromise2]);

    // 5. ReaderTab 存在防抖/短路调度
    const readerSrc = readSrc("ui/ReaderTab.svelte");
    assert.match(readerSrc, /readPointDebounce|readPointSaveTimer|lastSavedReadPoint/);
});

test("亮点 · 划线/摘录「原位直转属性闪卡」：零篡改原文 Markdown、写入 custom-riff-title + custom-lv-source 并入组，无 blockId 时优雅回退", async () => {
    const { canUseInPlaceFlashcard, buildInPlaceFlashcardAttrs } = await import("../src/domain/flashcard.ts");
    const { confirmInPlaceFlashcard, createFlashcardSession } = await import("../src/services/flashcard-service.ts");
    const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");

    const docId = "20261130000005-doc0001";
    const blockId = "20261130000005-blk0001";
    const deckId = "deck-glean-1";

    assert.equal(canUseInPlaceFlashcard({ title: "文章", quote: "金句", docId, blockId }), true);
    assert.equal(canUseInPlaceFlashcard({ title: "文章", quote: "外部摘录" }), false);
    assert.equal(canUseInPlaceFlashcard({ title: "文章", quote: "根文档", docId, blockId: docId }), false);

    const attrs = buildInPlaceFlashcardAttrs("核心提问是什么？");
    assert.equal(attrs["custom-riff-title"], "核心提问是什么？");
    assert.equal(attrs["custom-lv-source"], "siyuan-glean");

    const files = new Map<string, unknown>();
    const plugin: any = {
        async loadData(name: string) { return structuredClone(files.get(name) ?? null); },
        async saveData(name: string, val: unknown) { files.set(name, structuredClone(val)); },
    };
    const settings = structuredClone(DEFAULT_SETTINGS);
    settings.integration.flashcardDeck = "拾遗复习组";

    kernelCalls.length = 0;
    const blockAttrs: Record<string, string> = {};
    kernelHandler = (route, body) => {
        if (route === "/api/query/sql") {
            const stmt = String(body.stmt || "");
            if (stmt.includes(docId)) return { code: 0, msg: "", data: [{ id: docId, type: "d" }] };
            if (stmt.includes(blockId)) return { code: 0, msg: "", data: [{ id: blockId, root_id: docId }] };
            return { code: 0, msg: "", data: [] };
        }
        if (route === "/api/riff/getRiffDecks") {
            return { code: 0, msg: "", data: [{ id: deckId, name: "拾遗复习组", size: 3 }] };
        }
        if (route === "/api/riff/addRiffCards") {
            return { code: 0, msg: "", data: { id: deckId, name: "拾遗复习组", size: 4 } };
        }
        if (route === "/api/attr/setBlockAttrs") {
            Object.assign(blockAttrs, body.attrs);
            return { code: 0, msg: "", data: null };
        }
        if (route === "/api/attr/getBlockAttrs") return { code: 0, msg: "", data: { ...blockAttrs } };
        return { code: 0, msg: "", data: null };
    };

    const session = createFlashcardSession({ title: "文章", quote: "一段原位划线内容", docId, blockId });
    const outcome = await confirmInPlaceFlashcard(plugin, session, settings, { front: "原位提问：这段话说明了什么？" });
    assert.equal(outcome.ok, true);
    assert.equal(outcome.cardBlockId, blockId);
    assert.equal(outcome.mode, "in-place");

    // 严禁篡改原文 Markdown 或创建独立卡片文档
    assert.equal(kernelCalls.some((c) => c.route === "/api/block/updateBlock"), false, "原位制卡严禁篡改原文 Markdown");
    assert.equal(kernelCalls.some((c) => c.route === "/api/block/insertBlock"), false, "原位制卡不插入新列表项");
    assert.equal(kernelCalls.some((c) => c.route === "/api/filetree/createDocWithMd"), false, "原位制卡免迁独立文档");

    const attrCall = kernelCalls.find((c) => c.route === "/api/attr/setBlockAttrs" && c.body.id === blockId);
    assert.ok(attrCall, "必须向划线原块写入块属性");
    assert.equal(attrCall.body.attrs["custom-riff-title"], "原位提问：这段话说明了什么？");
    assert.equal(attrCall.body.attrs["custom-lv-source"], "siyuan-glean");

    const riffCall = kernelCalls.find((c) => c.route === "/api/riff/addRiffCards");
    assert.ok(riffCall, "必须调用 addRiffCards 将原块加入闪卡复习组");
    assert.equal(riffCall.body.deckID, deckId);
    assert.deepEqual(riffCall.body.blockIDs, [blockId]);

    // 无有效 blockId 时清晰提示并优雅支持回退独立卡片文档
    const extSession = createFlashcardSession({ title: "外部剪藏", quote: "无块 ID 摘录" });
    const extOutcome = await confirmInPlaceFlashcard(plugin, extSession, settings, { front: "提问" });
    assert.equal(extOutcome.ok, false);
    assert.equal(extOutcome.reason, "noBlockId");

    // UI 入口检查：FlashcardDialog 与 ReaderTab 接入原位属性制卡且保持零 :has(
    const dialogSrc = readSrc("ui/FlashcardDialog.svelte");
    assert.match(dialogSrc, /confirmInPlaceFlashcard/);
    assert.match(dialogSrc, /canUseInPlaceFlashcard/);
    assert.equal(dialogSrc.includes(":has("), false);
});
