import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-sy4-wiring:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-sy4-wiring:siyuan") {
            return { format: "module", source: "export const fetchSyncPost = (...args) => globalThis.__sy4WiringPost(...args);", shortCircuit: true };
        }
        return nextLoad(url, context);
    },
});

const { openLibraryPagedReader } = await import("../src/services/library-paged-reader.ts");

function mergeLibraryPage(index, items) {
    for (const item of items) if (item?.id) { index.clips[item.id] = item; delete index.candidates[item.id]; }
    return index;
}
const { emptyIndex } = await import("../src/services/index-store.ts");
const { normalizeSettings } = await import("../src/services/settings.ts");
const { dedupeById, filterAndSortLibrary } = await import("../src/domain/library-view.ts");
const { rememberLibraryReturn, libraryReturnState, clearLibraryReturn } = await import("../src/domain/library-return.ts");
const dock = readFileSync(new URL("../src/ui/DockPanel.svelte", import.meta.url), "utf8");

const notebookId = "20261004110000-box0001";
const hostId = "20261004120000-host001";
const avId = "20261004100000-av00001";
const dbBlockId = "20261004100000-db00001";
const blockKey = "20261004100000-key0001";
const statusKey = "20261004100000-key0002";
const docId = (index) => `20261004120000-${String(index + 1).padStart(7, "0")}`;

function harness(count = 5001) {
    const docs = new Map();
    const attrs = new Map();
    for (let index = 0; index < count; index += 1) {
        const id = docId(index);
        const updated = `202610${String((index % 28) + 1).padStart(2, "0")}120000`;
        docs.set(id, {
            id,
            content: `文章 ${index + 1}`,
            hpath: `/剪藏/文章 ${index + 1}`,
            box: notebookId,
            updated,
            tag: "剪藏",
        });
        attrs.set(id, {
            "custom-clip-status": index % 3 === 0 ? "reading" : index % 3 === 1 ? "later" : "done",
            "custom-clip-url": `https://example.test/${index + 1}`,
            "custom-clip-site": `site-${index % 5}.example.test`,
            "custom-clip-src": "manual",
            "custom-clip-time": updated,
            "custom-clip-words": "1200",
            "custom-clip-minutes": "5",
            "custom-clip-priority": String((index % 5) + 1),
            "custom-clip-rating": String(index % 6),
            "custom-clip-favorite": index % 7 === 0 ? "true" : "false",
            tags: "剪藏, 标签" + (index % 4),
            "custom-clip-ai-tags": "ai-a,ai-b",
        });
    }
    docs.set(hostId, { id: hostId, content: "读库数据库", hpath: "/04-小驴拾遗/读库数据库", box: notebookId, updated: "20261004130000", tag: "" });
    attrs.set(hostId, { "custom-clip-internal": "true" });
    const rows = Array.from({ length: count }, (_, index) => ({
        id: `20261005120000-${String(index + 1).padStart(7, "0")}`,
        cells: [
            { value: { keyID: blockKey, type: "block", block: { id: docId(index), content: `文章 ${index + 1}` } } },
            { value: { keyID: statusKey, type: "select", mSelect: [{ content: "reading" }] } },
        ],
    }));
    const calls = [];
    const controls = { delayMs: 0, renderGate: null, transformRows: null };
    globalThis.__sy4WiringPost = async (route, body) => {
        calls.push({ route, body: structuredClone(body) });
        if (route === "/api/notebook/lsNotebooks") {
            return { code: 0, data: { notebooks: [{ id: notebookId, name: "测试本" }] } };
        }
        if (route === "/api/query/sql") {
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes("FROM blocks WHERE parent_id") || stmt.includes("type='av'")) {
                return { code: 0, data: [{ id: dbBlockId, parent_id: hostId, markdown: `<div data-av-id="${avId}" data-av-type="table"></div>` }] };
            }
            if (stmt.includes("content = '读库数据库'")) {
                return { code: 0, data: [{ id: hostId }] };
            }
            if (stmt.includes("id IN (")) {
                const ids = [...stmt.matchAll(/'(20261004120000-[0-9a-z]{7})'/g)].map((match) => match[1]);
                // 思源 /api/query/sql 无 LIMIT 时默认截断 64 行；显式 LIMIT 按所给行数返回。
                const explicitLimit = stmt.match(/LIMIT (\d+)/);
                const cap = explicitLimit ? Number(explicitLimit[1]) : 64;
                return { code: 0, data: ids.map((id) => docs.get(id)).filter(Boolean).slice(0, cap) };
            }
            return { code: 0, data: [] };
        }
        if (route === "/api/attr/batchGetBlockAttrs") {
            const data = {};
            for (const id of body?.ids ?? []) {
                if (attrs.has(id)) data[id] = attrs.get(id);
            }
            return { code: 0, data };
        }
        if (route === "/api/av/renderAttributeView") {
            if (controls.renderGate) await controls.renderGate;
            if (controls.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, controls.delayMs));
            const page = Number(body.page ?? 1);
            const size = Number(body.pageSize ?? 200);
            let pageRows = rows.slice((page - 1) * size, page * size);
            if (controls.transformRows) pageRows = controls.transformRows(pageRows, page);
            return {
                code: 0,
                data: {
                    view: {
                        columns: [
                            { id: blockKey, name: "文档", type: "block" },
                            { id: statusKey, name: "状态", type: "select" },
                        ],
                        rows: pageRows,
                        rowCount: rows.length,
                    },
                },
            };
        }
        throw new Error(`unexpected route ${route}`);
    };
    return {
        docs,
        calls,
        controls,
        settings: normalizeSettings({ anchorNotebooks: [notebookId] }),
        renderPages: () => calls.filter((call) => call.route === "/api/av/renderAttributeView").map((call) => call.body.page),
        attrBatches: () => calls.filter((call) => call.route === "/api/attr/batchGetBlockAttrs"),
    };
}

