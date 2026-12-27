/**
 * 离线/弱网剪藏暂存与静默重试队列（Mobile Spec v1 容错增强）。
 * 网络断开或内核超时失败时自动进入待同步队列，网络恢复或切回前台自动静默同步。
 */
import type { GleanFacade } from "../types.ts";
import type { GleanSettings } from "./settings.ts";
import { t, type I18nBundle } from "../libs/i18n.ts";
import { lvLaunchpad, notifyClipSuccess, lvActivity, showNotice, lvNotify, type CardNoticeOptions } from "../libs/notice.ts";
import { sanitizeDocTitleSegment, sanitizeRootPrefix } from "../domain/path-sanitize.ts";
import { newClipRequestId } from "../api/client.ts";

type CompatCardNoticeOptions = CardNoticeOptions & {
    allowMute?: boolean;
    startupDigest?: boolean;
};

export interface PendingClipCandidate {
    id: string;
    title: string;
    hpath: string;
}

export interface PendingClipItem {
    id: string;
    notebookId: string;
    title: string;
    md: string;
    url?: string;
    isUrl: boolean;
    createdAt: string;
    createdDocId?: string;
    /** 本版：createdDocId 由本次建文成功响应或凭证回查确认后才置 true；旧队列没有该标记，不得继续写入。 */
    createdDocVerified?: boolean;
    /** SY1：建文前预生成的唯一凭证（同时作为文档 ID）；旧队列没有该字段。 */
    requestId?: string;
    /** SY1：是否已经发出过建文请求；首次失败后才会进入只读凭证回查。 */
    createAttempted?: boolean;
    /** SY1 journal：首次建文尝试的实际落点，重试必须复用。 */
    requestNotebookId?: string;
    requestHPath?: string;
    retryCount?: number;
    status?: "pending" | "failed-retryable" | "needs-review";
    lastError?: string;
    nextRetryAt?: string;
    reviewReason?: "legacy-no-credential" | "create-unconfirmed" | "credential-mismatch" | "content-mismatch";
    /** 无法自证时的同路径候选；只读展示，不写入、不删除。 */
    reviewCandidates?: PendingClipCandidate[];
}

const STORAGE_KEY = "glean_pending_clip_queue";
const PLUGIN_QUEUE_FILE = "clip-sync-queue.json";
const unpersistedDrafts: PendingClipItem[] = [];

type PluginQueueStorage = {
    loadData?: (name: string) => Promise<unknown>;
    saveData?: (name: string, data: unknown) => Promise<unknown>;
    i18n?: Record<string, unknown>;
};

let boundPlugin: PluginQueueStorage | null = null;
let boundI18n: I18nBundle | null = null;
let memoryQueueMirror: PendingClipItem[] | null = null;
/** 本会话已弹过待确认通知的条目；与 item.status 解耦，避免 hydrate 先行改写状态导致通知永不出。 */
const notifiedReviewIds = new Set<string>();

function notifyQueueChanged(): void {
    try {
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
            window.dispatchEvent(new CustomEvent("glean:clip-queue-changed"));
        }
    } catch {
        // 通知失败不影响队列持久化
    }
}

export function bindPendingClipPlugin(plugin: PluginQueueStorage | null): void {
    boundPlugin = plugin;
    boundI18n = (plugin?.i18n as I18nBundle | undefined) ?? null;
}

export async function hydratePendingClips(plugin: PluginQueueStorage): Promise<PendingClipItem[]> {
    boundPlugin = plugin;
    if (plugin.i18n) boundI18n = plugin.i18n as I18nBundle;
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
    let migratedLegacy = false;
    const merged = Array.from(mergedMap.values()).map((item) => {
        // SY1 迁移：12.17 及更早的队列项没有建文凭证，无法证明 createdDocId 是本次创建，
        // 一律转 needs-review，自动同步只读回查、不写不删；由用户显式恢复为新副本。
        if (item.requestId) return item;
        migratedLegacy = true;
        return {
            ...item,
            status: "needs-review" as const,
            reviewReason: "legacy-no-credential" as const,
        };
    });
    if (merged.length > 0 || (diskReadOk && localRead.ok)) {
        memoryQueueMirror = merged.map((item) => ({ ...item }));
        if (typeof localStorage !== "undefined" && (localRead.ok || merged.length > 0)) {
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch {}
        }
        if (diskReadOk && (merged.length !== diskItems.length || migratedLegacy)) {
            void plugin.saveData?.(PLUGIN_QUEUE_FILE, merged).catch(() => undefined);
        }
        notifyQueueChanged();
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
            console.warn("[g] offline persist fail:", err);
        });
    }
    notifyQueueChanged();
}

