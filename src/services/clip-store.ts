/**
 * 属性服务层（T-1100）：读库文章属性的单点读写封装。
 * 全插件只有这里允许写 custom-clip-* 键（schema.ts 定义键名，这里执行纪律）：
 * - schema 校验 + 序列化（domain/schema.ts）
 * - 幂等：captureClip 对已有有效状态的文档不重复写时间戳；URL-only 文档补齐缺失字段
 * - 用户手填字段保护：captureClip/updateClip 对"已有值的手填字段"拒绝静默覆盖（除非显式 force）
 * - 每次写成功后增量同步派生索引
 */
import type { Plugin } from "siyuan";
import {
    batchGetBlockAttrs,
    exportMdContent,
    getBlockAttrs,
    querySql,
    setBlockAttrs,
    type KernelErrorKind,
    type DocRow,
    type Ial,
    type ExportMarkdownOptions,
} from "../api/client";
import { inspectCandidate } from "../domain/candidate-policy";
import { withDocLock } from "../libs/notice.ts";
import { safeDocTitleFromHPath, lvSnapshotVault } from "../libs/lv-notice-kit.ts";
import { withPreMigrationSnapshot } from "../libs/lv-en-wire.ts";
import {
    ATTR,
    CLIP_HIGHLIGHT_COLORS,
    CLIP_REQUEST_ID_ATTR,
    documentTimeFromId,
    parseClipAttrs,
    parseUserTags,
    captureDefaults,
    serializePatch,
    siteFromUrl,
    siyuanTimestamp,
    type ClipAttrs,
    type ClipPatch,
    type ClipStatus,
} from "../domain/schema";
import { inspectClipMarkdown } from "../domain/content";
import { evaluateAutoTriage } from "../domain/auto-triage";
import { canonicalUrlKey, normalizeUrl } from "../domain/url";
import { canonicalWechatUrlKey } from "../domain/wechat";
import { sanitizeDocTitleSegment, sanitizeRootPrefix } from "../domain/path-sanitize";
import { normalizeAuthor } from "../domain/author";
import { hasCardedBlockAttrs, readInPlaceCardQuestion } from "../domain/flashcard";
import { parseReadingPosition, serializeReadingPosition, type ReadingPosition } from "../domain/reading-position";
import { META_CALLOUT_SLOT_KEY, META_CALLOUT_SLOT_VALUE } from "../domain/meta-callout";
import { DAILY_NOTE_SLOT_KEY } from "../domain/daily-note";
import {
    applyAttrsToIndex,
    confirmIndexRebuilt,
    emptyIndex,
    loadIndex,
    queueClipIndexMutation,
    saveIndex,
    withIndexLock,
    type CandidateEntry,
    type ClipIndexEntry,
    type GleanIndex,
} from "./index-store";
import { loadSettings, normalizeSettings, type GleanSettings } from "./settings";
import { assertNotebookWritable, assertOwnersWritable, EncryptedNotebookError } from "./encrypted-notebook";
import { scheduleVaultAutoBackup } from "./vault-schedule.ts";

export interface DocMeta {
    id: string;
    title: string;
    hpath: string;
    box: string;
    updated: string;
}

export interface ScanPreview {
    total: number;
    confirmed: number;
    candidates: number;
    candidatesMissingUrl: number;
    ordinary: number;
    examples: {
        confirmed: Array<Pick<ClipIndexEntry, "id" | "title" | "hpath" | "status" | "url">>;
        candidates: Array<Pick<CandidateEntry, "id" | "title" | "hpath" | "url" | "missing">>;
        ordinary: Array<Pick<DocMeta, "id" | "title" | "hpath">>;
    };
}

/** 读单篇属性（强类型视图） */export async function readClip(docId: string): Promise<ClipAttrs> {
    const ial = await getBlockAttrs(docId);
    return parseClipAttrs(ial);
}

/**
 * 3.9 加密本写入口卫兵：目标文档/块落在加密笔记本内时抛可读错误，
 * 而不是把内核 `Conf.Language(313)` 原样抛给用户。
 * 判定失败（清单/归属读取异常）时放行，由内核做最终校验。
 */
async function assertWriteTargetAllowed(...blockIDs: string[]): Promise<void> {
    const ids = blockIDs.map((id) => String(id ?? "").trim()).filter(Boolean);
    if (!ids.length) return;
    try {
        await assertOwnersWritable(ids);
    } catch (error) {
        if (error instanceof EncryptedNotebookError) throw error;
        // 其它异常（离线/查询失败）保持旧行为：交给内核兜底
    }
}

/**
 * 读取引述块的视觉颜色标记。引述块不是读库文章根文档，因而不进入
 * ClipAttrs；仍由 clip-store 统一封装 custom-clip-* 属性访问，避免 UI/查询
 * 服务绕过属性访问边界。
 */
export async function readHighlightColor(blockId: string): Promise<string> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return "";
    try {
        const ial = await getBlockAttrs(blockId);
        const value = ial[ATTR.highlightColor] ?? "";
        return (CLIP_HIGHLIGHT_COLORS as readonly string[]).includes(value) ? value : "";
    } catch {
        return "";
    }
}

/** 设置或清除引述块颜色标记与金句收集属性。仅允许 schema 规定的颜色值。 */
export async function writeHighlightColor(blockId: string, color: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return;
    await assertWriteTargetAllowed(blockId);
    const value = (CLIP_HIGHLIGHT_COLORS as readonly string[]).includes(color) ? color : "";
    await setBlockAttrs(
        blockId,
        value
            ? { [ATTR.highlightColor]: value, [ATTR.gleanHighlight]: "true" }
            : { [ATTR.highlightColor]: null, [ATTR.gleanHighlight]: null }
    );
    scheduleVaultAutoBackup();
}

/** 标记引述金句块属性（符合 Issue #17 联动官方多维数据库建议） */
export async function markGleanHighlight(blockId: string, color?: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return;
    await assertWriteTargetAllowed(blockId);
    const patch: Record<string, string | null> = {
        [ATTR.gleanHighlight]: "true",
    };
    if (color && (CLIP_HIGHLIGHT_COLORS as readonly string[]).includes(color)) {
        patch[ATTR.highlightColor] = color;
    }
    await setBlockAttrs(blockId, patch);
    scheduleVaultAutoBackup();
}

/** 标记高亮/引述块已通过生态桥真实创建闪卡（custom-lv-carded="true"，兼容写 custom-lv-glean-carded），严禁修改前台编辑器 DOM。 */
export async function markHighlightCarded(blockId: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return;
    await setBlockAttrs(blockId, { [ATTR.carded]: "true", [ATTR.gleanCarded]: "true" });
    scheduleVaultAutoBackup();
}

/** 原位属性制卡：向已有正文块写入制卡属性（严禁篡改原文 Markdown）。 */
export async function writeInPlaceFlashcardAttrs(blockId: string, attrs: Record<string, string | null>): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) throw new Error("块 ID 无效");
    await assertWriteTargetAllowed(blockId);
    await setBlockAttrs(blockId, attrs);
    scheduleVaultAutoBackup();
}

/** 读取块是否已制卡（读 custom-lv-carded 兼容旧 custom-lv-glean-carded）、原位提问标题与制卡来源。 */
export async function readBlockCardedState(blockId: string): Promise<{ carded: boolean; riffTitle: string; source: string }> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return { carded: false, riffTitle: "", source: "" };
    try {
        const ial = await getBlockAttrs(blockId);
        return {
            carded: hasCardedBlockAttrs(ial),
            riffTitle: readInPlaceCardQuestion(ial),
            source: typeof ial?.["custom-lv-source"] === "string" ? ial["custom-lv-source"] : "",
        };
    } catch {
        return { carded: false, riffTitle: "", source: "" };
    }
}

/** 原位制卡属性回读：预期键全部精确落盘才为 true，读不到或值不一致都不算成功。 */
export async function verifyInPlaceFlashcardAttrs(blockId: string, attrs: Record<string, string | null>): Promise<boolean> {
    try {
        const ial = await getBlockAttrs(blockId);
        return Boolean(ial) && Object.entries(attrs).every(([key, value]) => (ial[key] ?? null) === value);
    } catch {
        return false;
    }
}

/** 统一封装批注块扩展属性写入（tags / memo / replies / whale 双向写回），遵守 clip-store 单点属性写边界。 */
export async function writeAnnotationAttrs(blockId: string, attrs: Record<string, string | null>): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return;
    await assertWriteTargetAllowed(blockId);
    await setBlockAttrs(blockId, attrs);
    scheduleVaultAutoBackup();
}

/** 为指定块写入思源原生 memo 属性（备注一等公民） */
export async function writeBlockMemo(blockId: string, memo: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return;
    await assertWriteTargetAllowed(blockId);
    const trimmed = memo.trim();
    await setBlockAttrs(blockId, { memo: trimmed ? trimmed : null });
}

export const GLEAN_READING_BOOKMARK_TEXT = "📖 拾遗续读断点" as const;

/** 同步思源原生 bookmark 属性（书签一等公民），并清理旧断点上的书签 */
export async function syncReadingBookmark(targetBlockId: string, previousBlockId?: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(targetBlockId)) return;
    try {
        await setBlockAttrs(targetBlockId, { bookmark: GLEAN_READING_BOOKMARK_TEXT });
        if (previousBlockId && previousBlockId !== targetBlockId && /^\d{14}-[0-9a-z]{7}$/.test(previousBlockId)) {
            // 获取旧块属性，如果旧块书签确实是拾遗书签，则清理
            try {
                const ial = await getBlockAttrs(previousBlockId);
                if (ial?.bookmark === GLEAN_READING_BOOKMARK_TEXT) {
                    await setBlockAttrs(previousBlockId, { bookmark: null });
                }
            } catch {
                // 旧块若已被删除则忽略
            }
        }
    } catch (e) {
        console.debug("[g] bookmark fallback:", e);
    }
}

/** 清理块上的拾遗原生书签 */
export async function clearReadingBookmark(blockId: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return;
    try {
        const ial = await getBlockAttrs(blockId);
        if (ial?.bookmark === GLEAN_READING_BOOKMARK_TEXT) {
            await setBlockAttrs(blockId, { bookmark: null });
        }
    } catch {
        // 忽略
    }
}

/** 为导读卡片块挂载 custom-glean-slot="meta-callout" 属性，由 clip-store 统一封装保障数据主权 */
export async function setMetaCalloutSlotAttr(blockId: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return;
    await setBlockAttrs(blockId, { [META_CALLOUT_SLOT_KEY]: META_CALLOUT_SLOT_VALUE });
}

/** 为日记阅读记录块挂载 custom-glean-reading-doc 与统一 LifeLog 属性，由 clip-store 统一封装保障数据主权 */
export async function setDailyNoteSlotAttr(
    blockId: string,
    docId: string,
    extraAttrs?: Record<string, string>,
): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return;
    await setBlockAttrs(blockId, { ...(extraAttrs ?? {}), [DAILY_NOTE_SLOT_KEY]: docId });
}

