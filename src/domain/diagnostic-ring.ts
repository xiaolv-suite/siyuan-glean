/** 轻量崩溃面包屑/诊断环：纯函数层，有界、脱敏、绝不记录正文或密钥。 */
import { trimBoundedLogEntries } from "../libs/core/lv-bounded-log";

export const DIAGNOSTIC_RING_VERSION = 1;
export const DIAGNOSTIC_RING_CAPACITY = 60;
export const DIAGNOSTIC_RING_MAX_CAPACITY = 200;
export const DIAGNOSTIC_ACTION_MAX = 64;
export const DIAGNOSTIC_DETAIL_MAX = 180;
export const DIAGNOSTIC_ERROR_MAX = 220;

export type DiagnosticEntryKind = "action" | "error" | "lifecycle";

export interface DiagnosticMemorySnapshot {
    usedJSHeapSize?: number;
    totalJSHeapSize?: number;
    jsHeapSizeLimit?: number;
}

export interface DiagnosticEntry {
    at: string;
    kind: DiagnosticEntryKind;
    action: string;
    detail?: string;
    memory?: DiagnosticMemorySnapshot;
}

export interface DiagnosticRingSnapshot {
    schema: 1;
    version: typeof DIAGNOSTIC_RING_VERSION;
    capacity: number;
    updatedAt: string;
    entries: DiagnosticEntry[];
}

