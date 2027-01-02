/**
 * 摘录制卡服务（T-3243，D-0090）：引文/选中文本 → 可编辑草稿 → 明确确认 → 列表项闪卡。
 * 牌组与宿主文档按名找回；已有用户宿主不改 internal，登记失败只重试确切卡块 ID。
 * 初始卡面本地构造；默认关闭的 AI 问答仅生成草稿，共享队列、额度与当前通道。
 */
import type { Plugin } from "siyuan";
import { insertBlockDomIds, createDocWithMd, newNodeId, querySql } from "../api/client";
import { addRiffCards, createRiffDeck, getRiffDecks, type RiffDeck } from "../api/riff";
import { queryCardsReadonly } from "./cardsReadonlyBridge.ts";
import {
    buildFlashcardDom, buildInPlaceFlashcardAttrs, buildQuoteCard, buildQuestionCardPrompt,
    canUseInPlaceFlashcard, parseQuestionCard, validateFlashcard, validateInPlaceRiffTitle,
    type FlashcardContent, type FlashcardMode, type FlashcardSource, type FlashcardValidation,
} from "../domain/flashcard";
import { readBlockCardedState, verifyInPlaceFlashcardAttrs, writeClip, writeInPlaceFlashcardAttrs } from "./clip-store";
import { assertNotebookWritable, assertOwnersWritable, EncryptedNotebookError } from "./encrypted-notebook";
import { withDocLock } from "../libs/notice.ts";
import { activeAiSettings, aiQuotaAvailable, callLLM, enqueueEnrich, logAiEvent, recordAiUsage, type AiCallFailure } from "./enrich-service";
import { resolveGleanRootPrefix, type GleanSettings } from "./settings";
import {
    advanceFlashcardRecovery, createFlashcardRecovery, FLASHCARD_RECOVERY_FILE, parseFlashcardRecovery,
    type FlashcardRecovery,
} from "../domain/flashcard-recovery";

const DECK_NAME = "拾遗卡片";
const DECK_DOC_TITLE = "拾遗卡片";
const NODE_ID_PATTERN = /^\d{14}-[0-9a-z]{7}$/;
const deckSetups = new WeakMap<Plugin, Promise<unknown>>();

export interface FlashcardSession {
    source: Readonly<FlashcardSource>;
    draft: FlashcardContent;
    state: "ready" | "inserted" | "saved" | "unknown";
    deckId: string;
    hostDocId: string;
    cardBlockId: string;
    busy: boolean;
    cancelled: boolean;
}

export type FlashcardSaveReason = FlashcardValidation | "noBlockId" | "busy" | "cancelled" | "sourceChanged" | "readFailed" | "setupFailed" | "registerFailed" | "insertUnknown" | "recoveryPending" | "recoveryReadFailed" | "checkpointFailed" | "readbackFailed" | "encryptedNotebook";
export interface FlashcardSaveOutcome {
    ok: boolean;
    mode?: FlashcardMode;
    reason?: FlashcardSaveReason;
    cardBlockId?: string;
    hostDocId?: string;
    deckId?: string;
    /** reason="encryptedNotebook" 时命中的加密笔记本名称，供 UI 提示定位。 */
    notebookName?: string;
}

export type QuestionCardReason = "off" | "cap" | "invalid" | "error" | "busy" | "cancelled" | "sourceChanged" | "readFailed" | AiCallFailure;

export type FlashcardRecoveryReason = "invalid" | "readFailed" | "missing" | "sourceChanged" | "needsConfirm" | "registerFailed" | "readbackFailed" | "checkpointFailed" | "clearFailed";
export interface FlashcardRecoveryResult {
    ok: boolean;
    reason?: FlashcardRecoveryReason;
    recovery?: FlashcardRecovery;
    registered?: boolean;
}

export class FlashcardRecoveryError extends Error {
    readonly reason: FlashcardRecoveryReason;
    constructor(reason: FlashcardRecoveryReason) { super(reason); this.reason = reason; }
}

function checkStorageResponse(response: unknown): void {
    if (response && typeof response === "object" && "code" in response && (response as { code: unknown }).code !== 0) throw new Error("flashcard recovery storage rejected");
}

