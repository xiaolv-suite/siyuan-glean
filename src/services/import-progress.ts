import type { Plugin } from "siyuan";
import { IMPORT_PROGRESS_FILE, ImportProgressError, parseImportProgress, recoverImportProgress, type ImportProgress } from "../domain/import-progress";
import {
    SMALL_STATE_BUDGET_BYTES,
    readLargeCache,
    readSmallState,
    writeLargeCache,
    writeSmallState,
    deleteSmallState,
    deleteLargeCache,
    consumeBrowserCacheFault,
} from "./browser-cache.ts";

const activeImports = new WeakSet<object>();
const storageOperations = new WeakSet<object>();
const STORAGE_TIMEOUT_MS = 10000;
// 临时进度优先小状态 localStorage（总预算 ≤50KB）；超过上限或配额失败时落 IndexedDB LRU。
const SMALL_PROGRESS_MAX_BYTES = SMALL_STATE_BUDGET_BYTES - 1024;
// 记录曾写入大缓存的插件：仅在其首次迁回 localStorage 小状态时清理旧大缓存，避免每次小写都打开 IndexedDB。
const largeBackedPlugins = new WeakSet<object>();

export function importRunning(plugin: Plugin): boolean { return activeImports.has(plugin); }

export async function withImportLock<Result>(plugin: Plugin, operation: () => Promise<Result>): Promise<Result> {
    if (activeImports.has(plugin) || storageOperations.has(plugin)) throw new ImportProgressError("busy");
    activeImports.add(plugin);
    try { return await operation(); } finally { activeImports.delete(plugin); }
}

function byteSize(text: string): number {
    try { return new TextEncoder().encode(text).length; } catch { return text.length * 2; }
}

async function readProgressCache(plugin: Plugin): Promise<unknown | null> {
    if (consumeBrowserCacheFault(plugin, "read", IMPORT_PROGRESS_FILE)) throw new Error("progress cache read failed");
    let small: unknown = null;
    try {
        small = readSmallState(plugin, IMPORT_PROGRESS_FILE);
    } catch (err) {
        if (err instanceof SyntaxError) throw new ImportProgressError("invalid");
        throw err;
    }
    if (small !== null && small !== undefined) return small;
    return await readLargeCache(plugin, IMPORT_PROGRESS_FILE);
}

async function writeProgressCache(plugin: Plugin, value: ImportProgress): Promise<void> {
    if (consumeBrowserCacheFault(plugin, "write", IMPORT_PROGRESS_FILE)) throw new ImportProgressError("save");
    let serialized = "";
    try { serialized = JSON.stringify(value); } catch { throw new ImportProgressError("save"); }
    const bytes = byteSize(serialized);
    if (bytes <= SMALL_PROGRESS_MAX_BYTES && writeSmallState(plugin, IMPORT_PROGRESS_FILE, value)) {
        const key = plugin as unknown as object;
        if (largeBackedPlugins.has(key)) {
            await deleteLargeCache(plugin, IMPORT_PROGRESS_FILE);
            largeBackedPlugins.delete(key);
        }
        return;
    }
    const written = await writeLargeCache(plugin, IMPORT_PROGRESS_FILE, value);
    if (!written) throw new ImportProgressError("save");
    largeBackedPlugins.add(plugin as unknown as object);
    deleteSmallState(plugin, IMPORT_PROGRESS_FILE);
}

async function deleteProgressCache(plugin: Plugin): Promise<void> {
    deleteSmallState(plugin, IMPORT_PROGRESS_FILE);
    largeBackedPlugins.delete(plugin as unknown as object);
    await deleteLargeCache(plugin, IMPORT_PROGRESS_FILE);
}

export async function readImportProgress(plugin: Plugin): Promise<ImportProgress | null> {
    const raw = await storageOperation(plugin, "read", () => readProgressCache(plugin));
    if (raw === null || raw === undefined) return null;
    if (typeof raw === "string") {
        let parsed: unknown;
        try { parsed = JSON.parse(raw); } catch { throw new ImportProgressError("invalid"); }
        return parseImportProgress(parsed);
    }
    return parseImportProgress(raw);
}

async function storageOperation<Result>(plugin: Plugin, reason: "read" | "save", operation: () => Promise<Result>): Promise<Result> {
    if (storageOperations.has(plugin)) throw new ImportProgressError("busy");
    storageOperations.add(plugin);
    const request = Promise.resolve().then(operation).finally(() => storageOperations.delete(plugin));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([request, new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => reject(new ImportProgressError(reason)), STORAGE_TIMEOUT_MS);
        })]);
    } catch (err) {
        if (err instanceof ImportProgressError) throw err;
        throw new ImportProgressError(reason);
    }
    finally { clearTimeout(timer); }
}

export async function loadImportProgress(plugin: Plugin): Promise<ImportProgress | null> {
    const progress = await readImportProgress(plugin);
    return progress && !importRunning(plugin) ? recoverImportProgress(progress) : progress;
}

export async function saveImportProgress(plugin: Plugin, next: ImportProgress, expected: ImportProgress | null): Promise<ImportProgress> {
    const copy = parseImportProgress(next);
    const current = await readImportProgress(plugin);
    if (JSON.stringify(current) !== JSON.stringify(expected)) throw new ImportProgressError("changed");
    await storageOperation(plugin, "save", () => writeProgressCache(plugin, copy));
    if (JSON.stringify(await readImportProgress(plugin)) !== JSON.stringify(copy)) throw new ImportProgressError("save");
    return copy;
}

export async function discardImportProgress(plugin: Plugin, taskId: string, confirmed: boolean): Promise<void> {
    if (!confirmed) throw new ImportProgressError("confirmation");
    await withImportLock(plugin, async () => {
        let current: ImportProgress | null;
        try {
            current = await readImportProgress(plugin);
        } catch (error) {
            // 进度文件损坏时的强制逃生：传文件名作为 taskId 可按名直接删除，
            // 否则一条坏记录会把选新文件/恢复/丢弃全部锁死（T-3316）。
            // 二次校验：短暂等待后仍读取失败（损坏持续）才删；已恢复可读说明是瞬时故障，
            // 拒绝删除以保护健康的进行中进度（T-3317）
            if (taskId === IMPORT_PROGRESS_FILE) {
                await new Promise((resolve) => setTimeout(resolve, 200));
                let stillBroken = false;
                try {
                    await readImportProgress(plugin);
                } catch {
                    stillBroken = true;
                }
                if (!stillBroken) throw new ImportProgressError("busy");
                await storageOperation(plugin, "save", () => deleteProgressCache(plugin));
                if (await readImportProgress(plugin)) throw new ImportProgressError("save");
                return;
            }
            throw error;
        }
        if (!current || current.taskId !== taskId) throw new ImportProgressError("changed");
        await storageOperation(plugin, "save", () => deleteProgressCache(plugin));
        if (await readImportProgress(plugin)) throw new ImportProgressError("save");
    });
}

export async function fingerprintImportSource(bytes: ArrayBuffer | Uint8Array): Promise<string> {
    const input = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes.slice(0));
    const digest = await globalThis.crypto.subtle.digest("SHA-256", input);
    return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}
