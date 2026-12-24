import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
    appendDiagnosticEntry,
    buildDiagnosticExport,
    createDiagnosticRing,
    normalizeDiagnosticRing,
    readDiagnosticMemory,
    sanitizeDiagnosticText,
} from "../src/domain/diagnostic-ring.ts";
import {
    DIAGNOSTIC_RING_FILE,
    clearDiagnosticRing,
    exportDiagnosticRing,
    flushDiagnosticRing,
    installDiagnosticErrorCapture,
    loadDiagnosticRing,
    traceDiagnostic,
} from "../src/services/diagnostic-ring.ts";
import {
    READER_TOOLBAR_HIDE_AFTER_DOWN_PX,
    READER_TOOLBAR_MIN_HIDE_TOP_PX,
    READER_TOOLBAR_SHOW_AFTER_UP_PX,
    createReaderToolbarAutoHideState,
    revealReaderToolbarAutoHide,
    updateReaderToolbarAutoHide,
} from "../src/domain/reader-toolbar.ts";
import { READER_THEMES, normalizeReaderAppearance } from "../src/domain/ui-prefs.ts";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

test("12.41 诊断环：脱敏、有界、内存快照与导出只读", () => {
    assert.equal(sanitizeDiagnosticText("token=supersecret sk-1234567890 Bearer abcdefghijk\neyJhbGciOi.payload.sig"), "token=[redacted] [redacted-key] Bearer [redacted] [redacted-jwt]");
    assert.ok(sanitizeDiagnosticText("长".repeat(500), 40).length <= 40);
    assert.deepEqual(readDiagnosticMemory({ memory: { usedJSHeapSize: 1024.4, totalJSHeapSize: 2048, jsHeapSizeLimit: 4096 } }), {
        usedJSHeapSize: 1024,
        totalJSHeapSize: 2048,
        jsHeapSizeLimit: 4096,
    });
    assert.equal(readDiagnosticMemory({}), undefined);
    assert.equal(readDiagnosticMemory({ memory: { usedJSHeapSize: Number.NaN } }), undefined);

    let ring = createDiagnosticRing(3);
    for (let index = 0; index < 5; index++) {
        ring = appendDiagnosticEntry(ring, {
            at: `2026-12-25T00:00:0${index}.000Z`,
            kind: index === 4 ? "error" : "action",
            action: `action-${index}`,
            detail: index === 4 ? "failed token=secret123" : `detail-${index}`,
            memory: { usedJSHeapSize: 100 + index },
        });
    }
    assert.equal(ring.entries.length, 3, "默认按 capacity 有界，淘汰最旧记录");
    assert.deepEqual(ring.entries.map((entry) => entry.action), ["action-2", "action-3", "action-4"]);
    assert.equal(ring.entries[2].kind, "error");
    assert.equal(ring.entries[2].detail, "failed token=[redacted]");
    assert.equal(ring.entries[2].memory?.usedJSHeapSize, 104);

    const normalized = normalizeDiagnosticRing({
        schema: 1,
        capacity: 999,
        updatedAt: "2026-12-25T00:00:00.000Z",
        entries: [
            { at: "invalid", kind: "weird", action: "open", detail: "Authorization: Bearer secret-token", extra: "drop" },
            null,
        ],
    });
    assert.ok(normalized.capacity <= 200);
    assert.equal(normalized.entries.length, 1);
    assert.equal(normalized.entries[0].kind, "action");
    assert.ok(!normalized.entries[0].detail?.includes("secret-token"));
    assert.ok(!("extra" in normalized.entries[0]));

    const exported = buildDiagnosticExport(ring, "2026-12-25T01:00:00.000Z");
    assert.equal(exported.count, 3);
    assert.equal(exported.exportedAt, "2026-12-25T01:00:00.000Z");
    assert.equal(ring.entries.length, 3, "导出不修改原快照");
});

function makeRingPlugin() {
    const saved = new Map<string, unknown>();
    const plugin = {
        name: "siyuan-glean",
        saved,
        async loadData(name: string) {
            return structuredClone(saved.get(name) ?? null);
        },
        async saveData(name: string, value: unknown) {
            saved.set(name, structuredClone(value));
        },
    };
    return plugin;
}

