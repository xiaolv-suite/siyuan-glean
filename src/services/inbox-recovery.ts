import type { Plugin } from "siyuan";
import { INBOX_RECOVERY_FILE, advanceInboxRecovery, parseInboxRecovery, type InboxRecovery } from "../domain/inbox-recovery";
import { trimBoundedLogEntries } from "../libs/core/lv-bounded-log";
import { createWindowInvalidationBus, type LvWindowInvalidationBus } from "../libs/core/lv-window-bus";

export const INBOX_RECOVERY_STORE_FILE = "inbox-recovery-store.json";
export const INBOX_RECOVERY_BROADCAST_CHANNEL = "siyuan-glean-inbox-recovery-v1";
const MAX_RECOVERY_SLOTS = 50;

export interface InboxRecoverySyncMessage {
    type: "saved" | "cleared";
    shorthandId: string;
    map: Record<string, InboxRecovery>;
    recovery?: InboxRecovery;
    removedFromCloud?: boolean;
    senderId: string;
    updatedAt: string;
}

export type InboxRecoveryReason = "readFailed" | "invalid" | "checkpointFailed" | "clearFailed" | "busy" | "createUnknown" | "captureFailed" | "removeFailed" | "conflict";

export class InboxRecoveryError extends Error {
    readonly reason: InboxRecoveryReason;
    readonly recovery?: InboxRecovery;
    readonly docId?: string;
    constructor(reason: InboxRecoveryReason, recovery?: InboxRecovery, docId?: string) {
        super(reason);
        this.reason = reason;
        this.recovery = recovery;
        this.docId = docId;
    }
}

function checkStorageResponse(response: unknown): void {
    if (response && typeof response === "object" && "code" in response && (response as { code: unknown }).code !== 0) throw new Error("inbox recovery storage rejected");
}

function parseRecoveryMap(raw: unknown): Record<string, InboxRecovery> {
    if (raw === null || raw === undefined || raw === "") return {};
    let input = raw;
    if (typeof raw === "string") {
        // 存档可能被截断/手改：JSON.parse 失败必须变成可识别的「存档无效」，
        // 不能把 SyntaxError 冒泡到调用方当成网络/读取故障（那会让收集箱永远重试同一份坏档）。
        try {
            input = JSON.parse(raw);
        } catch {
            throw new InboxRecoveryError("invalid");
        }
    }
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid inbox recovery store");
    const out: Record<string, InboxRecovery> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
        const parsed = parseInboxRecovery(v);
        if (parsed && parsed.shorthandId === k) out[k] = parsed;
    }
    return out;
}

async function syncLegacyInboxRecoveryFile(plugin: Plugin, map: Record<string, InboxRecovery>): Promise<void> {
    const entries = Object.values(map).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (entries.length === 0) {
        if (typeof plugin.removeData === "function") {
            checkStorageResponse(await plugin.removeData(INBOX_RECOVERY_FILE));
        } else {
            checkStorageResponse(await plugin.saveData(INBOX_RECOVERY_FILE, null));
        }
        return;
    }
    checkStorageResponse(await plugin.saveData(INBOX_RECOVERY_FILE, entries[0]));
}

export async function loadAllInboxRecoveries(plugin: Plugin): Promise<Record<string, InboxRecovery>> {
    let rawMap: unknown;
    let rawSingle: unknown;
    try {
        rawMap = await plugin.loadData(INBOX_RECOVERY_STORE_FILE);
    } catch {
        throw new InboxRecoveryError("readFailed");
    }
    try {
        rawSingle = await plugin.loadData(INBOX_RECOVERY_FILE);
    } catch {
        throw new InboxRecoveryError("readFailed");
    }
    try {
        const map = parseRecoveryMap(rawMap);
        const single = parseInboxRecovery(rawSingle);
        if (single && !map[single.shorthandId]) {
            map[single.shorthandId] = single;
        }
        return map;
    } catch {
        throw new InboxRecoveryError("invalid");
    }
}

