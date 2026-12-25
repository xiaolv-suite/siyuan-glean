import { searchLibraryBodyBlocks, type LibraryBodyBlockHit } from "../api/client.ts";
import {
    buildLibraryQaAiPrompt,
    searchLibraryEvidence,
    selectBodySearchCandidateDocIds,
    tokenizeQaQuery,
    type LibraryQaCitation,
    type LibraryQaDocInput,
    type LibraryQaHighlightInput,
    type LibraryQaResult,
} from "../domain/library-qa.ts";
import type { HighlightItem } from "../domain/highlights.ts";
import type { GleanFacade } from "../types.ts";
import { dispatchUnifiedAiChat } from "./ai-gateway.ts";
import { activeAiSettings, aiQuotaAvailable, recordAiUsage } from "./enrich-service.ts";
import { listLibraryHighlights } from "./highlights.ts";
import type { GleanIndex } from "./index-store.ts";
import type { GleanSettings } from "./settings.ts";

export interface RunLocalLibraryQaOptions {
    maxCitations?: number;
    loadHighlights?: () => Promise<HighlightItem[]>;
    loadBodyBlocks?: (docIds: readonly string[], terms: readonly string[]) => Promise<LibraryBodyBlockHit[]>;
}

export interface LocalLibraryQaRunResult extends LibraryQaResult {
    highlightSqlOk: boolean;
    bodySqlOk: boolean;
    /** 正文块命中达到查询上限时为 true，提示当前结果未覆盖全文。 */
    bodyHitsCapped?: boolean;
    partialEvidenceWarning?: string;
}

const BODY_BLOCK_QUERY_LIMIT = 80;

export interface LibraryQaAiSynthesisResult {
    ok: boolean;
    status: "synthesized" | "offline" | "insufficient" | "unconfigured" | "cap" | "aborted" | "failed";
    answer?: string;
    message?: string;
    destinationLabel?: string;
    /** true=answer 是第 5 级本地规则离线草稿（非 AI 生成），UI 必须标注且不得当作 AI 成功 */
    offlineDraft?: boolean;
}

export function isLibraryQaAiConfigured(settings: GleanSettings): boolean {
    if (!settings?.ai) return false;
    if (settings.ai.channel === "custom") {
        return Boolean(
            settings.ai.customBaseUrl?.trim() &&
            settings.ai.customModel?.trim() &&
            settings.ai.customSecretName?.trim(),
        );
    }
    return settings.ai.enrichMode !== "off" || Boolean(settings.ai.readerAiEnabled);
}

export async function runLocalLibraryQa(
    facade: Pick<GleanFacade, "pluginInstance" | "settings">,
    index: GleanIndex,
    query: string,
    options: RunLocalLibraryQaOptions = {},
): Promise<LocalLibraryQaRunResult> {
    const entries = Object.values(index?.clips ?? {}).filter((entry) => !entry.internal);
    const terms = tokenizeQaQuery(query);
    if (!String(query || "").trim() || terms.length === 0) {
        const emptyRes = searchLibraryEvidence(query, [], { maxCitations: options.maxCitations });
        return { ...emptyRes, highlightSqlOk: true, bodySqlOk: true };
    }

    let highlightSqlOk = true;
    let bodySqlOk = true;

    const highlights = await (
        options.loadHighlights
            ? options.loadHighlights()
            : listLibraryHighlights(facade.pluginInstance, facade.settings)
    ).catch(() => {
        highlightSqlOk = false;
        return [] as HighlightItem[];
    });

    const highlightsByRoot = new Map<string, LibraryQaHighlightInput[]>();
    for (const hl of highlights) {
        const arr = highlightsByRoot.get(hl.rootId) ?? [];
        arr.push({
            blockId: hl.id,
            text: hl.text || "",
            memo: hl.memo || "",
            kind: hl.annotationKind,
        });
        highlightsByRoot.set(hl.rootId, arr);
    }

    const preDocs: LibraryQaDocInput[] = entries.map((entry) => ({
        docId: entry.id,
        title: entry.title || "",
        author: entry.author,
        site: entry.site,
        status: entry.status,
        summary: entry.summary,
        tags: entry.tags,
        aiTags: entry.aiTags,
        highlights: highlightsByRoot.get(entry.id) ?? [],
        updatedAt: entry.updated || entry.time,
    }));

    // 两阶段检索：Stage-1 先按标题/摘要/标签/摘录批注进行元信息初筛并排序，Stage-2 再分批均匀限额采样正文
    const { candidateDocIds, metadataMatchedDocIds } = selectBodySearchCandidateDocIds(query, preDocs);
    const targetDocIds = candidateDocIds.length > 0 ? candidateDocIds : entries.map((e) => e.id);

    const bodyBlocks = await (
        options.loadBodyBlocks
            ? options.loadBodyBlocks(targetDocIds, terms)
            : searchLibraryBodyBlocks(targetDocIds, terms, BODY_BLOCK_QUERY_LIMIT, { priorityDocIds: metadataMatchedDocIds })
    ).catch(() => {
        bodySqlOk = false;
        return [] as LibraryBodyBlockHit[];
    });
    const bodyHitsCapped = bodySqlOk && bodyBlocks.length >= BODY_BLOCK_QUERY_LIMIT;

    const bodyByRoot = new Map<string, Array<{ blockId: string; text: string }>>();
    for (const blk of bodyBlocks) {
        const arr = bodyByRoot.get(blk.rootId) ?? [];
        arr.push({ blockId: blk.id, text: blk.content });
        bodyByRoot.set(blk.rootId, arr);
    }

    const docs: LibraryQaDocInput[] = preDocs.map((doc) => ({
        ...doc,
        bodySnippets: bodyByRoot.get(doc.docId) ?? [],
    }));

    const result = searchLibraryEvidence(query, docs, { maxCitations: options.maxCitations });
    const partialParts: string[] = [];
    if (!highlightSqlOk) partialParts.push("摘录/批注索引读取失败");
    if (!bodySqlOk) partialParts.push("正文块索引读取失败");
    if (bodyHitsCapped) partialParts.push(`正文块命中已达 ${BODY_BLOCK_QUERY_LIMIT} 块上限，当前依据未覆盖全文；可缩小检索范围或减少关键词后重试`);
    const partialEvidenceWarning = partialParts.length
        ? `${partialParts.join("、")}${highlightSqlOk && bodySqlOk ? "" : "，当前结果仅基于读库元信息与摘要检索。"}`
        : undefined;

    return {
        ...result,
        highlightSqlOk,
        bodySqlOk,
        ...(bodyHitsCapped ? { bodyHitsCapped: true } : {}),
        partialEvidenceWarning,
    };
}

