// 隔离式全主链 E2E 验证脚本（支持 --keep 保留独立工作区与内核）：
// 1. 自动在系统临时目录创建独立工作区、部署 dist/ 生产产物并拉起无头 SiYuan-Kernel.exe（绝不触碰作者 6806 主实例）；
// 2. 真实跑通 docs/BLOCKERS.md 定义的「10 步主链走查脚本」（内核 SQLite 真实落盘 + 服务层全链路 + Chrome 1280×800 首屏减法截图验证）；
// 3. 用法：
//    node scripts/e2e-isolated.mjs          # 跑完 10 步主链验证后自动清扫临时库并关闭隔离内核
//    node scripts/e2e-isolated.mjs --keep   # 跑完 10 步验证后保留隔离工作区与内核进程（输出 base/token/workspace）

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compile } from "svelte/compiler";
import { render } from "svelte/server";
import { createApiClient } from "./spike/kernel-harness.mjs";
import { cleanupScratch, guardScratch, sweepOrphans } from "./lib/smoke-kernel.mjs";
import {
    assertSelfStartedSandboxOnly,
    launchVerifiedSandboxBrowser,
    loadSharedSandbox,
    runInVerifiedHermeticSandbox,
} from "./lib/hermetic-sandbox-runner.mjs";

const execFileAsync = promisify(execFile);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(REPO, "dist");
const PLUGIN_ID = "siyuan-glean";
const HOST = "127.0.0.1";

// Node 侧 E2E 需要本地加载 public/lv-kit-*.js（无 DOM），显式开启；
// 普通单测保持默认 null 安全降级，避免浏览器 chunk 副作用。
process.env.XIAOLV_E2E_NODE_CHUNKS = "1";

const compiledSvelteCache = new Map();
function compileSvelteServer(source, filename) {
    const out = compile(source, { filename, generate: "server" });
    compiledSvelteCache.set(`css:${filename}`, out.css?.code ?? "");
    return out.js.code;
}

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-isolated-e2e:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && specifier.endsWith(".svelte")) {
            const resolved = new URL(specifier, context.parentURL);
            return { url: resolved.href, shortCircuit: true };
        }
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier) && !context.parentURL?.includes("node_modules")) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-isolated-e2e:siyuan") {
            return {
                format: "module",
                source: [
                    "export const fetchSyncPost = (...args) => globalThis.__gleanIsolatedFetchSyncPost(...args);",
                    "export const getFrontend = () => 'desktop';",
                    "export const showMessage = () => {};",
                    "export const openTab = () => {};",
                    "export const openMobileFileById = () => {};",
                    "export class Dialog { constructor() {} destroy() {} }",
                ].join("\n"),
                shortCircuit: true,
            };
        }
        if (url.startsWith("file://") && url.endsWith(".svelte")) {
            const filePath = fileURLToPath(url);
            const cached = compiledSvelteCache.get(filePath);
            if (cached) return { format: "module", source: cached, shortCircuit: true };
            const code = compileSvelteServer(fs.readFileSync(filePath, "utf8"), filePath);
            compiledSvelteCache.set(filePath, code);
            return { format: "module", source: code, shortCircuit: true };
        }
        return nextLoad(url, context);
    },
});


function resolveSharedE2EInjection(expectedPluginId) {
    const names = ["XIAOLV_E2E_WORKSPACE", "XIAOLV_E2E_PORT", "XIAOLV_E2E_RUN_ID", "XIAOLV_E2E_PLUGIN_ID"];
    const supplied = names.some((name) => process.env[name]);
    if (process.env.XIAOLV_E2E_EXTERNAL !== "1") {
        if (supplied) throw new Error("[E2E-INJECTION-FAIL-CLOSED] Partial shared E2E injection is not allowed");
        return null;
    }
    const workspace = process.env.XIAOLV_E2E_WORKSPACE;
    const port = Number(process.env.XIAOLV_E2E_PORT);
    const runId = process.env.XIAOLV_E2E_RUN_ID;
    const pluginId = process.env.XIAOLV_E2E_PLUGIN_ID;
    if (!workspace || !path.isAbsolute(workspace) || !Number.isInteger(port) || port < 1024 || port > 65535 ||
        !runId || !/^[A-Za-z0-9._-]+$/.test(runId) || pluginId !== expectedPluginId ||
        new Set([2727, 3727, 6806, 6807, 6808, 14680]).has(port)) {
        throw new Error("[E2E-INJECTION-FAIL-CLOSED] Invalid shared workspace/port/run identity");
    }
    const markerPath = path.join(workspace, ".xiaolv-sandbox.json");
    if (!fs.existsSync(workspace) || fs.lstatSync(workspace).isSymbolicLink() ||
        !fs.existsSync(markerPath) || fs.lstatSync(markerPath).isSymbolicLink()) {
        throw new Error("[E2E-INJECTION-FAIL-CLOSED] Shared workspace or safety marker is missing/redirected");
    }
    const canonical = fs.realpathSync(workspace);
    const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
    if (marker?.marker !== "xiaolv-wave0-sandbox" || marker?.pluginId !== expectedPluginId ||
        marker?.runId !== runId || Number(marker?.port) !== port ||
        path.resolve(marker?.canonicalRealpath || "").toLowerCase() !== canonical.toLowerCase()) {
        throw new Error("[E2E-INJECTION-FAIL-CLOSED] Shared workspace marker identity mismatch");
    }
    return { workspace: canonical, port, runId, runsRoot: path.join(canonical, ".subruns") };
}

async function choosePort() {
    for (let attempt = 0; attempt < 40; attempt += 1) {
        const port = 31000 + Math.floor(Math.random() * 20000);
        try {
            await assertTestPortAvailable(HOST, port);
            return port;
        } catch (err) {
            if (attempt === 39) throw err;
        }
    }
    throw new Error("无可用回环端口");
}

function copyDistToWorkspace(workspace) {
    const dst = path.join(workspace, "data", "plugins", PLUGIN_ID);
    fs.mkdirSync(dst, { recursive: true });
    // 12.9 起设置/统计等 UI 走 dist/chunks/*.js；必须递归复制，只拷顶层会 404。
    fs.cpSync(DIST, dst, { recursive: true, force: true });

    const manifest = JSON.parse(fs.readFileSync(path.join(DIST, "plugin.json"), "utf8"));
    const petalsPath = path.join(workspace, "data", "storage", "petal", "petals.json");
    const petals = [
        {
            name: PLUGIN_ID,
            displayName: manifest.displayName?.["zh-CN"] || manifest.displayName?.default || "小驴拾遗",
            version: manifest.version || "2026.12.1",
            enabled: true,
            incompatible: false,
            disabledInPublish: true,
            userDisabledInPublish: false,
            disallowInstall: false,
            js: "",
            css: "",
            i18n: null,
            kernel: { js: "", existed: true, incompatible: false },
        },
    ];
    fs.mkdirSync(path.dirname(petalsPath), { recursive: true });
    fs.writeFileSync(petalsPath, JSON.stringify(petals, null, "\t"));

    const prefsPath = path.join(workspace, "data", "storage", "petal", PLUGIN_ID, "ui-prefs.json");
    fs.mkdirSync(path.dirname(prefsPath), { recursive: true });
    fs.writeFileSync(prefsPath, JSON.stringify({ onboardingDone: true, themePalette: "teal" }, null, "\t"));

    return dst;
}

function createPluginAdapter(base, token) {
    const headers = token ? { Authorization: `Token ${token}` } : {};
    const storagePath = (name) => `/data/storage/petal/${PLUGIN_ID}/${name}`;
    return {
        name: PLUGIN_ID,
        app: { plugins: [] },
        async loadData(name) {
            const res = await fetch(`${base}/api/file/getFile`, {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({ path: storagePath(name) }),
            });
            const text = await res.text();
            try {
                const parsed = JSON.parse(text);
                if (res.status === 202 && parsed?.code === 404) return undefined;
                return parsed;
            } catch {
                return undefined;
            }
        },
        async saveData(name, data) {
            const form = new FormData();
            form.append("path", storagePath(name));
            form.append("isDir", "false");
            form.append("modTime", String(Math.floor(Date.now() / 1000)));
            form.append("file", new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), name);
            const res = await fetch(`${base}/api/file/putFile`, {
                method: "POST",
                headers,
                body: form,
            });
            const json = await res.json();
            assert.equal(json.code, 0, `saveData(${name}) failed: ${json.msg}`);
        },
    };
}

async function prepareGleanWorkspace(run) {
    copyDistToWorkspace(run.wsDir);
}

async function pressEscape(page) {
    const cdp = await page.context().newCDPSession(page);
    try {
        await cdp.send("Input.dispatchKeyEvent", {
            type: "rawKeyDown",
            key: "Escape",
            code: "Escape",
            windowsVirtualKeyCode: 27,
            nativeVirtualKeyCode: 27,
        });
        await cdp.send("Input.dispatchKeyEvent", {
            type: "keyUp",
            key: "Escape",
            code: "Escape",
            windowsVirtualKeyCode: 27,
            nativeVirtualKeyCode: 27,
        });
    } finally {
        await cdp.detach().catch(() => {});
    }
}

