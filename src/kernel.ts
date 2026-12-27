// 小驴拾遗 · 内核插件：只读 MCP capability lv_glean（复用共享 lv-kernel-mcp 运行时）
// 数据来源：settings.json（anchorNotebooks/resurface 偏好）、glean-index.json（候选/缓存，按 box 过滤）、
// 内核只读 API 经 src/api/kernel-readonly.ts 统一传输。不注册任何写 action，不读取凭据，不打印 token。
import type * as kernel from "siyuan/kernel";
import {
    McpToolError,
    registerKernelMcpCapability,
    unregisterKernelMcpCapability,
    type KernelMcpSiyuanLike,
    type McpCapabilityDefinition,
    type McpSchema,
    redactSensitiveText,
} from "./libs/lv-kernel-mcp";
import {
    createKernelReadonlyTransport,
    type KernelReadonlyApiLike,
    type KernelReadonlyNotebook,
} from "./api/kernel-readonly";

const api: kernel.ISiyuan = siyuan;
const transport = createKernelReadonlyTransport(api as unknown as KernelReadonlyApiLike);

const CAPABILITY_NAME = "lv_glean";
const STATUSES = ["inbox", "later", "reading", "reference", "done", "archived"] as const;
type ClipStatus = (typeof STATUSES)[number];
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;
const MAX_OFFSET = 100000;
const MAX_QUERY_LEN = 100;
const MAX_FILTER_LEN = 120;
const MAX_ID_LEN = 80;
const MAX_CURSOR_LEN = 24;
const MAX_SUMMARY_CHARS = 2000;
const MAX_SCAN_CLIPS = 2000;
const MAX_SCAN_ATTR_ROWS = 20000;
const MAX_ATTR_CHUNK = 200;
const EXCERPT_BLOCK_LIMIT = 20;
const DEFAULT_DAILY_COUNT = 3;
const DEFAULT_STALE_DAYS = 90;

const ATTR = {
    url: "custom-clip-url",
    site: "custom-clip-site",
    author: "custom-clip-author",
    favorite: "custom-clip-favorite",
    time: "custom-clip-time",
    status: "custom-clip-status",
    doneTime: "custom-clip-done-time",
    words: "custom-clip-words",
    minutes: "custom-clip-minutes",
    priority: "custom-clip-priority",
    rating: "custom-clip-rating",
    aiTags: "custom-clip-ai-tags",
    summary: "custom-clip-summary",
    lastSurfaced: "custom-clip-last-surfaced",
    pinned: "custom-clip-pinned",
    src: "custom-clip-src",
    contentType: "custom-clip-content-type",
    timeSource: "custom-clip-time-source",
    internal: "custom-clip-internal",
} as const;

type NotebookLite = KernelReadonlyNotebook;

interface SettingsLite {
    anchors: string[];
    dailyCount: number;
    includeDone: boolean;
    staleDays: number;
}

interface ClipRecord {
    id: string;
    title: string;
    hpath: string;
    box: string;
    updated: string;
    status: ClipStatus;
    url: string;
    site: string;
    author: string;
    time: string;
    doneTime: string;
    words: number;
    minutes: number;
    priority: number;
    rating: number;
    favorite: boolean;
    tags: string[];
    aiTags: string[];
    summary: string;
    src: string;
    contentType: string;
    timeSource: string;
    surfaced: string;
    pinned: string;
}

