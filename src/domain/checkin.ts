/**
 * 小驴打卡协同域层（T-1505，纯函数）。
 * 契约：window.siyuanCheckin v5（docs/api-v5.md + contracts/siyuan-checkin-contract）。
 * externalRef 幂等身份：`glean:<docId>:<localDate>`（前缀 glean 待向打卡仓库登记，
 * identity-and-merge.md 规则：同一外部事件永远使用相同 source+externalRef）。
 */

/** localDate YYYY-MM-DD（本地日解释，与打卡契约一致）。 */
export function localDate(now: Date = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** 幂等引用：同一文档同一天永远相同（重复写入会被宿主去重）；可选 sessionSuffix 用于同文档同日多次独立时段时长累计。 */
export function readingEventRef(docId: string, now: Date = new Date(), sessionSuffix?: string): string {
    const base = `glean:${docId}:${localDate(now)}`;
    const suffix = sessionSuffix ? sessionSuffix.trim() : "";
    return suffix ? `${base}:${suffix}` : base;
}

/** 打卡事件备注（可诊断、可读）。 */
export function readingEventNote(docTitle: string, readMinutes?: number): string {
    const mins = readMinutes && readMinutes > 0 ? ` (${Math.round(readMinutes)} min)` : "";
    return docTitle ? `小驴拾遗：读完《${docTitle}》${mins}` : `小驴拾遗：读完一篇重浮文章${mins}`;
}