function copyDraftToClipboard(text: string, i18n: I18nBundle | null = boundI18n): void {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text).then(() => {
            showNotice(t(i18n ?? {}, "msg.draftCopied"), 2500, "info");
        }).catch(() => {
            showNotice(t(i18n ?? {}, "msg.draftCopyFailed"), 3500, "error");
        });
    } else {
        showNotice(t(i18n ?? {}, "msg.clipboardUnsupported"), 3500, "error");
    }
}

/** 入队暂存：持久化失败或原队列读取失败绝不覆盖既有正文，保留可复制草稿并冒泡异常 */
export function enqueuePendingClip(clip: Omit<PendingClipItem, "id" | "createdAt">, i18n?: I18nBundle): PendingClipItem {
    const uiI18n = i18n ?? boundI18n ?? {};
    const item: PendingClipItem = {
        ...clip,
        id: `pend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        status: "pending",
        requestId: clip.requestId?.trim() || newClipRequestId(),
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
                title: t(uiI18n, "msg.offlinePersistFailedTitle"),
                message: t(uiI18n, "msg.offlinePersistFailedMessage", { reason }),
                level: "error",
                duration: 10000,
                allowMute: false,
                actions: [
                    {
                        label: t(uiI18n, "msg.copyDraft"),
                        primary: true,
                        onClick: () => copyDraftToClipboard(item.md, uiI18n),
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
    showNotice(t(uiI18n, "msg.offlineQueued"), 4000, "info");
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
    notifiedReviewIds.delete(id);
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

/** GL-UX-10：撤销移除时恢复同一队列条目（保留 id / 状态 / 候选与草稿正文）；读失败时绝不写空覆盖。 */
export function restorePendingClip(item: PendingClipItem): boolean {
    const read = readPendingClipsStrict();
    const current = read.ok ? read.items : (memoryQueueMirror ? memoryQueueMirror.map((i) => ({ ...i })) : null);
    if (!current) return false;
    if (current.some((entry) => entry.id === item.id)) return true;
    try {
        savePendingClips([{ ...item }, ...current]);
        return true;
    } catch {
        return false;
    }
}

/** 显式恢复入口：为无法自证的待确认条目生成全新凭证，作为新副本重新同步。
 *  只由用户点击触发；旧同名文档始终不写不删。 */
export async function retryPendingClipAsNewCopy(facade: GleanFacade, id: string): Promise<boolean> {
    const read = readPendingClipsStrict();
    const current = read.ok ? read.items : (memoryQueueMirror ? memoryQueueMirror.map((item) => ({ ...item })) : null);
    const item = current?.find((entry) => entry.id === id);
    if (!item) return false;
    const requestId = newClipRequestId();
    notifiedReviewIds.delete(id);
    if (!updatePendingClipStrict(id, {
        requestId,
        createdDocId: undefined,
        createdDocVerified: false,
        createAttempted: false,
        requestNotebookId: undefined,
        requestHPath: undefined,
        status: "pending",
        reviewReason: undefined,
        reviewCandidates: undefined,
        nextRetryAt: undefined,
        lastError: undefined,
    })) {
        showNotice(t(facade?.i18n ?? boundI18n ?? {}, "msg.pendingCopySaveFailed"), 4000, "error");
        return false;
    }
    await flushPendingClips(facade, { force: true });
    return true;
}

/** 待人工核查队列导出：集中保留标题/原因/候选/正文，供用户备份或离线改写后再重试。 */
export function exportPendingReviewMarkdown(): string {
    const items = getPendingClips().filter((item) => item.status === "needs-review");
    const lines = [
        "# 小驴拾遗 · 待核查剪藏队列",
        "",
        `- 导出时间：${new Date().toISOString()}`,
        `- 条目数：${items.length}`,
        "",
    ];
    if (items.length === 0) {
        lines.push("（当前没有待核查剪藏）");
        return lines.join("\n");
    }
    items.forEach((item, index) => {
        lines.push(`## ${index + 1}. ${item.title || "未命名文章"}`);
        lines.push("");
        lines.push(`- 队列 ID：${item.id}`);
        lines.push(`- 核查原因：${item.reviewReason ?? "unknown"}`);
        if (item.lastError) lines.push(`- 说明：${item.lastError}`);
        if (item.url) lines.push(`- 来源：${item.url}`);
        if (item.reviewCandidates?.length) {
            lines.push("- 候选：");
            for (const candidate of item.reviewCandidates) {
                lines.push(`  - ${candidate.title || candidate.hpath || candidate.id}（${candidate.id}）`);
            }
        }
        lines.push("", "### 正文", "", item.md || "（无正文）", "");
    });
    return lines.join("\n");
}

