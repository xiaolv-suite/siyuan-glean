import test from "node:test";
import assert from "node:assert/strict";

interface Registered {
    name: string;
    config: {
        title?: string;
        description: string;
        inputSchema: {
            type: string;
            required: string[];
            additionalProperties: boolean;
            properties: Record<string, any>;
        };
        effects: Record<string, boolean>;
        actionEffects: Record<string, Record<string, boolean>>;
    };
    handler: (input: Record<string, unknown>) => Promise<any>;
}

const ACTIONS = ["stats", "list_inbox", "search_items", "get_item"];
const SECRET_TOKEN = "TOPRIVATE_MCP_TOKEN_9f8e7d6c5b4a";
const SECRET_AUTH = "Authorization: Bearer TOP_SECRET_BEARER_123456 sk-abcdefghijklmnopqrstuvwxyz";
let importSeq = 0;

function todayStampLocal(now: Date = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}

function makeFixture() {
    const today = todayStampLocal();
    const longSummary = "长摘要核心：" + "摘".repeat(2100) + "SUMMARY_TAIL_SECRET";
    const longBody = "正文开头：" + "文".repeat(2600) + "BODY_TAIL_SECRET";
    const attrsByDoc: Record<string, Record<string, string>> = {
        "doc-inbox-1": {
            "custom-clip-status": "inbox",
            "custom-clip-url": "https://example.com/a",
            "custom-clip-site": "example.com",
            "custom-clip-author": "张三",
            "custom-clip-time": "20200101080000",
            "custom-clip-words": "1200",
            "custom-clip-minutes": "4",
            "custom-clip-priority": "5",
            "custom-clip-rating": "4",
            "custom-clip-favorite": "true",
            "custom-clip-ai-tags": "效率,阅读",
            "custom-clip-summary": longSummary,
            "custom-clip-src": "web-clipper",
            "custom-clip-content-type": "fulltext",
            "custom-clip-time-source": "source",
            "custom-clip-last-surfaced": "",
            "custom-clip-pinned": "",
        },
        "doc-inbox-2": {
            "custom-clip-status": "inbox",
            "custom-clip-url": "https://mp.weixin.qq.com/s/xyz",
            "custom-clip-site": "mp.weixin.qq.com",
            "custom-clip-author": "李四",
            "custom-clip-time": "20261227080000",
            "custom-clip-words": "300",
            "custom-clip-minutes": "1",
            "custom-clip-priority": "3",
            "custom-clip-rating": "0",
            "custom-clip-ai-tags": "生活",
            "custom-clip-summary": "短摘要乙",
            "custom-clip-src": "inbox",
            "custom-clip-content-type": "link",
            "custom-clip-time-source": "capture",
        },
        "doc-later-1": {
            "custom-clip-status": "later",
            "custom-clip-url": "https://example.com/later",
            "custom-clip-site": "example.com",
            "custom-clip-author": "王五",
            "custom-clip-time": "20261226080000",
            "custom-clip-words": "800",
            "custom-clip-minutes": "2",
            "custom-clip-priority": "4",
            "custom-clip-rating": "3",
            "custom-clip-ai-tags": "效率",
            "custom-clip-src": "web-clipper",
            "custom-clip-last-surfaced": today,
        },
        "doc-reading-1": {
            "custom-clip-status": "reading",
            "custom-clip-url": "https://example.com/reading",
            "custom-clip-site": "example.com",
            "custom-clip-author": "赵六",
            "custom-clip-time": "20261225080000",
            "custom-clip-words": "600",
            "custom-clip-minutes": "2",
            "custom-clip-priority": "3",
            "custom-clip-rating": "0",
            "custom-clip-summary": "阅读中摘要",
            "custom-clip-src": "manual",
        },
        "doc-done-1": {
            "custom-clip-status": "done",
            "custom-clip-url": "https://example.com/done",
            "custom-clip-site": "example.com",
            "custom-clip-author": "钱七",
            "custom-clip-time": "20261224080000",
            "custom-clip-words": "500",
            "custom-clip-minutes": "2",
            "custom-clip-priority": "3",
            "custom-clip-rating": "5",
            "custom-clip-summary": "已读摘要",
            "custom-clip-src": "import-pocket",
        },
        "doc-archived-1": {
            "custom-clip-status": "archived",
            "custom-clip-url": "https://example.com/archived",
            "custom-clip-site": "example.com",
            "custom-clip-author": "孙八",
            "custom-clip-time": "20261223080000",
            "custom-clip-words": "400",
            "custom-clip-minutes": "1",
            "custom-clip-priority": "2",
            "custom-clip-rating": "1",
            "custom-clip-summary": "归档摘要",
            "custom-clip-src": "manual",
        },
        "doc-reference-1": {
            "custom-clip-status": "reference",
            "custom-clip-url": "https://example.com/reference",
            "custom-clip-site": "example.com",
            "custom-clip-author": "周九",
            "custom-clip-time": "20261222080000",
            "custom-clip-words": "300",
            "custom-clip-minutes": "1",
            "custom-clip-priority": "3",
            "custom-clip-rating": "0",
            "custom-clip-summary": "参考摘要",
            "custom-clip-src": "manual",
        },
        "doc-sql-leak": {
            "custom-clip-status": "inbox",
            "custom-clip-summary": "SECRET_SQL_LEAK_SUMMARY",
            "custom-clip-src": "manual",
        },
        "doc-live-internal": {
            "custom-clip-status": "inbox",
            "custom-clip-internal": "true",
            "custom-clip-summary": "INTERNAL_LIVE_SUMMARY",
            "custom-clip-src": "manual",
        },
    };
    const liveRows = [
        { id: "doc-inbox-1", title: "待分拣文章甲", hpath: "/04-小驴拾遗/甲", box: "nb-open", updated: "20261227100000", tag: "工作,重要" },
        { id: "doc-inbox-2", title: "待分拣文章乙", hpath: "/04-小驴拾遗/乙", box: "nb-open", updated: "20261227090000", tag: "#生活#" },
        { id: "doc-later-1", title: "稍后读丙", hpath: "/04-小驴拾遗/丙", box: "nb-open", updated: "20261226080000", tag: "工作" },
        { id: "doc-reading-1", title: "阅读中丁", hpath: "/04-小驴拾遗/丁", box: "nb-open", updated: "20261225080000", tag: "" },
        { id: "doc-done-1", title: "已读戊", hpath: "/04-小驴拾遗/戊", box: "nb-open", updated: "20261224080000", tag: "" },
        { id: "doc-archived-1", title: "归档己", hpath: "/04-小驴拾遗/己", box: "nb-open", updated: "20261223080000", tag: "" },
        { id: "doc-reference-1", title: "参考庚", hpath: "/04-小驴拾遗/庚", box: "nb-open", updated: "20261222080000", tag: "" },
        // 模拟 SQL 越界返回：应用层仍必须按 allowedSet 剔除
        { id: "doc-sql-leak", title: "SECRET_SQL_LEAK_TITLE", hpath: "/enc/泄露", box: "nb-enc", updated: "20261228080000", tag: "" },
        { id: "doc-live-internal", title: "INTERNAL_LIVE_TITLE", hpath: "/04-小驴拾遗/内部", box: "nb-open", updated: "20261228010000", tag: "" },
    ];
    const files: Record<string, string> = {
        "settings.json": JSON.stringify({
            version: 1,
            anchorNotebooks: ["nb-open", "nb-enc", "nb-unlocked", "nb-closed", "nb-locked", "nb-missing"],
            resurface: { dailyCount: 2, includeDoneHighlights: false },
            staleDays: 90,
        }),
        "glean-index.json": JSON.stringify({
            version: 1,
            updatedAt: "2026-12-27T00:00:00.000Z",
            clips: {
                "doc-later-1": {
                    id: "doc-later-1", title: "缓存标题不覆盖实时", box: "nb-open",
                    status: "later", summary: "缓存补全摘要", tags: ["缓存"], updated: "20261221080000",
                },
                "doc-stale-moved": {
                    id: "doc-stale-moved", title: "STALE_MOVED_TITLE", box: "nb-open", status: "inbox",
                    summary: "STALE_MOVED_SUMMARY", updated: "20261228080000",
                },
                "doc-stale-deleted": {
                    id: "doc-stale-deleted", title: "STALE_DELETED_TITLE", box: "nb-open", status: "inbox",
                    summary: "STALE_DELETED_SUMMARY", updated: "20261228080000",
                },
                "doc-live-internal": {
                    id: "doc-live-internal", title: "INTERNAL_CACHE_TITLE", box: "nb-open", status: "inbox",
                    summary: "INTERNAL_CACHE_SUMMARY", updated: "20261228080000",
                },
                "doc-enc-secret": {
                    id: "doc-enc-secret", title: "SECRET_ENC_TITLE", box: "nb-enc", status: "inbox",
                    summary: "SECRET_ENC_SUMMARY", tags: ["SECRET_ENC_TAG"], updated: "20261228080000",
                },
                "doc-closed-secret": {
                    id: "doc-closed-secret", title: "SECRET_CLOSED_TITLE", box: "nb-closed", status: "inbox",
                    summary: "SECRET_CLOSED_SUMMARY", updated: "20261228080000",
                },
                "doc-unlocked-secret": {
                    id: "doc-unlocked-secret", title: "SECRET_UNLOCKED_TITLE", box: "nb-unlocked", status: "inbox",
                    summary: "SECRET_UNLOCKED_SUMMARY", updated: "20261228080000",
                },
            },
            candidates: {
                "cand-open": { id: "cand-open", box: "nb-open", title: "候选开放", updated: "20261227" },
                "cand-open-2": { id: "cand-open-2", box: "nb-open", title: "候选开放2", updated: "20261227" },
                "cand-enc": { id: "cand-enc", box: "nb-enc", title: "候选加密" },
                "cand-closed": { id: "cand-closed", box: "nb-closed", title: "候选关闭" },
                "cand-nobox": { id: "cand-nobox", title: "无归属候选" },
            },
        }),
    };
    return { attrsByDoc, liveRows, files, longSummary, longBody, today };
}

