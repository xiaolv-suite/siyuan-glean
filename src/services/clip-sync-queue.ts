/**
 * 离线/弱网剪藏暂存与静默重试队列（Mobile Spec v1 容错增强）。
 * 网络断开或内核超时失败时自动进入待同步队列，网络恢复或切回前台自动静默同步。
 */
import type { GleanFacade } from "../types.ts";
import { lvLaunchpad, notifyClipSuccess, lvActivity, showNotice, lvNotify, type CardNoticeOptions } from "../libs/notice.ts";
import { sanitizeDocTitleSegment, sanitizeRootPrefix } from "../domain/path-sanitize.ts";

type CompatCardNoticeOptions = CardNoticeOptions & {
    allowMute?: boolean;
    startupDigest?: boolean;
};

export interface PendingClipItem {
    id: string;
    notebookId: string;
    title: string;
    md: string;
    url?: string;
    isUrl: boolean;
    createdAt: string;
    createdDocId?: string;
    retryCount?: number;
    status?: "pending" | "failed-retryable";
    lastError?: string;
    nextRetryAt?: string;
}

const STORAGE_KEY = "glean_pending_clip_queue";
const PLUGIN_QUEUE_FILE = "clip-sync-queue.json";
const unpersistedDrafts: PendingClipItem[] = [];

type PluginQueueStorage = {
    loadData?: (name: string) => Promise<unknown>;
    saveData?: (name: string, data: unknown) => Promise<unknown>;
};

let boundPlugin: PluginQueueStorage | null = null;
let memoryQueueMirror: PendingClipItem[] | null = null;

export function bindPendingClipPlugin(plugin: PluginQueueStorage | null): void {
    boundPlugin = plugin;
}

export async function hydratePendingClips(plugin: PluginQueueStorage): Promise<PendingClipItem[]> {
    boundPlugin = plugin;
    let diskItems: PendingClipItem[] = [];
    let diskReadOk = false;
    try {
        const raw = await plugin.loadData?.(PLUGIN_QUEUE_FILE);
        if (raw === null || raw === undefined || raw === "") {
            diskReadOk = true;
        } else if (Array.isArray(raw)) {
            diskItems = raw.filter((item): item is PendingClipItem => Boolean(item && typeof item === "object" && typeof (item as PendingClipItem).id === "string"));
            diskReadOk = true;
        }
    } catch {
        diskReadOk = false;
    }
    const localRead = readPendingClipsStrict();
    const localItems = localRead.ok ? localRead.items : (memoryQueueMirror ? memoryQueueMirror.map((i) => ({ ...i })) : []);
    const mergedMap = new Map<string, PendingClipItem>();
    for (const item of diskItems) mergedMap.set(item.id, item);
    for (const item of localItems) mergedMap.set(item.id, item);
    const merged = Array.from(mergedMap.values());
    if (merged.length > 0 || (diskReadOk && localRead.ok)) {
        memoryQueueMirror = merged.map((item) => ({ ...item }));
        if (typeof localStorage !== "undefined" && (localRead.ok || merged.length > 0)) {
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch {}
        }
        if (diskReadOk && merged.length !== diskItems.length) {
            void plugin.saveData?.(PLUGIN_QUEUE_FILE, merged).catch(() => undefined);
        }
    }
    return merged;
}

export function getUnpersistedClipDrafts(): PendingClipItem[] {
    return unpersistedDrafts.map((item) => ({ ...item }));
}

export function clearUnpersistedClipDraft(id: string): void {
    const idx = unpersistedDrafts.findIndex((item) => item.id === id);
    if (idx !== -1) unpersistedDrafts.splice(idx, 1);
}

function readPendingClipsStrict(): { ok: true; items: PendingClipItem[] } | { ok: false; error: unknown } {
    if (typeof localStorage !== "undefined") {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return { ok: true, items: [] };
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
                return { ok: false, error: new Error("离线队列存储格式损坏") };
            }
            return { ok: true, items: parsed };
        } catch (error) {
            return { ok: false, error };
        }
    }
    return { ok: true, items: memoryQueueMirror ? memoryQueueMirror.map((i) => ({ ...i })) : [] };
}