export async function loadFlashcardRecovery(plugin: Plugin): Promise<FlashcardRecovery | null> {
    let raw: unknown;
    try { raw = await plugin.loadData(FLASHCARD_RECOVERY_FILE); } catch { throw new FlashcardRecoveryError("readFailed"); }
    try { return parseFlashcardRecovery(raw); } catch { throw new FlashcardRecoveryError("invalid"); }
}

export async function saveFlashcardRecovery(plugin: Plugin, recovery: FlashcardRecovery): Promise<FlashcardRecovery> {
    const copy = parseFlashcardRecovery(recovery);
    if (!copy) throw new FlashcardRecoveryError("invalid");
    try {
        checkStorageResponse(await plugin.saveData(FLASHCARD_RECOVERY_FILE, copy));
        const readback = parseFlashcardRecovery(await plugin.loadData(FLASHCARD_RECOVERY_FILE));
        if (JSON.stringify(readback) !== JSON.stringify(copy)) throw new Error("flashcard recovery readback changed");
        return copy;
    } catch (error) {
        if (error instanceof FlashcardRecoveryError) throw error;
        throw new FlashcardRecoveryError("checkpointFailed");
    }
}

export async function clearFlashcardRecovery(plugin: Plugin, confirmed = false): Promise<void> {
    if (!confirmed) throw new FlashcardRecoveryError("clearFailed");
    try {
        checkStorageResponse(await plugin.removeData(FLASHCARD_RECOVERY_FILE));
        if (parseFlashcardRecovery(await plugin.loadData(FLASHCARD_RECOVERY_FILE)) !== null) throw new Error("flashcard recovery remains");
    } catch (error) {
        if (error instanceof FlashcardRecoveryError) throw error;
        throw new FlashcardRecoveryError("clearFailed");
    }
}

async function exactCardExists(recovery: FlashcardRecovery): Promise<boolean> {
    let rows: Array<{ id: string; root_id: string; type: string }>;
    try {
        rows = await querySql<{ id: string; root_id: string; type: string }>(`SELECT id, root_id, type FROM blocks WHERE id='${recovery.cardBlockId}' LIMIT 1`);
    } catch { throw new FlashcardRecoveryError("readFailed"); }
    // 独立卡片只认宿主文档里的列表项；原位制卡认来源文档里的任意正文块（排除文档根本身）。
    return rows.some((row) => row.id === recovery.cardBlockId && row.root_id === recovery.hostDocId
        && (recovery.mode === "in-place" ? row.type !== "d" : row.type === "i"));
}

async function resumeInPlaceFlashcardRecovery(plugin: Plugin, recovery: FlashcardRecovery): Promise<FlashcardRecoveryResult> {
    const state = await readBlockCardedState(recovery.cardBlockId);
    if (!state.riffTitle || (state.carded && state.source !== "siyuan-glean")) {
        // 不把其他插件/旧卡的原位提问认领为拾遗卡片；回到原文重新确认后由预览写入。
        return { ok: false, reason: "needsConfirm", recovery };
    }
    try {
        await addRiffCards(recovery.deckId, [recovery.cardBlockId]);
    } catch {
        return { ok: false, reason: "registerFailed", recovery };
    }
    if (recovery.phase === "insert-intent") {
        try {
            recovery = await saveFlashcardRecovery(plugin, advanceFlashcardRecovery(recovery, "inserted"));
        } catch {
            return { ok: false, reason: "checkpointFailed", recovery };
        }
    }
    const attrs = buildInPlaceFlashcardAttrs(state.riffTitle);
    try {
        await writeInPlaceFlashcardAttrs(recovery.cardBlockId, attrs);
    } catch {
        return { ok: false, reason: "checkpointFailed", recovery };
    }
    if (!(await verifyInPlaceFlashcardAttrs(recovery.cardBlockId, attrs))) {
        return { ok: false, reason: "readbackFailed", recovery };
    }
    const registered = advanceFlashcardRecovery(recovery, "registered");
    try {
        recovery = await saveFlashcardRecovery(plugin, registered);
    } catch {
        return { ok: false, reason: "checkpointFailed", recovery: registered, registered: true };
    }
    try {
        await clearFlashcardRecovery(plugin, true);
    } catch {
        return { ok: false, reason: "clearFailed", recovery, registered: true };
    }
    return { ok: true, recovery, registered: true };
}

