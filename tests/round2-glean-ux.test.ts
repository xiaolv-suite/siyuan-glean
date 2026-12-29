import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compile } from "svelte/compiler";
import { SvelteSet } from "svelte/reactivity";
import { readerShortcut } from "../src/domain/reader-shortcuts.ts";
import { isFindShortcut } from "../src/domain/reader-search.ts";

const root = resolve(import.meta.dirname, "..");
const highlightViewSrc = readFileSync(resolve(root, "src/ui/HighlightView.svelte"), "utf8");
const readerTabSrc = readFileSync(resolve(root, "src/ui/ReaderTab.svelte"), "utf8");
const readerKeyboardSrc = readFileSync(resolve(root, "src/ui/reader/reader-keyboard.ts"), "utf8");
const readerSearchSrc = readFileSync(resolve(root, "src/ui/ReaderSearch.svelte"), "utf8");

test("20261126-01: HighlightView 与 ReaderTab 制卡集合使用 SvelteSet 响应式集合，消除 $state(new Set()) 原地修改失效", () => {
    // 1. SvelteSet 真实响应式集合行为验证（add/delete/has 立即可观测）
    const enrolled = new SvelteSet<string>();
    assert.equal(enrolled.has("hl-1"), false);
    enrolled.add("hl-1");
    assert.equal(enrolled.has("hl-1"), true);
    assert.equal(enrolled.size, 1);
    enrolled.delete("hl-1");
    assert.equal(enrolled.has("hl-1"), false);

    // 2. HighlightView.svelte 使用 SvelteSet 且不含旧的 $state(new Set<string>())
    assert.match(highlightViewSrc, /import\s*\{\s*SvelteSet\s*\}\s*from\s*"svelte\/reactivity"/);
    assert.match(highlightViewSrc, /const enrolledFlashcardIds = new SvelteSet<string>\(\);/);
    assert.doesNotMatch(highlightViewSrc, /\$state\s*\(\s*new Set/);

    // 唯一主路径制卡写入 enrolledFlashcardIds，时间线视图与按文章分组视图均读取 enrolledFlashcardIds.has(item.id)
    assert.match(highlightViewSrc, /if\s*\(res\.success\s*&&\s*res\.mode\s*===\s*"automated"\)\s*\{\s*enrolledFlashcardIds\.add\(item\.id\);/);
    const badgeMatches = highlightViewSrc.match(/enrolledFlashcardIds\.has\(item\.id\)/g) ?? [];
    assert.ok(badgeMatches.length >= 10, `Timeline + grouped view should both read enrolledFlashcardIds.has(item.id), got ${badgeMatches.length}`);

    // 3. ReaderTab.svelte 同类集合 enrolledFlashcardKeys 也升级为 SvelteSet
    assert.match(readerTabSrc, /import\s*\{\s*SvelteSet\s*\}\s*from\s*"svelte\/reactivity"/);
    assert.match(readerTabSrc, /const enrolledFlashcardKeys = new SvelteSet<string>\(\);/);
    assert.doesNotMatch(readerTabSrc, /\$state\s*\(\s*new Set/);

    // 4. Svelte 5 client 编译无错误
    for (const [name, src] of [
        ["HighlightView.svelte", highlightViewSrc],
        ["ReaderTab.svelte", readerTabSrc],
        ["ReaderSearch.svelte", readerSearchSrc],
    ] as const) {
        const compiled = compile(src, { filename: name, generate: "client" });
        assert.ok(compiled.js.code.length > 0, `${name} should compile cleanly`);
    }
});

test("20261126-02: ReaderSearch 关闭（Esc / ×）后经 closeReaderSearch 自动回焦 readerRoot，恢复 j/k/Space/ 查找快捷键", () => {
    // 1. ReaderSearch 在 Esc 与点击关闭按钮均调用 closeSearch -> onClose?.()
    assert.match(readerSearchSrc, /export function closeSearch\(\): void \{\s*controller\.close\(\);\s*open = false;\s*onClose\?\.\(\);\s*\}/);
    assert.match(readerSearchSrc, /if\s*\(event\.key === "Escape"\)\s*\{[\s\S]*?closeSearch\(\);/);
    assert.match(readerSearchSrc, /onclick=\{closeSearch\}/);

    // 2. ReaderTab.svelte 定义 closeReaderSearch 并在 Esc 与 ReaderSearch onClose 两路均回焦 readerRoot（preventScroll: true + tabindex="-1"）
    assert.match(readerTabSrc, /function closeReaderSearch\(\): void \{[\s\S]*?searchOpen = false;[\s\S]*?root\.focus\(\{ preventScroll: true \}\);[\s\S]*?tick\(\)\.then\(/);
    assert.match(readerKeyboardSrc, /if\s*\(ctx\.searchOpen\)\s*\{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*ctx\.closeReaderSearch\(\);\s*return;\s*\}/);
    assert.match(readerTabSrc, /<ReaderSearch[\s\S]*?onClose=\{closeReaderSearch\}/);
    assert.match(readerTabSrc, /bind:this=\{readerRoot\}[\s\S]*?tabindex="-1"/);

    // 3. 验证焦点交还 readerRoot 后 j/k 快捷键与 / 查找快捷键均恢复可用（未聚焦时 j/k 被阻断）
    const lostFocus = readerShortcut({
        key: "j",
        mode: "read",
        focused: false,
        blocked: false,
        defaultPrevented: false,
        isComposing: false,
    });
    assert.equal(lostFocus, null);

    const restoredDown = readerShortcut({
        key: "j",
        mode: "read",
        focused: true,
        blocked: false,
        defaultPrevented: false,
        isComposing: false,
    });
    const restoredUp = readerShortcut({
        key: "k",
        mode: "read",
        focused: true,
        blocked: false,
        defaultPrevented: false,
        isComposing: false,
    });
    assert.equal(restoredDown, "scrollDown");
    assert.equal(restoredUp, "scrollUp");
    assert.equal(isFindShortcut({ key: "f", ctrlKey: true }), true);
});
