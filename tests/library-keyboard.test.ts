/**
 * 读库全键盘操作流（T-3392）回归。
 *
 * 覆盖两层：
 * 1. domain/library-keyboard.ts 的纯函数仲裁（键位、IME、修饰键、重复键、边界）；
 * 2. DockPanel 的实际接线（光标样式、提示条、动作路由），用静态断言防止接线回退。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { moveLibraryCursor, moveKanbanCursor2D, moveKanbanCursorVertical, resolveLibraryShortcut, cyclePriorityValue, cycleRatingValue, type LibraryKeyboardContext } from "../src/domain/library-keyboard.ts";

const dock = [
    readFileSync(new URL("../src/ui/DockPanel.svelte", import.meta.url), "utf8"),
    readFileSync(new URL("../src/ui/dock/dock-batch-copy.ts", import.meta.url), "utf8"),
].join("\n");
const styles = readFileSync(new URL("../src/index.scss", import.meta.url), "utf8");

const key = (value: string, extra: Record<string, unknown> = {}) => ({ key: value, ...extra });
const active: LibraryKeyboardContext = { cursorActive: true };

test("J/K 与方向键移动光标，未激活时方向键交给原生滚动", () => {
    assert.deepEqual(resolveLibraryShortcut(key("j"), active), { type: "move", delta: 1 });
    assert.deepEqual(resolveLibraryShortcut(key("J"), active), { type: "move", delta: 1 });
    assert.deepEqual(resolveLibraryShortcut(key("k")), { type: "move", delta: -1 });
    assert.deepEqual(resolveLibraryShortcut(key("ArrowDown"), active), { type: "move", delta: 1 });
    assert.deepEqual(resolveLibraryShortcut(key("ArrowUp"), active), { type: "move", delta: -1 });
    assert.equal(resolveLibraryShortcut(key("ArrowDown"), {}), null);
    assert.equal(resolveLibraryShortcut(key("ArrowUp"), {}), null);
});

test("输入法组合、修饰键与 Shift 组合不触发任何动作", () => {
    assert.equal(resolveLibraryShortcut(key("e", { isComposing: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("e", { keyCode: 229 }), active), null);
    assert.equal(resolveLibraryShortcut(key("e", { ctrlKey: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("e", { metaKey: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("e", { altKey: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("E", { shiftKey: true }), active), null);
});

test("文本输入、按钮原生语义与浮层打开时让出按键", () => {
    assert.equal(resolveLibraryShortcut(key("j"), { ...active, textEntry: true }), null);
    assert.equal(resolveLibraryShortcut(key("e"), { ...active, textEntry: true }), null);
    assert.equal(resolveLibraryShortcut(key("j"), { ...active, overlay: true }), null);
    assert.equal(resolveLibraryShortcut(key("Enter"), { ...active, nativeAction: true }), null);
    assert.deepEqual(resolveLibraryShortcut(key("Enter"), active), { type: "activate" });
});

test("字母动作只在光标激活后生效，长按不重复执行破坏性动作", () => {
    assert.equal(resolveLibraryShortcut(key("e"), {}), null);
    assert.equal(resolveLibraryShortcut(key("o"), {}), null);
    assert.equal(resolveLibraryShortcut(key("r"), {}), null);
    assert.equal(resolveLibraryShortcut(key("a"), {}), null);
    assert.equal(resolveLibraryShortcut(key("x"), {}), null);
    assert.equal(resolveLibraryShortcut(key("e", { repeat: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("a", { repeat: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("x", { repeat: true }), active), null);
    assert.deepEqual(resolveLibraryShortcut(key("j", { repeat: true }), active), { type: "move", delta: 1 });
});

test("O/R/A/E/X/T/Y 映射到对应动作，Escape 只在光标激活时消费", () => {
    assert.deepEqual(resolveLibraryShortcut(key("o"), active), { type: "openDocument" });
    assert.deepEqual(resolveLibraryShortcut(key("r"), active), { type: "startReading" });
    assert.deepEqual(resolveLibraryShortcut(key("a"), active), { type: "later" });
    assert.deepEqual(resolveLibraryShortcut(key("e"), active), { type: "archive" });
    assert.deepEqual(resolveLibraryShortcut(key("x"), active), { type: "toggleSelect" });
    assert.deepEqual(resolveLibraryShortcut(key("t"), active), { type: "togglePin" });
    assert.deepEqual(resolveLibraryShortcut(key("y"), active), { type: "copyBlockRef" });
    assert.deepEqual(resolveLibraryShortcut(key("Y"), active), { type: "copyBlockRef" });
    assert.deepEqual(resolveLibraryShortcut(key("Escape"), active), { type: "clearCursor" });
    assert.equal(resolveLibraryShortcut(key("Escape"), {}), null);
    assert.equal(resolveLibraryShortcut(key("z"), active), null);
});

test("快捷设置优先级与评分：P/1-5 调优先级，M 调评分，长按防抖保护（T-3413）", () => {
    assert.deepEqual(resolveLibraryShortcut(key("p"), active), { type: "cyclePriority" });
    assert.deepEqual(resolveLibraryShortcut(key("P"), active), { type: "cyclePriority" });
    assert.deepEqual(resolveLibraryShortcut(key("1"), active), { type: "setPriority", value: 1 });
    assert.deepEqual(resolveLibraryShortcut(key("3"), active), { type: "setPriority", value: 3 });
    assert.deepEqual(resolveLibraryShortcut(key("5"), active), { type: "setPriority", value: 5 });
    assert.deepEqual(resolveLibraryShortcut(key("m"), active), { type: "cycleRating" });
    assert.deepEqual(resolveLibraryShortcut(key("M"), active), { type: "cycleRating" });

    // 未激活光标不响应
    assert.equal(resolveLibraryShortcut(key("p"), {}), null);
    assert.equal(resolveLibraryShortcut(key("1"), {}), null);
    assert.equal(resolveLibraryShortcut(key("m"), {}), null);

    // 长按不重复写入（防抖节流保护）
    assert.equal(resolveLibraryShortcut(key("p", { repeat: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("1", { repeat: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("m", { repeat: true }), active), null);

    // 纯函数循环计算
    assert.equal(cyclePriorityValue(3), 4);
    assert.equal(cyclePriorityValue(4), 5);
    assert.equal(cyclePriorityValue(5), 1);
    assert.equal(cyclePriorityValue(1), 2);
    assert.equal(cyclePriorityValue(undefined), 4);

    assert.equal(cycleRatingValue(0), 1);
    assert.equal(cycleRatingValue(1), 2);
    assert.equal(cycleRatingValue(4), 5);
    assert.equal(cycleRatingValue(5), 0);
    assert.equal(cycleRatingValue(undefined), 1);
});

test("批量选择键位：S 需光标，F/C 只需已有勾选（T-3367 / T-3509）", () => {
    assert.deepEqual(resolveLibraryShortcut(key("s"), active), { type: "selectDisplayed" });
    assert.equal(resolveLibraryShortcut(key("s"), {}), null);
    assert.equal(resolveLibraryShortcut(key("s"), { cursorActive: false, hasSelection: true }), null);
    assert.deepEqual(resolveLibraryShortcut(key("f"), { hasSelection: true }), { type: "keepFiltered" });
    assert.deepEqual(resolveLibraryShortcut(key("c"), { hasSelection: true }), { type: "clearSelection" });
    assert.equal(resolveLibraryShortcut(key("f"), {}), null);
    assert.equal(resolveLibraryShortcut(key("c"), {}), null);
    // 有勾选但焦点在输入框 / 浮层中仍要让出
    assert.equal(resolveLibraryShortcut(key("c"), { hasSelection: true, textEntry: true }), null);
    assert.equal(resolveLibraryShortcut(key("f"), { hasSelection: true, overlay: true }), null);
    // 长按不重复执行批量动作
    assert.equal(resolveLibraryShortcut(key("s", { repeat: true }), active), null);
    assert.equal(resolveLibraryShortcut(key("c", { repeat: true }), { hasSelection: true }), null);
});

test("C 键语义仲裁：有勾选集合时优先 clearSelection，无勾选且光标激活时作为 copyCitation 复制学术著录（T-3509）", () => {
    assert.deepEqual(resolveLibraryShortcut(key("c"), { hasSelection: true }), { type: "clearSelection" });
    assert.deepEqual(resolveLibraryShortcut(key("c"), { cursorActive: true, hasSelection: false }), { type: "copyCitation" });
    assert.deepEqual(resolveLibraryShortcut(key("C"), { cursorActive: true, hasSelection: false }), { type: "copyCitation" });
    assert.equal(resolveLibraryShortcut(key("c"), {}), null);
    // 长按防抖保护
    assert.equal(resolveLibraryShortcut(key("c", { repeat: true }), { cursorActive: true }), null);
});

test("Shift+C 键位解析为 copyBibTeX 导出（T-3520）", () => {
    assert.deepEqual(resolveLibraryShortcut(key("C", { shiftKey: true }), active), { type: "copyBibTeX" });
    assert.deepEqual(resolveLibraryShortcut(key("c", { shiftKey: true }), active), { type: "copyBibTeX" });
    // 未激活光标不响应
    assert.equal(resolveLibraryShortcut(key("C", { shiftKey: true }), {}), null);
    // 有勾选集合时不作为 BibTeX，让位
    assert.equal(resolveLibraryShortcut(key("C", { shiftKey: true }), { ...active, hasSelection: true }), null);
    // 长按防抖保护
    assert.equal(resolveLibraryShortcut(key("C", { shiftKey: true, repeat: true }), active), null);
});

test("漫游盲盒与参考备查键位仲裁：未选中光标或 Shift+B 呼出漫游，光标激活按 B 设为参考备查（T-3494 / v3）", () => {
    assert.deepEqual(resolveLibraryShortcut(key("b"), {}), { type: "roaming" });
    assert.deepEqual(resolveLibraryShortcut(key("b"), active), { type: "reference" });
    assert.deepEqual(resolveLibraryShortcut(key("B"), {}), { type: "roaming" });
    assert.deepEqual(resolveLibraryShortcut(key("B"), active), { type: "reference" });
    assert.deepEqual(resolveLibraryShortcut(key("B", { shiftKey: true }), active), { type: "roaming" });

    // 输入框与浮层中让出原生行为
    assert.equal(resolveLibraryShortcut(key("b"), { textEntry: true }), null);
    assert.equal(resolveLibraryShortcut(key("b"), { overlay: true }), null);

    // 长按防抖不重复弹窗/不重复写入
    assert.equal(resolveLibraryShortcut(key("b", { repeat: true }), {}), null);
    assert.equal(resolveLibraryShortcut(key("b", { repeat: true }), active), null);
});

test("/ 键全局呼出与聚焦搜索框，文本输入与长按防抖保护（T-3530）", () => {
    assert.deepEqual(resolveLibraryShortcut(key("/"), {}), { type: "focusSearch" });
    assert.deepEqual(resolveLibraryShortcut(key("/"), active), { type: "focusSearch" });

    // 输入框与浮层中让出原生按键，不拦截正常打斜杠
    assert.equal(resolveLibraryShortcut(key("/"), { textEntry: true }), null);
    assert.equal(resolveLibraryShortcut(key("/"), { overlay: true }), null);

    // 长按防抖保护
    assert.equal(resolveLibraryShortcut(key("/", { repeat: true }), {}), null);
    assert.equal(resolveLibraryShortcut(key("/", { repeat: true }), active), null);
});

test("F 键语义仲裁：有勾选集合时优先 keepFiltered，无勾选且光标激活时作为 toggleFavorite 切换星标收藏（T-3505）", () => {
    assert.deepEqual(resolveLibraryShortcut(key("f"), { hasSelection: true }), { type: "keepFiltered" });
    assert.deepEqual(resolveLibraryShortcut(key("f"), { cursorActive: true, hasSelection: false }), { type: "toggleFavorite" });
    assert.deepEqual(resolveLibraryShortcut(key("F"), { cursorActive: true, hasSelection: false }), { type: "toggleFavorite" });
    assert.equal(resolveLibraryShortcut(key("f"), {}), null);
    // 长按防抖
    assert.equal(resolveLibraryShortcut(key("f", { repeat: true }), { cursorActive: true }), null);
});

test("光标移动：首次进入按方向取端点，边界不回绕，空列表返回空串", () => {
    const ids = ["a", "b", "c"];
    assert.equal(moveLibraryCursor(ids, "", 1), "a");
    assert.equal(moveLibraryCursor(ids, "", -1), "c");
    assert.equal(moveLibraryCursor(ids, "a", 1), "b");
    assert.equal(moveLibraryCursor(ids, "c", 1), "c");
    assert.equal(moveLibraryCursor(ids, "a", -1), "a");
    assert.equal(moveLibraryCursor(ids, "gone", 1), "a");
    assert.equal(moveLibraryCursor(ids, "gone", -1), "c");
    assert.equal(moveLibraryCursor([], "a", 1), "");
});

test("DockPanel 接线：键盘光标样式、提示条与动作路由存在", () => {
    assert.match(dock, /import \{ moveLibraryCursor, resolveLibraryShortcut/);
    assert.match(dock, /let keyboardCursorId = \$state\(""\)/);
    assert.match(dock, /class:glean-drow--cursor=\{keyboardCursorId === entry\.id\}/);
    assert.match(dock, /class:glean-kcard--cursor=\{keyboardCursorId === entry\.id\}/);
    // 窄 Dock 的卡片布局同样参与光标与定位（候选也必须能按 id 找到）。
    assert.match(dock, /class:glean-card--cursor=\{keyboardCursorId === entry\.id\}/);
    assert.match(dock, /class="glean-kbdhint"/);
    assert.match(dock, /<kbd>S<\/kbd> \{t\(i18n, "library\.keyboardSelectDisplayed"\)\}/);
    assert.match(dock, /<kbd>F<\/kbd> \{selection\.size > 0 \? t\(i18n, "library\.keyboardKeepFiltered"\) : t\(i18n, "roaming\.favoriteAction"\)\}/);
    assert.match(dock, /<kbd>C<\/kbd> \{selection\.size > 0 \? t\(i18n, "library\.keyboardClearSelection"\) : t\(i18n, "citation\.copyGBT"\)\}/);
    assert.match(dock, /<kbd>Shift\+C<\/kbd> BibTeX/);
    assert.match(dock, /case "copyCitation":/);
    assert.match(dock, /formatGBT7714\(citItem\)/);
    assert.match(dock, /case "copyBibTeX":/);
    assert.match(dock, /formatBibTeX\(citItem\)/);
    assert.match(dock, /formatAPA\(citItem\)/);
    assert.match(dock, /formatMLA\(citItem\)/);
    assert.match(dock, /onCopyBibTeX=\{batchCopyBibTeX\}/);
    assert.match(dock, /onCopyAPA=\{batchCopyAPA\}/);
    assert.match(dock, /onCopyMLA=\{batchCopyMLA\}/);
    assert.match(dock, /onCopySummaryList=\{batchCopySummaryList\}/);
    assert.match(dock, /onExportCsv=\{batchExportCsv\}/);
    assert.match(dock, /exportSelectedClipsCsv/);
    assert.match(dock, /if \(action\.type === "selectDisplayed"\) \{[\s\S]*?selectDisplayedArticles\(\);/);
    assert.match(dock, /if \(action\.type === "keepFiltered"\) \{[\s\S]*?retainSelectionToFilter\(\);/);
    assert.match(dock, /if \(action\.type === "clearSelection"\) \{[\s\S]*?clearSelection\(\);/);
    assert.match(dock, /case "cyclePriority":[\s\S]*?cyclePriorityValue\(entry\.priority\)/);
    assert.match(dock, /case "setPriority":[\s\S]*?await setPriority\(entry, action\.value\)/);
    assert.match(dock, /case "cycleRating":[\s\S]*?cycleRatingValue\(entry\.rating\)/);
    assert.match(dock, /case "toggleFavorite":[\s\S]*?await reload\(\);/);
    assert.match(dock, /if \(action\.type === "roaming"\) \{[\s\S]*?triggerRoamingRead\(\);/);
    assert.match(dock, /<kbd>B<\/kbd> \{t\(i18n, "status\.reference"\)\}/);
    assert.match(dock, /<kbd>Shift\+B<\/kbd> \{t\(i18n, "roaming\.button"\)\}/);
    assert.match(dock, /<kbd>P<\/kbd><kbd>1-5<\/kbd> \{t\(i18n, "library\.keyboardPriority"\)\}/);
    assert.match(dock, /<kbd>M<\/kbd> \{t\(i18n, "library\.keyboardRating"\)\}/);
    assert.match(dock, /hasSelection: selection\.size > 0/);
    assert.match(dock, /case "later":[\s\S]*?await setStatus\(entry, "later"\)/);
    assert.match(dock, /case "archive":[\s\S]*?facade\.openArchiveDialog\(entry\.id\)/);
    assert.match(dock, /if \(action\.type === "activate" \|\| action\.type === "openDocument"\) selectPreview\(entry\.id\)/);
    // 移动端不注册键盘流；桌面端只在读库视图接管。
    assert.match(dock, /if \(!root \|\| facade\.isMobile \|\| view !== "library"\) return;/);
});

test("样式：光标描边使用设计令牌并提供强制颜色系统回退", () => {
    assert.match(styles, /\.glean-drow--cursor,\s*\n\.glean-kcard--cursor,\s*\n\.glean-card--cursor\s*\{\s*\n\s*outline: 2px solid var\(--glean-accent-b\);/);
    assert.match(styles, /@media \(forced-colors: active\) \{[\s\S]*?\.glean-drow--cursor,[\s\S]*?outline: 2px solid Highlight;/);
    assert.match(styles, /\.glean-kbdhint[\s\S]*?kbd \{/);
});

test("二维网格与看板方向键游走（BL-30）：跨列左右流转与列内上下平滑移动", () => {
    const columns = [
        ["col0-1", "col0-2"],
        [],
        ["col2-1", "col2-2", "col2-3"],
    ];

    // 列内上下移动
    assert.equal(moveKanbanCursorVertical(columns, "col0-1", 1), "col0-2");
    assert.equal(moveKanbanCursorVertical(columns, "col0-2", 1), "col0-2", "列底不越界");
    assert.equal(moveKanbanCursorVertical(columns, "col0-2", -1), "col0-1");
    assert.equal(moveKanbanCursorVertical(columns, "col0-1", -1), "col0-1", "列顶不越界");

    // 跨列向右移动（跳过空列 1，直接到达列 2 对应的行）
    assert.equal(moveKanbanCursor2D(columns, "col0-2", 1), "col2-2");
    assert.equal(moveKanbanCursor2D(columns, "col2-3", 1), "col2-3", "最右列保持不动");

    // 跨列向左移动（行号超出目标列最大长度时自动 clamp）
    assert.equal(moveKanbanCursor2D(columns, "col2-3", -1), "col0-2");
    assert.equal(moveKanbanCursor2D(columns, "col0-1", -1), "col0-1", "最左列保持不动");

    // 快捷键解析：激活光标时 ArrowLeft / ArrowRight 触发 moveCol
    assert.deepEqual(resolveLibraryShortcut(key("ArrowLeft"), active), { type: "moveCol", delta: -1 });
    assert.deepEqual(resolveLibraryShortcut(key("ArrowRight"), active), { type: "moveCol", delta: 1 });
    assert.deepEqual(resolveLibraryShortcut(key("h"), active), { type: "moveCol", delta: -1 });
    // 未激活光标时不抢原生方向键
    assert.equal(resolveLibraryShortcut(key("ArrowLeft"), {}), null);
    assert.equal(resolveLibraryShortcut(key("ArrowRight"), {}), null);
});
