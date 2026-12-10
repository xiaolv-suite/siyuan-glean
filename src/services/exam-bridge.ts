import { getBridgeSafely } from "../libs/ecosystem-bridge-kit.ts";

export interface ExamDraftPayload {
    title?: string;
    text: string;
    docId?: string;
    blockId?: string;
}

export interface ExamDraftResult {
    ok: boolean;
    mode: "draft" | "unavailable" | "rejected" | "error";
    message?: string;
}

/**
 * 静默推送摘录/高亮至小驴考试待出题草稿池，绝不强切刷题界面打断阅读心流。
 */
export async function sendQuoteToExamDraftSafely(payload: ExamDraftPayload): Promise<ExamDraftResult> {
    const cleanText = String(payload.text || "").trim();
    if (!cleanText) return { ok: false, mode: "rejected", message: "empty-text" };

    const examBridge = getBridgeSafely<Record<string, unknown>>("exam");
    if (!examBridge || typeof examBridge.quickGenerateQuestion !== "function") {
        return { ok: false, mode: "unavailable" };
    }

    try {
        const res = await (examBridge.quickGenerateQuestion as (options: Record<string, unknown>) => Promise<unknown>)({
            title: payload.title,
            text: cleanText,
            docId: payload.docId,
            blockId: payload.blockId,
            sourceBlockId: payload.blockId || payload.docId,
            sourceTitle: payload.title,
            silent: true,
            mode: "draft",
            draftOnly: true,
            openPractice: false,
        });
        if (res === false) return { ok: false, mode: "rejected" };
        if (res && typeof res === "object" && (res as { ok?: unknown }).ok === false) {
            return {
                ok: false,
                mode: "rejected",
                message: typeof (res as { message?: unknown }).message === "string"
                    ? (res as { message: string }).message
                    : undefined,
            };
        }
        return { ok: true, mode: "draft" };
    } catch (error) {
        return { ok: false, mode: "error", message: error instanceof Error ? error.message : String(error) };
    }
}
