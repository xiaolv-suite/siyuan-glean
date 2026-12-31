import test from "node:test";
import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { compile } from "svelte/compiler";
import { keepNonLegacyWarnings } from "./helpers/svelte-legacy-warnings.mjs";

const require = createRequire(import.meta.url);
require("../public/lv-kit-ai-hub.js");
require("../public/lv-kit-compass.js");
// W5-B3 Stage B: compass 内部经 host.window.__LV_KIT_CHUNKS__ 查找 daily 子分包；
// Node ESM 测试无 window，提供最小 window 桥接预注册的 sharedSlots/chunk 注册表。
if (typeof globalThis.window === "undefined") {
    globalThis.window = { __LV_KIT_CHUNKS__: globalThis.__LV_KIT_CHUNKS__ || {} };
}

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.endsWith("plugin.json")) return { url: "glean-r9:manifest", shortCircuit: true };
        if (specifier === "siyuan") return { url: "glean-r9:siyuan", shortCircuit: true };
        if (specifier === "svelte") return { url: "glean-r9:svelte", shortCircuit: true };
        if (specifier.endsWith(".svelte")) return { url: "glean-r9:svelte-comp", shortCircuit: true };
        if (specifier.endsWith(".scss") || specifier.endsWith(".css")) return { url: "glean-r9:style", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-r9:manifest") {
            return { format: "module", shortCircuit: true, source: "export default { version: '1.4.11', name: 'siyuan-glean' };" };
        }
        if (url === "glean-r9:style") {
            return { format: "module", shortCircuit: true, source: "export default {};" };
        }
        if (url === "glean-r9:siyuan") {
            return {
                format: "module",
                shortCircuit: true,
                source: `
                    export class Plugin {
                        constructor(options) {
                            this.app = options?.app;
                            this.name = options?.name || "siyuan-glean";
                            this.displayName = options?.displayName || "LvGlean";
                            this.i18n = options?.i18n || {};
                            this.eventBus = { on() {}, off() {} };
                        }
                        addIcons() {}
                        addDock() {}
                        addCommand() {}
                        addTopBar() { return { remove() {} }; }
                        addTab() {}
                        openSetting() {}
                        addAgentCapability() {}
                        async loadData(name) {
                            return globalThis.__gleanR9DataLoader ? globalThis.__gleanR9DataLoader(name) : null;
                        }
                        async saveData() {}
                    }
                    export class Dialog {
                        constructor(options) {
                            Object.assign(this, options);
                            const el = {
                                isConnected: true,
                                style: { setProperty() {} },
                                setAttribute() {},
                                hasAttribute: () => false,
                                getAttribute: () => null,
                                querySelector: () => null,
                                querySelectorAll: () => [],
                                contains: () => false,
                                addEventListener() {},
                                removeEventListener() {},
                                classList: { add() {}, remove() {}, contains: () => false },
                                focus() {},
                            };
                            this.element = el;
                        }
                        destroy() {
                            this.element.isConnected = false;
                            if (globalThis.__gleanR9DialogDestroyed) globalThis.__gleanR9DialogDestroyed.push(this);
                        }
                    }
                    export class Menu { addItem() {} addSeparator() {} open() {} close() {} }
                    export const getFrontend = () => "desktop";
                    export const getAllEditor = () => [];
                    export const openTab = async () => ({ id: "tab-r9" });
                    export const openMobileFileById = () => {};
                    export const adaptHotkey = (h) => h;
                    export const fetchPost = () => Promise.resolve({ code: 0, data: [] });
                    export const fetchSyncPost = (...args) => globalThis.__gleanR9Post(...args);
                    export const showMessage = () => {};
                `,
            };
        }
        if (url === "glean-r9:svelte") {
            return {
                format: "module",
                shortCircuit: true,
                source: `export const mount = () => ({}); export const unmount = () => Promise.resolve();`,
            };
        }
        if (url === "glean-r9:svelte-comp") {
            return { format: "module", shortCircuit: true, source: "export default {};" };
        }
        return nextLoad(url, context);
    },
});

