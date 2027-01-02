/** 读库大列表虚拟窗口（T-P1-11 B）：投影 lv-kit 原语，不依赖 DOM / CSS。 */
import { computeVirtualRange, createVirtualListState, type VirtualRange } from "../libs/core/lv-virtual-list";

export const LIBRARY_ROW_HEIGHT = 72;
export const LIBRARY_CARD_HEIGHT = 128;
export const LIBRARY_VIRTUAL_THRESHOLD = 200;

export interface LibraryVirtualOptions {
    total: number;
    viewportHeight: number;
    scrollTop?: number;
    rowHeight?: number;
    overscan?: number;
}

export function shouldVirtualizeLibrary(total: number): boolean {
    return Number.isFinite(total) && total >= LIBRARY_VIRTUAL_THRESHOLD;
}

export function libraryVirtualRange(options: LibraryVirtualOptions): VirtualRange {
    return computeVirtualRange({
        itemCount: options.total,
        viewportHeight: options.viewportHeight,
        rowHeight: options.rowHeight ?? LIBRARY_ROW_HEIGHT,
        scrollTop: options.scrollTop ?? 0,
        overscan: options.overscan ?? 6,
    });
}

export function ensureLibraryRowVisible(options: LibraryVirtualOptions & { index: number }): number {
    const state = createVirtualListState({
        itemCount: options.total,
        viewportHeight: options.viewportHeight,
        rowHeight: options.rowHeight ?? LIBRARY_ROW_HEIGHT,
        scrollTop: options.scrollTop ?? 0,
        overscan: options.overscan ?? 6,
    });
    return state.ensureVisible(options.index, "nearest");
}
