/**
 * 派生索引 glean-index.json（DATA-CONTRACT §3）。
 * 真相永远是文档属性；这份只是性能缓存，可随时全量重建（"重建索引"命令）。
 * 写入纪律：只在本插件写属性成功后增量更新，或走 rebuild/reconcile 全量/对账重建。
 */
import type { Plugin } from "siyuan";
import { normalizeAuthor } from "../domain/author.ts";
import { inspectCandidate, type CandidateEvidence, type CandidateMissing, type CandidateProbe } from "../domain/candidate-policy.ts";
import type { ReadingPosition } from "../domain/reading-position.ts";
import { parseClipAttrs, parseUserTags, type ClipStatus } from "../domain/schema.ts";
import { scheduleVaultAutoBackup } from "./vault-schedule.ts";
import { parseLvBoundaryJson, type LvSchema } from "../libs/core/lv-boundary-schema";

const INDEX_FILE = "glean-index.json";
const INDEX_VERSION = 1;
export const INDEX_QUARANTINE_FILE = "glean-index.quarantine.json";
export const INDEX_LEGACY_UNVERSIONED = 0;
const INDEX_BOUNDARY_SCHEMA: LvSchema = {
    type: "object",
    required: ["version"],
    properties: {
        version: { type: "literal", value: 1 },
        updatedAt: { type: "string", optional: true },
        clips: { type: "object", additionalProperties: true, optional: true },
        candidates: { type: "object", additionalProperties: true, optional: true },
    },
    additionalProperties: true,
};

export interface ClipIndexEntry {
    id: string;
    title: string;
    hpath: string;
    box: string;
    status: ClipStatus | "";
    url: string;
    site: string;
    author?: string;
    internal?: boolean;
    /** 思源根块 IAL.tags 的只读投影；不是 custom-clip-* 属性。 */
    tags: string[];
    /** 收录入口（custom-clip-src），用于来源筛选。 */
    src: string;
    time: string;
    /** 最近一次显式完成的时刻；空串 = 完成时间未知（D-0028）。 */
    doneTime: string;
    words: number;
    minutes: number;
    priority: number;
    rating: number;
    /** 用户显式收藏标记（custom-clip-favorite）；缺省 false。 */
    favorite: boolean;
    surfaced: string;
    pinned?: string;
    summary: string;
    /** 单文件快照 assets 路径 */
    snapshot: string;
    aiTags: string[];
    contentType: string;
    timeSource: string;
    updated: string;
    readPoint?: string;
    readingPosition?: ReadingPosition;
}

/** 未收录候选：无有效状态；可能已有来源 URL，显式收录时补齐缺失字段。 */
export interface CandidateEntry {
    id: string;
    title: string;
    hpath: string;
    box: string;
    updated: string;
    url: string;
    site: string;
    author?: string;
    /** 候选根块 IAL.tags 的只读投影。 */
    tags: string[];
    evidence: CandidateEvidence[];
    missing: CandidateMissing[];
}

export interface GleanIndex {
    version: number;
    updatedAt: string;
    clips: Record<string, ClipIndexEntry>;
    candidates: Record<string, CandidateEntry>;
}

const knownClipDocIds = new Set<string>();

/** 最近一次成功落盘/读取的索引内容指纹（不含 updatedAt），用于内容未变跳过整文件保存。 */
const persistedContentFingerprints = new WeakMap<Plugin, string>();
const indexContentFingerprint = (index: GleanIndex): string => `${JSON.stringify(index.clips)}|${JSON.stringify(index.candidates)}`;
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const numberOr = (value: unknown, fallback: number): number => (typeof value === "number" ? value : fallback);
const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === "string") : []);
const canPublishIndex = (plugin: Plugin, shouldPublish?: () => boolean): boolean => shouldPublish
    ? shouldPublish()
    : (plugin && "loaded" in plugin ? (plugin as { loaded?: boolean }).loaded !== false : true);