export async function readClipDocument(docId: string, exportOptions: ExportMarkdownOptions = {}): Promise<{ meta: DocMeta; attrs: ClipAttrs; markdown: string }> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(docId)) throw new Error("Invalid document ID");
    const [meta, attrs, exported] = await Promise.all([fetchDocMeta(docId), readClip(docId), exportMdContent(docId, exportOptions)]);
    if (!meta.box || !meta.hpath || typeof exported?.content !== "string") throw new Error("Document unavailable");
    return { meta, attrs, markdown: exported.content };
}

export interface ReadingClipContext {
    id: string;
    title: string;
    status: ClipStatus;
    contentType: ClipAttrs["contentType"];
    url: string;
    /** 载体诊断只读投影；未记录时保持 undefined，不猜测正文长度。 */
    words?: number;
    /** 真实阅读累计分钟；与预计 minutes 分离。 */
    readMinutes?: number;
    /** 写回时使用的原始 IAL 值；缺键为 null，用于并发冲突检测。 */
    readMinutesRaw: string | null;
    /** 阅读计时写回时校验文档仍在同一位置。 */
    location: { box: string; hpath: string };
    /** 伴生栏（阅读页签）用的只读投影；缺省时给中性默认。 */
    site?: string;
    author?: string;
    snapshot?: string;
    priority?: number;
    rating?: number;
    readingPosition?: ReadingPosition;
    readPoint?: string;
    tags?: string[];
    aiTags?: string[];
    time?: string;
    favorite?: boolean;
    readonly?: boolean;
}

export function isDocReadonlyByAttrs(ial: Record<string, string | null | undefined> | null | undefined): boolean {
    return ial?.["custom-sy-readonly"] === "true" || ial?.["custom-siyuan-readonly"] === "true";
}

export async function isDocumentReadonly(docId: string): Promise<boolean> {
    if (typeof window !== "undefined") {
        const sy = (window as unknown as { siyuan?: { isReadOnly?: boolean; isPublish?: boolean; config?: { readonly?: boolean } } }).siyuan;
        if (sy?.isReadOnly === true || sy?.isPublish === true || sy?.config?.readonly === true) return true;
    }
    if (!/^\d{14}-[0-9a-z]{7}$/.test(docId)) return false;
    try {
        const ial = await getBlockAttrs(docId);
        return isDocReadonlyByAttrs(ial);
    } catch {
        return false;
    }
}

/** 编辑器上下文只读当前根块属性；旧索引不能冒充正在阅读的状态。 */
export async function readClipContext(docId: string): Promise<ReadingClipContext | null> {
    const [ial, meta] = await Promise.all([getBlockAttrs(docId), fetchDocMeta(docId)]);
    const attrs = parseClipAttrs(ial);
    if (!attrs.status) return null;
    return {
        id: docId,
        title: safeDocTitleFromHPath(meta, meta.title || meta.hpath || ""),
        status: attrs.status,
        contentType: attrs.contentType,
        url: attrs.url ?? "",
        words: attrs.words,
        readMinutes: attrs.readMinutes,
        readMinutesRaw: ial[ATTR.readMinutes] ?? null,
        location: { box: meta.box, hpath: meta.hpath },
        site: attrs.site ?? "",
        author: attrs.author ?? "",
        snapshot: attrs.snapshot ?? "",
        priority: attrs.priority ?? 3,
        rating: attrs.rating ?? 0,
        readingPosition: attrs.readingPosition,
        readPoint: attrs.readPoint,
        tags: parseUserTags(ial.tags),
        aiTags: attrs.aiTags ?? [],
        time: attrs.time,
        favorite: Boolean(attrs.favorite),
        readonly: isDocReadonlyByAttrs(ial),
    };
}

const lastSavedReadPoints = new WeakMap<object, Map<string, string>>();

function rememberReadPoint(plugin: Plugin, docId: string, blockId: string): void {
    let map = lastSavedReadPoints.get(plugin);
    if (!map) {
        map = new Map();
        lastSavedReadPoints.set(plugin, map);
    }
    map.set(docId, blockId);
}

/** 记录视口断点续读块 ID（Issue #17 / D-0343），写入 custom-lv-read-point；未变化时立即短路 */
export async function saveReadPoint(plugin: Plugin, docId: string, blockId: string): Promise<boolean> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(docId) || !/^\d{14}-[0-9a-z]{7}$/.test(blockId)) return false;
    if (lastSavedReadPoints.get(plugin)?.get(docId) === blockId) {
        return true;
    }
    try {
        const currentAttrs = await getBlockAttrs(docId).catch(() => null);
        const current = parseClipAttrs(currentAttrs ?? {});
        if (current.readPoint === blockId && current.readingPosition?.blockId === blockId) {
            rememberReadPoint(plugin, docId, blockId);
            return true;
        }
        const position: ReadingPosition = {
            version: 1,
            blockId,
            offset: current.readingPosition?.blockId === blockId ? current.readingPosition.offset : 0,
            at: new Date().toISOString(),
        };
        await writeClip(plugin, docId, { readPoint: blockId, readingPosition: position });
        rememberReadPoint(plugin, docId, blockId);
        return true;
    } catch (e) {
        console.debug("[g] viewport fail:", docId, blockId, e);
        return false;
    }
}

/** 批量读取原始 IAL，供迁移预检与导入去重使用；属性端点仍只经本服务进入。 */
export async function batchReadClipAttrs(ids: string[]) {
    const pairs: Awaited<ReturnType<typeof batchGetBlockAttrs>> = [];
    for (let offset = 0; offset < ids.length; offset += 200) {
        pairs.push(...await batchGetBlockAttrs(ids.slice(offset, offset + 200)));
    }
    return pairs;
}

export interface WriteClipOptions {
    expectedAuthor?: string;
    expectedAttrs?: Record<string, string | null>;
    expectedLocation?: { box: string; hpath: string };
    /**
     * 手填字段保护：patch 里包含 url/status/priority/rating/author 且文档已有非空值时，
     * 默认跳过该键（返回 skippedKeys）；force=true 才允许覆盖（UI 显式操作）。
     */
    force?: boolean;
    /** 仅覆盖已有状态，用于显式收录或状态动作；其余手填字段继续保护。 */
    forceStatus?: boolean;
    /** 批量状态动作专用：未收录候选禁止仅靠 status 变成 clip。 */
    forbidStatusOnUnregistered?: boolean;
}

export interface WriteClipResult {
    attrs: ClipAttrs;
    skippedKeys: string[];
    /** 文档属性已读回确认，但两次派生索引保存都失败；调用方应提示刷新，不能当作写入失败。 */
    indexSyncFailed?: boolean;
}

export interface StatusWriteFailure {
    id: string;
    kind: KernelErrorKind;
}

export interface StatusWriteResult {
    ok: number;
    succeeded: string[];
    failures: StatusWriteFailure[];
    indexSyncFailed: string[];
}

export interface ReadingMinutesCommit {
    minutes: number;
    expectedRaw: string | null;
    expectedLocation: { box: string; hpath: string };
}

export interface ReadingCommitResult {
    raw: string | null;
    minutes: number;
}

export interface StatusWithReadingResult extends StatusWriteResult {
    reading?: ReadingCommitResult;
    readingError?: unknown;
}

function statusWriteResult(
    succeeded: string[],
    failures: StatusWriteFailure[],
    indexSyncFailed: string[],
    extra: { reading?: ReadingCommitResult; readingError?: unknown } = {},
): StatusWithReadingResult {
    const result: StatusWithReadingResult = { ok: succeeded.length, succeeded, failures, indexSyncFailed, ...extra };
    Object.defineProperties(result, {
        failures: { value: failures, enumerable: false },
        indexSyncFailed: { value: indexSyncFailed, enumerable: false },
    });
    return result;
}

function clipWriteErrorKind(error: unknown): KernelErrorKind {
    const kind = (error as { kind?: unknown } | null)?.kind;
    if (kind === "permission" || kind === "network" || kind === "timeout" || kind === "protocol" || kind === "kernel" || kind === "aborted" || kind === "superseded") return kind;
    const message = String((error as Error)?.message ?? error ?? "");
    if (/timeout|超时/iu.test(message)) return "timeout";
    if (/network|offline|fetch|连接|网络/iu.test(message)) return "network";
    return "kernel";
}

interface ClipUrlRow extends DocRow {
    url?: string | null;
    status?: string | null;
    unregistered?: string | null;
}

interface UrlLookupKeys {
    normalized: string;
    canonical: string;
    wechat: string;
}

const CLIP_URL_INDEX_LIMIT = 100000;

function urlLookupKeys(rawUrl: string): UrlLookupKeys {
    return {
        normalized: normalizeUrl(rawUrl),
        canonical: canonicalUrlKey(rawUrl),
        wechat: canonicalWechatUrlKey(rawUrl),
    };
}

function urlMatchesKeys(rawUrl: string, keys: UrlLookupKeys): boolean {
    if (!rawUrl) return false;
    if (keys.normalized && normalizeUrl(rawUrl) === keys.normalized) return true;
    if (keys.canonical && canonicalUrlKey(rawUrl) === keys.canonical) return true;
    if (keys.wechat && canonicalWechatUrlKey(rawUrl) === keys.wechat) return true;
    return false;
}

function appendUrlIndex(index: Map<string, ClipUrlRow[]>, key: string, row: ClipUrlRow): void {
    if (!key) return;
    const bucket = index.get(key);
    if (bucket) bucket.push(row);
    else index.set(key, [row]);
}

/** 规范化 URL 倒排索引：一次 SQL 联查结果按普通/规范/微信键建表，查重只做 O(1) 键查找。 */
function buildClipUrlIndex(rows: ClipUrlRow[]): Map<string, ClipUrlRow[]> {
    const index = new Map<string, ClipUrlRow[]>();
    for (const row of rows) {
        const rawUrl = typeof row.url === "string" ? row.url : "";
        if (!rawUrl) continue;
        const keys = urlLookupKeys(rawUrl);
        appendUrlIndex(index, keys.normalized, row);
        appendUrlIndex(index, keys.canonical, row);
        appendUrlIndex(index, keys.wechat, row);
    }
    return index;
}

function lookupClipUrlIndex(index: Map<string, ClipUrlRow[]>, keys: UrlLookupKeys): ClipUrlRow[] {
    const rows: ClipUrlRow[] = [];
    const seen = new Set<string>();
    for (const key of [keys.normalized, keys.canonical, keys.wechat]) {
        if (!key) continue;
        for (const row of index.get(key) ?? []) {
            if (seen.has(row.id)) continue;
            seen.add(row.id);
            rows.push(row);
        }
    }
    rows.sort((left, right) => (right.updated || "").localeCompare(left.updated || "") || right.id.localeCompare(left.id));
    return rows;
}

function isConflictUrlRow(row: ClipUrlRow, keys: UrlLookupKeys, exceptDocId?: string): boolean {
    if (row.id === exceptDocId) return false;
    if (String(row.unregistered ?? "").trim().toLowerCase() === "true" && !String(row.status ?? "").trim()) return false;
    return urlMatchesKeys(typeof row.url === "string" ? row.url : "", keys);
}

