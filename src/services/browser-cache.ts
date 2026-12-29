/**
 * 插件独立浏览器本地缓存（T-W1-12 同步降频止血）：
 * - 小状态：localStorage，按插件前缀命名，插件总占用硬上限 50 KB（LRU 淘汰 + 全部 try/catch 降级）；
 * - 大缓存/日志环：独立 IndexedDB 数据库 `siyuan-glean-cache`（key -> {value, updatedAt}）LRU；
 *   无 IndexedDB / 测试环境退化到按插件实例隔离的内存 LRU，绝不写回思源 petal/ 同步目录。
 */

export const SMALL_STATE_BUDGET_BYTES = 50 * 1024;
export const LARGE_CACHE_MAX_ENTRIES = 16;
export const LARGE_CACHE_MAX_BYTES = 16 * 1024 * 1024;
const SMALL_KEY_PREFIX = "siyuan-glean:small:";
const IDB_NAME = "siyuan-glean-cache";
const IDB_STORE = "kv";
const IDB_VERSION = 1;

type CachePlugin = object | null | undefined;
interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
    key(index: number): string | null;
    readonly length: number;
}
interface LargeRecord {
    key: string;
    value: unknown;
    updatedAt: number;
    size: number;
}
interface MemoryBucket {
    small: Map<string, { raw: string; ts: number }>;
    large: Map<string, { value: unknown; ts: number; size: number }>;
}

function encoderBytes(text: string): number {
    try {
        if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text).length;
    } catch { /* ignore */ }
    return text.length * 2;
}

function scopeOf(plugin: CachePlugin): string {
    const name = (plugin as { name?: unknown } | null | undefined)?.name;
    return typeof name === "string" && name.trim() ? name.trim().replace(/[^a-zA-Z0-9._-]/g, "_") : "siyuan-glean";
}

function memoryKey(plugin: CachePlugin): object {
    return plugin && (typeof plugin === "object" || typeof plugin === "function") ? plugin : globalThis;
}

function memoryBucket(plugin: CachePlugin): MemoryBucket {
    const host = globalThis as unknown as { __gleanBrowserCacheMemory?: WeakMap<object, MemoryBucket> };
    host.__gleanBrowserCacheMemory ??= new WeakMap();
    const key = memoryKey(plugin);
    let bucket = host.__gleanBrowserCacheMemory.get(key);
    if (!bucket) {
        bucket = { small: new Map(), large: new Map() };
        host.__gleanBrowserCacheMemory.set(key, bucket);
    }
    return bucket;
}

function safeLocalStorage(): StorageLike | null {
    try {
        const candidate = (globalThis as unknown as { localStorage?: StorageLike }).localStorage;
        if (
            candidate
            && typeof candidate.getItem === "function"
            && typeof candidate.setItem === "function"
            && typeof candidate.removeItem === "function"
            && typeof candidate.key === "function"
            && typeof candidate.length === "number"
        ) {
            // 触发一次读探测：Node 实验性全局在无存储文件时会抛错，提前转为内存降级。
            candidate.getItem(SMALL_KEY_PREFIX + "__probe__");
            return candidate;
        }
    } catch { /* fall through */ }
    return null;
}

function lsKey(plugin: CachePlugin, key: string): string {
    return `${SMALL_KEY_PREFIX}${scopeOf(plugin)}:${key}`;
}

/**
 * 读取 localStorage 小状态；缺失返回 null，损坏 JSON 向上抛错（由调用方决定 fail-closed）。
 */
export function readSmallState<T = unknown>(plugin: CachePlugin, key: string): T | null {
    const storage = safeLocalStorage();
    if (!storage) {
        const rec = memoryBucket(plugin).small.get(key);
        if (!rec) return null;
        return (JSON.parse(rec.raw) as { v: T }).v;
    }
    try {
        const raw = storage.getItem(lsKey(plugin, key));
        if (raw === null) return null;
        return (JSON.parse(raw) as { v: T }).v;
    } catch (err) {
        if (err instanceof SyntaxError) throw err;
        return null;
    }
}