const { findBlockIdByTextInDoc } = await import("../src/api/client.ts");
const { recordDailyNoteReading, recordBatchDailyNotePlan } = await import("../src/services/daily-note-service.ts");
const { deleteAnnotation, listLibraryHighlights } = await import("../src/services/highlights.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");
const { renderStructuredOutlineMarkdown } = await import("../src/domain/highlight-outline.ts");
const { dispatchUnifiedAiChat } = await import("../src/services/ai-gateway.ts");
const { lvAi } = await import("../src/libs/notice.ts");
const { invalidateTodayDailyNoteCache } = await import("../src/libs/lv-notice-kit.ts");
const { LaunchpadBadgeCoordinator } = await import("../src/coordinators/launchpad-badge.ts");
const { default: LvGleanPlugin } = await import("../src/index.ts");

// B1 3.9 加密本 fail-closed 夹具：测试宿主明确声明为 3.9，加密本查询得到“无加密本”后正常放行。
globalThis.siyuan = {
    ...(globalThis.siyuan || {}),
    config: {
        ...(globalThis.siyuan?.config || {}),
        system: { ...(globalThis.siyuan?.config?.system || {}), kernelVersion: "3.9.0" },
    },
};

test("P1-R9-GLEAN-2: findBlockIdByTextInDoc 优先命中叶子正文块（含代码块 c）并按上下文/顺序消歧重复文本", async () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE blocks (id TEXT PRIMARY KEY, content TEXT, type TEXT, root_id TEXT, sort INTEGER)");

    const docId = "20261125130000-doc0001";
    const listId = "20261125130001-list001";
    const itemId = "20261125130002-item001";
    const p1Id = "20261125130003-para001";
    const p2Id = "20261125130004-para002";
    const codeId = "20261125130005-code001";

    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?)").run(listId, "重复段落文本", "l", docId, 1);
    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?)").run(itemId, "重复段落文本", "i", docId, 2);
    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?)").run(p1Id, "甲段前缀 重复段落文本 甲段后缀", "p", docId, 3);
    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?)").run(p2Id, "乙段前缀 重复段落文本 乙段后缀", "p", docId, 4);
    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?)").run(codeId, "const gleanToken = 42;", "c", docId, 5);

    globalThis.__gleanR9Post = async (route, body) => {
        if (route === "/api/query/sql") {
            return { code: 0, data: db.prepare(body.stmt).all() };
        }
        return { code: 0, data: null };
    };

    try {
        // 1. 即使外层列表 l/i sort 更小，也必须命中叶子 p 块
        assert.equal(await findBlockIdByTextInDoc(docId, "重复段落文本"), p1Id);

        // 2. 支持代码块 type='c' 反查
        assert.equal(await findBlockIdByTextInDoc(docId, "const gleanToken = 42;"), codeId);

        // 3. 上下文消歧命中第二处重复块
        assert.equal(
            await findBlockIdByTextInDoc(docId, "重复段落文本", {
                contextBefore: "乙段前缀 ",
                contextAfter: " 乙段后缀",
            }),
            p2Id,
        );

        // 4. 仅靠出现顺序消歧命中第二处重复块
        assert.equal(await findBlockIdByTextInDoc(docId, "重复段落文本", { occurrenceIndex: 1 }), p2Id);
    } finally {
        delete globalThis.__gleanR9Post;
        delete globalThis.fetchSyncPost;
    }
});