const asRecord = (value: unknown): Record<string, never> => (value && typeof value === "object" ? value : {}) as Record<string, never>;

/** 获取当前内存中已剪藏文档 ID 集合（只读快照） */
export function getKnownClipDocIds(): ReadonlySet<string> {
    return knownClipDocIds;
}

/** O(1) 快速判定文档 ID 是否属于已剪藏文章 */
export function isKnownClipDocId(docId: string): boolean {
    return knownClipDocIds.has(docId);
}

/** 全量同步已剪藏文档 ID 集合 */
export function syncClipDocIds(ids: Iterable<string>): void {
    knownClipDocIds.clear();
    for (const id of ids) {
        if (id) knownClipDocIds.add(id);
    }
}

/** 增量登记剪藏文档 ID */
export function addClipDocId(docId: string): void {
    if (docId) knownClipDocIds.add(docId);
}

/** 移除剪藏文档 ID */
export function removeClipDocId(docId: string): void {
    if (docId) knownClipDocIds.delete(docId);
}

export function emptyIndex(): GleanIndex {
    return { version: INDEX_VERSION, updatedAt: "", clips: {}, candidates: {} };
}

/**
 * 索引写入互斥：load→改→save 的读改写段必须整体串行，避免并发动作互相覆盖。
 * 这里只约束当前插件实例；索引是可由完整对账随时重建的派生缓存。
 */
let indexLock: Promise<unknown> = Promise.resolve();

export function withIndexLock<T>(task: () => Promise<T>): Promise<T> {
    const run = indexLock.then(task, task);
    indexLock = run.catch(() => undefined);
    return run;
}

/** 索引文件损坏后禁止增量覆盖，等待完整对账/重建确认。 */
let indexCorrupted = false;

/** 由完整对账/重建完成后调用，解除损坏保护。 */
export function confirmIndexRebuilt(): void {
    indexCorrupted = false;
}

/**
 * 增量写入前读取当前保护状态。
 *
 * 索引是派生缓存，读取损坏时增量写不能用空/局部快照覆盖原文件；
 * 写属性的调用方需要据此把“属性已写入、索引待重建”反馈给界面。
 */
export function isIndexCorrupted(): boolean {
    return indexCorrupted;
}