function makeMockSiyuan(opts: { broken?: boolean; quoteAnchor?: boolean } = {}) {
    const fixture = makeFixture();
    const registered: Registered[] = [];
    const unregistered: string[] = [];
    const infoLogs: string[] = [];
    const warnLogs: string[] = [];
    const fetchCalls: Array<{ endpoint: string; body: string }> = [];
    const notebooks = opts.quoteAnchor
        ? [{ id: "nb-o'pen", name: "带引号开放本" }]
        : [
              { id: "nb-open", name: "开放读库" },
              { id: "nb-enc", name: "加密本", encrypted: true },
              { id: "nb-unlocked", name: "已解锁本", encrypted: true, unlocked: true },
              { id: "nb-closed", name: "关闭本", closed: true },
              { id: "nb-locked", name: "锁定本", state: "Locked" },
          ];
    const files = opts.quoteAnchor
        ? { ...fixture.files, "settings.json": JSON.stringify({ anchorNotebooks: ["nb-o'pen"] }) }
        : fixture.files;

    const sqlResult = (stmt: string): unknown => {
        if (opts.quoteAnchor) return [];
        if (stmt.includes("FROM blocks b")) {
            if (stmt.includes("internalFlag")) {
                const m = stmt.match(/b\.id = '((?:[^']|'')+)'/);
                const id = m?.[1]?.replace(/''/g, "'") ?? "";
                const row = fixture.liveRows.find((r) => r.id === id);
                if (!row) return [];
                const attrs = fixture.attrsByDoc[id] ?? {};
                return [{ id: row.id, box: row.box, internalFlag: attrs["custom-clip-internal"] ?? "" }];
            }
            if (stmt.includes("b.type = 'd'")) return fixture.liveRows;
            return [];
        }
        if (stmt.includes("FROM attributes") && stmt.includes("block_id IN")) {
            const out: Array<Record<string, string>> = [];
            for (const [id, attrs] of Object.entries(fixture.attrsByDoc)) {
                if (!stmt.includes(`'${id}'`)) continue;
                for (const [name, value] of Object.entries(attrs)) {
                    out.push({ blockId: id, attrName: name, attrValue: value });
                }
            }
            return out;
        }
        return [];
    };

    const siyuan = {
        plugin: { name: "siyuan-glean", lifecycle: { onload: undefined as any, onunload: undefined as any } },
        storage: {
            get: async (rel: string) => {
                if (!Object.prototype.hasOwnProperty.call(files, rel)) throw new Error("no such file");
                return { text: async () => files[rel] ?? "" };
            },
        },
        logger: {
            info: async (m: string) => { infoLogs.push(String(m)); },
            warn: async (m: string) => { warnLogs.push(String(m)); },
            error: async (m: string) => { warnLogs.push(String(m)); },
        },
        client: {
            fetch: async (endpoint: string, init?: { body?: string }) => {
                const body = String(init?.body ?? "");
                fetchCalls.push({ endpoint, body });
                if (opts.broken) throw new Error(SECRET_AUTH);
                if (endpoint === "/api/notebook/lsNotebooks") {
                    return { ok: true, status: 200, text: async () => JSON.stringify({ code: 0, data: { notebooks } }) };
                }
                if (endpoint === "/api/block/getChildBlocks") {
                    const id = String(JSON.parse(body || "{}").id || "");
                    const rows = id === "doc-inbox-1" ? [{ id: "child-p-1", type: "p", content: fixture.longBody }] : [];
                    return { ok: true, status: 200, text: async () => JSON.stringify({ code: 0, data: rows }) };
                }
                if (endpoint === "/api/query/sql") {
                    const stmt = String(JSON.parse(body || "{}").stmt || "");
                    return { ok: true, status: 200, text: async () => JSON.stringify({ code: 0, data: sqlResult(stmt) }) };
                }
                return { ok: true, status: 200, text: async () => JSON.stringify({ code: 0, data: null }) };
            },
        },
        agent: {
            registerCapability: async (name: string, config: Registered["config"], handler: Registered["handler"]) => {
                registered.push({ name, config, handler });
                return { name: "plugin__siyuan_glean__lv_glean__test" };
            },
            unregisterCapability: async (name: string) => {
                unregistered.push(name);
            },
        },
    };
    return { fixture, siyuan, registered, unregistered, infoLogs, warnLogs, fetchCalls };
}