/**
 * 与已有读库文章比较 URL；返回冲突文章的轻量元数据。
 *
 * 主路径：单次 SQL 联查 `blocks` + `attributes` 取出全部 `custom-clip-url`，
 * 按规范化键建倒排索引后 O(1) 取候选；不再按页扫全库，也不再为每篇文档回读属性。
 * 仅当 SQL 未返回任何 URL 行且调用方提供插件实例时，才回退到派生索引已知 ID 的真实属性补查。
 */
export async function findClipUrlConflict(url: string, exceptDocId?: string, plugin?: Plugin): Promise<DocMeta | null> {
    const keys = urlLookupKeys(url);
    if (!keys.normalized) return null;
    const rows = await querySql<ClipUrlRow>(
        `SELECT b.id, b.content, b.hpath, b.box, b.updated, b.tag,
                a.value AS url,
                COALESCE(s.value, '') AS status,
                COALESCE(u.value, '') AS unregistered
         FROM blocks b
         JOIN attributes a ON a.block_id = b.id AND a.name = '${ATTR.url}'
         LEFT JOIN attributes s ON s.block_id = b.id AND s.name = '${ATTR.status}'
         LEFT JOIN attributes u ON u.block_id = b.id AND u.name = '${ATTR.unregistered}'
         WHERE b.type = 'd' AND a.value <> ''
         LIMIT ${CLIP_URL_INDEX_LIMIT}`
    );
    // 兼容只按旧列结构返回行的测试替身/旧夹具：仅当联查结果缺少 url 列时，按 ID 回读真实属性。
    if (rows.length > 0 && rows.some((row) => typeof row.url !== "string")) {
        const pairs = await batchReadClipAttrs(rows.map((row) => row.id));
        const attrsById = new Map(pairs.map((pair) => [pair.id, pair.attrs]));
        for (const row of rows) {
            const attrs = attrsById.get(row.id) ?? {};
            row.url = attrs[ATTR.url] ?? "";
            row.status = attrs[ATTR.status] ?? "";
            row.unregistered = attrs[ATTR.unregistered] ?? "";
        }
    }
    const index = buildClipUrlIndex(rows);
    for (const row of lookupClipUrlIndex(index, keys)) {
        if (!isConflictUrlRow(row, keys, exceptDocId)) continue;
        return rowToMeta(row);
    }
    if (rows.length > 0 || !plugin) return null;
    // SQL 为空时的保守补查：派生索引已知文档的真实属性可能早于 SQL 属性索引更新。
    const indexCache = await loadIndex(plugin, { strict: true });
    const knownIds = [...new Set([...Object.keys(indexCache.clips), ...Object.keys(indexCache.candidates)])]
        .filter((id) => id !== exceptDocId && /^\d{14}-[0-9a-z]{7}$/.test(id));
    if (knownIds.length === 0) return null;
    const pairs = await batchReadClipAttrs(knownIds);
    for (const pair of pairs) {
        if (pair.id === exceptDocId) continue;
        if (pair.attrs[ATTR.unregistered]?.toLowerCase() === "true" && !pair.attrs[ATTR.status]) continue;
        if (!urlMatchesKeys(pair.attrs[ATTR.url] || "", keys)) continue;
        const meta = await fetchDocMeta(pair.id);
        if (!meta.box || !meta.hpath) continue;
        return meta;
    }
    return null;
}

export class AuthorEditError extends Error {
    readonly reason: "changed" | "invalid";
    constructor(reason: AuthorEditError["reason"]) {
        super(reason);
        this.reason = reason;
    }
}

export interface AuthorEditSnapshot { raw: string; author: string }
export interface SaveClipAuthorResult {
    snapshot: AuthorEditSnapshot;
    indexSyncFailed: boolean;
}

export async function readClipAuthor(docId: string): Promise<AuthorEditSnapshot> {
    const meta = await fetchDocMeta(docId);
    if (!meta.box || !meta.hpath) throw new AuthorEditError("changed");
    const ial = await getBlockAttrs(docId);
    const attrs = parseClipAttrs(ial);
    if (!attrs.status || attrs.internal) throw new AuthorEditError("changed");
    return { raw: ial[ATTR.author] ?? "", author: attrs.author ?? "" };
}

const explicitEdits = new WeakMap<Plugin, Map<string, Promise<void>>>();

async function automaticSnapshotEnabled(plugin: Plugin): Promise<boolean> {
    const cached = (plugin as Plugin & { settings?: unknown }).settings;
    if (cached !== undefined) return normalizeSettings(cached).snapshotOnCapture;
    try {
        return (await loadSettings(plugin, { strict: true })).snapshotOnCapture;
    } catch {
        return false;
    }
}

/**
 * 串行执行同一篇文章的属性读改写。
 *
 * 公开给需要组合多个读取/写入步骤的服务（例如重浮和阅读计时），
 * 避免服务层在队列外先读快照、再写回而互相覆盖。
 */
export type QueuedClipWriter = (patch: ClipPatch, options?: WriteClipOptions) => Promise<WriteClipResult>;

export function withClipEditQueue<Result>(plugin: Plugin, docId: string, action: (write: QueuedClipWriter) => Promise<Result>): Promise<Result> {
    let queues = explicitEdits.get(plugin);
    if (!queues) { queues = new Map(); explicitEdits.set(plugin, queues); }
    const pending = queues.get(docId) ?? Promise.resolve();
    const write: QueuedClipWriter = (patch, options = {}) => writeClipUnlocked(plugin, docId, patch, options);
    const result = pending.then(() => action(write));
    const settled = result.then(() => {}, () => {});
    queues.set(docId, settled);
    void settled.then(() => { if (queues.get(docId) === settled) queues.delete(docId); });
    return result;
}

function queueClipEdit<Result>(plugin: Plugin, docId: string, action: (write: QueuedClipWriter) => Promise<Result>): Promise<Result> {
    return withClipEditQueue(plugin, docId, action);
}

export async function saveClipAuthor(plugin: Plugin, docId: string, expected: string, draft: string): Promise<SaveClipAuthorResult> {
    const author = normalizeAuthor(draft);
    if (author === null) throw new AuthorEditError("invalid");
    return queueClipEdit(plugin, docId, async (write) => {
        const before = await readClipAuthor(docId);
        if (before.raw !== expected) throw new AuthorEditError("changed");
        const written = await write({ author }, { force: true, expectedAuthor: expected });
        const after = await readClipAuthor(docId);
        if (after.raw !== author) throw new AuthorEditError("changed");
        return { snapshot: after, indexSyncFailed: written.indexSyncFailed === true };
    });
}

export class ClipRestoreError extends Error {
    readonly reason: "changed" | "missing" | "internal" | "conflict";
    constructor(reason: ClipRestoreError["reason"]) { super(reason); this.reason = reason; }
}

export interface ClipAttributeSnapshot { meta: DocMeta; attrs: Ial }

export interface ReadingPositionSnapshot { raw: string | null; position: ReadingPosition | null; meta: DocMeta }

export interface ReadingMinutesSnapshot { raw: string | null; minutes: number; statusRaw: string | null; meta: DocMeta }

export async function readReadingPosition(docId: string): Promise<ReadingPositionSnapshot> {
    const snapshot = await readClipAttributeSnapshot(docId);
    const attrs = parseClipAttrs(snapshot.attrs);
    if (!attrs.status || attrs.internal) throw new ClipRestoreError("changed");
    const raw = snapshot.attrs[ATTR.readingPosition] ?? null;
    return { raw, position: parseReadingPosition(raw), meta: snapshot.meta };
}

export async function readReadingMinutes(docId: string): Promise<ReadingMinutesSnapshot> {
    const snapshot = await readClipAttributeSnapshot(docId);
    const attrs = parseClipAttrs(snapshot.attrs);
    if (!attrs.status || attrs.internal) throw new ClipRestoreError("changed");
    return {
        raw: snapshot.attrs[ATTR.readMinutes] ?? null,
        minutes: attrs.readMinutes ?? 0,
        statusRaw: snapshot.attrs[ATTR.status] ?? null,
        meta: snapshot.meta,
    };
}

export interface ReadingMinutesExpectation {
    raw: string | null;
    location: { box: string; hpath: string };
}

/** 只在显式标记已读后写回完整分钟，并检查属性原值与文档位置未被外部修改。 */
export async function saveReadingMinutes(plugin: Plugin, docId: string, expected: ReadingMinutesExpectation, minutes: number): Promise<ReadingMinutesSnapshot> {
    if (!Number.isInteger(minutes) || minutes < 0 || expected.location.box.length === 0 || expected.location.hpath.length === 0) {
        throw new ClipRestoreError("changed");
    }
    const serialized = String(minutes);
    return queueClipEdit(plugin, docId, async (write) => {
        const current = await readReadingMinutes(docId);
        if (current.raw !== expected.raw || current.meta.box !== expected.location.box || current.meta.hpath !== expected.location.hpath) {
            throw new ClipRestoreError("changed");
        }
        let writeError: unknown;
        try {
            await write({ readMinutes: minutes }, {
                force: true,
                expectedAttrs: { [ATTR.readMinutes]: expected.raw, [ATTR.status]: current.statusRaw },
                expectedLocation: expected.location,
            });
        } catch (error) {
            if (error instanceof ClipRestoreError) throw error;
            writeError = error;
        }
        const after = await readReadingMinutes(docId);
        if (after.raw !== serialized || after.meta.box !== expected.location.box || after.meta.hpath !== expected.location.hpath) {
            if (writeError) throw writeError;
            throw new ClipRestoreError("changed");
        }
        return after;
    });
}

/**
 * 标记状态（含 doneTime）与阅读分钟合并为单次属性写入 + 单次索引落盘。
 * 分钟期望冲突时保持旧语义：状态仍写入成功，readingError 返回给调用方提示；其它失败按状态写失败返回。
 */
export async function completeClipStatusWithReading(
    plugin: Plugin,
    docId: string,
    status: ClipStatus,
    reading?: ReadingMinutesCommit,
): Promise<StatusWithReadingResult> {
    const statusPatch: Partial<ClipAttrs> = { status };
    if (status === "done") statusPatch.doneTime = siyuanTimestamp();
    const statusOptions: WriteClipOptions = { forceStatus: true, forbidStatusOnUnregistered: true };
    const success = (result: WriteClipResult, extra?: { reading?: ReadingCommitResult; readingError?: unknown }): StatusWithReadingResult =>
        statusWriteResult([docId], [], result.indexSyncFailed ? [docId] : [], extra);
    const failure = (error: unknown): StatusWithReadingResult =>
        statusWriteResult([], [{ id: docId, kind: clipWriteErrorKind(error) }], []);

    if (!reading) {
        try {
            return success(await writeClip(plugin, docId, statusPatch, statusOptions));
        } catch (error) {
            return failure(error);
        }
    }

    const validMinutes = Number.isInteger(reading.minutes) && reading.minutes >= 0;
    const validLocation = Boolean(reading.expectedLocation?.box && reading.expectedLocation?.hpath);
    if (!validMinutes || !validLocation) {
        const readingError = new ClipRestoreError("changed");
        try {
            return success(await writeClip(plugin, docId, statusPatch, statusOptions), { readingError });
        } catch (error) {
            return failure(error);
        }
    }

    let readingError: unknown;
    try {
        const result = await writeClip(plugin, docId, { ...statusPatch, readMinutes: reading.minutes }, {
            ...statusOptions,
            expectedAttrs: { [ATTR.readMinutes]: reading.expectedRaw },
            expectedLocation: reading.expectedLocation,
        });
        if (result.attrs.readMinutes === reading.minutes) {
            return success(result, { reading: { raw: String(reading.minutes), minutes: reading.minutes } });
        }
        readingError = new ClipRestoreError("changed");
        return success(result, { readingError });
    } catch (error) {
        if (!(error instanceof ClipRestoreError)) return failure(error);
        readingError = error;
    }
    // 分钟期望值/位置在此前被外部改动：不阻断用户显式完成状态，按旧流程仅报告分钟写回失败。
    try {
        return success(await writeClip(plugin, docId, statusPatch, statusOptions), { readingError });
    } catch (error) {
        return failure(error);
    }
}