export async function loadInboxRecovery(plugin: Plugin, shorthandId?: string): Promise<InboxRecovery | null> {
    if (shorthandId) {
        const map = await loadAllInboxRecoveries(plugin);
        return map[shorthandId] ?? null;
    }
    let raw: unknown;
    try { raw = await plugin.loadData(INBOX_RECOVERY_FILE); } catch { throw new InboxRecoveryError("readFailed"); }
    try { return parseInboxRecovery(raw); } catch { throw new InboxRecoveryError("invalid"); }
}

function sanitizeRecoveryMap(input: unknown): Record<string, InboxRecovery> {
    if (!input || typeof input !== "object" || Array.isArray(input)) return {};
    const out: Record<string, InboxRecovery> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
        const parsed = parseInboxRecovery(v);
        if (parsed && parsed.shorthandId === k) out[k] = parsed;
    }
    return out;
}

export function publishInboxRecoverySync(
    payload: Omit<InboxRecoverySyncMessage, "senderId" | "updatedAt">,
    options: { senderId?: string } = {},
): void {
    let bus: LvWindowInvalidationBus | null = null;
    try {
        bus = createWindowInvalidationBus({
            channel: INBOX_RECOVERY_BROADCAST_CHANNEL,
            onInvalidate: () => {},
        });
        const msg: InboxRecoverySyncMessage = {
            ...payload,
            map: sanitizeRecoveryMap(payload.map),
            senderId: options.senderId || "",
            updatedAt: new Date().toISOString(),
        };
        // 失效信封（lv-window-bus）只携带 reason 字符串，这里以 JSON 载荷保留原有
        // 「saved/cleared + map/recovery」完整同步语义；BroadcastChannel 不可用时
        // 由 kit 自动降级 localStorage + storage 事件，两者都不可用时静默 no-op。
        bus.notify(JSON.stringify(msg));
    } catch {
        // 广播不可用时静默降级，依赖后续 loadAllInboxRecoveries 对账
    } finally {
        try { bus?.dispose(); } catch { /* ignore */ }
    }
}

export function subscribeInboxRecoverySync(
    onSync: (message: InboxRecoverySyncMessage) => void,
    options: { senderId?: string } = {},
): () => void {
    const handleRaw = (raw: unknown) => {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
        const data = raw as Partial<InboxRecoverySyncMessage>;
        if (data.type !== "saved" && data.type !== "cleared") return;
        if (typeof data.shorthandId !== "string" || !data.shorthandId) return;
        if (options.senderId && data.senderId === options.senderId) return;
        let recovery: InboxRecovery | undefined;
        if (data.recovery !== undefined) {
            try {
                recovery = parseInboxRecovery(data.recovery) ?? undefined;
            } catch {
                recovery = undefined;
            }
        }
        onSync({
            type: data.type,
            shorthandId: data.shorthandId,
            map: sanitizeRecoveryMap(data.map),
            ...(recovery ? { recovery } : {}),
            ...(data.removedFromCloud === true ? { removedFromCloud: true } : {}),
            senderId: typeof data.senderId === "string" ? data.senderId : "",
            updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
        });
    };
    let bus: LvWindowInvalidationBus | null = null;
    try {
        bus = createWindowInvalidationBus({
            channel: INBOX_RECOVERY_BROADCAST_CHANNEL,
            onInvalidate: (message) => {
                const reason = typeof message.reason === "string" ? message.reason : "";
                if (!reason) return;
                try {
                    handleRaw(JSON.parse(reason));
                } catch {
                    // 非本协议载荷（旧版/外部广播）忽略
                }
            },
        });
    } catch {
        return () => {};
    }
    return () => {
        try { bus?.dispose(); } catch { /* ignore */ }
    };
}