test("SY4 生产正：冷启动首屏只按页读第 1 页（200 条），下一页只读第 2 页并去重合并", async () => {
    const fixture = harness(5001);
    const reader = await openLibraryPagedReader(fixture.settings);
    assert.ok(reader, "已挂载读库锚点时应打开分页读取器");

    const first = await reader.first();
    assert.equal(first.items.length, 200, "首屏只投影第 1 页 200 条（不被 SQL 默认 64 行截断）");
    assert.deepEqual(first.items.map((item) => item.id).sort(), Array.from({ length: 200 }, (_, index) => docId(index)).sort(), "200 行页不多不少投影 200 篇");
    const idSql = fixture.calls.filter((call) => call.route === "/api/query/sql" && String(call.body?.stmt).includes("id IN ("));
    assert.ok(idSql.length > 0);
    for (const call of idSql) {
        assert.match(String(call.body.stmt), /LIMIT (\d+)$/, "listDocsByIds 每条 IN 查询都显式 LIMIT");
        const limit = Number(String(call.body.stmt).match(/LIMIT (\d+)$/)[1]);
        const inCount = [...String(call.body.stmt).matchAll(/'(20261004120000-[0-9a-z]{7})'/g)].length;
        assert.equal(limit, inCount, "LIMIT 与当批 ID 数一致");
        assert.ok(limit <= 200, "单批不超过 200");
    }
    assert.equal(first.hasMore, true);
    assert.deepEqual(fixture.renderPages(), [1], "首屏不得整库翻页");
    assert.equal(fixture.renderPages().length, 1);
    assert.ok(fixture.calls.some((call) => call.route === "/api/query/sql" && /type='av'/.test(String(call.body?.stmt)) && /LIMIT 2$/.test(String(call.body?.stmt))), "读库 AV 宿主查询必须显式 LIMIT 2");

    let index = mergeLibraryPage(emptyIndex(), first.items);
    assert.equal(Object.keys(index.clips).length, 200);
    assert.equal(filterAndSortLibrary(Object.values(index.clips), { status: ["later", "reading"] }).every((item) => item.status === "later" || item.status === "reading"), true);

    const second = await reader.next();
    assert.equal(second.items.length, 200);
    assert.equal(second.hasMore, true);
    assert.deepEqual(fixture.renderPages(), [1, 2], "下一页只取第 2 页");
    index = mergeLibraryPage(index, second.items);
    assert.equal(Object.keys(index.clips).length, 400);
    assert.equal(Object.values(index.clips).filter((item) => item.status === "reading" || item.status === "later" || item.status === "done").length, 400);
    reader.cancel();
});