/**
 * 在同一篇文章的串行队列内累加真实阅读分钟。
 * 读取、校验、写回和读回必须属于同一个队列项，避免两个阅读页签
 * 同时结算时都基于旧值计算而丢失其中一份增量。
 */
export async function addReadingMinutes(plugin: Plugin, docId: string, gained: number): Promise<number> {
    if (!Number.isSafeInteger(gained) || gained <= 0) throw new ClipRestoreError("changed");
    return queueClipEdit(plugin, docId, async (write) => {
        const current = await readReadingMinutes(docId);
        const next = current.minutes + gained;
        if (!Number.isSafeInteger(next) || next < 0) throw new ClipRestoreError("changed");
        const expectedLocation = { box: current.meta.box, hpath: current.meta.hpath };
        await write({ readMinutes: next }, {
            force: true,
            expectedAttrs: { [ATTR.readMinutes]: current.raw, [ATTR.status]: current.statusRaw },
            expectedLocation,
        });
        const after = await readReadingMinutes(docId);
        if (after.minutes !== next || after.meta.box !== expectedLocation.box || after.meta.hpath !== expectedLocation.hpath) {
            throw new ClipRestoreError("changed");
        }
        return gained;
    });
}

export async function verifyReadingBlock(docId: string, blockId: string): Promise<void> {
    if (!/^\d{14}-[a-z0-9]{7}$/.test(docId) || !/^\d{14}-[a-z0-9]{7}$/.test(blockId)) throw new ClipRestoreError("missing");
    const rows = await querySql<{ id: string; root_id: string }>(`SELECT id, root_id FROM blocks WHERE id = '${blockId}' LIMIT 1`);
    if (rows.length !== 1 || rows[0].id !== blockId || rows[0].root_id !== docId) throw new ClipRestoreError("missing");
}

export async function saveReadingPosition(plugin: Plugin, docId: string, expected: ReadingPositionSnapshot, position: ReadingPosition): Promise<ReadingPositionSnapshot> {
    const serialized = serializeReadingPosition(position);
    const targetPosition = parseReadingPosition(serialized)!;
    if (expected.meta.id !== docId) throw new ClipRestoreError("changed");
    const location = { box: expected.meta.box, hpath: expected.meta.hpath };
    const raw = expected.raw;
    return queueClipEdit(plugin, docId, async (write) => {
        const current = await readClipAttributeSnapshot(docId);
        const attrs = parseClipAttrs(current.attrs);
        if (!attrs.status || attrs.internal || (current.attrs[ATTR.readingPosition] ?? null) !== raw) throw new ClipRestoreError("changed");
        await verifyReadingBlock(docId, targetPosition.blockId);
        let writeError: unknown;
        try {
            await write({ readingPosition: targetPosition }, { expectedAttrs: { [ATTR.readingPosition]: raw, [ATTR.status]: current.attrs[ATTR.status] }, expectedLocation: location });
        } catch (error) {
            if (error instanceof ClipRestoreError) throw error;
            writeError = error;
        }
        const after = await readReadingPosition(docId);
        if (after.raw !== serialized) {
            if (writeError) throw writeError;
            throw new ClipRestoreError("changed");
        }
        if (after.meta.box !== location.box || after.meta.hpath !== location.hpath) throw new ClipRestoreError("changed");
        await verifyReadingBlock(docId, targetPosition.blockId);
        return after;
    });
}

export async function readClipAttributeSnapshot(docId: string): Promise<ClipAttributeSnapshot> {
    if (!/^\d{14}-[a-z0-9]{7}$/.test(docId)) throw new ClipRestoreError("missing");
    const meta = await fetchDocMeta(docId);
    if (!meta.box || !meta.hpath) throw new ClipRestoreError("missing");
    return { meta, attrs: await getBlockAttrs(docId) };
}

export async function restoreClipFields(plugin: Plugin, docId: string, snapshot: ClipAttributeSnapshot, patch: ClipPatch, allowDuplicate = false): Promise<void> {
    await queueClipEdit(plugin, docId, async (write) => {
        const serialized = serializePatch(patch);
        const source = ATTR.url in serialized ? serialized[ATTR.url] || "" : snapshot.attrs[ATTR.url] || "";
        const restoresSource = ATTR.url in serialized || (Boolean(serialized[ATTR.status]) && !parseClipAttrs(snapshot.attrs).status);
        if (!allowDuplicate && restoresSource && normalizeUrl(source) && await findClipUrlConflict(source, docId, plugin)) throw new ClipRestoreError("conflict");
        const expectedAttrs = Object.fromEntries(Object.keys(serialized).map((key) => [key, snapshot.attrs[key] ?? null]));
        if (restoresSource) expectedAttrs[ATTR.url] = snapshot.attrs[ATTR.url] ?? null;
        let writeError: unknown;
        try {
            await write(patch, { force: true, expectedAttrs, expectedLocation: { box: snapshot.meta.box, hpath: snapshot.meta.hpath } });
        } catch (error) {
            if (error instanceof ClipRestoreError) throw error;
            writeError = error;
        }
        const current = await readClipAttributeSnapshot(docId);
        if (current.meta.box !== snapshot.meta.box || current.meta.hpath !== snapshot.meta.hpath || parseClipAttrs(current.attrs).internal) throw new ClipRestoreError("changed");
        if (restoresSource && !(ATTR.url in serialized) && (current.attrs[ATTR.url] ?? null) !== (snapshot.attrs[ATTR.url] ?? null)) throw new ClipRestoreError("changed");
        if (Object.entries(serialized).some(([key, value]) => (current.attrs[key] ?? null) !== value)) {
            if (writeError) throw writeError;
            throw new ClipRestoreError("changed");
        }
    });
}

const USER_GUARDED_KEYS = [ATTR.url, ATTR.status, ATTR.priority, ATTR.rating, ATTR.author] as const;

/** 写属性补丁（增量），成功后同步索引。返回实际跳过的键。 */
async function writeClipUnlocked(
    plugin: Plugin,
    docId: string,
    patch: ClipPatch,
    options: WriteClipOptions = {}
): Promise<WriteClipResult> {
    // 3.9 加密本准入：剪藏/标签/状态写回前先确认目标文档所在笔记本。
    await assertWriteTargetAllowed(docId);
    if (options.expectedLocation) {
        const meta = await fetchDocMeta(docId);
        if (meta.box !== options.expectedLocation.box || meta.hpath !== options.expectedLocation.hpath) throw new ClipRestoreError("changed");
    }
    const ial = await getBlockAttrs(docId);
    if (options.expectedAttrs) {
        if (parseClipAttrs(ial).internal) throw new ClipRestoreError("internal");
        if (Object.entries(options.expectedAttrs).some(([key, value]) => (ial[key] ?? null) !== value)) throw new ClipRestoreError("changed");
    }
    if (options.expectedAuthor !== undefined) {
        const attrs = parseClipAttrs(ial);
        if ((ial[ATTR.author] ?? "") !== options.expectedAuthor || !attrs.status || attrs.internal) throw new AuthorEditError("changed");
    }
    const serialized = serializePatch(patch);
    if (options.forbidStatusOnUnregistered && ATTR.status in serialized && !parseClipAttrs(ial).status) {
        throw new Error("unregistered-status");
    }

    const skippedKeys: string[] = [];
    if (!options.force) {
        for (const key of USER_GUARDED_KEYS) {
            if (key === ATTR.status && options.forceStatus) continue;
            if (key in serialized && ial[key]) {
                delete serialized[key];
                skippedKeys.push(key);
            }
        }
    }
    let attributesWritten = false;
    if (Object.keys(serialized).length > 0) {
        await setBlockAttrs(docId, serialized);
        attributesWritten = true;
    }
    const merged: Ial = { ...ial };
    for (const [key, value] of Object.entries(serialized)) {
        if (value === null) delete merged[key];
        else merged[key] = value;
    }
    try {
        const meta = await fetchDocMeta(docId);
        // 增量索引写进入同 tick/短窗口合并队列（内部 withIndexLock 串行重放，不丢最后一次）；等待真实落盘结果。
        await queueClipIndexMutation(plugin, { doc: { ...meta, id: docId }, ial: merged });
        return { attrs: parseClipAttrs(merged), skippedKeys };
    } catch (error) {
        // 属性写入成功后，saveData 失败只影响派生缓存。读回事实源确认后
        // 按写成功返回，避免 UI 报失败并诱导用户重复操作。
        if (attributesWritten) {
            try {
                const confirmed = await getBlockAttrs(docId);
                const matches = Object.entries(serialized).every(([key, value]) => (confirmed[key] ?? null) === value);
                if (matches) return { attrs: parseClipAttrs(confirmed), skippedKeys, indexSyncFailed: true };
            } catch {
                // 保留原始索引错误；没有事实源读回证据时不能宣称写入成功。
            }
        }
        throw error;
    }
}

/** 所有文档属性写入的统一入口；同一文档的读改写自动串行（接入全生态 withDocLock 内核排队锁）。 */
export function writeClip(
    plugin: Plugin,
    docId: string,
    patch: ClipPatch,
    options: WriteClipOptions = {},
): Promise<WriteClipResult> {
    return withDocLock(docId, () => withClipEditQueue(plugin, docId, (write) => write(patch, options)));
}

export type AutoSnapshotHook = (
    plugin: Plugin,
    docId: string,
    options?: Pick<WriteClipOptions, "expectedAttrs">,
) => Promise<{ path: string; created: boolean; indexSyncFailed?: boolean }>;

let autoSnapshotHook: AutoSnapshotHook | null = null;

export function registerAutoSnapshotHook(hook: AutoSnapshotHook | null): void {
    autoSnapshotHook = hook;
}

