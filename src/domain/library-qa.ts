import type { ClipStatus } from "./schema.ts";

export type LibraryQaEvidenceKind =
    | "highlight"
    | "memo"
    | "summary"
    | "note"
    | "title"
    | "body"
    | "tag";

export interface LibraryQaHighlightInput {
    blockId?: string;
    text: string;
    memo?: string;
    kind?: string;
}

export interface LibraryQaBodySnippetInput {
    blockId?: string;
    text: string;
}

export interface LibraryQaDocInput {
    docId: string;
    title: string;
    author?: string;
    site?: string;
    status: ClipStatus | "";
    summary?: string;
    userNote?: string;
    tags?: readonly string[];
    aiTags?: readonly string[];
    highlights?: readonly LibraryQaHighlightInput[];
    bodySnippets?: readonly LibraryQaBodySnippetInput[];
    updatedAt?: string;
}

export interface LibraryQaCitation {
    index: number;
    docId: string;
    title: string;
    author?: string;
    site?: string;
    status: ClipStatus | "";
    evidenceKind: LibraryQaEvidenceKind;
    snippet: string;
    score: number;
    matchedTerms: string[];
    blockId?: string;
    targetId: string;
    blockRef: string;
}

export interface LibraryQaResult {
    status: "empty_query" | "insufficient" | "grounded";
    query: string;
    terms: string[];
    localAnswer: string;
    insufficientReason?: string;
    citations: LibraryQaCitation[];
    scannedDocs: number;
}

const STOP_PHRASES = [
    "以前哪篇文章",
    "哪篇文章",
    "哪些文章",
    "什么时候",
    "有没有",
    "是不是",
    "为什么",
    "怎么样",
    "怎么看",
    "怎么",
    "如何",
    "什么",
    "哪些",
    "哪篇",
    "哪里",
    "文章",
    "讲过",
    "提到",
    "提及",
    "说过",
    "写过",
    "关于",
    "请问",
    "帮我",
    "查找",
    "检索",
    "总结",
    "一下",
    "读库",
    "里面",
    "笔记",
    "以前",
    "曾经",
];

const ASCII_STOPWORDS = new Set([
    "a", "an", "the", "is", "are", "was", "were", "be", "been",
    "what", "which", "who", "how", "why", "when", "where",
    "about", "for", "and", "or", "in", "on", "of", "to", "with", "from",
    "do", "does", "did", "can", "could", "have", "has", "had",
]);

const EVIDENCE_KIND_WEIGHT: Record<LibraryQaEvidenceKind, number> = {
    highlight: 10,
    memo: 10,
    title: 9,
    summary: 7,
    note: 7,
    body: 6,
    tag: 4,
};

const EVIDENCE_KIND_LABEL: Record<LibraryQaEvidenceKind, string> = {
    highlight: "摘录",
    memo: "批注",
    summary: "摘要",
    note: "心得",
    title: "标题",
    body: "正文",
    tag: "标签/元信息",
};