const BUSINESS_PROPERTIES: Record<string, McpSchema> = {
    limit: {
        type: "integer",
        minimum: 1,
        maximum: MAX_LIMIT,
        description: "list_inbox / search_items 的返回条数上限（默认 20，最大 50）。",
    },
    offset: {
        type: "integer",
        minimum: 0,
        maximum: MAX_OFFSET,
        description: "list_inbox / search_items 的分页偏移（默认 0；也可用 cursor）。",
    },
    cursor: {
        type: "string",
        maxLength: MAX_CURSOR_LEN,
        description: "list_inbox / search_items 的上一页返回 nextCursor（十进制偏移字符串）。",
    },
    keyword: {
        type: "string",
        maxLength: MAX_QUERY_LEN,
        description: "search_items 的元数据关键字（标题/摘要/hpath/站点/作者/URL/标签，多词 AND）。",
    },
    query: {
        type: "string",
        maxLength: MAX_QUERY_LEN,
        description: "keyword 的别名。",
    },
    status: {
        type: "string",
        enum: [...STATUSES],
        description: "search_items 的读库状态过滤（inbox/later/reading/reference/done/archived）。",
    },
    tag: {
        type: "string",
        maxLength: MAX_FILTER_LEN,
        description: "search_items 的标签过滤（用户标签或 AI 标签，大小写不敏感精确匹配）。",
    },
    aiTag: {
        type: "string",
        maxLength: MAX_FILTER_LEN,
        description: "search_items 的 AI 标签过滤。",
    },
    author: {
        type: "string",
        maxLength: MAX_FILTER_LEN,
        description: "search_items 的作者过滤（大小写不敏感精确匹配）。",
    },
    source: {
        type: "string",
        maxLength: MAX_FILTER_LEN,
        description: "search_items 的来源过滤（收录入口 custom-clip-src 或站点/URL 片段）。",
    },
    src: {
        type: "string",
        maxLength: MAX_FILTER_LEN,
        description: "source 的别名：收录入口 custom-clip-src。",
    },
    site: {
        type: "string",
        maxLength: MAX_FILTER_LEN,
        description: "search_items 的站点过滤（自定义站点字段，大小写不敏感精确匹配）。",
    },
    id: {
        type: "string",
        maxLength: MAX_ID_LEN,
        description: "get_item 的文档 ID（必填，node id）。",
    },
    itemId: {
        type: "string",
        maxLength: MAX_ID_LEN,
        description: "id 的别名。",
    },
    docId: {
        type: "string",
        maxLength: MAX_ID_LEN,
        description: "id 的别名。",
    },
};

const DESCRIPTION = [
    "[read] 小驴拾遗（Lv Glean）只读查询工具：仅读取 settings.json 中 anchorNotebooks 配置且在 lsNotebooks 中可访问（未关闭、未加密、未解锁）的读库笔记本内文档，用于 MCP 客户端查看收录统计、待分拣列表、检索与单条摘要。",
    "全部 action 均为只读，不写任何数据、不修改用户 Markdown、不回传整篇正文；返回统一为 {ok, action, data} 或 {ok:false, action, error:{code,message}}。",
    "数据来源：锚点笔记本读库文档的 custom-clip-* 块属性（只读 SQL）、插件 petal 存储（settings.json 与按 box 过滤的 glean-index.json 派生缓存）。",
].join(" ");

function isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}

function errText(e: unknown): string {
    if (e instanceof Error) return e.message || e.name;
    return String(e);
}

function asText(v: unknown, fallback = ""): string {
    return typeof v === "string" ? v : (typeof v === "number" && Number.isFinite(v) ? String(v) : fallback);
}

function asNumber(v: unknown): number | null {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
    return null;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.round(value)));
}

function parseAttrInt(raw: unknown, min: number, max: number, fallback: number): number {
    const n = asNumber(raw);
    return n === null ? fallback : clampInt(n, min, max, fallback);
}

function truncateText(text: string, max: number): string {
    const s = String(text ?? "");
    if (s.length <= max) return s;
    return `${s.slice(0, Math.max(0, max - 1))}…`;
}

function snippet(text: string, max: number): string {
    return truncateText(String(text ?? "").replace(/\s+/g, " ").trim(), max);
}

function sqlQuote(value: string): string {
    return `'${String(value ?? "").replace(/'/g, "''")}'`;
}

function parseStatus(raw: unknown): ClipStatus | null {
    const s = asText(raw).trim().toLowerCase();
    return (STATUSES as readonly string[]).includes(s) ? (s as ClipStatus) : null;
}

function parseTagList(raw: unknown): string[] {
    if (typeof raw !== "string" || !raw.trim()) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const piece of raw.split(/[,，\s]+/)) {
        const tag = piece.trim().replace(/^#+|#+$/g, "");
        if (!tag) continue;
        const key = tag.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(tag);
        if (out.length >= 64) break;
    }
    return out;
}

function stringList(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of value) {
        if (typeof item !== "string") continue;
        const tag = item.trim();
        if (!tag) continue;
        const key = tag.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(tag);
        if (out.length >= 64) break;
    }
    return out;
}

