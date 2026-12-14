#!/usr/bin/env node
/**
 * SY4 真实 UI 层基准：用 Vite 起真实 DockPanel.svelte（真实样式 + 真实组件），
 * 内存内核 mock 固定 5,001 行 + 固定往返延迟，Playwright 驱动无头 Chrome 统计：
 *  - 首屏：导航开始 → 第一行真实列表条目出现（window.__SY4_BENCH__.firstRowMs）
 *  - 下一页：点击“加载更多” → 行数增加的耗时；新路径分页器翻页单独记 page2FetchMs
 * 用法：node scripts/perf/sy4-ui/run.mjs [--label after] [--rounds 5] [--latency 12] [--out file]
 * 依赖 Playwright：默认从同级插件仓库 node_modules 解析，可用 SY4_PLAYWRIGHT 指定。
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../..");
const args = process.argv.slice(2);
const argValue = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const label = argValue("--label", "current");
const rounds = Number(argValue("--rounds", "5"));
const latencyMs = Number(argValue("--latency", "12"));
const outFile = argValue("--out", "");

const require = createRequire(import.meta.url);
let playwright;
for (const candidate of [process.env.SY4_PLAYWRIGHT, "D:/思源插件/小驴常用/node_modules/playwright", "D:/思源插件/小驴打卡/node_modules/playwright", "D:/思源插件/小驴管家/node_modules/playwright", "playwright"]) {
    if (!candidate) continue;
    try { playwright = require(candidate); break; } catch { /* try next */ }
}
if (!playwright) throw new Error("playwright not found; set SY4_PLAYWRIGHT to a playwright package path");
const { chromium } = playwright;
const chromePath = process.env.SY4_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";

const { createServer } = await import("vite");
const { svelte } = await import("@sveltejs/vite-plugin-svelte");
const symbols = readFileSync(resolve(repo, "src/index.ts"), "utf8").match(/<symbol\b[\s\S]*?<\/symbol>/g)?.join("\n") ?? "";
const server = await createServer({
    configFile: false,
    root: here,
    publicDir: false,
    base: "./",
    logLevel: "error",
    resolve: { alias: { siyuan: resolve(here, "siyuan-mock.mjs") } },
    plugins: [
        svelte(),
        {
            name: "sy4-bench-icons",
            transformIndexHtml(html) { return html.replace("<!-- GLEAN_ICONS -->", `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">${symbols}</svg>`); },
            configureServer(srv) {
                srv.middlewares.use((req, res, next) => {
                    if (!req.url?.startsWith("/api/")) return next();
                    res.statusCode = 403;
                    res.end(JSON.stringify({ code: -1, msg: "bench forbids kernel", data: null }));
                });
            },
        },
    ],
    server: { host: "127.0.0.1", port: 4197, strictPort: false, fs: { allow: [repo] } },
});
await server.listen();
const port = server.httpServer.address().port;
const base = `http://127.0.0.1:${port}/`;

const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ["--no-first-run", "--disable-popup-blocking"] });
const median = (values) => { const sorted = [...values].sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2; };
const round2 = (value) => value === null || value === undefined ? null : Math.round(value * 10) / 10;

const scenarios = ["cold-desktop", "cold-mobile", "warm-desktop", "warm-mobile"];
const result = { label, repo, rows: 5001, latencyMs, rounds, date: new Date().toISOString(), scenarios: {} };

for (const scenario of scenarios) {
    const [mode, canvas] = scenario.split("-");
    const samples = [];
    for (let round = 0; round < rounds; round += 1) {
        const context = await browser.newContext({ viewport: canvas === "mobile" ? { width: 390, height: 844 } : { width: 1280, height: 800 }, locale: "zh-CN" });
        const page = await context.newPage();
        const pageErrors = [];
        page.on("pageerror", (error) => pageErrors.push(String(error)));
        page.on("console", (msg) => { if (msg.type() === "error") pageErrors.push(msg.text()); });
        const url = `${base}?mode=${mode}&canvas=${canvas}&latency=${latencyMs}`;
        await page.goto(url, { waitUntil: "domcontentloaded" });
        try {
            await page.waitForFunction(() => window.__SY4_MARK_FIRST_ROW__ === true, null, { timeout: 20000 });
        } catch (error) {
            const state = await page.evaluate(() => ({
                bench: window.__SY4_BENCH__,
                calls: window.__SY4_UI_CALLS__,
                text: document.querySelector("#app")?.innerText?.slice(0, 600),
                html: document.querySelector("#app")?.innerHTML?.slice(0, 400),
                titles: window.__SY4_ROW_TITLES__,
            })).catch((e) => ({ evalError: String(e) }));
            console.error("BENCH_TIMEOUT", scenario, JSON.stringify({ pageErrors, state }, null, 2));
            await context.close();
            throw error;
        }
        const first = await page.evaluate(() => ({ ...window.__SY4_BENCH__, titles: window.__SY4_ROW_TITLES__.length, unique: new Set(window.__SY4_ROW_TITLES__).size, calls: structuredClone(window.__SY4_UI_CALLS__ ?? {}) }));
        // 下一页：第一次点“加载更多”到行数增长
        const before = first.titles;
        const loadStart = Date.now();
        await page.locator(".glean-list-more button").first().click();
        await page.waitForFunction((count) => (window.__SY4_ROW_TITLES__?.length ?? 0) > count, before, { timeout: 15000 });
        const loadMoreMs = Date.now() - loadStart;
        // 下一页读取：分页器第 2 页完成时间（真实网络往返 + 投影），由页面内 tick 记录。
        await page.waitForFunction(() => window.__SY4_BENCH__.page2Ms !== null, null, { timeout: 15000 }).catch(() => undefined);
        const finalState = await page.evaluate(() => ({
            count: window.__SY4_ROW_TITLES__.length,
            unique: new Set(window.__SY4_ROW_TITLES__).size,
            page2Ms: window.__SY4_BENCH__.page2Ms,
            calls: structuredClone(window.__SY4_UI_CALLS__ ?? {}),
        }));
        const page2FetchMs = finalState.page2Ms === null ? null : round2(finalState.page2Ms);
        samples.push({
            round: round + 1,
            firstRowMs: round2(first.firstRowMs),
            firstRowCount: first.firstRowCount,
            callsAtFirstRow: first.callsAtFirstRow,
            loadMoreMs,
            page2FetchMs,
            finalRows: finalState.count,
            finalUnique: finalState.unique,
        });
        await context.close();
    }
    const med = (key) => { const vals = samples.map((s) => s[key]).filter((v) => typeof v === "number"); return vals.length ? round2(median(vals)) : null; };
    result.scenarios[scenario] = {
        median: {
            firstRowMs: med("firstRowMs"),
            loadMoreMs: med("loadMoreMs"),
            page2FetchMs: med("page2FetchMs"),
        },
        samples,
    };
}

await browser.close();
await server.close();
const json = JSON.stringify(result, null, 2);
if (outFile) { mkdirSync(dirname(resolve(outFile)), { recursive: true }); writeFileSync(resolve(outFile), `${json}\n`, "utf8"); }
console.log(json);