export async function synthesizeLibraryQaWithAi(
    facade: Pick<GleanFacade, "pluginInstance" | "settings">,
    query: string,
    citations: readonly LibraryQaCitation[],
    options: {
        signal?: AbortSignal;
        quotaAvailableFn?: () => Promise<boolean>;
        recordUsageFn?: () => Promise<void>;
        chatFn?: (prompt: string, signal?: AbortSignal) => Promise<{
            ok: boolean;
            text?: string;
            aborted?: boolean;
            policyReason?: string;
            destinationLabel?: string;
            offlineDraft?: boolean;
        }>;
    } = {},
): Promise<LibraryQaAiSynthesisResult> {
    if (!citations.length) {
        return {
            ok: false,
            status: "insufficient",
            message: "未检索到本地依据，已拒绝调用 AI，避免无依据编造。",
        };
    }
    const currentSettings = activeAiSettings(facade.pluginInstance, facade.settings);
    if (!isLibraryQaAiConfigured(currentSettings)) {
        return {
            ok: false,
            status: "unconfigured",
            message: "当前未开启或未配置 AI 通道，已直接展示本地有据检索结果；如需 AI 综合总结，请在设置中开启或配置模型。",
        };
    }
    const hasStorage = typeof (facade.pluginInstance as { loadData?: unknown } | undefined)?.loadData === "function";
    if (options.quotaAvailableFn || hasStorage) {
        let quotaOk = true;
        try {
            quotaOk = options.quotaAvailableFn
                ? await options.quotaAvailableFn()
                : await aiQuotaAvailable(facade.pluginInstance, currentSettings);
        } catch {
            quotaOk = false;
        }
        if (!quotaOk) {
            return {
                ok: false,
                status: "cap",
                message: "今日 AI 每日额度已用完，请明日再试或在设置中调整每日额度上限；下方已保留纯本地检索依据。",
            };
        }
    }
    const prompt = buildLibraryQaAiPrompt(query, citations);
    const res = options.chatFn
        ? await options.chatFn(prompt, options.signal)
        : await dispatchUnifiedAiChat(facade.pluginInstance, currentSettings, prompt, {
            priority: "high",
            signal: options.signal,
        });

    if (res.aborted) {
        return { ok: false, status: "aborted", message: "已取消 AI 综合总结。" };
    }
    // 第 5 级离线草稿：展示但不冒充 AI 成功，也不计入 AI 用量/额度。
    if (res.offlineDraft === true && res.text?.trim()) {
        return {
            ok: false,
            status: "offline",
            offlineDraft: true,
            answer: res.text.trim(),
            message: "在线 AI 暂不可用，以下为本地规则生成的离线草稿（非 AI 生成），请自行核对。",
            destinationLabel: res.destinationLabel,
        };
    }
    if (!res.ok || !res.text?.trim()) {
        return {
            ok: false,
            status: "failed",
            message: res.policyReason || "AI 综合总结未返回有效内容，请直接参考上方本地检索依据。",
            destinationLabel: res.destinationLabel,
        };
    }
    try {
        if (options.recordUsageFn) {
            await options.recordUsageFn();
        } else if (typeof (facade.pluginInstance as { saveData?: unknown } | undefined)?.saveData === "function") {
            await recordAiUsage(facade.pluginInstance);
        }
    } catch (err) {
        console.warn("[glean] 读库有据问答 AI 用量记账失败（已隔离，不影响答案展示）:", err);
    }
    return {
        ok: true,
        status: "synthesized",
        answer: res.text.trim(),
        destinationLabel: res.destinationLabel,
    };
}
