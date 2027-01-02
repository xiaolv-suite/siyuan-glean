import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-v4-qa:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-v4-qa:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = async () => ({ code: 0, data: [] }); export const getFrontend = () => 'desktop'; export class Plugin {}; export class Dialog {};",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const {
    buildGleanChunkBaseCandidates,
    invalidateGleanChunk,
    isApprovedGleanChunkName,
    loadGleanChunk,
} = await import("../src/libs/chunk-loader.ts");
const {
    buildLibraryQaAiPrompt,
    searchLibraryEvidence,
    tokenizeQaQuery,
} = await import("../src/domain/library-qa.ts");
const {
    isLibraryQaAiConfigured,
    runLocalLibraryQa,
    synthesizeLibraryQaWithAi,
} = await import("../src/services/library-qa-service.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");

const ROOT = resolve(import.meta.dirname, "..");

function ensureWindowShim() {
    const prevWin = globalThis.window;
    const w = {
        location: { protocol: "http:", pathname: "/stage/build/app/" },
    };
    globalThis.window = w;
    return () => {
        for (const k of [
            "stats-view",
            "highlight-view",
            "quote-card",
            "settings",
            "migrate",
            "import-dialog",
            "link-clip",
            "link-clip-ext",
            "link-clip-v2",
            "ai-batch",
            "onboarding",
            "roaming-dialog",
            "library-qa",
            "annotation-editor",
            "lifecycle-dialogs",
            "reader-dialogs",
            "workbench-preview",
            "dock-panel",
        ]) {
            invalidateGleanChunk(k);
        }
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
    };
}

test("WO-02/GL-07 新分包 reader-dialogs/workbench-preview/dock-panel 已进入白名单，未批准名称仍被拒绝", () => {
    for (const name of ["reader-dialogs", "workbench-preview", "dock-panel"]) {
        assert.equal(isApprovedGleanChunkName(name), true, `${name} 必须在 APPROVED_GLEAN_CHUNK_NAMES 中`);
    }
    assert.equal(isApprovedGleanChunkName("../../evil"), false);
    assert.equal(isApprovedGleanChunkName("reader-dialogs/../../evil"), false);
});

test("v4 拾遗二级 IIFE 分包：全候选缺失显式报错、缺导出拒绝注样式、支持失败重试恢复", async () => {    const restore = ensureWindowShim();
    try {
        const tried = [];
        const cssTried = [];
        await assert.rejects(
            () =>
                loadGleanChunk("highlight-view", {
                    version: "2026.12.1",
                    baseCandidates: ["/plugins/siyuan-glean/", "./plugins/siyuan-glean/", "./"],
                    scriptInjector: async (name, baseUrl) => {
                        tried.push(`${baseUrl}chunks/${name}.js`);
                        throw new Error(`拾遗分包加载失败（${baseUrl}chunks/${name}.js）`);
                    },
                    cssInjector: (name, baseUrl) => {
                        cssTried.push(`${baseUrl}chunks/${name}.css`);
                    },
                }),
            /拾遗分包加载失败/,
        );
        assert.deepEqual(tried, [
            "/plugins/siyuan-glean/chunks/highlight-view.js",
            "./plugins/siyuan-glean/chunks/highlight-view.js",
            "./chunks/highlight-view.js",
        ]);
        assert.deepEqual(cssTried, []);

        // 脚本执行但未注册 __lvChunks[name] 时显式报错且不注入 CSS
        await assert.rejects(
            () =>
                loadGleanChunk("stats-view", {
                    baseCandidates: ["/plugins/siyuan-glean/"],
                    scriptInjector: async () => {},
                    cssInjector: (name, baseUrl) => {
                        cssTried.push(`${baseUrl}chunks/${name}.css`);
                    },
                }),
            /拾遗分包缺少有效注册导出：stats-view/,
        );
        assert.deepEqual(cssTried, []);

        // 首次失败后重试，从相对回退路径成功加载
        let calls = 0;
        const fakeMount = { mount: () => ({ destroy: () => {} }) };
        await assert.rejects(
            () =>
                loadGleanChunk("settings", {
                    baseCandidates: ["/plugins/siyuan-glean/"],
                    scriptInjector: async () => {
                        calls++;
                        throw new Error("network down");
                    },
                }),
            /network down/,
        );
        const mod = await loadGleanChunk("settings", {
            baseCandidates: ["/plugins/siyuan-glean/", "./plugins/siyuan-glean/"],
            scriptInjector: async (name, baseUrl) => {
                calls++;
                if (baseUrl.startsWith("/")) throw new Error("root blocked");
                (globalThis.window.__lvChunks ??= {})["siyuan-glean:" + name] = fakeMount;
            },
            cssInjector: () => {},
        });
        assert.equal(calls, 3);
        assert.equal(mod, fakeMount);
        assert.ok(buildGleanChunkBaseCandidates().includes("./plugins/siyuan-glean/"));
    } finally {
        restore();
    }
});