/** 收录（三入口共用）：首次收录补缺失字段；已带有效状态时幂等跳过。 */
export async function captureClip(
    plugin: Plugin,
    docId: string,
    options: {
        url?: string;
        site?: string;
        author?: string;
        title?: string;
        src?: ClipAttrs["src"];
        time?: string;
        timeSource?: ClipAttrs["timeSource"];
        status?: ClipStatus;
        /** 已在入口取得的 Markdown；本服务不额外调用导出端点。 */
        markdown?: string;
        contentType?: ClipAttrs["contentType"];
        /** 用户明确收录时解除此前的“不是文章”标记。 */
        clearExcluded?: boolean;
        /** 用户明确选择保留一篇同来源的第二份副本。 */
        allowDuplicate?: boolean;
        /** 调用方已完成 URL 冲突预检并保证同批唯一（如批量导入预收集集合）时跳过内部全库查重扫描。 */
        skipUrlConflictCheck?: boolean;
        /** 是否启用自动分拣规则（默认遵循设置 autoTriageEnabled，且仅在未显式指定 status 时生效）。 */
        autoTriage?: boolean;
        /** 导入时导出文件提供的可靠已读时间（Pocket time_read）；仅首次收录写入。 */
        doneTime?: string;
        expectedAttrs?: WriteClipOptions["expectedAttrs"];
        expectedLocation?: WriteClipOptions["expectedLocation"];
    } = {}
): Promise<{ captured: boolean; attrs: ClipAttrs; conflict?: DocMeta; indexSyncFailed?: boolean }> {
    const ial = await getBlockAttrs(docId);
    const current = parseClipAttrs(ial);
    if (current.status) {
        if ((options.clearExcluded && current.excluded) || current.unregistered) {
            const patch: ClipPatch = {};
            if (options.clearExcluded && current.excluded) patch.excluded = false;
            if (current.unregistered) patch.unregistered = null;
            const restored = await writeClip(plugin, docId, patch);
            knownUnregisteredDocIds.delete(docId);
            return { captured: false, attrs: restored.attrs, indexSyncFailed: restored.indexSyncFailed };
        }
        return { captured: false, attrs: current };
    }
    const defaults = captureDefaults();
    const patch: ClipPatch = {};
    const metadata = inspectClipMarkdown(options.markdown ?? "", { url: ial[ATTR.url] || options.url, contentType: options.contentType });
    const effectiveUrl = ial[ATTR.url] || options.url || metadata.url;
    if (effectiveUrl && !options.allowDuplicate && !options.skipUrlConflictCheck) {
        const conflict = await findClipUrlConflict(effectiveUrl, docId, plugin);
        if (conflict) return { captured: false, attrs: current, conflict };
    }
    // 显式收录可修复无效状态；其余已有属性均保留，尤其是来源 URL 和原时间。
    const effectiveSite = options.site || metadata.site || (effectiveUrl ? siteFromUrl(effectiveUrl) : "") || undefined;
    const autoTriageEnabled = options.autoTriage !== false
        && (plugin as { settings?: { autoTriageEnabled?: boolean } } | null)?.settings?.autoTriageEnabled !== false;
    let triaged: ReturnType<typeof evaluateAutoTriage> | null = null;
    if (!options.status && autoTriageEnabled) {
        const userTags = parseUserTags(ial.tags);
        triaged = evaluateAutoTriage({
            url: effectiveUrl || undefined,
            title: options.title || undefined,
            site: effectiveSite,
            words: metadata.words > 0 ? metadata.words : undefined,
            estimatedMinutes: metadata.minutes > 0 ? metadata.minutes : undefined,
            currentTags: userTags,
        });
    }
    patch.status = options.status ?? triaged?.status ?? defaults.status;
    if (!ial[ATTR.time]) {
        const documentTime = documentTimeFromId(docId);
        const sourceTime = options.time ?? metadata.time;
        patch.time = sourceTime ?? documentTime ?? defaults.time;
        patch.timeSource = options.timeSource ?? metadata.timeSource ?? (sourceTime ? "source" : (documentTime ? "document" : "capture"));
    }
    if (!ial[ATTR.priority]) patch.priority = triaged?.appliedPriority ?? defaults.priority;
    if (!ial[ATTR.src]) patch.src = options.src ?? defaults.src;
    if (!ial[ATTR.url] && (options.url || metadata.url)) patch.url = options.url || metadata.url;
    if (!ial[ATTR.site] && effectiveSite) patch.site = effectiveSite;
    if (!ial[ATTR.author] && (options.author || metadata.author)) patch.author = options.author || metadata.author;
    if (!ial[ATTR.summary] && metadata.summary) patch.summary = metadata.summary;
    if (!ial[ATTR.contentType]) patch.contentType = options.contentType ?? metadata.contentType;
    if (!ial[ATTR.words] && metadata.words > 0) patch.words = metadata.words;
    if (!ial[ATTR.minutes] && metadata.minutes > 0) patch.minutes = metadata.minutes;
    if (!ial[ATTR.aiTags] && triaged && triaged.matchedRuleIds.length > 0 && triaged.tags.length > 0) {
        const userTagSet = new Set(parseUserTags(ial.tags).map((t) => t.toLowerCase()));
        const autoTags = triaged.tags.filter((t) => !userTagSet.has(t.toLowerCase()));
        if (autoTags.length > 0) patch.aiTags = autoTags;
    }
    if (options.doneTime && !ial[ATTR.doneTime]) patch.doneTime = options.doneTime;
    if (options.clearExcluded && current.excluded) patch.excluded = false;
    if (current.unregistered) patch.unregistered = null;
    const observedKeys = new Set([ATTR.status, ATTR.url, ...Object.keys(serializePatch(patch))]);
    const expectedAttrs = Object.fromEntries([...observedKeys].map((key) => [key, ial[key] ?? null]));
    Object.assign(expectedAttrs, options.expectedAttrs ?? {});
    const result = await writeClip(plugin, docId, patch, { forceStatus: true, expectedAttrs, expectedLocation: options.expectedLocation });
    knownUnregisteredDocIds.delete(docId);
    // A snapshot is a derived asset whose path is indexed from the just-written
    // article. Defer it until the index has converged; otherwise a successful
    // attribute write followed by a failed index save would create an asset that
    // the current index cannot reliably expose or reconcile.
    if (!result.indexSyncFailed && await automaticSnapshotEnabled(plugin) && !result.attrs.snapshot && autoSnapshotHook) {
        try {
            const snapshot = await autoSnapshotHook(plugin, docId, { expectedAttrs: { [ATTR.snapshot]: ial[ATTR.snapshot] ?? null } });
            const { path } = snapshot;
            result.attrs.snapshot = path;
            if (snapshot.indexSyncFailed) result.indexSyncFailed = true;
        } catch {
            console.warn("[glean] automatic snapshot failed");
        }
    }
    return { captured: true, attrs: result.attrs, indexSyncFailed: result.indexSyncFailed };
}

/** 显式收录入口：先取得导出的 Markdown，再进入统一属性写入管线。 */
export async function captureDocument(
    plugin: Plugin,
    docId: string,
    options: Omit<NonNullable<Parameters<typeof captureClip>[2]>, "markdown"> = {},
): Promise<{ captured: boolean; attrs: ClipAttrs; conflict?: DocMeta; indexSyncFailed?: boolean }> {
    const exported = await exportMdContent(docId);
    const markdown = exported?.content ?? "";
    const inferredTitle = options.title || (exported?.hPath ? safeDocTitleFromHPath(exported.hPath) : "") || undefined;
    return captureClip(plugin, docId, { ...options, title: inferredTitle, clearExcluded: true, markdown });
}

const knownUnregisteredDocIds = new Set<string>();

export interface UnregisterClipInfo {
    id: string;
    title: string;
    hpath: string;
    box: string;
    status?: ClipStatus;
    url: string;
    words: number;
    minutes: number;
    readMinutes: number;
    hasReadingProgress: boolean;
    snapshot: string;
}

export interface UnregisterClipResult {
    unregistered: boolean;
    attrs: ClipAttrs;
    indexSyncFailed?: boolean;
}

export interface UnregisteredDocEntry {
    id: string;
    title: string;
    hpath: string;
    box: string;
    updated: string;
    url: string;
    site: string;
    author: string;
    contentType: string;
    words: number;
    minutes: number;
    readMinutes: number;
    hasReadingProgress: boolean;
}

/** 读取移出拾遗库前的确认摘要；不改写任何属性或正文。 */
export async function buildUnregisterClipInfo(docId: string): Promise<UnregisterClipInfo | null> {
    if (!docId) return null;
    const [meta, ial] = await Promise.all([fetchDocMeta(docId), getBlockAttrs(docId)]);
    if (!meta.box || !meta.hpath) return null;
    const attrs = parseClipAttrs(ial);
    return {
        id: docId,
        title: meta.title || "",
        hpath: meta.hpath,
        box: meta.box,
        status: attrs.status,
        url: attrs.url ?? "",
        words: attrs.words ?? 0,
        minutes: attrs.minutes ?? 0,
        readMinutes: attrs.readMinutes ?? 0,
        hasReadingProgress: Boolean(attrs.readingPosition || attrs.readingPos || attrs.readPoint || (attrs.readMinutes ?? 0) > 0),
        snapshot: attrs.snapshot ?? "",
    };
}

/**
 * 安全无损「移出拾遗库（保留原文档）」：
 * - 同一文档锁与索引锁内读回根块 IAL，仅清除 custom-clip-status（传 null）并按 allowCandidate 写 custom-clip-unregistered；
 * - 绝不删除或移动思源文档，绝不篡改正文、来源、阅读进度、断点、时长、高亮、快照或已建闪卡；
 * - 同步经 applyAttrsToIndex() 从 glean-index.json.clips 与内存 knownClipDocIds 移除。
 */
export async function unregisterClip(
    plugin: Plugin,
    docId: string,
    options: { allowCandidate?: boolean } = {},
): Promise<UnregisterClipResult> {
    return withDocLock(docId, () => withClipEditQueue(plugin, docId, async (write) => {
        const ial = await getBlockAttrs(docId);
        const current = parseClipAttrs(ial);
        if (current.internal) throw new ClipRestoreError("internal");
        const allowCandidate = options.allowCandidate === true;
        if (!current.status && (allowCandidate ? !current.unregistered : current.unregistered === true)) {
            if (allowCandidate) knownUnregisteredDocIds.delete(docId);
            else knownUnregisteredDocIds.add(docId);
            return { unregistered: false, attrs: current };
        }
        const patch: ClipPatch = {
            status: null,
            unregistered: allowCandidate ? null : true,
        };
        const expectedAttrs: Record<string, string | null> = {
            [ATTR.status]: ial[ATTR.status] ?? null,
            [ATTR.unregistered]: ial[ATTR.unregistered] ?? null,
        };
        const result = await write(patch, { forceStatus: true, expectedAttrs });
        if (allowCandidate) knownUnregisteredDocIds.delete(docId);
        else knownUnregisteredDocIds.add(docId);
        return {
            unregistered: true,
            attrs: result.attrs,
            indexSyncFailed: result.indexSyncFailed,
        };
    }));
}

