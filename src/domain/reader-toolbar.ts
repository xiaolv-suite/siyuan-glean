/** 阅读工具栏自动收放纯状态机：下滚隐藏、上滑/顶部/停止滚动恢复；reduced-motion/焦点/锚点由调用方禁用隐藏。 */

export const READER_TOOLBAR_HIDE_AFTER_DOWN_PX = 36;
export const READER_TOOLBAR_SHOW_AFTER_UP_PX = 12;
export const READER_TOOLBAR_TOP_SAFE_PX = 8;
export const READER_TOOLBAR_MIN_HIDE_TOP_PX = 72;
export const READER_TOOLBAR_IDLE_MS = 650;

export interface ReaderToolbarAutoHideState {
    lastScrollTop: number;
    downTravel: number;
    upTravel: number;
    hidden: boolean;
}

export interface ReaderToolbarScrollInput {
    state: ReaderToolbarAutoHideState;
    scrollTop: number;
    /** 仅阅读态且非 immersive/zen/search 等可自动收起；false 时强制显示并重置累计。 */
    canAutoHide: boolean;
    /** 焦点在工具栏内、浮层打开或悬停工具栏时保持显示，避免打扰键盘焦点与菜单操作。 */
    engaged: boolean;
    reducedMotion: boolean;
    /** 程序化锚点/断点恢复滚动期间抑制隐藏。 */
    suppress?: boolean;
}

export function createReaderToolbarAutoHideState(): ReaderToolbarAutoHideState {
    return { lastScrollTop: 0, downTravel: 0, upTravel: 0, hidden: false };
}

export function updateReaderToolbarAutoHide(input: ReaderToolbarScrollInput): ReaderToolbarAutoHideState {
    const rawTop = Number(input?.scrollTop);
    const top = Number.isFinite(rawTop) ? Math.max(0, rawTop) : 0;
    const state = input?.state ?? createReaderToolbarAutoHideState();
    if (!input?.canAutoHide || input.engaged || input.reducedMotion || input.suppress) {
        return { lastScrollTop: top, downTravel: 0, upTravel: 0, hidden: false };
    }
    const delta = top - state.lastScrollTop;
    let downTravel = state.downTravel;
    let upTravel = state.upTravel;
    if (delta > 0) {
        downTravel += delta;
        upTravel = 0;
    } else if (delta < 0) {
        upTravel += -delta;
        downTravel = 0;
    }
    let hidden = state.hidden;
    if (top <= READER_TOOLBAR_TOP_SAFE_PX) {
        hidden = false;
    } else if (upTravel >= READER_TOOLBAR_SHOW_AFTER_UP_PX) {
        hidden = false;
    } else if (downTravel >= READER_TOOLBAR_HIDE_AFTER_DOWN_PX && top >= READER_TOOLBAR_MIN_HIDE_TOP_PX) {
        hidden = true;
    }
    return { lastScrollTop: top, downTravel, upTravel, hidden };
}

/** 停止滚动/锚点跳转/焦点回到工具栏时立即恢复显示，不改变最后的滚动位置基准。 */
export function revealReaderToolbarAutoHide(state: ReaderToolbarAutoHideState): ReaderToolbarAutoHideState {
    return {
        lastScrollTop: state?.lastScrollTop ?? 0,
        downTravel: 0,
        upTravel: 0,
        hidden: false,
    };
}