export async function resumeFlashcardRecovery(plugin: Plugin): Promise<FlashcardRecoveryResult> {
    let recovery = await loadFlashcardRecovery(plugin);
    if (!recovery) return { ok: true };
    if (recovery.phase === "registered") {
        await clearFlashcardRecovery(plugin, true);
        return { ok: true, recovery, registered: true };
    }
    if (!(await exactCardExists(recovery))) {
        return { ok: false, reason: recovery.mode === "in-place" ? "sourceChanged" : "missing", recovery };
    }
    if (recovery.mode === "in-place") return resumeInPlaceFlashcardRecovery(plugin, recovery);
    if (recovery.phase === "insert-intent") {
        recovery = await saveFlashcardRecovery(plugin, advanceFlashcardRecovery(recovery, "inserted"));
    }
    try {
        await addRiffCards(recovery.deckId, [recovery.cardBlockId]);
    } catch {
        return { ok: false, reason: "registerFailed", recovery };
    }
    const registered = advanceFlashcardRecovery(recovery, "registered");
    try {
        recovery = await saveFlashcardRecovery(plugin, registered);
    } catch {
        return { ok: false, reason: "checkpointFailed", recovery: registered, registered: true };
    }
    try {
        await clearFlashcardRecovery(plugin, true);
    } catch {
        return { ok: false, reason: "clearFailed", recovery, registered: true };
    }
    return { ok: true, recovery, registered: true };
}

export function createFlashcardSession(source: FlashcardSource): FlashcardSession {
    return {
        source: Object.freeze({ ...source }),
        draft: buildQuoteCard(source.title, source.quote),
        state: "ready", deckId: "", hostDocId: "", cardBlockId: "", busy: false, cancelled: false,
    };
}

export function cancelFlashcardSession(session: FlashcardSession): void {
    session.cancelled = true;
}

export function questionCardEnabled(settings: GleanSettings): boolean {
    return settings.ai.questionCardEnabled === true;
}

async function verifySource(source: FlashcardSource): Promise<"sourceChanged" | "readFailed" | null> {
    if ((source.docId && !NODE_ID_PATTERN.test(source.docId)) || (source.blockId && (!NODE_ID_PATTERN.test(source.blockId) || !source.docId))) return "sourceChanged";
    if (!source.docId) return null;
    try {
        const documents = await querySql<{ id: string; type: string }>(`SELECT id, type FROM blocks WHERE id='${source.docId}' LIMIT 1`);
        if (documents[0]?.id !== source.docId || documents[0]?.type !== "d") return "sourceChanged";
        if (source.blockId) {
            const blocks = await querySql<{ id: string; root_id: string }>(`SELECT id, root_id FROM blocks WHERE id='${source.blockId}' LIMIT 1`);
            if (blocks[0]?.id !== source.blockId || blocks[0]?.root_id !== source.docId) return "sourceChanged";
        }
        return null;
    } catch {
        return "readFailed";
    }
}

export interface DeckContext {
    deckId: string;
    hostDocId: string;
}

/** 找回/创建"拾遗卡片"牌组与宿主文档（幂等）。 */
export async function ensureFlashcardDeck(settings: GleanSettings, plugin: Plugin): Promise<DeckContext> {
    const previous = deckSetups.get(plugin) ?? Promise.resolve();
    const pending = previous.then(() => prepareFlashcardDeck(settings, plugin), () => prepareFlashcardDeck(settings, plugin));
    deckSetups.set(plugin, pending);
    try {
        return await pending;
    } finally {
        if (deckSetups.get(plugin) === pending) deckSetups.delete(plugin);
    }
}