/** 查询当前带有 custom-clip-unregistered=true 且尚未重新入库的原文档列表（含 SQL 滞后补查）。 */
export async function listUnregisteredDocs(limit = 500, offset = 0): Promise<UnregisteredDocEntry[]> {
    const safeLimit = positiveInt(limit, 500);
    const safeOffset = positiveInt(offset, 0);
    const sqlRows = await querySql<DocRow>(
        `SELECT id, content, hpath, box, updated, tag FROM blocks
         WHERE type = 'd' AND ial LIKE '%${ATTR.unregistered}%'
         ORDER BY updated DESC, id DESC LIMIT ${safeLimit} OFFSET ${safeOffset}`
    );
    const byId = new Map<string, DocRow>();
    for (const row of sqlRows) {
        if (row?.id) byId.set(row.id, row);
    }
    if (safeOffset === 0 && knownUnregisteredDocIds.size > 0) {
        const missingIds = [...knownUnregisteredDocIds].filter((id) => !byId.has(id));
        const standardIds = missingIds.filter((id) => /^\d{14}-[0-9a-z]{7}$/.test(id));
        if (standardIds.length > 0) {
            const extraRows = await listDocsByIds(standardIds);
            for (const row of extraRows) byId.set(row.id, row);
        }
        for (const id of missingIds) {
            if (!/^\d{14}-[0-9a-z]{7}$/.test(id)) {
                const meta = await fetchDocMeta(id).catch(() => null);
                if (meta && meta.box && meta.hpath) {
                    byId.set(id, { id: meta.id, content: meta.title, hpath: meta.hpath, box: meta.box, updated: meta.updated });
                }
            }
        }
    }
    const ids = [...byId.keys()];
    if (ids.length === 0) return [];
    const pairs = await batchReadClipAttrs(ids);
    const attrsById = new Map(pairs.map((pair) => [pair.id, pair.attrs]));
    const entries: UnregisteredDocEntry[] = [];
    for (const row of byId.values()) {
        const ial = attrsById.get(row.id);
        if (!ial) {
            knownUnregisteredDocIds.delete(row.id);
            continue;
        }
        const attrs = parseClipAttrs(ial);
        if (!attrs.unregistered || attrs.status || attrs.internal) {
            knownUnregisteredDocIds.delete(row.id);
            continue;
        }
        knownUnregisteredDocIds.add(row.id);
        entries.push({
            id: row.id,
            title: row.content || "",
            hpath: row.hpath || "",
            box: row.box || "",
            updated: row.updated || "",
            url: attrs.url ?? "",
            site: attrs.site ?? "",
            author: attrs.author ?? "",
            contentType: attrs.contentType ?? "",
            words: attrs.words ?? 0,
            minutes: attrs.minutes ?? 0,
            readMinutes: attrs.readMinutes ?? 0,
            hasReadingProgress: Boolean(attrs.readingPosition || attrs.readingPos || attrs.readPoint || (attrs.readMinutes ?? 0) > 0),
        });
    }
    return entries.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")) || String(b.id).localeCompare(String(a.id)));
}

/** 批量改状态（T-1103）。逐篇写，保证每篇的索引同步；返回成功篇数。 */
export async function batchSetStatus(
    plugin: Plugin,
    docIds: string[],
    status: ClipStatus,
    options: { isLoaded?: () => boolean } = {},
): Promise<number> {
    return (await batchSetStatusDetailed(plugin, docIds, status, options)).ok;
}

/** 批量状态动作的详细结果；UI 需要知道哪些文档确实写成功，才能触发外部协同。 */
export async function batchSetStatusDetailed(
    plugin: Plugin,
    docIds: string[],
    status: ClipStatus,
    options: { isLoaded?: () => boolean } = {},
): Promise<StatusWriteResult> {
    const run = () => runBatchSetStatusDetailed(plugin, docIds, status, options);
    const canSnapshot = lvSnapshotVault.getAdapters().some((adapter) => adapter.pluginId === "siyuan-glean");
    if (docIds.length < 2 || !canSnapshot) return run();
    // EN-03：批量状态修复前强制快照；备份失败 fail-closed，0 篇写入。
    return withPreMigrationSnapshot({
        host: { runBackupNow: (_pluginId, opts) => lvSnapshotVault.runBackupNow("siyuan-glean", opts) },
        pluginId: "siyuan-glean",
        reason: "收件箱/读库批量状态修复",
    }, run);
}

async function runBatchSetStatusDetailed(
    plugin: Plugin,
    docIds: string[],
    status: ClipStatus,
    options: { isLoaded?: () => boolean } = {},
): Promise<StatusWriteResult> {
    const stillLoaded = (): boolean => {
        if (typeof options.isLoaded === "function") return options.isLoaded() !== false;
        return (plugin as { loaded?: boolean } | null | undefined)?.loaded !== false;
    };
    const succeeded: string[] = [];
    const failures: StatusWriteFailure[] = [];
    const indexSyncFailed: string[] = [];
    for (const docId of docIds) {
        // GL-03：批量写入逐篇循环头检查插件是否已卸载；已卸载即停，不继续写属性。
        if (!stillLoaded()) break;
        try {
            // 这是用户显式状态动作，不适用自动写入的手填字段保护。
            // 标记读完同时记录完成时间（D-0028）：归档/恢复不抹除，再次标记读完覆盖。
            const patch: Partial<ClipAttrs> = { status };
            if (status === "done") patch.doneTime = siyuanTimestamp();
            const result = await writeClip(plugin, docId, patch, { forceStatus: true, forbidStatusOnUnregistered: true });
            succeeded.push(docId);
            if (result.indexSyncFailed) indexSyncFailed.push(docId);
        } catch (error) {
            failures.push({ id: docId, kind: clipWriteErrorKind(error) });
        }
    }
    // Keep the historical enumerable shape (`ok`/`succeeded`) for integrations
    // while exposing structured diagnostics to newer callers.
    const result: StatusWriteResult = { ok: succeeded.length, succeeded, failures, indexSyncFailed };
    Object.defineProperties(result, {
        failures: { value: failures, enumerable: false },
        indexSyncFailed: { value: indexSyncFailed, enumerable: false },
    });
    return result;
}

export interface ClipBodyMeasurement {
    /** 按收录正文规则重算的字数（模板链接与元信息不计入）。 */
    words: number;
    minutes: number;
    /** 全文载体下正文为空（0 字）= 剪入失败/被清空的诊断结论。 */
    missing: boolean;
    indexSyncFailed?: boolean;
}

/**
 * 正文测量（T-1727）：仅由用户显式"检测正文"动作调用。
 * 导出当前 Markdown 后按统一规则重算字数与时长并写回属性；
 * 不修改用户正文，不触碰快照。返回测量结果供界面给出"正文为空"反馈。
 */
export async function measureClipBody(plugin: Plugin, docId: string): Promise<ClipBodyMeasurement> {
    const ial = await getBlockAttrs(docId);
    const attrs = parseClipAttrs(ial);
    const markdown = (await exportMdContent(docId))?.content ?? "";
    const metadata = inspectClipMarkdown(markdown, { url: attrs.url, contentType: attrs.contentType ?? "fulltext" });
    const measurement: ClipBodyMeasurement = {
        words: metadata.words,
        minutes: metadata.minutes,
        missing: metadata.words <= 0,
    };
    if (attrs.words !== measurement.words || attrs.minutes !== measurement.minutes) {
        const result = await writeClip(plugin, docId, { words: measurement.words, minutes: measurement.minutes });
        if (result.indexSyncFailed) measurement.indexSyncFailed = true;
    }
    return measurement;
}

/* ---------- 查询 ---------- */

export async function fetchDocMeta(docId: string): Promise<DocMeta> {
    const stmt = `SELECT id, content, hpath, box, updated FROM blocks WHERE id = '${docId.replace(/'/g, "''")}' AND type = 'd' LIMIT 1`;
    let rows: DocRow[];
    try {
        rows = await querySql<DocRow>(stmt);
    } catch (err) {
        if (String(err).includes("已过期")) {
            rows = await querySql<DocRow>(stmt);
        } else {
            throw err;
        }
    }
    const row = rows[0];
    if (row) return { id: row.id, title: row.content || "", hpath: row.hpath || "", box: row.box || "", updated: row.updated || "" };
    return { id: docId, title: "", hpath: "", box: "", updated: "" };
}