test("P1-R9-GLEAN-2: 日记首次回写使用 dataType: 'markdown' 而非 dom", async () => {
    const docId = "20261125131000-art0001";
    const dailyId = "20261125131001-daily01";
    const headingId = "20261125131002-head001";
    const insertedPayloads = [];

    globalThis.fetchSyncPost = (...args) => globalThis.__gleanR9Post(...args);
    globalThis.__gleanR9Post = async (route, body) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "nb-1", name: "DailyNote", closed: false }] } };
        }
        if (route === "/api/filetree/createDailyNote") {
            return { code: 0, data: { id: dailyId } };
        }
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes(`id = '${docId}'`)) {
                return { code: 0, data: [{ id: docId, content: "测试文章", hpath: "/测试文章", box: "nb-1", updated: "20261125131000" }] };
            }
            if (stmt.includes("SELECT box FROM blocks") && stmt.includes(dailyId)) {
                return { code: 0, data: [{ box: "nb-plain" }] };
            }
            if (stmt.includes("count(1) as cnt")) {
                // 今日日记探针的同日文档计数查询：首次建档应为 0，返回 id 行会被判为 same-day-count-failed
                return { code: 0, data: [{ cnt: 0 }] };
            }
            if (stmt.includes(dailyId) && stmt.includes("🐴 小驴记录")) {
                return { code: 0, data: [{ id: headingId, type: "h", subtype: "h4", content: "🐴 小驴记录" }] };
            }
            if (stmt.includes("custom-dailynote-") || stmt.includes("daily note")) {
                return { code: 0, data: [{ id: dailyId }] };
            }
            return { code: 0, data: [] };
        }
        if (route === "/api/block/getBlockDOM") {
            return { code: 0, data: { id: body?.id } };
        }
        if (route === "/api/attr/getBlockAttrs") {
            return { code: 0, data: { "custom-clip-status": "done" } };
        }
        if (route === "/api/block/getChildBlocks") {
            return { code: 0, data: [] };
        }
        if (route === "/api/block/insertBlock") {
            insertedPayloads.push(body);
            return { code: 0, data: [{ doOperations: [{ id: "20261125131003-entry01" }] }] };
        }
        if (route === "/api/attr/setBlockAttrs") {
            return { code: 0, data: null };
        }
        return { code: 0, data: null };
    };

    try {
        invalidateTodayDailyNoteCache();
        const res = await recordDailyNoteReading("nb-1", docId);
        assert.equal(res.ok, true);
        assert.equal(insertedPayloads.length, 1);
        assert.equal(insertedPayloads[0].dataType, "markdown", "首次插入日记必须使用 dataType: 'markdown'");
        assert.equal(insertedPayloads[0].previousID, headingId);
    } finally {
        invalidateTodayDailyNoteCache();
        delete globalThis.__gleanR9Post;
        delete globalThis.fetchSyncPost;
    }
});