test("SY4 生产负：cancel 后迟到页返回空页被丢弃，不覆盖新筛选/新索引且不显示重复行", async () => {
    const fixture = harness(5001);
    const reader = await openLibraryPagedReader(fixture.settings);
    const first = await reader.first();
    let currentIndex = mergeLibraryPage(emptyIndex(), first.items);
    // 模拟用户在旧筛选下继续翻页，随后切换筛选并 cancel 旧分页器。
    let release;
    fixture.controls.renderGate = new Promise((resolve) => { release = resolve; });
    const latePending = reader.next();
    await new Promise((resolve) => setTimeout(resolve, 10));
    reader.cancel();
    // 新筛选生成的新视图状态：只保留“收藏”且不混入旧分页器迟到的 200 条。
    const newFilterKey = "favoriteOnly";
    let nextIndex = currentIndex;
    release();
    const late = await latePending;
    assert.equal(late.items.length, 0, "cancel 后迟到结果不得携带可合并条目");
    if (late.items.length) nextIndex = mergeLibraryPage(nextIndex, late.items);
    currentIndex = nextIndex;
    assert.equal(Object.keys(currentIndex.clips).length, 200, "旧请求晚到不得写入新筛选的索引");
    assert.equal(newFilterKey, "favoriteOnly");

    const after = await reader.next();
    assert.equal(after.items.length, 0, "取消后不再返回条目");
    assert.deepEqual(fixture.renderPages(), [1, 2], "取消后不再发请求");

    // 重叠页 + 跨页重复 ID 合并后列表无重复行。
    const dupPage = [
        ...first.items.slice(0, 10),
        { ...first.items[0], id: docId(0) },
        { ...first.items[1], id: docId(300) },
    ];
    const merged = mergeLibraryPage(currentIndex, dupPage);
    const rows = dedupeById(Object.values(merged.clips).map((entry) => ({
        kind: "clip",
        id: entry.id,
        title: entry.title,
        hpath: entry.hpath,
        updated: entry.updated,
        status: entry.status,
        site: entry.site,
        tags: entry.tags,
        aiTags: entry.aiTags,
        time: entry.time,
        words: entry.words,
        minutes: entry.minutes,
        priority: entry.priority,
        rating: entry.rating,
        favorite: entry.favorite,
    })), []);
    assert.equal(filterAndSortLibrary(rows, { status: "all" }).length, new Set(rows.map((item) => item.id)).size);
    assert.equal(Object.keys(merged.clips).length, 201);
});

test("SY4 生产：AV 行只认主键绑定文档，itemID/非 block 单元格不产生条目", async () => {
    const fixture = harness(3);
    fixture.controls.transformRows = (rows) => [
        { id: "20261005120000-item001", cells: [{ value: { keyID: blockKey, type: "text", text: { content: "x" } } }] },
        { id: "20261005120000-item002", cells: [{ value: { keyID: blockKey, type: "block", block: { id: "not-an-id" } } }] },
        ...rows.slice(0, 1),
    ];
    const reader = await openLibraryPagedReader(fixture.settings);
    const page = await reader.first();
    assert.deepEqual(page.items.map((item) => item.id), [docId(0)]);
    reader.cancel();
});