async function boot(opts: { broken?: boolean; quoteAnchor?: boolean } = {}) {
    const mock = makeMockSiyuan(opts);
    (globalThis as any).siyuan = mock.siyuan;
    const mod = await import(`../src/kernel.ts?case=${++importSeq}`);
    await mock.siyuan.plugin.lifecycle.onload();
    return { ...mock, mod, reg: mock.registered[0] as Registered };
}

test("lv_glean 注册 4 个只读 action 与严格 schema，无写能力", async () => {
    const { registered, unregistered, infoLogs, reg, siyuan } = await boot();
    assert.equal(registered.length, 1);
    assert.equal(reg.name, "lv_glean");
    assert.equal(reg.config.title, "小驴拾遗 · 只读查询");
    assert.ok(reg.config.description.includes("[read]"));
    assert.equal(reg.config.inputSchema.type, "object");
    assert.deepEqual(reg.config.inputSchema.required, ["action"]);
    assert.equal(reg.config.inputSchema.additionalProperties, false);
    assert.deepEqual(reg.config.inputSchema.properties.action.enum, ACTIONS);
    assert.deepEqual(reg.config.inputSchema.properties.status.enum, ["inbox", "later", "reading", "reference", "done", "archived"]);
    assert.equal(reg.config.inputSchema.properties.limit.maximum, 50);
    assert.equal(reg.config.inputSchema.properties.action.additionalProperties, undefined);
    assert.deepEqual(reg.config.effects, { localRead: true });
    assert.deepEqual(Object.keys(reg.config.actionEffects).sort(), [...ACTIONS].sort());
    for (const action of ACTIONS) assert.deepEqual(reg.config.actionEffects[action], { localRead: true });
    assert.ok(infoLogs.some((line) => line.includes("[siyuan-glean] registered capability lv_glean")));
    await siyuan.plugin.lifecycle.onunload();
    assert.deepEqual(unregistered, ["lv_glean"]);
});

