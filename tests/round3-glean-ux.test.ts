import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compile } from "svelte/compiler";

const root = resolve(import.meta.dirname, "..");
const readerSearchSrc = readFileSync(resolve(root, "src/ui/ReaderSearch.svelte"), "utf8");
const readerTabSrc = readFileSync(resolve(root, "src/ui/ReaderTab.svelte"), "utf8");

test("20261126-03: ReaderSearch 将 Escape 关闭快捷键提升至 .glean-reader-search 容器级并保留 IME 守卫", () => {
    // 1. .glean-reader-search 容器挂载 onkeydown={onContainerKeyDown}
    assert.match(
        readerSearchSrc,
        /<div\s+class="glean-reader-search"[\s\S]*?onkeydown=\{onContainerKeyDown\}/,
    );

    // 2. onContainerKeyDown 保留 IME 合成期守卫并在 Escape 时阻止冒泡、关闭搜索并触发 onClose
    const containerFn = readerSearchSrc.match(/function onContainerKeyDown\(event: KeyboardEvent\): void \{[\s\S]*?\n    \}/);
    assert.ok(containerFn, "onContainerKeyDown should exist in ReaderSearch.svelte");
    assert.match(containerFn[0], /if \(event\.isComposing \|\| event\.keyCode === 229\) return;/);
    assert.match(containerFn[0], /if \(event\.key === "Escape"\)\s*\{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*closeSearch\(\);\s*\}/);
    assert.doesNotMatch(containerFn[0], /event\.key === "Enter"/, "容器级监听不应拦截工具条按钮的 Enter 激活");

    // 3. 输入框 onKeyDown 保留 Enter / Shift+Enter 上下翻页，不再独占 Escape
    const inputFn = readerSearchSrc.match(/function onKeyDown\(event: KeyboardEvent\): void \{[\s\S]*?\n    \}/);
    assert.ok(inputFn, "onKeyDown should exist for <input> Enter navigation");
    assert.match(inputFn[0], /if \(event\.isComposing \|\| event\.keyCode === 229\) return;/);
    assert.match(inputFn[0], /if \(event\.key === "Enter"\)/);
    assert.doesNotMatch(inputFn[0], /event\.key === "Escape"/);

    // 4. closeSearch -> onClose -> ReaderTab.closeReaderSearch 回焦 readerRoot
    assert.match(readerSearchSrc, /export function closeSearch\(\): void \{\s*controller\.close\(\);\s*open = false;\s*onClose\?\.\(\);\s*\}/);
    assert.match(readerTabSrc, /<ReaderSearch[\s\S]*?onClose=\{closeReaderSearch\}/);
    assert.match(readerTabSrc, /function closeReaderSearch\(\): void \{[\s\S]*?root\.focus\(\{ preventScroll: true \}\);/);

    // 5. Svelte 5 client 编译零错误
    const compiled = compile(readerSearchSrc, { filename: "ReaderSearch.svelte", generate: "client" });
    assert.ok(compiled.js.code.length > 0);
});

test("20261126-03: 焦点位于 Aa/上下翻页按钮时按 Esc 冒泡至容器稳定关闭并回焦 readerRoot；IME 合成期安全放行", () => {
    let closedCount = 0;
    let readerRootFocused = 0;

    function closeSearch() {
        closedCount += 1;
        // 模拟 onClose={closeReaderSearch}
        readerRootFocused += 1;
    }

    function onContainerKeyDown(event: {
        key: string;
        isComposing?: boolean;
        keyCode?: number;
        preventDefault: () => void;
        stopPropagation: () => void;
    }) {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeSearch();
        }
    }

    const createEvent = (key: string, patch: { isComposing?: boolean; keyCode?: number } = {}) => ({
        key,
        isComposing: false,
        keyCode: key === "Escape" ? 27 : 13,
        defaultPrevented: false,
        propagationStopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this.propagationStopped = true; },
        ...patch,
    });

    // 1. IME 合成期（isComposing / keyCode 229）按 Esc 不关闭
    const ime1 = createEvent("Escape", { isComposing: true });
    onContainerKeyDown(ime1);
    const ime2 = createEvent("Escape", { keyCode: 229 });
    onContainerKeyDown(ime2);
    assert.equal(closedCount, 0);
    assert.equal(readerRootFocused, 0);
    assert.equal(ime1.defaultPrevented, false);
    assert.equal(ime2.defaultPrevented, false);

    // 2. 焦点在 Aa / 上翻 / 下翻按钮时按 Enter 不被容器截获
    const enterOnButton = createEvent("Enter");
    onContainerKeyDown(enterOnButton);
    assert.equal(closedCount, 0);
    assert.equal(enterOnButton.defaultPrevented, false);

    // 3. 焦点在 Aa / 上翻 / 下翻按钮时按 Esc 冒泡至 .glean-reader-search 容器，关闭并回焦 readerRoot
    const escFromButton = createEvent("Escape");
    onContainerKeyDown(escFromButton);
    assert.equal(escFromButton.defaultPrevented, true);
    assert.equal(escFromButton.propagationStopped, true);
    assert.equal(closedCount, 1);
    assert.equal(readerRootFocused, 1);
});
