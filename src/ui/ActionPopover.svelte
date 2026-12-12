<script lang="ts">
    import type { Snippet } from "svelte";
    import { lvSurfaceStack } from "../libs/notice";
    interface Props {
        label: string;
        children: Snippet;
        compact?: boolean;
        id?: string;
        open?: boolean;
        onOpenChange?: (open: boolean) => void;
        triggerClass?: string;
        bodyClass?: string;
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
    }: Props = $props();
    const generatedId = $props.id();
    const id = $derived(customId || generatedId);
    let root = $state<HTMLDivElement | null>(null);
    let trigger = $state<HTMLButtonElement | null>(null);
    let left = $state(8);
    let top = $state(8);
    let maxHeight = $state<number | null>(null);

    function position(): void {
        if (!root || !trigger) return;
        const rect = trigger.getBoundingClientRect();
        const width = Math.min(280, window.innerWidth - 16);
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

    function close(restore = false): void {
        try {
            root?.hidePopover?.();
        } catch {
            // ignore when popover is already closed or unsupported
        }
        open = false;
        onOpenChange?.(false);
        if (restore) trigger?.focus({ preventScroll: true });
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
        if (!element) return;
        const handleClick = (event: Event) => {
            const target = event.target instanceof Element ? event.target : null;
            const btn = target?.closest("button");
            if (btn && element.contains(btn) && !btn.closest(".glean-author-editor, [data-keep-popover-open]")) {
                queueMicrotask(() => close());
            }
        };
        const onKey = (event: KeyboardEvent) => {
            if (!open || event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) return;
            event.preventDefault();
            event.stopPropagation();
            close(true);
        };
        const onFocusIn = (event: FocusEvent) => {
            const target = event.target;
            if (!open || !(target instanceof Node) || element.contains(target) || target === trigger) return;
            close();
        };
        element.addEventListener("click", handleClick, true);
        element.addEventListener("keydown", onKey);
        document.addEventListener("focusin", onFocusIn, true);
        return () => {
            element.removeEventListener("click", handleClick, true);
            element.removeEventListener("keydown", onKey);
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

<button type="button" class={`glean-btn glean-btn--ghost glean-action-popover__trigger ${triggerClass}`.trim()} class:glean-action-popover__trigger--compact={compact} bind:this={trigger} aria-label={label} aria-controls={id} aria-expanded={open} aria-haspopup="dialog" popovertarget={id} onclick={(event) => { event.stopPropagation(); position(); }}>
    {#if compact}<span class="glean-action-popover__trigger-icon" aria-hidden="true">⋯</span><span class="glean-action-popover__trigger-label">{label}</span>{:else}{label}{/if}
</button>
<div {id} class={`glean-action-popover__body ${bodyClass}`.trim()} bind:this={root} popover="auto" role="dialog" aria-label={label} aria-modal="false" tabindex="-1" style:left={`${left}px`} style:top={`${top}px`} style:max-height={maxHeight !== null ? `${maxHeight}px` : undefined} style:overflow-y={maxHeight !== null ? "auto" : undefined} ontoggle={(event) => { const next = event.newState === "open"; const changed = next !== open; open = next; if (next) position(); if (changed) onOpenChange?.(next); }}>
    {@render children()}
</div>