test("stats：锚点隔离、状态计数、候选/重浮/未读/逾期与缓存 box 过滤", async () => {
    const { reg, fetchCalls } = await boot();
    const res = await reg.handler({ action: "stats" });
    assert.equal(res.ok, true);
    assert.equal(res.action, "stats");
    assert.equal(fetchCalls[0]?.endpoint, "/api/notebook/lsNotebooks");
    const d = res.data;
    assert.deepEqual(d.anchorNotebooks, { configured: 6, allowed: 1 });
    assert.equal(d.total, 7); // 7 篇实时命中；陈旧/越界/内部缓存均不得复活，实时 internal 剔除
    assert.deepEqual(d.byStatus, { inbox: 2, later: 1, reading: 1, reference: 1, done: 1, archived: 1 });
    assert.equal(d.pendingTriage, 2);
    assert.equal(d.pendingCandidates, 2); // 仅 nb-open 两个候选；加密/关闭/无 box 候选剔除
    assert.equal(d.todayResurfaced, 1);
    assert.equal(d.todayResurfaceReadable, 2); // dailyCount=2，eligible=2（inbox2；later 今日已 surfaced）
    assert.deepEqual(d.unread, { inbox: 2, later: 1, reading: 1, total: 4 });
    assert.equal(d.unreadTotal, 4);
    assert.equal(d.overdue, 1);
    assert.equal(d.resurface.dailyCount, 2);
    assert.equal(d.resurface.eligible, 2);
    const raw = JSON.stringify(res);
    for (const secret of ["SECRET_ENC", "SECRET_CLOSED", "SECRET_UNLOCKED", "SECRET_SQL_LEAK", "STALE_MOVED", "STALE_DELETED", "INTERNAL_LIVE", "INTERNAL_CACHE"]) {
        assert.equal(raw.includes(secret), false, `stats 不得泄露 ${secret}`);
    }
    const sql = fetchCalls.filter((c) => c.endpoint === "/api/query/sql");
    assert.ok(sql.length >= 2);
    for (const c of sql) {
        const stmt = String(JSON.parse(c.body || "{}").stmt || "");
        assert.match(stmt, /LIMIT \d+/);
        assert.equal(/'nb-(?:enc|unlocked|closed|locked|missing)'/.test(stmt), false);
    }
});

