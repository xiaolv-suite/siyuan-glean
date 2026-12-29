import test, { mock } from "node:test";
import assert from "node:assert/strict";
import {
    getSmallStateBytes,
    readLargeCache,
    readSmallState,
    resetBrowserCacheMemoryForTests,
    writeLargeCache,
    writeSmallState,
    setBrowserCacheFaultsForTests,
} from "../src/services/browser-cache.ts";
import {
    clearDiagnosticRing,
    flushDiagnosticRing,
    loadDiagnosticRing,
    traceDiagnostic,
} from "../src/services/diagnostic-ring.ts";
import { discardImportProgress, readImportProgress, saveImportProgress } from "../src/services/import-progress.ts";
import { IMPORT_PROGRESS_FILE } from "../src/domain/import-progress.ts";

function makePlugin() {
    const calls = { load: 0, save: 0, remove: 0 };
    const plugin = {
        name: "siyuan-glean",
        calls,
        async loadData() { calls.load += 1; return null; },
        async saveData() { calls.save += 1; return { code: 0 }; },
        async removeData() { calls.remove += 1; return { code: 0 }; },
    };
    return plugin;
}

function makeProgress(rows = 1) {
    const now = new Date();
    return {
        version: 1,
        taskId: "20261229130000-task001",
        fingerprint: "a".repeat(64),
        format: "pocket-csv",
        notebookId: "20261229130000-box0001",
        folder: "/导入",
        state: "paused",
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        rows: Array.from({ length: rows }, (_, index) => ({
            key: index.toString(16).padStart(64, "0"),
            hpath: `/导入/长标题${String(index).padStart(4, "0")}-${"文".repeat(60)}`,
            state: "pending",
            docId: "",
            reason: "",
        })),
    };
}

test("T-W1-12 glean: 小状态 localStorage ≤50KB 总上限 + LRU 淘汰 + try/catch 降级", () => {
    resetBrowserCacheMemoryForTests();
    const plugin = makePlugin();
    // 模拟真实 localStorage（容量以字节计，超限抛 QuotaExceededError）
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const store = new Map();
    const mockLStorage = {
        get length() { return store.size; },
        key(i) { return [...store.keys()][i] ?? null; },
        getItem(k) { return store.has(k) ? store.get(k) : null; },
        setItem(k, v) {
            const next = new Map(store);
            next.set(String(k), String(v));
            const total = [...next.entries()].reduce((sum, [kk, vv]) => sum + kk.length + vv.length, 0);
            if (total > 51_000) throw new Error("QuotaExceededError");
            store.clear();
            for (const [kk, vv] of next) store.set(kk, vv);
        },
        removeItem(k) { store.delete(k); },
    };
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: mockLStorage });
    try {
        assert.equal(writeSmallState(plugin, "a", "a".repeat(18_000)), true);
        assert.equal(writeSmallState(plugin, "b", "b".repeat(18_000)), true);
        assert.equal(writeSmallState(plugin, "c", "c".repeat(18_000)), true);
        const bytes = getSmallStateBytes(plugin);
        assert.ok(bytes <= 50 * 1024, `total bytes ${bytes} must be <= 50KB`);
        assert.equal(readSmallState(plugin, "a"), null, "oldest key evicted by LRU");
        assert.equal(readSmallState(plugin, "b"), "b".repeat(18_000));
        assert.equal(readSmallState(plugin, "c"), "c".repeat(18_000));
        assert.equal(writeSmallState(plugin, "too-big", "x".repeat(50 * 1024)), false, "oversized value rejected without throwing");
        // setItem 抛错时降级返回 false，不抛异常
        mockLStorage.setItem = () => { throw new Error("quota"); };
        assert.equal(writeSmallState(plugin, "d", "d"), false);
        assert.equal(readSmallState(plugin, "b"), "b".repeat(18_000));
    } finally {
        if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
        else delete globalThis.localStorage;
    }
});

test("T-W1-12 glean: 大缓存 LRU 淘汰最旧键，诊断环/临时进度不写 petal 同步盘", async () => {
    resetBrowserCacheMemoryForTests();
    const plugin = makePlugin();
    for (const [k, v] of [["k1", 1], ["k2", 2], ["k3", 3]]) {
        assert.equal(await writeLargeCache(plugin, k, v, { maxEntries: 2, maxBytes: 1024 }), true);
    }
    assert.equal(await readLargeCache(plugin, "k1"), null, "oldest large-cache entry evicted by LRU");
    assert.equal(await readLargeCache(plugin, "k2"), 2);
    assert.equal(await readLargeCache(plugin, "k3"), 3);

    // 诊断环：普通动作 60s 静置 + 连续错误场景，均零 saveData/loadData 同步盘写读
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
        traceDiagnostic(plugin, "reader.open", "docId=doc-1");
        traceDiagnostic(plugin, "reader.scroll", "n=1");
        mock.timers.tick(60_000);
        await Promise.resolve();
        for (let i = 0; i < 25; i++) traceDiagnostic(plugin, "window.error", `boom ${i}`, "error");
        assert.equal(await flushDiagnosticRing(plugin), true);
        assert.equal(plugin.calls.load, 0, "diagnostic ring must not read petal sync dir");
        assert.equal(plugin.calls.save, 0, "diagnostic ring must not write petal sync dir");
        const ring = await loadDiagnosticRing(plugin);
        assert.ok(ring.entries.length >= 25);
        assert.ok(ring.entries.every((e) => e.kind === "error" || e.action.startsWith("reader.")));
        assert.equal(readSmallState(plugin, "diagnostic-ring"), null, "log ring is not stored in localStorage");
        const cleared = await clearDiagnosticRing(plugin);
        assert.equal(cleared.entries.length, 0);
        assert.equal((await loadDiagnosticRing(plugin)).entries.length, 0);
        assert.equal(plugin.calls.save, 0);
    } finally {
        mock.timers.reset();
    }

    // 临时进度：小进度走 localStorage；大进度（>48KB）落 IDB/内存大缓存，总小状态仍 ≤50KB
    const small = makeProgress(1);
    await saveImportProgress(plugin, small, null);
    assert.equal(plugin.calls.save, 0, "import progress must not write petal sync dir");
    assert.ok(readSmallState(plugin, IMPORT_PROGRESS_FILE), "small progress stored in localStorage small-state");
    assert.ok(getSmallStateBytes(plugin) <= 50 * 1024);

    const large = { ...makeProgress(600) };
    await saveImportProgress(plugin, large, small);
    assert.equal(plugin.calls.save, 0, "large progress must not write petal sync dir");
    assert.equal(readSmallState(plugin, IMPORT_PROGRESS_FILE), null, "large progress moved out of localStorage");
    assert.ok(getSmallStateBytes(plugin) <= 50 * 1024);
    const loaded = await readImportProgress(plugin);
    assert.equal(loaded.rows.length, 600);
    assert.equal(plugin.calls.load, 0);
    await discardImportProgress(plugin, large.taskId, true);
    assert.equal(await readImportProgress(plugin), null);
    assert.equal(plugin.calls.save, 0);

    // 故障注入：缓存写失败时 saveImportProgress 显式报 save，不静默成功
    setBrowserCacheFaultsForTests(plugin, { write: (key) => key === IMPORT_PROGRESS_FILE });
    await assert.rejects(saveImportProgress(plugin, small, null), { reason: "save" });
    assert.equal(plugin.calls.save, 0);
    setBrowserCacheFaultsForTests(plugin, null);
});
