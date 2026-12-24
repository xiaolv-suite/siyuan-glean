/**
 * 统计页年度热力图的纯逻辑：roving tabindex 日期校验、切年 stale 清理与周列计算。
 * 单独成模块，避免 StatsView 专用逻辑被其它引用 domain/stats 的懒分包带入。
 */

/**
 * 热力图 roving tabindex 的当前停靠日：focus/selected 必须仍在当前年份网格内，
 * 切年或参考日期变化后旧日期自动回落首日，避免全部格 tabindex=-1 退出 Tab 序。
 */
export function resolveHeatmapRovingDate(
    days: readonly { date: string }[],
    focusDate: string,
    selectedDate: string,
): string {
    const exists = (date: string) => Boolean(date) && days.some((day) => day.date === date);
    if (exists(focusDate)) return focusDate;
    if (exists(selectedDate)) return selectedDate;
    return days[0]?.date ?? "";
}

/** 切年时清理失效的聚焦日与筛选日，防止旧日筛选继续过滤新一年的完成列表。 */
export function sanitizeHeatmapSelection(
    days: readonly { date: string }[],
    focusDate: string,
    selectedDate: string,
): { focusDate: string; selectedDate: string } {
    const exists = (date: string) => Boolean(date) && days.some((day) => day.date === date);
    return {
        focusDate: exists(focusDate) ? focusDate : "",
        selectedDate: exists(selectedDate) ? selectedDate : "",
    };
}

/**
 * 热力图的显式周列数：闰年 1/1 周日时 6 个占位 + 366 天 = 372 > 371，需要第 54 列，
 * 否则会落到隐式列；每列 7 天。
 */
export function heatmapColumnCount(padding: number, dayCount: number): number {
    return Math.max(1, Math.ceil((Math.max(0, padding) + Math.max(0, dayCount)) / 7));
}