export function formatSiYuanBlockRef(targetId: string, title: string): string {
    const cleanId = String(targetId || "").trim();
    const safeTitle = String(title || "无标题")
        .replace(/[\r\n]+/g, " ")
        .replace(/'/g, "’")
        .trim()
        .slice(0, 80) || "无标题";
    return cleanId ? `((${cleanId} '${safeTitle}'))` : "";
}

export function tokenizeQaQuery(rawQuery: string): string[] {
    let cleaned = String(rawQuery || "").trim();
    if (!cleaned) return [];

    // 先剔除常见中文问答填充词，保留真实核心语义词
    for (const phrase of STOP_PHRASES) {
        cleaned = cleaned.split(phrase).join(" ");
    }
    cleaned = cleaned.replace(/[？?！!。，,、；;：:"'“”‘’（）()【】\[\]{}<>《》]/g, " ");

    const CJK_PARTICLES = new Set(["的", "了", "呢", "吗", "吧", "呀", "啊", "着", "过", "在", "有", "和", "与", "或", "把", "被"]);
    const PROTECTED_CJK_WORDS = new Set(["目的", "存在", "现有", "所有", "拥有", "有些", "有关", "有点", "所在", "正在", "内在", "外在", "实在", "由于", "和平", "总和", "参与", "或者", "偶尔", "已经", "以及", "有的", "所在"]);
    const stripParticleTokens = (chunk: string): string[] => {
        if (chunk.length <= 2 && PROTECTED_CJK_WORDS.has(chunk)) return [chunk];
        // 保护已知双字实词不被单字虚词劈断
        let shielded = chunk;
        const restored: string[] = [];
        for (const word of PROTECTED_CJK_WORDS) {
            if (shielded.includes(word)) {
                restored.push(word);
                shielded = shielded.split(word).join(" ");
            }
        }
        const splitParts = shielded
            .split(/[的了呢吗吧呀啊着过在有和与或把被]+/g)
            .map((p) => p.trim())
            .filter(Boolean);
        return [...restored, ...splitParts];
    };

    const terms: string[] = [];
    const seen = new Set<string>();
    const push = (token: string) => {
        const t = token.trim().toLowerCase();
        if (!t || seen.has(t)) return;
        seen.add(t);
        terms.push(t);
    };

    for (const seg of cleaned.split(/\s+/).filter(Boolean)) {
        // 抽取英文/数字词条
        for (const m of seg.matchAll(/[a-z0-9][a-z0-9_.-]*/gi)) {
            const w = m[0].toLowerCase();
            if (w.length >= 2 && !ASCII_STOPWORDS.has(w)) {
                push(w);
            } else if (w.length === 1 && seg === w) {
                push(w);
            }
        }
        // 抽取连续 CJK 片段（先整段按保护词与虚词切分，再生成 2-gram）
        for (const m of seg.matchAll(/[\u4e00-\u9fff]+/g)) {
            const rawCjk = m[0];
            for (const cjk of stripParticleTokens(rawCjk)) {
                if (cjk.length >= 2) {
                    push(cjk);
                    if (cjk.length >= 3) {
                        for (let i = 0; i <= cjk.length - 2; i++) {
                            push(cjk.slice(i, i + 2));
                        }
                    }
                } else if (cjk.length === 1 && !CJK_PARTICLES.has(cjk)) {
                    // 保留单字语义兜底（如单独查「锁」「栈」）
                    if (rawCjk.length === 1) push(cjk);
                }
            }
        }
    }

    // 若经停用词清洗后为空，尝试保留原始单字或非停用词元（纯虚词串如「的吗呢」不得入词表）
    if (terms.length === 0) {
        const fallback = cleaned.replace(/\s+/g, "").toLowerCase();
        const nonParticleChars = [...fallback].filter((ch) => !CJK_PARTICLES.has(ch)).join("");
        if (nonParticleChars.length >= 1 && !STOP_PHRASES.includes(fallback)) {
            push(nonParticleChars);
        }
    }

    return terms.sort((a, b) => b.length - a.length);
}

interface CandidateMatch {
    kind: LibraryQaEvidenceKind;
    text: string;
    blockId?: string;
    score: number;
    matchedTerms: string[];
}

function scoreFieldText(
    rawText: string,
    kind: LibraryQaEvidenceKind,
    terms: readonly string[],
    fullPhraseLower: string,
    blockId?: string,
): CandidateMatch | null {
    const text = String(rawText || "").replace(/\s+/g, " ").trim();
    if (!text) return null;
    const lower = text.toLowerCase();
    const matchedTerms: string[] = [];
    let score = 0;
    const weight = EVIDENCE_KIND_WEIGHT[kind];

    for (const term of terms) {
        if (lower.includes(term)) {
            matchedTerms.push(term);
            // 长词匹配加权高于 2-gram 碎片
            const lengthFactor = term.length >= 3 ? 1.25 : 1;
            score += Math.round(weight * lengthFactor);
        }
    }

    if (matchedTerms.length === 0) return null;
    if (fullPhraseLower.length >= 2 && lower.includes(fullPhraseLower)) {
        score += weight * 2;
    }

    return {
        kind,
        text,
        blockId,
        score,
        matchedTerms,
    };
}

function extractExcerptAroundMatch(text: string, matchedTerms: readonly string[], maxLen = 180): string {
    const clean = text.replace(/\s+/g, " ").trim();
    if (clean.length <= maxLen) return clean;
    const lower = clean.toLowerCase();
    let hitPos = -1;
    for (const term of matchedTerms) {
        const idx = lower.indexOf(term.toLowerCase());
        if (idx >= 0) {
            hitPos = idx;
            break;
        }
    }
    if (hitPos < 0) return `${clean.slice(0, maxLen - 1)}…`;
    const start = Math.max(0, hitPos - Math.floor(maxLen / 3));
    const end = Math.min(clean.length, start + maxLen);
    const prefix = start > 0 ? "…" : "";
    const suffix = end < clean.length ? "…" : "";
    return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

export function buildLocalGroundedAnswer(
    query: string,
    citations: readonly LibraryQaCitation[],
): string {
    if (!citations.length) {
        return `在当前读库（标题、摘要、摘录、批注与已索引正文）中未检索到与「${query.trim()}」直接相关的可靠依据。请尝试更换关键词，或收录相关文章后再检索。`;
    }
    const uniqueDocs = new Set(citations.map((c) => c.docId)).size;
    const lines = [
        `共在 ${uniqueDocs} 篇读库文章中找到 ${citations.length} 条本地依据（纯本地检索，0 外网请求）：`,
        "",
    ];
    for (const c of citations) {
        const kindLabel = EVIDENCE_KIND_LABEL[c.evidenceKind];
        const refText = c.blockRef ? ` · 引用 ${c.blockRef}` : "";
        lines.push(`[${c.index}] 《${c.title}》（${kindLabel}${refText}）：${c.snippet}`);
    }
    return lines.join("\n");
}

export function selectBodySearchCandidateDocIds(
    query: string,
    docs: readonly LibraryQaDocInput[],
    options: { maxCandidates?: number } = {},
): { candidateDocIds: string[]; metadataMatchedDocIds: string[] } {
    const cleanQuery = String(query || "").trim();
    const terms = tokenizeQaQuery(cleanQuery);
    const maxCandidates = Math.max(1, Math.floor(options.maxCandidates ?? 450));
    if (!cleanQuery || terms.length === 0 || docs.length === 0) {
        return { candidateDocIds: [], metadataMatchedDocIds: [] };
    }
    const fullPhraseLower = cleanQuery.toLowerCase();
    const matched: Array<{ docId: string; score: number; updatedAt: string }> = [];
    const unmatched: Array<{ docId: string; updatedAt: string }> = [];

    for (const doc of docs) {
        let score = 0;
        const fields: Array<[string | undefined, LibraryQaEvidenceKind]> = [
            [doc.title, "title"],
            [doc.summary, "summary"],
            [doc.userNote, "note"],
            [[...(doc.tags ?? []), ...(doc.aiTags ?? []), doc.author ?? "", doc.site ?? ""].filter(Boolean).join(" "), "tag"],
        ];
        for (const [text, kind] of fields) {
            if (!text) continue;
            const m = scoreFieldText(text, kind, terms, fullPhraseLower, doc.docId);
            if (m) score += m.score;
        }
        for (const hl of doc.highlights ?? []) {
            if (hl.text) {
                const m = scoreFieldText(hl.text, "highlight", terms, fullPhraseLower, hl.blockId || doc.docId);
                if (m) score += m.score;
            }
            if (hl.memo) {
                const m = scoreFieldText(hl.memo, "memo", terms, fullPhraseLower, hl.blockId || doc.docId);
                if (m) score += m.score;
            }
        }
        const updatedAt = doc.updatedAt || "";
        if (score > 0) {
            matched.push({ docId: doc.docId, score, updatedAt });
        } else {
            unmatched.push({ docId: doc.docId, updatedAt });
        }
    }

    matched.sort((a, b) => b.score - a.score || b.updatedAt.localeCompare(a.updatedAt));
    unmatched.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const metadataMatchedDocIds = matched.map((m) => m.docId);
    if (matched.length >= maxCandidates) {
        return {
            candidateDocIds: metadataMatchedDocIds.slice(0, maxCandidates),
            metadataMatchedDocIds,
        };
    }

    const remainingSlots = maxCandidates - matched.length;
    let sampledUnmatched: string[];
    if (unmatched.length <= remainingSlots) {
        sampledUnmatched = unmatched.map((u) => u.docId);
    } else {
        sampledUnmatched = [];
        const stride = unmatched.length / remainingSlots;
        for (let i = 0; i < remainingSlots; i += 1) {
            const idx = Math.min(unmatched.length - 1, Math.floor(i * stride));
            sampledUnmatched.push(unmatched[idx].docId);
        }
    }

    return {
        candidateDocIds: [...metadataMatchedDocIds, ...sampledUnmatched],
        metadataMatchedDocIds,
    };
}

export function searchLibraryEvidence(
    query: string,
    docs: readonly LibraryQaDocInput[],
    options: { maxCitations?: number; maxPerDoc?: number; minScore?: number } = {},
): LibraryQaResult {
    const cleanQuery = String(query || "").trim();
    const terms = tokenizeQaQuery(cleanQuery);
    const maxCitations = Math.max(1, Math.min(20, options.maxCitations ?? 8));
    const maxPerDoc = Math.max(1, Math.min(4, options.maxPerDoc ?? 3));
    const minScore = options.minScore ?? 6;

    if (!cleanQuery || terms.length === 0) {
        return {
            status: "empty_query",
            query: cleanQuery,
            terms: [],
            localAnswer: "",
            insufficientReason: "请输入具体关键词或问题（例如概念名称、摘录关键字、批注观点）。",
            citations: [],
            scannedDocs: docs.length,
        };
    }

    const fullPhraseLower = cleanQuery.toLowerCase();
    const docMatches: Array<{ doc: LibraryQaDocInput; topScore: number; candidates: CandidateMatch[] }> = [];

    for (const doc of docs) {
        const candidates: CandidateMatch[] = [];

        const titleMatch = scoreFieldText(doc.title, "title", terms, fullPhraseLower, doc.docId);
        if (titleMatch) candidates.push(titleMatch);

        if (doc.summary) {
            const summaryMatch = scoreFieldText(doc.summary, "summary", terms, fullPhraseLower, doc.docId);
            if (summaryMatch) candidates.push(summaryMatch);
        }

        if (doc.userNote) {
            const noteMatch = scoreFieldText(doc.userNote, "note", terms, fullPhraseLower, doc.docId);
            if (noteMatch) candidates.push(noteMatch);
        }

        const tagText = [...(doc.tags ?? []), ...(doc.aiTags ?? []), doc.author ?? "", doc.site ?? ""]
            .filter(Boolean)
            .join(" ");
        if (tagText) {
            const tagMatch = scoreFieldText(tagText, "tag", terms, fullPhraseLower, doc.docId);
            if (tagMatch) candidates.push(tagMatch);
        }

        for (const hl of doc.highlights ?? []) {
            if (hl.text) {
                const hlMatch = scoreFieldText(hl.text, "highlight", terms, fullPhraseLower, hl.blockId || doc.docId);
                if (hlMatch) candidates.push(hlMatch);
            }
            if (hl.memo) {
                const memoMatch = scoreFieldText(hl.memo, "memo", terms, fullPhraseLower, hl.blockId || doc.docId);
                if (memoMatch) candidates.push(memoMatch);
            }
        }

        for (const body of doc.bodySnippets ?? []) {
            if (body.text) {
                const bodyMatch = scoreFieldText(body.text, "body", terms, fullPhraseLower, body.blockId || doc.docId);
                if (bodyMatch) candidates.push(bodyMatch);
            }
        }

        if (!candidates.length) continue;

        candidates.sort((a, b) => b.score - a.score);
        // 综合文档得分 = 最高证据分 + 跨字段命中加成
        const topScore = candidates[0].score + Math.min(6, (candidates.length - 1) * 2);
        if (topScore < minScore) continue;

        docMatches.push({ doc, topScore, candidates });
    }

    docMatches.sort((a, b) => b.topScore - a.topScore);

    const citations: LibraryQaCitation[] = [];
    for (const entry of docMatches) {
        let taken = 0;
        const usedSnippets = new Set<string>();
        for (const cand of entry.candidates) {
            if (taken >= maxPerDoc || citations.length >= maxCitations) break;
            const snippet = extractExcerptAroundMatch(cand.text, cand.matchedTerms);
            const dedupKey = `${cand.blockId || entry.doc.docId}:${snippet}`;
            if (usedSnippets.has(dedupKey)) continue;
            usedSnippets.add(dedupKey);
            taken += 1;
            const targetId = cand.blockId || entry.doc.docId;
            citations.push({
                index: citations.length + 1,
                docId: entry.doc.docId,
                title: entry.doc.title || "无标题",
                author: entry.doc.author,
                site: entry.doc.site,
                status: entry.doc.status,
                evidenceKind: cand.kind,
                snippet,
                score: cand.score,
                matchedTerms: cand.matchedTerms,
                blockId: cand.blockId,
                targetId,
                blockRef: formatSiYuanBlockRef(targetId, entry.doc.title || "无标题"),
            });
        }
        if (citations.length >= maxCitations) break;
    }

    if (citations.length === 0) {
        return {
            status: "insufficient",
            query: cleanQuery,
            terms,
            localAnswer: "",
            insufficientReason: `在当前读库已收录的 ${docs.length} 篇文章（标题、摘要、摘录、批注与正文索引）中，未找到与「${cleanQuery}」直接相关的依据，不会为您猜测或编造结论。`,
            citations: [],
            scannedDocs: docs.length,
        };
    }

    return {
        status: "grounded",
        query: cleanQuery,
        terms,
        localAnswer: buildLocalGroundedAnswer(cleanQuery, citations),
        citations,
        scannedDocs: docs.length,
    };
}

export function buildLibraryQaAiPrompt(
    query: string,
    citations: readonly LibraryQaCitation[],
): string {
    const evidenceLines = citations.map((c) => {
        const kindLabel = EVIDENCE_KIND_LABEL[c.evidenceKind];
        return `[${c.index}] 文章：《${c.title}》（${kindLabel}，引用 ${c.blockRef}）\n内容：${c.snippet}`;
    });
    return [
        "你是用户的个人本地读库助手。请严格仅基于下方检索到的本地依据回答问题：",
        "1. 每一条核心结论末尾必须附带对应依据编号（如 [1]、[2]）；",
        "2. 严禁补充上述依据之外的外部知识，严禁猜测或编造未在依据中出现的文章、观点或细节；",
        "3. 如果上述依据不足以完整回答问题，必须诚实写明「现有读库依据不足以完整回答……」，只陈述有依据的部分。",
        "",
        `用户问题：${query.trim()}`,
        "",
        "本地读库检索依据：",
        ...evidenceLines,
    ].join("\n");
}
