import { isImeComposing } from "./core/lv-ime";
type FocusTarget = HTMLElement | SVGElement;

interface ModalScope {
    root: HTMLElement;
    focusInitial: () => void;
}

interface ModalFocusOptions {
    onClose: () => void;
    returnFocus?: FocusTarget | null;
}

const scopes: ModalScope[] = [];
interface EscapeScope { root: HTMLElement; handle: (event: KeyboardEvent) => boolean; }

/**
 * 懒加载 chunk（settings/import-dialog/…）会各自打包一份本模块；若注册表只存在模块作用域，
 * index 里的 libs/dialog 调 consumeModalEscape 时看不到 chunk 注册的处理器，
 * Esc 会先被 lvSurfaceStack 消费并把弹窗保持打开（confirm 条永远关不掉）。
 * 注册表挂在 globalThis 上，让 index 与所有 chunk 在模块求值时共享同一个数组。
 */
const escapeHandlers: EscapeScope[] = ((globalThis as { __lvGleanEsc?: EscapeScope[] }).__lvGleanEsc ??= []);

function dispatchEscape(event: KeyboardEvent, container?: HTMLElement): boolean {
    if (event.key !== "Escape" || event.defaultPrevented || isImeComposing(event) || event.repeat) return false;
    for (const scope of [...escapeHandlers].reverse()) {
        if (container && !container.contains(scope.root)) continue;
        const target = event.target as Node | null;
        if (!scope.root.contains(target) && !(container && (target === container || target === document.body))) continue;
        if (!visible(scope.root) || externalOverlay(scope.root)) continue;
        if (scope.root.querySelector(":popover-open")) return false;
        if (scope.handle(event)) return true;
    }
    return false;
}

