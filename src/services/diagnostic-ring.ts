/**
 * 崩溃面包屑/诊断环服务：有界 ring 落插件 storage（diagnostic-ring.json）。
 * 所有记录异步串行、短延迟合并写盘，失败不影响主流程；导出/清空由设置页显式触发。
 */
import type { Plugin } from "siyuan";
import {
    appendDiagnosticEntry,
    buildDiagnosticExport,
    createDiagnosticRing,
    normalizeDiagnosticRing,
    sanitizeDiagnosticText,
    type DiagnosticEntryKind,
    type DiagnosticMemorySnapshot,
    type DiagnosticRingSnapshot,
} from "../domain/diagnostic-ring.ts";

export const DIAGNOSTIC_RING_FILE = "diagnostic-ring.json";
const FLUSH_DELAY_MS = 1200;

interface RingState {
    snapshot: DiagnosticRingSnapshot;
    dirty: boolean;
    events: Promise<void>;
    timer: ReturnType<typeof setTimeout> | null;
    flushing: Promise<boolean> | null;
    ready: Promise<void>;
}
const states = new WeakMap<object, RingState>();

function cloneSnapshot(snapshot: DiagnosticRingSnapshot): DiagnosticRingSnapshot {
    return {
        schema: 1,
        version: snapshot.version,
        capacity: snapshot.capacity,
        updatedAt: snapshot.updatedAt,
        entries: snapshot.entries.map((entry) => ({
            at: entry.at,
            kind: entry.kind,
            action: entry.action,
            ...(entry.detail ? { detail: entry.detail } : {}),
            ...(entry.memory ? { memory: { ...entry.memory } } : {}),
        })),
    };
}

function stateFor(plugin: Plugin): RingState {
    const key = plugin as unknown as object;
    const existing = states.get(key);
    if (existing) return existing;
    const state: RingState = {
        snapshot: createDiagnosticRing(),
        dirty: false,
        events: Promise.resolve(),
        timer: null,
        flushing: null,
        ready: Promise.resolve(),
    };
    state.ready = (async () => {
        try {
            const raw = await (plugin as unknown as { loadData?: (name: string) => Promise<unknown> }).loadData?.(DIAGNOSTIC_RING_FILE);
            state.snapshot = normalizeDiagnosticRing(raw);
        } catch {
            state.snapshot = createDiagnosticRing();
        }
    })();
    state.events = state.ready.catch(() => undefined);
    states.set(key, state);
    return state;
}

function scheduleFlush(plugin: Plugin, state: RingState, delayMs = FLUSH_DELAY_MS): void {
    if (state.timer) return;
    state.timer = setTimeout(() => {
        state.timer = null;
        void flushDiagnosticRing(plugin).catch(() => undefined);
    }, Math.max(0, delayMs));
    const timer = state.timer as unknown as { unref?: () => void };
    timer.unref?.();
}

/** 记录一条动作/生命周期/错误面包屑；非阻塞、永不向调用方抛错。 */
export function traceDiagnostic(
    plugin: Plugin | null | undefined,
    action: string,
    detail?: string,
    kind: DiagnosticEntryKind = "action",
    memory?: DiagnosticMemorySnapshot,
): void {
    if (!plugin) return;
    const pluginName = (plugin as unknown as { name?: unknown }).name;
    // 仅真实已命名插件实例写入诊断环；避免服务层单测/假宿主被异步诊断落盘干扰。
    if (typeof pluginName !== "string" || !pluginName.trim()) return;
    try {
        const state = stateFor(plugin);
        const safeAction = sanitizeDiagnosticText(action, 64) || "unknown";
        const safeDetail = detail === undefined ? undefined : String(detail).slice(0, 1000);
        state.events = state.events.then(() => {
            state.snapshot = appendDiagnosticEntry(state.snapshot, { kind, action: safeAction, detail: safeDetail, ...(memory ? { memory } : {}) });
            state.dirty = true;
            scheduleFlush(plugin, state, kind === "error" ? 0 : FLUSH_DELAY_MS);
        }).catch(() => undefined);
    } catch {
        // 诊断记录失败不得影响主流程
    }
}

