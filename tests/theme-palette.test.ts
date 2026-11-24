import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
    THEME_PALETTES,
    THEME_PALETTE_IDS,
    normalizeThemePaletteId,
    resolveThemePalette,
} from "../src/domain/theme-palette.ts";
import {
    GLEAN_THEME_PALETTE_STYLE_ID,
    applyThemePaletteToDom,
    clearThemePaletteFromDom,
} from "../src/libs/theme-palette-controller.ts";

test("THEME_PALETTES 包含 6 款精选主题方案且字段完备", () => {
    assert.equal(THEME_PALETTES.length, 6);
    for (const id of THEME_PALETTE_IDS) {
        const item = THEME_PALETTES.find((p) => p.id === id);
        assert.ok(item, `缺失主题 ${id}`);
        assert.ok(item.brand.startsWith("#"));
        assert.ok(item.brandHover.startsWith("#"));
        assert.ok(item.brandActive.startsWith("#"));
        assert.ok(item.accentWheat.startsWith("#"));
        assert.ok(item.previewHex.startsWith("#"));
    }
});

test("normalizeThemePaletteId 非法值默认安全回退到 teal", () => {
    assert.equal(normalizeThemePaletteId("violet"), "violet");
    assert.equal(normalizeThemePaletteId("amber"), "amber");
    assert.equal(normalizeThemePaletteId("blue"), "blue");
    assert.equal(normalizeThemePaletteId("obsidian"), "obsidian");
    assert.equal(normalizeThemePaletteId("rose"), "rose");
    assert.equal(normalizeThemePaletteId("non-exist"), "teal");
    assert.equal(normalizeThemePaletteId(null), "teal");
    assert.equal(normalizeThemePaletteId(undefined), "teal");
});

test("resolveThemePalette 准确返回对应的主题配置", () => {
    const teal = resolveThemePalette("teal");
    assert.equal(teal.brand, "#0D9488");

    const violet = resolveThemePalette("violet");
    assert.equal(violet.brand, "#7C3AED");

    const amber = resolveThemePalette("amber");
    assert.equal(amber.brand, "#D97706");
});

test("applyThemePaletteToDom 正确注入 CSS 变量到 DOM 元素", () => {
    const styleMap = new Map<string, string>();
    const mockElement = {
        style: {
            setProperty(prop: string, val: string) {
                styleMap.set(prop, val);
            },
        },
    } as unknown as HTMLElement;

    applyThemePaletteToDom(mockElement, "violet");
    assert.equal(styleMap.get("--lv-brand"), "#7C3AED");
    assert.equal(styleMap.get("--lv-brand-hover"), "#6D28D9");
    assert.equal(styleMap.get("--lv-accent-wheat"), "#F59E0B");
    assert.ok(styleMap.get("--glean-grad")?.includes("#7C3AED"));

    applyThemePaletteToDom(mockElement, "amber");
    assert.equal(styleMap.get("--lv-brand"), "#D97706");
});

test("applyThemePaletteToDom 绝不向 <html> 或 <body> 写入 --lv-brand，仅作用域注入并支持卸载清理", () => {
    const prevDocument = (globalThis as any).document;
    const htmlStyleMap = new Map<string, string>();
    const bodyStyleMap = new Map<string, string>();
    const headChildren: Array<{ id: string; textContent: string; remove: () => void }> = [];

    const makeStyleMock = (map: Map<string, string>) => ({
        setProperty(k: string, v: string) { map.set(k, v); },
        removeProperty(k: string) { map.delete(k); },
    });

    const mockDoc = {
        documentElement: { style: makeStyleMock(htmlStyleMap) },
        body: { style: makeStyleMock(bodyStyleMap) },
        head: {
            appendChild(el: { id: string; textContent: string; remove: () => void }) {
                headChildren.push(el);
            },
        },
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
        getElementById(id: string) {
            return headChildren.find((el) => el.id === id) ?? null;
        },
        querySelectorAll() {
            return [];
        },
    };

    (globalThis as any).document = mockDoc;
    try {
        applyThemePaletteToDom(null, "violet");
        assert.equal(htmlStyleMap.has("--lv-brand"), false, "<html> 不得被写入 --lv-brand");
        assert.equal(bodyStyleMap.has("--lv-brand"), false, "<body> 不得被写入 --lv-brand");

        const styleEl = mockDoc.getElementById(GLEAN_THEME_PALETTE_STYLE_ID);
        assert.ok(styleEl, "非默认色板应生成拾遗作用域 style 节点");
        assert.match(styleEl.textContent, /\.glean-tab-root/);
        assert.doesNotMatch(styleEl.textContent, /:root|html|body/);
        assert.match(styleEl.textContent, /--lv-brand:\s*#7C3AED/);

        // 显式误传 documentElement 时也必须拒绝污染
        applyThemePaletteToDom(mockDoc.documentElement as unknown as HTMLElement, "amber");
        assert.equal(htmlStyleMap.has("--lv-brand"), false);

        // 卸载清理必须移除动态 style 节点
        clearThemePaletteFromDom();
        assert.equal(mockDoc.getElementById(GLEAN_THEME_PALETTE_STYLE_ID), null);
    } finally {
        (globalThis as any).document = prevDocument;
    }
});

test("静态样式表 index.scss 与 tokens.scss 的 :root 块绝不定义 --lv-brand 全局变量", () => {
    const rootDir = resolve(import.meta.dirname, "..");
    for (const rel of ["src/index.scss", "src/styles/tokens.scss"]) {
        const content = readFileSync(resolve(rootDir, rel), "utf8");
        const rootMatch = content.match(/:root\s*\{([\s\S]*?)\}/);
        assert.ok(rootMatch, `${rel} 应包含 :root 块`);
        const stripped = rootMatch[1].replace(/\/\*[\s\S]*?\*\//g, "");
        assert.equal(/--lv-brand[^\n:]*:/.test(stripped), false, `${rel} 的 :root 禁止定义 --lv-brand`);
    }
});