export function installEscapeHandler(root: HTMLElement, handle: (event: KeyboardEvent) => boolean): () => void {
    const scope = { root, handle };
    const registry = escapeHandlers;
    registry.push(scope);
    const onKey = (event: KeyboardEvent) => {
        if (!dispatchEscape(event)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    };
    document.addEventListener("keydown", onKey, true);
    let disposed = false;
    return () => {
        if (disposed) return;
        disposed = true;
        document.removeEventListener("keydown", onKey, true);
        const position = registry.indexOf(scope);
        if (position >= 0) registry.splice(position, 1);
    };
}

function visible(element: FocusTarget): boolean {
    return element.isConnected && !element.closest("[hidden], [inert], [aria-hidden='true']") &&
        element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible";
}

function available(element: FocusTarget): boolean {
    return visible(element) && !element.matches(":disabled") && element.getAttribute("aria-disabled") !== "true";
}

function focusableElements(root: HTMLElement): FocusTarget[] {
    return Array.from(root.querySelectorAll<FocusTarget>(
        "a[href], button, input, select, textarea, summary, [tabindex], [contenteditable='true']"
    )).filter((element) => element.tabIndex >= 0 && available(element)).sort((first, second) =>
        (first.tabIndex > 0 ? first.tabIndex : Infinity) - (second.tabIndex > 0 ? second.tabIndex : Infinity)
    );
}

function externalOverlay(root: HTMLElement): boolean {
    const host = window.siyuan;
    const topDialog = host?.dialogs?.[host.dialogs.length - 1]?.element;
    if (topDialog?.isConnected && !topDialog.contains(root)) return true;
    const active = document.activeElement;
    const overlay = active?.closest("[role='dialog'], [role='menu'], [role='listbox']");
    if (overlay && !root.contains(overlay) && !overlay.contains(root)) return true;
    const menu = host?.menus?.menu?.element;
    return Boolean(menu && active && menu.contains(active) && visible(menu));
}

export function consumeModalEscape(container: HTMLElement): "consume" | "external" | false {
    if (!container.isConnected || !visible(container)) return false;
    if (externalOverlay(container)) return "external";
    const openPopover = container.querySelector<HTMLElement>(":popover-open");
    if (openPopover) {
        if (typeof (openPopover as HTMLElement & { hidePopover?: () => void }).hidePopover === "function") {
            try {
                (openPopover as HTMLElement & { hidePopover: () => void }).hidePopover();
            } catch { /* ignore */ }
        }
        return "consume";
    }
    const active = typeof document !== "undefined" ? document.activeElement : null;
    const isNode = typeof Node !== "undefined" ? active instanceof Node : Boolean(active);
    const target = isNode && active && container.contains(active as Node) ? active : container;
    let defaultPrevented = false;
    let stopped = false;
    const syntheticEvent = {
        key: "Escape",
        target,
        defaultPrevented: false,
        isComposing: false,
        keyCode: 27,
        repeat: false,
        preventDefault() {
            defaultPrevented = true;
            syntheticEvent.defaultPrevented = true;
        },
        stopPropagation() {
            stopped = true;
        },
        stopImmediatePropagation() {
            stopped = true;
        },
    };
    if (dispatchEscape(syntheticEvent as unknown as KeyboardEvent, container) || defaultPrevented || stopped) {
        return "consume";
    }
    if (container.querySelector("[aria-busy='true']")) {
        return "consume";
    }
    return false;
}

export function installModalFocus(root: HTMLElement, options: ModalFocusOptions): () => void {
    const activeElement = document.activeElement;
    const previousFocus = options.returnFocus === undefined
        ? activeElement instanceof HTMLElement || activeElement instanceof SVGElement ? activeElement : null
        : options.returnFocus;
    const previousTabIndex = root.getAttribute("tabindex");
    root.tabIndex = -1;
    let disposed = false;
    const scope: ModalScope = {
        root,
        focusInitial: () => {
            const first = focusableElements(root)[0];
            (first ?? root).focus({ preventScroll: true });
        },
    };
    const isActive = () => !disposed && scopes[scopes.length - 1] === scope && root.isConnected && !externalOverlay(root);
    const onKeyDown = (event: KeyboardEvent) => {
        if (!isActive() || event.defaultPrevented || isImeComposing(event)) return;
        if (event.key === "Escape") {
            if (event.repeat) return;
            if (root.querySelector(":popover-open")) return;
            if (dispatchEscape(event, root)) {
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
            if (root.querySelector("[aria-busy='true']")) {
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
            event.preventDefault();
            event.stopImmediatePropagation();
            options.onClose();
            return;
        }
        if (event.key !== "Tab") return;
        const elements = focusableElements(root);
        const active = document.activeElement;
        const current = elements.indexOf(active as FocusTarget);
        if (current < 0 || (event.shiftKey && current === 0) || (!event.shiftKey && current === elements.length - 1)) {
            event.preventDefault();
            event.stopImmediatePropagation();
            const target = event.shiftKey ? elements[elements.length - 1] : elements[0];
            (target ?? root).focus({ preventScroll: true });
        }
    };
    const onFocusIn = () => {
        if (isActive() && !root.contains(document.activeElement)) scope.focusInitial();
    };
    scopes.push(scope);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("focusin", onFocusIn, true);
    const focusTimer = window.setTimeout(() => {
        if (isActive()) scope.focusInitial();
    }, 0);

    return () => {
        if (disposed) return;
        const wasTop = scopes[scopes.length - 1] === scope;
        const active = document.activeElement;
        const shouldRestore = wasTop && (!active || active === document.body || !active.isConnected || root.contains(active));
        disposed = true;
        window.clearTimeout(focusTimer);
        document.removeEventListener("keydown", onKeyDown, true);
        document.removeEventListener("focusin", onFocusIn, true);
        scopes.splice(scopes.indexOf(scope), 1);
        if (previousTabIndex === null) root.removeAttribute("tabindex");
        else root.setAttribute("tabindex", previousTabIndex);
        if (!shouldRestore) return;
        const parent = scopes[scopes.length - 1];
        if (previousFocus && available(previousFocus) && (!parent || parent.root.contains(previousFocus))) {
            previousFocus.focus({ preventScroll: true });
        } else if (parent?.root.isConnected) {
            parent.focusInitial();
        }
    };
}