test("12.41 诊断环服务：记录阅读/标记已读/保存索引动作与错误，独立落盘可导出/清空", async () => {
    const plugin = makeRingPlugin();
    traceDiagnostic(plugin as never, "reader.open", "docId=doc-1 mode=read");
    traceDiagnostic(plugin as never, "reader.markDone", "docId=doc-1");
    traceDiagnostic(plugin as never, "index.save", "clips=2 candidates=1 reason=reconcile", "action", { usedJSHeapSize: 777 });
    traceDiagnostic(plugin as never, "window.error", "boom token=secret-value", "error");
    assert.equal(await flushDiagnosticRing(plugin as never), true);
    const saved = plugin.saved.get(DIAGNOSTIC_RING_FILE) as { entries: Array<{ action: string; detail?: string; memory?: { usedJSHeapSize?: number } }> };
    assert.ok(saved, "flush 后诊断环写入插件 storage");
    assert.deepEqual(saved.entries.map((entry) => entry.action), ["reader.open", "reader.markDone", "index.save", "window.error"]);
    assert.equal(saved.entries[2].memory?.usedJSHeapSize, 777);
    assert.ok(!String(saved.entries[3].detail).includes("secret-value"), "错误文案必须脱敏");
    assert.ok(!("token" in saved.entries[3]));

    const exportedText = await exportDiagnosticRing(plugin as never, "2026-12-25T02:00:00.000Z");
    const exported = JSON.parse(exportedText);
    assert.equal(exported.count, 4);
    assert.equal(exported.exportedAt, "2026-12-25T02:00:00.000Z");
    assert.equal((await loadDiagnosticRing(plugin as never)).entries.length, 4);
    assert.ok(plugin.saved.has(DIAGNOSTIC_RING_FILE));

    const cleared = await clearDiagnosticRing(plugin as never);
    assert.equal(cleared.entries.length, 0);
    assert.equal((plugin.saved.get(DIAGNOSTIC_RING_FILE) as { entries: unknown[] }).entries.length, 0);
    assert.equal((await loadDiagnosticRing(plugin as never)).entries.length, 0);
});

test("12.41 诊断环：受界 ring 默认 60 条、window 错误捕获可清理", async () => {
    const plugin = makeRingPlugin();
    for (let index = 0; index < 70; index++) traceDiagnostic(plugin as never, "reader.scroll", `n=${index}`);
    await flushDiagnosticRing(plugin as never);
    const saved = plugin.saved.get(DIAGNOSTIC_RING_FILE) as { capacity: number; entries: Array<{ detail?: string }> };
    assert.equal(saved.capacity, 60);
    assert.equal(saved.entries.length, 60);
    assert.equal(saved.entries[0].detail, "n=10");
    assert.equal(saved.entries[59].detail, "n=69");

    const listeners = new Map<string, (event: any) => void>();
    const target = {
        addEventListener(type: string, listener: (event: any) => void) { listeners.set(type, listener); },
        removeEventListener(type: string) { listeners.delete(type); },
    };
    const dispose = installDiagnosticErrorCapture(plugin as never, target);
    assert.equal(listeners.size, 2);
    listeners.get("error")!({ message: "boom", error: new Error("boom Authorization: Bearer abcdef") });
    listeners.get("unhandledrejection")!({ reason: "reject token=abc123" });
    await flushDiagnosticRing(plugin as never);
    const afterErrors = await loadDiagnosticRing(plugin as never);
    const tail = afterErrors.entries.slice(-2);
    assert.deepEqual(tail.map((entry) => [entry.kind, entry.action]), [["error", "window.error"], ["error", "unhandledrejection"]]);
    assert.ok(!JSON.stringify(tail).includes("abcdef"));
    assert.ok(!JSON.stringify(tail).includes("abc123"));
    dispose();
    assert.equal(listeners.size, 0);
});