export function getPendingClips(): PendingClipItem[] {
    const read = readPendingClipsStrict();
    if (read.ok) return read.items;
    return memoryQueueMirror ? memoryQueueMirror.map((i) => ({ ...i })) : [];
}

function savePendingClips(items: PendingClipItem[]): void {
    const hasLocal = typeof localStorage !== "undefined";
    const hasPluginSave = typeof boundPlugin?.saveData === "function";
    if (!hasLocal && !hasPluginSave) {
        throw new Error("当前环境不支持本地持久化存储");
    }
    if (hasLocal) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }
    memoryQueueMirror = items.map((item) => ({ ...item }));
    if (hasPluginSave) {
        void boundPlugin!.saveData!(PLUGIN_QUEUE_FILE, items).catch((err) => {
            console.warn("[glean] 离线剪藏持久化写入插件存储失败:", err);
        });
    }
}

function copyDraftToClipboard(text: string): void {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text).then(() => {
            showNotice("已复制草稿正文到剪贴板", 2500, "info");
        }).catch(() => {
            showNotice("无法自动复制，请手动保存当前草稿内容", 3500, "error");
        });
    } else {
        showNotice("当前环境不支持剪贴板写入，请手动保存正文", 3500, "error");
    }
}

/** 入队暂存：持久化失败或原队列读取失败绝不覆盖既有正文，保留可复制草稿并冒泡异常 */
export function enqueuePendingClip(clip: Omit<PendingClipItem, "id" | "createdAt">): PendingClipItem {
    const item: PendingClipItem = {
        ...clip,
        id: `pend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        status: "pending",
    };
    const read = readPendingClipsStrict();
    const baseItems = read.ok ? read.items : (memoryQueueMirror ? memoryQueueMirror.map((i) => ({ ...i })) : null);
    try {
        if (!baseItems) {
            throw read.ok ? new Error("离线队列状态不可用") : (read.error instanceof Error ? read.error : new Error("离线队列读取失败，已阻止空覆盖"));
        }
        const current = [...baseItems, item];
        savePendingClips(current);
    } catch (err) {
        unpersistedDrafts.push(item);
        const reason = err instanceof Error ? err.message : String(err);
        try {
            const cardOptions: CompatCardNoticeOptions = {
                source: "小驴拾遗",
                category: "clip-queue-error",
                title: "离线剪藏持久化失败",
                message: `本地离线队列写入失败（${reason}），请复制草稿正文避免内容丢失`,
                level: "error",
                duration: 10000,
                allowMute: false,
                actions: [
                    {
                        label: "复制草稿正文",
                        primary: true,
                        onClick: () => copyDraftToClipboard(item.md),
                    },
                ],
            };
            lvNotify.card(cardOptions);
        } catch {
            // ignore notice card failure in headless environments
        }
        throw err;
    }
    lvLaunchpad.haptic(10);
    showNotice("网络暂不可用，已存入离线待同步队列，恢复后将自动入库", 4000, "info");
    return item;
}

/** 更新暂存条目属性（读失败时绝不写空覆盖既有条目） */
export function updatePendingClip(id: string, patch: Partial<PendingClipItem>): void {
    const read = readPendingClipsStrict();
    const current = read.ok ? read.items : (memoryQueueMirror ? memoryQueueMirror.map((i) => ({ ...i })) : null);
    if (!current) return;
    const idx = current.findIndex((i) => i.id === id);
    if (idx !== -1 && current[idx]) {
        current[idx] = { ...current[idx], ...patch };
        savePendingClips(current);
    }
}

/** 移除已同步项（读失败时绝不写空覆盖既有条目） */
export function removePendingClip(id: string): void {
    const read = readPendingClipsStrict();
    const current = read.ok ? read.items : (memoryQueueMirror ? memoryQueueMirror.map((i) => ({ ...i })) : null);
    if (!current) return;
    const next = current.filter((i) => i.id !== id);
    savePendingClips(next);
}

/** 用户显式点击丢弃失败条目时才清除本地副本 */
export function discardPendingClip(id: string): void {
    removePendingClip(id);
}

let isFlushing = false;
let hasPendingReflush = false;
let pendingReflushForce = false;
let activeFlushPromise: Promise<number> | null = null;

async function cleanupUnmarkedConflictDoc(docId: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(docId)) return;
    try {
        const { getBlockAttrs, querySql, removeDoc, deleteBlock } = await import("../api/client");
        const attrs = await getBlockAttrs(docId).catch(() => ({} as Record<string, string>));
        if (attrs?.["custom-clip-status"]) return;
        const rows = await querySql<{ box?: string; path?: string }>(
            `SELECT box, path FROM blocks WHERE id = '${docId}' AND type = 'd' LIMIT 1`,
        ).catch(() => []);
        const row = rows?.[0];
        if (row?.box && row?.path) {
            await removeDoc(row.box, row.path);
        } else {
            await deleteBlock(docId);
        }
    } catch {
        // 清理冲突临时文档失败不阻断队列推进
    }
}

type FlushSummary = {
    synced: Array<{ docId: string; title: string }>;
    conflicts: Array<{ title: string; conflictId: string; conflictTitle: string }>;
    retryables: Array<{ id: string; title: string; md: string; retryCount: number; shouldNotify: boolean }>;
};

function emitFlushSummary(facade: GleanFacade, summary: FlushSummary): void {
    if (summary.synced.length > 0) {
        lvLaunchpad.haptic(10);
    }

    const notifyRetryables = summary.retryables.filter((entry) => entry.shouldNotify);
    if (notifyRetryables.length > 0) {
        try {
            const first = notifyRetryables[0]!;
            const extraSynced = summary.synced.length > 0 ? `；另有 ${summary.synced.length} 篇已自动同步` : "";
            const message = notifyRetryables.length === 1
                ? `《${first.title}》同步暂未成功（第 ${first.retryCount} 次），正文已安全保留在本地队列${extraSynced}`
                : `${notifyRetryables.length} 篇离线剪藏同步暂未成功（含《${first.title}》等），正文已安全保留在本地队列${extraSynced}`;
            const retryCard: CompatCardNoticeOptions = {
                source: "小驴拾遗",
                category: "clip-queue-retryable",
                title: "离线剪藏待重试（已保留正文）",
                message,
                level: "warn",
                duration: 8000,
                allowMute: false,
                actions: [
                    {
                        label: "立即重试",
                        primary: true,
                        onClick: () => { void flushPendingClips(facade, { force: true }); },
                    },
                    {
                        label: "复制正文",
                        onClick: () => copyDraftToClipboard(
                            notifyRetryables.length === 1
                                ? first.md
                                : notifyRetryables.map((entry) => `# ${entry.title}\n\n${entry.md}`).join("\n\n---\n\n"),
                        ),
                    },
                    {
                        label: "丢弃副本",
                        onClick: () => {
                            for (const entry of notifyRetryables) {
                                discardPendingClip(entry.id);
                            }
                        },
                    },
                ],
            };
            lvNotify.card(retryCard);
        } catch {
            // ignore
        }
        return;
    }

    if (summary.conflicts.length > 0) {
        try {
            const first = summary.conflicts[0]!;
            const extraSynced = summary.synced.length > 0 ? `；另有 ${summary.synced.length} 篇已自动同步` : "";
            const message = summary.conflicts.length === 1
                ? `离线剪藏《${first.title}》与已有文章《${first.conflictTitle}》来源相同${extraSynced}`
                : `${summary.conflicts.length} 篇离线剪藏与已有文章来源相同（含《${first.title}》等）${extraSynced}`;
            const conflictCard: CompatCardNoticeOptions = {
                source: "小驴拾遗",
                category: "clip-conflict",
                title: "离线剪藏冲突",
                message,
                level: "warn",
                duration: 6000,
                allowMute: false,
                actions: [
                    {
                        label: "查看已有文章",
                        onClick: () => facade.openReadingDocument(first.conflictId),
                    },
                ],
            };
            lvNotify.card(conflictCard);
        } catch {
            // ignore
        }
        return;
    }

    if (summary.synced.length === 1) {
        const only = summary.synced[0]!;
        notifyClipSuccess({
            docId: only.docId,
            title: only.title,
            openAction: () => facade.openReadingDocument(only.docId),
        });
    } else if (summary.synced.length > 1) {
        lvNotify.capsule({
            source: "小驴拾遗",
            category: "clip-sync-summary",
            message: `已自动同步 ${summary.synced.length} 篇离线剪藏`,
            level: "success",
            duration: 5000,
        });
    }
}