function evictSmallEntries(entries: Array<{ fullKey: string; raw: string; ts: number; bytes: number }>, budget: number, incomingBytes: number): string[] {
    const toRemove: string[] = [];
    let total = entries.reduce((sum, item) => sum + item.bytes, 0);
    const oldestFirst = [...entries].sort((a, b) => a.ts - b.ts);
    for (const item of oldestFirst) {
        if (total + incomingBytes <= budget) break;
        toRemove.push(item.fullKey);
        total -= item.bytes;
    }
    return toRemove;
}

/** 写入 localStorage 小状态；空间不足/不可用返回 false（调用方降级 IndexedDB），绝不抛出。 */
export function writeSmallState(plugin: CachePlugin, key: string, value: unknown): boolean {
    const raw = JSON.stringify({ v: value, ts: Date.now() });
    const fullKey = lsKey(plugin, key);
    const incomingBytes = encoderBytes(fullKey) + encoderBytes(raw);
    if (incomingBytes > SMALL_STATE_BUDGET_BYTES) return false;
    const storage = safeLocalStorage();
    if (!storage) {
        const bucket = memoryBucket(plugin).small;
        const entries = [...bucket.entries()].map(([k, v]) => ({ fullKey: k, raw: v.raw, ts: v.ts, bytes: encoderBytes(lsKey(plugin, k)) + encoderBytes(v.raw) }))
            .filter((item) => item.fullKey !== key);
        const evict = evictSmallEntries(entries, SMALL_STATE_BUDGET_BYTES, incomingBytes);
        for (const k of evict) bucket.delete(k);
        bucket.set(key, { raw, ts: Date.now() });
        return true;
    }
    try {
        const prefix = `${SMALL_KEY_PREFIX}${scopeOf(plugin)}:`;
        const entries: Array<{ fullKey: string; raw: string; ts: number; bytes: number }> = [];
        for (let i = 0; i < storage.length; i++) {
            const k = storage.key(i);
            if (!k || !k.startsWith(prefix) || k === fullKey) continue;
            const existing = storage.getItem(k);
            if (existing === null) continue;
            let ts = 0;
            try { ts = Number((JSON.parse(existing) as { ts?: number }).ts) || 0; } catch { ts = 0; }
            entries.push({ fullKey: k, raw: existing, ts, bytes: encoderBytes(k) + encoderBytes(existing) });
        }
        for (const k of evictSmallEntries(entries, SMALL_STATE_BUDGET_BYTES, incomingBytes)) {
            storage.removeItem(k);
        }
        storage.setItem(fullKey, raw);
        return true;
    } catch {
        return false;
    }
}

export function deleteSmallState(plugin: CachePlugin, key: string): void {
    const storage = safeLocalStorage();
    if (!storage) {
        memoryBucket(plugin).small.delete(key);
        return;
    }
    try { storage.removeItem(lsKey(plugin, key)); } catch { /* best effort */ }
}

/** localStorage 中本插件小状态实际占用字节（仅本模块前缀键），测试/诊断用。 */
export function getSmallStateBytes(plugin: CachePlugin): number {
    const storage = safeLocalStorage();
    if (!storage) {
        return [...memoryBucket(plugin).small.entries()]
            .reduce((sum, [k, v]) => sum + encoderBytes(lsKey(plugin, k)) + encoderBytes(v.raw), 0);
    }
    try {
        const prefix = `${SMALL_KEY_PREFIX}${scopeOf(plugin)}:`;
        let total = 0;
        for (let i = 0; i < storage.length; i++) {
            const k = storage.key(i);
            if (!k || !k.startsWith(prefix)) continue;
            const raw = storage.getItem(k);
            if (raw !== null) total += encoderBytes(k) + encoderBytes(raw);
        }
        return total;
    } catch {
        return 0;
    }
}