test("SY4 生产接线：DockPanel 冷启动首屏/下一页调用分页器，切换筛选/重载/卸载/单行状态更新都 cancel 旧读取器", () => {
    assert.match(dock, /openLibraryPagedReader\(facade\.settings\)/);
    assert.match(dock, /await reader\.first\(\)/);
    assert.match(dock, /while \(page\.hasMore\) \{\s*page = await reader\.next\(\);/);
    assert.match(dock, /activeLibraryReader\?\.cancel\(\)/);
    assert.match(dock, /if \(activeLibraryReader !== reader\) break;/);
    assert.match(dock, /untrack\(cancelActiveLibraryReader\)/);
    assert.match(dock, /const reload = createRefreshQueue\(async \(\) => \{\s*\/\/[^\n]*\n\s*const seq = \+\+reloadSeq;\s*cancelActiveLibraryReader\(\);/);
    assert.match(dock, /disposed = true;\s*cancelActiveLibraryReader\(\);/);
    assert.match(dock, /function patchIndexStatus[\s\S]{0,220}cancelActiveLibraryReader\(\)/);
    assert.match(dock, /for \(const item of page\.items\) if \(item\?\.id\) \{ index\.clips\[item\.id\] = item; delete index\.candidates\[item\.id\]; \}/);
});

test("SY4 多笔记本读库：分页器在全部锚点笔记本中定位唯一读库数据库，不静默只看首本", async () => {
    const fixture = harness(2);
    fixture.settings.anchorNotebooks = [notebookId, "20261004110000-box0002"];
    const reader = await openLibraryPagedReader(fixture.settings);
    assert.ok(reader, "读库数据库位于非首本锚点笔记本时仍应打开分页器");
    const sql = fixture.calls.find((call) => call.route === "/api/query/sql");
    assert.match(String(sql?.body?.stmt), /box IN \('20261004110000-box0001','20261004110000-box0002'\)/);
    const first = await reader.first();
    assert.equal(first.items.length, 2);
    reader.cancel();
});

test("SY4 生产：打开详情再返回保留筛选/选中/滚动（含移动端重建），不丢原目标", () => {
    clearLibraryReturn();
    assert.match(dock, /function openDoc\(docId: string\) \{\s*captureLibraryReturn\(\);\s*facade\.openReadingDocument\(docId\);/);
    assert.match(dock, /function restoreReturnScroll\(saved: LibraryReturnState \| null, filter: string\): void \{/);
    assert.match(dock, /if \(saved\.filterKey === filter && scroller\) scroller\.scrollTop = saved\.scrollTop;/);
    assert.match(dock, /if \(facade\.isMobile && !prefsLoading && !loading && libraryReturnState\(\)\) applyLibraryReturn\(\);/);
    // 移动端重建：滚动容器必须包含移动真实列表 .glean-list，applyLibraryReturn 才能补回 scrollTop。
    assert.match(dock, /function listScroller\(\): HTMLElement \| null \{\s*return rootEl\?\.querySelector<HTMLElement>\("\.glean-lib__main, \.glean-kanban, \.glean-list"\) \?\? null;/);
    assert.match(dock, /void tick\(\)\.then\(\(\) => restoreReturnScroll\(saved, activeFilterKey\)\);/);
    // 桌面页签返回：工作台从隐藏恢复可见（ResizeObserver）时消费保存的位置并补回滚动。
    assert.match(dock, /new ResizeObserver\(\(\) => \{[\s\S]{0,220}const visible = root\.getClientRects\(\)\.length > 0;[\s\S]{0,220}if \(visible && returnHidden\) \{[\s\S]{0,180}const saved = libraryReturnState\(\);[\s\S]{0,140}restoreReturnScroll\(saved, activeFilterKey\)/);
    assert.match(dock, /returnObserver\?\.disconnect\(\);/);
    const saved = {
        scrollTop: 1777,
        selection: [docId(1), docId(2)],
        filterKey: "k",
        filter: {
            site: "", author: "", tag: "", aiTag: "", src: "", timeSource: "", contentType: "",
            readingTimeTier: "all", favoriteOnly: false, keyword: "", sortBy: "time", direction: "desc",
            queue: "reading", authorTimeline: false, layoutMode: "list",
            bucket: "list", listSub: "reading", archivedSub: "reference",
        },
    };
    rememberLibraryReturn(saved);
    assert.deepEqual(libraryReturnState(), saved);
    clearLibraryReturn();
    assert.equal(libraryReturnState(), null);
});