export async function saveInboxRecovery(
    plugin: Plugin,
    recovery: InboxRecovery,
    options: { senderId?: string } = {},
): Promise<InboxRecovery> {
    const copy = parseInboxRecovery(recovery);
    if (!copy) throw new InboxRecoveryError("invalid");
    try {
        const map = await loadAllInboxRecoveries(plugin).catch((err) => {
            if (err instanceof InboxRecoveryError && err.reason === "readFailed") throw err;
            return {} as Record<string, InboxRecovery>;
        });
        map[copy.shorthandId] = copy;
        const trimmed = trimBoundedLogEntries(Object.values(map), {
            maxEntries: MAX_RECOVERY_SLOTS,
            order: "oldest-first",
            timestampKeys: ["updatedAt"],
        });
        const keptIds = new Set(trimmed.map((entry) => entry.shorthandId));
        if (!keptIds.has(copy.shorthandId)) {
            // 当前保存项即使 updatedAt 较旧也必须保留：挤掉最旧的非当前项，保持 50 槽上限。
            if (trimmed.length >= MAX_RECOVERY_SLOTS) keptIds.delete(trimmed[0].shorthandId);
            keptIds.add(copy.shorthandId);
        }
        for (const key of Object.keys(map)) {
            if (!keptIds.has(key)) delete map[key];
        }
        checkStorageResponse(await plugin.saveData(INBOX_RECOVERY_STORE_FILE, map));
        await syncLegacyInboxRecoveryFile(plugin, map);
        const readback = await loadInboxRecovery(plugin, copy.shorthandId);
        if (!readback || !sameRecovery(readback, copy)) throw new Error("inbox recovery readback changed");
        publishInboxRecoverySync({ type: "saved", shorthandId: copy.shorthandId, recovery: copy, map }, { senderId: options.senderId });
        return copy;
    } catch (error) {
        if (error instanceof InboxRecoveryError) throw error;
        throw new InboxRecoveryError("checkpointFailed", copy, copy.docId || undefined);
    }
}

export async function clearInboxRecovery(
    plugin: Plugin,
    expected: InboxRecovery,
    confirmed = false,
    options: { removedFromCloud?: boolean; senderId?: string } = {},
): Promise<void> {
    if (!confirmed) throw new InboxRecoveryError("clearFailed");
    try {
        const map = await loadAllInboxRecoveries(plugin);
        const current = map[expected.shorthandId] ?? null;
        if (!current || !sameRecovery(current, expected)) throw new Error("inbox recovery changed");
        delete map[expected.shorthandId];
        if (Object.keys(map).length === 0) {
            if (typeof plugin.removeData === "function") {
                checkStorageResponse(await plugin.removeData(INBOX_RECOVERY_STORE_FILE));
            } else {
                checkStorageResponse(await plugin.saveData(INBOX_RECOVERY_STORE_FILE, {}));
            }
        } else {
            checkStorageResponse(await plugin.saveData(INBOX_RECOVERY_STORE_FILE, map));
        }
        await syncLegacyInboxRecoveryFile(plugin, map);
        const remaining = await loadInboxRecovery(plugin, expected.shorthandId);
        if (remaining !== null) throw new Error("inbox recovery remains");
        publishInboxRecoverySync(
            {
                type: "cleared",
                shorthandId: expected.shorthandId,
                map,
                ...(options.removedFromCloud ? { removedFromCloud: true } : {}),
            },
            { senderId: options.senderId },
        );
    } catch (error) {
        if (error instanceof InboxRecoveryError) throw error;
        throw new InboxRecoveryError("clearFailed");
    }
}

function sameRecovery(left: InboxRecovery, right: InboxRecovery): boolean {
    return left.version === right.version
        && left.taskId === right.taskId
        && left.phase === right.phase
        && left.shorthandId === right.shorthandId
        && left.notebookId === right.notebookId
        && left.folder === right.folder
        && left.docId === right.docId
        && left.allowDuplicate === right.allowDuplicate
        && left.createdAt === right.createdAt
        && left.updatedAt === right.updatedAt;
}

export async function markInboxUnknown(
    plugin: Plugin,
    recovery: InboxRecovery,
    options: { senderId?: string } = {},
): Promise<InboxRecovery> {
    const unknown = advanceInboxRecovery(recovery, "unknown", "");
    return saveInboxRecovery(plugin, unknown, options);
}
