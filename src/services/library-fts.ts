import type { LibraryBodyBlockHit } from "../api/client";

/** 主包按需注册的原生 FTS 快路径；所有 chunk 仅通过 api/client 的轻量注册钩子消费。 */
/** 原生 FTS 快路径（单关键词避免 OR/AND 语义分叉）；不可用/空结果回退下方精确作用域 SQL。 */
export async function runLibraryFts(
    validDocs: readonly string[],
    term: string,
    safeLimit: number,
    options: { signal?: AbortSignal; fetchImpl?: typeof fetch },
): Promise<LibraryBodyBlockHit[] | null> {
    if (options.signal?.aborted) {
        const err = new Error("aborted") as Error & { name?: string };
        err.name = "AbortError";
        throw err;
    }
    const fetchImpl = options.fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);
    if (!fetchImpl) return null;
    const validSet = new Set(validDocs);
    try {
        const res = await fetchImpl("/api/search/fullTextSearchBlock", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                query: term,
                method: 0,
                chTypes: ["p", "h", "l", "i", "b", "c"],
                page: 1,
                pageSize: Math.min(300, Math.max(60, safeLimit * 3)),
                orderBy: "score",
                groupBy: "none",
            }),
            ...(options.signal ? { signal: options.signal } : {}),
        });
        if (!res || typeof res.json !== "function") return null;
        const envelope = await res.json().catch(() => null) as { code?: number; data?: { blocks?: Array<Record<string, unknown>> } } | null;
        if (!envelope || envelope.code !== 0) return null;
        const blocks = Array.isArray(envelope.data?.blocks) ? envelope.data!.blocks! : [];
        const out: LibraryBodyBlockHit[] = [];
        const seen = new Set<string>();
        const lower = term.toLowerCase();
        for (const b of blocks) {
            const id = String(b?.id ?? "");
            const rootId = String(b?.rootID ?? b?.root_id ?? "");
            const content = String(b?.content ?? "");
            if (!validSet.has(rootId) || !/^\d{14}-[0-9a-z]{7}$/.test(id) || seen.has(id) || !content.toLowerCase().includes(lower)) continue;
            seen.add(id);
            out.push({ id, rootId, content });
            if (out.length >= safeLimit) break;
        }
        return out.length > 0 ? out : null;
    } catch (error) {
        if (options.signal?.aborted) throw error;
        return null;
    }
}

