/**
 * T-P1-10 跨仓日记聚合：启动时把今日日记中已有的全生态 LifeLog 条目汇总进
 * 唯一折叠原生 Callout（`> [!info] 🐴 今日小驴足迹`），不创建日记文档、不改写用户模板头，
 * 手改托管行由共享原语 fail-closed 保护。
 */
import { postKernelEnvelope, querySql } from "../api/client.ts";
import { findTodayDailyNoteProbe, resolveDailyNotebookId } from "../libs/lv-notice-kit.ts";
import { createLvDiaryCalloutPostTransport, upsertDiaryFootprint } from "../libs/core/lv-diary-callout.ts";
import { buildFootprintEntriesFromLifeLogRows } from "../domain/diary-footprint.ts";

export interface AggregateTodayFootprintResult {
    ok: boolean;
    count: number;
    docId?: string;
    msg?: string;
}

export async function aggregateTodayDiaryFootprint(): Promise<AggregateTodayFootprintResult> {
    try {
        const now = new Date();
        const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const resolvedNb = await resolveDailyNotebookId(postKernelEnvelope).catch(() => "");
        const probe = await findTodayDailyNoteProbe(resolvedNb || undefined, { postFn: postKernelEnvelope });
        if (probe.status !== "found" || !probe.docId) {
            return { ok: true, count: 0, msg: "no-today-daily" };
        }
        const docId = probe.docId;
        const escapedDoc = docId.replace(/'/g, "''");
        const rows = await querySql<Record<string, unknown>>(
            `SELECT id, content, markdown, ial FROM blocks WHERE root_id = '${escapedDoc}' ` +
            `AND (ial LIKE '%custom-lv-lifelog="1"%' OR ial LIKE '%custom-lifelog-type="%') ORDER BY created ASC, id ASC LIMIT 300`,
        );
        const entries = buildFootprintEntriesFromLifeLogRows(rows || [], date);
        if (entries.length === 0) {
            return { ok: true, count: 0, docId, msg: "no-lifelog-entries" };
        }
        const transport = createLvDiaryCalloutPostTransport(postKernelEnvelope);
        const res = await upsertDiaryFootprint(transport, { docId, date, entries, folded: true });
        return { ok: res.ok, count: entries.length, docId, msg: res.msg };
    } catch (error) {
        console.warn("[g] footprint aggregate fail:", error);
        return { ok: false, count: 0, msg: error instanceof Error ? error.message : "aggregate failed" };
    }
}