test("R10-GLEAN-1: 今日日记写入统一经 ensureXiaolvDiaryZone 落入 #### 🐴 小驴记录，绝不乱匹配用户「阅读」标题或裸建顶层标题", async () => {
    const docId1 = "20261126020000-art0001";
    const docId2 = "20261126020000-art0002";
    const dailyId = "20261126020001-daily01";
    const userHeadingId = "20261126020002-userh01";
    const zoneHeadingId = "20261126020003-zoneh01";
    const entryBlockIds = ["20261126020004-ent0001", "20261126020005-ent0002"];

    const sqlQueries = [];
    const appendedPayloads = [];
    const insertedPayloads = [];
    const attrCalls = [];
    let zoneCreated = false;
    const zoneChildren = [{ id: userHeadingId, type: "h", subtype: "h2", content: "英语阅读笔记", markdown: "## 英语阅读笔记" }];

    globalThis.fetchSyncPost = (...args) => globalThis.__gleanR9Post(...args);
    globalThis.__gleanR9Post = async (route, body) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "nb-1", name: "DailyNote", closed: false }] } };
        }
        if (route === "/api/filetree/createDailyNote") {
            return { code: 0, data: { id: dailyId } };
        }
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            sqlQueries.push(stmt);
            if (stmt.includes(`id = '${docId1}'`)) {
                return { code: 0, data: [{ id: docId1, content: "文章一", hpath: "/文章一", box: "nb-1", updated: "20261126020000" }] };
            }
            if (stmt.includes(`id = '${docId2}'`)) {
                return { code: 0, data: [{ id: docId2, content: "文章二", hpath: "/文章二", box: "nb-1", updated: "20261126020000" }] };
            }
            if (stmt.includes("SELECT box FROM blocks") && stmt.includes(dailyId)) {
                return { code: 0, data: [{ box: "nb-plain" }] };
            }
            if (stmt.includes("count(1) as cnt")) {
                // 今日日记探针的同日文档计数查询：已存在 1 篇今日日记，不能返回 id 行
                return { code: 0, data: [{ cnt: 1 }] };
            }
            if (stmt.includes("custom-dailynote-") || stmt.includes("daily note")) {
                return { code: 0, data: [{ id: dailyId }] };
            }
            return { code: 0, data: [] };
        }
        if (route === "/api/attr/getBlockAttrs") {
            if (body?.id === zoneHeadingId) return { code: 0, data: { "custom-lv-diary-zone": "1", fold: "1" } };
            return { code: 0, data: { "custom-clip-status": "reading" } };
        }
        if (route === "/api/block/getChildBlocks") {
            return { code: 0, data: [...zoneChildren] };
        }
        if (route === "/api/block/appendBlock") {
            appendedPayloads.push(body);
            zoneCreated = true;
            zoneChildren.push({
                id: zoneHeadingId,
                type: "h",
                subtype: "h4",
                content: "🐴 小驴记录",
                markdown: String(body?.data ?? ""),
                ial: '{: custom-lv-diary-zone="1" }',
            });
            return { code: 0, data: [{ doOperations: [{ id: zoneHeadingId }] }] };
        }
        if (route === "/api/block/insertBlock") {
            insertedPayloads.push(body);
            const newId = entryBlockIds[insertedPayloads.length - 1] || `20261126020099-ent000${insertedPayloads.length}`;
            zoneChildren.push({ id: newId, type: "l", content: String(body?.data ?? "") });
            return { code: 0, data: [{ doOperations: [{ id: newId }] }] };
        }
        if (route === "/api/attr/setBlockAttrs") {
            attrCalls.push(body);
            return { code: 0, data: null };
        }
        return { code: 0, data: null };
    };

    try {
        invalidateTodayDailyNoteCache();
        const res = await recordBatchDailyNotePlan("nb-1", [docId1, docId2], { sectionHeader: "### 🎯 忽略此旁路标题" });
        assert.equal(res.ok, true);
        assert.equal(res.count, 2);

        // 1. 严禁出现宽泛 LIKE '%阅读%' 匹配用户标题的 SQL
        assert.equal(sqlQueries.some((q) => q.includes("LIKE '%阅读%'") || q.includes("LIKE '%今日阅读%'")), false);

        // 2. appendBlock 仅用于 ensureXiaolvDiaryZone 创建 #### 🐴 小驴记录，绝不裸建顶层自定义标题
        assert.equal(appendedPayloads.length, 1);
        assert.match(String(appendedPayloads[0].data), /^#### 🐴 小驴记录/);
        assert.equal(zoneCreated, true);

        // 3. 两条记录全部经 insertBlock 依次落入小驴记录折叠区（首条紧跟 zoneHeadingId，次条紧跟首条记录）
        assert.equal(insertedPayloads.length, 2);
        assert.equal(insertedPayloads[0].previousID, zoneHeadingId);
        assert.equal(insertedPayloads[1].previousID, entryBlockIds[0]);
        assert.notEqual(insertedPayloads[0].previousID, userHeadingId);

        // 4. 两条记录均写入统一 buildXiaolvLifeLogAttrs(...) + custom-glean-reading-doc 属性
        const entry1Attrs = attrCalls.find((c) => c.id === entryBlockIds[0])?.attrs;
        const entry2Attrs = attrCalls.find((c) => c.id === entryBlockIds[1])?.attrs;
        assert.equal(entry1Attrs?.["custom-lv-lifelog"], "1");
        assert.equal(entry1Attrs?.["custom-lv-source"], "siyuan-glean");
        assert.equal(entry1Attrs?.["custom-lv-module"], "reading");
        assert.equal(entry1Attrs?.["custom-glean-reading-doc"], docId1);
        assert.equal(entry2Attrs?.["custom-lv-lifelog"], "1");
        assert.equal(entry2Attrs?.["custom-glean-reading-doc"], docId2);

        // 5. ResurfaceView.svelte 也不再向 recordBatchDailyNotePlan 传入 sectionHeader
        const resurfaceSrc = readFileSync(new URL("../src/ui/ResurfaceView.svelte", import.meta.url), "utf8");
        assert.equal(/recordBatchDailyNotePlan\([^)]*sectionHeader/.test(resurfaceSrc), false);
    } finally {
        invalidateTodayDailyNoteCache();
        delete globalThis.__gleanR9Post;
        delete globalThis.fetchSyncPost;
    }
});