async function prepareFlashcardDeck(settings: GleanSettings, plugin: Plugin): Promise<DeckContext> {
    const notebookId = settings.anchorNotebooks[0];
    if (!notebookId) throw new Error("请先设置读库笔记本");
    // 3.9 加密本准入：卡片宿主文档要写在读库笔记本里，加密本一律拒绝。
    await assertNotebookWritable(notebookId);

    const decks = await getRiffDecks();
    let deck = decks.find((item) => item.name === DECK_NAME);
    if (!deck) deck = await createRiffDeck(DECK_NAME);
    if (!deck || typeof deck.id !== "string" || !deck.id.trim()) throw new Error("牌组 ID 无效");

    const existing = await querySql<{ id: string }>(`SELECT id FROM blocks WHERE type='d' AND box='${notebookId.replace(/'/g, "'" + "'")}' AND content='${DECK_DOC_TITLE}' LIMIT 1`);
    let hostDocId = existing[0]?.id ?? "";
    if (!hostDocId) {
        const clientMod = await import("../api/client").catch(() => null);
        const notebooks = typeof clientMod?.listNotebooks === "function" ? await clientMod.listNotebooks().catch(() => []) : [];
        const rootPrefix = resolveGleanRootPrefix(settings, notebooks, notebookId);
        hostDocId = await createDocWithMd(notebookId, `${rootPrefix}/${DECK_DOC_TITLE}`, `# ${DECK_DOC_TITLE}\n\n`);
        if (!NODE_ID_PATTERN.test(hostDocId)) throw new Error("创建拾遗卡片宿主文档失败");
        // 宿主只是插件容器，不应进入“待确认候选”；属性写入统一经 clip-store。
        await writeClip(plugin, hostDocId, { internal: true });
    }
    if (!NODE_ID_PATTERN.test(hostDocId)) throw new Error("宿主文档 ID 无效");
    return { deckId: deck.id, hostDocId };
}

export async function draftQuestionCard(
    plugin: Plugin,
    session: FlashcardSession,
    settings: GleanSettings,
    options: { signal?: AbortSignal } = {},
): Promise<{ ok: boolean; reason?: QuestionCardReason; policyReason?: string }> {
    if (!questionCardEnabled(activeAiSettings(plugin, settings))) return { ok: false, reason: "off" };
    if (session.cancelled || options.signal?.aborted) return { ok: false, reason: "cancelled" };
    if (session.busy || session.state !== "ready") return { ok: false, reason: "busy" };
    const prompt = buildQuestionCardPrompt(session.source);
    if (!prompt) return { ok: false, reason: "invalid" };
    session.busy = true;
    try {
        return await enqueueEnrich(async () => {
            if (session.cancelled || options.signal?.aborted) return { ok: false, reason: "cancelled" as const };
            if (!questionCardEnabled(activeAiSettings(plugin, settings))) return { ok: false, reason: "off" as const };
            const sourceIssue = await verifySource(session.source);
            if (sourceIssue) return { ok: false, reason: sourceIssue };
            if (!questionCardEnabled(activeAiSettings(plugin, settings))) return { ok: false, reason: "off" as const };
            if (!(await aiQuotaAvailable(plugin, activeAiSettings(plugin, settings)))) return { ok: false, reason: "cap" as const };
            if (session.cancelled || options.signal?.aborted) return { ok: false, reason: "cancelled" as const };
            const currentSettings = activeAiSettings(plugin, settings);
            if (!questionCardEnabled(currentSettings)) return { ok: false, reason: "off" as const };
            const outcome = await callLLM(plugin, currentSettings, prompt, {
                priority: "high",
                ...(options.signal ? { signal: options.signal } : {}),
            });
            if (outcome.aborted || options.signal?.aborted) return { ok: false, reason: "cancelled" as const };
            if (!outcome.ok) return { ok: false, reason: outcome.failure ?? "error" as const, ...(outcome.policyReason ? { policyReason: outcome.policyReason } : {}) };
            try {
                await recordAiUsage(plugin);
            } catch (err) {
                console.warn("[glean] 闪卡 AI 问答用量记账失败（已隔离，不影响草稿生成）:", err);
            }
            if (session.cancelled || options.signal?.aborted) return { ok: false, reason: "cancelled" as const };
            if (!questionCardEnabled(activeAiSettings(plugin, settings))) return { ok: false, reason: "off" as const };
            const finalSourceIssue = await verifySource(session.source);
            if (finalSourceIssue) return { ok: false, reason: finalSourceIssue };
            if (session.cancelled) return { ok: false, reason: "cancelled" as const };
            if (!questionCardEnabled(activeAiSettings(plugin, settings))) return { ok: false, reason: "off" as const };
            const draft = parseQuestionCard(outcome.text);
            if (!draft) return { ok: false, reason: "invalid" as const };
            const sourceTitle = session.source.title.trim();
            const sourceRef = session.source.docId ? `(( ${session.source.docId} '《${sourceTitle || "来源文档"}》' ))` : "";
            const sourceLink = session.source.docId ? `siyuan://blocks/${session.source.docId}` : "";
            const refCombined = sourceRef ? `${sourceRef} [↗](${sourceLink})` : sourceLink;
            draft.back = [draft.back, sourceTitle ? `《${sourceTitle}》` : "", refCombined].filter(Boolean).join("\n\n");
            if (validateFlashcard(draft)) return { ok: false, reason: "invalid" as const };
            session.draft = draft;
            return { ok: true };
        });
    } catch {
        await logAiEvent(plugin, session.source.docId ?? "", "question-card", "Question card unavailable");
        return { ok: false, reason: "error" };
    } finally {
        session.busy = false;
    }
}

