/**
 * topic#98 P0 / 第 5 级草稿可见（拾遗）
 * - 统一网关不得把 isFallback 一刀切丢掉：草稿可见，但 ok:false + offlineDraft:true；
 * - 读库有据问答把草稿交给 UI 标注「离线草稿」，且不写入 AI 用量。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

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
                source: "export const fetchSyncPost = () => Promise.resolve({ code: 1, msg: 'no-kernel' }); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const origFetch = globalThis.fetch;
globalThis.fetch = async () => ({ ok: false, status: 503, text: async () => "", json: async () => ({ code: 500 }) });

const { dispatchUnifiedAiChat } = await import("../src/services/ai-gateway.ts");
const { synthesizeLibraryQaWithAi } = await import("../src/services/library-qa-service.ts");
const { executeGhostreader } = await import("../src/services/ghostreader-service.ts");

const DRAFT = "[离线草稿] 在线 AI 暂不可用，已记录你的请求：思源拾遗";

function citation() {
    return {
        index: 1,
        docId: "doc-1",
        title: "思源剪藏实践",
        status: "",
        evidenceKind: "title",
        snippet: "思源剪藏实践的标题命中",
        score: 10,
        matchedTerms: ["思源"],
        targetId: "doc-1",
        blockRef: "((doc-1 '思源剪藏实践'))",
    };
}

const settings = {
    ai: { channel: "siyuan", enrichMode: "auto", readerAiEnabled: true },
};

test("统一网关在第 5 级把离线草稿带标记返回，而不是当成功或直接丢弃", async () => {
    const res = await dispatchUnifiedAiChat(undefined, settings, "测试提示词");
    assert.equal(res.ok, false, "草稿绝不能冒充成功");
    assert.equal(res.offlineDraft, true, "必须带 offlineDraft 标记");
    assert.ok(res.text && res.text.trim().length > 0, "草稿内容必须可见");
});

test("读库问答把离线草稿交给 UI 标注，且不计 AI 用量", async () => {
    let recorded = 0;
    const res = await synthesizeLibraryQaWithAi(
        { pluginInstance: {}, settings },
        "思源剪藏",
        [citation()],
        {
            chatFn: async () => ({ ok: false, offlineDraft: true, text: DRAFT, destinationLabel: "思源内置 AI" }),
            recordUsageFn: async () => { recorded += 1; },
        },
    );
    assert.equal(res.ok, false);
    assert.equal(res.status, "offline");
    assert.equal(res.offlineDraft, true);
    assert.equal(res.answer, DRAFT);
    assert.match(res.message || "", /离线草稿|非 AI 生成/);
    assert.equal(recorded, 0, "离线草稿不得计入 AI 用量");
});

test("真实 AI 成功时仍按 synthesized 返回并正常记账", async () => {
    let recorded = 0;
    const res = await synthesizeLibraryQaWithAi(
        { pluginInstance: {}, settings },
        "思源剪藏",
        [citation()],
        {
            chatFn: async () => ({ ok: true, text: "基于依据的综合结论", destinationLabel: "思源内置 AI" }),
            recordUsageFn: async () => { recorded += 1; },
        },
    );
    assert.equal(res.ok, true);
    assert.equal(res.status, "synthesized");
    assert.equal(res.offlineDraft, undefined);
    assert.equal(recorded, 1);
});

test("本文问答（Ghostreader）在只有离线草稿时可见并标记，且不可保存为便签", async () => {
    const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");
    const currentSettings = structuredClone(DEFAULT_SETTINGS);
    currentSettings.ai.readerAiEnabled = true;
    currentSettings.ai.channel = "siyuan";
    const outcome = await executeGhostreader(
        "explain",
        "这是需要解释的复杂段落",
        undefined,
        "测试文章",
        undefined,
        undefined,
        { settings: currentSettings },
    );
    assert.equal(outcome.offlineDraft, true, "必须标记为离线草稿");
    assert.ok(outcome.answer && outcome.answer.trim().length > 0, "草稿内容必须可见");
    assert.notEqual(outcome.status, "ready", "草稿不得是 ready，保存便签按钮必须保持禁用");
});

globalThis.fetch = origFetch;