function cleanAuthor(value: string): string {
    return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
}

function isBlockedNotebook(notebook: NotebookLite | undefined): boolean {
    if (!notebook) return true;
    if (notebook.closed === true || notebook.encrypted === true || notebook.unlocked === true) return true;
    const state = String(notebook.state ?? "").trim().toLowerCase();
    return state === "locked" || state === "unlocked" || state === "locking" || state === "unlocking";
}

async function readSettings(): Promise<SettingsLite> {
    let raw: unknown = null;
    try {
        raw = await transport.storageJson("settings.json");
    } catch {
        raw = null;
    }
    const input = isRecord(raw) ? raw : {};
    const anchors: string[] = [];
    const seen = new Set<string>();
    if (Array.isArray(input.anchorNotebooks)) {
        for (const item of input.anchorNotebooks) {
            if (typeof item !== "string") continue;
            const id = item.trim();
            if (!id || seen.has(id)) continue;
            seen.add(id);
            anchors.push(id);
            if (anchors.length >= 64) break;
        }
    }
    const resurface = isRecord(input.resurface) ? input.resurface : {};
    return {
        anchors,
        dailyCount: parseAttrInt(resurface.dailyCount, 1, 10, DEFAULT_DAILY_COUNT),
        includeDone: resurface.includeDoneHighlights === true,
        staleDays: parseAttrInt(input.staleDays, 7, 3650, DEFAULT_STALE_DAYS),
    };
}

interface Scope {
    allowedBoxes: string[];
    allowedSet: Set<string>;
    settings: SettingsLite;
}

interface ScopedState {
    scope: Scope;
    clips: ClipRecord[];
    candidateCount: number;
}

async function resolveScope(): Promise<Scope> {
    // 每次查询先调 lsNotebooks，再读取锚点偏好；任一允许本缺失/关闭/加密/未解锁/锁定态一律 fail-closed 剔除。
    const access = await transport.notebookAccess();
    const settings = await readSettings();
    const allowedBoxes: string[] = [];
    const allowedSet = new Set<string>();
    for (const id of settings.anchors) {
        const nb = access.get(id);
        if (isBlockedNotebook(nb)) continue;
        allowedBoxes.push(id);
        allowedSet.add(id);
    }
    return { allowedBoxes, allowedSet, settings };
}

function attrText(attrs: Map<string, string>, key: string): string {
    return asText(attrs.get(key)).trim();
}

function recordFromAttrs(row: Record<string, unknown>, attrs: Map<string, string>): ClipRecord | null {
    const id = asText(row.id).trim();
    if (!id) return null;
    const status = parseStatus(attrs.get(ATTR.status));
    if (!status) return null;
    if (attrs.get(ATTR.internal) === "true") return null;
    const rawTags = asText(row.tag);
    return {
        id,
        title: asText(row.title, asText(row.content)).trim(),
        hpath: asText(row.hpath).trim(),
        box: asText(row.box).trim(),
        updated: asText(row.updated).trim(),
        status,
        url: attrText(attrs, ATTR.url),
        site: attrText(attrs, ATTR.site),
        author: cleanAuthor(attrText(attrs, ATTR.author)),
        time: attrText(attrs, ATTR.time),
        doneTime: attrText(attrs, ATTR.doneTime),
        words: parseAttrInt(attrs.get(ATTR.words), 0, Number.MAX_SAFE_INTEGER, 0),
        minutes: parseAttrInt(attrs.get(ATTR.minutes), 0, Number.MAX_SAFE_INTEGER, 0),
        priority: parseAttrInt(attrs.get(ATTR.priority), 1, 5, 3),
        rating: parseAttrInt(attrs.get(ATTR.rating), 0, 5, 0),
        favorite: attrs.get(ATTR.favorite) === "true",
        tags: parseTagList(rawTags),
        aiTags: parseTagList(attrs.get(ATTR.aiTags)),
        summary: attrText(attrs, ATTR.summary),
        src: attrText(attrs, ATTR.src),
        contentType: attrText(attrs, ATTR.contentType),
        timeSource: attrText(attrs, ATTR.timeSource),
        surfaced: attrText(attrs, ATTR.lastSurfaced),
        pinned: attrText(attrs, ATTR.pinned),
    };
}