/** 静默刷新并重试离线队列 */
export async function flushPendingClips(facade: GleanFacade, options: { force?: boolean } = {}): Promise<number> {
    if (facade?.pluginInstance) bindPendingClipPlugin(facade.pluginInstance);
    if (isFlushing) {
        hasPendingReflush = true;
        if (options.force) pendingReflushForce = true;
        if (activeFlushPromise) return activeFlushPromise;
        return 0;
    }

    const summary: FlushSummary = { synced: [], conflicts: [], retryables: [] };

    const runPass = async (passOptions: { force?: boolean }): Promise<number> => {
        const items = getPendingClips();
        if (items.length === 0) return 0;

        let syncedCount = 0;
        const {
            createDocWithMd,
            listNotebooks,
            isValidBlockId,
            findCreatedDocInNotebook,
            withCreateDocSingleFlight,
        } = await import("../api/client");
        const { captureDocument } = await import("./clip-store");
        const { resolveDefaultAnchorNotebook, resolveGleanRootPrefix } = await import("./settings");
        const notebooks = await listNotebooks().catch(() => []);

        for (const item of items) {
            if (!passOptions.force && item.nextRetryAt) {
                const retryAtMs = Date.parse(item.nextRetryAt);
                if (Number.isFinite(retryAtMs) && Date.now() < retryAtMs) {
                    continue;
                }
            }
            try {
                // 幂等复用：若上次重试已经创建了文档，则直接复用合法已建文档 ID，严禁重复建同名文档
                let docId = isValidBlockId(item.createdDocId) ? item.createdDocId.trim() : undefined;
                if (!docId) {
                    const targetNotebook = item.notebookId?.trim()
                        || resolveDefaultAnchorNotebook(notebooks, facade.settings?.anchorNotebooks ?? [])
                        || notebooks.find((n) => !n.closed)?.id
                        || notebooks[0]?.id
                        || "";
                    if (!targetNotebook) {
                        throw new Error("暂无可用笔记本，等待内核或工作区就绪后重试");
                    }
                    const rootPrefix = sanitizeRootPrefix(resolveGleanRootPrefix(facade.settings, notebooks, targetNotebook), "");
                    const safeTitle = sanitizeDocTitleSegment(item.title, "未命名剪藏", 80);
                    const targetHPath = `${rootPrefix}/剪藏/${safeTitle}`;
                    docId = await withCreateDocSingleFlight(targetNotebook, targetHPath, async () => {
                        try {
                            const created = await createDocWithMd(targetNotebook, targetHPath, item.md);
                            if (!isValidBlockId(created)) {
                                throw new Error("createDocWithMd 返回无效文档 ID");
                            }
                            return created;
                        } catch (createErr) {
                            const recovered = await findCreatedDocInNotebook(targetNotebook, targetHPath).catch(() => null);
                            if (recovered && isValidBlockId(recovered)) {
                                return recovered;
                            }
                            throw createErr;
                        }
                    });
                    if (isValidBlockId(docId)) {
                        item.createdDocId = docId;
                        updatePendingClip(item.id, { createdDocId: docId, notebookId: targetNotebook });
                    }
                }
                if (docId && isValidBlockId(docId)) {
                    const captured = await captureDocument(facade.pluginInstance, docId, {
                        src: "manual",
                        url: item.url,
                    });
                    removePendingClip(item.id);

                    if (captured.conflict) {
                        if (!captured.attrs?.status && docId !== captured.conflict.id) {
                            await cleanupUnmarkedConflictDoc(docId);
                        }
                        summary.conflicts.push({
                            title: item.title,
                            conflictId: captured.conflict.id,
                            conflictTitle: captured.conflict.title || captured.conflict.hpath || "",
                        });
                        continue;
                    }

                    syncedCount++;
                    summary.synced.push({ docId, title: item.title });
                    lvActivity.record({
                        source: "拾遗",
                        category: "clip",
                        title: `离线剪藏已自动同步：《${item.title}》`,
                        linkBlockId: docId,
                    });
                }
            } catch (err) {
                // 临时故障绝不自动删除用户唯一正文：转为 failed-retryable 退避状态，跳过本条继续处理后续队列
                const nextRetries = (item.retryCount || 0) + 1;
                const backoffMs = Math.min(30 * 60_000, 15_000 * (2 ** Math.min(nextRetries - 1, 7)));
                const nextRetryAt = new Date(Date.now() + backoffMs).toISOString();
                const lastError = err instanceof Error ? err.message : String(err);
                try {
                    updatePendingClip(item.id, {
                        status: "failed-retryable",
                        retryCount: nextRetries,
                        lastError,
                        nextRetryAt,
                    });
                } catch {
                    // ignore storage error on metadata update
                }
                summary.retryables.push({
                    id: item.id,
                    title: item.title,
                    md: item.md,
                    retryCount: nextRetries,
                    shouldNotify: nextRetries === 1 || nextRetries % 3 === 0,
                });
                console.debug("[glean] 离线剪藏转入退避重试（继续处理后续队列）:", item.title, err);
                continue;
            }
        }
        return syncedCount;
    };

    isFlushing = true;
    let task!: Promise<number>;
    task = (async () => {
        let totalSynced = 0;
        try {
            totalSynced += await runPass(options);
            while (hasPendingReflush) {
                const nextForce = pendingReflushForce;
                hasPendingReflush = false;
                pendingReflushForce = false;
                totalSynced += await runPass({ force: nextForce });
            }
            emitFlushSummary(facade, summary);
        } finally {
            isFlushing = false;
            hasPendingReflush = false;
            pendingReflushForce = false;
            if (activeFlushPromise === task) activeFlushPromise = null;
            if (totalSynced > 0) {
                facade.notifyDataChanged();
            }
        }
        return totalSynced;
    })();
    activeFlushPromise = task;
    return task;
}

/** 安装网络恢复与切回前台的自动同步监听器 */
export function installClipSyncQueue(facade: GleanFacade): () => void {
    if (facade?.pluginInstance) {
        bindPendingClipPlugin(facade.pluginInstance);
        void hydratePendingClips(facade.pluginInstance).catch(() => undefined);
    }
    if (typeof window === "undefined") return () => {};

    const tryFlush = () => {
        void flushPendingClips(facade);
    };

    const handleOnline = () => {
        tryFlush();
    };

    const handleVisibility = () => {
        if (!document.hidden) {
            tryFlush();
        }
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);

    // 初次加载延迟尝试清理残留队列
    const initialTimer = window.setTimeout(tryFlush, 3000);

    return () => {
        window.clearTimeout(initialTimer);
        window.removeEventListener("online", handleOnline);
        document.removeEventListener("visibilitychange", handleVisibility);
    };
}
