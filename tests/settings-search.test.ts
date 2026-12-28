/** 设置搜索（T-2713 快赢切片）纯逻辑与文案/模板接线守门。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
    SETTINGS_SEARCH_ENTRIES,
    normalizeSettingsSearchText,
    searchSettings,
} from "../src/domain/settings-search.ts";

const root = resolve(import.meta.dirname, "..");
const zh = JSON.parse(readFileSync(resolve(root, "public/i18n/zh_CN.json"), "utf8")) as Record<string, string>;
const en = JSON.parse(readFileSync(resolve(root, "public/i18n/en_US.json"), "utf8")) as Record<string, string>;
const zhLookup = (key: string) => zh[key] ?? key;
const enLookup = (key: string) => en[key] ?? key;
const settingsView = readFileSync(resolve(root, "src/ui/SettingsView.svelte"), "utf8");

test("设置搜索归一化：NFKC / 大小写 / 空白折叠", () => {
    assert.equal(normalizeSettingsSearchText("  ＡＩ　  Daily   Note "), "ai daily note");
    assert.equal(normalizeSettingsSearchText(""), "");
    assert.equal(normalizeSettingsSearchText(null as unknown as string), "");
});

test("设置搜索空查询返回空结果且不修改目录", () => {
    const before = JSON.stringify(SETTINGS_SEARCH_ENTRIES);
    assert.deepEqual(searchSettings(zhLookup, ""), []);
    assert.deepEqual(searchSettings(zhLookup, "   \t "), []);
    assert.equal(JSON.stringify(SETTINGS_SEARCH_ENTRIES), before);
});

test("设置搜索目录完整：ID 唯一、区段合法、双方言键全部存在、模板目标一一对应", () => {
    const ids = new Set<string>();
    const sections = new Set(["workspace", "resurface", "reading", "ai", "aiChannel", "integration", "data", "maintenance"]);
    for (const entry of SETTINGS_SEARCH_ENTRIES) {
        assert.equal(ids.has(entry.id), false, `duplicate entry id: ${entry.id}`);
        ids.add(entry.id);
        assert.ok(sections.has(entry.section), `${entry.id} invalid section ${entry.section}`);
        for (const key of [entry.titleKey, ...(entry.descKey ? [entry.descKey] : []), ...(entry.extraKeys ?? [])]) {
            assert.equal(typeof zh[key], "string", `zh_CN missing ${key} (${entry.id})`);
            assert.ok(zh[key].length > 0, `zh_CN empty ${key}`);
            assert.equal(typeof en[key], "string", `en_US missing ${key} (${entry.id})`);
            assert.ok(en[key].length > 0, `en_US empty ${key}`);
        }
        if (entry.fallbackId) assert.ok(ids.has(entry.fallbackId) || SETTINGS_SEARCH_ENTRIES.some((item) => item.id === entry.fallbackId), `${entry.id} fallbackId must reference a catalog entry`);
    }
    const templateIds = [...settingsView.matchAll(/<[^>]*\bdata-settings-search-id="([^"]+)"/g)].map((match) => match[1]);
    for (const id of ids) assert.ok(templateIds.includes(id), `SettingsView missing data-settings-search-id="${id}"`);
    for (const id of new Set(templateIds)) assert.ok(ids.has(id), `SettingsView has orphan data-settings-search-id="${id}"`);
    // 分段/标签双行共用同一目标 ID；选中日目标必须落在对应模板 attrs 内
    for (const duplicate of ["anchorNotebooks", "aiEnrichMode", "aiChannel"]) {
        assert.ok(templateIds.filter((id) => id === duplicate).length >= 2, `${duplicate} should mark both label and control rows`);
    }
});

test("中文搜索：标题精确优先、描述/别名命中、多关键词 AND", () => {
    const byTitle = searchSettings(zhLookup, "每日 AI 调用上限");
    assert.equal(byTitle[0]?.entry.id, "aiDailyCap");
    assert.equal(byTitle[0]?.title, zh["settings.aiDailyCap"]);

    const log = searchSettings(zhLookup, "AI 日志");
    assert.equal(log[0]?.entry.id, "aiLog");

    const snapshot = searchSettings(zhLookup, "快照");
    assert.ok(snapshot.some((hit) => hit.entry.id === "snapshotOnCapture"));

    const multi = searchSettings(zhLookup, "AI 上限");
    assert.equal(multi[0]?.entry.id, "aiDailyCap");

    const custom = searchSettings(zhLookup, "模型名");
    assert.equal(custom[0]?.entry.id, "customModel");
    assert.equal(custom[0]?.entry.fallbackId, "aiChannel");

    assert.deepEqual(searchSettings(zhLookup, "zzzz-not-found"), []);
});

test("英文/技术别名与全角大小写搜索", () => {
    assert.equal(searchSettings(enLookup, "csv")[0]?.entry.id, "exportLibraryCsv");
    assert.equal(searchSettings(enLookup, "custom model")[0]?.entry.id, "customModel");
    assert.equal(searchSettings(enLookup, "daily note")[0]?.entry.id, "dailyNoteEnabled");
    assert.equal(searchSettings(enLookup, "snapshot")[0]?.entry.id, "snapshotOnCapture");
    assert.equal(searchSettings(zhLookup, "ＡＩ　日志")[0]?.entry.id, "aiLog");
    assert.equal(searchSettings(enLookup, "ＡＩ　ＬＯＧ")[0]?.entry.id, "aiLog");
    assert.ok(searchSettings(enLookup, "vault backup").some((hit) => hit.entry.id === "vault"));
});

test("设置搜索 UI 接线：只读、键盘/Esc、清除与可访问名称", () => {
    assert.match(settingsView, /type="search"/);
    assert.match(settingsView, /bind:value=\{searchQuery\}/);
    assert.match(settingsView, /aria-keyshortcuts="Control\+K Meta\+K \/"/);
    assert.match(settingsView, /onkeydown=\{handleSearchKeydown\}/);
    assert.match(settingsView, /oninput=\{handleSearchInput\}/);
    assert.match(settingsView, /aria-label=\{t\(i18n, "settings\.searchAria"\)\}/);
    assert.match(settingsView, /aria-label=\{t\(i18n, "settings\.searchClear"\)\}/);
    assert.match(settingsView, /role="status" aria-live="polite"/);
    assert.match(settingsView, /data-settings-search-result=\{result\.entry\.id\}/);
    assert.match(settingsView, /onclick=\{\(\) => void openSearchResult\(result\)\}/);
    assert.match(settingsView, /settings\.searchNoResults/);
    assert.match(settingsView, /if \(\(event\.ctrlKey \|\| event\.metaKey\) && !event\.altKey && event\.key\.toLowerCase\(\) === "k"\)/);
    assert.match(settingsView, /event\.key === "\/" && !typingInField/);
    assert.doesNotMatch(settingsView, /innerHTML\s*=\s*[^;]*searchQuery/);
    for (const key of ["settings.searchTitle", "settings.searchDesc", "settings.searchPlaceholder", "settings.searchAria", "settings.searchShortcutHint", "settings.searchClear", "settings.searchResultsLabel", "settings.searchResultsCount", "settings.searchNoResults", "settings.searchNoResultsHint"]) {
        assert.equal(typeof zh[key], "string", `zh_CN missing ${key}`);
        assert.equal(typeof en[key], "string", `en_US missing ${key}`);
        assert.ok(zh[key].length > 0 && en[key].length > 0, `${key} must be non-empty`);
    }
});