async function loadLiveClips(allowedBoxes: string[]): Promise<ClipRecord[]> {
    if (allowedBoxes.length === 0) return [];
    const boxesSql = allowedBoxes.map(sqlQuote).join(",");
    const rows = await transport.sqlRows(
        `SELECT b.id AS id, b.content AS title, b.hpath AS hpath, b.box AS box, b.updated AS updated, b.tag AS tag
         FROM blocks b
         WHERE b.type = 'd' AND b.box IN (${boxesSql})
           AND EXISTS (SELECT 1 FROM attributes a WHERE a.block_id = b.id AND a.name = ${sqlQuote(ATTR.status)} AND a.value <> '')
         ORDER BY b.updated DESC, b.id DESC
         LIMIT ${MAX_SCAN_CLIPS}`,
    );
    const ids: string[] = [];
    const seenIds = new Set<string>();
    for (const row of rows) {
        const id = asText(row.id).trim();
        if (!id || seenIds.has(id)) continue;
        seenIds.add(id);
        ids.push(id);
        if (ids.length >= MAX_SCAN_CLIPS) break;
    }
    if (ids.length === 0) return [];
    const attrsByBlock = new Map<string, Map<string, string>>();
    for (let offset = 0; offset < ids.length; offset += MAX_ATTR_CHUNK) {
        const chunk = ids.slice(offset, offset + MAX_ATTR_CHUNK);
        const attrRows = await transport.sqlRows(
            `SELECT block_id AS blockId, name AS attrName, value AS attrValue
             FROM attributes
             WHERE block_id IN (${chunk.map(sqlQuote).join(",")})
               AND name LIKE 'custom-clip-%' ESCAPE '\\'
             LIMIT ${MAX_SCAN_ATTR_ROWS}`,
        );
        for (const ar of attrRows) {
            const blockId = asText(ar.blockId, asText(ar.block_id)).trim();
            const name = asText(ar.attrName, asText(ar.name)).trim();
            if (!blockId || !name || !name.startsWith("custom-clip-")) continue;
            let map = attrsByBlock.get(blockId);
            if (!map) {
                map = new Map<string, string>();
                attrsByBlock.set(blockId, map);
            }
            map.set(name, asText(ar.attrValue, asText(ar.value)));
        }
    }
    const out: ClipRecord[] = [];
    for (const row of rows) {
        const id = asText(row.id).trim();
        const attrs = attrsByBlock.get(id);
        if (!id || !attrs) continue;
        const record = recordFromAttrs(row, attrs);
        if (record) out.push(record);
    }
    return out;
}

function recordFromIndexEntry(key: string, value: Record<string, unknown>): ClipRecord | null {
    const box = asText(value.box).trim();
    if (!box) return null;
    if (value.internal === true) return null;
    const id = asText(value.id, key).trim();
    if (!id) return null;
    const status = parseStatus(value.status);
    if (!status) return null;
    return {
        id,
        title: asText(value.title).trim(),
        hpath: asText(value.hpath).trim(),
        box,
        updated: asText(value.updated).trim(),
        status,
        url: asText(value.url).trim(),
        site: asText(value.site).trim(),
        author: cleanAuthor(asText(value.author)),
        time: asText(value.time).trim(),
        doneTime: asText(value.doneTime).trim(),
        words: Math.max(0, Math.round(asNumber(value.words) ?? 0)),
        minutes: Math.max(0, Math.round(asNumber(value.minutes) ?? 0)),
        priority: clampInt(asNumber(value.priority) ?? 3, 1, 5, 3),
        rating: clampInt(asNumber(value.rating) ?? 0, 0, 5, 0),
        favorite: value.favorite === true,
        tags: stringList(value.tags),
        aiTags: stringList(value.aiTags),
        summary: asText(value.summary).trim(),
        src: asText(value.src).trim(),
        contentType: asText(value.contentType).trim(),
        timeSource: asText(value.timeSource).trim(),
        surfaced: asText(value.surfaced).trim(),
        pinned: asText(value.pinned).trim(),
    };
}