test("12.41 阅读工具栏自动收放状态机：下滚隐藏/上滑回显/顶部/停止恢复与尊重 reduced-motion/焦点", () => {
    let state = createReaderToolbarAutoHideState();
    const scroll = (scrollTop: number, overrides: Partial<Parameters<typeof updateReaderToolbarAutoHide>[0]> = {}) => {
        state = updateReaderToolbarAutoHide({ state, scrollTop, canAutoHide: true, engaged: false, reducedMotion: false, ...overrides });
        return state;
    };
    assert.equal(scroll(30).hidden, false, "未达最小隐藏距离/滚动阈值不隐藏");
    assert.equal(scroll(66).hidden, false, "顶部安全区 (<72px) 仍保持显示");
    assert.equal(scroll(67).hidden, false, "累计下滚足够但仍在顶部安全区");
    assert.equal(scroll(72).hidden, true, "下滚达到阈值且达到顶部安全高度则隐藏");
    assert.equal(scroll(120).hidden, true, "继续下滚保持隐藏");
    assert.equal(scroll(120 - READER_TOOLBAR_SHOW_AFTER_UP_PX + 1).hidden, true, "上滑不足阈值保持隐藏");
    assert.equal(scroll(108).hidden, false, "上滑达到阈值立即回显");
    assert.equal(scroll(200).hidden, true, "再次下滚可隐藏");
    assert.equal(scroll(0).hidden, false, "回到顶部立即恢复");

    const hiddenAt = (top: number) => ({ lastScrollTop: top, downTravel: 0, upTravel: 0, hidden: true });
    const probe = (overrides: Partial<Parameters<typeof updateReaderToolbarAutoHide>[0]>) =>
        updateReaderToolbarAutoHide({ state: hiddenAt(300), scrollTop: 340, canAutoHide: true, engaged: false, reducedMotion: false, ...overrides }).hidden;
    assert.equal(probe({}), true, "基线：继续下滚保持隐藏");
    assert.equal(probe({ engaged: true }), false, "焦点/悬停/菜单打开时不隐藏");
    assert.equal(probe({ reducedMotion: true }), false, "prefers-reduced-motion 禁止自动隐藏");
    assert.equal(probe({ canAutoHide: false }), false, "编辑/沉浸/搜索态不隐藏");
    assert.equal(probe({ suppress: true }), false, "程序化锚点/断点恢复滚动期间抑制隐藏");
    state = scroll(READER_TOOLBAR_MIN_HIDE_TOP_PX + READER_TOOLBAR_HIDE_AFTER_DOWN_PX);
    assert.equal(state.hidden, true);
    state = revealReaderToolbarAutoHide(state);
    assert.equal(state.hidden, false);
    assert.equal(state.downTravel, 0);
});

test("12.41 暖纸主题注册、持久化归一与取暖纸设置/外观入口", () => {
    assert.ok(READER_THEMES.includes("warm"));
    assert.equal(normalizeReaderAppearance({ theme: "warm" }).theme, "warm");
    assert.deepEqual(normalizeReaderAppearance({ theme: "unknown" }), {
        fontSize: "normal", lineHeight: "normal", width: "normal", theme: "follow",
    });
    const reader = read("src/ui/ReaderTab.svelte");
    assert.match(reader, /case "warm": return t\(i18n, "reader\.appearanceWarm"\)/);
    assert.match(reader, /<option value="warm">\{t\(i18n, "reader\.appearanceWarm"\)\}<\/option>/);
    const zh = JSON.parse(read("public/i18n/zh_CN.json"));
    const en = JSON.parse(read("public/i18n/en_US.json"));
    assert.equal(zh["reader.appearanceWarm"], "暖纸阅读");
    assert.equal(en["reader.appearanceWarm"], "Warm paper");
    const css = read("src/styles/components/reader-typography.scss");
    assert.match(css, /\.glean-reader\[data-reader-theme="warm"\]/);
    assert.match(css, /\[data-theme-mode="dark"\][\s\S]*?\.glean-reader\[data-reader-theme="warm"\]/);
    assert.doesNotMatch(css, /^body\s*\{|^:root\s*\{/m, "暖纸主题不写全局基础类");
});

test("12.41 工具栏接线与诊断环设置入口/错误捕获静态守门", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    assert.match(reader, /data-reader-toolbar-state=\{toolbarAutoHidden \? "hidden" : "visible"\}/);
    assert.match(reader, /updateReaderToolbarAutoHide\(/);
    assert.match(reader, /onfocusin=\{\(\) => \{ if \(toolbarAutoHidden\) revealReaderToolbar\(\); \}\}/);
    assert.match(reader, /revealReaderToolbar\(900\)/);
    assert.match(reader, /traceDiagnostic\(facade\.pluginInstance, "reader\.open"/);
    assert.match(reader, /traceDiagnostic\(facade\.pluginInstance, "reader\.markDone"/);
    const css = read("src/styles/components/reader-typography.scss");
    assert.match(css, /\.glean-reader\[data-reader-toolbar-state="hidden"\] \.glean-reader__toolbar/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.glean-reader__toolbar[\s\S]*?transition: none !important;/);
    const settings = read("src/ui/SettingsView.svelte");
    assert.match(settings, /exportCrashBreadcrumbs/);
    assert.match(settings, /clearCrashBreadcrumbs/);
    assert.match(settings, /settings\.crashBreadcrumbsTitle/);
    const index = read("src/index.ts");
    assert.match(index, /installDiagnosticErrorCapture\(this\)/);
    assert.match(index, /traceDiagnostic\(this, "plugin\.load"/);
    const store = read("src/services/index-store.ts");
    assert.match(store, /const indexContentFingerprint = \(index: GleanIndex\): string => `\$\{JSON\.stringify\(index\.clips\)\}\|\$\{JSON\.stringify\(index\.candidates\)\}`/);
    assert.match(index, /installDiagnosticSaveHook\(\)/);
    assert.match(index, /traceDiagnostic\(this, "index\.save"/);
});