test("list_inbox：仅 inbox 元数据、无摘要正文、limit≤50 与 cursor 分页", async () => {
    const { reg, fetchCalls } = await boot();
    fetchCalls.length = 0;
    const page1 = await reg.handler({ action: "list_inbox", limit: 1 });
    assert.equal(page1.ok, true);
    assert.equal(fetchCalls[0]?.endpoint, "/api/notebook/lsNotebooks");
    assert.equal(page1.data.total, 2);
    assert.equal(page1.data.limit, 1);
    assert.equal(page1.data.offset, 0);
    assert.equal(page1.data.nextCursor, "1");
    assert.equal(page1.data.items.length, 1);
    const first = page1.data.items[0];
    assert.deepEqual(Object.keys(first).sort(), ["author", "box", "hpath", "id", "minutes", "priority", "rating", "site", "tags", "time", "title", "url", "words"]);
    assert.equal(first.id, "doc-inbox-1");
    assert.equal(first.title, "待分拣文章甲");
    assert.equal(first.box, "nb-open");
    assert.equal(first.tags.length, 2);
    assert.deepEqual(first.tags, ["工作", "重要"]);
    assert.equal("summary" in first, false);
    assert.equal("excerpt" in first, false);
    assert.equal("content" in first, false);
    assert.equal("markdown" in first, false);

    const page2 = await reg.handler({ action: "list_inbox", limit: 1, cursor: page1.data.nextCursor });
    assert.equal(page2.ok, true);
    assert.equal(page2.data.total, 2);
    assert.equal(page2.data.nextCursor, null);
    assert.deepEqual(page2.data.items.map((i: any) => i.id), ["doc-inbox-2"]);

    const all = await reg.handler({ action: "list_inbox" });
    assert.deepEqual(all.data.items.map((i: any) => i.id), ["doc-inbox-1", "doc-inbox-2"]);
    assert.equal(all.data.limit, 20);
    assert.equal(all.data.nextCursor, null);
    assert.equal(JSON.stringify(all).includes("SECRET_"), false);
});

