/**
 * T-W4-06② 只读死链体检服务层：只读扫描当前文档与拾遗库来源链接（clip-url），
 * 不调用任何写 API、不修改原文 Markdown、不自动修链；结果仅返回内存清单供复制/导出。
 */
import type { Plugin } from "siyuan";
import type { GleanSettings } from "./settings";
import { batchReadClipAttrs, fetchDocMeta, reconcileIndex } from "./clip-store";
import { checkSiyuanAssetExists, exportMdContent, querySql } from "../api/client";
import { createLinkedTimeoutSignal } from "../libs/core/lv-http";
import { ATTR, parseClipAttrs } from "../domain/schema";
import {
    classifyDeadLinkTarget,
    extractDeadLinks,
    renderDeadLinkCsv,
    renderDeadLinkJson,
    renderDeadLinkText,
    summarizeDeadLinks,
    type DeadLinkOccurrence,
    type DeadLinkReport,
    type DeadLinkResult,
    type DeadLinkVerdict,
} from "../domain/dead-link-audit";

export interface DeadLinkProbeResult {
    verdict: DeadLinkVerdict;
    reason: string;
}

export type DeadLinkProbe = (url: string) => Promise<DeadLinkProbeResult>;
export type DeadLinkAssetProbe = (path: string) => Promise<boolean | null>;

export interface DeadLinkAuditOptions {
    online?: boolean;
    now?: string;
    probe?: DeadLinkProbe;
    assetExists?: DeadLinkAssetProbe;
    queryBlocks?: (ids: string[]) => Promise<Set<string> | null>;
}

const BLOCK_ID = /^\d{14}-[0-9a-z]{7}$/i;

async function defaultQueryBlocks(ids: string[]): Promise<Set<string> | null> {
    try {
        const found = new Set<string>();
        const unique = [...new Set(ids.map((id) => String(id ?? "")).filter(Boolean))];
        // 单块 ≤64 且带显式 LIMIT，避免整库死链，块数 >64 时被内核默认 64 行截断误判 dead。
        for (let offset = 0; offset < unique.length; offset += 50) {
            const chunk = unique.slice(offset, offset + 50);
            const inList = chunk.map((id) => `'${id.replace(/'/g, "''")}'`).join(",");
            const rows = await querySql<{ id?: unknown }>(`SELECT id FROM blocks WHERE id IN (${inList}) LIMIT ${chunk.length}`);
            for (const row of rows) {
                if (row?.id) found.add(String(row.id));
            }
        }
        return found;
    } catch {
        return null;
    }
}

async function defaultHttpProbe(url: string): Promise<DeadLinkProbeResult> {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return { verdict: "unverified", reason: "offline" };
    if (typeof fetch !== "function") return { verdict: "unverified", reason: "no-fetch" };
    const linked = createLinkedTimeoutSignal(null, 8000);
    try {
        const init: RequestInit = {
            method: "HEAD",
            redirect: "follow",
            credentials: "omit",
            cache: "no-store",
            signal: linked.signal,
        };
        let res = await fetch(url, init);
        if (res.status === 405 || res.status === 501) {
            res = await fetch(url, { ...init, method: "GET", headers: { Range: "bytes=0-0" } });
        }
        try { void res.body?.cancel?.(); } catch { /* ignore body cancel */ }
        if (res.status >= 200 && res.status < 400) return { verdict: "alive", reason: `http-${res.status}` };
        if (res.status === 404 || res.status === 410) return { verdict: "dead", reason: `http-${res.status}` };
        return { verdict: "unverified", reason: `http-${res.status}` };
    } catch (error) {
        const timedOut = linked.timedOut() || (error as { name?: string } | null)?.name === "AbortError";
        return { verdict: "unverified", reason: timedOut ? "timeout" : "network-or-cors" };
    } finally {
        linked.cleanup();
    }
}

async function mapLimit<T>(items: readonly T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
    let cursor = 0;
    const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (cursor < items.length) {
            const index = cursor;
            cursor += 1;
            await worker(items[index]);
        }
    });
    await Promise.all(runners);
}

export async function evaluateDeadLinkOccurrences(
    occurrences: readonly DeadLinkOccurrence[],
    options: DeadLinkAuditOptions = {},
): Promise<DeadLinkResult[]> {
    const online = options.online === true;
    const results: Array<DeadLinkResult | undefined> = new Array(occurrences.length);
    const blockIds = [...new Set(occurrences.filter((o) => o.kind === "siyuan-block").map((o) => o.target.slice("siyuan://blocks/".length)).filter((id) => BLOCK_ID.test(id)))];
    const blocks = blockIds.length > 0 ? await (options.queryBlocks ?? defaultQueryBlocks)(blockIds) : new Set<string>();
    const assetCache = new Map<string, boolean | null>();
    const httpJobs: number[] = [];
    const put = (index: number, verdict: DeadLinkVerdict, reason: string) => {
        results[index] = { ...occurrences[index], verdict, reason };
    };
    for (let i = 0; i < occurrences.length; i += 1) {
        const item = occurrences[i];
        if (item.kind === "siyuan-block") {
            const id = item.target.slice("siyuan://blocks/".length);
            if (!BLOCK_ID.test(id) || blocks === null) put(i, "unverified", "block-unverified");
            else if (blocks.has(id)) put(i, "alive", "block-found");
            else put(i, "dead", "block-missing");
        } else if (item.kind === "asset") {
            let exists = assetCache.get(item.target);
            if (exists === undefined) {
                exists = await (options.assetExists ?? checkSiyuanAssetExists)(item.target);
                assetCache.set(item.target, exists);
            }
            if (exists === true) put(i, "alive", "asset-found");
            else if (exists === false) put(i, "dead", "asset-missing");
            else put(i, "unverified", "asset-unverified");
        } else {
            httpJobs.push(i);
        }
    }
    if (online && httpJobs.length > 0 && (options.probe ?? defaultHttpProbe)) {
        const probe = options.probe ?? defaultHttpProbe;
        await mapLimit(httpJobs, 4, async (index) => {
            try {
                const result = await probe(occurrences[index].target);
                put(index, result.verdict, result.reason);
            } catch {
                put(index, "unverified", "probe-failed");
            }
        });
    } else {
        for (const index of httpJobs) put(index, "unverified", "offline");
    }
    return results as DeadLinkResult[];
}