test("P1-R9-GLEAN-2: 全库高亮单篇原文档缺失降级为「原文档已删」不拖垮整页，且支持清理死高亮卡片", async () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE blocks (id TEXT PRIMARY KEY, content TEXT, markdown TEXT, type TEXT, root_id TEXT, box TEXT, hpath TEXT, updated TEXT, tag TEXT, ial TEXT, sort INTEGER)");

    const liveDocId = "20261125132000-live001";
    const deadDocId = "20261125132001-dead001";
    const dailyDocId = "20261125132002-daily01";
    const liveQuoteId = "20261125132003-lq00001";
    const orphanWhaleId = "20261125132004-ow00001";
    const deadSourceBlockId = "20261125132005-ds00001";

    const attrs = new Map([
        [liveDocId, { "custom-clip-status": "later", "custom-clip-url": "https://live.example.com" }],
        [orphanWhaleId, {
            "custom-siyuan-comment": "true",
            "custom-comment-source": deadSourceBlockId,
            "custom-comment-text": "孤儿批注原句",
        }],
    ]);

    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
        liveDocId, "正常文章", "正文", "d", liveDocId, "nb-1", "/正常文章", "20261125132000", "",
        '{: custom-clip-status="later" custom-clip-url="https://live.example.com"}', 0,
    );
    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
        liveQuoteId, "正常引述", "> 正常引述", "b", liveDocId, "nb-1", "/正常文章", "20261125132003", "",
        '{: custom-clip-highlight="yellow"}', 1,
    );
    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
        dailyDocId, "2026-11-25", "", "d", dailyDocId, "nb-1", "/daily/2026-11-25", "20261125132002", "", "{}", 0,
    );
    db.prepare("INSERT INTO blocks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
        orphanWhaleId, "批注思考", "批注思考", "p", dailyDocId, "nb-1", "/daily/2026-11-25", "20261125132004", "",
        `{: custom-siyuan-comment="true" custom-comment-source="${deadSourceBlockId}" custom-comment-text="孤儿批注原句"}`, 2,
    );

    const files = new Map();
    const plugin = {
        async loadData(name) { return structuredClone(files.get(name)); },
        async saveData(name, val) { files.set(name, structuredClone(val)); },
    };

    let deletedIds = [];
    globalThis.__gleanR9Post = async (route, body) => {
        if (route === "/api/query/sql") {
            return { code: 0, data: db.prepare(body.stmt).all() };
        }
        if (route === "/api/attr/batchGetBlockAttrs") {
            return {
                code: 0,
                data: Object.fromEntries(body.ids.filter((id) => attrs.has(id)).map((id) => [id, attrs.get(id)])),
            };
        }
        if (route === "/api/block/deleteBlock") {
            deletedIds.push(body.id);
            db.prepare("DELETE FROM blocks WHERE id = ?").run(body.id);
            return { code: 0, data: [] };
        }
        return { code: 0, data: null };
    };

    try {
        const items = await listLibraryHighlights(plugin, structuredClone(DEFAULT_SETTINGS));
        assert.ok(items.some((i) => i.id === liveQuoteId), "正常文章的高亮必须照常加载");
        const orphan = items.find((i) => i.id === orphanWhaleId);
        assert.ok(orphan, "原文档已删的跨文档孤儿批注应降级保留在列表中");
        assert.equal(orphan.sourceMissing, true, "孤儿批注必须标记 sourceMissing=true");

        // 模拟缺失根文档的死卡片在删除时不会因块不存在而报错卡死
        await deleteAnnotation({
            ...orphan,
            id: deadDocId,
            commentBlockId: orphanWhaleId,
            sourceBlockId: deadSourceBlockId,
        }, "delete-block");
        assert.ok(deletedIds.includes(orphanWhaleId), "应允许一键清理死高亮卡片");

        // 若目标块在内核也已彻底不存在，清理仍不得抛错阻断前端移除卡片
        globalThis.__gleanR9Post = async (route) => {
            if (route === "/api/block/deleteBlock") return { code: -1, msg: "block not found" };
            return { code: 0, data: null };
        };
        await assert.doesNotReject(() => deleteAnnotation(orphan, "delete-block"));
    } finally {
        delete globalThis.__gleanR9Post;
        delete globalThis.fetchSyncPost;
    }
});

