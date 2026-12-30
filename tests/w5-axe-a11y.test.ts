/**
 * W5-A2：小驴拾遗 UI Regression（test:ui）axe-core 无障碍门禁。
 *
 * 复用 scripts/visual/preview-workbench.mjs 的隔离预览环境（真实 Svelte 生产组件 +
 * 合成 fixture + 真实 src/index.scss，不连思源内核/AI），在 Playwright 真浏览器中扫描：
 * 今日拾遗(resurface) / 读库(library) / 高亮(highlights) / 统计(stats) / 设置(settings) / 情境选文(context)
 * 桌面 1440×900 与移动 390×844 × 浅/深主题，共 24 场景。
 * 注入本地 axe-core/axe.min.js，仅 critical/serious 判红（必须为 0）；严禁 skip 兜底。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { createServer } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

const root = resolve(import.meta.dirname, "..");
const fixtures = resolve(root, "scripts/visual/fixtures");
const require = createRequire(import.meta.url);
const AXE_PATH = require.resolve("axe-core/axe.min.js");
const BLOCKING_IMPACTS = new Set(["critical", "serious"]);

const VIEWS = ["resurface", "library", "highlights", "stats", "settings", "context"] as const;
const VIEWPORTS = [
    { name: "desktop", width: 1440, height: 900, mobile: false, canvas: "tab" },
    { name: "mobile", width: 390, height: 844, mobile: true, canvas: "mobile" },
] as const;
const THEMES = ["light", "dark"] as const;

function loadPlaywright(): any {
    for (const candidate of [
        process.env.GLEAN_PLAYWRIGHT,
        "playwright",
        resolve(root, "..", "小驴打卡/node_modules/playwright"),
        resolve(root, "..", "小驴管家/node_modules/playwright"),
        resolve(root, "..", "小驴常用/node_modules/playwright"),
    ]) {
        if (!candidate) continue;
        try {
            return require(candidate);
        } catch {
            /* next */
        }
    }
    throw new Error("W5-A2 glean axe 门禁需要 Playwright；未解析到 playwright，禁止跳过");
}

