/**
 * 轻量虚拟列表原语（T-P1-11 A）：固定行高 + 可选实测行高，二分定位可见窗口。
 * - 纯 TS / 零依赖 / 零 DOM / 零 CSS，桌面与移动、goja 双模兼容；
 * - 前缀和缓存：itemCount / rowHeight / 实测高度变化时才 O(n) 重建，滚动仅 O(log n)；
 * - 调用方只渲染 [range.start, range.end)，用 range.offsetTop 作为上垫片、paddingBottom 作为下垫片；
 * - 不读写思源数据、不改变宿主样式，键盘 focus/ensureVisible 由纯函数给出目标 scrollTop。
 */

export interface VirtualMeasuredHeights {
    [index: number]: number;
}

export type VirtualMeasureMap = ReadonlyMap<number, number> | VirtualMeasuredHeights;

export interface VirtualListOptions {
    itemCount: number;
    viewportHeight: number;
    rowHeight: number;
    scrollTop?: number;
    overscan?: number;
    measuredHeights?: VirtualMeasureMap;
}

export interface VirtualRange {
    start: number;
    end: number;
    visibleStart: number;
    visibleEnd: number;
    offsetTop: number;
    totalHeight: number;
    paddingBottom: number;
    itemCount: number;
}

const MIN_ROW_HEIGHT = 8;
const MAX_ROW_HEIGHT = 4096;
const DEFAULT_OVERSCAN = 4;
const MAX_OVERSCAN = 20;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(n)));
}

function clampPositive(value: unknown, fallback: number): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Math.min(1e9, Math.max(0, n));
}

function measuredHeightOf(source: VirtualMeasureMap | undefined, index: number, fallback: number): number {
    if (!source) return fallback;
    const raw = source instanceof Map ? source.get(index) : (source as VirtualMeasuredHeights)[index];
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, Math.round(n)));
}

/** 构建长度 itemCount+1 的累积偏移数组；下标 i 对应第 i 行顶部，末尾即总高度。 */
export function buildVirtualOffsets(
    itemCount: number,
    rowHeight: number,
    measuredHeights?: VirtualMeasureMap,
): number[] {
    const count = clampInt(itemCount, 0, 200000, 0);
    const base = clampInt(rowHeight, MIN_ROW_HEIGHT, MAX_ROW_HEIGHT, 48);
    const offsets: number[] = new Array(count + 1);
    offsets[0] = 0;
    for (let i = 0; i < count; i += 1) {
        offsets[i + 1] = offsets[i]! + measuredHeightOf(measuredHeights, i, base);
    }
    return offsets;
}

/** 二分查找 scrollTop 所在的可见行下标（首个 offset[i+1] > scrollTop）。 */
export function findVirtualStart(offsets: readonly number[], scrollTop: number): number {
    const last = offsets.length - 1;
    if (last <= 0 || scrollTop <= 0) return 0;
    if (scrollTop >= offsets[last]!) return Math.max(0, last - 1);
    let lo = 0;
    let hi = last;
    while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (offsets[mid]! <= scrollTop) lo = mid;
        else hi = mid;
    }
    return Math.min(lo, Math.max(0, last - 1));
}

export function computeVirtualRange(options: VirtualListOptions, offsets?: readonly number[]): VirtualRange {
    const count = clampInt(options.itemCount, 0, 200000, 0);
    const rowHeight = clampInt(options.rowHeight, MIN_ROW_HEIGHT, MAX_ROW_HEIGHT, 48);
    const viewportHeight = clampPositive(options.viewportHeight, 0);
    const scrollTop = clampPositive(options.scrollTop, 0);
    const overscan = clampInt(options.overscan, 0, MAX_OVERSCAN, DEFAULT_OVERSCAN);
    const offsetsBuilt = offsets || buildVirtualOffsets(count, rowHeight, options.measuredHeights);
    const totalHeight = offsetsBuilt.length > 0 ? offsetsBuilt[offsetsBuilt.length - 1]! : 0;
    if (count === 0 || viewportHeight <= 0) {
        return { start: 0, end: 0, visibleStart: 0, visibleEnd: 0, offsetTop: 0, totalHeight, paddingBottom: 0, itemCount: count };
    }
    const visibleStart = findVirtualStart(offsetsBuilt, scrollTop);
    let visibleEnd = visibleStart;
    const bottom = scrollTop + viewportHeight;
    while (visibleEnd < count && offsetsBuilt[visibleEnd]! < bottom) visibleEnd += 1;
    visibleEnd = Math.min(count, Math.max(visibleStart + 1, visibleEnd));
    const start = Math.max(0, visibleStart - overscan);
    const end = Math.min(count, visibleEnd + overscan);
    return {
        start,
        end,
        visibleStart,
        visibleEnd,
        offsetTop: offsetsBuilt[start]!,
        totalHeight,
        paddingBottom: Math.max(0, totalHeight - offsetsBuilt[end]!),
        itemCount: count,
    };
}

