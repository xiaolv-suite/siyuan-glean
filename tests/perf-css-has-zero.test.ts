import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as sass from "sass-embedded";
import { compile } from "svelte/compiler";
import {
    GLEAN_THEME_PALETTE_STYLE_ID,
    applyThemePaletteToDom,
    clearThemePaletteFromDom,
} from "../src/libs/theme-palette-controller.ts";

const root = resolve(import.meta.dirname, "..");

function listFiles(dir: string, exts: string[]): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === "libs" || entry.name === "node_modules") continue;
            out.push(...listFiles(full, exts));
        } else if (exts.some((ext) => entry.name.endsWith(ext))) {
            out.push(full);
        }
    }
    return out;
}

test("CSS 性能守门：dist/index.css（如已构建）与全部编译后 SCSS/Svelte 样式包含 0 条 :has(", async () => {
    const distCssPath = resolve(root, "dist/index.css");
    if (existsSync(distCssPath)) {
        const distCss = readFileSync(distCssPath, "utf8");
        const matches = distCss.match(/:has\(/g) ?? [];
        assert.equal(matches.length, 0, `dist/index.css 不得包含 :has(，当前命中 ${matches.length} 处`);
    }

    // compileAsync：同步 API 的 Worker/SharedArrayBuffer 桥接在 Linux 高并发下会偶发
    // 包头解码越界（RangeError ERR_OUT_OF_RANGE），与 CSS 事实无关。
    const compiledScss = await sass.compileAsync(resolve(root, "src/index.scss"), { style: "compressed" });
    const scssMatches = compiledScss.css.match(/:has\(/g) ?? [];
    assert.equal(scssMatches.length, 0, `编译后 src/index.scss 不得包含 :has(，当前命中 ${scssMatches.length} 处`);

    for (const file of listFiles(resolve(root, "src"), [".scss", ".svelte"])) {
        const src = readFileSync(file, "utf8");
        if (file.endsWith(".scss")) {
            assert.equal((src.match(/:has\(/g) ?? []).length, 0, `${file} 不得包含 :has(`);
        } else {
            const compiled = compile(src, { filename: file, generate: "client" });
            const cssText = compiled.css?.code ?? "";
            assert.equal((cssText.match(/:has\(/g) ?? []).length, 0, `${file} 编译 CSS 不得包含 :has(`);
        }
    }
});

test("主题控制器与弹窗宿主：改用显式类名 .glean-dialog-host / .glean-dialog-container，无 :has(", () => {
    const paletteCtrl = readFileSync(resolve(root, "src/libs/theme-palette-controller.ts"), "utf8");
    const dialogSrc = readFileSync(resolve(root, "src/libs/dialog.ts"), "utf8");
    assert.doesNotMatch(paletteCtrl, /:has\(/);
    assert.match(paletteCtrl, /\.b3-dialog\.glean-dialog-host/);
    assert.match(dialogSrc, /glean-dialog-host/);
    assert.match(dialogSrc, /glean-dialog-container/);

    const prevDocument = (globalThis as { document?: unknown }).document;
    const headChildren: Array<{ id: string; textContent: string; remove: () => void }> = [];
    const mockDoc = {
        documentElement: { style: { setProperty() {}, removeProperty() {} } },
        body: { style: { setProperty() {}, removeProperty() {} } },
        head: { appendChild(el: { id: string; textContent: string; remove: () => void }) { headChildren.push(el); } },
        createElement() {
            const node = {
                id: "",
                textContent: "",
                remove() {
                    const idx = headChildren.indexOf(node);
                    if (idx >= 0) headChildren.splice(idx, 1);
                },
            };
            return node;
        },
        getElementById(id: string) { return headChildren.find((el) => el.id === id) ?? null; },
        querySelectorAll() { return []; },
    };
    (globalThis as { document?: unknown }).document = mockDoc;
    try {
        applyThemePaletteToDom(null, "violet");
        const styleEl = mockDoc.getElementById(GLEAN_THEME_PALETTE_STYLE_ID);
        assert.ok(styleEl);
        assert.doesNotMatch(styleEl.textContent, /:has\(/);
        assert.match(styleEl.textContent, /\.b3-dialog\.glean-dialog-host/);
    } finally {
        clearThemePaletteFromDom();
        if (prevDocument === undefined) delete (globalThis as { document?: unknown }).document;
        else (globalThis as { document?: unknown }).document = prevDocument;
    }
});

test("性能与架构守门：MO 清理、事件节流防抖、毛玻璃收敛与 Ruling 1 去重", () => {
    const readingContextCoord = readFileSync(resolve(root, "src/coordinators/reading-context.ts"), "utf8");
    const mobileBar = readFileSync(resolve(root, "src/ui/MobileReadingBar.svelte"), "utf8");
    const readerTab = readFileSync(resolve(root, "src/ui/ReaderTab.svelte"), "utf8");
    const marginNotesScss = readFileSync(resolve(root, "src/styles/components/margin-notes.scss"), "utf8");
    const settingsView = readFileSync(resolve(root, "src/ui/SettingsView.svelte"), "utf8");

    // 显式宿主类切换替代 .protyle:has(...)
    assert.match(readingContextCoord, /glean-protyle--has-context/);
    assert.match(mobileBar, /glean-protyle--has-mobile-bar/);

    // MobileReadingBar 彻底移除 document.body 全子树 MutationObserver
    assert.doesNotMatch(mobileBar, /MutationObserver/);
    assert.match(mobileBar, /visualViewport/);
    assert.match(mobileBar, /focusin/);
    assert.match(mobileBar, /focusout/);

    // ReaderTab scroll 包裹 rAF 且 passive: true，selectionchange 判断宿主锚点并 120ms 防抖
    assert.match(readerTab, /requestAnimationFrame\(/);
    assert.match(readerTab, /cancelAnimationFrame\(/);
    assert.match(readerTab, /addEventListener\("scroll",\s*handleScroll,\s*\{\s*passive:\s*true,\s*capture:\s*true\s*\}/);
    assert.match(readerTab, /anchorNode/);
    assert.match(readerTab, /setTimeout\(applySelection,\s*120\)/);

    // 子卡片无 backdrop-filter，外层浮窗 blur 半径 <= 12px
    assert.doesNotMatch(marginNotesScss, /backdrop-filter/);
    for (const styleFile of listFiles(resolve(root, "src"), [".scss", ".svelte"])) {
        const src = readFileSync(styleFile, "utf8");
        const blurs = Array.from(src.matchAll(/backdrop-filter:[^;]*blur\((\d+(?:\.\d+)?)px\)/g));
        for (const m of blurs) {
            const radius = Number(m[1]);
            assert.ok(radius <= 12, `${styleFile} 存在 >12px 的毛玻璃模糊半径: ${m[0]}`);
        }
    }

    // Ruling 1: 单插件设置页不再挂载重复的 createLvUiPrefsSection
    assert.doesNotMatch(settingsView, /createLvUiPrefsSection|mountLvUiPrefsGroup/);
});
