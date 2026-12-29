/**
 * 第三版 Wave 2（小驴拾遗）专项回归测试：
 * 1. 「参考备查（reference）」纯收藏零债务模型（0未读/0超龄/0重浮/0doneTime/不搬家/4入口零膨胀/快捷键B）
 * 2. S级阅读与资产修复（只读态TTS/回顶/切模式进度不闪烁、手机底栏防遮挡与远端断点、原生memo零误删、热力图色系一致、收集箱分页）
 * 3. A级专业体验与跨插件断点打通（auto-triage接入、离线队列持久化、AI伴读解耦、微信读书笔记导入、闪卡deckName与回写、打卡真实分钟数与同日多篇累计、读完下一篇写日记）
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerHooks } from "node:module";
import * as sass from "sass-embedded";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-v3-wave2:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-v3-wave2:siyuan") {
            return {
                format: "module",
                shortCircuit: true,
                source: `
                    export const fetchSyncPost = (route, body) => {
                        if (globalThis.__gleanWave2Post) return globalThis.__gleanWave2Post(route, body);
                        return Promise.resolve({ code: 0, data: [] });
                    };
                    export const fetchPost = (route, body) => fetchSyncPost(route, body);
                    export const showMessage = (msg) => {
                        if (globalThis.__gleanWave2Messages) globalThis.__gleanWave2Messages.push(msg);
                    };
                    export const getFrontend = () => "desktop";
                    export const openTab = () => Promise.resolve({});
                    export const openMobileFileById = () => {};
                    export const adaptHotkey = (h) => h;
                    export class Plugin {
                        constructor() { this.data = {}; }
                        async loadData(name) { return this.data[name] ?? null; }
                        async saveData(name, value) { this.data[name] = value; }
                    }
                    export class Dialog { constructor(o) { Object.assign(this, o); } destroy() {} }
                    export class Menu { addItem() {} addSeparator() {} open() {} close() {} }
                `,
            };
        }
        return nextLoad(url, context);
    },
});

const { ATTR, CLIP_STATUSES, canTransition, parseClipAttrs, serializePatch } = await import("../src/domain/schema.ts");
const { pickDaily, pickRandomSurfaceReplacement, staleCandidates } = await import("../src/domain/resurface.ts");
const { pickRoamingArticle } = await import("../src/domain/roaming.ts");
const { aggregateReadingReview, completedReviewItems, computeConversionFunnel, currentCompletionStreak, reviewPeriod } = await import("../src/domain/stats.ts");
const { resolveLibraryShortcut } = await import("../src/domain/library-keyboard.ts");
const { readerShortcut } = await import("../src/domain/reader-shortcuts.ts");
const { evaluateAutoTriage } = await import("../src/domain/auto-triage.ts");
const { detectFormat, parseImport, parseWereadNotes } = await import("../src/domain/importers.ts");
const { buildHighlightFlashcardPayload, DEFAULT_FLASHCARD_DECK_NAME } = await import("../src/domain/highlight-pipeline.ts");
const { batchSetStatusDetailed, captureClip } = await import("../src/services/clip-store.ts");
const { deleteAnnotation } = await import("../src/services/highlights.ts");
const { checkInbox } = await import("../src/services/inbox-service.ts");
const { dispatchHighlightToFlashcard } = await import("../src/services/highlight-pipeline-service.ts");
const { initGleanBridgeCallerProof, clearGleanBridgeCallerProof } = await import("../src/services/bridge-caller-proof.ts");
const { recordReadingDone } = await import("../src/services/checkin-bridge.ts");
const { bindPendingClipPlugin, enqueuePendingClip, getPendingClips, hydratePendingClips } = await import("../src/services/clip-sync-queue.ts");
const { DEFAULT_SETTINGS, normalizeSettings } = await import("../src/services/settings.ts");
const { questionCardEnabled } = await import("../src/services/flashcard-service.ts");
const { articleQuestionEnabled, readerAiEnabled } = await import("../src/services/reader-ai.ts");
const { executeGhostreader } = await import("../src/services/ghostreader-service.ts");

function createMockKernel() {
    const docs = new Map<string, { id: string; box: string; hpath: string; content: string; updated: string }>();
    const blocks = new Map<string, { id: string; root_id: string; box: string; type: string; content: string; markdown: string }>();
    const attrs = new Map<string, Record<string, string>>();
    const calls: Array<{ route: string; body: any }> = [];
    const files = new Map<string, any>();

    const plugin = {
        name: "siyuan-glean",
        settings: structuredClone(DEFAULT_SETTINGS),
        async loadData(name: string) {
            return files.has(name) ? structuredClone(files.get(name)) : null;
        },
        async saveData(name: string, value: unknown) {
            files.set(name, structuredClone(value));
        },
        async removeData(name: string) {
            files.delete(name);
        },
    };

    const addDoc = (id: string, box: string, hpath: string, title: string, docAttrs: Record<string, string> = {}) => {
        docs.set(id, { id, box, hpath, content: title, updated: "20261129001000" });
        attrs.set(id, { ...docAttrs });
    };

    const addBlock = (id: string, rootId: string, box: string, type: string, content: string, markdown: string, blockAttrs: Record<string, string> = {}) => {
        blocks.set(id, { id, root_id: rootId, box, type, content, markdown });
        attrs.set(id, { ...blockAttrs });
    };

    const install = () => {
        globalThis.__gleanWave2Post = async (route: string, body: any) => {
            calls.push({ route, body: structuredClone(body) });
            switch (route) {
                case "/api/attr/getBlockAttrs":
                    return { code: 0, data: structuredClone(attrs.get(body.id) ?? {}) };
                case "/api/attr/batchGetBlockAttrs": {
                    const out: Record<string, Record<string, string>> = {};
                    for (const id of body.ids ?? []) out[id] = structuredClone(attrs.get(id) ?? {});
                    return { code: 0, data: out };
                }
                case "/api/attr/setBlockAttrs": {
                    const cur = attrs.get(body.id) ?? {};
                    for (const [k, v] of Object.entries(body.attrs ?? {})) {
                        if (v === null) delete cur[k];
                        else cur[k] = String(v);
                    }
                    attrs.set(body.id, cur);
                    return { code: 0, data: null };
                }
                case "/api/query/sql": {
                    const stmt = String(body.stmt ?? "");
                    const idMatch = stmt.match(/WHERE id = '([^']+)'/);
                    if (idMatch) {
                        const doc = docs.get(idMatch[1]);
                        return { code: 0, data: doc ? [{ ...doc, type: "d" }] : [] };
                    }
                    return { code: 0, data: [] };
                }
                case "/api/block/deleteBlock":
                    blocks.delete(body.id);
                    attrs.delete(body.id);
                    return { code: 0, data: null };
                case "/api/inbox/getShorthands":
                    if (globalThis.__gleanMockShorthands) {
                        return globalThis.__gleanMockShorthands(body);
                    }
                    return { code: 0, data: { shorthands: [], hasMore: false } };
                case "/api/ai/chatGPT":
                    return { code: 0, data: "Mock AI reply" };
                default:
                    return { code: 0, data: null };
            }
        };
    };

    return { plugin, docs, blocks, attrs, calls, files, addDoc, addBlock, install };
}

test("1. reference 状态定义、零未读/零超龄/零重浮/零 doneTime/不搬家/漫游隔离", async () => {
    assert.ok(CLIP_STATUSES.includes("reference"));
    assert.deepEqual(parseClipAttrs({ [ATTR.status]: "reference" }).status, "reference");
    assert.deepEqual(serializePatch({ status: "reference" }), { [ATTR.status]: "reference" });
    assert.equal(canTransition("inbox", "reference"), true);
    assert.equal(canTransition("later", "reference"), true);
    assert.equal(canTransition("reference", "later"), true);

    const now = new Date(2026, 10, 29, 12, 0, 0);
    const oldTime = "20250101120000";
    const pool = [
        { id: "doc-ref", title: "API 手册", status: "reference", priority: 5, time: oldTime, aiTags: [], lastSurfaced: "", pinned: "20261129", summary: "" },
        { id: "doc-arch", title: "旧归档", status: "archived", priority: 5, time: oldTime, aiTags: [], lastSurfaced: "", summary: "" },
        { id: "doc-later", title: "稍后读", status: "later", priority: 3, time: oldTime, aiTags: [], lastSurfaced: "", summary: "" },
    ];

    // 0 重浮 & 0 超龄
    const daily = pickDaily(pool, [], { count: 5, includeDone: true, now });
    assert.deepEqual(daily.map((p) => p.item.id), ["doc-later"]);
    assert.equal(pickRandomSurfaceReplacement(pool, ["doc-later"], true), null);
    assert.deepEqual(staleCandidates(pool, 30, now).map((i) => i.id), ["doc-later"]);

    // 漫游默认隔离 reference，显式 includeReference=true 时可选
    const roamPool = [
        { id: "doc-ref", title: "参考手册", status: "reference", priority: 5, rating: 5 },
    ];
    assert.equal(pickRoamingArticle(roamPool), null);
    assert.equal(pickRoamingArticle(roamPool, { includeReference: true })?.item.id, "doc-ref");

    // 0 未读红点口径（index.ts / launchpad-badge.ts 一致）
    const unreadDocs = pool.filter((c) => c.status === "inbox" || c.status === "later" || c.status === "reading");
    assert.equal(unreadDocs.some((c) => c.id === "doc-ref"), false);

    // 0 doneTime & 保留原位置不搬家
    const k = createMockKernel();
    k.install();
    const docId = "20261129000001-ref0001";
    k.addDoc(docId, "nb-main", "/工作/技术参考/API手册", "API手册", { [ATTR.status]: "inbox" });
    const res = await batchSetStatusDetailed(k.plugin as any, [docId], "reference");
    assert.equal(res.ok, 1);
    assert.equal(k.attrs.get(docId)?.[ATTR.status], "reference");
    assert.equal(k.attrs.get(docId)?.[ATTR.doneTime], undefined);
    assert.equal(k.docs.get(docId)?.box, "nb-main");
    assert.equal(k.docs.get(docId)?.hpath, "/工作/技术参考/API手册");

    // 不污染阅读统计、连续完成天数与漏斗完成率
    const statsItems = [
        { id: "d1", title: "已完成", site: "a.com", status: "done", words: 1000, minutes: 3, rating: 5, time: "20261128100000", doneTime: "20261129090000", aiTags: [], updated: "20261129090000" },
        { id: "d2", title: "参考手册", site: "docs.a.com", status: "reference", words: 2000, minutes: 5, rating: 0, time: "20261128100000", doneTime: "20261129090000", aiTags: [], updated: "20261129090000" },
    ];
    assert.equal(currentCompletionStreak([statsItems[1]], now), 0);
    const review = aggregateReadingReview(statsItems, now, "week");
    assert.equal(review.completed, 1);
    const completedList = completedReviewItems(statsItems, reviewPeriod("week", now), now);
    assert.equal(completedList.length, 1);
    assert.equal(completedList[0].id, "d1");
    const funnel = computeConversionFunnel({
        c1: { status: "done" },
        c2: { status: "reference" },
    }, {});
    assert.equal(funnel.inProgressCount, 0);
    assert.equal(funnel.completionRate, 1);
});

test("2. 快捷键 B 与 4 入口零膨胀参考·归档 UI 契约", () => {
    // 读库快捷键 B：激活光标设为 reference，未激活光标或 Shift+B 呼出漫游
    assert.deepEqual(resolveLibraryShortcut({ key: "b" }, { cursorActive: true }), { type: "reference" });
    assert.deepEqual(resolveLibraryShortcut({ key: "B" }, { cursorActive: true }), { type: "reference" });
    assert.deepEqual(resolveLibraryShortcut({ key: "b" }, { cursorActive: false }), { type: "roaming" });
    assert.deepEqual(resolveLibraryShortcut({ key: "B", shiftKey: true }, { cursorActive: true }), { type: "roaming" });

    // 阅读器单键 B：设为参考备查
    assert.equal(readerShortcut({ key: "b", mode: "read", focused: true, blocked: false }), "reference");

    const dock = read("src/ui/DockPanel.svelte");
    assert.match(dock, /type MobileNavKey = "triage" \| "list" \| "highlights" \| "archived"/);
    assert.match(dock, /type ArchivedSubFilter = "reference" \| "archived"/);
    assert.match(dock, /let archivedSubFilter = \$state<ArchivedSubFilter>\("reference"\)/);
    assert.match(dock, /selectArchivedSub\("reference"\)/);
    assert.match(dock, /selectArchivedSub\("archived"\)/);
    assert.match(dock, /case "reference":/);

    const mobileBar = read("src/ui/MobileReadingBar.svelte");
    assert.match(mobileBar, /key:\s*"reference"/);
});

test("3. 只读态 TTS/回顶、切模式进度锁定、手机底栏防遮挡与热力图色系统一", async () => {
    const reader = read("src/ui/ReaderTab.svelte") + "\n" + read("src/ui/reader/reader-speech.ts");
    assert.match(reader, /speechBodyText\(\)[\s\S]*?\.protyle-preview:not\(\.fn__none\)/);
    assert.match(reader, /scrollToTop\(\)[\s\S]*?\.protyle-preview:not\(\.fn__none\)/);
    assert.match(reader, /restoreWriteFrozen/);

    const mobileBar = read("src/ui/MobileReadingBar.svelte");
    assert.match(mobileBar, /persistLocalReadingPosition\(true\)/);
    assert.match(mobileBar, /writeClip\(facade\.pluginInstance,\s*docId,\s*\{\s*readingPosition:\s*currentPos,\s*readPoint:\s*currentPos\.blockId\s*\}/);

    const indexScss = read("src/index.scss");
    assert.match(indexScss, /\.protyle\.glean-protyle--has-mobile-bar \.protyle-preview[\s\S]*?padding-bottom:\s*calc\(var\(--glean-protyle-mobile-bottom-pad,\s*84px\) \+ env\(safe-area-inset-bottom, 12px\)\)/);

    const statsScss = read("src/styles/components/stats.scss");
    assert.doesNotMatch(statsScss, /\.glean-stats__legend-swatch\s*\{[^}]*var\(--glean-color-action\)/);
    assert.match(statsScss, /\.glean-stats__legend-swatch--3\s*\{[^}]*var\(--glean-color-data/);

    const compiledCss = (await sass.compileAsync(resolve(root, "src/index.scss"), { style: "compressed" })).css;
    assert.equal((compiledCss.match(/:has\(/g) ?? []).length, 0);
    assert.equal(/(?:^|[},])\s*:root\b/.test(compiledCss), false);
    for (const m of compiledCss.matchAll(/blur\((\d+(?:\.\d+)?)px\)/g)) {
        assert.ok(Number(m[1]) < 15, `Found blur >= 15px: ${m[0]}`);
    }
});

test("4. 保护思源原生 memo：unmark 绝不误删文档原本的原生 memo", async () => {
    const k = createMockKernel();
    k.install();
    const docId = "20261129000001-docmemo";
    const nativeMemoBlockId = "20261129000002-memo001";
    const gleanPlusMemoBlockId = "20261129000003-memo002";

    k.addDoc(docId, "nb-1", "/article", "原文", { [ATTR.status]: "reading" });
    k.addBlock(nativeMemoBlockId, docId, "nb-1", "p", "普通段落", "普通段落", {
        memo: "用户原生的思源批注",
    });
    k.addBlock(gleanPlusMemoBlockId, docId, "nb-1", "p", "带高亮段落", "带高亮段落", {
        "custom-clip-hl-color": "yellow",
        "custom-lv-glean-highlight": "true",
        memo: "原有的原生备注",
    });

    await deleteAnnotation({
        id: nativeMemoBlockId,
        rootId: docId,
        title: "原文",
        text: "普通段落",
        memo: "用户原生的思源批注",
        annotationKind: "native-memo",
        sourceBlockId: nativeMemoBlockId,
        tags: [],
        aiTags: [],
        hpath: "/article",
        box: "nb-1",
        site: "",
        url: "",
    }, "unmark");

    assert.equal(k.attrs.get(nativeMemoBlockId)?.memo, "用户原生的思源批注");
    assert.equal(k.attrs.get(nativeMemoBlockId)?.["custom-clip-unmarked"], "true");
    assert.equal(k.calls.some((c) => c.route === "/api/block/deleteBlock"), false);

    await deleteAnnotation({
        id: gleanPlusMemoBlockId,
        rootId: docId,
        title: "原文",
        text: "带高亮段落",
        memo: "原有的原生备注",
        annotationKind: "glean",
        sourceBlockId: gleanPlusMemoBlockId,
        tags: [],
        aiTags: [],
        hpath: "/article",
        box: "nb-1",
        site: "",
        url: "",
    }, "unmark");

    assert.equal(k.attrs.get(gleanPlusMemoBlockId)?.memo, "原有的原生备注");
    assert.equal(k.attrs.get(gleanPlusMemoBlockId)?.["custom-clip-hl-color"], undefined);
    assert.equal(k.attrs.get(gleanPlusMemoBlockId)?.["custom-lv-glean-highlight"], undefined);
    assert.equal(k.attrs.get(gleanPlusMemoBlockId)?.["custom-clip-unmarked"], "true");
});

test("5. 收集箱完整分页拉取与 auto-triage 日常收录主链路接入", async () => {
    const k = createMockKernel();
    k.install();
    const pages: number[] = [];
    globalThis.__gleanMockShorthands = (body: { page?: number }) => {
        pages.push(Number(body.page ?? 1));
        if (body.page === 2) {
            return {
                code: 0,
                data: {
                    code: 0,
                    data: {
                        pagination: { paginationPageCount: 2, paginationRecordCount: 2 },
                        shorthands: [{ oId: "s-2", shorthandTitle: "Page 2 Item", shorthandURL: "https://example.com/2", shorthandMd: "", shorthandDesc: "", hCreated: "2026-11-29 00:00" }],
                    },
                },
            };
        }
        return {
            code: 0,
            data: {
                code: 0,
                data: {
                    pagination: { paginationPageCount: 2, paginationRecordCount: 2 },
                    shorthands: [{ oId: "s-1", shorthandTitle: "Page 1 Item", shorthandURL: "https://example.com/1", shorthandMd: "", shorthandDesc: "", hCreated: "2026-11-29 00:00" }],
                },
            },
        };
    };
    try {
        const p1 = await checkInbox(1);
        const p2 = await checkInbox(2);
        assert.equal(p1.page?.hasMore, true);
        assert.equal(p2.page?.shorthands[0]?.oId, "s-2");
        assert.deepEqual(pages, [1, 2]);
    } finally {
        delete globalThis.__gleanMockShorthands;
    }

    // auto-triage 接入 captureClip 主链路：docs.* / 手册自动落入 reference
    const refDocId = "20261129000010-autodoc";
    k.addDoc(refDocId, "nb-1", "/docs", "TypeScript 参考手册");
    const capRes = await captureClip(k.plugin as any, refDocId, {
        url: "https://docs.typescriptlang.org/handbook",
        title: "TypeScript 手册",
        markdown: "# TypeScript 手册\n\n类型系统参考指南",
    });
    assert.equal(capRes.captured, true);
    assert.equal(capRes.attrs.status, "reference");
    assert.ok(capRes.attrs.aiTags.includes("参考备查"));

    // auto-triage 纯函数验证
    const triaged = evaluateAutoTriage({ url: "https://github.com/sveltejs/svelte", title: "Svelte Docs" });
    assert.equal(triaged.status, "reference");
    assert.ok(triaged.tags.includes("参考备查"));
});

test("6. 离线队列跨重启持久化、AI伴读解耦与微信读书笔记导入", async () => {
    const k = createMockKernel();
    const origStorage = globalThis.localStorage;
    delete (globalThis as any).localStorage;
    try {
        bindPendingClipPlugin(k.plugin);
        enqueuePendingClip({
            notebookId: "nb-1",
            title: "重启保留测试",
            md: "离线正文",
            url: "https://example.com/offline",
            isUrl: true,
        });
        await new Promise((r) => setTimeout(r, 10));
        const hydrated = await hydratePendingClips(k.plugin);
        assert.equal(hydrated.length, 1);
        assert.equal(hydrated[0].title, "重启保留测试");
        assert.equal(getPendingClips().length, 1);
    } finally {
        bindPendingClipPlugin(null);
        if (origStorage) (globalThis as any).localStorage = origStorage;
    }

    // AI 伴读与问答制卡解耦：enrichMode="off" 不再锁死伴读与制卡
    const decoupledSettings = normalizeSettings({
        ai: {
            enrichMode: "off",
            readerAiEnabled: true,
            questionCardEnabled: true,
            articleQuestionEnabled: true,
        },
    });
    assert.equal(readerAiEnabled(decoupledSettings), true);
    assert.equal(questionCardEnabled(decoupledSettings), true);
    assert.equal(articleQuestionEnabled(decoupledSettings), true);
    k.install();
    const ghostRes = await executeGhostreader("explain", "一段技术文本", undefined, "技术文", undefined, undefined, {
        plugin: k.plugin as any,
        settings: decoupledSettings,
        docId: "20261129000011-ghost01",
    });
    assert.notEqual(ghostRes.skipped, "off");

    // 微信读书笔记 Markdown & JSON 解析
    const wereadMd = `# 《认知觉醒》
作者：周岭

## 划线
> 人与人之间的根本差异是认知能力上的差异。
💭 批注：元认知是核心引擎。
📌 保持耐心，长期主义。
`;
    assert.equal(detectFormat(wereadMd), "weread-notes");
    const parsedMd = parseImport(wereadMd, "auto");
    assert.equal(parsedMd.format, "weread-notes");
    assert.equal(parsedMd.items.length, 1);
    assert.equal(parsedMd.items[0].title, "认知觉醒");
    assert.equal(parsedMd.items[0].author, "周岭");
    assert.equal(parsedMd.items[0].status, "reference");
    assert.equal(parsedMd.items[0].highlights?.length, 2);
    assert.match(parsedMd.items[0].highlights?.[0] ?? "", /💡 元认知是核心引擎/);

    const wereadJson = JSON.stringify({
        book: { title: "深度工作", author: "卡尔·纽波特", bookId: "wr-999" },
        highlights: [
            { markText: "高质量的工作产出 = 时间 × 专注度。", noteText: "减少浅层切换" },
        ],
    });
    assert.equal(detectFormat(wereadJson), "weread-notes");
    const parsedJson = parseWereadNotes(wereadJson);
    assert.equal(parsedJson.items.length, 1);
    assert.equal(parsedJson.items[0].url, "https://weread.qq.com/web/bookDetail/wr-999");
    assert.equal(parsedJson.items[0].author, "卡尔·纽波特");
    assert.match(parsedJson.items[0].highlights?.[0] ?? "", /💡 减少浅层切换/);
});

test("7. 拾遗→小驴闪卡透传目标牌组名 & 拾遗→小驴打卡真实分钟数与同日多篇独立累计", async () => {
    const k = createMockKernel();
    k.install();
    const blockId = "20261129000020-hl00001";
    const docA = "20261129000021-doc000a";
    const docB = "20261129000022-doc000b";
    k.addDoc(docA, "nb-1", "/A", "文章A", { [ATTR.readMinutes]: "12" });
    k.addDoc(docB, "nb-1", "/B", "文章B", { [ATTR.readMinutes]: "18" });
    k.addBlock(blockId, docA, "nb-1", "b", "金句内容", "> 金句内容");

    const cardCalls: any[] = [];
    const checkinBatches: any[] = [];
    const origWindow = globalThis.window;
    const testGleanPlugin = { name: "siyuan-glean", loadData: async () => null, saveData: async () => {} };
    (globalThis as any).window = {
        siyuan: { ws: { app: { plugins: [testGleanPlugin] } } },
        addEventListener: () => {},
        removeEventListener: () => {},
        xiaolvCards: {
            protocol: 1,
            capabilities: ["createCard"],
            whenReady: async () => true,
            hasCapability: (c: string) => c === "createCard",
            createCard: async (opts: any) => {
                cardCalls.push(opts);
                return { ok: true, data: { createdBlockID: "20261129000029-card001", kind: "atomic", enrolled: true } };
            },
        },
        siyuanCheckin: {
            protocol: "siyuan-checkin",
            whenReady: async () => undefined,
            hasCapability: (cap: string) => cap === "items.query" || cap === "events.record.batch",
            queryItems: async () => [{ id: "habit-read-30m", name: "每天阅读 30 分钟", kind: "duration", unit: "分钟" }],
            recordEventsBatch: async (inputs: any[]) => {
                checkinBatches.push(...inputs);
                return inputs.map(() => ({ kind: "recorded" }));
            },
        },
    };
    initGleanBridgeCallerProof(testGleanPlugin);

    try {
        const payload = buildHighlightFlashcardPayload({
            highlightText: "金句内容",
            sourceBlockId: blockId,
            sourceDocId: docA,
            sourceTitle: "文章A标题",
            deckName: "精选认知牌组",
        });
        assert.equal(payload.deckName, "精选认知牌组");
        const cardRes = await dispatchHighlightToFlashcard({
            i18n: { "pipeline.cardCreatedSuccess": "ok" },
            settings: normalizeSettings({ integration: { flashcardDeck: DEFAULT_FLASHCARD_DECK_NAME } }),
        } as any, payload);
        assert.equal(cardRes.success, true);
        assert.equal(cardCalls[0].deckName, "精选认知牌组");
        assert.equal(cardCalls[0].sourceDocId, docA);
        assert.equal(k.attrs.get(blockId)?.[ATTR.gleanCarded], "true");

        // 拾遗 → 打卡：同日两篇文章各自带真实分钟数独立累计，不传错配 "min" 单位
        const now = new Date(2026, 10, 29, 20, 0, 0);
        const rA = await recordReadingDone("habit-read-30m", docA, "文章A", undefined, { now });
        const rB = await recordReadingDone("habit-read-30m", docB, "文章B", 18, { now });
        assert.equal(rA, "recorded");
        assert.equal(rB, "recorded");
        assert.equal(checkinBatches.length, 2);
        assert.equal(checkinBatches[0].value, 12);
        assert.equal(checkinBatches[0].unit, "分钟");
        assert.equal(checkinBatches[0].externalRef, `glean:${docA}:2026-11-29`);
        assert.equal(checkinBatches[1].value, 18);
        assert.equal(checkinBatches[1].unit, "分钟");
        assert.equal(checkinBatches[1].externalRef, `glean:${docB}:2026-11-29`);
    } finally {
        clearGleanBridgeCallerProof(testGleanPlugin);
        (globalThis as any).window = origWindow;
    }

    // 「读完下一篇」必须同步调用统一联动（含打卡与日记同步）
    const readerSrc = read("src/ui/ReaderTab.svelte");
    const doneNextBlock = readerSrc.slice(readerSrc.indexOf("async function doneAndNext"), readerSrc.indexOf("async function setPriority"));
    assert.match(doneNextBlock, /postCompleteClipSideEffects/);
});

test("8. Neon P0/P1/P2 回归：MobileReadingBar body Portal 避让 #mobileBottomBar、只读回顶防隐藏祖先误命中与 UI 打磨", () => {
    const mobileBar = read("src/ui/MobileReadingBar.svelte");
    assert.match(mobileBar, /function portalToBody/);
    assert.match(mobileBar, /use:portalToBody/);
    assert.match(mobileBar, /computeNativeBottomBarOffset/);
    assert.match(mobileBar, /mobileBottomBar/);
    assert.match(mobileBar, /--glean-mobile-bar-bottom/);
    assert.match(mobileBar, /--glean-protyle-mobile-bottom-pad/);
    assert.match(mobileBar, /shortLabelKey/);

    const readerSrc = read("src/ui/ReaderTab.svelte") + "\n" + read("src/ui/reader/reader-speech.ts");
    assert.match(readerSrc, /function isVisibleProtylePane/);
    assert.match(readerSrc, /el\.closest\("\.fn__none"\)/);
    assert.match(readerSrc, /function resolveActiveScrollContainer/);
    assert.match(readerSrc, /scrollToTop\(\)[\s\S]*?resolveActiveScrollContainer/);

    const indexScss = read("src/index.scss");
    assert.match(indexScss, /\.glean-mobile-sheet-backdrop\s*\{[^}]*z-index:\s*var\(--lv-z-modal,\s*1300\)/);
    assert.match(indexScss, /\.glean-action-popover__body \.glean-btn\s*\{[^}]*justify-content:\s*flex-start/);

    const dockSrc = read("src/ui/DockPanel.svelte");
    assert.doesNotMatch(dockSrc, /<span>· \{t\(i18n, "panel\.minutes"/);
    assert.doesNotMatch(dockSrc, /<span>· \{dateStr\}<\/span>/);
});

test("Q-01 拾遗模态/底部抽屉统一到 --lv-z-modal（1300）令牌，不再写死 10000", () => {
    const indexScss = read("src/index.scss");
    assert.match(indexScss, /--glean-z-modal:\s*var\(--lv-z-modal,\s*1300\);/);
    assert.doesNotMatch(indexScss, /--glean-z-modal:\s*10000/);
    assert.doesNotMatch(indexScss, /z-index:\s*10000\b/);
    assert.match(indexScss, /\.glean-mobile-sheet-backdrop\s*\{[^}]*z-index:\s*var\(--lv-z-modal,\s*1300\)/);
    assert.match(indexScss, /\.glean-tag-alias-backdrop\s*\{[^}]*z-index:\s*var\(--glean-z-modal\)/);

    const annotation = read("src/ui/AnnotationEditorDialog.svelte");
    assert.match(annotation, /z-index:\s*var\(--glean-z-modal,\s*1300\);/);
    assert.doesNotMatch(annotation, /10000/);
    assert.match(annotation, /lvSurfaceStack\.push/, "批注编辑模态仍须注册浮层栈以保持 Esc 只关栈顶");
    assert.match(annotation, /installModalFocus/, "批注编辑模态仍须保留焦点陷阱");

    const modalSrc = read("src/index.scss").match(/--glean-z-modal:\s*var\(--lv-z-modal,\s*(\d+)\)/);
    assert.equal(Number(modalSrc?.[1]), 1300);
    assert.ok(Number(modalSrc?.[1]) < 1350, "局部模态层必须低于全生态确认框令牌 1350");
});
