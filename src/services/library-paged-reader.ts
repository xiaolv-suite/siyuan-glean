/**
 * 主列表冷启动分页读取（SY4 生产接线）：按页读取读库数据库（AV）第 1 页并按需 next()，
 * 投影进现有 GleanIndex（筛选/排序/分面/去重规则不变）；cancel() 后迟到响应返回空页丢弃。
 * 使用 api/av 的单页读取（200 行/页），不把对账分页器整块拉入单文件主包。
 */
import { readAvRowPage } from "../api/av";
import { isValidBlockId, querySql } from "../api/client";
import { batchReadClipAttrs, indexFromRows, listDocsByIds } from "./clip-store";
import type { ClipIndexEntry } from "./index-store";
import type { GleanSettings } from "./settings";

export interface LibraryPageResult {
    items: ClipIndexEntry[];
    hasMore: boolean;
}

export interface LibraryPagedReader {
    first(): Promise<LibraryPageResult>;
    next(): Promise<LibraryPageResult>;
    cancel(): void;
}

export async function openLibraryPagedReader(settings: GleanSettings): Promise<LibraryPagedReader | null> {
    // 多笔记本读库：在所有锚点笔记本中查找唯一的「读库数据库」宿主；不唯一/不可达时回退整库对账。
    const anchorNotebooks = [...new Set((settings.anchorNotebooks ?? []).map((id) => String(id ?? "").trim()).filter(Boolean))];
    if (anchorNotebooks.length === 0) return null;
    const boxes = anchorNotebooks.map((id) => `'${id.replace(/'/g, "''")}'`).join(",");
    const avRows = await querySql<{ id: string; markdown: string }>(
        `SELECT id,markdown FROM blocks WHERE type='av' AND parent_id IN(SELECT id FROM blocks WHERE type='d' AND box IN (${boxes}) AND content='读库数据库') LIMIT 2`,
    ).catch(() => []);
    const avId = avRows.length === 1 ? avRows[0].markdown.match(/data-av-id="([^"]+)"/)?.[1] ?? "" : "";
    if (!avId || !avRows.length || !isValidBlockId(avId)) return null;
    const dbBlockId = avRows[0].id;
    let pageNo = 0;
    let complete = false;
    let cancelled = false;
    const seenRows = new Set<string>();
    const step = async (): Promise<LibraryPageResult> => {
        if (cancelled || complete) return { items: [], hasMore: false };
        const page = pageNo + 1;
        const rows = await readAvRowPage(avId, dbBlockId, page);
        if (cancelled) return { items: [], hasMore: false };
        pageNo = page;
        if (rows.length < 200) complete = true;
        const ids: string[] = [];
        for (const row of rows) {
            if (!row?.id || seenRows.has(row.id)) continue;
            seenRows.add(row.id);
            const docId = row.cells?.find((cell) => cell?.value?.type === "block")?.value?.block?.id;
            if (isValidBlockId(docId) && !ids.includes(docId)) ids.push(docId);
        }
        if (!ids.length) return { items: [], hasMore: !complete };
        const partial = await indexFromRows(await listDocsByIds(ids), await batchReadClipAttrs(ids));
        return { items: Object.values(partial.clips), hasMore: !complete };
    };
    return { first: step, next: step, cancel() { cancelled = true; } };
}
