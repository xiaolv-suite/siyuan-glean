import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), "utf8");

test("W1-1243 阅读/编辑切换：防重入锁、取消令牌与 diagnostic-ring 记录已接线", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    assert.match(reader, /let modeSwitchBusy = false;/);
    assert.match(reader, /let modeSwitchSeq = 0;/);
    assert.match(reader, /async function setMode\(next: "read" \| "edit"\): Promise<boolean>/);
    assert.match(reader, /if \(modeSwitchBusy\)[\s\S]{0,180}status=busy-cancel/);
    assert.match(reader, /token !== modeSwitchSeq \|\| !mounted \|\| docId !== switchDocId \|\| sessionGeneration !== generation/);
    assert.match(reader, /reader\.modeSwitch/);
    assert.match(reader, /onModeSwitch=\{\(event\) => traceDiagnostic\(facade\.pluginInstance, "reader\.modeSwitch"/);
    assert.match(reader, /waitForWysiwygReady\(protyleHost, 1800\);\n\s*if \(!mounted \|\| docId !== requestDocId \|\| sessionGeneration !== requestGeneration\)/);

    const host = read("src/ui/ProtyleHost.svelte");
    assert.match(host, /onModeSwitch\?: \(event: ModeSwitchEvent\) => void;/);
    assert.match(host, /onModeSwitch: \(event\) => onModeSwitch\?\.\(event\)/);
});

test("W1-1243 抓取兜底：收录弹窗支持粘贴全文，留空仍保存书签桩", () => {
    const clipStore = read("src/services/clip-store.ts");
    assert.match(clipStore, /export async function captureUrlToTriage\([\s\S]{0,220}pastedMarkdown\?: string/);
    assert.match(clipStore, /const pasted = typeof pastedMarkdown === "string" \? pastedMarkdown\.trim\(\) : "";/);
    assert.match(clipStore, /const contentType = pasted \? "fulltext" : "link";/);
    const dock = read("src/ui/DockPanel.svelte");
    assert.match(dock, /let capturePasteInput = \$state\(""\)/);
    assert.match(dock, /captureUrlToTriage\(facade\.pluginInstance, facade\.settings, url, captureTitleInput\.trim\(\), capturePasteInput\)/);
    assert.match(dock, /bind:value=\{capturePasteInput\}/);
    assert.match(dock, /exportPendingReviewMarkdown/);
    assert.match(dock, /retryAllPendingReviewClips/);

    const zh = JSON.parse(read("public/i18n/zh_CN.json"));
    const en = JSON.parse(read("public/i18n/en_US.json"));
    for (const key of [
        "capture.pastePlaceholder",
        "capture.pasteHint",
        "clip.pendingReviewRetryAll",
        "clip.pendingReviewExport",
        "clip.pendingReviewExported",
        "clip.pendingReviewAllRetried",
    ]) {
        assert.ok(typeof zh[key] === "string" && zh[key].length > 0, `zh_CN 缺少 ${key}`);
        assert.ok(typeof en[key] === "string" && en[key].length > 0, `en_US 缺少 ${key}`);
    }
});