export async function loadIndex(plugin: Plugin, options: { strict?: boolean; shouldPublish?: () => boolean } = {}): Promise<GleanIndex> {
    try {
        const raw = await plugin.loadData(INDEX_FILE);
        if (!raw || typeof raw !== "object") {
            persistedContentFingerprints.delete(plugin);
            return emptyIndex();
        }
        // 兼容读门禁：历史无 version 字段的旧索引按 v0 迁移到 v1；未知/未来版本 fail-closed 并隔离原文。
        const rawVersion = (raw as { version?: unknown }).version;
        const gateInput = rawVersion === undefined
            ? { ...(raw as Record<string, unknown>), version: INDEX_LEGACY_UNVERSIONED }
            : raw;
        let quarantineRaw: string | null = null;
        const gate = parseLvBoundaryJson<Record<string, unknown>>(JSON.stringify(gateInput), {
            boundary: "storage-load",
            schema: INDEX_BOUNDARY_SCHEMA,
            source: INDEX_FILE,
            expectedSchemaVersion: INDEX_VERSION,
            schemaVersionField: "version",
            compatVersions: [INDEX_LEGACY_UNVERSIONED],
            migrate: (_fromVersion, value) => ({ ...(value as Record<string, unknown>), version: INDEX_VERSION }),
            quarantine: (input) => {
                quarantineRaw = input.raw;
                return INDEX_QUARANTINE_FILE;
            },
        });
        if (!gate.ok || !gate.value) {
            if (quarantineRaw !== null && typeof plugin.saveData === "function") {
                try { await plugin.saveData(INDEX_QUARANTINE_FILE, quarantineRaw); } catch (error) { console.warn("[g] quarantine save failed:", error); }
            }
            throw new Error(`index boundary rejected: ${gate.code}${gate.error ? `: ${gate.error}` : ""}`);
        }
        const index = gate.value as Partial<GleanIndex>;
        const rawCandidates = asRecord(index.candidates);
        const candidates: Record<string, CandidateEntry> = {};
        for (const [id, value] of Object.entries(rawCandidates as Record<string, Partial<CandidateEntry>>)) {
            if (!value || typeof value !== "object") continue;
            const entry: CandidateEntry = {
                id: text(value.id) || id,
                author: normalizeAuthor(value.author) ?? "",
                tags: stringList(value.tags),
                evidence: Array.isArray(value.evidence) ? value.evidence as CandidateEvidence[] : [],
                missing: Array.isArray(value.missing) ? value.missing as CandidateMissing[] : ["status"],
            } as CandidateEntry;
            for (const key of ["title", "hpath", "box", "updated", "url", "site"] as const) entry[key] = text(value[key]);
            candidates[id] = entry;
        }
        const rawClips = asRecord(index.clips);
        const clips: Record<string, ClipIndexEntry> = {};
        for (const [id, value] of Object.entries(rawClips as Record<string, Partial<ClipIndexEntry>>)) {
            if (!value || typeof value !== "object") continue;
            const entry: ClipIndexEntry = {
                ...(value as ClipIndexEntry),
                id: text(value.id) || id,
                status: value.status ?? "",
                author: normalizeAuthor(value.author) ?? "",
                internal: value.internal === true,
                tags: stringList(value.tags),
                words: numberOr(value.words, 0),
                minutes: numberOr(value.minutes, 0),
                priority: numberOr(value.priority, 3),
                rating: numberOr(value.rating, 0),
                favorite: value.favorite === true,
                aiTags: stringList(value.aiTags),
            } as ClipIndexEntry;
            for (const key of ["title", "hpath", "box", "url", "site", "src", "time", "doneTime", "surfaced", "pinned", "summary", "snapshot", "contentType", "timeSource", "updated"] as const) entry[key] = text(value[key]);
            clips[id] = entry;
        }
        const canPublish = canPublishIndex(plugin, options.shouldPublish);
        if (canPublish) {
            syncClipDocIds(Object.keys(clips));
        }
        persistedContentFingerprints.set(plugin, indexContentFingerprint({ version: INDEX_VERSION, updatedAt: "", clips, candidates }));
        return { version: INDEX_VERSION, updatedAt: text(index.updatedAt), clips, candidates };
    } catch (error) {
        indexCorrupted = true;
        console.warn("[g] index corrupt:", error);
        if (options.strict) throw error;
        return emptyIndex();
    }
}

export async function saveIndex(plugin: Plugin, index: GleanIndex, options: { repair?: boolean; strict?: boolean; shouldPublish?: () => boolean } = {}): Promise<GleanIndex> {
    if (indexCorrupted && !options.repair) {
        // 损坏未消除前拒绝增量落盘，避免空/局部索引覆盖原文件。
        console.warn("[g] index corrupt memory-only");
        if (options.strict) throw new Error("index persistence is suspended until rebuild");
        return index;
    }
    const canPublish = canPublishIndex(plugin, options.shouldPublish);
    if (canPublish) {
        syncClipDocIds(Object.keys(index.clips));
    }
    index.version = INDEX_VERSION;
    const fingerprint = indexContentFingerprint(index);
    // 派生索引仅内容变化时落盘：只刷新 updatedAt 的空对账不再重写 100KB+ 文件，也不再触发 vault 备份。
    if (!indexCorrupted && persistedContentFingerprints.get(plugin) === fingerprint) {
        return index;
    }
    index.updatedAt = new Date().toISOString();
    await plugin.saveData(INDEX_FILE, index);
    persistedContentFingerprints.set(plugin, fingerprint);
    if (canPublish) scheduleVaultAutoBackup();
    return index;
}

export interface ClipIndexMutation {
    doc: { id: string; title: string; hpath: string; box: string; updated: string };
    ial: Record<string, string>;
}

