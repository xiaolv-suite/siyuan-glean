import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-schema-compat:siyuan", shortCircuit: true };
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-schema-compat:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = async () => ({ code: 0, data: null }); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { DEFAULT_SETTINGS, SETTINGS_QUARANTINE_FILE, loadSettings, normalizeSettings } =
    await import("../src/services/settings.ts");
const { parseBackup } = await import("../src/domain/backup.ts");
const { parseMigrateProgress } = await import("../src/services/migrate-service.ts");
const {
    INDEX_QUARANTINE_FILE,
    confirmIndexRebuilt,
    emptyIndex,
    isIndexCorrupted,
    loadIndex,
} = await import("../src/services/index-store.ts");

const fixture = (name: string): unknown => JSON.parse(
    readFileSync(resolve(import.meta.dirname, "fixtures/schema-history", name), "utf8"),
);

function memoryPlugin(seed: Record<string, unknown> = {}) {
    const files = new Map<string, unknown>(Object.entries(seed));
    return {
        files,
        name: "siyuan-glean",
        async loadData(name: string) { return structuredClone(files.get(name) ?? null); },
        async saveData(name: string, value: unknown) { files.set(name, structuredClone(value)); },
        async removeData(name: string) { files.delete(name); },
    };
}

test("settings 兼容读：真实历史 v1 快照（旧 enrichOnCapture / 无 reader）与当前 v1 均可读并归一", async () => {
    const legacy = fixture("settings.v1-legacy.json") as Record<string, unknown>;
    const legacyPlugin = memoryPlugin({ "settings.json": legacy });
    const loadedLegacy = await loadSettings(legacyPlugin as never);
    assert.equal(loadedLegacy.version, 1);
    assert.equal(loadedLegacy.ai.enrichMode, "auto", "旧布尔 enrichOnCapture=true 必须归一为 auto");
    assert.deepEqual(loadedLegacy.anchorNotebooks, ["20261201000000-nb00001"]);
    assert.equal(loadedLegacy.reader.nativeTab, false);
    assert.equal(legacyPlugin.files.has(SETTINGS_QUARANTINE_FILE), false);

    const current = fixture("settings.v1-current.json") as Record<string, unknown>;
    const currentPlugin = memoryPlugin({ "settings.json": current });
    const loadedCurrent = await loadSettings(currentPlugin as never);
    assert.deepEqual(loadedCurrent, normalizeSettings(current));
    assert.equal(loadedCurrent.ai.enrichMode, "manual");
    assert.equal(loadedCurrent.rootPath, "/04-小驴拾遗");
    assert.equal(currentPlugin.files.has(SETTINGS_QUARANTINE_FILE), false);
});

test("settings 兼容读：未知/未来版本 fail-closed 并隔离原文（严格模式抛错）", async () => {
    const current = fixture("settings.v1-current.json") as Record<string, unknown>;
    for (const bad of [{ ...current, version: 2 }, { ...current, version: 99 }, { ...current, version: "1" }, { ai: {} }]) {
        const plugin = memoryPlugin({ "settings.json": bad });
        const loaded = await loadSettings(plugin as never);
        assert.deepEqual(loaded, DEFAULT_SETTINGS, "未知/未来版本必须 fail-closed 回退默认值");
        const quarantined = plugin.files.get(SETTINGS_QUARANTINE_FILE);
        assert.equal(typeof quarantined, "string", "原文必须隔离到 settings.quarantine.json");
        assert.deepEqual(JSON.parse(quarantined as string), bad);
        assert.deepEqual(plugin.files.get("settings.json"), bad, "隔离不得覆盖原设置文件");

        const strictPlugin = memoryPlugin({ "settings.json": bad });
        await assert.rejects(() => loadSettings(strictPlugin as never, { strict: true }), /settings boundary rejected/);
    }
});