test("W5-A2 拾遗 axe 静态契约：axe-core 仅 devDependency、critical/serious=0、test:ui strict 守卫保留且禁止 skip", () => {
    const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
    assert.equal(pkg.devDependencies?.["axe-core"], "^4.14.1");
    assert.equal(pkg.dependencies?.["axe-core"], undefined);
    assert.match(pkg.scripts?.["test:ui"] ?? "", /tests\/onboarding-mobile-touch\.test\.ts/);
    assert.match(pkg.scripts?.["test:ui"] ?? "", /tests\/w5-axe-a11y\.test\.ts/);
    const ci = readFileSync(resolve(root, ".github/workflows/ci.yml"), "utf8");
    assert.match(ci, /GLEAN_UI_REGRESSION_STRICT=1\s+pnpm run test:ui/);
    const self = readFileSync(resolve(root, "tests/w5-axe-a11y.test.ts"), "utf8");
    assert.match(self, /const BLOCKING_IMPACTS = new Set\(\["critical", "serious"\]\)/);
    assert.match(self, /page\.addScriptTag\(\{ path: AXE_PATH \}\)/);
    assert.match(self, /critical\/serious/);
    assert.doesNotMatch(self, /\b(?:test|it|describe)\.(?:skip|skipIf)\b/);
    assert.doesNotMatch(self, /\bt\.skip\(/);
    assert.ok(readFileSync(AXE_PATH).length > 1000);
});

test("W5-A2 拾遗真实组件 axe-core 审计：桌面 1440×900 与移动 390×844 × 浅/深主题 24 场景 critical/serious=0", { timeout: 180000 }, async () => {
    const playwright = loadPlaywright();
    const chromium = playwright.chromium;
    assert.ok(chromium, "未解析到 Playwright chromium，禁止跳过");
    const symbols = readFileSync(resolve(root, "src/bootstrap/icons.ts"), "utf8").match(/<symbol\b[\s\S]*?<\/symbol>/g)?.join("\n") ?? "";
    const server = await createServer({
        configFile: false,
        root: fixtures,
        publicDir: false,
        base: "./",
        logLevel: "error",
        resolve: { alias: { siyuan: resolve(fixtures, "siyuan-mock.mjs") } },
        plugins: [
            svelte(),
            {
                name: "w5-glean-axe-harness",
                transformIndexHtml(html: string) {
                    return html.replace("<!-- GLEAN_ICONS -->", `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">${symbols}</svg>`);
                },
                configureServer(devServer: any) {
                    devServer.middlewares.use((req: any, res: any, next: any) => {
                        const pathname = (req.url ?? "").split("?")[0];
                        const match = pathname.match(/^\/(?:plugins\/siyuan-glean\/)?chunks\/([a-z0-9-]+\.(?:js|css))$/i);
                        if (!match) return next();
                        const file = resolve(root, "dist/chunks", match[1]);
                        res.statusCode = 200;
                        res.setHeader("Content-Type", match[1].endsWith(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8");
                        res.end(readFileSync(file));
                    });
                    devServer.middlewares.use((req: any, res: any, next: any) => {
                        if (!req.url?.startsWith("/api/")) return next();
                        res.statusCode = 403;
                        res.setHeader("Content-Type", "application/json; charset=utf-8");
                        res.end(JSON.stringify({ code: -1, msg: "隔离预览禁止连接内核", data: null }));
                    });
                },
            },
        ],
        server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [root] } },
    });
    let browser: any;
    try {
        await server.listen();
        const address = server.httpServer?.address();
        const port = typeof address === "object" && address ? address.port : 0;
        assert.ok(port > 0, "Vite 隔离预览服务未启动");
        try {
            browser = await chromium.launch({ headless: true });
        } catch (error) {
            throw new Error(`W5-A2 glean axe 需要可启动的 Playwright Chromium（禁止跳过）：${error instanceof Error ? error.message : String(error)}`);
        }
        const blocked: string[] = [];
        let scanned = 0;
        const pageErrors: string[] = [];
        for (const viewport of VIEWPORTS) {
            for (const theme of THEMES) {
                const context = await browser.newContext({
                    viewport: { width: viewport.width, height: viewport.height },
                    isMobile: viewport.mobile,
                    hasTouch: viewport.mobile,
                    deviceScaleFactor: viewport.mobile ? 2 : 1,
                });
                const page = await context.newPage();
                page.on("pageerror", (error: any) => pageErrors.push(`[${viewport.name}/${theme}] ${String(error)}`));
                for (const view of VIEWS) {
                    const url = `http://127.0.0.1:${port}/?view=${view}&state=default&canvas=${viewport.canvas}&theme=${theme}`;
                    await page.goto(url, { waitUntil: "domcontentloaded" });
                    const selector = view === "settings"
                        ? ".glean-preview-frame .glean-settings"
                        : ".glean-preview-frame .glean-panel";
                    await page.locator(selector).first().waitFor({ state: "visible", timeout: 20_000 });
                    await page.addScriptTag({ path: AXE_PATH });
                    await page.waitForTimeout(500);
                    const result = await page.evaluate(async (targetSelector: string) => {
                        const stage = document.querySelector(targetSelector) || document.querySelector(".glean-preview-frame");
                        if (!stage) throw new Error(`axe 审计目标未渲染：${targetSelector}`);
                        const outcome = await (window as any).axe.run(stage, { resultTypes: ["violations"] });
                        return outcome.violations.map((violation: any) => ({
                            id: violation.id,
                            impact: violation.impact || "unknown",
                            help: violation.help,
                            nodes: violation.nodes.map((node: any) => ({
                                target: Array.isArray(node.target) ? node.target.join(" ") : String(node.target || ""),
                                html: String(node.html || "").slice(0, 240),
                                failureSummary: String(node.failureSummary || "").slice(0, 400),
                            })),
                        }));
                    }, selector);
                    scanned += 1;
                    const blocking = result.filter((violation: any) => BLOCKING_IMPACTS.has(violation.impact));
                    const nonBlocking = result.filter((violation: any) => !BLOCKING_IMPACTS.has(violation.impact));
                    const label = `${viewport.name}/${theme}/${view}`;
                    console.info(`${blocking.length === 0 ? "PASS" : "FAIL"} ${label}: critical/serious=${blocking.length} (non-blocking ${nonBlocking.length})`);
                    if (blocking.length > 0) {
                        const details = blocking.map((violation: any) =>
                            `  [axe:${violation.impact}] ${violation.id}: ${violation.help} (${violation.nodes.length} node(s))\n` +
                            violation.nodes.slice(0, 4).map((node: any) => `    target: ${node.target}\n    html: ${node.html}\n    ${node.failureSummary}`).join("\n"),
                        ).join("\n");
                        blocked.push(`${label}\n${details}`);
                    }
                }
                await context.close();
            }
        }
        assert.deepEqual(pageErrors, []);
        assert.equal(scanned, VIEWS.length * VIEWPORTS.length * THEMES.length);
        assert.equal(blocked.length, 0, `axe 发现 critical/serious 违规（必须为 0）：\n${blocked.join("\n")}`);
    } finally {
        await browser?.close().catch(() => {});
        await server.close();
    }
});