export async function confirmFlashcard(
    plugin: Plugin,
    session: FlashcardSession,
    settings: GleanSettings,
    content: FlashcardContent,
): Promise<FlashcardSaveOutcome> {
    if (session.busy) return { ok: false, reason: "busy" };
    if (session.state === "saved") return { ok: true, cardBlockId: session.cardBlockId, hostDocId: session.hostDocId };
    if (session.state === "unknown") return { ok: false, reason: "insertUnknown", hostDocId: session.hostDocId };
    if (session.cancelled) return { ok: false, reason: "cancelled" };
    const issue = validateFlashcard(content);
    if (session.state === "ready" && issue) return { ok: false, reason: issue };
    session.busy = true;
    try {
        if (session.state === "ready") {
            let existingRecovery: FlashcardRecovery | null;
            try { existingRecovery = await loadFlashcardRecovery(plugin); } catch { return { ok: false, reason: "recoveryReadFailed" }; }
            if (existingRecovery) return { ok: false, reason: "recoveryPending", hostDocId: existingRecovery.hostDocId, cardBlockId: existingRecovery.cardBlockId };
            const draft = { front: content.front.trim(), back: content.back.trim() };
            const sourceIssue = await verifySource(session.source);
            if (sourceIssue) return { ok: false, reason: sourceIssue };
            if (session.cancelled) return { ok: false, reason: "cancelled" };
            try {
                const context = await ensureFlashcardDeck(settings, plugin);
                session.deckId = context.deckId;
                session.hostDocId = context.hostDocId;
            } catch (error) {
                // 加密笔记本单独给出可读原因（内核 3.9 起拒绝闪卡/资源写入）
                if (error instanceof EncryptedNotebookError) {
                    return { ok: false, reason: "encryptedNotebook", notebookName: error.notebookName };
                }
                return { ok: false, reason: "setupFailed" };
            }
            if (session.cancelled) return { ok: false, reason: "cancelled" };
            const finalSourceIssue = await verifySource(session.source);
            if (finalSourceIssue) return { ok: false, reason: finalSourceIssue };
            if (session.cancelled) return { ok: false, reason: "cancelled" };
            const requestedId = newNodeId();
            session.cardBlockId = requestedId;
            let recovery: FlashcardRecovery;
            try {
                recovery = await saveFlashcardRecovery(plugin, createFlashcardRecovery(session.deckId, session.hostDocId, requestedId));
            } catch {
                return { ok: false, reason: "checkpointFailed", hostDocId: session.hostDocId, cardBlockId: requestedId };
            }
            try {
                await withDocLock(session.hostDocId, async () => {
                    await insertBlockDomIds(session.hostDocId, buildFlashcardDom(draft.front, draft.back, requestedId));
                });
                session.draft = draft;
                session.state = "inserted";
            } catch {
                session.state = "unknown";
                return { ok: false, reason: "insertUnknown", hostDocId: session.hostDocId };
            }
            try {
                recovery = await saveFlashcardRecovery(plugin, advanceFlashcardRecovery(recovery, "inserted"));
            } catch {
                return { ok: false, reason: "checkpointFailed", cardBlockId: session.cardBlockId, hostDocId: session.hostDocId };
            }
        }
        let recovery: FlashcardRecovery | null;
        try {
            recovery = await loadFlashcardRecovery(plugin);
            if (!recovery || recovery.cardBlockId !== session.cardBlockId || recovery.hostDocId !== session.hostDocId || recovery.deckId !== session.deckId) {
                return { ok: false, reason: "recoveryReadFailed", cardBlockId: session.cardBlockId, hostDocId: session.hostDocId };
            }
            if (recovery.phase === "insert-intent") recovery = await saveFlashcardRecovery(plugin, advanceFlashcardRecovery(recovery, "inserted"));
        } catch (error) {
            return { ok: false, reason: error instanceof FlashcardRecoveryError && error.reason === "checkpointFailed" ? "checkpointFailed" : "recoveryReadFailed", cardBlockId: session.cardBlockId, hostDocId: session.hostDocId };
        }
        try {
            await addRiffCards(session.deckId, [session.cardBlockId]);
            session.state = "saved";
            try {
                await saveFlashcardRecovery(plugin, advanceFlashcardRecovery(recovery, "registered"));
                await clearFlashcardRecovery(plugin, true);
            } catch {
                // 登记已成功；保留已登记检查点供设置页清理，避免把成功误报为失败。
            }
            if (session.source?.docId) {
                void queryCardsReadonly({ docID: session.source.docId, pageSize: 20 }).catch(() => null);
            }
            return { ok: true, cardBlockId: session.cardBlockId, hostDocId: session.hostDocId };
        } catch {
            return { ok: false, reason: "registerFailed", cardBlockId: session.cardBlockId, hostDocId: session.hostDocId };
        }
    } finally {
        session.busy = false;
    }
}