/** 截取调用方需要渲染的切片（返回原始索引范围，避免复制大数组）。 */
export function sliceVirtualRange<T>(items: readonly T[], range: VirtualRange): { start: number; end: number; items: T[] } {
    const start = Math.max(0, Math.min(items.length, range.start));
    const end = Math.max(start, Math.min(items.length, range.end));
    return { start, end, items: items.slice(start, end) };
}

export interface VirtualListState {
    readonly itemCount: number;
    readonly rowHeight: number;
    readonly viewportHeight: number;
    readonly scrollTop: number;
    readonly totalHeight: number;
    range(): VirtualRange;
    setItemCount(count: number): void;
    setViewportHeight(height: number): void;
    setRowHeight(height: number): void;
    setScrollTop(scrollTop: number): void;
    measureItem(index: number, height: number): boolean;
    clearMeasurements(): void;
    ensureVisible(index: number, align?: "nearest" | "start" | "end"): number;
    /** 命中缓存才重建前缀和；滚动过程不会触发 O(n) 重算。 */
    offsets(): readonly number[];
}

export function createVirtualListState(options: VirtualListOptions): VirtualListState {
    let itemCount = clampInt(options.itemCount, 0, 200000, 0);
    let rowHeight = clampInt(options.rowHeight, MIN_ROW_HEIGHT, MAX_ROW_HEIGHT, 48);
    let viewportHeight = clampPositive(options.viewportHeight, 0);
    let scrollTop = clampPositive(options.scrollTop, 0);
    const overscan = clampInt(options.overscan, 0, MAX_OVERSCAN, DEFAULT_OVERSCAN);
    const measured = new Map<number, number>();
    if (options.measuredHeights) {
        if (options.measuredHeights instanceof Map) {
            for (const [k, v] of options.measuredHeights.entries()) {
                if (Number.isInteger(k) && k >= 0 && k < itemCount) {
                    const n = Number(v);
                    if (Number.isFinite(n) && n > 0) measured.set(k, Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, Math.round(n))));
                }
            }
        } else {
            for (const key of Object.keys(options.measuredHeights)) {
                const idx = Number(key);
                if (Number.isInteger(idx) && idx >= 0 && idx < itemCount) {
                    const n = Number((options.measuredHeights as VirtualMeasuredHeights)[idx]);
                    if (Number.isFinite(n) && n > 0) measured.set(idx, Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, Math.round(n))));
                }
            }
        }
    }
    let cachedOffsets: number[] | null = null;
    const invalidate = (): void => { cachedOffsets = null; };
    const offsets = (): readonly number[] => (cachedOffsets ||= buildVirtualOffsets(itemCount, rowHeight, measured));
    const range = (): VirtualRange => computeVirtualRange({ itemCount, rowHeight, viewportHeight, scrollTop, overscan, measuredHeights: measured }, offsets());
    const maxScroll = (): number => Math.max(0, (offsets()[offsets().length - 1] ?? 0) - viewportHeight);
    const clampScroll = (value: number): number => Math.min(maxScroll(), Math.max(0, clampPositive(value, 0)));
    return {
        get itemCount() { return itemCount; },
        get rowHeight() { return rowHeight; },
        get viewportHeight() { return viewportHeight; },
        get scrollTop() { return scrollTop; },
        get totalHeight() { return offsets()[offsets().length - 1] ?? 0; },
        range,
        setItemCount(count) {
            const next = clampInt(count, 0, 200000, 0);
            if (next === itemCount) return;
            itemCount = next;
            for (const key of measured.keys()) if (key >= next) measured.delete(key);
            scrollTop = clampScroll(scrollTop);
            invalidate();
        },
        setViewportHeight(height) {
            const next = clampPositive(height, 0);
            if (next === viewportHeight) return;
            viewportHeight = next;
            scrollTop = clampScroll(scrollTop);
        },
        setRowHeight(height) {
            const next = clampInt(height, MIN_ROW_HEIGHT, MAX_ROW_HEIGHT, 48);
            if (next === rowHeight) return;
            rowHeight = next;
            invalidate();
        },
        setScrollTop(value) { scrollTop = clampScroll(value); },
        measureItem(index, height) {
            if (!Number.isInteger(index) || index < 0 || index >= itemCount) return false;
            const n = Number(height);
            if (!Number.isFinite(n) || n <= 0) return false;
            const next = Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, Math.round(n)));
            if (measured.get(index) === next) return false;
            measured.set(index, next);
            invalidate();
            return true;
        },
        clearMeasurements() { if (measured.size > 0) { measured.clear(); invalidate(); } },
        ensureVisible(index, align = "nearest") {
            if (!Number.isInteger(index) || index < 0 || index >= itemCount) return scrollTop;
            const off = offsets();
            const top = off[index]!;
            const bottom = off[index + 1]!;
            let target = scrollTop;
            if (align === "start" || top < scrollTop) target = top;
            else if (align === "end" || bottom > scrollTop + viewportHeight) target = bottom - viewportHeight;
            scrollTop = clampScroll(target);
            return scrollTop;
        },
        offsets,
    };
}