/** 集中重试待核查条目（每项都走「新建副本」独立凭证流程，复用已保留正文）。 */
export async function retryAllPendingReviewClips(facade: GleanFacade, ids?: readonly string[]): Promise<number> {
    const wanted = ids ? new Set(ids) : null;
    const items = getPendingClips().filter((item) => item.status === "needs-review" && (!wanted || wanted.has(item.id)));
    let completed = 0;
    for (const item of items) {
        if (await retryPendingClipAsNewCopy(facade, item.id)) completed += 1;
    }
    return completed;
}

let isFlushing = false;
let hasPendingReflush = false;
let pendingReflushForce = false;
let activeFlushPromise: Promise<number> | null = null;

async function cleanupUnmarkedConflictDoc(docId: string, requestId: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(docId) || !/^\d{14}-[0-9a-z]{7}$/.test(requestId)) return;
    try {
        // SY1：删除前必须自证本次凭证；读属性失败/凭证不符/已带状态时不删除。
        const { removeClipPlaceholderIfOwned } = await import("../api/client");
        await removeClipPlaceholderIfOwned(docId, requestId);
    } catch {
        // 清理冲突临时文档失败不阻断队列推进；保留文档比误删安全
    }
}

async function resolveReviewCandidates(ids: string[]): Promise<PendingClipCandidate[]> {
    if (ids.length === 0) return [];
    try {
        const { querySql } = await import("../api/client");
        const out: PendingClipCandidate[] = [];
        for (const id of ids.slice(0, 5)) {
            const rows = await querySql<{ content?: string; hpath?: string }>(
                `SELECT content, hpath FROM blocks WHERE id = '${id.replace(/'/g, "''")}' AND type = 'd' LIMIT 1`,
            ).catch(() => []);
            out.push({ id, title: rows?.[0]?.content || "", hpath: rows?.[0]?.hpath || "" });
        }
        return out;
    } catch {
        return ids.slice(0, 5).map((id) => ({ id, title: "", hpath: "" }));
    }
}

type FlushSummary = {
    synced: Array<{ docId: string; title: string }>;
    conflicts: Array<{ title: string; conflictId: string; conflictTitle: string }>;
    retryables: Array<{ id: string; title: string; md: string; retryCount: number; shouldNotify: boolean }>;
    needsReview: Array<{ id: string; title: string; reason: PendingClipItem["reviewReason"]; candidates: PendingClipCandidate[] }>;
};

