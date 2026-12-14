#!/usr/bin/env node
/**
 * SY4 大库阅读列表基线：固定 5,001 行，测量首屏、下一页与整库重取。
 * 用法：node scripts/perf/sy4-list-paging.mjs [--write]
 * 结果写入 output/perf/sy4-list-paging.json（被 .gitignore 忽略），供报告引用。
 */
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ROWS = 5001;
const PAGE_SIZE = 200;
const LATENCY_MS = 4;
const RUNS = 7;
const OUT = path.join(REPO_ROOT, "output", "perf", "sy4-list-paging.json");

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "sy4-perf:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "sy4-perf:siyuan") {
            return { format: "module", source: "export const fetchSyncPost = (...args) => globalThis.__sy4Post(...args);", shortCircuit: true };
        }
        return nextLoad(url, context);
    },
});

const { createAvPager, renderView } = await import("../../src/api/av.ts");
const { filterAndSortLibrary } = await import("../../src/domain/library-view.ts");

const avId = "20261004100000-av00001";
const dbBlockId = "20261004100000-db00001";
const rows = Array.from({ length: ROWS }, (_, index) => ({
    id: `20261005120000-${String(index + 1).padStart(7, "0")}`,
    cells: [
        { value: { keyID: "20261004100000-key0001", type: "block", block: { id: `20261004120000-${String(index + 1).padStart(7, "0")}`, content: `文章 ${index + 1}` } } },
        { value: { keyID: "20261004100000-key0002", type: "select", mSelect: [{ content: index % 2 ? "reading" : "later" }] } },
    ],
}));
const columns = [
    { id: "20261004100000-key0001", name: "文档", type: "block" },
    { id: "20261004100000-key0002", name: "状态", type: "select" },
];
const calls = [];
let delayMs = LATENCY_MS;

globalThis.__sy4Post = async (route, body) => {
    calls.push({ route, body });
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (route !== "/api/av/renderAttributeView") throw new Error(`unexpected ${route}`);
    const page = Number(body.page ?? 1);
    const size = Number(body.pageSize ?? PAGE_SIZE);
    return { code: 0, data: { view: { columns, rows: rows.slice((page - 1) * size, page * size) } } };
};

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function timed(action) {
    const started = process.hrtime.bigint();
    const value = await action();
    return { ms: Number(process.hrtime.bigint() - started) / 1e6, value };
}

const result = { rows: ROWS, pageSize: PAGE_SIZE, latencyMs: LATENCY_MS, runs: RUNS, measuredAt: new Date().toISOString() };

// 1) 旧整库重取：一次 renderView 读完 5,001 行（= 旧首屏必须等全部页）。
const full = [];
const fullPages = [];
for (let run = 0; run < RUNS; run += 1) {
    calls.length = 0;
    const { ms, value } = await timed(() => renderView(avId, dbBlockId));
    full.push(ms);
    fullPages.push(calls.length);
    // 旧实现 25 页封顶：5,001 行只能读到 5,000 行并标记 page-limit。
    if (value.view.rows.length !== 5000 || value.read?.reason !== "page-limit") {
        throw new Error(`full read ${value.view.rows.length} reason ${value.read?.reason}`);
    }
}
result.oldFullReadMs = median(full);
result.oldFullReadPages = fullPages.at(-1);
result.oldFullReadAllRuns = full;

// 2) 新分页器：首屏只取第 1 页；下一页只取第 2 页（不与整库读取叠加）。
const pagedFirst = [];
const pagedNext = [];
const pagedPages = [];
for (let run = 0; run < RUNS; run += 1) {
    calls.length = 0;
    const pager = createAvPager(avId, dbBlockId);
    const first = await timed(() => pager.first());
    pagedFirst.push(first.ms);
    if (first.value.rows.length !== PAGE_SIZE) throw new Error(`first page ${first.value.rows.length}`);
    const next = await timed(() => pager.next());
    pagedNext.push(next.ms);
    if (next.value.rows.length !== PAGE_SIZE * 2) throw new Error(`next page ${next.value.rows.length}`);
    pagedPages.push(calls.length);
}
result.pagedFirstScreenMs = median(pagedFirst);
result.pagedNextPageMs = median(pagedNext);
result.pagedPagesPerRun = pagedPages.at(-1);
result.pagedFirstScreenAllRuns = pagedFirst;
result.pagedNextPageAllRuns = pagedNext;

// 3) 列表纯计算：首屏 80 行 + 下一页到 160 行（与网络无关，5,001 条）。
const items = rows.map((row) => ({
    kind: "clip",
    id: row.cells[0].value.block.id,
    title: `文章 ${row.id}`,
    summary: "",
    hpath: `/文章/${row.id}`,
    updated: "20261004120000",
    status: row.cells[1].value.mSelect[0].content,
    site: "example.org",
    tags: [],
    aiTags: [],
    words: 1000,
    minutes: 5,
    priority: 0,
    rating: 0,
    favorite: false,
}));
const firstScreen = [];
const nextPage = [];
for (let run = 0; run < RUNS; run += 1) {
    const one = await timed(() => filterAndSortLibrary(items, { status: "all", sortBy: "time", direction: "desc" }).slice(0, 80));
    firstScreen.push(one.ms);
    const two = await timed(() => filterAndSortLibrary(items, { status: "all", sortBy: "time", direction: "desc" }).slice(0, 160));
    nextPage.push(two.ms);
}
result.listFirstScreenMs = median(firstScreen);
result.listNextPageMs = median(nextPage);
result.listFirstScreenAllRuns = firstScreen;
result.listNextPageAllRuns = nextPage;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(result, null, 2)}\n`, "utf8");
console.log(JSON.stringify(result, null, 2));
