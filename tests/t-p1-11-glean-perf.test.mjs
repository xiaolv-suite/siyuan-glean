import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-tp111:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-tp111:siyuan") return { format: "module", source: "export const fetchSyncPost = (...args) => globalThis.__siyuanFetchSyncPost(...args);", shortCircuit: true };
        return nextLoad(url, context);
    },
});

const { searchLibraryBodyBlocks, registerLibraryFtsRunner } = await import("../src/api/client.ts");
const { runLibraryFts } = await import("../src/services/library-fts.ts");
const { shouldVirtualizeLibrary, libraryVirtualRange, ensureLibraryRowVisible, LIBRARY_ROW_HEIGHT } = await import("../src/domain/library-virtual.ts");
const { createSearchDebouncer } = await import("../src/domain/search-debounce.ts");
const { computeVirtualRange } = await import("../src/libs/core/lv-virtual-list.ts");
const ROOT = resolve(import.meta.dirname, "..");
const read = (...parts) => readFileSync(resolve(ROOT, ...parts), "utf8");

test("T-P1-11 B: 2000 条读库虚拟窗口 O(log n) + 投影原语一致", () => {
    assert.equal(shouldVirtualizeLibrary(199), false);
    assert.equal(shouldVirtualizeLibrary(2000), true);
    const range = libraryVirtualRange({ total: 2000, viewportHeight: 560, scrollTop: LIBRARY_ROW_HEIGHT * 500 });
    assert.equal(range.totalHeight, 2000 * LIBRARY_ROW_HEIGHT);
    assert.ok(range.end - range.start <= 24, `DOM 行数 ${range.end - range.start} 应 ≤ 24`);
    assert.equal(range.visibleStart, 500);
    assert.equal(range.offsetTop, (500 - 6) * LIBRARY_ROW_HEIGHT);
    assert.equal(ensureLibraryRowVisible({ total: 2000, viewportHeight: 560, scrollTop: 0, index: 1000 }), 1001 * LIBRARY_ROW_HEIGHT - 560);
    const start = performance.now();
    for (let i = 0; i < 500; i += 1) libraryVirtualRange({ total: 2000, viewportHeight: 560, scrollTop: i * 137 });
    assert.ok(performance.now() - start < 250);
    assert.match(read("src", "libs", "core", "lv-virtual-list.ts"), /export function computeVirtualRange/);
    assert.equal(read("src", "libs", "core", "lv-virtual-list.ts").includes("document"), false);
});

test("T-P1-11 B: 原生 FTS 快路径 + 不可用时精确作用域 LIKE 回退 + Abort", async () => {
    const docIds = ["20260101100000-doc0001", "20260101100000-doc0002"];
    const calls = [];
    const fetchImpl = async (url, init) => {
        calls.push({ url, body: JSON.parse(init.body) });
        return { json: async () => ({ code: 0, data: { blocks: [{ id: "20260101100000-blk0001", rootID: docIds[0], content: "虚拟列表性能" }, { id: "20260101100000-blk0002", rootID: "20260101100000-other0", content: "虚拟列表性能" }] } }) };
    };
    registerLibraryFtsRunner(runLibraryFts);
    const hits = await searchLibraryBodyBlocks(docIds, ["虚拟列表"], 20, { fetchImpl });
    assert.equal(calls[0].url, "/api/search/fullTextSearchBlock");
    assert.equal(calls[0].body.method, 0);
    assert.deepEqual(hits, [{ id: "20260101100000-blk0001", rootId: docIds[0], content: "虚拟列表性能" }]);
    const ac = new AbortController();
    ac.abort();
    await assert.rejects(() => searchLibraryBodyBlocks(docIds, ["虚拟列表"], 20, { signal: ac.signal, fetchImpl }));
    registerLibraryFtsRunner(null);
    const sqlStatements = [];
    const prevFetch = globalThis.fetch;
    globalThis.fetch = undefined;
    globalThis.__siyuanFetchSyncPost = async (url, body) => {
        sqlStatements.push(body?.stmt || "");
        return { code: 0, data: [{ id: "20260101100000-blk0003", root_id: docIds[1], content: "回退命中 100%", updated: "20260101100000" }] };
    };
    try {
        const fallback = await searchLibraryBodyBlocks(docIds, ["100%"], 20);
        assert.equal(fallback.length, 1);
        assert.match(sqlStatements[0], /root_id IN \(/);
        assert.match(sqlStatements[0], /100\\%/);
    } finally {
        globalThis.__siyuanFetchSyncPost = undefined;
        globalThis.fetch = prevFetch;
    }
});

test("T-P1-11 B: 搜索防抖 + Abort 旧请求", async () => {
    const timers = [];
    const started = [];
    const debouncer = createSearchDebouncer(async (term, signal) => {
        started.push({ term, aborted: signal?.aborted });
        return `ok:${term}`;
    }, { delayMs: 50, setTimeoutFn: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; }, clearTimeoutFn: (h) => { h.cancelled = true; } });
    const p1 = debouncer.schedule("a");
    const p2 = debouncer.schedule("ab");
    assert.equal(timers[0].cancelled, true);
    await assert.rejects(p1, (err) => err.name === "AbortError");
    timers[1].fn();
    assert.equal(await p2, "ok:ab");
    assert.equal(started.length, 1);
    assert.equal(started[0].aborted, false);
    debouncer.dispose();
});

test("T-P1-11 B: 精确属性 JOIN 替代全表 IAL LIKE + 零预算阈值改动", () => {
    const stmt = exactAttributeExistsSql("custom-clip-unregistered", "true");
    assert.match(stmt, /JOIN attributes u ON u\.block_id=b\.id AND u\.name='custom-clip-unregistered'/);
    assert.equal(stmt.includes("ial LIKE"), false);
    const budget = JSON.parse(read("bundle-budget.json"));
    assert.equal(budget.ratchetBaselineBytes, 272420);
    assert.equal(JSON.parse(read("plugin.json")).version, "2027.1.1");
});