test("migrate-progress 兼容读：真实 v1 快照迁移到 v2，v2 快照直读；未来版本 fail-closed", () => {
    const v1 = fixture("migrate-progress.v1.json");
    const migrated = parseMigrateProgress(v1);
    assert.equal(migrated.version, 2);
    assert.equal(migrated.rows.length, 2);
    assert.equal(migrated.rows[0].state, "ok");
    assert.equal(migrated.rows[1].state, "manual", "v1 人工 resolution 决策不得静默重放");
    assert.equal(migrated.rows[1].conflictDocId, "20261013000002-ddddddd");
    assert.equal(migrated.cursor, 1);
    assert.equal(migrated.finished, false);

    const v2 = fixture("migrate-progress.v2.json");
    assert.deepEqual(parseMigrateProgress(v2), v2);

    for (const bad of [
        { ...(v2 as Record<string, unknown>), version: 3 },
        { ...(v2 as Record<string, unknown>), version: 0 },
        { ...(v2 as Record<string, unknown>), version: "2" },
    ]) {
        assert.throws(() => parseMigrateProgress(bad), { reason: "invalid" });
    }
});

test("backup 兼容读：真实 v1 快照可解析；未知/未来版本 fail-closed", () => {
    const v1 = fixture("backup.v1.json") as Record<string, unknown>;
    const parsed = parseBackup(JSON.stringify(v1));
    assert.equal(parsed.version, 1);
    assert.equal(parsed.documents.length, 1);
    assert.equal(parsed.documents[0].attrs["custom-clip-status"], "later");
    assert.deepEqual(parsed.settings, v1.settings);

    for (const bad of [{ ...v1, version: 2 }, { ...v1, version: 0 }, { ...v1, version: "1" }]) {
        assert.throws(() => parseBackup(JSON.stringify(bad)), /Unsupported backup format or version/);
    }
    // 更早的发布前草稿格式（app 字段 + clips）不属于当前 format，必须 fail-closed。
    assert.throws(
        () => parseBackup(JSON.stringify({ version: 1, app: "siyuan-glean", exportedAt: "2026-10-01T00:00:00.000Z", settings: {}, index: {}, uiPrefs: {}, clips: [] })),
        /Invalid backup structure|Unsupported backup format or version/,
    );
});

test("index 兼容读：真实 v1 快照可读；旧无 version 索引按 v0 迁移；未来/未知版本 fail-closed 并隔离", async () => {
    try {
        const v1 = fixture("index.v1.json");
        const plugin = memoryPlugin({ "glean-index.json": v1 });
        const index = await loadIndex(plugin as never);
        assert.equal(index.version, 1);
        assert.equal(index.clips["20261004120000-aaaaaaa"].title, "备份文章");
        assert.equal(index.clips["20261004120000-aaaaaaa"].favorite, true);
        assert.equal(index.candidates["20261004130000-bbbbbbb"].title, "候选文章");
        assert.equal(plugin.files.has(INDEX_QUARANTINE_FILE), false);

        const legacyNoVersion = {
            clips: { ghost: { id: "ghost", status: "done", title: "旧索引" } },
            candidates: {},
        };
        const legacyPlugin = memoryPlugin({ "glean-index.json": legacyNoVersion });
        const migrated = await loadIndex(legacyPlugin as never);
        assert.equal(migrated.version, 1);
        assert.equal(migrated.clips.ghost.title, "旧索引");
        assert.equal(legacyPlugin.files.has(INDEX_QUARANTINE_FILE), false);

        for (const badVersion of [2, 99, "1"]) {
            confirmIndexRebuilt();
            const bad = { ...(v1 as Record<string, unknown>), version: badVersion };
            const badPlugin = memoryPlugin({ "glean-index.json": bad });
            const empty = await loadIndex(badPlugin as never);
            assert.deepEqual(empty, emptyIndex(), "未知/未来版本不得按当前 schema 读取");
            assert.equal(isIndexCorrupted(), true, "未知版本必须标记索引损坏并触发 fail-closed");
            const quarantined = badPlugin.files.get(INDEX_QUARANTINE_FILE);
            assert.equal(typeof quarantined, "string");
            assert.deepEqual(JSON.parse(quarantined as string), { ...bad, version: badVersion });
            assert.deepEqual(badPlugin.files.get("glean-index.json"), bad, "隔离不得覆盖原索引文件");

            confirmIndexRebuilt();
            const strictPlugin = memoryPlugin({ "glean-index.json": bad });
            await assert.rejects(() => loadIndex(strictPlugin as never, { strict: true }), /index boundary rejected/);
        }
    } finally {
        confirmIndexRebuilt();
    }
});