test("P2-R9-GLEAN: renderStructuredOutlineMarkdown 对多行批注与追记逐行加 '> ' 防语法断裂", () => {
    const md = renderStructuredOutlineMarkdown({
        docId: "20261125133000-root001",
        docTitle: "多行批注测试",
        totalHighlights: 1,
        sections: [{
            heading: { id: "20261125133001-h000001", text: "章节一", level: 2 },
            highlights: [{
                id: "20261125133002-hl00001",
                rootId: "20261125133000-root001",
                text: "引文第一行\n引文第二行",
                markdown: "> 引文第一行\n> 引文第二行",
                memo: "批注第一行\n批注第二行",
                replies: [{ id: "r1", md: "追评第一行\n追评第二行" }],
                title: "多行批注测试",
                box: "nb-1",
                hpath: "/测试",
                site: "",
                tags: [],
                aiTags: [],
                url: "",
                source: { content: "", markdown: "", type: "b", highlight: "" },
            }],
        }],
    });

    assert.ok(md.includes("> 引文第一行\n> 引文第二行"));
    assert.ok(md.includes("> 💭 *思考批注：批注第一行*\n> 批注第二行"));
    assert.ok(md.includes("> 💬 *追评：追评第一行*\n> 追评第二行"));
});

test("P1-R9-GLEAN-3: ai-gateway 不再判已剥离的 lvAi.getConfig()?.apiKey，hasSecret/endpoint 可直通 lvAi.chat", async () => {
    const origFetch = globalThis.fetch;
    const origWindow = globalThis.window;
    const origStorage = globalThis.localStorage;
    const prevCfg = lvAi.getConfig?.();

    const lsMap = new Map();
    globalThis.localStorage = {
        getItem: (k) => lsMap.get(k) ?? null,
        setItem: (k, v) => { lsMap.set(k, String(v)); },
        removeItem: (k) => { lsMap.delete(k); },
    };

    let calledAuth = "";
    const hostSecrets = { items: [] };
    globalThis.fetch = async (url, opts) => {
        const href = String(url);
        if (href.includes("/api/system/getConf")) {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    code: 0,
                    data: { conf: { secrets: { items: hostSecrets.items.map((it) => ({ ...it })) } } },
                }),
            };
        }
        if (href.includes("/api/setting/setSecrets")) {
            const payload = JSON.parse(opts?.body || "{}");
            hostSecrets.items = Array.isArray(payload.items) ? payload.items.map((it) => ({ ...it })) : [];
            return {
                ok: true,
                status: 200,
                json: async () => ({ code: 0, data: { items: hostSecrets.items.map((it) => ({ ...it })) } }),
            };
        }
        if (href.includes("/chat/completions")) {
            calledAuth = opts.headers.Authorization;
            return {
                ok: true,
                status: 200,
                json: async () => ({ choices: [{ message: { content: "网关成功返回" } }] }),
            };
        }
        return {
            ok: true,
            status: 200,
            json: async () => ({ code: 0, data: null }),
        };
    };

    try {
        // 模拟真实浏览器环境：setConfig 会剥离明文 apiKey，宿主安全库写入后仅留 hasSecret=true + endpoint
        globalThis.window = { siyuan: { config: { secrets: { items: [] } } } };
        lvAi.setConfig({
            endpoint: "https://api.example.com/v1",
            apiKey: "sk-stripped-from-getconfig",
            model: "test-model",
        });
        await lvAi.waitForLegacyMigration?.();
        await new Promise((r) => setTimeout(r, 20));
        const cfg = lvAi.getConfig();
        assert.equal(cfg?.apiKey, undefined, "浏览器态 getConfig() 已剥离明文 apiKey");
        assert.equal(
            hostSecrets.items.some((it) => it.name === "lv_ai_secret_tier2_apikey" && it.value === "sk-stripped-from-getconfig"),
            true,
            "setConfig 必须经 secret-host 将 Key 写入宿主 /api/setting/setSecrets 槽位",
        );
        assert.equal(cfg?.hasSecret, true);

        const res = await dispatchUnifiedAiChat({ getSecret: () => "" }, DEFAULT_SETTINGS, "测试无明文apiKey配置");
        assert.equal(res.ok, true);
        assert.equal(res.source, "gateway");
        assert.equal(res.text, "网关成功返回");
        assert.equal(calledAuth, "Bearer sk-stripped-from-getconfig");
    } finally {
        globalThis.fetch = origFetch;
        globalThis.window = origWindow;
        globalThis.localStorage = origStorage;
        if (prevCfg) lvAi.setConfig(prevCfg);
    }
});