export async function listAvailableRiffDecks(): Promise<RiffDeck[]> {
    return getRiffDecks().catch(() => []);
}

/** 仅解析或创建目标 Riff 卡组（原位属性制卡免建独立宿主文档）。 */
export async function ensureRiffDeckOnly(
    settings: GleanSettings,
    deckNameOverride?: string,
): Promise<{ deckId: string; deckName: string }> {
    const targetName = (deckNameOverride || settings.integration?.flashcardDeck || DECK_NAME).trim() || DECK_NAME;
    const decks = await getRiffDecks();
    let deck = decks.find((item) => item.name === targetName);
    if (!deck) deck = await createRiffDeck(targetName);
    if (!deck || typeof deck.id !== "string" || !deck.id.trim()) throw new Error("牌组 ID 无效");
    return { deckId: deck.id, deckName: deck.name || targetName };
}

/**
 * 原位属性制卡（免迁独立文档闭环）：
 * 严禁篡改原文 Markdown，直接向已有思源块写入 custom-riff-title 与 custom-lv-source="siyuan-glean"，
 * 并调用思源 Riff addRiffCards 将原块直接加入复习卡组。
 */
export async function confirmInPlaceFlashcard(
    plugin: Plugin,
    session: FlashcardSession,
    settings: GleanSettings,
    input: { front: string; deckId?: string; deckName?: string },
): Promise<FlashcardSaveOutcome> {
    if (session.busy) return { ok: false, mode: "in-place", reason: "busy" };
    if (session.state === "saved") {
        return { ok: true, mode: "in-place", cardBlockId: session.cardBlockId, hostDocId: session.hostDocId, deckId: session.deckId };
    }
    if (session.cancelled) return { ok: false, mode: "in-place", reason: "cancelled" };
    if (!canUseInPlaceFlashcard(session.source)) {
        return { ok: false, mode: "in-place", reason: "noBlockId" };
    }
    const frontIssue = validateInPlaceRiffTitle(input.front);
    if (frontIssue) return { ok: false, mode: "in-place", reason: frontIssue };

    const blockId = session.source.blockId!;
    const docId = session.source.docId ?? "";
    // 3.9 加密本准入：原位制卡会写块属性并登记 Riff，来源块在加密本内时直接拒绝。
    try {
        await assertOwnersWritable([blockId]);
    } catch (error) {
        if (error instanceof EncryptedNotebookError) {
            return { ok: false, mode: "in-place", reason: "encryptedNotebook", notebookName: error.notebookName };
        }
        // 判定失败放行，交给内核兜底
    }
    session.busy = true;
    try {
        const sourceIssue = await verifySource(session.source);
        if (sourceIssue) return { ok: false, mode: "in-place", reason: sourceIssue };
        if (session.cancelled) return { ok: false, mode: "in-place", reason: "cancelled" };

        // 已有恢复记录只能续做同一来源块；其他来源的未完成记录必须先由用户核对/清理。
        let recovery: FlashcardRecovery | null = null;
        if (docId) {
            try {
                recovery = await loadFlashcardRecovery(plugin);
            } catch {
                return { ok: false, mode: "in-place", reason: "recoveryReadFailed" };
            }
            if (recovery && !(recovery.mode === "in-place" && recovery.cardBlockId === blockId && recovery.hostDocId === docId)) {
                return {
                    ok: false, mode: "in-place", reason: "recoveryPending",
                    cardBlockId: recovery.cardBlockId, hostDocId: recovery.hostDocId, deckId: recovery.deckId,
                };
            }
        }
        let targetDeckId = recovery?.deckId || input.deckId?.trim() || "";
        if (!targetDeckId) {
            try {
                const resolved = await ensureRiffDeckOnly(settings, input.deckName);
                targetDeckId = resolved.deckId;
            } catch {
                return { ok: false, mode: "in-place", reason: "setupFailed" };
            }
        }
        // 取消或来源变化必须发生在检查点落盘之前，否则会留下无人可续的 insert-intent 记录。
        if (session.cancelled) return { ok: false, mode: "in-place", reason: "cancelled" };
        const finalSourceIssue = await verifySource(session.source);
        if (finalSourceIssue) return { ok: false, mode: "in-place", reason: finalSourceIssue };
        if (!recovery && docId) {
            try {
                recovery = await saveFlashcardRecovery(plugin, createFlashcardRecovery(targetDeckId, docId, blockId, new Date(), "in-place"));
            } catch {
                return { ok: false, mode: "in-place", reason: "checkpointFailed" };
            }
        }

        session.deckId = targetDeckId;
        session.hostDocId = docId;
        session.cardBlockId = blockId;
        // 入组：V2 先按块反查已有卡，同一源和同一卡组只复用一张卡。
        try {
            await addRiffCards(targetDeckId, [blockId]);
        } catch {
            return { ok: false, mode: "in-place", reason: "registerFailed", cardBlockId: blockId, hostDocId: docId, deckId: targetDeckId };
        }
        session.state = "inserted";
        if (recovery && recovery.phase === "insert-intent") {
            try {
                recovery = await saveFlashcardRecovery(plugin, advanceFlashcardRecovery(recovery, "inserted"));
            } catch {
                return { ok: false, mode: "in-place", reason: "checkpointFailed", cardBlockId: blockId, hostDocId: docId, deckId: targetDeckId };
            }
        }

        const attrs = buildInPlaceFlashcardAttrs(input.front);
        try {
            await writeInPlaceFlashcardAttrs(blockId, attrs);
        } catch {
            return { ok: false, mode: "in-place", reason: "checkpointFailed", cardBlockId: blockId, hostDocId: docId, deckId: targetDeckId };
        }
        if (!(await verifyInPlaceFlashcardAttrs(blockId, attrs))) {
            return { ok: false, mode: "in-place", reason: "readbackFailed", cardBlockId: blockId, hostDocId: docId, deckId: targetDeckId };
        }

        session.draft = { front: input.front.trim(), back: session.draft.back };
        session.state = "saved";
        if (recovery) {
            try {
                await saveFlashcardRecovery(plugin, advanceFlashcardRecovery(recovery, "registered"));
                await clearFlashcardRecovery(plugin, true);
            } catch {
                // 已入组且属性回读通过；保留检查点供设置页清理，不把成功误报为失败。
            }
        }
        return {
            ok: true,
            mode: "in-place",
            cardBlockId: blockId,
            hostDocId: docId,
            deckId: targetDeckId,
        };
    } finally {
        session.busy = false;
    }
}

/** 制作一张回顾卡：正面=引文提示句，背面=完整引文+来源。返回卡片块 ID。 */
export async function makeQuoteCard(
    settings: GleanSettings,
    docTitle: string,
    quote: string,
    plugin: Plugin,
): Promise<{ cardBlockId: string }> {
    const session = createFlashcardSession({ title: docTitle, quote });
    const outcome = await confirmFlashcard(plugin, session, settings, session.draft);
    if (!outcome.ok || !outcome.cardBlockId) throw new Error(outcome.reason ?? "制卡失败");
    return { cardBlockId: outcome.cardBlockId };
}
