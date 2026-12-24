/**
 * 浮层关闭后的焦点归还判定。
 * - 显式要求归还（Esc / 外部栈 dismiss）或关闭前焦点仍在浮层内 → 归还触发器；
 * - 隐藏后落回 body/无焦点（例如鼠标点击后浏览器把焦点丢给 body）→ 归还触发器；
 * - 动作本身打开新弹层（对话框/二级浮层）或焦点已由新层接管 → 不抢焦点。
 */
export interface PopoverCloseFocusState {
    restoreRequested: boolean;
    opensLayer: boolean;
    activeInsideRoot: boolean;
    activeIsBody: boolean;
    triggerConnected: boolean;
}

export function shouldRestorePopoverFocus(state: PopoverCloseFocusState): boolean {
    if (!state.triggerConnected || state.opensLayer) return false;
    return state.restoreRequested || state.activeInsideRoot || state.activeIsBody;
}
