<script lang="ts">
  import { isImeComposing } from "../libs/core/lv-ime";
    import type { Snippet } from "svelte";
    import { tick } from "svelte";
    import { lvSurfaceStack } from "../libs/notice";
    import { shouldRestorePopoverFocus } from "../domain/popover-focus";
    import "../styles/components/action-popover.scss";
    interface Props {
        label: string;
        children: Snippet;
        compact?: boolean;
        id?: string;
        open?: boolean;
        onOpenChange?: (open: boolean) => void;
        triggerClass?: string;
        bodyClass?: string;
        /** 菜单模式：role=menu，打开聚焦首项，支持上下/Home/End roving。表单型浮层保持 dialog。 */
        menu?: boolean;
    }
    let {
        label,
        children,
        compact = false,
        id: customId,
        open = $bindable(false),
        onOpenChange,
        triggerClass = "",
        bodyClass = "",
        menu = false,
    }: Props = $props();
    const generatedId = $props.id();
    const id = $derived(customId || generatedId);
    let root = $state<HTMLDivElement | null>(null);
    let trigger = $state<HTMLButtonElement | null>(null);
    let left = $state(8);
    let top = $state(8);
    let maxHeight = $state<number | null>(null);

    const MENU_ITEM_SELECTOR = [
        '[role="menuitem"]:not([aria-disabled="true"])',
        '[role="menuitemcheckbox"]:not([aria-disabled="true"])',
        '[role="menuitemradio"]:not([aria-disabled="true"])',
        ".glean-action-popover__item",
    ].join(",");
    const FOCUSABLE_SELECTOR = [
        "button:not([disabled]):not([aria-disabled='true'])",
        "a[href]",
        "input:not([disabled])",
        "select:not([disabled])",
        "textarea:not([disabled])",
        "[tabindex]:not([tabindex='-1'])",
    ].join(",");

    function getMenuItems(element: HTMLElement | null = root): HTMLElement[] {
        if (!element) return [];
        return Array.from(element.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR))
            .filter((item) => !item.hasAttribute("disabled") && item.getAttribute("aria-disabled") !== "true");
    }

    function getFocusableItems(element: HTMLElement | null = root): HTMLElement[] {
        if (!element) return [];
        return Array.from(element.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
            .filter((item) => !item.hasAttribute("disabled") && item.getAttribute("aria-disabled") !== "true");
    }

    function setRovingTabIndex(items: HTMLElement[], activeIndex: number): void {
        items.forEach((item, index) => {
            item.tabIndex = index === activeIndex ? 0 : -1;
        });
    }

    function focusInitialItem(): void {
        const element = root;
        if (!element) return;
        if (menu) {
            const items = getMenuItems(element);
            if (items.length > 0) {
                setRovingTabIndex(items, 0);
                items[0].focus({ preventScroll: true });
                return;
            }
        }
        const focusables = getFocusableItems(element);
        if (focusables.length > 0 && !element.contains(document.activeElement)) {
            focusables[0].focus({ preventScroll: true });
            return;
        }
        element.focus({ preventScroll: true });
    }

    function position(): void {
        if (!root || !trigger) return;
        const rect = trigger.getBoundingClientRect();
        const width = Math.min(288, window.innerWidth - 16);
        const spaceBelow = Math.max(120, window.innerHeight - rect.bottom - 12);
        const spaceAbove = Math.max(120, rect.top - 12);
        const naturalHeight = root.scrollHeight || root.getBoundingClientRect().height || 0;
        const placeBelow = spaceBelow >= spaceAbove || rect.bottom + Math.min(naturalHeight || 240, 280) + 8 <= window.innerHeight;
        const available = placeBelow ? spaceBelow : spaceAbove;
        maxHeight = Math.max(120, Math.min(available, window.innerHeight - 16));
        const renderedHeight = Math.min(naturalHeight, maxHeight);
        left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
        if (placeBelow) {
            top = Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - renderedHeight - 8));
        } else {
            top = Math.max(8, rect.top - renderedHeight - 4);
        }
    }

    function close(restore = false, options: { keepFocusForLayer?: boolean } = {}): void {
        const activeBefore = typeof document !== "undefined" ? document.activeElement : null;
        const wasInsideRoot = Boolean(root && activeBefore && root.contains(activeBefore));
        try {
            root?.hidePopover?.();
        } catch {
            // ignore when popover is already closed or unsupported
        }
        open = false;
        onOpenChange?.(false);
        const activeAfter = typeof document !== "undefined" ? document.activeElement : null;
        const restoreFocus = shouldRestorePopoverFocus({
            restoreRequested: restore,
            opensLayer: options.keepFocusForLayer === true,
            activeInsideRoot: wasInsideRoot || Boolean(root && activeAfter && root.contains(activeAfter)),
            activeIsBody: !activeAfter || activeAfter === document.body || activeAfter === document.documentElement,
            triggerConnected: Boolean(trigger && trigger.isConnected),
        });
        if (restoreFocus) trigger?.focus({ preventScroll: true });
    }

    $effect(() => {
        if (!root) return;
        if (open) {
            try {
                if (!root.matches(":popover-open")) {
                    root.showPopover?.();
                }
            } catch {
                // ignore when unsupported in test env
            }
            position();
            void tick().then(() => {
                if (open && root) {
                    position();
                    focusInitialItem();
                }
            });
        } else {
            try {
                if (root.matches(":popover-open")) {
                    root.hidePopover?.();
                }
            } catch {
                // ignore
            }
        }
    });

    $effect(() => {
        if (!open) return;
        return lvSurfaceStack.push({
            id: `popover_${id}`,
            type: "menu",
            dismiss: () => {
                close(true);
                return true;
            },
        });
    });

    $effect(() => {
        const element = root;
        const isMenu = menu;
        if (!element) return;
        const handleClick = (event: Event) => {
            const target = event.target instanceof Element ? event.target : null;
            const btn = target?.closest("button");
            if (btn && element.contains(btn) && !btn.closest(".glean-author-editor, [data-keep-popover-open]")) {
                const opensLayer = Boolean(btn.closest("[data-opens-layer]"));
                queueMicrotask(() => close(false, { keepFocusForLayer: opensLayer }));
            }
        };
        const onKey = (event: KeyboardEvent) => {
            if (!open) return;
            if (event.key === "Escape" && !event.defaultPrevented && !isImeComposing(event) && !event.repeat) {
                event.preventDefault();
                event.stopPropagation();
                close(true);
                return;
            }
            if (!isMenu || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isImeComposing(event)) return;
            const target = event.target instanceof Element ? event.target : null;
            if (target?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            const items = getMenuItems(element);
            if (items.length === 0) return;
            event.preventDefault();
            event.stopPropagation();
            const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            const current = active ? items.indexOf(active) : -1;
            let next = current;
            if (event.key === "ArrowDown") next = current < 0 ? 0 : (current + 1) % items.length;
            else if (event.key === "ArrowUp") next = current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length;
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = items.length - 1;
            const targetItem = items[next];
            if (targetItem) {
                setRovingTabIndex(items, next);
                targetItem.focus({ preventScroll: true });
            }
        };
        const onRootFocus = (event: FocusEvent) => {
            if (!isMenu || !(event.target instanceof HTMLElement)) return;
            const items = getMenuItems(element);
            const index = items.indexOf(event.target);
            if (index >= 0) setRovingTabIndex(items, index);
        };
        const onFocusIn = (event: FocusEvent) => {
            const target = event.target;
            if (!open || !(target instanceof Node) || element.contains(target) || target === trigger) return;
            close();
        };
        element.addEventListener("click", handleClick, true);
        element.addEventListener("keydown", onKey);
        element.addEventListener("focusin", onRootFocus);
        document.addEventListener("focusin", onFocusIn, true);
        return () => {
            element.removeEventListener("click", handleClick, true);
            element.removeEventListener("keydown", onKey);
            element.removeEventListener("focusin", onRootFocus);
            document.removeEventListener("focusin", onFocusIn, true);
        };
    });

    $effect(() => {
        if (!open || !root) return;
        const element = root;
        const onScroll = (event: Event) => { if (event.target instanceof Node && !element.contains(event.target)) close(); };
        const onBlur = () => close();
        const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => position()) : null;
        ro?.observe(element);
        document.addEventListener("scroll", onScroll, { capture: true, passive: true });
        window.addEventListener("resize", position);
        window.addEventListener("blur", onBlur);
        return () => {
            ro?.disconnect();
            document.removeEventListener("scroll", onScroll, true);
            window.removeEventListener("resize", position);
            window.removeEventListener("blur", onBlur);
        };
    });
</script>

<button type="button" class={`glean-btn glean-btn--ghost glean-action-popover__trigger ${triggerClass}`.trim()} class:glean-action-popover__trigger--compact={compact} bind:this={trigger} aria-label={label} aria-controls={id} aria-expanded={open} aria-haspopup={menu ? "menu" : "dialog"} popovertarget={id} onclick={(event) => { event.stopPropagation(); position(); }}>
    {#if compact}<span class="glean-action-popover__trigger-icon" aria-hidden="true">⋯</span><span class="glean-action-popover__trigger-label">{label}</span>{:else}{label}{/if}
</button>
<div {id} class={`glean-action-popover__body ${bodyClass}`.trim()} bind:this={root} popover="auto" role={menu ? "menu" : "dialog"} aria-label={label} aria-modal="false" tabindex="-1" style:left={`${left}px`} style:top={`${top}px`} style:max-height={maxHeight !== null ? `${maxHeight}px` : undefined} style:overflow-y={maxHeight !== null ? "auto" : undefined} ontoggle={(event) => { const next = event.newState === "open"; const changed = next !== open; open = next; if (next) position(); if (changed) onOpenChange?.(next); }}>
    {@render children()}
</div>