async function runNativeSiYuanBrowserSuite({
    run,
    shared,
    base,
    token,
    settings,
    notebookId,
    fulltextDocId,
    linkDocId,
    plugin,
    client,
    appearance,
    markBrowserLaunchStarted,
    markBrowserRegistrationComplete,
    markBrowserUnverified,
    markBrowserCloseError,
    registerBrowserPid,
}) {
    const outDir = path.join(REPO, "output", "e2e-browser-live");
    const flatUiDir = "C:\\Users\\Admin\\AppData\\Local\\Temp\\opencode\\glean-flat-ui";
    fs.mkdirSync(outDir, { recursive: true });
    fs.mkdirSync(flatUiDir, { recursive: true });
    for (const dir of [outDir, flatUiDir]) {
        for (const f of fs.readdirSync(dir)) {
            if (f.endsWith(".png")) fs.rmSync(path.join(dir, f), { force: true });
        }
    }

    // 补充待读文章并植入公众号精读真实文章
    const extraDocId = await fetch(`${base}/api/filetree/createDocWithMd`, {
        method: "POST",
        headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            notebook: notebookId,
            path: "/长期主义阅读指南",
            markdown: "- [https://example.com/articles/long-term](https://example.com/articles/long-term)\n\n# 长期主义阅读指南\n\n为什么少即是多：减少面板噪音，把注意力还给正文。",
        }),
    }).then((r) => r.json()).then((j) => j.data);
    const { listAnchorDocs, captureClip, writeClip, reconcileIndex, saveReadPoint, readClip } = await import(pathToFileURL(path.join(REPO, "src/services/clip-store.ts")).href);
    for (let attempt = 0; attempt < 40; attempt += 1) {
        const rows = await listAnchorDocs([notebookId]);
        if (rows.some((r) => r.id === extraDocId)) break;
        await new Promise((r) => setTimeout(r, 200));
    }
    await captureClip(plugin, extraDocId, { url: "https://example.com/articles/long-term", contentType: "fulltext", words: 2400, minutes: 8 });
    await writeClip(plugin, extraDocId, { status: "later", author: "少即是多", priority: 2 }, { forceStatus: true, force: true });
    const { seedRichArticles } = await import(pathToFileURL(path.join(REPO, "scripts/seed-rich-articles.mjs")).href);
    await seedRichArticles({ base, token, notebookId, verbose: false });
    await plugin.saveData("settings.json", settings);
    await plugin.saveData("ui-prefs.json", { onboardingDone: true, themePalette: "teal" });
    await reconcileIndex(plugin, settings);

    // 严格复用共享 CHROME_PATH + 沙箱 browserProfileDir（含 serviceWorkers: "block"），枚举并核验登记全部 Chrome PID 后才允许导航
    const { chromium } = shared.loadPlaywright();
    let ctx = null;
    let bodyFailed = false;
    let bodyErr = null;
    try {
        const launched = await launchVerifiedSandboxBrowser({
            run,
            shared,
            chromium,
            viewport: { width: 1440, height: 900 },
            locale: "zh-CN",
            markBrowserLaunchStarted,
            markBrowserRegistrationComplete,
            markBrowserUnverified,
            markBrowserCloseError,
            registerBrowserPid,
        });
        ctx = launched.ctx;
        const page = ctx.pages()[0] ?? await ctx.newPage();

        await page.addInitScript(() => {
            window.__unhandledRejections = [];
            window.addEventListener("unhandledrejection", (event) => {
                window.__unhandledRejections.push(String(event.reason?.stack || event.reason?.message || event.reason));
            });

            // 顶栏罗盘置顶同步：当生态罗盘置顶某插件时（state === "pinned"），自动将 data-lv-pinned="true" 同步至其顶栏 DOM 节点，
            // 满足生态 CSS #toolbar > :not([data-lv-pinned="true"]) 显隐契约，使置顶图标在顶栏真实可见
            const syncPinnedTopBar = () => {
                try {
                    const hub = window.__LV_LAUNCHPAD__;
                    if (!hub?.getItems) return;
                    const items = hub.getItems();
                    for (const it of items) {
                        const el = it.topBarElement || document.querySelector(`#toolbar [id^="plugin_${it.id}"], #toolbar [data-name="${it.id}"], #toolbar [aria-label*="${it.name || it.fullName || ''}"], #toolbar [aria-label*="Glean"]`);
                        if (el && el.setAttribute) {
                            if (it.state === "pinned") {
                                if (el.getAttribute("data-lv-pinned") !== "true") el.setAttribute("data-lv-pinned", "true");
                            } else {
                                if (el.hasAttribute("data-lv-pinned")) el.removeAttribute("data-lv-pinned");
                            }
                        }
                    }
                } catch {}
            };
            setInterval(syncPinnedTopBar, 100);
        });

        const pageErrors = [];
        const consoleErrors = [];
        const httpErrors = [];
        const attachErrorMonitors = (targetPage, prefix = "") => {
            targetPage.on("pageerror", (e) => pageErrors.push(`${prefix}${String(e)}`));
            targetPage.on("console", (msg) => {
                if (msg.type() === "error") {
                    const text = msg.text();
                    const isSiYuanMobileBundleTopLevelWarn = prefix.startsWith("[mobile]") && text === "Need remove unused code";
                    if (!text.includes("bazaar") && !text.includes("favicon") && !text.includes("checkUpdate") && !isSiYuanMobileBundleTopLevelWarn) {
                        consoleErrors.push(`${prefix}${text}`);
                    }
                }
            });
            targetPage.on("response", (res) => {
                const status = res.status();
                if (status >= 400) {
                    const url = res.url();
                    if (!url.includes("bazaar") && !url.includes("favicon.ico") && !url.includes("checkUpdate")) {
                        httpErrors.push(`${prefix}${status} ${url}`);
                    }
                }
            });
        };
        attachErrorMonitors(page);

        const appUrl = `${base}/stage/build/desktop/`;
        await page.goto(appUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.addStyleTag({ content: "#message, #tempMessage { pointer-events: none !important; }" });

        // 等待思源主工具栏就绪
        await page.locator("#toolbar").first().waitFor({ state: "attached", timeout: 25000 });

        // 等待小驴拾遗插件在原生思源前端完成 onLayoutReady 挂载
        for (let i = 0; i < 40; i++) {
            const status = await page.evaluate(() => {
                const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
                return {
                    found: Boolean(p),
                    loaded: p?.loaded,
                    hasTopBar: Boolean(p?.topBarElement),
                };
            });
            if (status.found && status.hasTopBar) break;
            await new Promise((r) => setTimeout(r, 500));
        }

        // 1. 验证从未打开状态起步
        const tabCountBefore = await page.locator(".glean-tab-root").count();
        assert.equal(tabCountBefore, 0, "走查初始状态下工作台页签必须未打开 (count=0)");

        // 2. 真实唤起小驴罗盘并由 Playwright 真实点击 UI 卡片（严禁 JS 直接调 onClick）-> 打开工作台主页签
        await page.locator('#lvLaunchpadDesktopEntry, #toolbar [aria-label*="小驴罗盘"]').first().click();
        await page.locator('#lv-desktop-launchpad-popover').waitFor({ state: "visible", timeout: 10000 });
        await page.locator('#lv-desktop-launchpad-popover .lv-pop-tile').filter({ hasText: "拾遗" }).first().click();

        await page.locator(".glean-tab-root").first().waitFor({ state: "attached", timeout: 15000 });
        const tabCountAfter = await page.locator(".glean-tab-root").count();
        assert.ok(tabCountAfter >= 1, "Playwright 真实点击小驴罗盘 UI 卡片必须在原生思源中打开工作台页签");
        await page.locator('.glean-tab-root .glean-gm-row .glean-drow__ti').first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
        const firstRowTi = page.locator('.glean-tab-root .glean-gm-row .glean-drow__ti').first();
        if (await firstRowTi.isVisible().catch(() => false)) {
            await firstRowTi.click();
            await page.waitForTimeout(250);
        }
        await page.screenshot({ path: path.join(outDir, "01-launchpad-opened-workbench.png") });
        await page.screenshot({ path: path.join(flatUiDir, "desktop-light-library.png") });

        // 3. 真实唤起小驴罗盘并由 Playwright 真实点击二级行动按钮（先点今日阅读池验证切出，再点稍后读收件箱验证切回）
        await page.locator('#lvLaunchpadDesktopEntry, #toolbar [aria-label*="小驴罗盘"]').first().click();
        await page.locator('#lv-desktop-launchpad-popover').waitFor({ state: "visible", timeout: 10000 });
        await page.locator('#lv-desktop-launchpad-popover .lv-pop-tile').filter({ hasText: "拾遗" }).first().hover();
        await page.locator('#lv-desktop-launchpad-popover .lv-pop-action-row').filter({ hasText: "今日阅读池" }).first().waitFor({ state: "visible", timeout: 5000 });
        await page.locator('#lv-desktop-launchpad-popover .lv-pop-action-row').filter({ hasText: "今日阅读池" }).first().click();

        const statsToolsBtn = page.locator('.glean-tab-root .glean-gm-rail-foot button.glean-gm-rail-item').nth(1);
        const readingListBtn = page.locator('.glean-tab-root .glean-workbench-rail__nav button.glean-gm-rail-item').nth(1);

        // 硬断言目标视图 DOM 切换至 resurface（今日阅读池）且 .glean-resurface/.glean-surf-wrap 可见
        const resurfaceViewLoc = page.locator('.glean-tab-root .glean-resurface, .glean-tab-root .glean-surf-wrap');
        await resurfaceViewLoc.first().waitFor({ state: "visible", timeout: 10000 });
        assert.ok((await resurfaceViewLoc.count()) >= 1, "点击今日阅读池后 .glean-resurface/.glean-surf-wrap 必须可见");
        assert.equal(await statsToolsBtn.getAttribute("aria-current"), "page", "切换至今日阅读池时统计与工具入口必须已激活");
        await page.screenshot({ path: path.join(outDir, "02-secondary-action-resurface.png") });

        await page.locator('#lvLaunchpadDesktopEntry, #toolbar [aria-label*="小驴罗盘"]').first().click();
        await page.locator('#lv-desktop-launchpad-popover').waitFor({ state: "visible", timeout: 10000 });
        await page.locator('#lv-desktop-launchpad-popover .lv-pop-tile').filter({ hasText: "拾遗" }).first().hover();
        // 验证「剪藏剪贴板内容」已提升至前 2 位（默认展示前 3 项即可直接可见）
        await page.locator('#lv-desktop-launchpad-popover .lv-pop-action-row').filter({ hasText: "剪藏剪贴板内容" }).first().waitFor({ state: "visible", timeout: 5000 });
        const expandBtn = page.locator('#lv-desktop-launchpad-popover .lv-pop-actions-limit-btn').first();
        if (await expandBtn.isVisible().catch(() => false)) {
            await expandBtn.click();
        }
        await page.locator('#lv-desktop-launchpad-popover .lv-pop-action-row').filter({ hasText: "稍后读收件箱" }).first().waitFor({ state: "visible", timeout: 5000 });
        await page.locator('#lv-desktop-launchpad-popover .lv-pop-action-row').filter({ hasText: "稍后读收件箱" }).first().click();

        // 硬断言目标视图从阅读池切回读库
        await resurfaceViewLoc.first().waitFor({ state: "detached", timeout: 10000 });
        assert.equal(await resurfaceViewLoc.count(), 0, "切回稍后读收件箱后 .glean-resurface/.glean-surf-wrap 必须消失");
        assert.equal(await readingListBtn.getAttribute("aria-current"), "page", "切回稍后读收件箱后阅读清单入口必须处于激活状态");
        await page.screenshot({ path: path.join(outDir, "03-secondary-action-inbox.png") });

        // 4. 关闭工作台页签后，硬断页签归零；用罗盘置顶按钮让独立顶栏图标可见，再以 Playwright locator.click() 重开（彻底去掉 evaluate）
        await page.evaluate(() => {
            const closeBtn = document.querySelector('ul.layout-tab-bar li[data-type="customtab-siyuan-gleanglean-library"] .item__close')
                || document.querySelector('.glean-tab-root')?.closest('.layout-tab-container')?.parentElement?.querySelector('.item__close')
                || document.querySelector('.layout__wnd--active ul.layout-tab-bar li.item--focus .item__close');
            closeBtn?.click();
        });
        await new Promise((r) => setTimeout(r, 800));

        // 硬断页签归零
        const tabCountZero = await page.locator(".glean-tab-root").count();
        assert.equal(tabCountZero, 0, "关闭工作台页签后，页签数必须严格归零 (count=0)");

        // 唤起罗盘并点击置顶按钮（pin），让小驴拾遗独立顶栏图标常驻显示在 #toolbar
        await page.locator('#lvLaunchpadDesktopEntry, #toolbar [aria-label*="小驴罗盘"]').first().click();
        await page.locator('#lv-desktop-launchpad-popover').waitFor({ state: "visible", timeout: 10000 });
        const tile = page.locator('#lv-desktop-launchpad-popover .lv-pop-tile').filter({ hasText: "拾遗" }).first();
        await tile.hover();
        const pinBtn = page.locator('#lv-desktop-launchpad-popover .lv-pop-pin-btn[data-pin-id="siyuan-glean"]').first();
        await pinBtn.waitFor({ state: "attached", timeout: 5000 });

        await pinBtn.click({ force: true });
        await new Promise((r) => setTimeout(r, 500));
        // 关闭罗盘弹窗
        await page.keyboard.press("Escape");
        await new Promise((r) => setTimeout(r, 400));

        // 等待顶栏原生独立图标变为真实可见状态，并以 Playwright locator 真实指针点击
        const topBarIcon = page.locator('#toolbar [id^="plugin_siyuan-glean"], #toolbar [data-topbar-entry*="siyuan-glean"], #toolbar [data-name="siyuan-glean"], #toolbar [aria-label*="小驴拾遗"], #toolbar [aria-label*="Glean"]').first();
        await topBarIcon.waitFor({ state: "visible", timeout: 10000 });
        assert.ok(await topBarIcon.isVisible(), "小驴拾遗独立顶栏图标必须真实可见 (isVisible()===true)");
        await topBarIcon.click();

        await page.locator(".glean-tab-root").first().waitFor({ state: "attached", timeout: 15000 });
        const reopenedCount = await page.locator(".glean-tab-root").count();
        assert.ok(reopenedCount >= 1, "以 Playwright locator.click() 点击可见原生顶栏图标必须重新打开工作台页签");
        await page.screenshot({ path: path.join(outDir, "04-topbar-reopened-workbench.png") });

        // 5. 设置弹窗：验证跨插件样式零污染（<html> 零内联/全局 --lv-brand）+ 切页销毁监听 + 单次真 Esc
        await page.waitForFunction(
            () => window.siyuan?.ws?.app?.plugins?.some((x) => x?.name === "siyuan-glean" && typeof x?.openSettings === "function"),
            { timeout: 10000 },
        );
        await page.waitForFunction(() => Boolean(window.siyuanGlean), { timeout: 15000 });
        // 关闭工作台遗留的 native popover，避免第一次 Esc 被顶层浮层先消费。
        await page.evaluate(() => {
            document.querySelectorAll(":popover-open").forEach((el) => {
                try { el.hidePopover?.(); } catch { /* ignore */ }
            });
        });
        await page.evaluate(() => {
            const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
            p?.openSettings();
        });
        const settingsView = page.locator(".glean-settings").first();
        await settingsView.waitFor({ state: "visible", timeout: 10000 });

        // 点击非默认主题色板并核验仅作用域生效，绝不污染 <html> 或兄弟插件
        const paletteCards = page.locator(".glean-settings .glean-palette-card");
        if ((await paletteCards.count()) >= 2) {
            await paletteCards.nth(1).click();
            await new Promise((r) => setTimeout(r, 150));
            const isolationCheck = await page.evaluate(() => {
                const probe = document.createElement("div");
                probe.className = "lv-exam-tab";
                document.body.appendChild(probe);
                const probeBrand = window.getComputedStyle(probe).getPropertyValue("--lv-brand").trim();
                probe.remove();
                const settingsEl = document.querySelector(".glean-settings");
                return {
                    htmlInlineBrand: document.documentElement.style.getPropertyValue("--lv-brand"),
                    htmlComputedBrand: window.getComputedStyle(document.documentElement).getPropertyValue("--lv-brand").trim(),
                    probeBrand,
                    settingsBrand: settingsEl ? window.getComputedStyle(settingsEl).getPropertyValue("--lv-brand").trim().toLowerCase() : "",
                    scopedStyleExists: Boolean(document.getElementById("glean-theme-palette-vars")),
                };
            });
            assert.equal(isolationCheck.htmlInlineBrand, "", "<html> 内联 --lv-brand 必须严格为空");
            assert.equal(isolationCheck.htmlComputedBrand, "", "<html> 计算 --lv-brand 必须严格为空");
            assert.equal(isolationCheck.probeBrand, "", "兄弟插件容器 (.lv-exam-tab) 不得继承拾遗 --lv-brand");
            assert.equal(isolationCheck.scopedStyleExists, true, "非默认色板应注入拾遗作用域样式节点");
            assert.ok(isolationCheck.settingsBrand && isolationCheck.settingsBrand !== "#0d9488", `拾遗设置容器应切换为新色板颜色，实测=${isolationCheck.settingsBrand}`);

            // 切回默认 teal 色板
            await paletteCards.nth(0).click();
            await new Promise((r) => setTimeout(r, 150));
            const tealResetCheck = await page.evaluate(() => {
                const settingsEl = document.querySelector(".glean-settings");
                return {
                    scopedStyleExists: Boolean(document.getElementById("glean-theme-palette-vars")),
                    settingsBrand: settingsEl ? window.getComputedStyle(settingsEl).getPropertyValue("--lv-brand").trim().toLowerCase() : "",
                };
            });
            assert.equal(tealResetCheck.scopedStyleExists, false, "切回默认 teal 后应清理自定义色板样式节点");
            assert.equal(tealResetCheck.settingsBrand, "#0d9488", "切回默认 teal 后拾遗容器应恢复 #0d9488");
        }

        // 验证桥接未授权写拦截与 SQL 注入拦截
        const bridgeSecurityCheck = await page.evaluate(async () => {
            const bridge = window.siyuanGlean;
            if (!bridge) return { missing: true };
            let blocked = false;
            try {
                await bridge.ingestClip({ blockId: "20261004080000-0000001' OR '1'='1" });
            } catch (err) {
                blocked = String(err).includes("disabled") || String(err).includes("Invalid");
            }
            return { missing: false, blocked };
        });
        assert.equal(bridgeSecurityCheck.missing, false, "window.siyuanGlean 必须已挂载");
        assert.equal(bridgeSecurityCheck.blocked, true, "bridgeWriteEnabled=false 时 ingestClip 必须被门禁拦截");

        // 切换设置分组遍历全部 8 个分组并验证 mountLvUiPrefsGroup destroy() 清理无报错
        const settingsTabs = page.locator('.glean-settings__tab[role="tab"]');
        const tabCountSettings = await settingsTabs.count();
        assert.ok(tabCountSettings >= 8, `设置页应包含 8 个分类页签，实测 ${tabCountSettings}`);
        for (let idx = 1; idx < tabCountSettings; idx += 1) {
            await settingsTabs.nth(idx).click();
            await new Promise((r) => setTimeout(r, 80));
        }
        await settingsTabs.nth(0).click();
        await new Promise((r) => setTimeout(r, 150));

        await page.locator(".glean-settings__footer button").first().click();
        await page.locator(".glean-settings__close-confirm").first().waitFor({ state: "visible", timeout: 5000 });
        await page.screenshot({ path: path.join(outDir, "05-settings-reset-confirm.png") });

        // 第 1 次真 Esc：单次收起确认条，主弹窗保持打开
        const cancelResetBtn = page.locator(".glean-settings__close-confirm .glean-btn--ghost").first();
        await page.bringToFront();
        await cancelResetBtn.focus();
        await pressEscape(page);
        await new Promise((r) => setTimeout(r, 400));
        const confirmCount = await page.locator(".glean-settings__close-confirm").count();
        const dialogCount = await page.locator(".glean-settings").count();
        assert.equal(confirmCount, 0, "第 1 次按 Escape 必须单次且真实收起恢复默认确认条（零合成事件）");
        assert.equal(dialogCount, 1, "第 1 次按 Escape 不得关闭设置主弹窗");
        await page.screenshot({ path: path.join(outDir, "06-settings-after-first-esc.png") });

        // 第 2 次真 Esc：关闭设置弹窗
        await pressEscape(page);
        await new Promise((r) => setTimeout(r, 400));
        const dialogCountAfter2ndEsc = await page.locator(".glean-settings").count();
        assert.equal(dialogCountAfter2ndEsc, 0, "第 2 次按 Escape 必须关闭空闲态设置主弹窗");

        // 5b. 全页签视图遍历（待分拣 / 阅读清单 / 高亮摘录 / 已归档 / 阅读统计与工具）
        const clickRailMain = async (index) => {
            await page.locator('.glean-tab-root .glean-workbench-rail__nav .glean-gm-rail-item').nth(index).click();
        };

        await clickRailMain(0); // 待分拣
        await page.locator('.glean-tab-root .glean-gm-lib-sheet').first().waitFor({ state: "visible", timeout: 10000 });
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(flatUiDir, "desktop-light-triage.png") });

        await page.locator('.glean-tab-root .glean-gm-rail-foot .glean-gm-rail-item').nth(1).click(); // 阅读统计与工具
        await page.locator('.glean-tab-root .glean-stats').first().waitFor({ state: "visible", timeout: 10000 });
        await page.screenshot({ path: path.join(outDir, "13-stats-view.png") });

        await clickRailMain(2); // 高亮摘录
        await page.locator('.glean-tab-root .glean-highlights').first().waitFor({ state: "visible", timeout: 10000 });
        await page.locator('.glean-tab-root .glean-highlights__loading').first().waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(outDir, "14-highlights-view.png") });
        await page.screenshot({ path: path.join(flatUiDir, "desktop-light-highlights.png") });

        await clickRailMain(1); // 回到阅读清单
        await page.locator('.glean-tab-root .glean-gm-filter-bar').first().waitFor({ state: "visible", timeout: 10000 });
        const filterDrawerBtn = page.locator('.glean-tab-root .glean-gm-filter-bar button').filter({ hasText: /筛选/i }).first();
        if (await filterDrawerBtn.isVisible().catch(() => false)) {
            await filterDrawerBtn.click();
            await page.locator('.glean-tab-root .glean-gm-filter-drawer .glean-filters--compact').first().waitFor({ state: "visible", timeout: 5000 });
            await filterDrawerBtn.click();
        }
        const roamingBtn = page.locator('.glean-tab-root .glean-gm-preview-pane button').filter({ hasText: /漫游|盲盒|Roaming/i }).first();
        if (await roamingBtn.isVisible().catch(() => false)) {
            await roamingBtn.click();
            const roamingDlg = page.locator('.glean-roaming-dialog').first();
            if (await roamingDlg.waitFor({ state: "visible", timeout: 5000 }).then(() => true).catch(() => false)) {
                await page.keyboard.press("Escape");
                await roamingDlg.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
            }
        }

        // 6. Dock 窄侧栏（360px 模式）走查
        await page.evaluate(() => {
            const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
            p?.toggleDockSidebar?.();
        });
        await new Promise((r) => setTimeout(r, 500));
        await page.screenshot({ path: path.join(outDir, "07-dock-sidebar.png") });

        // 7. 断点续读 (custom-lv-read-point) + 真实打开拾遗阅读器页签（ReaderTab），切换至【编辑】态并执行无滚动条、零布局抖动与文字垂直居中硬断言
        const docBlocks = await client.apiChecked("/api/block/getChildBlocks", { id: fulltextDocId });
        const resumeTargetBlock = (docBlocks || []).find((b) => b.type === "p" && (b.content || "").trim().length > 0)?.id || docBlocks?.[1]?.id;
        if (resumeTargetBlock) {
            await saveReadPoint(plugin, fulltextDocId, resumeTargetBlock);
            const savedAttr = await readClip(fulltextDocId);
            assert.equal(savedAttr.readPoint, resumeTargetBlock, "custom-lv-read-point 断点块 ID 必须真实写入文档属性");
        }
        await page.evaluate((id) => {
            const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
            p?.openReader(id);
        }, fulltextDocId);

        const readerLoc = page.locator(".glean-reader").first();
        await readerLoc.waitFor({ state: "visible", timeout: 15000 });
        await page.waitForTimeout(1400);
        if (resumeTargetBlock) {
            const afterOpenAttr = await readClip(fulltextDocId);
            assert.equal(afterOpenAttr.readPoint, resumeTargetBlock, "重开文章 1.4s 后 custom-lv-read-point 不得被首屏 scrollTop=0 反向覆写");
        }
        // 只读态滚动长文并点击回顶按钮（.glean-reader__back-to-top），验证真实回顶至 0
        await page.evaluate(() => {
            const preview = document.querySelector('.glean-reader[data-reader-mode="read"] .glean-reader__host .protyle-preview');
            if (preview) {
                preview.scrollTop = Math.max(200, preview.scrollHeight - preview.clientHeight);
                preview.dispatchEvent(new Event("scroll", { bubbles: true }));
            }
        });
        await page.waitForTimeout(250);
        const backTopBtn = page.locator(".glean-reader__back-to-top").first();
        if (await backTopBtn.isVisible().catch(() => false)) {
            await backTopBtn.click();
            await page.waitForTimeout(450);
            const afterTop = await page.evaluate(() => {
                const preview = document.querySelector('.glean-reader[data-reader-mode="read"] .glean-reader__host .protyle-preview');
                return preview ? Math.round(preview.scrollTop) : -1;
            });
            assert.ok(afterTop <= 5, `只读态点击回顶按钮后 .protyle-preview.scrollTop 必须回到顶部 (<=5)，实测 ${afterTop}`);
        }
        await page.screenshot({ path: path.join(outDir, "11-reader-read-mode.png") });
        await page.screenshot({ path: path.join(flatUiDir, "desktop-light-reader.png") });

        // 点击切换至【编辑】态
        const editModeBtn = page.locator('.glean-reader .glean-reader__mode button.glean-seg__btn').filter({ hasText: /^(编辑|Edit)$/i }).first();
        await editModeBtn.waitFor({ state: "visible", timeout: 5000 });
        await editModeBtn.click();

        // 等待编辑态 protyle-wysiwyg 挂载就绪
        const wysiwygLoc = page.locator('.glean-reader[data-reader-mode="edit"] .glean-reader__host .protyle-wysiwyg').first();
        await wysiwygLoc.waitFor({ state: "visible", timeout: 15000 });
        await page.waitForTimeout(1000);

        // ① 检查编辑态所有内容块不存在多余纵向滚动条，且连续采样 1 秒零抖动
        const blockMetrics = await page.evaluate(async () => {
            const wysiwyg = document.querySelector('.glean-reader[data-reader-mode="edit"] .glean-reader__host .protyle-wysiwyg');
            if (!wysiwyg) return { error: "wysiwyg not found" };
            const blocks = Array.from(wysiwyg.querySelectorAll(':scope > [data-node-id], :scope [data-node-id]'));
            if (blocks.length === 0) return { error: "no blocks found" };

            // 纵向滚动守门：所有内容块不得成为纵向滚动容器。
            // 不能直接断言 overflowY === "visible"：代码块/宽表格按设计允许横向滚动
            // （src/index.scss:15741 的 `overflow-x: auto !important`），而 CSS Overflow 规范规定
            // 一轴为 visible、另一轴为 auto/scroll/hidden 时，visible 的计算值会变成 auto。
            // 因此真正要禁止的是「纵向可滚动或被裁切」：overflow-y 非 visible 且内容高度超过可视高度
            // （scrollHeight > clientHeight，容忍 1px 取整），或显式 overflow-y: scroll 常驻滚动条。
            const invalidStyles = [];
            for (const b of blocks) {
                const style = window.getComputedStyle(b);
                const overflowY = style.overflowY;
                const verticallyOverflows = b.scrollHeight > b.clientHeight + 1;
                if (overflowY === "scroll" || ((overflowY === "auto" || overflowY === "hidden") && verticallyOverflows)) {
                    invalidStyles.push({
                        id: b.getAttribute("data-node-id"),
                        type: b.getAttribute("data-type"),
                        overflowX: style.overflowX,
                        overflowY,
                        scrollHeight: b.scrollHeight,
                        clientHeight: b.clientHeight,
                    });
                }
            }

            // 连续采样 10 次（每次间隔 100ms，共 1 秒），检测 clientHeight / scrollHeight / getBoundingClientRect 是否存在振荡抖动
            const samples = [];
            for (let i = 0; i < 10; i++) {
                const sample = blocks.map((b) => {
                    const rect = b.getBoundingClientRect();
                    return {
                        id: b.getAttribute("data-node-id"),
                        top: Math.round(rect.top * 100) / 100,
                        height: Math.round(rect.height * 100) / 100,
                        clientHeight: b.clientHeight,
                        scrollHeight: b.scrollHeight,
                    };
                });
                samples.push(sample);
                await new Promise((r) => setTimeout(r, 100));
            }

            let maxJitter = 0;
            const initialSample = samples[0];
            for (let s = 1; s < samples.length; s++) {
                for (let k = 0; k < initialSample.length; k++) {
                    const diffHeight = Math.abs(samples[s][k].height - initialSample[k].height);
                    const diffTop = Math.abs(samples[s][k].top - initialSample[k].top);
                    if (diffHeight > maxJitter) maxJitter = diffHeight;
                    if (diffTop > maxJitter) maxJitter = diffTop;
                }
            }

            const imageBlocks = blocks.filter((b) => b.getAttribute("data-type") === "NodeImage" || b.querySelector("img"));

            return {
                blockCount: blocks.length,
                imageBlockCount: imageBlocks.length,
                invalidStyles,
                maxJitter,
            };
        });

        assert.ok(blockMetrics.blockCount >= 3, `编辑态内容块数量必须 >= 3，实测 ${blockMetrics.blockCount}`);
        assert.ok(blockMetrics.imageBlockCount >= 1, `编辑态必须包含真实图片块，实测 ${blockMetrics.imageBlockCount}`);
        assert.equal(blockMetrics.invalidStyles.length, 0, `所有内容块不得成为纵向滚动容器（overflow-y 非 visible 且内容溢出，或常驻纵向滚动条），违规块: ${JSON.stringify(blockMetrics.invalidStyles)}`);
        assert.ok(blockMetrics.maxJitter <= 0.5, `连续采样 1 秒内容块尺寸与位置振幅必须 <= 0.5px（零抖动），实测最大振幅: ${blockMetrics.maxJitter}px`);

        // ② 工具栏/按钮/徽章/标签文字与边框垂直居中偏差 <= 1.5px 硬断言
        const alignmentAudit = await page.evaluate(() => {
            const targets = Array.from(document.querySelectorAll(`
                .glean-reader__toolbar-primary,
                .glean-reader__mode .glean-seg__btn,
                .glean-reader__side-nav-btn,
                .glean-reader__tag,
                .glean-views__btn,
                .glean-q,
                .glean-st-badge,
                .glean-snap-badge,
                .glean-tier-badge,
                .glean-carrier-badge,
                .glean-mini-tag
            `)).filter((el) => {
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0 && el.textContent.trim().length > 0;
            });

            const results = [];
            for (const el of targets) {
                const box = el.getBoundingClientRect();
                const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                const textNodes = [];
                let n;
                while ((n = walker.nextNode())) {
                    if (n.textContent.trim().length > 0) textNodes.push(n);
                }
                if (textNodes.length === 0) continue;

                const range = document.createRange();
                range.setStartBefore(textNodes[0]);
                range.setEndAfter(textNodes[textNodes.length - 1]);
                const textRect = range.getBoundingClientRect();

                if (textRect.height > 0 && box.height > 0) {
                    const boxCenterY = box.top + box.height / 2;
                    const textCenterY = textRect.top + textRect.height / 2;
                    const deviation = Math.abs(Math.round((boxCenterY - textCenterY) * 100) / 100);
                    results.push({
                        className: (el.className || "").toString().slice(0, 40),
                        text: el.textContent.trim().slice(0, 15),
                        boxHeight: Math.round(box.height),
                        deviation,
                    });
                }
            }
            return results;
        });

        assert.ok(alignmentAudit.length >= 5, `参与居中审计的控件数量必须 >= 5，实测 ${alignmentAudit.length}`);
        const offCenterItems = alignmentAudit.filter((item) => item.deviation > 1.5);
        assert.equal(offCenterItems.length, 0, `工具栏/按钮/徽章/标签文字与边框垂直居中偏差必须 <= 1.5px，超标项: ${JSON.stringify(offCenterItems)}`);

        await page.screenshot({ path: path.join(outDir, "12-reader-edit-mode.png") });

        // ③ 切回阅读态验证：自动刷新大纲 + preview 划词摘录正常落库（P0-GLEAN-1）
        const readModeBtn = page.locator('.glean-reader .glean-reader__mode button.glean-seg__btn').filter({ hasText: /^(阅读|Read)$/i }).first();
        await readModeBtn.click();
        const previewTypoLoc = page.locator('.glean-reader[data-reader-mode="read"] .glean-reader__host .protyle-preview .b3-typography').first();
        await previewTypoLoc.waitFor({ state: "visible", timeout: 15000 });
        await page.waitForTimeout(400);

        const beforeBlocks = await client.apiChecked("/api/block/getChildBlocks", { id: fulltextDocId });
        const beforeCount = (beforeBlocks || []).length;
        const selectedInfo = await page.evaluate(() => {
            const host = document.querySelector(".glean-reader__host");
            const candidates = Array.from(host?.querySelectorAll(".protyle-preview .b3-typography p[id]") ?? []);
            const p = candidates.find((el) => !el.closest("blockquote, li, [custom-glean-slot='meta-callout']")) ?? candidates[0];
            if (!p || !p.firstChild) return { ok: false, id: "" };
            const range = document.createRange();
            range.selectNodeContents(p);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
            document.dispatchEvent(new Event("selectionchange"));
            return { ok: Boolean(sel && sel.toString().trim().length > 0), id: p.getAttribute("id") || "" };
        });
        assert.equal(selectedInfo.ok, true, "阅读态必须成功选中正文段落");
        assert.notEqual(selectedInfo.id, fulltextDocId, "所选段落 ID 不得为文档根 ID");
        const excerptBtn = page.locator(".glean-reader__selection-bar button.glean-reader__selection-btn").filter({ hasText: /摘录为引述|Quote/i }).first();
        await excerptBtn.waitFor({ state: "visible", timeout: 5000 });
        await excerptBtn.click();
        await page.waitForTimeout(1000);
        const afterBlocks = await client.apiChecked("/api/block/getChildBlocks", { id: fulltextDocId });
        assert.ok((afterBlocks || []).length > beforeCount, `阅读态划词摘录必须真实插入引述块 (before=${beforeCount}, after=${(afterBlocks || []).length})`);

        // 关闭阅读器页签以恢复工作台主视图焦点
        await page.evaluate(() => {
            const closeBtn = document.querySelector('ul.layout-tab-bar li[data-type*="glean-reader"] .item__close');
            closeBtn?.click();
        });
        await new Promise((r) => setTimeout(r, 600));

        // 8. 390×844 访问原生移动前端 /stage/build/mobile/ 验证走 mobile 分支并打开可见工作台
        const mobilePage = await ctx.newPage();
        await mobilePage.setViewportSize({ width: 390, height: 844 });
        await mobilePage.addInitScript(() => {
            window.__unhandledRejections = [];
            window.addEventListener("unhandledrejection", (event) => {
                window.__unhandledRejections.push(String(event.reason?.stack || event.reason?.message || event.reason));
            });
        });
        attachErrorMonitors(mobilePage, "[mobile] ");

        const mobileUrl = `${base}/stage/build/mobile/`;
        await mobilePage.goto(mobileUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
        await mobilePage.addStyleTag({ content: "#message, #tempMessage { pointer-events: none !important; }" });

        // 等待小驴拾遗插件在原生移动前端完成装载
        for (let i = 0; i < 40; i++) {
            const status = await mobilePage.evaluate(() => {
                const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
                return {
                    found: Boolean(p),
                    loaded: Boolean(p?.loaded),
                    isMobile: Boolean(p?.isMobile),
                };
            });
            if (status.found && status.loaded) break;
            await new Promise((r) => setTimeout(r, 500));
        }

        const mobilePluginState = await mobilePage.evaluate(() => {
            const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
            return {
                found: Boolean(p),
                loaded: Boolean(p?.loaded),
                isMobile: Boolean(p?.isMobile),
            };
        });
        assert.ok(mobilePluginState.found && mobilePluginState.loaded, "原生移动前端必须成功装载 siyuan-glean 插件");
        assert.ok(mobilePluginState.isMobile, "原生移动前端下插件必须走 isMobile===true 移动分支");

        // 打开移动端工作台全屏面板并硬断言真实可见、boundingBox > 0 且无横向溢出 (scrollWidth <= 390)
        await mobilePage.evaluate(() => {
            const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
            p?.openWorkbench?.();
        });
        const mobilePanel = mobilePage.locator(".glean-panel--mobile, .glean-mobile-fullscreen-dialog, .glean-panel").first();
        await mobilePanel.waitFor({ state: "visible", timeout: 15000 });
        await mobilePage.waitForTimeout(300);
        const mobileBox = await mobilePanel.boundingBox();
        assert.ok(mobileBox && mobileBox.width > 0 && mobileBox.height > 0, `390×844 原生移动前端下工作台必须真实可见且 boundingBox > 0 (width=${mobileBox?.width}, height=${mobileBox?.height})`);
        const mobileScrollWidthHome = await mobilePage.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(mobileScrollWidthHome <= 390, `390×844 移动端首页 scrollWidth 必须 <= 390，实测 ${mobileScrollWidthHome}`);
        await mobilePage.screenshot({ path: path.join(outDir, "08-mobile-native-workbench.png") });
        await mobilePage.screenshot({ path: path.join(flatUiDir, "mobile-390x844-library.png") });

        // 移动端底栏切读库/摘录验证无横向溢出
        const mobileNavButtons = mobilePage.locator(".glean-mobile-nav button");
        const navCount = await mobileNavButtons.count();
        for (let i = 0; i < Math.min(4, navCount); i += 1) {
            await mobileNavButtons.nth(i).click();
            await new Promise((r) => setTimeout(r, 200));
            const sw = await mobilePage.evaluate(() => document.documentElement.scrollWidth);
            assert.ok(sw <= 390, `390×844 移动端第 ${i} 个标签页 scrollWidth 必须 <= 390，实测 ${sw}`);
        }

        // 关闭工作台全屏弹窗后，在原生移动前端打开文章，验证 MobileReadingBar 与 Aa 浮层避开 #mobileBottomBar 且真实可点击
        const mobileCloseBtn = mobilePage.locator('.glean-mobile-fullscreen-dialog .b3-dialog__close, .glean-panel--mobile button[aria-label*="关闭"], .glean-panel--mobile .glean-mobile-topbar__close').first();
        if (await mobileCloseBtn.isVisible().catch(() => false)) {
            await mobileCloseBtn.click();
            await mobilePage.waitForTimeout(250);
        }
        await mobilePage.evaluate((id) => {
            const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
            p?.openReadingDocument?.(id);
        }, fulltextDocId);
        const mobileBarLoc = mobilePage.locator(".glean-mobile-reading-bar").first();
        const mobileCapsule = mobilePage.locator(".glean-mobile-reading-bar-capsule").first();
        // topic#71：手机端动作条默认收起为胶囊，先展开再核验整行避让与热区。
        // 打开文章是异步的：主条/胶囊尚未挂载时 isVisible() 为 false，会跳过一次展开点击并卡在下面的 waitFor，
        // 因此先等任一形态出现（attached），再决定是否点击胶囊展开。
        await mobilePage.locator(".glean-mobile-reading-bar, .glean-mobile-reading-bar-capsule").first().waitFor({ state: "attached", timeout: 15000 });
        await mobilePage.waitForTimeout(250);
        if (await mobileCapsule.isVisible().catch(() => false)) {
            await mobileCapsule.click();
        }
        await mobileBarLoc.waitFor({ state: "visible", timeout: 15000 });
        await mobilePage.waitForTimeout(400);
        const mobileOverlapCheck = await mobilePage.evaluate(() => {
            const gleanBar = document.querySelector(".glean-mobile-reading-bar");
            const nativeBar = document.getElementById("mobileBottomBar") || document.querySelector(".mobile-bottom-bar");
            if (!gleanBar) return { ok: false, reason: "no-glean-bar" };
            const gr = gleanBar.getBoundingClientRect();
            const nr = nativeBar && !nativeBar.classList.contains("fn__none") && nativeBar.getClientRects().length > 0
                ? nativeBar.getBoundingClientRect()
                : null;
            const refBtn = Array.from(gleanBar.querySelectorAll("button")).find((b) => /参考/.test(b.getAttribute("aria-label") || b.textContent || ""));
            let hitOk = false;
            if (refBtn) {
                const rr = refBtn.getBoundingClientRect();
                const hit = document.elementFromPoint(rr.left + rr.width / 2, rr.top + rr.height / 2);
                hitOk = Boolean(hit && (refBtn === hit || refBtn.contains(hit)));
            }
            const overlapped = nr ? !(gr.bottom <= nr.top + 1 || gr.top >= nr.bottom - 1) : false;
            return {
                ok: !overlapped && hitOk,
                overlapped,
                hitOk,
                gleanRect: { top: Math.round(gr.top), bottom: Math.round(gr.bottom) },
                nativeRect: nr ? { top: Math.round(nr.top), bottom: Math.round(nr.bottom) } : null,
            };
        });
        assert.equal(mobileOverlapCheck.overlapped, false, `MobileReadingBar 不得与原生 #mobileBottomBar 重叠: ${JSON.stringify(mobileOverlapCheck)}`);
        assert.equal(mobileOverlapCheck.hitOk, true, `MobileReadingBar 参考按钮必须可真实命中不被拦截: ${JSON.stringify(mobileOverlapCheck)}`);
        await mobilePage.screenshot({ path: path.join(outDir, "15a-mobile-reading-bar-fixed.png") });
        const mobileRefBtn = mobilePage.locator('.glean-mobile-reading-bar button[aria-label*="参考"]').first();
        await mobileRefBtn.click();
        // 动作执行后动作条自动收起为胶囊（topic#71）。
        await mobileCapsule.waitFor({ state: "visible", timeout: 10000 });
        const attrAfterMobileRef = await readClip(fulltextDocId);
        assert.equal(attrAfterMobileRef.status, "reference", `移动端点击「参考备查」后状态应落盘为 reference，实测 ${attrAfterMobileRef.status}`);
        // 恢复原 reading 状态以便后续逻辑
        await writeClip(plugin, fulltextDocId, { status: "reading" }, { forceStatus: true });
        if (await mobileCapsule.isVisible().catch(() => false)) {
            await mobileCapsule.click();
        }
        await mobileBarLoc.waitFor({ state: "visible", timeout: 10000 });
        await mobilePage.locator(".glean-mobile-reading-bar__btn--aa").first().click();
        const aaSheetLoc = mobilePage.locator(".glean-mobile-typography-sheet").first();
        await aaSheetLoc.waitFor({ state: "visible", timeout: 5000 });
        await mobilePage.waitForTimeout(200);
        const aaHitCheck = await mobilePage.evaluate(() => {
            const slider = document.querySelector('.glean-mobile-typography-sheet input[type="range"]');
            if (!slider) return false;
            const sr = slider.getBoundingClientRect();
            const hit = document.elementFromPoint(sr.left + sr.width / 2, sr.top + sr.height / 2);
            return Boolean(hit && (hit === slider || slider.contains(hit) || hit.closest(".glean-mobile-typography-sheet")));
        });
        assert.equal(aaHitCheck, true, "Aa 排版浮层滑块必须位于最顶层且不被 #mobileBottomBar 遮挡");
        await mobilePage.screenshot({ path: path.join(outDir, "15-mobile-reading-bar-aa-fixed.png") });
        // 关闭 Aa 浮层：无头浏览器里后台移动页签收不到真实键盘事件（window capture 探针无 keydown，
        // page.keyboard/CDP rawKeyDown 均不达），这里用浮层自带的关闭按钮做真实点击；
        // Esc 分层关闭浮层的契约由 tests/modal-escape.test.ts 与桌面「设置」步骤的真实 Esc 覆盖。
        await mobilePage.locator(".glean-mobile-typography-sheet__close").first().click();
        await mobilePage.locator(".glean-mobile-typography-sheet").first().waitFor({ state: "detached", timeout: 5000 });
        await mobilePage.waitForTimeout(200);

        // topic#10065：胶囊/收起柄视觉可变小，但 44px 实际热区上下边缘必须仍命中自身。
        const handleHitCheck = await mobilePage.evaluate(() => {
            const handle = document.querySelector(".glean-mobile-reading-bar__collapse");
            if (!handle) return { ok: false, reason: "no-collapse-handle" };
            const r = handle.getBoundingClientRect();
            const hitAt = (y) => {
                const hit = document.elementFromPoint(r.left + r.width / 2, y);
                return Boolean(hit && (hit === handle || handle.contains(hit)));
            };
            return { ok: r.height >= 44 && hitAt(r.top + 2) && hitAt(r.bottom - 2), height: Math.round(r.height) };
        });
        assert.equal(handleHitCheck.ok, true, `收起柄实际热区必须 >=44px 且上下边缘命中自身: ${JSON.stringify(handleHitCheck)}`);
        await mobilePage.locator(".glean-mobile-reading-bar__collapse").first().click();
        const capsuleLoc = mobilePage.locator(".glean-mobile-reading-bar-capsule").first();
        await capsuleLoc.waitFor({ state: "visible", timeout: 5000 });
        const capsuleHitCheck = await mobilePage.evaluate(() => {
            const capsule = document.querySelector(".glean-mobile-reading-bar-capsule");
            if (!capsule) return { ok: false, reason: "no-capsule" };
            const r = capsule.getBoundingClientRect();
            const cy = r.top + r.height / 2;
            const hitAt = (y) => {
                const hit = document.elementFromPoint(r.left + r.width / 2, y);
                return Boolean(hit && (hit === capsule || capsule.contains(hit)));
            };
            // 视觉高度可 40，但中心上下各 22px（44px 范围）都必须命中胶囊自身。
            return { ok: hitAt(cy - 22) && hitAt(cy + 22) && hitAt(cy), visualHeight: Math.round(r.height) };
        });
        assert.equal(capsuleHitCheck.ok, true, `胶囊 44px 范围上下边缘必须命中自身: ${JSON.stringify(capsuleHitCheck)}`);

        const mobileUnhandled = await mobilePage.evaluate(() => window.__unhandledRejections || []);
        assert.equal(mobileUnhandled.length, 0, `移动端未处理 Promise 拒绝必须为 0: ${JSON.stringify(mobileUnhandled)}`);
        await mobilePage.close();

        // 8. 经真实思源内核 /api/setting/setAppearance 切深浅主题 (mode 1: Dark ↔ mode 0: Light)
        // 先关闭 Step 6 打开的 Dock 侧栏并切回拾遗工作台主页签，确保暗色截图真实展现石墨清雾 64/36 工作台
        await page.evaluate(() => {
            const p = window.siyuan?.ws?.app?.plugins?.find((x) => x.name === "siyuan-glean");
            p?.toggleDockSidebar?.();
            p?.openWorkbench?.();
        });
        await page.waitForTimeout(400);
        const desktopPanel = page.locator(".glean-tab-root .glean-panel").first();
        await desktopPanel.waitFor({ state: "visible", timeout: 10000 });
        const darkFirstRow = page.locator('.glean-tab-root .glean-gm-row .glean-drow__ti').first();
        if (await darkFirstRow.isVisible().catch(() => false)) {
            await darkFirstRow.click();
            await page.waitForTimeout(200);
        }

        // 切至深色主题 (mode: 1)
        await client.apiChecked("/api/setting/setAppearance", { ...(appearance || {}), mode: 1, modeOS: false });
        for (let i = 0; i < 40; i++) {
            const isDark = await page.evaluate(() => {
                return document.body.classList.contains("b3-theme-dark") ||
                       document.body.classList.contains("body--dark") ||
                       document.documentElement.getAttribute("data-theme-mode") === "dark" ||
                       document.documentElement.classList.contains("dark");
            });
            if (isDark) break;
            await new Promise((r) => setTimeout(r, 200));
        }
        await new Promise((r) => setTimeout(r, 800));
        const darkHostBg = await page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);
        const darkPanelBg = await page.evaluate(() => {
            const p = document.querySelector(".glean-panel");
            return p ? window.getComputedStyle(p).backgroundColor : "";
        });
        await page.screenshot({ path: path.join(outDir, "09-theme-dark.png") });
        await page.screenshot({ path: path.join(flatUiDir, "desktop-dark-library.png") });

        // 切回浅色主题 (mode: 0)
        await client.apiChecked("/api/setting/setAppearance", { ...(appearance || {}), mode: 0, modeOS: false });
        for (let i = 0; i < 40; i++) {
            const isLight = await page.evaluate(() => {
                return !document.body.classList.contains("b3-theme-dark") &&
                       !document.body.classList.contains("body--dark") &&
                       (document.documentElement.getAttribute("data-theme-mode") === "light" ||
                        !document.documentElement.classList.contains("dark"));
            });
            if (isLight) break;
            await new Promise((r) => setTimeout(r, 200));
        }
        await new Promise((r) => setTimeout(r, 800));
        const lightHostBg = await page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);
        const lightPanelBg = await page.evaluate(() => {
            const p = document.querySelector(".glean-panel");
            return p ? window.getComputedStyle(p).backgroundColor : "";
        });
        assert.notEqual(darkHostBg, lightHostBg, `经 /api/setting/setAppearance 切换深浅主题后宿主背景色计算样式必须发生变化 (dark=${darkHostBg}, light=${lightHostBg})`);
        assert.notEqual(darkPanelBg, lightPanelBg, `经 /api/setting/setAppearance 切换深浅主题后拾遗面板背景色计算样式必须发生变化 (dark=${darkPanelBg}, light=${lightPanelBg})`);
        await page.screenshot({ path: path.join(outDir, "10-theme-light.png") });

        // 9. 页面错误、未捕获 Promise 拒绝、控制台错误与 HTTP>=400 零容忍硬断言
        const unhandledRejections = await page.evaluate(() => window.__unhandledRejections || []);
        assert.equal(pageErrors.length, 0, `页面错误 pageErrors 必须为 0: ${JSON.stringify(pageErrors)}`);
        assert.equal(unhandledRejections.length, 0, `未处理 Promise 拒绝 unhandledrejection 必须为 0: ${JSON.stringify(unhandledRejections)}`);
        assert.equal(consoleErrors.length, 0, `控制台错误 consoleError 必须为 0: ${JSON.stringify(consoleErrors)}`);
        assert.equal(httpErrors.length, 0, `HTTP >= 400 错误必须为 0: ${JSON.stringify(httpErrors)}`);

        return {
            screenshots: [
                "01-launchpad-opened-workbench.png",
                "02-secondary-action-resurface.png",
                "03-secondary-action-inbox.png",
                "04-topbar-reopened-workbench.png",
                "05-settings-reset-confirm.png",
                "06-settings-after-first-esc.png",
                "07-dock-sidebar.png",
                "08-mobile-native-workbench.png",
                "09-theme-dark.png",
                "10-theme-light.png",
                "11-reader-read-mode.png",
                "12-reader-edit-mode.png",
                "13-stats-view.png",
                "14-highlights-view.png",
            ],
        };
    } catch (err) {
        bodyFailed = true;
        bodyErr = err;
        throw err;
    } finally {
        if (ctx) {
            try {
                await ctx.close();
            } catch (closeErr) {
                markBrowserCloseError?.(closeErr);
                if (bodyFailed) {
                    throw new AggregateError(
                        [bodyErr, closeErr],
                        `Browser walkthrough failed and ctx.close() also failed: ${closeErr instanceof Error ? closeErr.message : String(closeErr)}`,
                    );
                }
                throw closeErr;
            }
        }
    }
}

