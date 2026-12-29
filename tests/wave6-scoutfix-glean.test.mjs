import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compile } from "svelte/compiler";
import * as sass from "sass-embedded";
import { keepNonLegacyWarnings } from "./helpers/svelte-legacy-warnings.mjs";

const root = resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(resolve(root, rel), "utf8");

test("wave6-1: UI 批注删除传参保护 native-memo 强制 unmark", () => {
    for (const file of [
        "src/ui/HighlightView.svelte",
        "src/ui/ReaderTab.svelte",
        "src/ui/AnnotationEditorDialog.svelte",
    ]) {
        const src = read(file);
        assert.match(
            src,
            /annotationKind !== "native-memo"\s*\?\s*"delete-block"\s*:\s*"unmark"/,
            `${file} 删除批注必须对 native-memo 强制传 unmark`,
        );
    }
});

test("wave6-2: AnnotationEditorDialog 拆分焦点陷阱与草稿同步 $effect，更新后保持 Esc 关闭", () => {
    const src = read("src/ui/AnnotationEditorDialog.svelte");
    const result = compile(src, { filename: "AnnotationEditorDialog.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(result.warnings, [], "AnnotationEditorDialog 不得产生编译警告");

    // 焦点陷阱 $effect 仅依赖 Boolean(item) 与 dialogEl，不得依赖 item?.id 或完整 item 对象引用
    assert.match(src, /const open = Boolean\(item\);\s*const el = dialogEl;\s*if \(!open \|\| !el\) return;\s*[\s\S]*?installModalFocus\(el/);
    // 表单草稿同步 $effect 依赖 item?.id 并使用 untrack 读取其余字段
    assert.match(src, /const currentId = item\?\.id \?\? "";[\s\S]*?untrack\(\(\) =>/);
});

test("wave6-3: DockPanel cursorAfterRemoval 先过滤再取邻近，runKeyboardAction 接入 togglePin", () => {
    const dock = read("src/ui/DockPanel.svelte");
    const result = compile(dock, { filename: "DockPanel.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(result.warnings, [], "DockPanel 不得产生编译警告");

    assert.match(dock, /const remaining = keyboardIds\.filter\(\(itemId\) => itemId !== id\);/);
    assert.match(dock, /remaining\[Math\.min\(index, remaining\.length - 1\)\]/);
    assert.match(dock, /case "togglePin":\s*await toggleSurfacePin\(entry\);\s*break;/);
});

test("wave6-4: ReaderTab Ghostreader 保活与触发快照 + 切文重置 + 并发防串写", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    const readerRes = compile(reader, { filename: "ReaderTab.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(readerRes.warnings, [], "ReaderTab 不得产生编译警告");

    assert.match(reader, /if \(memoInputOpen \|\| selectionBarLock \|\| ghostreaderOpen\) return;/);
    assert.match(reader, /ghostreaderOpen && \(ghostreaderSnapshot\?\.text \|\| excerpt\?\.text\)/);
    assert.match(reader, /insertGhostreaderCallout\(targetDocId, resultToSave, resultToSave\.sourceBlockId\)/);
    assert.match(reader, /foldAiEnriched = false;/);
    assert.match(reader, /outlineMode = "headings";/);
    assert.match(reader, /highlightOutlineTree = null;/);
    assert.match(reader, /highlightOutlineGeneration \+= 1;/);
    assert.match(reader, /authorArticlesGeneration \+= 1;/);
    assert.match(reader, /if \(!mounted \|\| !currentSession\(targetDocId, generation\) \|\| request !== highlightOutlineGeneration\) return;/);
    assert.match(reader, /if \(!mounted \|\| !currentSession\(targetDocId, generation\) \|\| request !== authorArticlesGeneration\) return;/);

    const author = read("src/ui/AuthorEditor.svelte");
    const authorRes = compile(author, { filename: "AuthorEditor.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(authorRes.warnings, [], "AuthorEditor 不得产生编译警告");
    assert.match(author, /if \(active && mounted && docId === targetDocId && snapshot\?\.raw\?\.trim\(\) === raw\)/);
});

test("wave6-6: MobileReadingBar 移除内层 Esc 阻断并接入 installModalFocus + 跨端进度防竞态", () => {
    const bar = read("src/ui/MobileReadingBar.svelte");
    const result = compile(bar, { filename: "MobileReadingBar.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(result.warnings, [], "MobileReadingBar 不得产生编译警告");

    assert.match(bar, /installModalFocus/);
    assert.doesNotMatch(bar, /onkeydown=\{\(e\) => e\.stopPropagation\(\)\}/);
    assert.match(bar, /let cancelled = false;/);
    assert.match(bar, /if \(cancelled \|\| docId !== targetDocId\) return;/);
});

test("wave6-7: 移动端高亮/统计容器规则隔离 + stats 零硬编码色值 + Zero-Touch 编辑态洁净 + DockPanel reload 异常拆分", async () => {
    const hlScss = read("src/styles/components/highlights.scss");
    const statsScss = read("src/styles/components/stats.scss");
    assert.match(hlScss, /@container glean-workbench \(max-width: 640px\) \{\s*\.glean-panel--shell:not\(\.glean-panel--mobile\)/);
    assert.match(statsScss, /@container glean-workbench \(max-width: 640px\) \{\s*\.glean-panel--shell:not\(\.glean-panel--mobile\)/);
    assert.doesNotMatch(statsScss, /#18181B|#FFFFFF/i);

    // 用 compileAsync 而不是同步 compile：同步 API 走 sync-child-process 的
    // Worker/SharedArrayBuffer 桥接，Linux runner 高并发下会偶发包头解码越界
    //（RangeError ERR_OUT_OF_RANGE），与本用例要验证的 CSS 事实无关。
    const compiledCss = (await sass.compileAsync(resolve(root, "src/index.scss"), {
        loadPaths: [resolve(root, "src/styles")],
    })).css;
    assert.doesNotMatch(compiledCss, /:has\(/, "编译后 CSS 严禁出现 :has(");
    assert.doesNotMatch(compiledCss, /#0D9488/i, "编译后 CSS 严禁出现旧青绿 #0D9488");

    const protyleHost = read("src/ui/ProtyleHost.svelte");
    const protyleRes = compile(protyleHost, { filename: "ProtyleHost.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(protyleRes.warnings, [], "ProtyleHost 不得产生编译警告");
    assert.match(protyleHost, /root\.querySelector<HTMLElement>\("\.protyle-preview"\)/);

    const dock = read("src/ui/DockPanel.svelte");
    assert.match(dock, /toggleEntryFavorite\(entry\)/);
    assert.match(dock, /recognizeSingleWechatAuthor\(entry\)/);
    assert.match(dock, /\[glean\] 批量状态变更后刷新失败:/);
    // SY4：分组标记读完只补本地行并广播，不再整库对账。
    assert.match(dock, /for \(const id of res\.succeeded\) patchIndexStatus\(id, "done"\);\s*notifyLocalDataChange\(\);/);
});