/** 只读读取当前内存快照（包含尚未刷盘的待写入 breadcrumbs）。 */
export async function loadDiagnosticRing(plugin: Plugin): Promise<DiagnosticRingSnapshot> {
    const state = stateFor(plugin);
    await state.events;
    return cloneSnapshot(state.snapshot);
}

/** 立即把待写入面包屑落盘；可指定失败是否抛出（清空操作需要确认落盘成功）。 */
export function flushDiagnosticRing(plugin: Plugin, options: { throwOnError?: boolean } = {}): Promise<boolean> {
    const state = stateFor(plugin);
    const run = async (): Promise<boolean> => {
        await state.events;
        if (!state.dirty) return true;
        if (state.timer) {
            clearTimeout(state.timer);
            state.timer = null;
        }
        const snapshot = cloneSnapshot(state.snapshot);
        state.dirty = false;
        try {
            const saveData = (plugin as unknown as { saveData?: (name: string, value: unknown) => Promise<void> }).saveData;
            if (typeof saveData !== "function") return true;
            await saveData.call(plugin, DIAGNOSTIC_RING_FILE, snapshot);
            return true;
        } catch (error) {
            state.dirty = true;
            if (options.throwOnError) throw error;
            console.debug("[glean] 诊断环落盘失败:", error);
            return false;
        }
    };
    const chained = (state.flushing ?? Promise.resolve(true)).then(run, run);
    state.flushing = chained;
    return chained.finally(() => {
        if (state.flushing === chained) state.flushing = null;
    });
}

/** 只读导出 JSON 文本（含导出时刻；不改动存储）。 */
export async function exportDiagnosticRing(plugin: Plugin, exportedAt = new Date().toISOString()): Promise<string> {
    const snapshot = await loadDiagnosticRing(plugin);
    return JSON.stringify(buildDiagnosticExport(snapshot, exportedAt), null, 2);
}

/** 显式清空诊断环并等待空快照落盘。 */
export async function clearDiagnosticRing(plugin: Plugin): Promise<DiagnosticRingSnapshot> {
    const state = stateFor(plugin);
    state.events = state.events.then(() => {
        if (state.timer) {
            clearTimeout(state.timer);
            state.timer = null;
        }
        state.snapshot = createDiagnosticRing(state.snapshot.capacity);
        state.dirty = true;
    }).catch(() => undefined);
    await flushDiagnosticRing(plugin, { throwOnError: true });
    return loadDiagnosticRing(plugin);
}

/** 安装 window 错误/unhandledrejection 捕获，返回清理函数。只记录脱敏短文案，不记录堆栈正文。 */
export function installDiagnosticErrorCapture(plugin: Plugin, target?: {
    addEventListener?: (type: string, listener: (event: any) => void) => void;
    removeEventListener?: (type: string, listener: (event: any) => void) => void;
} | null): () => void {
    const host = target ?? (typeof window !== "undefined" ? window : null);
    if (!host || typeof host.addEventListener !== "function" || typeof host.removeEventListener !== "function") return () => {};
    const onError = (event: any) => {
        const message = event?.error?.message ?? event?.message ?? "window error";
        traceDiagnostic(plugin, "window.error", sanitizeDiagnosticText(message, 220), "error");
    };
    const onRejection = (event: any) => {
        const reason = event?.reason;
        const message = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "unhandled rejection";
        traceDiagnostic(plugin, "unhandledrejection", sanitizeDiagnosticText(message, 220), "error");
    };
    host.addEventListener("error", onError);
    host.addEventListener("unhandledrejection", onRejection);
    return () => {
        host.removeEventListener?.("error", onError);
        host.removeEventListener?.("unhandledrejection", onRejection);
    };
}