export interface DiagnosticEntryInput {
    at?: string;
    kind?: DiagnosticEntryKind;
    action: string;
    detail?: string;
    memory?: DiagnosticMemorySnapshot;
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
    [/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted-jwt]"],
    [/sk-[A-Za-z0-9_-]{8,}/g, "[redacted-key]"],
    [/(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{10,}/g, "[redacted-token]"],
    [/github_pat_[A-Za-z0-9_]{10,}/g, "[redacted-token]"],
    [/xox[baprs]-[A-Za-z0-9-]{8,}/g, "[redacted-token]"],
    [/Bearer\s+[A-Za-z0-9._~+\/=-]{6,}/gi, "Bearer [redacted]"],
    // 同时覆盖 key=value、JSON/JS 字面量 `"token":"..."`/`'password': '...'` 与转义引号值。
    [/\b(token|api[_-]?key|secret|password|passwd|authorization|cookie)\b["']?\s*[:=]\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s,;}]+)/gi, "$1=[redacted]"],
];

/** 单行、脱敏、限长：调用方只传动作标签/摘要或错误文案，不传 token/正文。 */
export function sanitizeDiagnosticText(raw: unknown, maxLength = DIAGNOSTIC_DETAIL_MAX): string {
    let value = String(raw ?? "")
        .replace(/[\u0000-\u001f\u007f]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    for (const [pattern, replacement] of SECRET_PATTERNS) value = value.replace(pattern, replacement);
    const limit = Math.max(1, Math.trunc(maxLength));
    if (value.length > limit) value = `${value.slice(0, Math.max(0, limit - 1))}…`;
    return value;
}

/** 浏览器 performance.memory 可用时采集可用堆快照；不可用/非有限值直接省略。 */
export function readDiagnosticMemory(performanceLike?: unknown): DiagnosticMemorySnapshot | undefined {
    const perf = performanceLike ?? (typeof performance !== "undefined" ? performance : undefined);
    const raw = (perf as { memory?: Record<string, unknown> } | undefined)?.memory;
    if (!raw || typeof raw !== "object") return undefined;
    const memory: DiagnosticMemorySnapshot = {};
    for (const key of ["usedJSHeapSize", "totalJSHeapSize", "jsHeapSizeLimit"] as const) {
        const value = Number(raw[key]);
        if (Number.isFinite(value) && value >= 0) memory[key] = Math.round(value);
    }
    return Object.keys(memory).length > 0 ? memory : undefined;
}

function clampCapacity(value: unknown, fallback = DIAGNOSTIC_RING_CAPACITY): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(DIAGNOSTIC_RING_MAX_CAPACITY, Math.max(1, Math.trunc(n)));
}

function normalizeIsoTime(raw: unknown, fallback: string): string {
    if (typeof raw === "string" && raw.trim()) {
        const ms = Date.parse(raw);
        if (Number.isFinite(ms)) return new Date(ms).toISOString();
    }
    return fallback;
}

function normalizeEntry(raw: unknown, fallbackAt: string): DiagnosticEntry | null {
    if (!raw || typeof raw !== "object") return null;
    const value = raw as Record<string, unknown>;
    const action = sanitizeDiagnosticText(value.action, DIAGNOSTIC_ACTION_MAX) || "unknown";
    const kind: DiagnosticEntryKind = value.kind === "error" || value.kind === "lifecycle" ? value.kind : "action";
    const detail = value.detail === undefined || value.detail === null ? "" : sanitizeDiagnosticText(value.detail, kind === "error" ? DIAGNOSTIC_ERROR_MAX : DIAGNOSTIC_DETAIL_MAX);
    const entry: DiagnosticEntry = {
        at: normalizeIsoTime(value.at, fallbackAt),
        kind,
        action,
    };
    if (detail) entry.detail = detail;
    const memoryRaw = value.memory;
    if (memoryRaw && typeof memoryRaw === "object") {
        const memory: DiagnosticMemorySnapshot = {};
        for (const key of ["usedJSHeapSize", "totalJSHeapSize", "jsHeapSizeLimit"] as const) {
            const number = Number((memoryRaw as Record<string, unknown>)[key]);
            if (Number.isFinite(number) && number >= 0) memory[key] = Math.round(number);
        }
        if (Object.keys(memory).length > 0) entry.memory = memory;
    }
    return entry;
}

export function createDiagnosticRing(capacity = DIAGNOSTIC_RING_CAPACITY): DiagnosticRingSnapshot {
    return {
        schema: 1,
        version: DIAGNOSTIC_RING_VERSION,
        capacity: clampCapacity(capacity),
        updatedAt: "",
        entries: [],
    };
}

/** 追加一条面包屑并保持有界（保留最新 capacity 条，旧记录自然淘汰）。 */
export function appendDiagnosticEntry(
    snapshot: DiagnosticRingSnapshot | null | undefined,
    input: DiagnosticEntryInput,
    capacity = snapshot?.capacity ?? DIAGNOSTIC_RING_CAPACITY,
    now = new Date(),
): DiagnosticRingSnapshot {
    const cap = clampCapacity(capacity);
    const base = snapshot && snapshot.schema === 1 && Array.isArray(snapshot.entries) ? snapshot : createDiagnosticRing(cap);
    const at = normalizeIsoTime(input?.at, now.toISOString());
    const entry = normalizeEntry({
        at,
        kind: input?.kind ?? "action",
        action: input?.action,
        detail: input?.detail,
        memory: input?.memory ?? readDiagnosticMemory(),
    }, now.toISOString());
    if (!entry) {
        return {
            ...base,
            capacity: cap,
            entries: trimBoundedLogEntries(base.entries, { maxEntries: cap, order: "oldest-first", timestampKeys: ["at"] }),
        };
    }
    const entries = trimBoundedLogEntries([...base.entries, entry], {
        maxEntries: cap,
        order: "oldest-first",
        timestampKeys: ["at"],
    });
    return {
        schema: 1,
        version: DIAGNOSTIC_RING_VERSION,
        capacity: cap,
        updatedAt: entry.at,
        entries,
    };
}

/** 从 storage 读回的快照严格收敛：未知字段丢弃、文本二次脱敏、数组有界。 */
export function normalizeDiagnosticRing(raw: unknown, fallbackCapacity = DIAGNOSTIC_RING_CAPACITY): DiagnosticRingSnapshot {
    if (!raw || typeof raw !== "object") return createDiagnosticRing(fallbackCapacity);
    const value = raw as Record<string, unknown>;
    const cap = clampCapacity(value.capacity, clampCapacity(fallbackCapacity));
    const fallbackAt = normalizeIsoTime(value.updatedAt, new Date(0).toISOString());
    const rawEntries = Array.isArray(value.entries) ? value.entries : [];
    const entries = trimBoundedLogEntries(
        rawEntries.map((item) => normalizeEntry(item, fallbackAt)).filter((item): item is DiagnosticEntry => Boolean(item)),
        { maxEntries: cap, order: "oldest-first", timestampKeys: ["at"] },
    );
    return {
        schema: 1,
        version: DIAGNOSTIC_RING_VERSION,
        capacity: cap,
        updatedAt: entries.length > 0 ? entries[entries.length - 1].at : normalizeIsoTime(value.updatedAt, ""),
        entries,
    };
}

/** 只读导出对象：包含导出时刻与当前条数，不改变快照。 */
export function buildDiagnosticExport(snapshot: DiagnosticRingSnapshot, exportedAt = new Date().toISOString()): Record<string, unknown> {
    return {
        schema: snapshot.schema,
        version: snapshot.version,
        exportedAt: normalizeIsoTime(exportedAt, new Date().toISOString()),
        capacity: snapshot.capacity,
        updatedAt: snapshot.updatedAt,
        count: snapshot.entries.length,
        entries: snapshot.entries.map((entry) => ({
            ...entry,
            ...(entry.memory ? { memory: { ...entry.memory } } : {}),
        })),
    };
}
