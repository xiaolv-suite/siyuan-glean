/**
 * 移动端 / 粗指针自动聚焦守卫（M-Glean）：
 * 弹窗、面板打开或异步数据回填后自动 focus 输入框会在手机上弹出软键盘遮挡页面；
 * 桌面端保持原有自动聚焦行为，显式点击输入框仍可正常聚焦。
 */
export function shouldAutoFocusOnOpen(): boolean {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
    try {
        if (window.matchMedia("(pointer: coarse)").matches) return false;
        if (window.matchMedia("(max-width: 680px)").matches) return false;
    } catch {
        /* matchMedia 不可用时按桌面处理，保持原有自动聚焦 */
    }
    return true;
}
