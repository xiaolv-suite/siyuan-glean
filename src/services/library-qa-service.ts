import { searchLibraryBodyBlocks, type LibraryBodyBlockHit } from "../api/client.ts";
import {
    buildLibraryQaAiPrompt,
    searchLibraryEvidence,
    tokenizeQaQuery,
    type LibraryQaCitation,
    type LibraryQaDocInput,
    type LibraryQaHighlightInput,
    type LibraryQaResult,
} from "../domain/library-qa.ts";
import type { HighlightItem } from "../domain/highlights.ts";
import type { GleanFacade } from "../types.ts";
import { dispatchUnifiedAiChat } from "./ai-gateway.ts";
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
    partialEvidenceWarning?: string;
}

export interface LibraryQaAiSynthesisResult {
    ok: boolean;
    status: "synthesized" | "insufficient" | "unconfigured" | "aborted" | "failed";
    answer?: string;
    message?: string;
    destinationLabel?: string;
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

    const docIds = entries.map((e) => e.id);
    let highlightSqlOk = true;
    let bodySqlOk = true;

    const [highlights, bodyBlocks] = await Promise.all([
        (options.loadHighlights
            ? options.loadHighlights()
            : listLibraryHighlights(facade.pluginInstance, facade.settings)
        ).catch(() => {
            highlightSqlOk = false;
            return [] as HighlightItem[];
        }),
        (options.loadBodyBlocks
            ? options.loadBodyBlocks(docIds, terms)
            : searchLibraryBodyBlocks(docIds, terms, 80)
        ).catch(() => {
            bodySqlOk = false;
            return [] as LibraryBodyBlockHit[];
        }),
    ]);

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

    const bodyByRoot = new Map<string, Array<{ blockId: string; text: string }>>();
    for (const blk of bodyBlocks) {
        const arr = bodyByRoot.get(blk.rootId) ?? [];
        arr.push({ blockId: blk.id, text: blk.content });
        bodyByRoot.set(blk.rootId, arr);
    }

    const docs: LibraryQaDocInput[] = entries.map((entry) => ({
        docId: entry.id,
        title: entry.title || "",
        author: entry.author,
        site: entry.site,
        status: entry.status,
        summary: entry.summary,
        tags: entry.tags,
        aiTags: entry.aiTags,
        highlights: highlightsByRoot.get(entry.id) ?? [],
        bodySnippets: bodyByRoot.get(entry.id) ?? [],
        updatedAt: entry.updated || entry.time,
    }));

    const result = searchLibraryEvidence(query, docs, { maxCitations: options.maxCitations });
    const partialParts: string[] = [];
    if (!highlightSqlOk) partialParts.push("摘录/批注索引读取失败");
    if (!bodySqlOk) partialParts.push("正文块索引读取失败");
    const partialEvidenceWarning = partialParts.length
        ? `${partialParts.join("、")}，当前结果仅基于读库元信息与摘要检索。`
        : undefined;

    return {
        ...result,
        highlightSqlOk,
        bodySqlOk,
        partialEvidenceWarning,
    };
}

export async function synthesizeLibraryQaWithAi(
    facade: Pick<GleanFacade, "pluginInstance" | "settings">,
    query: string,
    citations: readonly LibraryQaCitation[],
    options: {
        signal?: AbortSignal;
        chatFn?: (prompt: string, signal?: AbortSignal) => Promise<{
            ok: boolean;
            text?: string;
            aborted?: boolean;
            policyReason?: string;
            destinationLabel?: string;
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
    if (!isLibraryQaAiConfigured(facade.settings)) {
        return {
            ok: false,
            status: "unconfigured",
            message: "当前未开启或未配置 AI 通道，已直接展示本地有据检索结果；如需 AI 综合总结，请在设置中开启或配置模型。",
        };
    }
    const prompt = buildLibraryQaAiPrompt(query, citations);
    const res = options.chatFn
        ? await options.chatFn(prompt, options.signal)
        : await dispatchUnifiedAiChat(facade.pluginInstance, facade.settings, prompt, {
            priority: "high",
            signal: options.signal,
        });

    if (res.aborted) {
        return { ok: false, status: "aborted", message: "已取消 AI 综合总结。" };
    }
    if (!res.ok || !res.text?.trim()) {
        return {
            ok: false,
            status: "failed",
            message: res.policyReason || "AI 综合总结未返回有效内容，请直接参考上方本地检索依据。",
            destinationLabel: res.destinationLabel,
        };
    }
    return {
        ok: true,
        status: "synthesized",
        answer: res.text.trim(),
        destinationLabel: res.destinationLabel,
    };
}