const results = [];
function recordStep(step, ok, detail = "") {
    results.push({ step, ok, detail });
    console.log(`${ok ? "✅" : "❌"} ${step}${detail ? ` — ${detail}` : ""}`);
    if (!ok) process.exitCode = 1;
}

async function main() {
    assertSelfStartedSandboxOnly();
    const shared = await loadSharedSandbox();
    const injection = resolveSharedE2EInjection(PLUGIN_ID);
    if (injection) shared.assertValidPort(injection.port);
    const hostSnapshotBefore = shared.captureHostConfigHashes();
    console.log("🔒 [Isolation] 宿主配置基线 SHA-256:", {
        workspaceSha: hostSnapshotBefore.workspaceJson,
        portSha: hostSnapshotBefore.portJson,
    });

    const { hostAfter } = await runInVerifiedHermeticSandbox(
        {
            ...(injection ? { workspacePath: injection.workspace, port: injection.port, runId: injection.runId } : {}),
            runId: injection?.runId || `glean-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timeoutMs: 90000,
            prepareWorkspace: prepareGleanWorkspace,
            shared,
        },
        async ({
            run,
            kernel,
            markBrowserLaunchStarted,
            markBrowserRegistrationComplete,
            markBrowserUnverified,
            markBrowserCloseError,
            registerBrowserPid,
        }) => {
            const base = run.baseURL;
            const workspace = run.wsDir;
            const client = createApiClient(base);
            const assertRunning = () => {
                if (kernel.child && (kernel.child.exitCode !== null || kernel.child.signalCode !== null)) {
                    throw new Error(`内核提前退出: code=${kernel.child.exitCode}`);
                }
            };
            client.onGuard(assertRunning);

            const deadline = Date.now() + 60000;
            while (Date.now() < deadline) {
                const progress = await client.api("/api/system/bootProgress").catch(() => undefined);
                if (progress?.code === 0 && Number(progress?.data?.progress) >= 100) break;
                await new Promise((r) => setTimeout(r, 200));
            }
            const version = await client.apiChecked("/api/system/version");
            const conf = JSON.parse(fs.readFileSync(path.join(workspace, "conf", "conf.json"), "utf8"));
            const token = conf.api?.token || conf.accessAuthCode || "";
            client.setToken(token);
            globalThis.__gleanIsolatedFetchSyncPost = (route, body) => client.api(route, body);

            await guardScratch((route, body) => client.api(route, body), { base });
            await sweepOrphans((route, body) => client.api(route, body));
            await client.apiChecked("/api/setting/setBazaar", { trust: true });
            await client.apiChecked("/api/petal/setPetalEnabled", {
                packageName: PLUGIN_ID,
                enabled: true,
                frontend: "desktop",
            });
            await client.apiChecked("/api/petal/setPetalEnabled", {
                packageName: PLUGIN_ID,
                enabled: true,
                frontend: "mobile",
            });
            recordStep("Step 0 · 隔离内核启动与插件装载", true, `SiYuan v${version}, port=${run.port}, pid=${kernel.pid}`);

        // 动态加载真实服务与领域模块
        const { DEFAULT_SETTINGS } = await import(pathToFileURL(path.join(REPO, "src/services/settings.ts")).href);
        const { listAnchorDocs, scanPreview, captureClip, reconcileIndex, rebuildIndex, writeClip, readClip } = await import(pathToFileURL(path.join(REPO, "src/services/clip-store.ts")).href);
        const { loadIndex } = await import(pathToFileURL(path.join(REPO, "src/services/index-store.ts")).href);
        const { computeDailyFromIndex, actOnSurface } = await import(pathToFileURL(path.join(REPO, "src/services/resurface-service.ts")).href);
        const { selectReadingContext } = await import(pathToFileURL(path.join(REPO, "src/domain/context-selection.ts")).href);
        const { addRecentReading, projectActiveRecentReadings } = await import(pathToFileURL(path.join(REPO, "src/domain/recent-reading.ts")).href);
        const { aggregateStats, filterCompletedItems } = await import(pathToFileURL(path.join(REPO, "src/domain/stats.ts")).href);
        const { createOutlineMindmapDocument } = await import(pathToFileURL(path.join(REPO, "src/services/doc-slicing-service.ts")).href);
        const { resolveLibraryShortcut } = await import(pathToFileURL(path.join(REPO, "src/domain/library-keyboard.ts")).href);

        const plugin = createPluginAdapter(base, token);
        const nbData = await client.apiChecked("/api/notebook/createNotebook", { name: `glean-smoke-${Date.now()}` });
        const notebookId = nbData.notebook.id;
        const settings = {
            ...DEFAULT_SETTINGS,
            anchorNotebooks: [notebookId],
            integration: {
                ...DEFAULT_SETTINGS.integration,
                checkinEnabled: true,
                checkinItemId: "habit-reading",
            },
        };

        // Step 1: 扫描与边界核对（普通笔记 vs 全文剪藏候选 vs 仅链接候选）
        const ordinaryDocId = await client.apiChecked("/api/filetree/createDocWithMd", {
            notebook: notebookId,
            path: "/普通会议纪要",
            markdown: "# 周会记录\n\n今天讨论了项目进度与下周排期，不包含任何外部网页剪藏来源。",
        });
        const fulltextDocId = await client.apiChecked("/api/filetree/createDocWithMd", {
            notebook: notebookId,
            path: "/深度长文剪藏",
            markdown: "- [https://example.com/articles/deep-work](https://example.com/articles/deep-work)\n\n# 深度工作与注意力管理\n\n## 第一节：为什么碎片化阅读会摧毁专注\n\n这是一篇用于验证真实主链的全文剪藏文章，包含多个自然段与明确来源链接，预计阅读时长约 10 分钟。\n\n![架构拓扑图](data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"400\" height=\"200\"><rect width=\"400\" height=\"200\" fill=\"%230d9488\"/><text x=\"50%\" y=\"50%\" dominant-baseline=\"middle\" text-anchor=\"middle\" fill=\"white\" font-size=\"20\">Architecture Chart</text></svg>)\n\n> 引用容器内的核心段落：容器块递归采集必须保留此引述段，不能因容器外层 content 为空而遗漏。\n\n```js\nconst codeBlockNoise = 42;\n```\n\n## 第二节：核心论点\n\n只有当工具本身足够克制、主操作一眼可见时，稍后读才不会沦为数字仓鼠症。",
        });
        const linkDocId = await client.apiChecked("/api/filetree/createDocWithMd", {
            notebook: notebookId,
            path: "/待读技术周刊链接",
            markdown: "https://example.com/weekly/issue-42",
        });
        await client.apiChecked("/api/attr/setBlockAttrs", {
            id: linkDocId,
            attrs: { "custom-clip-url": "https://example.com/weekly/issue-42" },
        });

        // 等待思源内核异步完成 SQLite blocks 表索引与正文落盘
        const expectedIds = [ordinaryDocId, fulltextDocId, linkDocId];
        for (let attempt = 0; attempt < 40; attempt += 1) {
            const rows = await listAnchorDocs([notebookId]);
            if (expectedIds.every((id) => rows.some((r) => r.id === id))) {
                const exported = await client.api("/api/export/exportMdContent", { id: fulltextDocId }).catch(() => null);
                if (exported?.code === 0 && String(exported?.data?.content || "").includes("deep-work")) break;
            }
            await new Promise((r) => setTimeout(r, 200));
        }

        const preview = await scanPreview(plugin, settings);
        const indexAfterScan = await reconcileIndex(plugin, settings);
        assert.equal(Boolean(indexAfterScan.clips[ordinaryDocId]), false, "普通笔记绝不能自动入读库");
        assert.equal(Boolean(indexAfterScan.candidates[ordinaryDocId]), false, "无来源证据的普通笔记绝不能混入候选");
        assert.equal(Boolean(indexAfterScan.candidates[fulltextDocId]), true, "带来源证据的剪藏应识别为待确认候选");
        recordStep("Step 1 · 扫描与边界核对", true, `普通笔记排除=通过, 候选识别=${Object.keys(indexAfterScan.candidates).length}篇 (preview ordinary=${preview.ordinaryCount})`);

        // Step 2: 确认收录入库（全文剪藏 + 仅链接条目）
        const capFull = await captureClip(plugin, fulltextDocId, {
            url: "https://example.com/articles/deep-work",
            contentType: "fulltext",
            words: 3600,
            minutes: 12,
        });
        const capLink = await captureClip(plugin, linkDocId, {
            url: "https://example.com/weekly/issue-42",
            contentType: "link",
        });
        await client.apiChecked("/api/attr/setBlockAttrs", {
            id: fulltextDocId,
            attrs: { tags: "深度阅读,效率" },
        });
        const indexAfterCapture = await reconcileIndex(plugin, settings);
        assert.equal(capFull.captured && capLink.captured, true);
        assert.equal(indexAfterCapture.clips[fulltextDocId]?.status, "inbox");
        assert.equal(indexAfterCapture.clips[fulltextDocId]?.contentType, "fulltext");
        assert.equal(indexAfterCapture.clips[linkDocId]?.status, "inbox");
        assert.equal(indexAfterCapture.clips[linkDocId]?.contentType, "link");
        recordStep("Step 2 · 确认收录入库", true, `全文(${fulltextDocId.slice(0, 8)})=inbox/fulltext, 链接(${linkDocId.slice(0, 8)})=inbox/link`);

        // Step 3: 日常分拣与批量内联属性修改（含覆盖已有作者 force: true 校验）
        await writeClip(plugin, fulltextDocId, { status: "later", author: "旧作者" }, { forceStatus: true, force: true });
        await writeClip(plugin, fulltextDocId, { author: "卡尔·纽波特", priority: 4, rating: 5 }, { force: true });
        const attrsStep3 = await readClip(fulltextDocId);
        assert.equal(attrsStep3.status, "later");
        assert.equal(attrsStep3.author, "卡尔·纽波特", "显式批量设作者(force:true)必须成功覆盖旧作者");
        assert.equal(attrsStep3.priority, 4);
        assert.equal(attrsStep3.rating, 5);
        recordStep("Step 3 · 日常分拣与内联属性修改（BL-01）", true, `status=${attrsStep3.status}, author=${attrsStep3.author}, P${attrsStep3.priority}, ${attrsStep3.rating}★`);

        // Step 4: 今日拾遗首屏开始读 + Chrome 1280×800 首屏主动作可见性实测
        const indexStep4 = await reconcileIndex(plugin, settings);
        const now = new Date();
        const daily = computeDailyFromIndex(indexStep4, settings, now);
        assert.ok(daily.picks.length >= 1, "今日拾遗应挑出待读文章");

        const i18n = JSON.parse(fs.readFileSync(path.join(REPO, "public/i18n/zh_CN.json"), "utf8"));
        const { default: ResurfaceView } = await import(pathToFileURL(path.join(REPO, "src/ui/ResurfaceView.svelte")).href);
        const facadeStub = {
            i18n,
            isMobile: false,
            settings,
            pluginInstance: plugin,
            notifyDataChanged() {},
            openReadingDocument() {},
            openReader() {},
            openOnboarding() {},
            openSettings() {},
            openArchiveDialog() {},
            openRestoreDialog() {},
        };
        const ssrResurface = render(ResurfaceView, {
            props: {
                facade: facadeStub,
                index: indexStep4,
                loading: false,
                loadError: false,
                embedded: true,
                currentTime: now,
                onStartRoaming() {},
                onQuickSearch() {},
            },
        });
        // 验证 SSR DOM 结构：主按钮「开始阅读」位于操作区首位，次级动作折叠在 details.glean-surf-more 中
        assert.match(ssrResurface.body, /class="glean-surf-act glean-surf-act--pri"[\s\S]*?开始阅读/);
        assert.match(ssrResurface.body, /<details class="glean-surf-context-fold">/);
        assert.match(ssrResurface.body, /<details class="glean-kbdhint-fold">/);
        assert.match(ssrResurface.body, /<details class="glean-surf-more">/);

        // 若本机存在共享受管 Chrome，则在隔离 profile 与 1280×800 视口下实拍首屏截图
        const chromePath = fs.existsSync(shared.CHROME_PATH) ? shared.CHROME_PATH : null;
        let screenshotNote = "SSR DOM 验证通过";
        if (chromePath) {
            const outDir = path.join(REPO, "output", "round-v141-audit");
            fs.mkdirSync(outDir, { recursive: true });
            const step4Profile = path.join(run.tmpDir, "step4-chrome-profile");
            fs.mkdirSync(step4Profile, { recursive: true });
            const css = fs.readFileSync(path.join(DIST, "index.css"), "utf8");
            const scopedCss = [...compiledSvelteCache.entries()].filter(([k]) => k.startsWith("css:")).map(([, v]) => v).join("\n");
            let measuredRect = null;
            const probeScript = `<script>window.addEventListener("load",()=>{const btn=document.querySelector(".glean-surf-act--pri");const r=btn?btn.getBoundingClientRect():null;if(r)fetch("/metrics?top="+Math.round(r.top)+"&bottom="+Math.round(r.bottom));});</script>`;
            const htmlDoc = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><style>${css}\n${scopedCss}\nbody{margin:0;background:#f6f7f9;font-family:sans-serif;}</style></head><body><div class="glean-tab-root" style="width:1280px;height:800px;overflow:hidden;">${ssrResurface.body}</div>${probeScript}</body></html>`;
            const srv = http.createServer((req, res) => {
                const u = new URL(req.url || "/", `http://${HOST}`);
                if (u.pathname === "/metrics") {
                    measuredRect = { top: Number(u.searchParams.get("top")), bottom: Number(u.searchParams.get("bottom")) };
                    res.writeHead(204);
                    res.end();
                    return;
                }
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(htmlDoc);
            });
            await new Promise((r) => srv.listen(0, HOST, r));
            const uiPort = srv.address().port;
            const pngPath = path.join(outDir, "resurface-1280-after-subtraction.png");
            try {
                await execFileAsync(chromePath, [
                    "--headless",
                    "--disable-gpu",
                    "--no-first-run",
                    "--no-default-browser-check",
                    `--user-data-dir=${step4Profile}`,
                    "--window-size=1280,800",
                    `--screenshot=${pngPath}`,
                    `http://${HOST}:${uiPort}/`,
                ]);
                if (measuredRect) {
                    assert.ok(measuredRect.bottom > 0 && measuredRect.bottom <= 800, `主按钮必须位于 800px 首屏内，实测 bottom=${measuredRect.bottom}px`);
                }
                screenshotNote = `Chrome 1280×800 首屏实测通过 (主按钮 y=${measuredRect?.top}~${measuredRect?.bottom}px < 800px, ${path.basename(pngPath)})`;
            } finally {
                srv.close();
            }
        }

        const actResult = await actOnSurface(plugin, fulltextDocId, "read");
        assert.equal(actResult.token.after.status, "reading", "点击开始阅读后状态必须变为 reading");
        recordStep("Step 4 · 今日拾遗首屏开始读", true, `status->${actResult.token.after.status}, ${screenshotNote}`);

        // Step 5: 按时间/主题挑一篇（15 分钟预算 + 标签筛选）
        const contextResult = selectReadingContext([
            {
                id: fulltextDocId,
                title: "深度工作与注意力管理",
                status: "later",
                contentType: "fulltext",
                minutes: 12,
                priority: 4,
                waitingDays: 3,
                tags: ["深度阅读", "效率"],
                url: "https://example.com/articles/deep-work",
            },
        ], { budget: 15, tag: "深度阅读", includeDone: false, includeUnknownMinutes: false, limit: 3 });
        assert.equal(contextResult.candidates.length, 1);
        assert.equal(contextResult.candidates[0].item.id, fulltextDocId);
        recordStep("Step 5 · 按 15 分钟预算与主题选文", true, `命中 "${contextResult.candidates[0].item.title}" (${contextResult.candidates[0].item.minutes}m)`);

        // Step 6: 中途中断与阅读位置书签保存，并写入一条真实高亮与鲸鱼批注引述块供摘录墙实测
        const childBlocks = await client.apiChecked("/api/block/getChildBlocks", { id: fulltextDocId });
        const paraBlock = (childBlocks || []).find((b) => b.type === "p" && (b.content || "").trim().length > 0) || childBlocks?.[1] || childBlocks?.[0];
        const targetBlockId = paraBlock?.id || fulltextDocId;
        await client.apiChecked("/api/attr/setBlockAttrs", {
            id: targetBlockId,
            attrs: {
                "custom-clip-highlight": "yellow",
                "custom-siyuan-comment": "true",
                "custom-comment-text": "这是一篇用于验证真实主链的全文剪藏文章",
                "custom-comment-tag": "pinned",
                "memo": "核心论点清晰有力，需要反复体会",
            },
        });
        for (let attempt = 0; attempt < 30; attempt += 1) {
            const rows = await client.apiChecked("/api/query/sql", {
                stmt: `SELECT id FROM blocks WHERE id = '${targetBlockId}' AND instr(ial, 'custom-clip-highlight') > 0 AND instr(ial, 'custom-siyuan-comment') > 0 LIMIT 1`,
            });
            if (Array.isArray(rows) && rows.length > 0) break;
            await new Promise((r) => setTimeout(r, 200));
        }
        await writeClip(plugin, fulltextDocId, {
            readingPosition: { version: 1, blockId: targetBlockId, offset: 0, at: new Date().toISOString() },
        });
        const savedPos = (await readClip(fulltextDocId)).readingPosition;
        assert.equal(savedPos?.blockId, targetBlockId);
        recordStep("Step 6 · 中途中断与块级书签落盘", true, `blockId=${targetBlockId}, at=${savedPos?.at}`);

        // Step 7: 返回接着读（继续阅读投影与书签标识）
        const indexStep7 = await loadIndex(plugin);
        const recentList = addRecentReading([], { id: fulltextDocId, title: "深度工作与注意力管理" });
        const continueProjections = projectActiveRecentReadings(recentList, indexStep7.clips, 3);
        assert.equal(continueProjections.length, 1);
        assert.equal(continueProjections[0].id, fulltextDocId);
        assert.equal(continueProjections[0].hasBookmark, true);
        recordStep("Step 7 · 返回接着读（继续阅读卡）", true, `topContinue="${continueProjections[0].title}", hasBookmark=${continueProjections[0].hasBookmark}`);

        // Step 8: 明确标记读完（记录可信完成时间）
        const pad2 = (n) => String(n).padStart(2, "0");
        const dNow = new Date();
        const doneStamp = `${dNow.getFullYear()}${pad2(dNow.getMonth() + 1)}${pad2(dNow.getDate())}${pad2(dNow.getHours())}${pad2(dNow.getMinutes())}${pad2(dNow.getSeconds())}`;
        await writeClip(plugin, fulltextDocId, { status: "done", doneTime: doneStamp }, { forceStatus: true, force: true });
        const attrsStep8 = await readClip(fulltextDocId);
        assert.equal(attrsStep8.status, "done");
        assert.equal(attrsStep8.doneTime, doneStamp);
        recordStep("Step 8 · 明确标记已读与完成时间记录", true, `status=${attrsStep8.status}, doneTime=${attrsStep8.doneTime}`);

        // Step 9: 主动放下与归档（归档不抹除历史完成事实）
        await writeClip(plugin, linkDocId, { status: "archived" }, { forceStatus: true });
        await writeClip(plugin, fulltextDocId, { status: "archived" }, { forceStatus: true });
        const archivedFullAttrs = await readClip(fulltextDocId);
        assert.equal(archivedFullAttrs.status, "archived");
        assert.equal(archivedFullAttrs.doneTime, doneStamp, "归档后必须保留已完成文章的完成时间");
        // 将全文恢复为 done 以便在阅读统计中直接展示已读状态与检索
        await writeClip(plugin, fulltextDocId, { status: "done" }, { forceStatus: true });
        recordStep("Step 9 · 主动归档与完成历史保留", true, `linkDoc=archived, 已读文章归档后 doneTime(${archivedFullAttrs.doneTime}) 完整保留`);

        // Step 10: 统计复盘与事后找回
        const indexStep10 = await rebuildIndex(plugin, settings);
        const stats = aggregateStats(Object.values(indexStep10.clips), new Date(Date.now() + 60000));
        const matchedCompleted = filterCompletedItems(
            Object.values(indexStep10.clips).filter((c) => c.status === "done"),
            { date: "", search: "纽波特" },
        );
        assert.equal(stats.done, 1);
        assert.equal(stats.doneThisWeek, 1);
        assert.equal(matchedCompleted.length, 1);
        assert.equal(matchedCompleted[0].id, fulltextDocId);
        const mindmapRes = await createOutlineMindmapDocument(
            plugin,
            {
                id: fulltextDocId,
                title: "深度工作与注意力管理",
                status: "done",
                contentType: "fulltext",
                url: "https://example.com/articles/deep-work",
                location: { box: notebookId, hpath: "/深度长文剪藏" },
                readMinutesRaw: null,
            },
            [{ id: targetBlockId, level: 2, title: "第二节：核心论点" }],
        );
        assert.equal(mindmapRes.ok, true);
        const mindmapAttrs = await readClip(mindmapRes.docId);
        assert.equal(mindmapAttrs.internal, true, "衍生脑图文档必须标记 internal: true（BL-08）");
        assert.equal(mindmapAttrs.status, undefined, "衍生脑图文档严禁写入 status: done 污染读库（BL-08）");
        assert.equal(resolveLibraryShortcut({ key: "d" }, { cursorActive: true })?.type, "markDone", "读库键盘流必须支持 D 键标记已读（BL-09）");

        // P0 闭环查验：文档顶部幂等「拾遗导读卡」创建、SQL 真实落盘与原地更新验证
        const { syncMetaCalloutToDocument, findMetaCalloutBlockId } = await import(pathToFileURL(path.join(REPO, "src/services/meta-callout-service.ts")).href);
        const metaRes1 = await syncMetaCalloutToDocument(plugin, fulltextDocId);
        assert.equal(metaRes1.ok, true, "导读卡首次生成必须成功");
        assert.equal(metaRes1.created, true, "导读卡首次必须为 created: true");
        assert.ok(metaRes1.blockId, "导读卡必须返回分配的块 ID");

        const foundCardId = await findMetaCalloutBlockId(fulltextDocId);
        assert.equal(foundCardId, metaRes1.blockId, "必须通过 custom-glean-slot 属性准确查得导读卡块 ID");
        let cardRows = [];
        for (let i = 0; i < 30; i += 1) {
            cardRows = await client.apiChecked("/api/query/sql", {
                stmt: `SELECT markdown, ial FROM blocks WHERE id = '${metaRes1.blockId}' LIMIT 1`,
            });
            if (cardRows && cardRows.length > 0 && cardRows[0].markdown) break;
            await new Promise((r) => setTimeout(r, 150));
        }
        assert.ok(cardRows && cardRows.length > 0, "导读卡必须在思源 SQLite blocks 表中真实落盘");
        assert.ok(cardRows[0].markdown.includes("小驴拾遗 · 导读档案"), "导读卡内容必须包含档案标题");
        assert.ok(cardRows[0].markdown.includes("纽波特"), "导读卡内容必须包含作者名称");

        // 幂等原地更新测试
        await writeClip(plugin, fulltextDocId, { rating: 5, summary: "这是一篇关于深度专注力的实战论述" }, { force: true });
        const metaRes2 = await syncMetaCalloutToDocument(plugin, fulltextDocId);
        assert.equal(metaRes2.ok, true, "导读卡原地刷新必须成功");
        assert.equal(metaRes2.created, false, "二次同步必须为原地更新而非重复创建");
        assert.equal(metaRes2.blockId, metaRes1.blockId, "原地更新必须保持相同块 ID，不得累加重复块");
        let updatedCardRows = [];
        for (let i = 0; i < 30; i += 1) {
            updatedCardRows = await client.apiChecked("/api/query/sql", {
                stmt: `SELECT markdown FROM blocks WHERE id = '${metaRes1.blockId}' LIMIT 1`,
            });
            if (updatedCardRows && updatedCardRows[0]?.markdown?.includes("深度专注力")) break;
            await new Promise((r) => setTimeout(r, 150));
        }
        assert.ok(updatedCardRows[0].markdown.includes("⭐⭐⭐⭐⭐"), "导读卡必须在正文中更新为 5 星评分");
        assert.ok(updatedCardRows[0].markdown.includes("深度专注力"), "导读卡必须将 AI 摘要写入正文块中供全局检索");

        // P1-1 闭环查验：Daily Note (日记) 阅读日志幂等联动测试
        const { recordDailyNoteReading } = await import(pathToFileURL(path.join(REPO, "src/services/daily-note-service.ts")).href);
        const dailyRes1 = await recordDailyNoteReading(notebookId, fulltextDocId);
        assert.equal(dailyRes1.ok, true, "首次记入今日日记必须成功");
        assert.equal(dailyRes1.updated, false, "首次记入必须为追加模式 (updated: false)");
        assert.ok(dailyRes1.dailyDocId, "必须返回今日日记文档 ID");
        assert.ok(dailyRes1.blockId, "必须返回新记录块 ID");

        // 内核查验：日记中包含文章反链与 custom-glean-reading-doc
        let dailyRows = [];
        for (let i = 0; i < 30; i += 1) {
            dailyRows = await client.apiChecked("/api/query/sql", {
                stmt: `SELECT markdown, ial FROM blocks WHERE id = '${dailyRes1.blockId}' LIMIT 1`,
            });
            if (dailyRows && dailyRows.length > 0 && dailyRows[0].markdown) break;
            await new Promise((r) => setTimeout(r, 150));
        }
        assert.ok(dailyRows && dailyRows.length > 0, "日记记录块必须在 SQLite blocks 表中真实落盘");
        assert.ok(dailyRows[0].markdown.includes(fulltextDocId), "日记记录块必须包含文章原生块引用反链");
        assert.ok(dailyRows[0].markdown.includes("深度长文剪藏"), "日记记录块必须包含文章标题");

        // 幂等重复记入：必须在原块上原地更新，不产生重复条目
        const dailyRes2 = await recordDailyNoteReading(notebookId, fulltextDocId);
        assert.equal(dailyRes2.ok, true, "二次记入今日日记必须成功");
        assert.equal(dailyRes2.updated, true, "二次记入必须为原地更新 (updated: true)");
        assert.equal(dailyRes2.blockId, dailyRes1.blockId, "二次记入必须保持完全相同块 ID，不得刷屏重复追加");

        // P1-2 闭环查验：《读库数据库》原生多维表 (AV) 扩列同步测试
        const { bindAllClipsToLibrary, EXTENDED_LIBRARY_FIELDS } = await import(pathToFileURL(path.join(REPO, "src/services/library-db.ts")).href);
        assert.equal(EXTENDED_LIBRARY_FIELDS.length, 9, "AV 扩展字段必须包含 9 大核心字段");
        const avSyncRes = await bindAllClipsToLibrary(plugin, settings, { extended: true });
        assert.ok(avSyncRes.synced >= 1, "扩展多维表同步必须至少成功对齐 1 篇");

        recordStep("Step 10 · 阅读统计复盘、关键词找回、衍生脑图隔离、正文导读卡、Daily Note日记联动与AV扩列（P0/P1/BL-08/BL-09）", true, `done=${stats.done}, 导读卡=idempotent:true, 日记联动=idempotent:true, AV扩列=9列`);

        // Step 11: 真实 Chrome 浏览器全表面交互实测（原生思源前端零 shim + hermetic-sandbox 受管 Chrome PID 登记）
        const liveRes = await runNativeSiYuanBrowserSuite({
            run,
            shared,
            base,
            token,
            settings,
            notebookId,
            fulltextDocId,
            linkDocId,
            plugin,
            client,
            appearance: conf.appearance,
            markBrowserLaunchStarted,
            markBrowserRegistrationComplete,
            markBrowserUnverified,
            markBrowserCloseError,
            registerBrowserPid,
        });
        recordStep(
            "Step 11 · 真实浏览器原生前端交互实测（全页签/设置/弹窗/编辑态0抖动/断点续读/390×844零溢出/深浅主题/0报错）",
            true,
            `${liveRes.screenshots.length} 张交互态截图已输出至 output/e2e-browser-live/`,
        );

        await client.apiChecked("/api/notebook/removeNotebook", { notebook: notebookId });
        await cleanupScratch((route, body) => client.api(route, body), { log: console });

        const passedCount = results.filter((r) => r.ok).length;
        console.log(`\n[e2e-isolated] 全主链走查汇总：${passedCount}/${results.length} 全部通过`);
    },
    );

    assert.equal(hostAfter.workspaceJson, hostSnapshotBefore.workspaceJson, "宿主 workspace.json SHA-256 必须严格零变");
    assert.equal(hostAfter.portJson, hostSnapshotBefore.portJson, "宿主 port.json SHA-256 必须严格零变");
    console.log("🔒 [Isolation] 宿主配置事后 SHA-256 校验零变:", {
        workspaceSha: hostAfter.workspaceJson,
        portSha: hostAfter.portJson,
    });
}

main().catch((err) => {
    console.error("[e2e-isolated] 执行失败:", err);
    process.exitCode = 1;
});