function countIndexCandidates(raw: unknown, allowedSet: Set<string>): number {
    if (!isRecord(raw) || !isRecord(raw.candidates)) return 0;
    const seen = new Set<string>();
    for (const [key, value] of Object.entries(raw.candidates)) {
        if (!isRecord(value)) continue;
        const box = asText(value.box).trim();
        // 缓存候选同样必须落在允许锚点本内；缺 box 或非锚点/加密/关闭本一律不计。
        if (!box || !allowedSet.has(box)) continue;
        const id = asText(value.id, key).trim() || key;
        if (!id) continue;
        seen.add(id);
    }
    return seen.size;
}

function applyIndexCache(raw: unknown, allowedSet: Set<string>, live: Map<string, ClipRecord>): void {
    if (!isRecord(raw) || !isRecord(raw.clips)) return;
    for (const [key, value] of Object.entries(raw.clips)) {
        if (!isRecord(value)) continue;
        const box = asText(value.box).trim();
        if (!box || !allowedSet.has(box)) continue;
        const cached = recordFromIndexEntry(key, value);
        if (!cached || !allowedSet.has(cached.box)) continue;
        const existing = live.get(cached.id);
        // 绝不凭陈旧缓存复活实时缺失（迁出/删除/已加密/已标 internal）条目；
        // 缓存只能为本次实时 SQL 命中且同 box 的条目补空字段，绝不覆盖实时事实。
        if (!existing || !allowedSet.has(existing.box)) continue;
        if (existing.box !== cached.box) continue;
        if (!existing.summary && cached.summary) existing.summary = cached.summary;
        if (existing.tags.length === 0 && cached.tags.length > 0) existing.tags = cached.tags;
        if (existing.aiTags.length === 0 && cached.aiTags.length > 0) existing.aiTags = cached.aiTags;
        if (!existing.url && cached.url) existing.url = cached.url;
        if (!existing.site && cached.site) existing.site = cached.site;
        if (!existing.author && cached.author) existing.author = cached.author;
    }
}

async function readScopedState(): Promise<ScopedState> {
    const scope = await resolveScope();
    const [liveClips, indexRaw] = await Promise.all([
        loadLiveClips(scope.allowedBoxes),
        transport.storageJson("glean-index.json").catch(() => null),
    ]);
    const byId = new Map<string, ClipRecord>();
    for (const clip of liveClips) {
        if (!scope.allowedSet.has(clip.box)) continue;
        byId.set(clip.id, clip);
    }
    applyIndexCache(indexRaw, scope.allowedSet, byId);
    const clips = Array.from(byId.values()).sort((a, b) =>
        b.updated.localeCompare(a.updated) || b.id.localeCompare(a.id),
    );
    return { scope, clips, candidateCount: countIndexCandidates(indexRaw, scope.allowedSet) };
}

function todayStamp(now: Date = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}

function ageDays(time: string, now: Date): number {
    if (!/^\d{14}$/.test(time)) return -1;
    const year = Number(time.slice(0, 4));
    const month = Number(time.slice(4, 6));
    const day = Number(time.slice(6, 8));
    const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) return -1;
    return Math.max(0, Math.round((now.getTime() - parsed.getTime()) / 86400000));
}

function readOptionalString(input: Record<string, unknown>, key: string, maxLen: number): string | null {
    const raw = input[key];
    if (raw === undefined || raw === null || raw === "") return null;
    if (typeof raw !== "string") throw new McpToolError("INVALID_ARGUMENT", `参数 ${key} 必须是字符串`);
    const value = raw.trim();
    if (!value) return null;
    if (value.length > maxLen) throw new McpToolError("INVALID_ARGUMENT", `参数 ${key} 超过长度上限 ${maxLen}`);
    return value;
}

function readInt(input: Record<string, unknown>, key: string, fallback: number, min: number, max: number): number {
    const raw = input[key];
    if (raw === undefined || raw === null) return fallback;
    if (typeof raw !== "number" || !Number.isInteger(raw)) {
        throw new McpToolError("INVALID_ARGUMENT", `参数 ${key} 必须是整数`);
    }
    if (raw < min || raw > max) throw new McpToolError("INVALID_ARGUMENT", `参数 ${key} 超出范围 ${min}..${max}`);
    return raw;
}

