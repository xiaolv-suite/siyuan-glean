/** 移动 390 首次引导按钮 44px 触控回归（P1）：
    `.glean-settings .glean-btn` 的 ≤560 44px 规则曾漏掉 onboarding/migrate，导致 `.glean-migrate .glean-btn { min-height:34px }`
    压过 `.glean-btn { min-height:44px }`；本测试用真实编译 CSS + Playwright 自带 headless shell 验证：
    390 下 onboarding / import / migrate / settings 的 .glean-btn 均 ≥44px，1440 桌面仍保持紧凑 34px。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import * as sass from "sass-embedded";

const root = resolve(import.meta.dirname, "..");
const scss = readFileSync(resolve(root, "src/index.scss"), "utf8");
const onboarding = readFileSync(resolve(root, "src/ui/OnboardingDialog.svelte"), "utf8");

test("拾遗 P1 静态契约：onboarding/migrate 移动 44px 覆盖存在且不被 34px 规则反压", () => {
    // 根元素同时带 glean-migrate glean-onboarding，步骤 1-4 主/次按钮均用 .glean-btn。
    assert.match(onboarding, /<div class="glean-migrate glean-onboarding"/);
    assert.ok((onboarding.match(/class="glean-btn glean-btn--(?:pri|ghost)"/g) ?? []).length >= 8, "引导步骤 1-4 均有 .glean-btn 主/次按钮");
    assert.match(scss, /@media \(max-width: 560px\) \{\s*\.glean-settings \.glean-btn,\s*\.glean-settings \.glean-seg__btn,\s*\.glean-onboarding \.glean-btn,\s*\.glean-migrate \.glean-btn \{\s*min-height: 44px;/,
        "≤560 块必须同时覆盖 glean-settings / glean-onboarding / glean-migrate 的 .glean-btn");
    // 该移动块在 .glean-migrate .glean-btn{min-height:34px} 之后（同特异度靠后者生效）。
    assert.ok(scss.indexOf(".glean-onboarding .glean-btn") > scss.indexOf(".glean-migrate .glean-btn {\n    min-height: 34px;"),
        "移动 44px 覆盖必须位于 34px 规则之后");
});

test("拾遗 P1 真实计算：390 引导/导入/迁移/设置按钮 ≥44px，1440 仍紧凑 34px", { timeout: 120000 }, async (t) => {
    const req = createRequire(import.meta.url);
    let playwright: any = null;
    for (const candidate of [
        process.env.GLEAN_PLAYWRIGHT,
        resolve(root, "../小驴打卡/node_modules/playwright"),
        resolve(root, "../小驴管家/node_modules/playwright"),
        resolve(root, "../小驴常用/node_modules/playwright"),
        "playwright",
    ]) {
        if (!candidate) continue;
        try { playwright = req(candidate); break; } catch { /* try next */ }
    }
    const strict = process.env.GLEAN_UI_REGRESSION_STRICT === "1";
    if (!playwright) {
        if (strict) assert.fail("GLEAN_UI_REGRESSION_STRICT=1 需要 Playwright；未找到 playwright，禁止静默跳过");
        t.skip("未找到 playwright（可设 GLEAN_PLAYWRIGHT 指向 playwright 包）");
        return;
    }
    const css = (await sass.compileAsync(resolve(root, "src/index.scss"), { style: "expanded" })).css;
    const dialogs = (cls: string) => `<div class="${cls}"><div class="glean-migrate__ops"><button class="glean-btn glean-btn--ghost" type="button">上一步</button><button class="glean-btn glean-btn--pri" type="button">下一步 / 开始使用</button></div></div>`;
    const fixture = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style><style>html,body{margin:0;height:100%}body{padding:0;background:#f6f7fb}</style></head><body>
      <div class="glean-dialog-root">
        ${dialogs("glean-migrate glean-onboarding")}
        ${dialogs("glean-migrate glean-import")}
        ${dialogs("glean-migrate glean-migrate-dialog")}
        ${dialogs("glean-settings")}
      </div>
    </body></html>`;
    const { chromium } = playwright;
    let browser: any;
    try {
        browser = await chromium.launch({ headless: true });
    } catch (error) {
        if (strict) throw error;
        if (/Executable doesn't exist|browserType\.launch/.test(String(error && (error as Error).message))) return;
        throw error;
    }
    try {
        for (const vp of [
            { name: "390", width: 390, height: 844, mobile: true, expect: 44, min: 44 },
            { name: "1440", width: 1440, height: 900, mobile: false, expect: 34, min: 34 },
        ]) {
            const context = await browser.newContext(vp.mobile
                ? { viewport: { width: vp.width, height: vp.height }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }
                : { viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
            const page = await context.newPage();
            await page.setContent(fixture, { waitUntil: "load" });
            await page.waitForTimeout(80);
            const rows = await page.evaluate(() => {
                const hosts = [["onboarding", ".glean-onboarding"], ["import", ".glean-import"], ["migrate", ".glean-migrate-dialog"], ["settings", ".glean-settings"]];
                const out: Array<{ host: string; cls: string; w: number; h: number }> = [];
                for (const [host, sel] of hosts) {
                    for (const el of document.querySelectorAll(`${sel} .glean-btn`)) {
                        const b = el.getBoundingClientRect();
                        out.push({ host, cls: String(el.className), w: Math.round(b.width), h: Math.round(b.height) });
                    }
                }
                return out;
            });
            assert.equal(rows.length, 8, `${vp.name}: 四类弹窗各应测到 2 个 .glean-btn，实际 ${rows.length}`);
            for (const row of rows) {
                if (vp.mobile) {
                    assert.ok(row.h >= 44 && row.w >= 44, `${vp.name} ${row.host} ${row.cls} 应 ≥44×44，实际 ${row.w}×${row.h}`);
                } else {
                    assert.equal(row.h, 34, `${vp.name} 桌面 ${row.host} ${row.cls} 应保持原紧凑 34px，实际 ${row.h}`);
                    assert.ok(row.w >= 46, `${vp.name} 桌面 ${row.host} 按钮宽度不应被压缩，实际 ${row.w}`);
                }
            }
            await context.close();
        }
    } finally {
        await browser.close();
    }
});