test("P1-R9-GLEAN-3: LvGleanPlugin 支持停用->重启用重建 disposer，onunload 关闭 6 个 DialogSingleton 并补全 uninstall()", async () => {
    const origDocument = globalThis.document;
    const origWindow = globalThis.window;
    const origHTMLElement = globalThis.HTMLElement;
    const origSVGElement = globalThis.SVGElement;
    const origCustomEvent = globalThis.CustomEvent;

    class FakeHTMLElement {
        className = "";
        style = { setProperty() {} };
        isConnected = true;
        classList = { add() {}, remove() {}, contains: () => false };
        setAttribute() {}
        hasAttribute() { return false; }
        getAttribute() { return null; }
        append() {}
        appendChild(c) { return c; }
        querySelector() { return null; }
        querySelectorAll() { return []; }
        contains() { return false; }
        addEventListener() {}
        removeEventListener() {}
        remove() {}
        focus() {}
    }
    globalThis.HTMLElement = FakeHTMLElement;
    globalThis.SVGElement = FakeHTMLElement;
    globalThis.CustomEvent = class FakeCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
    globalThis.document = {
        createElement: () => new FakeHTMLElement(),
        body: new FakeHTMLElement(),
        activeElement: null,
        dispatchEvent() {},
        addEventListener() {},
        removeEventListener() {},
        querySelector: () => null,
        documentElement: new FakeHTMLElement(),
    };
    globalThis.window = {
        addEventListener() {},
        removeEventListener() {},
        setTimeout,
        clearTimeout,
        innerWidth: 1280,
        innerHeight: 800,
    };
    globalThis.__gleanR9DialogDestroyed = [];
    try {
        const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });

        // 打开内置弹窗单例验证 onunload 关闭全部 6 个单例
        plugin.openOnboarding();
        plugin.openWorkbenchPopup();
        plugin.openMobileWorkbenchSingleton?.(undefined);
        plugin.openMigrate();
        plugin.openImport();
        plugin.openSettings();

        assert.equal(globalThis.__gleanR9DialogDestroyed.length, 0);
        await plugin.onunload();
        assert.equal(plugin.disposer.isDisposed, true);
        assert.equal(globalThis.__gleanR9DialogDestroyed.length, 6, "onunload 必须关闭全部 6 个 DialogSingleton");

        // 停用后重新启用：onload() 必须重建 disposer 防止新注册资源自毁
        globalThis.__gleanR9Post = async () => ({ code: 0, data: [] });
        await plugin.onload();
        assert.equal(plugin.disposer.isDisposed, false, "重新启用 onload 后 disposer 必须为可用态");
        let firedAfterReload = 0;
        plugin.disposer.add(() => { firedAfterReload += 1; });
        assert.equal(firedAfterReload, 0, "新 disposer 不得立即自毁");

        assert.equal(typeof plugin.uninstall, "function", "必须补全 uninstall() 生命周期钩子");
        await plugin.uninstall();
        assert.equal(firedAfterReload, 1);
        assert.equal(plugin.disposer.isDisposed, true);
    } finally {
        globalThis.document = origDocument;
        globalThis.window = origWindow;
        globalThis.HTMLElement = origHTMLElement;
        globalThis.SVGElement = origSVGElement;
        globalThis.CustomEvent = origCustomEvent;
        delete globalThis.__gleanR9DialogDestroyed;
        delete globalThis.__gleanR9Post;
        delete globalThis.fetchSyncPost;
    }
});