function readPaging(input: Record<string, unknown>): { limit: number; offset: number } {
    const limit = readInt(input, "limit", DEFAULT_LIMIT, 1, MAX_LIMIT);
    const cursor = readOptionalString(input, "cursor", MAX_CURSOR_LEN);
    let offset: number;
    if (cursor !== null) {
        if (!/^\d{1,12}$/.test(cursor)) throw new McpToolError("INVALID_ARGUMENT", "参数 cursor 必须是上一页返回的 nextCursor");
        const n = Number(cursor);
        if (!Number.isSafeInteger(n) || n < 0 || n > MAX_OFFSET) throw new McpToolError("INVALID_ARGUMENT", `参数 cursor 超出范围 0..${MAX_OFFSET}`);
        offset = n;
    } else {
        offset = readInt(input, "offset", 0, 0, MAX_OFFSET);
    }
    return { limit, offset };
}

function toInboxMeta(clip: ClipRecord): Record<string, unknown> {
    return {
        id: clip.id,
        title: clip.title,
        hpath: clip.hpath,
        box: clip.box,
        url: clip.url,
        site: clip.site,
        author: clip.author,
        time: clip.time,
        words: clip.words,
        minutes: clip.minutes,
        priority: clip.priority,
        rating: clip.rating,
        tags: clip.tags,
    };
}

function toFullMeta(clip: ClipRecord): Record<string, unknown> {
    return {
        ...toInboxMeta(clip),
        status: clip.status,
        updated: clip.updated,
        favorite: clip.favorite,
        aiTags: clip.aiTags,
        src: clip.src,
        contentType: clip.contentType,
        timeSource: clip.timeSource,
        doneTime: clip.doneTime,
        surfaced: clip.surfaced,
        pinned: clip.pinned,
    };
}