test("search_items：关键字/状态/标签/作者/来源过滤 + 摘要截断 ≤2000 + 不泄露阻断本与正文", async () => {
    const { reg, fixture } = await boot();
    const byKeyword = await reg.handler({ action: "search_items", keyword: "长摘要核心" });
    assert.equal(byKeyword.ok, true);
    assert.equal(byKeyword.data.total, 1);
    const item = byKeyword.data.items[0];
    assert.equal(item.id, "doc-inbox-1");
    assert.equal(item.status, "inbox");
    assert.equal(item.favorite, true);
    assert.ok(item.summary.length <= 2000);
    assert.ok(item.summary.startsWith("长摘要核心"));
    assert.equal(item.summary.includes("SUMMARY_TAIL_SECRET"), false);
    assert.equal("excerpt" in item, false);
    assert.equal("content" in item, false);
    assert.equal("markdown" in item, false);

    const byMulti = await reg.handler({ action: "search_items", keyword: "待分拣 乙" });
    assert.deepEqual(byMulti.data.items.map((i: any) => i.id), ["doc-inbox-2"]);
    const byQueryAlias = await reg.handler({ action: "search_items", query: "缓存" });
    assert.deepEqual(byQueryAlias.data.items.map((i: any) => i.id), ["doc-later-1"]);
    assert.equal(byQueryAlias.data.items[0].summary, "缓存补全摘要"); // 同 id/同 box 缓存仅补空字段
    const byStatus = await reg.handler({ action: "search_items", status: "archived" });
    assert.deepEqual(byStatus.data.items.map((i: any) => i.id), ["doc-archived-1"]);
    const byTag = await reg.handler({ action: "search_items", tag: "重要" });
    assert.deepEqual(byTag.data.items.map((i: any) => i.id), ["doc-inbox-1"]);
    const byAiTag = await reg.handler({ action: "search_items", aiTag: "效率" });
    assert.deepEqual(byAiTag.data.items.map((i: any) => i.id).sort(), ["doc-inbox-1", "doc-later-1"]);
    const byAuthor = await reg.handler({ action: "search_items", author: "张三" });
    assert.deepEqual(byAuthor.data.items.map((i: any) => i.id), ["doc-inbox-1"]);
    const bySource = await reg.handler({ action: "search_items", source: "web-clipper" });
    assert.deepEqual(bySource.data.items.map((i: any) => i.id).sort(), ["doc-inbox-1", "doc-later-1"]);
    const bySrc = await reg.handler({ action: "search_items", src: "manual" });
    assert.deepEqual(bySrc.data.items.map((i: any) => i.id).sort(), ["doc-archived-1", "doc-reading-1", "doc-reference-1"]);
    const bySite = await reg.handler({ action: "search_items", site: "mp.weixin.qq.com" });
    assert.deepEqual(bySite.data.items.map((i: any) => i.id), ["doc-inbox-2"]);

    for (const secret of ["SECRET_ENC", "SECRET_CLOSED", "SECRET_UNLOCKED", "SECRET_SQL_LEAK", "STALE_MOVED", "STALE_DELETED", "INTERNAL_LIVE", "INTERNAL_CACHE"]) {
        const r = await reg.handler({ action: "search_items", keyword: secret });
        assert.equal(r.ok, true);
        assert.equal(r.data.total, 0, `search_items 不得命中 ${secret}`);
    }
    const page1 = await reg.handler({ action: "search_items", limit: 2 });
    assert.equal(page1.data.total, 7);
    assert.equal(page1.data.items.length, 2);
    assert.equal(page1.data.nextCursor, "2");
    const page2 = await reg.handler({ action: "search_items", limit: 2, cursor: page1.data.nextCursor });
    assert.equal(page2.data.items.length, 2);
    assert.notEqual(page2.data.items[0].id, page1.data.items[0].id);
    // 摘要再长也截断到 2000 字以内
    assert.ok(fixture.longSummary.length > 2000);
    assert.ok(byKeyword.data.items[0].summary.length <= 2000);
});

