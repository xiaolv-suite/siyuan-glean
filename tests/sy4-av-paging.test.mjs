import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-sy4-paging:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-sy4-paging:siyuan") {
            return { format: "module", source: "export const fetchSyncPost = (...args) => globalThis.__sy4Post(...args);", shortCircuit: true };
        }
        return nextLoad(url, context);
    },
});

const { createAvPager, renderView } = await import("../src/api/av.ts");
const { dedupeById } = await import("../src/domain/library-view.ts");
const { rememberLibraryReturn, libraryReturnState, clearLibraryReturn } = await import("../src/domain/library-return.ts");
const dock = readFileSync(new URL("../src/ui/DockPanel.svelte", import.meta.url), "utf8");

const avId = "20261004100000-av00001";
const dbBlockId = "20261004100000-db00001";
const columns = [{ id: "20261004100000-key0001", name: "文档", type: "block" }];

function harness(count) {
    const rows = Array.from({ length: count }, (_, index) => ({
        id: `20261005120000-${String(index + 1).padStart(7, "0")}`,
        cells: [{ value: { keyID: columns[0].id, type: "block", block: { id: `20261004120000-${String(index + 1).padStart(7, "0")}` } } }],
    }));
    const calls = [];
    const controls = { delayMs: 0, transform: null };
    globalThis.__sy4Post = async (route, body) => {
        calls.push({ route, body: structuredClone(body) });
        if (controls.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, controls.delayMs));
        assert.equal(route, "/api/av/renderAttributeView");
        assert.equal(body.pageSize, 200);
        const page = Number(body.page ?? 1);
        let rendered = structuredClone({ view: { columns, rows: rows.slice((page - 1) * 200, page * 200) } });
        if (controls.transform) rendered = controls.transform(rendered, page);
        return { code: 0, data: rendered };
    };
    return { rows, calls, controls, pages: () => calls.map((call) => call.body.page) };
}

test("SY4 正：5,001 行首屏只取第 1 页，下一页只取第 2 页，不整库拉取", async () => {
    const fixture = harness(5001);
    const pager = createAvPager(avId, dbBlockId);
    const first = await pager.first();
    assert.equal(first.rows.length, 200);
    assert.equal(first.page, 1);
    assert.equal(first.hasMore, true);
    assert.equal(first.complete, false);
    assert.deepEqual(fixture.pages(), [1], "首屏不得读取后续页");

    const next = await pager.next();
    assert.equal(next.rows.length, 400);
    assert.equal(next.page, 2);
    assert.equal(next.hasMore, true);
    assert.deepEqual(fixture.pages(), [1, 2], "下一页只多取一页");
    assert.equal(new Set(next.rows.map((row) => row.id)).size, 400);
});

test("SY4 负：cancel 后旧筛选的迟到响应被丢弃，不再发新请求", async () => {
    const fixture = harness(5001);
    const pager = createAvPager(avId, dbBlockId);
    await pager.first();
    fixture.controls.delayMs = 20;
    const pending = pager.next();
    pager.cancel();
    const late = await pending;
    assert.equal(late.stale, true);
    assert.equal(late.rows.length, 200, "旧响应不得把第 2 页写进新筛选");
    assert.deepEqual(fixture.pages(), [1, 2]);

    const after = await pager.next();
    assert.equal(after.stale, true);
    assert.deepEqual(fixture.pages(), [1, 2], "取消后不得继续翻页");
});

test("SY4 负：跨页重复行去重，不把重复页当完整", async () => {
    const fixture = harness(400);
    fixture.controls.transform = (rendered, page) => {
        if (page === 2 && rendered.view.rows.length > 0) {
            rendered.view.rows[199] = structuredClone({ id: "20261005120000-0000001", cells: [] });
        }
        return rendered;
    };
    const pager = createAvPager(avId, dbBlockId);
    await pager.first();
    await pager.next();
    const empty = await pager.next();
    assert.deepEqual(fixture.pages(), [1, 2, 3]);
    assert.equal(empty.rows.length, 399);
    assert.equal(new Set(empty.rows.map((row) => row.id)).size, 399);
    assert.equal(empty.complete, false);
    assert.equal(empty.reason, "duplicate-page");
    assert.equal(empty.hasMore, false);
    const calls = fixture.calls.length;
    await pager.next();
    assert.equal(fixture.calls.length, calls, "重复页后不应无限翻页");
});

test("SY4 回归：完整对账仍按 25 页上限 + 探针判定 5,001 行不完整", async () => {
    const fixture = harness(5001);
    const rendered = await renderView(avId, dbBlockId);
    assert.equal(rendered.view.rows.length, 5000);
    assert.deepEqual(rendered.read, { complete: false, rows: 5000, reason: "page-limit" });
    assert.equal(fixture.pages().length, 26);
    assert.equal(fixture.pages().at(-1), 26);
});

test("SY4 移动端重复行：已转正候选不再追加同一 ID", () => {
    const clip = { id: "20261004120000-aaaaaaa", kind: "clip", title: "A" };
    const staleCandidate = { id: clip.id, kind: "candidate", title: "A 旧候选" };
    const other = { id: "20261004120000-bbbbbbb", kind: "candidate", title: "B" };
    const merged = dedupeById([clip], [staleCandidate, other]);
    assert.deepEqual(merged.map((item) => item.id), [clip.id, other.id]);
    assert.equal(merged.filter((item) => item.id === clip.id).length, 1);
});

test("SY4 负：单篇状态变更不再等待整库对账", () => {
    const start = dock.indexOf("async function setStatus");
    const end = dock.indexOf("async function startReading", start);
    assert.ok(start > 0 && end > start);
    const body = dock.slice(start, end);
    assert.doesNotMatch(body, /await reload\(\)/);
    assert.match(body, /patchIndexStatus\(entry\.id, status\)/);
    assert.match(body, /notifyLocalDataChange\(\)/);
    const reloadStart = dock.indexOf("const reload = createRefreshQueue");
    assert.match(dock.slice(reloadStart, reloadStart + 900), /seq !== reloadSeq/);
});

test("SY4 正：打开详情保存筛选/滚动/选中，返回时补回滚动", () => {
    assert.match(dock, /function openDoc\(docId: string\) \{\s*captureLibraryReturn\(\);/);
    assert.match(dock, /function captureLibraryReturn\(\): void \{/);
    assert.match(dock, /restoreReturnScroll\(savedReturn, filter\)/);
    assert.match(dock, /dedupeById<LibraryItem>/);
});

test("SY4 返回定位：筛选/选中/滚动可跨工作台重建保存，消费后清空", () => {
    clearLibraryReturn();
    assert.equal(libraryReturnState(), null);
    const saved = {
        scrollTop: 1234,
        selection: ["20261004120000-aaaaaaa"],
        filterKey: "k",
        filter: {
            site: "", author: "", tag: "", aiTag: "", src: "", timeSource: "", contentType: "",
            readingTimeTier: "all", favoriteOnly: false, keyword: "资料",
            sortBy: "time", direction: "desc", queue: "reading",
            authorTimeline: false, layoutMode: "list",
            bucket: "list", listSub: "reading", archivedSub: "reference",
        },
    };
    rememberLibraryReturn(saved);
    assert.deepEqual(libraryReturnState(), saved);
    clearLibraryReturn();
    assert.equal(libraryReturnState(), null);
});
