import { getBlockAttrs, insertBlockMarkdownAfter, isValidBlockId, listChildBlocks, postKernelEnvelope, querySql, updateBlock } from "../api/client.ts";
import { withDocLock } from "../libs/notice.ts";
import {
    DAILY_NOTE_SLOT_KEY,
    formatDailyNoteReadingMarkdown,
    type DailyNoteLabels,
    type DailyNoteReadingEntry,
} from "../domain/daily-note.ts";
import {
    buildXiaolvLifeLogAttrs,
    ensureXiaolvDiaryZone,
    findOrCreateTodayDailyNoteDocId,
    findTodayDailyNoteProbe,
    resolveDailyNotebookId,
    withDailyNoteLock,
} from "../libs/lv-notice-kit.ts";
import { fetchDocMeta, readClip, setDailyNoteSlotAttr } from "./clip-store.ts";

export interface RecordDailyNoteResult {
    ok: boolean;
    dailyDocId?: string;
    blockId?: string;
    updated?: boolean;
    error?: string;
}

/**
 * 查询今日 Daily Note 中是否已有该文章的阅读记录块
 * 优先 SQL 检索，当处于异步索引窗口时回退检查子块 IAL；
 * SQL 或子块读取异常严格 fail-closed 向上抛出，避免返回 null 触发重复追加。
 */
export async function findDailyNoteReadingEntryId(dailyDocId: string, articleDocId: string): Promise<string | null> {
    if (!isValidBlockId(dailyDocId) || !isValidBlockId(articleDocId)) return null;
    const rows = await querySql<{ id: string }>(
        `SELECT id FROM blocks WHERE root_id = '${dailyDocId}' AND ial LIKE '%${DAILY_NOTE_SLOT_KEY}="${articleDocId}"%' LIMIT 1`
    );
    if (rows[0]?.id && isValidBlockId(rows[0].id)) return rows[0].id;
    // 容灾检查：当 SQL 索引异步延迟时，检查子块的实时 IAL（任何读取异常均 fail-closed 抛出）
    const children = await listChildBlocks(dailyDocId);
    for (const child of children) {
        const ial = await getBlockAttrs(child.id);
        if ((ial as Record<string, string> | null | undefined)?.[DAILY_NOTE_SLOT_KEY] === articleDocId) {
            return child.id;
        }
    }
    return null;
}

async function resolveOrCreateTodayDailyNoteDocId(
    notebookId: string,
): Promise<{ ok: true; docId: string } | { ok: false; error: string }> {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return withDailyNoteLock(`glean:daily:${todayKey}`, async () => {
        const resolved = await resolveDailyNotebookId(postKernelEnvelope);
        const targetNb = resolved?.trim() || notebookId?.trim() || "";
        const probe = await findTodayDailyNoteProbe(targetNb || undefined, { postFn: postKernelEnvelope });
        if (probe.status === "found") {
            if (!isValidBlockId(probe.docId)) {
                return { ok: false, error: "今日日记探查返回了无效文档 ID" };
            }
            return { ok: true, docId: probe.docId };
        }
        if (probe.status === "unknown") {
            return { ok: false, error: `无法确认今日日记状态（${probe.reason}），已中止写入` };
        }
        const createdId = await findOrCreateTodayDailyNoteDocId(probe.notebookId, {
            postFn: postKernelEnvelope,
            expectedNotebookId: probe.notebookId,
            expectedYmd: probe.ymd,
        });
        if (!createdId || !isValidBlockId(createdId)) {
            return { ok: false, error: "未找到或无法创建有效的今日日记文档" };
        }
        return { ok: true, docId: createdId };
    });
}