test("get_item：归属 box 校验、摘要/摘录截断 ≤2000、不整篇回传正文", async () => {
    const { reg, fetchCalls } = await boot();
    fetchCalls.length = 0;
    const res = await reg.handler({ action: "get_item", id: "doc-inbox-1" });
    assert.equal(res.ok, true);
    assert.equal(fetchCalls[0]?.endpoint, "/api/notebook/lsNotebooks");
    assert.equal(res.data.item.id, "doc-inbox-1");
    assert.equal(res.data.item.title, "待分拣文章甲");
    assert.equal(res.data.item.summary.length, 2000);
    assert.ok(res.data.item.excerpt.length <= 2000);
    assert.ok(res.data.item.excerpt.startsWith("正文开头"));
    const raw = JSON.stringify(res);
    assert.equal(raw.includes("BODY_TAIL_SECRET"), false);
    assert.equal(raw.includes("SUMMARY_TAIL_SECRET"), false);
    assert.equal(raw.includes("文".repeat(2100)), false);
    assert.equal("content" in res.data.item, false);
    assert.equal("markdown" in res.data.item, false);

    const alias = await reg.handler({ action: "get_item", itemId: "doc-inbox-2" });
    assert.equal(alias.ok, true);
    assert.equal(alias.data.item.id, "doc-inbox-2");
    const docAlias = await reg.handler({ action: "get_item", docId: "doc-reading-1" });
    assert.equal(docAlias.ok, true);
    assert.equal(docAlias.data.item.id, "doc-reading-1");
    assert.ok(fetchCalls.some((c) => c.endpoint === "/api/block/getChildBlocks"), "允许条目应进入摘录读取");

    fetchCalls.length = 0;
    for (const blockedId of ["doc-enc-secret", "doc-closed-secret", "doc-unlocked-secret", "doc-sql-leak", "doc-stale-moved", "doc-stale-deleted", "doc-live-internal", "not-exist"]) {
        const blocked = await reg.handler({ action: "get_item", id: blockedId });
        assert.equal(blocked.ok, false);
        assert.equal(blocked.error.code, "ITEM_NOT_FOUND");
        assert.equal(JSON.stringify(blocked).includes("SECRET_"), false);
        assert.equal(JSON.stringify(blocked).includes("泄露"), false);
        assert.equal(JSON.stringify(blocked).includes("STALE_"), false);
        assert.equal(JSON.stringify(blocked).includes("INTERNAL_"), false);
    }
    assert.equal(fetchCalls.some((c) => c.endpoint === "/api/block/getChildBlocks"), false, "陈旧缓存/内部/越界条目不得调用 getChildBlocks");
    assert.ok(fetchCalls.filter((c) => c.endpoint === "/api/query/sql").length >= 8, "拒绝前必须实时 SQL 复核归属");
    const missing = await reg.handler({ action: "get_item" });
    assert.equal(missing.ok, false);
    assert.equal(missing.error.code, "MISSING_ARGUMENT");
});

