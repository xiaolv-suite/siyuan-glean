/**
 * 阅读列表返回定位（SY4）：打开详情前记住滚动位置/选中项，返回时恢复。
 * 模块级存储让移动端关闭再打开工作台后仍能回到原条目；筛选键不一致时只恢复选中项。
 */
import type { ClipStatus } from "./schema";
import type { LibrarySortDirection, LibrarySortKey, ReadingTimeTier } from "./library-view";

export interface LibraryReturnFilter {
    site: string;
    author: string;
    tag: string;
    aiTag: string;
    src: string;
    timeSource: string;
    contentType: string;
    readingTimeTier: ReadingTimeTier;
    favoriteOnly: boolean;
    keyword: string;
    sortBy: LibrarySortKey;
    direction: LibrarySortDirection;
    queue: ClipStatus;
    authorTimeline: boolean;
    layoutMode: "list" | "kanban";
    bucket: "triage" | "list" | "archived";
    listSub: "active" | "reading" | "later" | "done";
    archivedSub: "reference" | "archived";
}

export interface LibraryReturnState {
    scrollTop: number;
    selection: string[];
    filterKey: string;
    filter: LibraryReturnFilter;
    focusedId?: string;
    renderLimit?: number;
}

let saved: LibraryReturnState | null = null;

export function rememberLibraryReturn(state: LibraryReturnState | null): void {
    saved = state;
}

export function libraryReturnState(): LibraryReturnState | null {
    return saved;
}

export function clearLibraryReturn(): void {
    saved = null;
}
