/**
 * 高亮转闪卡流水线服务（Highlight-to-Flashcard Pipeline Service）。
 * 优先通过 lvAutomation.trigger("siyuan-glean", "create-card-request", payload) 全生态广播，
 * 仅当闪卡确实未安装（bridge unavailable）时才降级为复制闪卡 Markdown 到剪贴板；
 * 被拒绝、版本过旧、未就绪与身份冲突都必须如实告知，绝不能覆盖剪贴板或谎报成功。
 */
import { showMessage } from "../libs/notice";
import type { GleanFacade } from "../types.ts";
import { t } from "../libs/i18n.ts";
import { lvLaunchpad, lvActivity } from "../libs/notice.ts";
import { createCardSafely } from "../libs/ecosystem-bridge-kit.ts";
import { getGleanBridgeCallerProof } from "./bridge-caller-proof.ts";
import { extractDeliveryKey } from "../domain/extract-delivery.ts";
import { DEFAULT_FLASHCARD_DECK_NAME, formatFlashcardMarkdown, type HighlightFlashcardPayload } from "../domain/highlight-pipeline.ts";
import { markHighlightCarded } from "./clip-store.ts";
import { assertOwnersWritable, EncryptedNotebookError } from "./encrypted-notebook.ts";

export interface PipelineDispatchResult {
    success: boolean;
    mode: "automated" | "clipboard" | "failed";
}

/**
 * 与闪卡 `intakeIdentity` 同口径的请求身份：sourceDocId + sourceBlockId + 正文 + tags。
 * 旧实现丢失 docId 与 tags，同一划线从阅读器/摘录墙两个入口制卡时会命中同一 key
 * 但 identity 不同，闪卡判 request-conflict，再被降级逻辑误报成「未安装」。
 */
function buildCardRequestId(payload: HighlightFlashcardPayload): string {
    const text = [
        payload.front.trim(),
        payload.back.trim(),
        ...(payload.tags ?? []).map((tag) => String(tag ?? "").trim()).filter(Boolean),
    ].join("\u0001");
    return extractDeliveryKey((payload.sourceDocId ?? "").trim(), payload.sourceBlockId.trim(), text);
}

/** 联动失败的如实提示键；`unavailable`（真未安装）不在其中，只有它允许剪贴板降级。 */
const FAILURE_MESSAGE_KEYS: Record<string, string> = {
    rejected: "pipeline.cardRejected",
    unsupported: "pipeline.cardUnsupported",
    not_ready: "pipeline.cardNotReady",
    applied: "pipeline.cardFailed",
};

export async function dispatchHighlightToFlashcard(
    facade: GleanFacade,
    payload: HighlightFlashcardPayload
): Promise<PipelineDispatchResult> {
    const i18n = facade.i18n;

    // 3.9 加密本准入：来源块/文档在加密本内时不派发制卡请求，给出可读提示后返回。
    try {
        await assertOwnersWritable([
            payload.sourceBlockId,
            payload.sourceDocId ?? "",
        ].filter(Boolean));
    } catch (error) {
        if (error instanceof EncryptedNotebookError) {
            showMessage(t(i18n, "pipeline.cardEncryptedNotebook", { name: error.notebookName }), 3600);
            return { success: false, mode: "failed" };
        }
        // 判定失败放行，交给闪卡端与内核兜底
    }

    const targetDeckName = (
        payload.deckName
        || facade.settings?.integration?.flashcardDeck
        || DEFAULT_FLASHCARD_DECK_NAME
    ).trim() || DEFAULT_FLASHCARD_DECK_NAME;

    const receipt = await createCardSafely({ front: payload.front, back: payload.back,
        tags: payload.tags, sourceBlockId: payload.sourceBlockId,
        ...(payload.sourceDocId ? { sourceDocId: payload.sourceDocId } : {}),
        deckName: targetDeckName,
        requestId: buildCardRequestId(payload),
        callerProof: getGleanBridgeCallerProof() });
    if (receipt.ok && receipt.createdBlockID) {
        try {
            await markHighlightCarded(payload.sourceBlockId);
        } catch {
            // 持久化属性失败不阻断已成功派发的闪卡回执
        }
        lvLaunchpad?.haptic?.(10);
        lvActivity?.record?.({ source: "拾遗", category: "clip", title: `高亮转闪卡: ${payload.sourceTitle}`, linkBlockId: receipt.createdBlockID });
        showMessage(t(i18n, "pipeline.cardCreatedSuccess"), 2500);
        return { success: true, mode: "automated" };
    }
    if (receipt.state === "unknown") {
        showMessage(t(i18n, "reader.extractPending"), 4000);
        return { success: false, mode: "failed" };
    }
    // 只有「闪卡未安装」才降级剪贴板；rejected/unsupported/not_ready 等失败必须如实提示且不碰剪贴板。
    if (receipt.state !== "unavailable") {
        const conflict = receipt.state === "rejected" && /request-conflict/i.test(receipt.message ?? "");
        const messageKey = conflict ? "pipeline.cardConflict" : (FAILURE_MESSAGE_KEYS[receipt.state] ?? "pipeline.cardFailed");
        showMessage(t(i18n, messageKey), 4500);
        return { success: false, mode: "failed" };
    }

    // 2. 闪卡未安装时才优雅降级为复制闪卡 Markdown 到剪贴板
    const markdown = formatFlashcardMarkdown(payload);
    try {
        if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
            showMessage(t(i18n, "pipeline.copyFailed"), 3000);
            return { success: false, mode: "failed" };
        }
        await navigator.clipboard.writeText(markdown);
        if (typeof lvLaunchpad?.haptic === "function") lvLaunchpad.haptic(10);
        if (typeof lvActivity?.record === "function") {
            lvActivity.record({
                source: "拾遗",
                category: "clip",
                title: `高亮转闪卡: ${payload.sourceTitle}`,
                linkBlockId: payload.sourceBlockId,
            });
        }
        showMessage(t(i18n, "pipeline.cardCopiedFallback"), 3000);
        return { success: true, mode: "clipboard" };
    } catch (error) {
        console.warn("[g] copy fallback fail:", error);
        showMessage(t(i18n, "pipeline.copyFailed"), 3000);
        return { success: false, mode: "failed" };
    }
}