test("未知 action / 非法参数 / schema 边界均走统一错误信封", async () => {
    const { reg } = await boot();
    const unknown = await reg.handler({ action: "delete_item" });
    assert.equal(unknown.ok, false);
    assert.equal(unknown.error.code, "UNKNOWN_ACTION");
    const noAction = await reg.handler({});
    assert.equal(noAction.ok, false);
    const extra = await reg.handler({ action: "stats", bogus: 1 });
    assert.equal(extra.ok, false);
    assert.equal(extra.error.code, "INVALID_ARGUMENT");
    const dry = await reg.handler({ action: "stats", dryRun: true });
    assert.equal(dry.ok, false);
    assert.equal(dry.error.code, "INVALID_ARGUMENT");
    const badLimit = await reg.handler({ action: "list_inbox", limit: 51 });
    assert.equal(badLimit.ok, false);
    assert.equal(badLimit.error.code, "INVALID_ARGUMENT");
    const zeroLimit = await reg.handler({ action: "search_items", limit: 0 });
    assert.equal(zeroLimit.ok, false);
    assert.equal(zeroLimit.error.code, "INVALID_ARGUMENT");
    const badStatus = await reg.handler({ action: "search_items", status: "bogus" });
    assert.equal(badStatus.ok, false);
    assert.equal(badStatus.error.code, "INVALID_ARGUMENT");
    const badCursor = await reg.handler({ action: "list_inbox", cursor: "abc" });
    assert.equal(badCursor.ok, false);
    assert.equal(badCursor.error.code, "INVALID_ARGUMENT");
    const tooLongId = await reg.handler({ action: "get_item", id: "x".repeat(81) });
    assert.equal(tooLongId.ok, false);
    assert.equal(tooLongId.error.code, "INVALID_ARGUMENT");
});

test("SQL 锚点/ID 引号转义且每次只查允许本，缓存边界不越界", async () => {
    const { reg, fetchCalls } = await boot({ quoteAnchor: true });
    const res = await reg.handler({ action: "stats" });
    assert.equal(res.ok, true);
    assert.equal(res.data.total, 0);
    assert.deepEqual(res.data.anchorNotebooks, { configured: 1, allowed: 1 });
    const sql = fetchCalls.filter((c) => c.endpoint === "/api/query/sql").map((c) => String(JSON.parse(c.body || "{}").stmt || ""));
    assert.ok(sql.length >= 1);
    assert.ok(sql.some((stmt) => stmt.includes("'nb-o''pen'")));
    assert.equal(sql.some((stmt) => /b\.box IN \('nb-o'pen'\)/.test(stmt)), false);
    for (const stmt of sql) assert.match(stmt, /LIMIT \d+/);
});

test("内部错误不泄露凭据/Token，日志经共享运行时脱敏", async () => {
    const { reg, warnLogs, infoLogs } = await boot({ broken: true });
    const res = await reg.handler({ action: "stats" });
    assert.deepEqual(res, {
        ok: false,
        action: "stats",
        error: { code: "INTERNAL_ERROR", message: "工具执行失败，请查看思源内核日志" },
    });
    const joined = warnLogs.join("\n");
    assert.ok(joined.includes("[lv-kernel-mcp] lv_glean.stats read failed code=INTERNAL_ERROR"));
    assert.equal(joined.includes("TOP_SECRET_BEARER_123456"), false);
    assert.equal(joined.includes("sk-abcdefghijklmnopqrstuvwxyz"), false);
    assert.equal([...infoLogs, ...warnLogs].join("\n").includes(SECRET_TOKEN), false);
});

test("onunload 注销失败日志经共享 redactSensitiveText 脱敏", async () => {
    const { siyuan, warnLogs } = await boot();
    siyuan.agent.unregisterCapability = async () => { throw new Error(SECRET_AUTH); };
    await siyuan.plugin.lifecycle.onunload();
    const joined = warnLogs.join("\n");
    assert.ok(joined.includes("[siyuan-glean] unregisterCapability failed"));
    assert.equal(joined.includes("TOP_SECRET_BEARER_123456"), false);
    assert.equal(joined.includes("sk-abcdefghijklmnopqrstuvwxyz"), false);
});