async function writeDailyNoteReadingEntry(
    dailyDocId: string,
    articleDocId: string,
    labels?: Partial<DailyNoteLabels>,
): Promise<RecordDailyNoteResult> {
    if (!isValidBlockId(articleDocId)) {
        return { ok: false, error: "文章 ID 非法" };
    }
    try {
        return await withDocLock(dailyDocId, async () => {
            const [meta, attrs] = await Promise.all([
                fetchDocMeta(articleDocId),
                readClip(articleDocId),
            ]);

            const entry: DailyNoteReadingEntry = {
                docId: articleDocId,
                title: meta.title || "",
                author: attrs.author,
                site: attrs.site,
                url: attrs.url,
                status: attrs.status,
                rating: attrs.rating,
                readMinutes: attrs.readMinutes,
                words: attrs.words,
                summary: attrs.summary,
                time: attrs.time,
            };

            const markdown = formatDailyNoteReadingMarkdown(entry, labels);
            const existingEntryId = await findDailyNoteReadingEntryId(dailyDocId, articleDocId);

            if (existingEntryId) {
                await updateBlock(existingEntryId, markdown, "markdown");
                return { ok: true, dailyDocId, blockId: existingEntryId, updated: true };
            }

            const zone = await ensureXiaolvDiaryZone(dailyDocId, { postFn: postKernelEnvelope });
            const createdBlockId = await insertBlockMarkdownAfter(zone.anchorBlockId, markdown);

            if (createdBlockId) {
                const unifiedAttrs = buildXiaolvLifeLogAttrs({
                    type: "阅读拾遗",
                    body: meta.title || articleDocId,
                    source: "siyuan-glean",
                    module: "reading",
                    target: articleDocId,
                    refDocId: articleDocId,
                    refDocTitle: meta.title || "",
                });
                await setDailyNoteSlotAttr(createdBlockId, articleDocId, unifiedAttrs);
            }

            return { ok: true, dailyDocId, blockId: createdBlockId, updated: false };
        });
    } catch (error) {
        console.warn("[glean] 记录阅读足迹至今日日记失败:", error);
        return { ok: false, error: error instanceof Error ? error.message : "记录失败" };
    }
}

/**
 * 将文章阅读记录幂等追加或原地更新到今日 Daily Note（日记）中
 * 保持严格幂等：已有则 updateBlock 原地刷新评分和状态，未有则统一落入 #### 🐴 小驴记录 折叠区
 */
export async function recordDailyNoteReading(
    notebookId: string,
    articleDocId: string,
    labels?: Partial<DailyNoteLabels>,
): Promise<RecordDailyNoteResult> {
    if (!isValidBlockId(articleDocId)) {
        return { ok: false, error: "文章 ID 非法" };
    }

    const dailyResolved = await resolveOrCreateTodayDailyNoteDocId(notebookId);
    if (!dailyResolved.ok) {
        return { ok: false, error: dailyResolved.error };
    }
    return writeDailyNoteReadingEntry(dailyResolved.docId, articleDocId, labels);
}

/**
 * 批量将今日必读文章计划写入今日日记（BL-37）
 * 批次共享外层探针与单飞锁，避免逐篇重探或并发建档。
 */
export async function recordBatchDailyNotePlan(
    notebookId: string,
    articleDocIds: string[],
    labels?: Partial<DailyNoteLabels>,
): Promise<{ ok: boolean; count: number; dailyDocId?: string; error?: string }> {
    if (!notebookId?.trim() || articleDocIds.length === 0) {
        return { ok: false, count: 0, error: "参数不合法" };
    }
    try {
        const dailyResolved = await resolveOrCreateTodayDailyNoteDocId(notebookId);
        if (!dailyResolved.ok) {
            return { ok: false, count: 0, error: dailyResolved.error };
        }
        const dailyDocId = dailyResolved.docId;
        let count = 0;
        let firstError = "";
        for (const docId of articleDocIds) {
            const res = await writeDailyNoteReadingEntry(dailyDocId, docId, labels);
            if (res.ok) {
                count++;
            } else if (!firstError && res.error) {
                firstError = res.error;
            }
        }
        if (count === 0 && firstError) {
            return { ok: false, count: 0, dailyDocId, error: firstError };
        }
        return { ok: true, count, dailyDocId };
    } catch (error) {
        return { ok: false, count: 0, error: error instanceof Error ? error.message : "批量写入日记失败" };
    }
}