const pendingIndexBatches = new WeakMap<Plugin, [ClipIndexMutation[], Promise<void>]>();

/**
 * 高频增量索引更新入口：同一 tick/短窗口的多次属性写合并成一次索引读改写与 saveData。
 * 每一批由 withIndexLock 串行执行，并在批内按到达顺序重放全部 mutation（不会丢最后一次）；
 * 调用方仍等待真实落盘结果，因此索引失败可恢复语义与原先逐次 saveIndex 一致。
 */
export function queueClipIndexMutation(plugin: Plugin, mutation: ClipIndexMutation): Promise<void> {
    let batch = pendingIndexBatches.get(plugin);
    if (!batch) {
        const mutations: ClipIndexMutation[] = [];
        const promise = new Promise<void>((resolve) => setTimeout(resolve, 0)).then(() => {
            pendingIndexBatches.delete(plugin);
            return withIndexLock(async () => {
                const index = await loadIndex(plugin);
                for (const { doc, ial } of mutations) applyAttrsToIndex(index, doc, ial);
                await saveIndex(plugin, index, { strict: true });
            });
        });
        batch = [mutations, promise];
        pendingIndexBatches.set(plugin, batch);
    }
    batch[0].push(mutation);
    return batch[1];
}

/** 用一篇文档的最新 IAL 更新索引条目（clip 与 candidate 二选一）。 */
export function applyAttrsToIndex(
    index: GleanIndex,
    doc: { id: string; title: string; hpath: string; box: string; updated: string },
    ial: Record<string, string>,
    probe: CandidateProbe = inspectCandidate({ ial, title: doc.title, hpath: doc.hpath }),
): void {
    const attrs = parseClipAttrs(ial);
    const isClip = Boolean(attrs.status);
    if (isClip) {
        knownClipDocIds.add(doc.id);
        delete index.candidates[doc.id];
        const clip = {
            id: doc.id,
            title: doc.title,
            hpath: doc.hpath,
            box: doc.box,
            status: attrs.status ?? "",
            author: attrs.author ?? "",
            internal: attrs.internal === true,
            tags: parseUserTags(ial.tags),
            words: attrs.words ?? 0,
            minutes: attrs.minutes ?? 0,
            priority: attrs.priority ?? 3,
            rating: attrs.rating ?? 0,
            favorite: attrs.favorite === true,
            surfaced: attrs.lastSurfaced ?? "",
            pinned: attrs.pinned ?? "",
            aiTags: attrs.aiTags,
            ...(attrs.readPoint ? { readPoint: attrs.readPoint } : {}),
            ...(attrs.readingPosition ? { readingPosition: attrs.readingPosition } : {}),
            updated: doc.updated,
        } as ClipIndexEntry;
        for (const key of ["url", "site", "src", "time", "doneTime", "summary", "snapshot", "contentType", "timeSource"] as const) {
            (clip as unknown as Record<string, unknown>)[key] = attrs[key] ?? "";
        }
        index.clips[doc.id] = clip;
    } else {
        knownClipDocIds.delete(doc.id);
        delete index.clips[doc.id];
        if (!probe.eligible) {
            delete index.candidates[doc.id];
            return;
        }
        // 键序必须与 loadIndex 重建候选对象一致：指纹用 JSON.stringify，键序不同会让内容未变
        // 的每轮对账被误判为变化，引发约 60-106s 周期的索引全量重写。
        index.candidates[doc.id] = {
            id: doc.id,
            author: attrs.author ?? "",
            tags: parseUserTags(ial.tags),
            evidence: probe.evidence,
            missing: probe.missing,
            title: doc.title,
            hpath: doc.hpath,
            box: doc.box,
            updated: doc.updated,
            url: probe.url,
            site: probe.site,
        };
    }
}

export function removeDocFromIndex(index: GleanIndex, docId: string): void {
    knownClipDocIds.delete(docId);
    delete index.clips[docId];
    delete index.candidates[docId];
}