function sameText(a: string, b: string): boolean {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function containsFilter(value: string, expected: string): boolean {
    return value.trim().toLowerCase().includes(expected.trim().toLowerCase());
}

function searchableText(clip: ClipRecord): string {
    return [
        clip.title,
        clip.summary,
        clip.hpath,
        clip.site,
        clip.author,
        clip.url,
        ...clip.tags,
        ...clip.aiTags,
    ].join(" ").toLowerCase();
}

async function actionStats(): Promise<Record<string, unknown>> {
    const state = await readScopedState();
    const now = new Date();
    const today = todayStamp(now);
    const statusCounts: Record<ClipStatus, number> = {
        inbox: 0,
        later: 0,
        reading: 0,
        reference: 0,
        done: 0,
        archived: 0,
    };
    let surfacedToday = 0;
    let eligible = 0;
    let overdue = 0;
    for (const clip of state.clips) {
        statusCounts[clip.status] += 1;
        if (clip.surfaced === today) surfacedToday += 1;
        const inPool = clip.status === "inbox" || clip.status === "later" || (state.scope.settings.includeDone && clip.status === "done");
        const pinnedToday = clip.pinned.length > 0 && clip.pinned === today.slice(0, 8);
        if (inPool && (pinnedToday || clip.surfaced !== today)) eligible += 1;
        if ((clip.status === "inbox" || clip.status === "later") && ageDays(clip.time, now) >= state.scope.settings.staleDays) overdue += 1;
    }
    const total = state.clips.length;
    const unreadTotal = statusCounts.inbox + statusCounts.later + statusCounts.reading;
    const readableToday = Math.min(state.scope.settings.dailyCount, eligible);
    return {
        anchorNotebooks: {
            configured: state.scope.settings.anchors.length,
            allowed: state.scope.allowedBoxes.length,
        },
        total,
        byStatus: statusCounts,
        pendingTriage: statusCounts.inbox,
        pendingCandidates: state.candidateCount,
        todayResurfaced: surfacedToday,
        todayResurfaceReadable: readableToday,
        unread: {
            inbox: statusCounts.inbox,
            later: statusCounts.later,
            reading: statusCounts.reading,
            total: unreadTotal,
        },
        unreadTotal,
        overdue,
        resurface: {
            date: today,
            dailyCount: state.scope.settings.dailyCount,
            includeDone: state.scope.settings.includeDone,
            surfacedToday,
            eligible,
            readable: readableToday,
        },
        staleDays: state.scope.settings.staleDays,
        generatedAt: Date.now(),
    };
}

async function actionListInbox(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const { limit, offset } = readPaging(input);
    const state = await readScopedState();
    const inbox = state.clips.filter((clip) => clip.status === "inbox");
    const items = inbox.slice(offset, offset + limit).map(toInboxMeta);
    const next = offset + items.length;
    return {
        total: inbox.length,
        limit,
        offset,
        nextCursor: next < inbox.length ? String(next) : null,
        items,
    };
}

async function actionSearchItems(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const { limit, offset } = readPaging(input);
    const keywordRaw = readOptionalString(input, "keyword", MAX_QUERY_LEN) ?? readOptionalString(input, "query", MAX_QUERY_LEN);
    const statusRaw = readOptionalString(input, "status", 16);
    if (statusRaw !== null && !parseStatus(statusRaw)) {
        throw new McpToolError("INVALID_ARGUMENT", `不支持的状态：${snippet(statusRaw, 16)}`);
    }
    const statusFilter = statusRaw !== null ? parseStatus(statusRaw) : null;
    const tag = readOptionalString(input, "tag", MAX_FILTER_LEN);
    const aiTag = readOptionalString(input, "aiTag", MAX_FILTER_LEN);
    const author = readOptionalString(input, "author", MAX_FILTER_LEN);
    const source = readOptionalString(input, "source", MAX_FILTER_LEN);
    const src = readOptionalString(input, "src", MAX_FILTER_LEN);
    const site = readOptionalString(input, "site", MAX_FILTER_LEN);
    const keywordTokens = (keywordRaw ?? "").toLowerCase().split(/\s+/).filter(Boolean);

    const state = await readScopedState();
    const matched = state.clips.filter((clip) => {
        if (statusFilter && clip.status !== statusFilter) return false;
        if (tag && !clip.tags.some((t) => sameText(t, tag)) && !clip.aiTags.some((t) => sameText(t, tag))) return false;
        if (aiTag && !clip.aiTags.some((t) => sameText(t, aiTag))) return false;
        if (author && !sameText(clip.author, author)) return false;
        if (src && !sameText(clip.src, src)) return false;
        if (site && !sameText(clip.site, site)) return false;
        if (source) {
            const hitSource = sameText(clip.src, source) || sameText(clip.site, source) || containsFilter(clip.url, source);
            if (!hitSource) return false;
        }
        if (keywordTokens.length > 0) {
            const haystack = searchableText(clip);
            for (const token of keywordTokens) {
                if (!haystack.includes(token)) return false;
            }
        }
        return true;
    });
    const items = matched.slice(offset, offset + limit).map((clip) => ({
        ...toFullMeta(clip),
        summary: truncateText(clip.summary, MAX_SUMMARY_CHARS),
    }));
    const next = offset + items.length;
    return {
        total: matched.length,
        limit,
        offset,
        nextCursor: next < matched.length ? String(next) : null,
        items,
    };
}

async function readExcerpt(docId: string): Promise<string> {
    // 取直接子块（内核按文档树顺序返回），仅拼接前 20 块并截断 2000 字；不返回整篇正文。
    const rows = await transport.childBlocks(docId);
    const parts: string[] = [];
    for (const row of rows.slice(0, EXCERPT_BLOCK_LIMIT)) {
        if (asText(row.type) === "d") continue;
        const text = asText(row.content).replace(/\s+/g, " ").trim();
        if (text) parts.push(text);
        if (parts.join("\n").length >= MAX_SUMMARY_CHARS * 2) break;
    }
    return parts.join("\n");
}

/** 纵深防御：返回摘录前实时复核条目仍存在、box 仍属允许锚点本且未被标记 internal。 */
async function verifyLiveClipOwnership(id: string, allowedSet: Set<string>): Promise<boolean> {
    const rows = await transport.sqlRows(
        `SELECT b.id AS id, b.box AS box,
                (SELECT a.value FROM attributes a WHERE a.block_id = b.id AND a.name = ${sqlQuote(ATTR.internal)} LIMIT 1) AS internalFlag
         FROM blocks b
         WHERE b.type = 'd' AND b.id = ${sqlQuote(id)}
         LIMIT 1`,
    );
    const row = rows[0];
    if (!row) return false;
    if (asText(row.id).trim() !== id) return false;
    const box = asText(row.box).trim();
    if (!box || !allowedSet.has(box)) return false;
    const internal = asText(row.internalFlag, asText(row.internal)).trim().toLowerCase() === "true";
    return !internal;
}

async function actionGetItem(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const id = readOptionalString(input, "id", MAX_ID_LEN)
        ?? readOptionalString(input, "itemId", MAX_ID_LEN)
        ?? readOptionalString(input, "docId", MAX_ID_LEN);
    if (!id) throw new McpToolError("MISSING_ARGUMENT", "get_item 需要提供 id");
    const state = await readScopedState();
    // 只会在 allowedBoxes（anchorNotebooks ∩ 非关闭/加密/锁定本）中匹配；归属 box 未通过即按不存在拒绝。
    const clip = state.clips.find((item) => item.id === id && state.scope.allowedSet.has(item.box));
    if (!clip) throw new McpToolError("ITEM_NOT_FOUND", "未找到该条目或所属笔记本不可读");
    let verified = false;
    try {
        verified = await verifyLiveClipOwnership(clip.id, state.scope.allowedSet);
    } catch {
        verified = false;
    }
    if (!verified) throw new McpToolError("ITEM_NOT_FOUND", "未找到该条目或所属笔记本不可读");
    let excerpt = "";
    try {
        excerpt = await readExcerpt(clip.id);
    } catch {
        excerpt = "";
    }
    return {
        item: {
            ...toFullMeta(clip),
            summary: truncateText(clip.summary, MAX_SUMMARY_CHARS),
            excerpt: truncateText(excerpt, MAX_SUMMARY_CHARS),
        },
    };
}

const CAPABILITY_DEFINITION: McpCapabilityDefinition = {
    name: CAPABILITY_NAME,
    title: "小驴拾遗 · 只读查询",
    description: DESCRIPTION,
    properties: BUSINESS_PROPERTIES,
    actions: {
        stats: {
            description: "锚点读库聚合统计：状态计数、待分拣/候选数、今日重浮可读篇数与未读/逾期概览（[read]）",
            effects: { localRead: true },
            run: () => actionStats(),
        },
        list_inbox: {
            description: "分页列出锚点读库 status=inbox 条目的元数据（不返回摘要/正文；支持 limit/cursor/offset）（[read]）",
            effects: { localRead: true },
            run: (input) => actionListInbox(input),
        },
        search_items: {
            description: "按关键字/状态/标签/作者/来源检索锚点读库条目，返回元数据与截断摘要 ≤2000 字（[read]）",
            effects: { localRead: true },
            run: (input) => actionSearchItems(input),
        },
        get_item: {
            description: "按文档 ID 返回单条元数据、截断摘要与摘录 ≤2000 字（不返回整篇正文；[read]）",
            effects: { localRead: true },
            run: (input) => actionGetItem(input),
        },
    },
};

let registeredName = "";

api.plugin.lifecycle.onload = async () => {
    await api.logger.info(`[${api.plugin.name}] kernel MCP loading (read-only ${CAPABILITY_NAME})`);
    const reg = await registerKernelMcpCapability(api as unknown as KernelMcpSiyuanLike, CAPABILITY_DEFINITION);
    registeredName = reg.registered.name || CAPABILITY_NAME;
    await api.logger.info(`[${api.plugin.name}] registered capability ${CAPABILITY_NAME} as ${registeredName} (read-only)`);
};

api.plugin.lifecycle.onunload = async () => {
    if (!registeredName) return;
    try {
        await unregisterKernelMcpCapability(api as unknown as KernelMcpSiyuanLike, CAPABILITY_NAME);
        await api.logger.info(`[${api.plugin.name}] unregistered capability ${CAPABILITY_NAME}`);
    } catch (e: unknown) {
        await api.logger.warn(`[${api.plugin.name}] unregisterCapability failed: ${redactSensitiveText(snippet(errText(e), 200), 200)}`);
    }
    registeredName = "";
};
