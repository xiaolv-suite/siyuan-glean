/** T-W2-16：glean 键盘关键输入守卫统一复用共享 isImeComposing + Enter 合成/非合成行为回归。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { isImeComposing } from "../src/libs/core/lv-ime.ts";
import { resolveLibraryShortcut } from "../src/domain/library-keyboard.ts";
import { readerShortcut } from "../src/domain/reader-shortcuts.ts";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

test("共享 isImeComposing 语义：覆盖 isComposing / keyCode 229 / which 229 / Process，正常按键放行", () => {
    assert.equal(isImeComposing(null), false);
    assert.equal(isImeComposing(undefined), false);
    assert.equal(isImeComposing({ key: "Enter", isComposing: false, keyCode: 13, which: 13 }), false);
    assert.equal(isImeComposing({ key: "Enter", isComposing: true, keyCode: 13 }), true);
    assert.equal(isImeComposing({ key: "Enter", isComposing: false, keyCode: 229 }), true);
    assert.equal(isImeComposing({ key: "Enter", isComposing: false, which: 229 }), true);
    assert.equal(isImeComposing({ key: "Process", keyCode: 13 }), true);
});

test("Enter 键：合成期（isComposing / keyCode 229 / which 229 / Process）不激活，非合成期正常激活", () => {
    const context = { cursorActive: true };
    for (const patch of [
        { isComposing: true },
        { keyCode: 229 },
        { which: 229 },
        { key: "Process" },
    ]) {
        const event = { key: "Enter", ...patch } as any;
        assert.equal(resolveLibraryShortcut(event, context), null, JSON.stringify(patch));
    }
    assert.deepEqual(resolveLibraryShortcut({ key: "Enter", isComposing: false, keyCode: 13 }, context), { type: "activate" });
});

test("阅读快捷键流在 IME 合成期让路（输入法候选确认不触发阅读快捷键）", () => {
    const base = { key: "j", mode: "read" as const, focused: true, blocked: false, defaultPrevented: false };
    assert.equal(readerShortcut({ ...base, isComposing: false, keyCode: 74 }), "scrollDown");
    for (const patch of [
        { isComposing: true },
        { keyCode: 229 },
        { which: 229 },
        { key: "Process" },
    ]) {
        assert.equal(readerShortcut({ ...base, ...patch } as any), null, JSON.stringify(patch));
    }
});

test("关键输入框/键盘视图统一导入共享 isImeComposing 且不再内联 isComposing || keyCode 229", () => {
    const files = [
        "src/ui/ReaderSearch.svelte",
        "src/ui/ReaderTab.svelte",
        "src/ui/DockPanel.svelte",
        "src/ui/HighlightView.svelte",
        "src/ui/MigrateDialog.svelte",
        "src/ui/WorkbenchPreview.svelte",
        "src/ui/SettingsView.svelte",
        "src/ui/AuthorEditor.svelte",
        "src/ui/AnnotationEditorDialog.svelte",
        "src/domain/library-keyboard.ts",
        "src/domain/reader-search.ts",
        "src/domain/reader-shortcuts.ts",
        "src/ui/reader/reader-keyboard.ts",
        "src/libs/dialog.ts",
        "src/libs/modal-focus.ts",
    ];
    for (const file of files) {
        const src = read(file);
        assert.match(src, /isImeComposing\(/, `${file} 必须调用共享 isImeComposing`);
        assert.match(src, /from ["'][^"']*lv-ime["']/, `${file} 必须从 lv-ime 导入共享 helper`);
        assert.doesNotMatch(src, /(?:e|event)\.isComposing \|\| (?:e|event)\.keyCode === 229/, `${file} 不得残留内联旧守卫`);
    }
});