// ---------- 测试故障注入钩子（生产不设置时零开销；供单测精准模拟读写失败） ----------

export interface BrowserCacheTestFaults {
    read?: (key: string) => boolean;
    write?: (key: string) => boolean;
}
const testFaults = new WeakMap<object, BrowserCacheTestFaults>();

export function setBrowserCacheFaultsForTests(plugin: CachePlugin, faults: BrowserCacheTestFaults | null): void {
    const key = plugin as object | null | undefined;
    if (!key || (typeof key !== "object" && typeof key !== "function")) return;
    if (faults) testFaults.set(key, faults);
    else testFaults.delete(key);
}

export function consumeBrowserCacheFault(plugin: CachePlugin, operation: "read" | "write", key: string): boolean {
    const target = plugin as object | null | undefined;
    if (!target || (typeof target !== "object" && typeof target !== "function")) return false;
    try { return Boolean(testFaults.get(target)?.[operation]?.(key)); } catch { return false; }
}

// ---------- IndexedDB LRU ----------

let dbPromise: Promise<IDBDatabase | null> | null = null;

function idbFactory(): IDBFactory | null {
    try {
        const factory = (globalThis as unknown as { indexedDB?: IDBFactory }).indexedDB;
        return factory && typeof factory.open === "function" ? factory : null;
    } catch {
        return null;
    }
}

function openCacheDb(): Promise<IDBDatabase | null> {
    if (dbPromise) return dbPromise;
    const factory = idbFactory();
    if (!factory) {
        dbPromise = Promise.resolve(null);
        return dbPromise;
    }
    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
        let settled = false;
        const finish = (db: IDBDatabase | null) => {
            if (settled) return;
            settled = true;
            resolve(db);
        };
        try {
            const req = factory.open(IDB_NAME, IDB_VERSION);
            req.onupgradeneeded = () => {
                try {
                    const db = req.result;
                    if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: "key" });
                } catch { /* fall through to onerror */ }
            };
            req.onsuccess = () => finish(req.result);
            req.onerror = () => finish(null);
            req.onblocked = () => finish(null);
        } catch {
            finish(null);
        }
    });
    return dbPromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("indexeddb request failed"));
    });
}

function txDone(tx: IDBTransaction): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("indexeddb transaction failed"));
        tx.onabort = () => reject(tx.error ?? new Error("indexeddb transaction aborted"));
    });
}

async function idbGet(db: IDBDatabase, key: string): Promise<LargeRecord | null> {
    const tx = db.transaction(IDB_STORE, "readonly");
    const rec = await requestResult(tx.objectStore(IDB_STORE).get(key) as IDBRequest<LargeRecord | undefined>);
    return rec ?? null;
}

async function idbAll(db: IDBDatabase): Promise<LargeRecord[]> {
    const tx = db.transaction(IDB_STORE, "readonly");
    const rows = await requestResult(tx.objectStore(IDB_STORE).getAll() as IDBRequest<LargeRecord[]>);
    return Array.isArray(rows) ? rows : [];
}

function memReadLarge(plugin: CachePlugin, key: string): unknown {
    const bucket = memoryBucket(plugin).large;
    const rec = bucket.get(key);
    if (!rec) return null;
    rec.ts = Date.now();
    return rec.value;
}

function memWriteLarge(plugin: CachePlugin, key: string, value: unknown, size: number, maxEntries: number, maxBytes: number): void {
    const bucket = memoryBucket(plugin).large;
    bucket.set(key, { value, ts: Date.now(), size });
    const entries = [...bucket.entries()].sort((a, b) => a[1].ts - b[1].ts);
    let total = entries.reduce((sum, [, rec]) => sum + rec.size, 0);
    let remaining = entries.length;
    for (const [k, rec] of entries) {
        if (remaining <= maxEntries && total <= maxBytes) break;
        if (k === key) continue;
        bucket.delete(k);
        total -= rec.size;
        remaining -= 1;
    }
}