test("v4 拾遗产物体积与发布门禁：dist/index.js <= 1,140,000 B、全部分包 0 require 且 0 :has(", () => {
    const distDir = join(ROOT, "dist");
    if (!existsSync(distDir)) {
        // 本地 `pnpm test`（尚未 build）允许跳过；CI 用 GLEAN_REQUIRE_DIST=1 让体积/分包
        // 门禁显式生效，避免「test 早于 build / dist 缺失」时静默跳过预算门禁。
        if (process.env.GLEAN_REQUIRE_DIST === "1") {
            assert.fail("dist/ 缺失：体积与分包门禁要求先执行 pnpm build（CI 不允许静默跳过）");
        }
        return;
    }

    const indexJsSize = statSync(join(distDir, "index.js")).size;
    // 基线 1,296,921 B；WO-02 拆出 reader-dialogs / workbench-preview 后实测 <= 1,140,000 B
    // （安全余量 >= 200 KB）。上限含 plugin.json 新增分包资源路径随默认导入打进 index.js 的少量字节。
    assert.ok(indexJsSize <= 1_140_000, `dist/index.js (${indexJsSize} B) 必须 <= 1,140,000 B（安全余量 >= 200 KB）`);

    const plugin = JSON.parse(readFileSync(join(ROOT, "plugin.json"), "utf8"));
    const resources = Array.isArray(plugin.publish?.resources) ? plugin.publish.resources : [];
    for (const req of [
        "chunks/stats-view.js",
        "chunks/highlight-view.js",
        "chunks/quote-card.js",
        "chunks/settings.js",
        "chunks/migrate.js",
        "chunks/import-dialog.js",
        "chunks/link-clip.js",
        "chunks/link-clip-ext.js",
        "chunks/link-clip-v2.js",
        "chunks/ai-batch.js",
        "chunks/onboarding.js",
        "chunks/roaming-dialog.js",
        "chunks/library-qa.js",
        "chunks/annotation-editor.js",
        "chunks/lifecycle-dialogs.js",
        "chunks/reader-dialogs.js",
        "chunks/workbench-preview.js",
        "chunks/dock-panel.js",
    ]) {
        assert.ok(resources.includes(req), `publish.resources 缺少 ${req}`);
        assert.ok(existsSync(join(distDir, req)), `缺失产物 ${req}`);
    }

    const chunksDir = join(distDir, "chunks");
    for (const file of readdirSync(chunksDir)) {
        const p = join(chunksDir, file);
        if (file.endsWith(".js")) {
            const js = readFileSync(p, "utf8");
            const reqs = [...js.matchAll(/\brequire\(\s*(["'])([^"']+)\1\s*\)/g)].map((m) => m[2]);
            assert.deepEqual(reqs, [], `${file} 必须为 0 require`);
        } else if (file.endsWith(".css")) {
            const css = readFileSync(p, "utf8");
            assert.deepEqual(css.match(/:has\(/g) ?? [], [], `${file} 必须 0 :has(`);
        }
    }
});

test("v4 本地有据检索问答（正向）：纯本地基于标题/摘要/摘录/批注/正文检索并附精准文档与块引用", async () => {
    const sampleDocs = [
        {
            docId: "20261101100000-doc0001",
            title: "Transformer 注意力机制原理解析",
            site: "arxiv.org",
            status: "done",
            summary: "详细拆解自注意力（Self-Attention）的 QKV 缩放点积计算过程。",
            tags: ["深度学习", "NLP"],
            highlights: [
                {
                    blockId: "20261101100500-hl00001",
                    text: "多头注意力允许模型在不同表示子空间联合关注位置信息。",
                    memo: "关键机制：Scaled Dot-Product 除以 sqrt(d_k) 防止梯度消失。",
                },
            ],
        },
        {
            docId: "20261102100000-doc0002",
            title: "咖啡手冲水温控制笔记",
            site: "coffee.example",
            status: "reading",
            summary: "浅烘豆建议 92 度水温。",
            tags: ["生活"],
        },
    ];

    assert.ok(tokenizeQaQuery("以前哪篇文章讲过注意力机制？").includes("注意力机制"));
    const res = searchLibraryEvidence("以前哪篇文章讲过注意力机制？", sampleDocs);
    assert.equal(res.status, "grounded");
    assert.ok(res.citations.length >= 1);
    assert.equal(res.citations[0].docId, "20261101100000-doc0001");
    assert.ok(res.localAnswer.includes("Transformer 注意力机制原理解析"));
    assert.ok(!res.citations.some((c) => c.docId === "20261102100000-doc0002"));

    // 精准批注块定位：批注/摘录命中时直接附带批注块 blockId 与 ((blockId 'title')) 引用
    const memoRes = searchLibraryEvidence("Scaled Dot-Product 梯度消失", sampleDocs);
    assert.equal(memoRes.status, "grounded");
    assert.equal(memoRes.citations[0].blockId, "20261101100500-hl00001");
    assert.equal(memoRes.citations[0].evidenceKind, "memo");
    assert.ok(memoRes.citations[0].blockRef.includes("((20261101100500-hl00001 "));

    // Service 层 0 外网运行（即使 SQLite 部分降级也可回退基于索引摘要检索）
    const fakeIndex = {
        version: 1,
        updatedAt: new Date().toISOString(),
        candidates: {},
        clips: {
            "20261101100000-doc0001": {
                id: "20261101100000-doc0001",
                title: "Transformer 注意力机制原理解析",
                hpath: "/AI/Transformer",
                box: "nb1",
                status: "done",
                url: "",
                site: "arxiv.org",
                tags: ["深度学习"],
                src: "clip",
                time: "20261101100000",
                doneTime: "20261101120000",
                words: 1200,
                minutes: 3,
                priority: 2,
                rating: 5,
                favorite: true,
                surfaced: "",
                summary: "自注意力机制与缩放点积原理。",
                snapshot: "",
                aiTags: [],
                contentType: "article",
                timeSource: "created",
                updated: "20261101120000",
            },
        },
    };

    const offlineServiceRes = await runLocalLibraryQa(
        { pluginInstance: {}, settings: DEFAULT_SETTINGS },
        fakeIndex,
        "自注意力缩放点积",
        {
            loadHighlights: async () => {
                throw new Error("sql offline");
            },
            loadBodyBlocks: async () => [
                {
                    id: "20261101100900-para001",
                    rootId: "20261101100000-doc0001",
                    content: "缩放点积公式中的 sqrt(d_k) 用于抑制内积方差增长。",
                },
            ],
        },
    );
    assert.equal(offlineServiceRes.status, "grounded");
    assert.equal(offlineServiceRes.highlightSqlOk, false);
    assert.equal(offlineServiceRes.bodySqlOk, true);
    assert.ok(offlineServiceRes.partialEvidenceWarning?.includes("摘录/批注索引读取失败"));
    assert.ok(offlineServiceRes.citations.some((c) => c.blockId === "20261101100900-para001"));
});

test("v4 本地有据检索问答（负向）：无依据诚实说明绝不胡编；未配 AI 或无依据时严禁外发 AI 请求", async () => {
    const docs = [
        {
            docId: "20261102100000-doc0002",
            title: "咖啡手冲水温控制笔记",
            status: "reading",
            summary: "浅烘豆建议 92 度水温。",
        },
    ];

    const emptyRes = searchLibraryEvidence("的吗呢？", docs);
    assert.equal(emptyRes.status, "empty_query");
    assert.deepEqual(emptyRes.citations, []);

    const missingRes = searchLibraryEvidence("量子纠缠与超导拓扑", docs);
    assert.equal(missingRes.status, "insufficient");
    assert.deepEqual(missingRes.citations, []);
    assert.ok(missingRes.insufficientReason?.includes("不会为您猜测或编造"));

    // 1) 无依据时，即使开启 AI 也坚决拒绝调用 AI
    let chatCalled = 0;
    const enabledSettings = {
        ...DEFAULT_SETTINGS,
        ai: { ...DEFAULT_SETTINGS.ai, enrichMode: "manual", readerAiEnabled: true },
    };
    const noEvidenceAi = await synthesizeLibraryQaWithAi(
        { pluginInstance: {}, settings: enabledSettings },
        "量子纠缠与超导拓扑",
        [],
        {
            chatFn: async () => {
                chatCalled++;
                return { ok: true, text: "编造答案" };
            },
        },
    );
    assert.equal(noEvidenceAi.ok, false);
    assert.equal(noEvidenceAi.status, "insufficient");
    assert.equal(chatCalled, 0);

    // 2) 未开启/未配置 AI 时拒绝外发，引导本地依据直读
    const disabledSettings = {
        ...DEFAULT_SETTINGS,
        ai: { ...DEFAULT_SETTINGS.ai, enrichMode: "off", readerAiEnabled: false, channel: "siyuan" },
    };
    assert.equal(isLibraryQaAiConfigured(disabledSettings), false);
    const groundedCitations = searchLibraryEvidence("咖啡水温", docs).citations;
    assert.ok(groundedCitations.length >= 1);
    assert.ok(groundedCitations.some((c) => c.evidenceKind === "summary"));
    const unconfiguredAi = await synthesizeLibraryQaWithAi(
        { pluginInstance: {}, settings: disabledSettings },
        "咖啡水温",
        groundedCitations,
        {
            chatFn: async () => {
                chatCalled++;
                return { ok: true, text: "不应触发" };
            },
        },
    );
    assert.equal(unconfiguredAi.ok, false);
    assert.equal(unconfiguredAi.status, "unconfigured");
    assert.equal(chatCalled, 0);

    // 3) 已开启 AI 且显式点击综合总结时，发送严格有据 Prompt 并返回总结
    const prompt = buildLibraryQaAiPrompt("咖啡水温", groundedCitations);
    assert.ok(prompt.includes("严禁补充上述依据之外的外部知识"));
    assert.ok(prompt.includes("[1]"));
    const okAi = await synthesizeLibraryQaWithAi(
        { pluginInstance: {}, settings: enabledSettings },
        "咖啡水温",
        groundedCitations,
        {
            chatFn: async (p) => {
                chatCalled++;
                assert.ok(p.includes("浅烘豆建议 92 度水温"));
                return { ok: true, text: "浅烘豆建议使用 92 度水温 [1]。", destinationLabel: "思源内置 AI" };
            },
        },
    );
    assert.equal(okAi.ok, true);
    assert.equal(okAi.status, "synthesized");
    assert.equal(chatCalled, 1);
    assert.ok(okAi.answer?.includes("[1]"));
});