test("P2-R9-GLEAN: LaunchpadBadgeCoordinator 剪贴板使用 normalizeUrl 校验，非法链接不伪造为 URL 剪藏", async () => {
    const origNav = globalThis.navigator;
    const createdPayloads = [];
    Object.defineProperty(globalThis, "navigator", {
        value: { clipboard: { readText: async () => "https://   not-a-valid-url" } },
        configurable: true,
    });
    globalThis.__gleanR9Post = async (route, body) => {
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: "nb-1", name: "测试", closed: false }] } };
        }
        if (route === "/api/filetree/createDocWithMd") {
            createdPayloads.push(body);
            return { code: 0, data: "20261125134000-clip001" };
        }
        if (route === "/api/export/exportMdContent") return { code: 0, data: { content: "text" } };
        if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
        if (route === "/api/attr/setBlockAttrs") return { code: 0, data: null };
        if (route === "/api/query/sql") return { code: 0, data: [{ id: "20261125134000-clip001", content: "clip", hpath: "/剪藏/clip", box: "nb-1", updated: "20261125134000" }] };
        return { code: 0, data: null };
    };

    try {
        const coordinator = new LaunchpadBadgeCoordinator({
            plugin: { loadData: async () => undefined, saveData: async () => {} },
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
        assert.equal(createdPayloads.length, 1);
        assert.ok(!createdPayloads[0].markdown.startsWith("[来源链接]("), "含空白的非法 URL 不得按 URL 模板创建");
    } finally {
        if (origNav === undefined) delete globalThis.navigator;
        else Object.defineProperty(globalThis, "navigator", { value: origNav, configurable: true });
        delete globalThis.__gleanR9Post;
        delete globalThis.fetchSyncPost;
    }
});

test("R9 静态与 Svelte 编译守门: 预览定位、双视图同步、只读拦截、IME 守卫、打印隐藏与多行摘录转义", () => {
    const readerSrc = readFileSync(new URL("../src/ui/ReaderTab.svelte", import.meta.url), "utf8");
    const highlightSrc = readFileSync(new URL("../src/ui/HighlightView.svelte", import.meta.url), "utf8");
    const searchSrc = readFileSync(new URL("../src/ui/ReaderSearch.svelte", import.meta.url), "utf8");
    const scssSrc = readFileSync(new URL("../src/index.scss", import.meta.url), "utf8");

    // 1. Svelte 零警告编译
    for (const [name, src] of [["ReaderTab.svelte", readerSrc], ["HighlightView.svelte", highlightSrc], ["ReaderSearch.svelte", searchSrc]]) {
        const compiled = compile(src, { filename: name, generate: "client", warningFilter: keepNonLegacyWarnings });
        assert.deepEqual(compiled.warnings, [], `${name} 编译不得产生警告`);
    }

    // 2. P1-R9-GLEAN-1: 预览态 [id] 定位 & ReaderSearch 传 contextKey/docId/mode/stage
    assert.match(readerSrc, /\.protyle-preview:not\(\.fn__none\) \.b3-typography \[id=/);
    assert.match(readerSrc, /<ReaderSearch[\s\S]*?\{docId\}[\s\S]*?\{mode\}[\s\S]*?stage=\{protyleStage\}/);

    // 3. P1-R9-GLEAN-2: cycleHighlightColor 走 setAnnotationColor + 双视图同步 glean:data-changed
    assert.match(readerSrc, /await setAnnotationColor\(item, next\)/);
    assert.match(highlightSrc, /document\.addEventListener\("glean:data-changed", onDataChanged\)/);

    // 4. P1-R9-GLEAN-3: 只读文档判据与拦截 + IME 守卫 + @media print
    assert.match(readerSrc, /protyle\?\.disabled/);
    assert.match(readerSrc, /custom-sy-readonly/);
    assert.match(readerSrc, /custom-siyuan-readonly/);
    assert.match(readerSrc, /contenteditable='false'/);
    assert.match(readerSrc, /ensureWritableDoc/);

    const readerImeCount = (readerSrc.match(/isComposing \|\| (?:e|event)\.keyCode === 229/g) ?? []).length;
    assert.ok(readerImeCount >= 5, `ReaderTab IME 守卫数量不足: ${readerImeCount}`);
    const highlightImeCount = (highlightSrc.match(/isComposing \|\| (?:e|event)\.keyCode === 229/g) ?? []).length;
    assert.ok(highlightImeCount >= 4, `HighlightView IME 守卫数量不足: ${highlightImeCount}`);

    assert.match(scssSrc, /@media print[\s\S]*?\.glean-reading-context-host[\s\S]*?display:\s*none\s*!important/);

    // 5. P2-R9-GLEAN: 分色与全量复制逐行加 >
    assert.match(highlightSrc, /item\.text\.split\(\/\\r\?\\n\/\)\.map\(\(l\) => `> \$\{l\}`\)\.join\("\\n"\)/);
    assert.match(readerSrc, /hl\.text\.split\(\/\\r\?\\n\/\)\.map\(\(line\) => `> \$\{line\}`\)\.join\("\\n"\)/);
});