/** 读取大缓存（IndexedDB LRU；不可用/失败时读取内存 LRU 兜底）。 */
export async function readLargeCache<T = unknown>(plugin: CachePlugin, key: string): Promise<T | null> {
    try {
        const db = await openCacheDb();
        if (db) {
            const rec = await idbGet(db, key);
            if (rec) {
                // LRU 触达：更新 updatedAt（尽力而为，不阻断读取）
                try {
                    const tx = db.transaction(IDB_STORE, "readwrite");
                    tx.objectStore(IDB_STORE).put({ ...rec, updatedAt: Date.now() });
                    await txDone(tx);
                } catch (touchErr) {
                    console.debug("[glean-cache] IndexedDB LRU touch failed", touchErr);
                }
                return rec.value as T;
            }
        }
    } catch (readErr) {
        console.debug("[glean-cache] IndexedDB read failed; fallback to memory", readErr);
    }
    const mem = memReadLarge(plugin, key);
    return mem === null || mem === undefined ? null : (mem as T);
}

/** 写入大缓存（IndexedDB LRU；失败/不可用时内存 LRU 兜底）。 */
export async function writeLargeCache(
    plugin: CachePlugin,
    key: string,
    value: unknown,
    options: { maxEntries?: number; maxBytes?: number } = {},
): Promise<boolean> {
    const maxEntries = Math.max(1, options.maxEntries ?? LARGE_CACHE_MAX_ENTRIES);
    const maxBytes = Math.max(1, options.maxBytes ?? LARGE_CACHE_MAX_BYTES);
    let size = 0;
    try {
        size = encoderBytes(JSON.stringify(value) ?? "");
    } catch {
        size = encoderBytes(String(value));
    }
    try {
        const db = await openCacheDb();
        if (db) {
            const existing = await idbAll(db);
            const others = existing.filter((rec) => rec.key !== key);
            const next: LargeRecord = { key, value, updatedAt: Date.now(), size };
            const combined = [...others, next].sort((a, b) => a.updatedAt - b.updatedAt);
            const remove = new Set<string>();
            let total = combined.reduce((sum, rec) => sum + (Number(rec.size) || 0), 0);
            for (const rec of combined) {
                const withinCount = combined.length - remove.size <= maxEntries;
                const withinBytes = total <= maxBytes;
                if (withinCount && withinBytes) break;
                if (rec.key === key) continue;
                remove.add(rec.key);
                total -= Number(rec.size) || 0;
            }
            const tx = db.transaction(IDB_STORE, "readwrite");
            const store = tx.objectStore(IDB_STORE);
            store.put(next);
            for (const oldKey of remove) store.delete(oldKey);
            await txDone(tx);
            memWriteLarge(plugin, key, value, size, maxEntries, maxBytes);
            return true;
        }
    } catch (writeErr) {
        console.debug("[glean-cache] IndexedDB write failed; fallback to memory", writeErr);
    }
    memWriteLarge(plugin, key, value, size, maxEntries, maxBytes);
    return true;
}

/** 删除大缓存（IndexedDB + 内存兜底同时清理）。 */
export async function deleteLargeCache(plugin: CachePlugin, key: string): Promise<void> {
    memoryBucket(plugin).large.delete(key);
    try {
        const db = await openCacheDb();
        if (!db) return;
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(key);
        await txDone(tx);
    } catch (deleteErr) {
        console.debug("[glean-cache] IndexedDB delete failed", deleteErr);
    }
}

/** 仅测试用：重置内存降级缓存与 IndexedDB 打开缓存。 */
export function resetBrowserCacheMemoryForTests(): void {
    const host = globalThis as unknown as { __gleanBrowserCacheMemory?: WeakMap<object, MemoryBucket> };
    host.__gleanBrowserCacheMemory = new WeakMap();
    dbPromise = null;
}
