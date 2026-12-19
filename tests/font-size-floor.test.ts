/** 全仓 <12px 字号静态门禁（拾遗-19 / 清单 #19）：本仓自有源码不允许声明小于 12px 的字号。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const EXTENSIONS = /\.(scss|svelte|css|ts)$/;
// src/libs/** 是 lv-kit 同步投射的字节级副本（pnpm suite:sync-kit 覆盖），不在本仓字号门禁范围内。
const SYNCED_KIT_DIR = "src/libs";

function collect(directory: string, out: string[] = []): string[] {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const full = join(directory, entry.name);
        const rel = relative(root, full).split("\\").join("/");
        if (entry.isDirectory()) {
            if (rel === SYNCED_KIT_DIR) continue;
            collect(full, out);
        } else if (EXTENSIONS.test(entry.name)) out.push(rel);
    }
    return out;
}

function scanFontSizes(source: string): Array<{ line: number; value: number; text: string }> {
    const hits: Array<{ line: number; value: number; text: string }> = [];
    source.split(/\r?\n/).forEach((text, index) => {
        for (const match of text.matchAll(/font-size\s*:\s*([0-9]+(?:\.[0-9]+)?)px/g)) {
            const value = Number(match[1]);
            if (value < 12) hits.push({ line: index + 1, value, text: text.trim() });
        }
    });
    return hits;
}

test("字号门禁：本仓自有 src（排除 src/libs 同步套件）<12px 声明归零", () => {
    const files = collect(resolve(root, "src"));
    assert.ok(files.length >= 60, `扫描文件数异常：${files.length}`);
    const violations: string[] = [];
    for (const rel of files) {
        for (const hit of scanFontSizes(readFileSync(resolve(root, rel), "utf8"))) {
            violations.push(`${rel}:${hit.line} ${hit.value}px | ${hit.text}`);
        }
    }
    assert.deepEqual(violations, [], `发现 <12px 字号（清单 #19 要求归零）：\n${violations.join("\n")}`);
});

test("字号门禁：文本尺寸 token 与 calc 派生不低于 12px", () => {
    const scss = readFileSync(resolve(root, "src/index.scss"), "utf8");
    const violations: string[] = [];
    for (const match of scss.matchAll(/(--glean-text-[a-z0-9-]+)\s*:\s*([0-9]+(?:\.[0-9]+)?)px/g)) {
        if (Number(match[2]) < 12) violations.push(`${match[1]}: ${match[2]}px`);
    }
    assert.deepEqual(violations, []);
    assert.doesNotMatch(scss, /font-size\s*:\s*calc\(\s*var\(--glean-text-[a-z0-9-]+\)\s*-\s*[0-9.]+px\s*\)/, "禁止用 calc 把文本 token 减到 12px 以下");
});

test("字号门禁：代表位置已清零（QuoteCardDialog / WorkbenchPreview / highlights / SettingsView）", () => {
    const quote = readFileSync(resolve(root, "src/ui/QuoteCardDialog.svelte"), "utf8");
    const workbench = readFileSync(resolve(root, "src/ui/WorkbenchPreview.svelte"), "utf8");
    const highlights = readFileSync(resolve(root, "src/styles/components/highlights.scss"), "utf8");
    const settings = readFileSync(resolve(root, "src/ui/SettingsView.svelte"), "utf8");
    assert.doesNotMatch(quote, /font-size:\s*10\.5px/);
    assert.match(workbench, /<span style="font-size: 12px;">\{mobileMetaOpen \? "▲" : "▼"\}<\/span>/);
    assert.doesNotMatch(highlights, /font-size:\s*10px/);
    assert.doesNotMatch(settings, /font-size:\s*11px/);
});