function makeReport(scope: "current" | "library", sourceTitle: string, sourcePath: string, items: DeadLinkResult[], options: DeadLinkAuditOptions): DeadLinkReport {
    return {
        scope,
        sourceTitle,
        sourcePath,
        checkedAt: options.now ?? new Date().toISOString(),
        offline: options.online !== true,
        items,
        summary: summarizeDeadLinks(items),
    };
}

export async function scanCurrentDocumentDeadLinks(
    plugin: Plugin,
    _settings: GleanSettings,
    docId: string,
    options: DeadLinkAuditOptions = {},
): Promise<DeadLinkReport> {
    if (!BLOCK_ID.test(String(docId ?? ""))) throw new Error("当前未打开可扫描的思源文档");
    void plugin;
    const [meta, exported] = await Promise.all([fetchDocMeta(docId), exportMdContent(docId, { yfm: false, addTitle: false, refMode: 2 })]);
    const title = meta.title || exported.hPath?.split("/").pop() || docId;
    const path = meta.hpath || exported.hPath || "";
    const occurrences: DeadLinkOccurrence[] = extractDeadLinks(String(exported.content ?? "")).map((item) => ({
        ...item,
        scope: "current",
        sourceId: docId,
        sourceTitle: title,
        sourcePath: path,
    }));
    const items = await evaluateDeadLinkOccurrences(occurrences, options);
    return makeReport("current", title, path, items, options);
}

export async function scanLibraryDeadLinks(
    plugin: Plugin,
    settings: GleanSettings,
    options: DeadLinkAuditOptions = {},
): Promise<DeadLinkReport> {
    const index = await reconcileIndex(plugin, settings);
    const entries = Object.values(index.clips)
        .filter((entry) => !entry.internal && entry.status)
        .sort((left, right) => left.title.localeCompare(right.title) || left.id.localeCompare(right.id));
    const pairs = entries.length > 0 ? await batchReadClipAttrs(entries.map((entry) => entry.id)) : [];
    const attrsById = new Map(pairs.map((pair) => [pair.id, pair.attrs]));
    const occurrences: DeadLinkOccurrence[] = [];
    for (const entry of entries) {
        const rawAttrs = attrsById.get(entry.id);
        if (!rawAttrs || rawAttrs[ATTR.internal] === "true") continue;
        const attrs = parseClipAttrs(rawAttrs);
        if (!attrs.status || !attrs.url) continue;
        const classified = classifyDeadLinkTarget(attrs.url);
        if (!classified) continue;
        occurrences.push({
            line: 0,
            text: attrs.site || "clip-url",
            target: classified.target,
            kind: classified.kind,
            scope: "library",
            sourceId: entry.id,
            sourceTitle: entry.title,
            sourcePath: entry.hpath,
        });
    }
    const items = await evaluateDeadLinkOccurrences(occurrences, options);
    return makeReport("library", "拾遗库来源链接", `${entries.length} 条已收录文章`, items, options);
}

export interface DeadLinkAuditController {
    scanCurrentDocument(plugin: Plugin, settings: GleanSettings, docId: string, options?: DeadLinkAuditOptions): Promise<DeadLinkReport>;
    scanLibrary(plugin: Plugin, settings: GleanSettings, options?: DeadLinkAuditOptions): Promise<DeadLinkReport>;
    renderText: typeof renderDeadLinkText;
    renderJson: typeof renderDeadLinkJson;
    renderCsv: typeof renderDeadLinkCsv;
}

const GLOBAL_KEY = "__gleanDeadLinkAuditControllerV1";

export function deadLinkAuditController(): DeadLinkAuditController {
    const host = globalThis as unknown as Record<string, unknown>;
    const existing = host[GLOBAL_KEY] as DeadLinkAuditController | undefined;
    if (existing) return existing;
    const created: DeadLinkAuditController = {
        scanCurrentDocument: scanCurrentDocumentDeadLinks,
        scanLibrary: scanLibraryDeadLinks,
        renderText: renderDeadLinkText,
        renderJson: renderDeadLinkJson,
        renderCsv: renderDeadLinkCsv,
    };
    host[GLOBAL_KEY] = created;
    return created;
}