function sqlQuote(value: string): string {
    return value.replace(/'/g, "''");
}

function positiveInt(value: number, fallback: number): number {
    return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

/** 全库读库文章/半成品（状态或 URL 次锚点），按稳定顺序分页。 */
export async function listClipDocs(limit = 2000, offset = 0): Promise<DocRow[]> {
    limit = positiveInt(limit, 2000);
    offset = positiveInt(offset, 0);
    return querySql<DocRow>(
        `SELECT id, content, hpath, box, updated, tag FROM blocks
         WHERE type = 'd' AND (ial LIKE '%${ATTR.status}%' OR ial LIKE '%${ATTR.url}%')
         ORDER BY updated DESC, id DESC LIMIT ${limit} OFFSET ${offset}`
    );
}

export interface ClipDocsPage {
    rows: DocRow[];
    total: number;
    limit: number;
    offset: number;
    /** 还有未展示的读库文档；UI 应显示「已展示 N/M · 加载更多」而不是静默截断。 */
    hasMore: boolean;
}

/** 读库文档分页 + 总数：供读库列表显示「已展示 N/M · 加载更多」，避免 2000 条默认上限静默截断。 */
export async function listClipDocsPage(limit = 2000, offset = 0): Promise<ClipDocsPage> {
    const safeLimit = positiveInt(limit, 2000);
    const safeOffset = positiveInt(offset, 0);
    const countRows = await querySql<{ count?: unknown }>(
        `SELECT COUNT(*) AS count FROM blocks WHERE type = 'd' AND (ial LIKE '%${ATTR.status}%' OR ial LIKE '%${ATTR.url}%')`
    );
    const totalRaw = Number(countRows[0]?.count ?? 0);
    const total = Number.isFinite(totalRaw) && totalRaw >= 0 ? Math.trunc(totalRaw) : 0;
    const rows = await listClipDocs(safeLimit, safeOffset);
    return { rows, total, limit: safeLimit, offset: safeOffset, hasMore: safeOffset + rows.length < total };
}

/** 标签锚点（DATA-CONTRACT §2 补充）：任意笔记本里带指定标签的老文档也算候选。 */
export async function listTaggedDocs(tag: string, limit = 500, offset = 0): Promise<DocRow[]> {
    limit = positiveInt(limit, 500);
    offset = positiveInt(offset, 0);
    const safe = tag.replace(/'/g, "''");
    return querySql<DocRow>(
        `SELECT id, content, hpath, box, updated, tag FROM blocks
         WHERE type = 'd' AND (tag LIKE '%${safe}%' OR ial LIKE '%tags="${safe}%')
         ORDER BY updated DESC, id DESC LIMIT ${limit} OFFSET ${offset}`
    );
}

/** 锚点笔记本内的文档（主锚点圈定，含未收录候选）。 */
export async function listAnchorDocs(notebookIds: string[], limit = 500, offset = 0): Promise<DocRow[]> {
    if (notebookIds.length === 0) return [];
    limit = positiveInt(limit, 500);
    offset = positiveInt(offset, 0);
    const boxes = notebookIds.map((id) => `'${sqlQuote(id)}'`).join(",");
    return querySql<DocRow>(
        `SELECT id, content, hpath, box, updated, tag FROM blocks
         WHERE type = 'd' AND box IN (${boxes})
         ORDER BY updated DESC, id DESC LIMIT ${limit} OFFSET ${offset}`
    );
}

/** 按检查点中的确切文档 ID 读取当前元数据；不会受锚点范围或文档移动影响。 */
export async function listDocsByIds(ids: string[]): Promise<DocRow[]> {
    if (ids.length === 0) return [];
    if (ids.some((id) => !/^\d{14}-[0-9a-z]{7}$/.test(id))) throw new Error("Invalid document ID");
    const uniqueIds = [...new Set(ids)];
    const rows: DocRow[] = [];
    for (let offset = 0; offset < uniqueIds.length; offset += 200) {
        const chunk = uniqueIds.slice(offset, offset + 200);
        const idsSql = chunk.map((id) => `'${id}'`).join(",");
        rows.push(...await querySql<DocRow>(
            `SELECT id, content, hpath, box, updated, tag FROM blocks WHERE type = 'd' AND id IN (${idsSql}) LIMIT ${chunk.length}`
        ));
    }
    return rows;
}

const SCAN_PAGE_SIZE = 500;

/**
 * 读取一类 SQL 范围的全部分页。分页查询必须有稳定排序；若内核返回重复满页，
 * 按失败上报，避免静默截断范围后清理旧候选。
 */
async function readAllPages(
    fetchPage: (limit: number, offset: number) => Promise<DocRow[]>,
    pageSize = SCAN_PAGE_SIZE,
): Promise<DocRow[]> {
    pageSize = Math.max(1, positiveInt(pageSize, SCAN_PAGE_SIZE));
    const rows: DocRow[] = [];
    const seen = new Set<string>();
    let offset = 0;
    while (true) {
        const page = await fetchPage(pageSize, offset);
        if (page.length === 0) break;
        let added = 0;
        for (const row of page) {
            if (!seen.has(row.id)) {
                seen.add(row.id);
                rows.push(row);
                added += 1;
            }
        }
        if (page.length < pageSize) break;
        if (added === 0) throw new Error("扫描分页未前进，无法安全对账");
        offset += page.length;
    }
    return rows;
}

export interface ScanDocScopes {
    /** 全库 status/url 次锚点（已收录文章与 URL-only 半成品）。 */
    clip: DocRow[];
    /** 设置的主锚点笔记本。 */
    anchor: DocRow[];
    /** 任意笔记本 #剪藏 标签。 */
    tagged: DocRow[];
    /** 三类范围按文档 ID 合并后的稳定列表。 */
    all: DocRow[];
}

/**
 * 迁移和索引对账共用的完整扫描。每个范围先读完分页，再按 ID 合并；调用方可根据
 * `clip/anchor/tagged` 判断来源证据。任意一页失败会直接抛出，由上层保留旧索引并提示。
 */
export async function scanDocScopes(settings: GleanSettings, pageSize = SCAN_PAGE_SIZE): Promise<ScanDocScopes> {
    const [clip, anchor, tagged] = await Promise.all([
        readAllPages((limit, offset) => listClipDocs(limit, offset), pageSize),
        readAllPages((limit, offset) => listAnchorDocs(settings.anchorNotebooks, limit, offset), pageSize),
        readAllPages((limit, offset) => listTaggedDocs("剪藏", limit, offset), pageSize),
    ]);
    const byId = new Map<string, DocRow>();
    for (const row of [...clip, ...anchor, ...tagged]) byId.set(row.id, row);
    const all = [...byId.values()].sort((a, b) => {
        const updated = String(b.updated || "").localeCompare(String(a.updated || ""));
        return updated || String(b.id).localeCompare(String(a.id));
    });
    return { clip, anchor, tagged, all };
}

/* ---------- 面板对账与全量重建 ---------- */

/**
 * 将一次完整范围扫描投影为索引。调用方必须先让 scanDocScopes() 成功读完三类范围，
 * 然后才传入这里；因此缺页、查询失败或属性读取失败都不会把旧索引误清空。
 */
async function indexFromScopes(scopes: ScanDocScopes): Promise<GleanIndex> {
    const ids = scopes.all.map((row) => row.id);
    const attrPairs = await batchGetClipAttrsForIndex(ids);
    return indexFromRows(scopes.all, attrPairs);
}

const SOURCE_PROBE_NEG_CACHE_MAX = 4000;
/** 负探针缓存：键 = notebook(box) + 文档 ID + updated；仅缓存“导出正文后仍无任何剪藏证据”的结果。 */
const sourceProbeNegativeCache = new Map<string, true>();

/** 显式清空来源探针负缓存（测试/用户显式重建等失效入口）。 */
export function clearClipSourceProbeCache(): void {
    sourceProbeNegativeCache.clear();
}

function sourceProbeCacheKey(row: DocRow): string {
    return `${row.box || ""}\u0000${row.id}\u0000${row.updated || ""}`;
}

export async function indexFromRows(rows: DocRow[], attrPairs: Awaited<ReturnType<typeof batchReadClipAttrs>>): Promise<GleanIndex> {
    const index = emptyIndex();
    const attrsById = new Map(attrPairs.map((pair) => [pair.id, pair.attrs]));
    const projected = await mapWithConcurrency(rows, async (row) => {
        const ial = attrsById.get(row.id);
        if (!ial) return null;
        const exactTags = row.tag || ial.tags || "";
        let probe = inspectCandidate({
            ial,
            title: row.content || "",
            hpath: row.hpath || "",
            tags: exactTags,
        });
        let markdown = "";
        // For an unconfirmed document with no URL or exact tag, the official
        // clipper template in the first lines is the only remaining evidence.
        if (!ial[ATTR.status] && !ial[ATTR.url] && !probe.url && !probe.internal && !probe.excluded && !probe.unregistered) {
            const cacheKey = sourceProbeCacheKey(row);
            if (!sourceProbeNegativeCache.has(cacheKey)) {
                try {
                    markdown = (await exportMdContent(row.id))?.content ?? "";
                } catch (error) {
                    throw new Error(`无法检查文档 ${row.id} 的剪藏来源: ${String(error)}`);
                }
                probe = inspectCandidate({
                    ial,
                    markdown,
                    title: row.content || "",
                    hpath: row.hpath || "",
                    tags: exactTags,
                });
                // 只有确认“无证据”才进负缓存；有证据文档正常产出候选且下次仍可重判。
                if (probe.evidence.length === 0) {
                    if (sourceProbeNegativeCache.size >= SOURCE_PROBE_NEG_CACHE_MAX) {
                        const oldest = sourceProbeNegativeCache.keys().next().value;
                        if (oldest !== undefined) sourceProbeNegativeCache.delete(oldest);
                    }
                    sourceProbeNegativeCache.set(cacheKey, true);
                }
            }
        }
        return { row, ial, probe };
    }, 4);
    for (const item of projected) {
        if (!item) continue;
        applyAttrsToIndex(index, rowToMeta(item.row), item.ial, item.probe);
    }
    return index;
}

async function mapWithConcurrency<Input, Output>(items: readonly Input[], worker: (item: Input, index: number) => Promise<Output>, concurrency: number): Promise<Output[]> {
    const results = new Array<Output>(items.length);
    let nextIndex = 0;
    async function consume(): Promise<void> {
        while (true) {
            const index = nextIndex++;
            if (index >= items.length) return;
            results[index] = await worker(items[index], index);
        }
    }
    const workerCount = Math.min(Math.max(1, concurrency), items.length);
    await Promise.all(Array.from({ length: workerCount }, () => consume()));
    return results;
}

function buildScanPreview(scopes: ScanDocScopes, index: GleanIndex): ScanPreview {
    const confirmed = scopes.all.flatMap((row) => {
        const entry = index.clips[row.id];
        return entry
            ? [{ id: entry.id, title: entry.title, hpath: entry.hpath, status: entry.status, url: entry.url }]
            : [];
    });
    const candidates = scopes.all.flatMap((row) => {
        const entry = index.candidates[row.id];
        return entry
            ? [{ id: entry.id, title: entry.title, hpath: entry.hpath, url: entry.url, missing: entry.missing }]
            : [];
    });
    const ordinary = scopes.all
        .filter((row) => !index.clips[row.id] && !index.candidates[row.id])
        .map((row) => ({ id: row.id, title: row.content || "", hpath: row.hpath || "" }));
    const exampleLimit = 3;

    return {
        total: scopes.all.length,
        confirmed: confirmed.length,
        candidates: candidates.length,
        candidatesMissingUrl: candidates.filter((candidate) => candidate.missing.includes("url")).length,
        ordinary: ordinary.length,
        examples: {
            confirmed: confirmed.slice(0, exampleLimit),
            candidates: candidates.slice(0, exampleLimit),
            ordinary: ordinary.slice(0, exampleLimit),
        },
    };
}

/** 避免一次属性请求装进整个读库；一页失败会中止投影并保留旧索引。 */
async function batchGetClipAttrsForIndex(ids: string[]) {
    return batchReadClipAttrs(ids);
}

/**
 * 面板打开时完整对账。所有分页和属性读取成功后才保存新索引；新索引从空集合构造，
 * 因此已删除、已失去候选证据或移出扫描范围的幽灵候选会被清掉，而状态/URL 次锚点
 * 仍会保留移出主锚点笔记本的已收录文章。
 */
const reconcileFlights = new WeakMap<object, { key: string; promise: Promise<GleanIndex> }>();
const reconcileGenerations = new WeakMap<object, number>();

function nextReconcileGeneration(plugin: Plugin): number {
    const generation = (reconcileGenerations.get(plugin) ?? 0) + 1;
    reconcileGenerations.set(plugin, generation);
    return generation;
}

function isCurrentReconcile(plugin: Plugin, generation: number): boolean {
    return reconcileGenerations.get(plugin) === generation;
}

/**
 * SQL IAL 可能晚于属性端点更新。旧索引只提供确切 ID；锁内读取最新集合，
 * 再用当前元数据和 IAL 核验范围及资格，不把缓存事实复制进新索引。
 */
async function supplementKnownIndexDocs(plugin: Plugin, settings: GleanSettings, scopes: ScanDocScopes, index: GleanIndex): Promise<void> {
    // 缓存损坏仍可由完整范围扫描修复；不可读缓存仅无法提供额外的 ID 提示。
    const latest = await loadIndex(plugin);
    const scannedIds = new Set(scopes.all.map((row) => row.id));
    const knownIds = [...new Set([...Object.keys(latest.clips), ...Object.keys(latest.candidates)])]
        .filter((id) => /^\d{14}-[0-9a-z]{7}$/.test(id) && !scannedIds.has(id));
    if (knownIds.length === 0) return;

    const rows = await listDocsByIds(knownIds);
    const attrPairs = await batchReadClipAttrs(rows.map((row) => row.id));
    const attrsById = new Map(attrPairs.map((pair) => [pair.id, pair.attrs]));
    const missingAttrs = rows.filter((row) => !attrsById.has(row.id));
    if (missingAttrs.length > 0) {
        // batchGetBlockAttrs 会省略已删除 ID；不能把仍存在文档的漏响应当作删除。
        const stillPresent = await listDocsByIds(missingAttrs.map((row) => row.id));
        if (stillPresent.length > 0) throw new Error(`无法读取文档 ${stillPresent[0].id} 的属性，索引未更新`);
    }

    const anchors = new Set(settings.anchorNotebooks);
    const extraRows: DocRow[] = [];
    for (const row of rows) {
        const ial = attrsById.get(row.id);
        if (!ial) continue;
        // SQL tag 也可能延迟；补查资格和投影均以实时根块 tags 为准。
        const liveRow = { ...row, tag: ial.tags ?? "" };
        const inAnchor = anchors.has(row.box);
        const inClip = Object.hasOwn(ial, ATTR.status) || Object.hasOwn(ial, ATTR.url);
        const inTagged = inspectCandidate({ ial, title: row.content || "", hpath: row.hpath || "", tags: liveRow.tag }).evidence.includes("clip-tag");
        if (!inAnchor && !inClip && !inTagged) continue;
        extraRows.push(liveRow);
        if (inAnchor) scopes.anchor.push(liveRow);
        if (inClip) scopes.clip.push(liveRow);
        if (inTagged) scopes.tagged.push(liveRow);
    }
    const extraIndex = await indexFromRows(extraRows, attrPairs);
    Object.assign(index.clips, extraIndex.clips);
    Object.assign(index.candidates, extraIndex.candidates);
    scopes.all.push(...extraRows);
    scopes.all.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")) || String(b.id).localeCompare(String(a.id)));
}

/** 三个完整扫描入口共用同一锁内补查与保存路径。 */
async function saveScannedIndex(plugin: Plugin, settings: GleanSettings, scopes: ScanDocScopes, index: GleanIndex, generation: number): Promise<GleanIndex> {
    return withIndexLock(async () => {
        if (!isCurrentReconcile(plugin, generation)) throw new Error("Index scan superseded");
        await supplementKnownIndexDocs(plugin, settings, scopes, index);
        if (!isCurrentReconcile(plugin, generation)) throw new Error("Index scan superseded");
        const result = await saveIndex(plugin, index, { repair: true });
        confirmIndexRebuilt();
        return result;
    });
}

export async function reconcileIndex(plugin: Plugin, settings: GleanSettings): Promise<GleanIndex> {
    const key = JSON.stringify(settings.anchorNotebooks);
    const running = reconcileFlights.get(plugin);
    if (running?.key === key) return running.promise;
    const generation = nextReconcileGeneration(plugin);
    const promise = (async () => {
        const scopes = await scanDocScopes(settings);
        const index = await indexFromScopes(scopes);
        if (!isCurrentReconcile(plugin, generation)) throw new Error("Index reconcile superseded");
        return saveScannedIndex(plugin, settings, scopes, index, generation);
    })();
    reconcileFlights.set(plugin, { key, promise });
    try {
        return await promise;
    } finally {
        if (reconcileFlights.get(plugin)?.promise === promise) reconcileFlights.delete(plugin);
    }
}

/** 首启只读预览：完整扫描并更新派生索引，但不写任何文章属性。 */
export async function scanPreview(plugin: Plugin, settings: GleanSettings): Promise<ScanPreview> {
    const generation = nextReconcileGeneration(plugin);
    const scopes = await scanDocScopes(settings);
    const index = await indexFromScopes(scopes);
    if (!isCurrentReconcile(plugin, generation)) throw new Error("Index scan superseded");
    await saveScannedIndex(plugin, settings, scopes, index, generation);
    return buildScanPreview(scopes, index);
}

function rowToMeta(row: DocRow): DocMeta {
    return { id: row.id, title: row.content || "", hpath: row.hpath || "", box: row.box || "", updated: row.updated || "" };
}

/** 全量重建：完整分页重扫三类范围并写入新索引。不动文档属性。 */
export async function rebuildIndex(plugin: Plugin, settings: GleanSettings): Promise<GleanIndex> {
    // 显式全量重建是对账的强失效入口：清空来源探针负缓存，保证按最新正文重新取证。
    clearClipSourceProbeCache();
    const generation = nextReconcileGeneration(plugin);
    const scopes = await scanDocScopes(settings);
    const index = await indexFromScopes(scopes);
    if (!isCurrentReconcile(plugin, generation)) throw new Error("Index rebuild superseded");
    return saveScannedIndex(plugin, settings, scopes, index, generation);
}

export interface ClipCandidate {
    id: string;
    title: string;
    hpath: string;
}

/** 给本次建文文档打上凭证属性（与预生成文档 ID 双保险）；失败不阻断收录，ID 本身仍是凭证。 */
export async function tagClipRequestId(docId: string, requestId: string): Promise<void> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(docId) || !/^\d{14}-[0-9a-z]{7}$/.test(requestId)) return;
    await setBlockAttrs(docId, { [CLIP_REQUEST_ID_ATTR]: requestId }).catch(() => undefined);
}

async function resolveClipCandidates(ids: string[]): Promise<ClipCandidate[]> {
    const out: ClipCandidate[] = [];
    for (const id of ids.slice(0, 5)) {
        const rows = await querySql<DocRow>(
            `SELECT id, content, hpath, box, updated FROM blocks WHERE id = '${id.replace(/'/g, "''")}' AND type = 'd' LIMIT 1`,
        ).catch(() => []);
        const row = rows?.[0];
        out.push({ id, title: row?.content || "", hpath: row?.hpath || "" });
    }
    return out;
}

/** 从 URL 快速创建并收录文章到「待分拣」队列（保留底层契约与重复检测）。 */
export async function captureUrlToTriage(
    plugin: Plugin,
    settings: GleanSettings,
    rawUrl: string,
    customTitle?: string,
    pastedMarkdown?: string,
): Promise<{
    ok: boolean;
    docId?: string;
    title?: string;
    conflict?: DocMeta;
    errorKey?: string;
    /** 建文超时且无法自证时，同路径已存在的候选（绝不写入、绝不删除）。 */
    candidates?: ClipCandidate[];
}> {
    const normalized = normalizeUrl(rawUrl);
    if (!normalized) return { ok: false, errorKey: "msg.candidateInvalidUrl" };

    const preConflict = await findClipUrlConflict(normalized, undefined, plugin).catch(() => null);
    if (preConflict) return { ok: false, conflict: preConflict };

    const {
        listNotebooks,
        createDocWithMd,
        isValidBlockId,
        newClipRequestId,
        findCreatedClipDoc,
        removeClipPlaceholderIfOwned,
        verifyClipDocOwnership,
        verifyClipDocBody,
        withCreateDocSingleFlight,
    } = await import("../api/client");
    const openNbs = await listNotebooks().catch(() => []);
    const hubNb = openNbs.find((n) => /^(🐴\s*)?小驴(生态|空间|笔记本)/.test(n.name?.trim() || ""));
    const targetNotebook = settings.anchorNotebooks[0] || hubNb?.id || openNbs[0]?.id || "";
    if (!targetNotebook) return { ok: false, errorKey: "capture.noAnchorNotebook" };
    // 3.9 加密本准入：目标落点是锁定/加密本时必须在任何 createDocWithMd 之前 fail-closed，
    // 否则内核会连续拒绝并只显示英文锁定错误。判定失败（清单读取异常）仍放行给内核兜底。
    try {
        await assertNotebookWritable(targetNotebook);
    } catch (error) {
        if (error instanceof EncryptedNotebookError) {
            return { ok: false, errorKey: "import.progress.error.encrypted" };
        }
    }

    const now = new Date();
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
    const safeCustom = sanitizeDocTitleSegment(customTitle ?? "", "", 80);
    const fallbackTitle = sanitizeDocTitleSegment(`${siteFromUrl(normalized) || "网页"} ${dateStr}`, `网页 ${dateStr}`, 80);
    const title = safeCustom || fallbackTitle;
    const rootPrefix = settings.rootPath
        ? sanitizeRootPrefix(settings.rootPath, "")
        : targetNotebook === hubNb?.id
          ? "/04-小驴拾遗"
          : "";
    const targetHPath = `${rootPrefix}/剪藏/${title}`;
    const pasted = typeof pastedMarkdown === "string" ? pastedMarkdown.trim() : "";
    const md = pasted || `[来源链接](${normalized})\n\n> 收录于「待分拣」`;
    const contentType = pasted ? "fulltext" : "link";
    // SY1：建文前生成唯一凭证；内核支持显式 id，超时回查只认这个 ID（或文档属性），
    // 不再按同路径最大 ID 猜测，避免同名旧文被当成新建文档。
    const requestId = newClipRequestId();
    let docId = "";
    try {
        docId = await withCreateDocSingleFlight(targetNotebook, targetHPath, async () => {
            const created = await createDocWithMd(targetNotebook, targetHPath, md, undefined, { id: requestId });
            if (!isValidBlockId(created)) {
                throw new Error("createDocWithMd 返回无效文档 ID");
            }
            return created;
        }, { requestId });
    } catch {
        const recovered = await findCreatedClipDoc(targetNotebook, targetHPath, requestId).catch(() => ({ status: "unverifiable" as const, candidates: [] }));
        if (recovered.status === "found" && recovered.docId && isValidBlockId(recovered.docId)) {
            docId = recovered.docId;
        } else if (recovered.status === "unverifiable") {
            return {
                ok: false,
                errorKey: "msg.captureUnconfirmed",
                candidates: await resolveClipCandidates(recovered.candidates),
            };
        }
    }
    if (!isValidBlockId(docId)) return { ok: false, errorKey: "msg.captureFailed" };

    // 任何打标/写入前先自证归属与正文；归属用预生成 ID 或已存在的独立凭证，不先写旧文。
    if (!(await verifyClipDocOwnership(docId, requestId))) {
        return {
            ok: false,
            errorKey: "msg.captureUnconfirmed",
            candidates: await resolveClipCandidates([docId]),
        };
    }
    if (!(await verifyClipDocBody(docId, md))) {
        return {
            ok: false,
            errorKey: "msg.captureUnconfirmed",
            candidates: await resolveClipCandidates([docId]),
        };
    }
    await tagClipRequestId(docId, requestId);

    const captured = await captureDocument(plugin, docId, {
        src: "manual",
        url: normalized,
        title,
        contentType,
    });
    if (captured.conflict) {
        if (!(await verifyClipDocOwnership(docId, requestId))) {
            return {
                ok: false,
                errorKey: "msg.captureUnconfirmed",
                candidates: await resolveClipCandidates([docId]),
            };
        }
        if (!captured.attrs?.status && docId !== captured.conflict.id) {
            // 删除前必须先自证：只有本次凭证命中的占位文档才允许清理。
            await removeClipPlaceholderIfOwned(docId, requestId);
        }
        return { ok: false, conflict: captured.conflict };
    }
    if (!(await verifyClipDocOwnership(docId, requestId))) {
        return {
            ok: false,
            errorKey: "msg.captureUnconfirmed",
            candidates: await resolveClipCandidates([docId]),
        };
    }
    return { ok: true, docId, title };
}
