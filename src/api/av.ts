/**
 * 思源数据库（AV）操作层（T-1200）。
 * 端点形状经 av-spike.mjs 在 v3.8.5 隔离内核复验（6/6），
 * 并与小驴人脉同版本内核实证一致（其 DATA-CONTRACT + api/av.ts）。
 * 铁律：itemID（行 ID）≠ 绑定文档 ID；换算只经 getAttributeViewItemIDsByBoundIDs。
 */
import { kernelPost, newNodeId, type DocRow } from "./client";
import { querySql } from "./client";

/** 思源节点 ID 形状（进 SQL 的值必须严格校验） */
const ID_PATTERN = /^\d{14}-[0-9a-z]{7}$/;

export function isNodeId(value: string): boolean {
    return ID_PATTERN.test(value);
}

function sqlQuote(value: string): string {
    return value.replace(/'/g, "''");
}

/* ---------- 建库 / 建字段 ---------- */

export interface AvRef {
    avId: string;
    dbBlockId: string;
    hostDocId: string;
}

/** 在宿主文档末尾插入数据库块并物化（客户端先定 avId；createIfNotExist 必须为 true）。 */
export async function createDatabaseInDoc(hostDocId: string): Promise<AvRef> {
    const avId = newNodeId();
    const dom = `<div data-type="NodeAttributeView" data-av-id="${avId}" data-av-type="table"></div>`;
    const data = await kernelPost<Array<{ doOperations?: Array<{ id?: string }> }>>("/api/block/insertBlock", {
        dataType: "dom",
        parentID: hostDocId,
        data: dom,
    });
    const results = Array.isArray(data) ? data : data ? [data] : [];
    const dbBlockId = results[0]?.doOperations?.[0]?.id ?? "";
    if (!dbBlockId) throw new Error("insertBlock 未返回数据库块 ID");
    await renderView(avId, dbBlockId, true);
    return { avId, dbBlockId, hostDocId };
}

export interface AvColumn {
    id: string;
    name: string;
    type: string;
}

export interface AvRow {
    id: string;
    cells: Array<{ value: AvValue }>;
}

export interface AvValue {
    keyID: string;
    type: string;
    block?: { id?: string; content?: string };
    text?: { content?: string };
    number?: { content?: number; isNotEmpty?: boolean };
    url?: { content?: string };
    mSelect?: Array<{ content: string; color?: string }>;
}

export type AvReadIncompleteReason = "page-limit" | "pagination-ignored" | "duplicate-page";

/** 分页读取范围自证：只有读到短页/空页且无重叠页才算完整。 */
export interface AvReadCoverage {
    complete: boolean;
    /** 已从第 1 行起连续读取的行数 */
    rows: number;
    reason?: AvReadIncompleteReason;
}

export interface AvRenderResult {
    view: { columns: AvColumn[]; rows: AvRow[] };
    /** 建库渲染（createIfNotExist）不读取行，故不返回覆盖范围 */
    read?: AvReadCoverage;
}

/**
 * 单页行数。`pageSize: -1` 在 3.9 内核只返回默认页（50 行），超过 50 篇剪藏的读库
 * 会被静默截断——对账时把已绑定文档当成未绑定，于是反复重绑（0 截断/0 重绑的根因）。
 * 固定 200/页 + 显式翻页既避开默认页，也让常见库一次请求读完。
 */
export const AV_PAGE_SIZE = 200;
/** 防御：内核忽略 page 时不会无限翻页（200 × 25 = 5000 行足够任何个人读库）。 */
const AV_MAX_PAGES = 25;

async function renderViewPage(avId: string, dbBlockId: string, page: number, createIfNotExist: boolean): Promise<AvRenderResult> {
    const body = {
        id: avId,
        blockID: dbBlockId,
        query: "",
        page,
        pageSize: AV_PAGE_SIZE,
        createIfNotExist,
    };
    return kernelPost<AvRenderResult>("/api/av/renderAttributeView", body, {
        requestKey: `view:${avId}:${dbBlockId}:p${page}`,
        latestKey: `view:${avId}:${dbBlockId}:p${page}`,
        retryable: true,
        retry: { attempts: 2, delayMs: 200, maxDelayMs: 400 },
    });
}

export interface AvRowPage {
    id: string;
    cells: Array<{ value?: { type?: string; block?: { id?: string } } }>;
}

/** 主列表分页读取单页（200 行/页，不拉入整块对账分页器，控制主包体积）。 */
export async function readAvRowPage(avId: string, dbBlockId: string, page: number): Promise<AvRowPage[]> {
    const data = await kernelPost<{ view?: { rows?: AvRowPage[] } }>("/api/av/renderAttributeView", {
        id: avId, blockID: dbBlockId, query: "", page, pageSize: AV_PAGE_SIZE, createIfNotExist: false,
    });
    return Array.isArray(data?.view?.rows) ? data.view.rows : [];
}

/** 一页快照：列取首屏，rows 为已读去重累计行（不会一次拉满大库）。 */
export interface AvPageSnapshot {
    columns: AvColumn[];
    rows: AvRow[];
    page: number;
    complete: boolean;
    /** 还有下一页可读；false 时 next() 不会发请求 */
    hasMore: boolean;
    reason?: AvReadIncompleteReason;
    /** 分页器已被 cancel：这份结果属于旧筛选/旧视图，调用方必须丢弃 */
    stale?: boolean;
}

export interface AvPager {
    /** 只取第 1 页（首屏）；不读取后续页 */
    first(): Promise<AvPageSnapshot>;
    /** 取下一页；短页/空页/忽略翻页/25 页上限时停止并给出覆盖结论 */
    next(): Promise<AvPageSnapshot>;
    /** 丢弃进行中的旧请求：之后返回的快照带 stale=true */
    cancel(): void;
    readonly snapshot: AvPageSnapshot;
}

/**
 * 大库阅读列表的增量分页器：首屏一页，下一页按需取；每页行 ID 去重，
 * cancel 后旧响应不落地。调用方切换筛选/视图时应新建分页器并 cancel 旧的。
 */
export function createAvPager(avId: string, dbBlockId: string, createIfNotExist = false): AvPager {
    let rows: AvRow[] = [];
    let columns: AvColumn[] = [];
    let page = 0;
    let complete = false;
    /** 终态：短页/空页/忽略翻页/上限已探针，之后不再请求 */
    let halted = false;
    let reason: AvReadIncompleteReason | undefined;
    let cancelled = false;
    let generation = 0;
    let inflight: Promise<AvPageSnapshot> | null = null;

    const snapshot = (stale = false): AvPageSnapshot => ({
        columns,
        rows,
        page,
        complete,
        hasMore: !complete && !halted,
        ...(reason ? { reason } : {}),
        ...(stale ? { stale: true } : {}),
    });

    const apply = (targetPage: number, data: AvRenderResult, token: number): AvPageSnapshot => {
        if (cancelled || token !== generation) return snapshot(true);
        const nextRows = Array.isArray(data?.view?.rows) ? data.view.rows : [];
        if (targetPage === 1) {
            // 保持内核返回原样：列不可用时由调用方（ensureFields）拒绝，不能当成空列。
            columns = data?.view?.columns as AvColumn[];
            const seen = new Set<string>();
            for (const row of nextRows) {
                if (!row?.id) { reason ??= "duplicate-page"; continue; }
                if (seen.has(row.id)) { reason ??= "duplicate-page"; continue; }
                seen.add(row.id);
                rows.push(row);
            }
            complete = reason === undefined && rows.length < AV_PAGE_SIZE;
            halted = complete;
            page = 1;
        } else if (nextRows.length === 0) {
            // 空页证明上一页就是最后一页；但重叠页留下的空洞仍未补齐。
            complete = reason === undefined;
            halted = true;
        } else {
            const seen = new Set(rows.filter((row) => row?.id).map((row) => row.id));
            let added = 0;
            let overlap = false;
            for (const row of nextRows) {
                if (!row?.id) { overlap = true; continue; }
                if (seen.has(row.id)) { overlap = true; continue; }
                seen.add(row.id);
                rows.push(row);
                added += 1;
            }
            if (added === 0) {
                // 内核忽略 page（返回已读页）：不能当作最后一页，也不能当成全部。
                reason ??= "pagination-ignored";
                complete = false;
                halted = true;
                return snapshot();
            }
            if (overlap) reason ??= "duplicate-page";
            page = targetPage;
            if (nextRows.length < AV_PAGE_SIZE) {
                complete = reason === undefined;
                halted = true;
            }
            // 到 25 页先停下：下一轮只做探针，避免没完没了的 next()。
            if (targetPage >= AV_MAX_PAGES) halted = true;
        }
        return snapshot();
    };

    const load = async (targetPage: number): Promise<AvPageSnapshot> => {
        const token = generation;
        const data = await renderViewPage(avId, dbBlockId, targetPage, targetPage === 1 && createIfNotExist);
        let result = apply(targetPage, data, token);
        // 满页到上限：再探一页，区分恰好 5,000 行与仍有更多行。
        if (!result.stale && targetPage === AV_MAX_PAGES && !complete && reason === undefined) {
            const probe = await renderViewPage(avId, dbBlockId, targetPage + 1, false);
            const probeRows = Array.isArray(probe?.view?.rows) ? probe.view.rows : [];
            if (cancelled || token !== generation) return snapshot(true);
            if (probeRows.length > 0) reason ??= "page-limit";
            complete = reason === undefined;
            halted = true;
            result = snapshot();
        }
        return result;
    };

    const run = (targetPage: number): Promise<AvPageSnapshot> => {
        if (inflight) return inflight;
        inflight = load(targetPage).finally(() => { inflight = null; });
        return inflight;
    };

    return {
        get snapshot() { return snapshot(); },
        first() {
            if (page >= 1 || cancelled) return Promise.resolve(snapshot(cancelled));
            return run(1);
        },
        next() {
            if (cancelled || complete || halted) return Promise.resolve(snapshot(cancelled));
            if (page === 0) return run(1);
            if (page >= AV_MAX_PAGES) return Promise.resolve(snapshot(cancelled));
            return run(page + 1);
        },
        cancel() {
            cancelled = true;
            generation += 1;
        },
    };
}

export async function renderView(avId: string, dbBlockId: string, createIfNotExist = false): Promise<AvRenderResult> {
    // 事务落库存在异步滞后，调用方需要行数据时应自行重试（av-spike 实证）
    const pager = createAvPager(avId, dbBlockId, createIfNotExist);
    let page = await pager.first();
    if (createIfNotExist) return { view: { columns: page.columns, rows: page.rows } };
    // 完整对账仍需要全量：逐页 next 读到底，行为与 SY2 的覆盖自证一致。
    while (page.hasMore) page = await pager.next();
    return {
        view: { columns: page.columns, rows: page.rows },
        read: { complete: page.complete, rows: page.rows.length, ...(page.reason ? { reason: page.reason } : {}) },
    };
}

/** 建字段。keyIcon 在 v3.8.5 必传（空串即可，官方文档漏写）。 */
export async function addField(
    avId: string,
    name: string,
    type: "select" | "number" | "url" | "text" | "date" | "checkbox" | "mSelect",
    previousKeyId: string
): Promise<string> {
    const keyId = newNodeId();
    await kernelPost("/api/av/addAttributeViewKey", {
        avID: avId,
        keyID: keyId,
        keyName: name,
        keyType: type,
        keyIcon: "",
        previousKeyID: previousKeyId,
    });
    return keyId;
}

/* ---------- 行 ---------- */

/** 把文档绑定为行（isDetached: false → 行随文档走）。 */
export async function bindDocsAsRows(avId: string, dbBlockId: string, docIds: string[], contents: string[]): Promise<void> {
    await kernelPost("/api/av/addAttributeViewBlocks", {
        avID: avId,
        blockID: dbBlockId,
        srcs: docIds.map((id, index) => ({ id, isDetached: false, content: contents[index] ?? "" })),
    });
}

/** 绑定文档 ID → 行 itemID 的官方换算端点。 */
export async function mapBoundDocIds(avId: string, docIds: string[]): Promise<Record<string, string>> {
    const requestIds = [...new Set(docIds)].sort();
    const data = await kernelPost<unknown>("/api/av/getAttributeViewItemIDsByBoundIDs", {
        avID: avId,
        blockIDs: docIds,
    }, {
        requestKey: `bound-docs:${avId}:${requestIds.join(",")}`,
        latestKey: `bound-docs:${avId}:${requestIds.join(",")}`,
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid AV binding map");
    const mapped: Record<string, string> = {};
    const items = new Set<string>();
    for (const docId of docIds) {
        const itemId = (data as Record<string, unknown>)[docId];
        if (itemId === undefined || itemId === "") continue;
        if (typeof itemId !== "string" || !isNodeId(itemId) || items.has(itemId)) throw new Error("Invalid AV item ID");
        items.add(itemId);
        mapped[docId] = itemId;
    }
    return mapped;
}

export async function setCellNumber(avId: string, keyId: string, itemId: string, value: number): Promise<void> {
    await kernelPost("/api/av/setAttributeViewBlockAttr", {
        avID: avId,
        keyID: keyId,
        itemID: itemId,
        value: { number: { content: value, isNotEmpty: true } },
    });
}

export async function setCellText(avId: string, keyId: string, itemId: string, content: string): Promise<void> {
    await kernelPost("/api/av/setAttributeViewBlockAttr", {
        avID: avId,
        keyID: keyId,
        itemID: itemId,
        value: { text: { content } },
    });
}

/** select 写值：content 不存在时内核自动创建选项。 */
export async function setCellSelect(avId: string, keyId: string, itemId: string, content: string): Promise<void> {
    await kernelPost("/api/av/setAttributeViewBlockAttr", {
        avID: avId,
        keyID: keyId,
        itemID: itemId,
        value: { mSelect: [{ content }] },
    });
}

/** url 写值 */
export async function setCellUrl(avId: string, keyId: string, itemId: string, content: string): Promise<void> {
    await kernelPost("/api/av/setAttributeViewBlockAttr", {
        avID: avId,
        keyID: keyId,
        itemID: itemId,
        value: { url: { content } },
    });
}

/* ---------- 找回已有读库数据库（续建幂等） ---------- */

/** 从数据库块 markdown 还原 avId（块 IAL 不含 avId，唯一还原通道） */
function parseAvIdFromMarkdown(markdown: string): string {
    const match = markdown.match(/data-av-id="(\d{14}-[0-9a-z]{7})"/);
    return match ? match[1] : "";
}

/**
 * 在指定宿主文档里找回读库数据库块。
 * 识别语义：该文档内的 type='av' 块（同名文档是向导自建的「读库数据库」宿主，
 * 用户无关数据库不会出现在这个文档里）。
 */
export async function findAvInDoc(hostDocId: string): Promise<AvRef | null> {
    if (!isNodeId(hostDocId)) return null;
    const rows = await querySql<{ id: string; parent_id: string; markdown: string }>(
        `SELECT id, parent_id, markdown FROM blocks WHERE parent_id = '${sqlQuote(hostDocId)}' AND type = 'av' LIMIT 1`
    );
    const row = rows[0];
    if (!row) return null;
    const avId = parseAvIdFromMarkdown(row.markdown || "");
    if (!avId || !isNodeId(row.id)) return null;
    return { avId, dbBlockId: row.id, hostDocId: row.parent_id };
}

/** 按标题在笔记本内找宿主文档（唯一性校验：若命中同名多文档则拒绝碰运气返回） */
export async function findDocByTitle(notebookId: string, title: string): Promise<DocRow | null> {
    const rows = await querySql<DocRow>(
        `SELECT id, content, hpath, box, updated FROM blocks
         WHERE type = 'd' AND box = '${sqlQuote(notebookId)}' AND content = '${sqlQuote(title)}' LIMIT 2`
    );
    if (rows.length > 1) {
        throw new Error(`Ambiguous documents named "${title}" in notebook ${notebookId}`);
    }
    return rows[0] ?? null;
}

/** 同名文档全集（T-1987）：宿主身份验证需要逐候选核对属性，不能 LIMIT 1 碰运气。 */
export async function findDocsByTitle(notebookId: string, title: string): Promise<DocRow[]> {
    const rows: DocRow[] = [];
    // 分页读取全部同名文档（单页 ≤64 且显式 LIMIT/OFFSET，避免内核默认 64 行截断）。
    for (let offset = 0; ; offset += 50) {
        const page = await querySql<DocRow>(
            `SELECT id, content, hpath, box, updated FROM blocks
             WHERE type = 'd' AND box = '${sqlQuote(notebookId)}' AND content = '${sqlQuote(title)}'
             ORDER BY id ASC LIMIT 50 OFFSET ${offset}`
        );
        rows.push(...page);
        if (page.length < 50) break;
    }
    return rows;
}

export { ID_PATTERN };