function emitFlushSummary(facade: GleanFacade, summary: FlushSummary): void {
    if (summary.synced.length > 0) {
        lvLaunchpad.haptic(10);
    }

    if (summary.needsReview.length > 0) {
        try {
            const first = summary.needsReview[0]!;
            const candidate = first.candidates[0];
            const candidateLabel = candidate?.title || candidate?.hpath || candidate?.id || "";
            const extraSynced = summary.synced.length > 0 ? `；另有 ${summary.synced.length} 篇已自动同步` : "";
            const pendingReviewCount = getPendingClips().filter((item) => item.status === "needs-review").length;
            const extraReview = pendingReviewCount > 1 ? `；另有 ${pendingReviewCount - 1} 条待确认，可在读库顶部待确认条处理` : "";
            const message = candidateLabel
                ? `《${first.title}》建文结果无法确认，同名候选《${candidateLabel}》未被写入；正文已保留在队列${extraSynced}${extraReview}`
                : `《${first.title}》建文结果无法确认，正文已保留在队列；为避免误写同名旧文，未继续写入${extraSynced}${extraReview}`;
            const actions: CompatCardNoticeOptions["actions"] = [];
            if (candidate) {
                actions.push({
                    label: "查看候选",
                    primary: true,
                    onClick: () => facade.openReadingDocument(candidate.id),
                });
            }
            actions.push(
                {
                    label: "新建副本",
                    primary: !candidate,
                    onClick: () => {
                        void retryPendingClipAsNewCopy(facade, first.id);
                    },
                },
                {
                    label: "复制正文",
                    onClick: () => {
                        const item = getPendingClips().find((entry) => entry.id === first.id);
                        if (item) copyDraftToClipboard(item.md);
                    },
                },
                {
                    label: "移除队列",
                    onClick: () => {
                        discardPendingClip(first.id);
                    },
                },
            );
            const reviewCard: CompatCardNoticeOptions = {
                source: "小驴拾遗",
                category: "clip-create-unconfirmed",
                title: "剪藏未确认，已保留正文",
                message,
                level: "warn",
                duration: 12000,
                allowMute: false,
                actions,
            };
            lvNotify.card(reviewCard);
        } catch {
            // ignore
        }
        return;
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

/** 严格写入队列元数据：真实持久化失败时返回 false，调用方必须停止建文。 */
function updatePendingClipStrict(id: string, patch: Partial<PendingClipItem>): boolean {
    const read = readPendingClipsStrict();
    const current = read.ok ? read.items : (memoryQueueMirror ? memoryQueueMirror.map((i) => ({ ...i })) : null);
    if (!current) return false;
    const idx = current.findIndex((i) => i.id === id);
    if (idx === -1) return false;
    current[idx] = { ...current[idx], ...patch };
    try {
        savePendingClips(current);
        return true;
    } catch {
        return false;
    }
}

class ClipCreateUnconfirmedError extends Error {
    readonly candidates: string[];
    constructor(cause: unknown, candidates: string[]) {
        super(cause instanceof Error ? cause.message : String(cause));
        this.name = "ClipCreateUnconfirmedError";
        this.candidates = candidates;
    }
}

function resolveClipTarget(
    item: PendingClipItem,
    notebooks: Array<{ id: string; name: string; closed?: boolean }>,
    settings: GleanSettings,
    resolveDefaultAnchorNotebook: (notebooks: Array<{ id: string; name: string; closed?: boolean }>, anchors: string[]) => string | undefined,
    resolveGleanRootPrefix: (settings: GleanSettings, notebooks: Array<{ id: string; name: string }>, notebookId: string) => string,
): { notebook: string; hPath: string } {
    const notebook = item.requestNotebookId?.trim()
        || item.notebookId?.trim()
        || resolveDefaultAnchorNotebook(notebooks, settings?.anchorNotebooks ?? [])
        || notebooks.find((n) => !n.closed)?.id
        || notebooks[0]?.id
        || "";
    if (!notebook) return { notebook: "", hPath: "" };
    const rootPrefix = sanitizeRootPrefix(resolveGleanRootPrefix(settings, notebooks, notebook), "");
    const hPath = item.requestHPath?.trim()
        || `${rootPrefix}/剪藏/${sanitizeDocTitleSegment(item.title, "未命名剪藏", 80)}`;
    return { notebook, hPath };
}

async function resolveLegacyCandidates(item: PendingClipItem, notebook: string, hPath: string): Promise<string[]> {
    const ids = new Set<string>();
    if (isValidBlockIdPattern(item.createdDocId)) ids.add(item.createdDocId!.trim());
    if (notebook && hPath) {
        try {
            const { getDocIdsByHPath } = await import("../api/client");
            for (const id of await getDocIdsByHPath(notebook, hPath)) ids.add(id);
        } catch {
            // 只读候选尽力而为
        }
    }
    return [...ids];
}

function isValidBlockIdPattern(value: unknown): value is string {
    return typeof value === "string" && /^\d{14}-[0-9a-z]{7}$/.test(value.trim());
}

/** 静默刷新并重试离线队列 */
export async function flushPendingClips(facade: GleanFacade, options: { force?: boolean; isLoaded?: () => boolean } = {}): Promise<number> {
    if (facade?.pluginInstance) bindPendingClipPlugin(facade.pluginInstance);
    if (facade?.i18n) boundI18n = facade.i18n;
    const stillLoaded = (): boolean => {
        if (typeof options.isLoaded === "function") return options.isLoaded() !== false;
        const plugin = facade?.pluginInstance as { loaded?: boolean } | null | undefined;
        return plugin?.loaded !== false;
    };
    if (isFlushing) {
        hasPendingReflush = true;
        if (options.force) pendingReflushForce = true;
        if (activeFlushPromise) return activeFlushPromise;
        return 0;
    }

    const summary: FlushSummary = { synced: [], conflicts: [], retryables: [], needsReview: [] };
    // 每会话只弹一次；每次 flush 最多弹一条新卡片，其余靠 DockPanel 持久待确认条露出。
    const reportNeedsReview = (
        item: PendingClipItem,
        reason: NonNullable<PendingClipItem["reviewReason"]>,
        candidates: PendingClipCandidate[],
    ): void => {
        if (notifiedReviewIds.has(item.id) || summary.needsReview.length > 0) return;
        notifiedReviewIds.add(item.id);
        summary.needsReview.push({ id: item.id, title: item.title, reason, candidates });
    };

    const runPass = async (passOptions: { force?: boolean }): Promise<number> => {
        if (!stillLoaded()) return 0;
        const items = getPendingClips();
        if (items.length === 0) return 0;

        let syncedCount = 0;
        const {
            createDocWithMd,
            listNotebooks,
            isValidBlockId,
            findCreatedClipDoc,
            verifyClipDocOwnership,
            verifyClipDocBody,
            withCreateDocSingleFlight,
        } = await import("../api/client");
        const { captureDocument, tagClipRequestId } = await import("./clip-store");
        const { resolveDefaultAnchorNotebook, resolveGleanRootPrefix } = await import("./settings");
        const notebooks = await listNotebooks().catch(() => []);

        for (const item of items) {
            // GL-03：每行循环头检查插件是否已卸载；卸载后安全停在上个检查点，队列保留可续跑。
            if (!stillLoaded()) break;
            const wasReview = item.status === "needs-review";

            // 旧队列（12.17 及更早）没有建文凭证：自动触发路径一律不建文、不写属性、不删除。
            if (!isValidBlockIdPattern(item.requestId)) {
                const target = resolveClipTarget(item, notebooks, facade.settings, resolveDefaultAnchorNotebook, resolveGleanRootPrefix);
                const candidateIds = await resolveLegacyCandidates(item, target.notebook, target.hPath);
                const candidates = await resolveReviewCandidates(candidateIds);
                updatePendingClip(item.id, {
                    status: "needs-review",
                    reviewReason: "legacy-no-credential",
                    reviewCandidates: candidates,
                    lastError: "旧队列缺少本次建文凭证，已停止自动写入",
                    nextRetryAt: undefined,
                });
                reportNeedsReview(item, "legacy-no-credential", candidates);
                continue;
            }

            if (!passOptions.force && !wasReview && item.nextRetryAt) {
                const retryAtMs = Date.parse(item.nextRetryAt);
                if (Number.isFinite(retryAtMs) && Date.now() < retryAtMs) {
                    continue;
                }
            }

            try {
                const target = resolveClipTarget(item, notebooks, facade.settings, resolveDefaultAnchorNotebook, resolveGleanRootPrefix);
                if (!target.notebook || !target.hPath) {
                    throw new Error("暂无可用笔记本，等待内核或工作区就绪后重试");
                }
                const requestId = item.requestId!.trim();
                let docId = "";
                let verified = false;

                // 幂等复用：只信任本版确认过且仍属于本次凭证的 createdDocId；旧 ID/他人 ID 绝不复用。
                if (isValidBlockId(item.createdDocId) && item.createdDocVerified) {
                    docId = item.createdDocId.trim();
                    if (await verifyClipDocOwnership(docId, requestId)) {
                        verified = true;
                    } else {
                        const candidates = await resolveReviewCandidates([docId]);
                        updatePendingClip(item.id, {
                            status: "needs-review",
                            reviewReason: "credential-mismatch",
                            reviewCandidates: candidates,
                            lastError: "队列记录的文档不属于本次建文凭证，已停止写入",
                            nextRetryAt: undefined,
                        });
                        reportNeedsReview(item, "credential-mismatch", candidates);
                        continue;
                    }
                } else {
                    // 只有发出过建文请求的条目才做凭证回查；首次尝试看到同名旧文是正常情况，不能因此阻止建文。
                    if (item.createAttempted) {
                        const lookup = await findCreatedClipDoc(target.notebook, target.hPath, requestId);
                        if (lookup.status === "found" && lookup.docId) {
                            docId = lookup.docId;
                            verified = true;
                        } else if (lookup.status === "unverifiable") {
                            const candidates = await resolveReviewCandidates(lookup.candidates);
                            updatePendingClip(item.id, {
                                status: "needs-review",
                                reviewReason: "create-unconfirmed",
                                reviewCandidates: candidates,
                                lastError: "建文超时且无法用本次凭证确认，已保留队列",
                                nextRetryAt: undefined,
                            });
                            reportNeedsReview(item, "create-unconfirmed", candidates);
                            continue;
                        }
                    }

                    // 已进入待确认的条目只允许凭证回查命中；不再自动建文，避免响应丢失后重复。
                    if (!verified && wasReview) continue;

                    if (!verified) {
                        // 建文前先把凭证与实际落点写入 journal；持久化失败就不建文。
                        if (!updatePendingClipStrict(item.id, {
                            requestId,
                            requestNotebookId: target.notebook,
                            requestHPath: target.hPath,
                            notebookId: target.notebook,
                            createAttempted: true,
                            status: "pending",
                        })) {
                            throw new Error("队列凭证持久化失败，已停止建文");
                        }

                        try {
                            docId = await withCreateDocSingleFlight(target.notebook, target.hPath, async () => {
                                const created = await createDocWithMd(target.notebook, target.hPath, item.md, undefined, { id: requestId });
                                if (!isValidBlockId(created)) {
                                    throw new Error("createDocWithMd 返回无效文档 ID");
                                }
                                return created;
                            }, { requestId });
                        } catch (createErr) {
                            const recovered = await findCreatedClipDoc(target.notebook, target.hPath, requestId)
                                .catch(() => ({ status: "unverifiable" as const, candidates: [] as string[] }));
                            if (recovered.status === "found" && recovered.docId) {
                                docId = recovered.docId;
                            } else if (recovered.status === "unverifiable") {
                                throw new ClipCreateUnconfirmedError(createErr, recovered.candidates);
                            } else {
                                throw createErr;
                            }
                        }
                        if (!isValidBlockId(docId)) throw new Error("未能确认本次建文凭证");
                        verified = true;
                    }
                }

                if (!verified || !isValidBlockId(docId)) throw new Error("未能确认本次建文凭证");

                // 任何打标/写入前先自证归属：ID 等于预生成凭证，或文档已带本次独立凭证。
                if (!(await verifyClipDocOwnership(docId, requestId))) {
                    const candidates = await resolveReviewCandidates([docId]);
                    updatePendingClip(item.id, {
                        status: "needs-review",
                        reviewReason: "credential-mismatch",
                        reviewCandidates: candidates,
                        lastError: "收到的文档 ID 不属于本次建文凭证，已停止写入",
                        nextRetryAt: undefined,
                    });
                    reportNeedsReview(item, "credential-mismatch", candidates);
                    continue;
                }
                if (!(await verifyClipDocBody(docId, item.md))) {
                    const candidates = await resolveReviewCandidates([docId]);
                    updatePendingClip(item.id, {
                        status: "needs-review",
                        reviewReason: "content-mismatch",
                        reviewCandidates: candidates,
                        lastError: "目标文档未包含本次剪藏正文，已停止写入并保留队列",
                        nextRetryAt: undefined,
                    });
                    reportNeedsReview(item, "content-mismatch", candidates);
                    continue;
                }
                // 归属与正文都确认后才打标。
                await tagClipRequestId(docId, requestId);
                updatePendingClip(item.id, {
                    createdDocId: docId,
                    createdDocVerified: true,
                    notebookId: target.notebook,
                    requestNotebookId: target.notebook,
                    requestHPath: target.hPath,
                    status: "pending",
                });

                const captured = await captureDocument(facade.pluginInstance, docId, {
                    src: "manual",
                    url: item.url,
                });

                if (captured.conflict) {
                    if (!(await verifyClipDocOwnership(docId, requestId))) {
                        const candidates = await resolveReviewCandidates([docId]);
                        updatePendingClip(item.id, {
                            status: "needs-review",
                            reviewReason: "credential-mismatch",
                            reviewCandidates: candidates,
                            lastError: "冲突清理前凭证校验失败，已保留队列",
                            nextRetryAt: undefined,
                        });
                        reportNeedsReview(item, "credential-mismatch", candidates);
                        continue;
                    }
                    if (!captured.attrs?.status && docId !== captured.conflict.id) {
                        await cleanupUnmarkedConflictDoc(docId, requestId);
                    }
                    removePendingClip(item.id);
                    summary.conflicts.push({
                        title: item.title,
                        conflictId: captured.conflict.id,
                        conflictTitle: captured.conflict.title || captured.conflict.hpath || "",
                    });
                    continue;
                }

                if (!(await verifyClipDocOwnership(docId, requestId))) {
                    const candidates = await resolveReviewCandidates([docId]);
                    updatePendingClip(item.id, {
                        status: "needs-review",
                        reviewReason: "credential-mismatch",
                        reviewCandidates: candidates,
                        lastError: "出队前凭证校验失败，已保留队列",
                        nextRetryAt: undefined,
                    });
                    reportNeedsReview(item, "credential-mismatch", candidates);
                    continue;
                }
                if (!(await verifyClipDocBody(docId, item.md))) {
                    const candidates = await resolveReviewCandidates([docId]);
                    updatePendingClip(item.id, {
                        status: "needs-review",
                        reviewReason: "content-mismatch",
                        reviewCandidates: candidates,
                        lastError: "出队前正文校验失败，已保留队列",
                        nextRetryAt: undefined,
                    });
                    reportNeedsReview(item, "content-mismatch", candidates);
                    continue;
                }
                removePendingClip(item.id);
                syncedCount++;
                summary.synced.push({ docId, title: item.title });
                lvActivity.record({
                    source: "拾遗",
                    category: "clip",
                    title: `离线剪藏已自动同步：《${item.title}》`,
                    linkBlockId: docId,
                });
            } catch (err) {
                if (err instanceof ClipCreateUnconfirmedError) {
                    const candidates = await resolveReviewCandidates(err.candidates);
                    updatePendingClip(item.id, {
                        status: "needs-review",
                        reviewReason: "create-unconfirmed",
                        reviewCandidates: candidates,
                        lastError: err.message || "建文超时且无法确认",
                        nextRetryAt: undefined,
                    });
                    reportNeedsReview(item, "create-unconfirmed", candidates);
                    continue;
                }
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
                console.debug("[g] offline retry:", item.title, err);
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
            while (hasPendingReflush && stillLoaded()) {
                const nextForce = pendingReflushForce;
                hasPendingReflush = false;
                pendingReflushForce = false;
                totalSynced += await runPass({ force: nextForce });
            }
            if (stillLoaded()) emitFlushSummary(facade, summary);
        } finally {
            isFlushing = false;
            hasPendingReflush = false;
            pendingReflushForce = false;
            if (activeFlushPromise === task) activeFlushPromise = null;
            if (totalSynced > 0 && stillLoaded()) {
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
    if (facade?.i18n) boundI18n = facade.i18n;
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
        boundI18n = null;
        boundPlugin = null;
    };
}
