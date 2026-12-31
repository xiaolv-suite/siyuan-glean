<script lang="ts">
  import { isImeComposing } from "../libs/core/lv-ime";
    import { onMount } from "svelte";
    import { t } from "../libs/i18n";
    import { installEscapeHandler } from "../libs/modal-focus";
    import {
        clearFlashcardRecovery, loadFlashcardRecovery, resumeFlashcardRecovery,
        type FlashcardRecoveryResult,
    } from "../services/flashcard-service";
    import type { FlashcardRecovery } from "../domain/flashcard-recovery";
    import type { GleanFacade } from "../types";

    interface Props { facade: GleanFacade }
    let { facade }: Props = $props();
    let rootEl = $state<HTMLElement | null>(null);
    const i18n = $derived(facade.i18n);
    let recovery = $state<FlashcardRecovery | null>(null);
    let panelState = $state<"loading" | "empty" | "ready" | "busy" | "missing" | "sourceChanged" | "needsConfirm" | "error">("loading");
    let message = $state("");

    async function refresh(): Promise<void> {
        panelState = "loading";
        message = "";
        try {
            recovery = await loadFlashcardRecovery(facade.pluginInstance);
            panelState = recovery ? "ready" : "empty";
        } catch {
            recovery = null;
            panelState = "error";
            message = t(i18n, "flashcard.recovery.readFailed");
        }
    }

    async function resume(): Promise<void> {
        if (panelState === "busy") return;
        panelState = "busy";
        message = "";
        try {
            const result: FlashcardRecoveryResult = await resumeFlashcardRecovery(facade.pluginInstance);
            if (result.ok) {
                recovery = null;
                panelState = "empty";
                message = t(i18n, "flashcard.recovery.done");
            } else {
                recovery = result.recovery ?? recovery;
                panelState = result.reason === "missing" || result.reason === "sourceChanged" || result.reason === "needsConfirm"
                    ? result.reason
                    : "ready";
                message = t(i18n, `flashcard.recovery.${result.reason ?? "registerFailed"}`);
            }
        } catch {
            panelState = "ready";
            message = t(i18n, "flashcard.recovery.readFailed");
        }
    }

    async function clearMissing(): Promise<void> {
        if (panelState === "busy") return;
        panelState = "busy";
        try {
            await clearFlashcardRecovery(facade.pluginInstance, true);
            recovery = null;
            panelState = "empty";
            message = t(i18n, "flashcard.recovery.cleared");
        } catch {
            panelState = "missing";
            message = t(i18n, "flashcard.recovery.clearFailed");
        }
    }

    onMount(() => { void refresh(); });

    function handleWindowKeydown(event: KeyboardEvent): void {
        if (isImeComposing(event)) return;
        if (event.key === "Escape" && panelState === "busy") {
            event.preventDefault();
            event.stopPropagation();
        }
    }
    $effect(() => {
        if (!rootEl) return;
        return installEscapeHandler(rootEl, (event) => {
            if (panelState !== "busy") return false;
            handleWindowKeydown(event);
            return true;
        });
    });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div class="glean-flashcard-recovery" bind:this={rootEl} role="region" aria-labelledby="glean-flashcard-recovery-title" aria-busy={panelState === "loading" || panelState === "busy"}>
    <div class="glean-set-row">
        <div id="glean-flashcard-recovery-title" class="glean-set-row__lb">
            {t(i18n, "flashcard.recovery.title")}
            <div class="glean-set-row__desc">{t(i18n, "flashcard.recovery.hint")}</div>
        </div>
        {#if panelState === "loading" || panelState === "busy"}
            <span class="glean-flashcard-recovery__message glean-flashcard-recovery__message--busy" role="status" aria-live="polite" aria-atomic="true"><span class="glean-flashcard-recovery__dot" aria-hidden="true"></span>{t(i18n, "panel.loading")}</span>
        {:else if panelState === "empty"}
            <span class="glean-flashcard-recovery__message">{message || t(i18n, "flashcard.recovery.empty")}</span>
        {:else if recovery}
            <div class="glean-flashcard-recovery__body">
                <span class="glean-flashcard-recovery__status glean-flashcard-recovery__status--{panelState}" role="status" aria-live="polite">
                    {#if panelState === "missing"}
                        {t(i18n, "flashcard.recovery.missing")}
                    {:else if panelState === "sourceChanged"}
                        {t(i18n, "flashcard.recovery.sourceChanged")}
                    {:else if panelState === "needsConfirm"}
                        {t(i18n, "flashcard.recovery.needsConfirm")}
                    {:else if recovery.mode === "in-place"}
                        {t(i18n, recovery.phase === "registered" ? "flashcard.recovery.inPlaceRegistered" : "flashcard.recovery.inPlaceReady")}
                    {:else if recovery.phase === "registered"}
                        {t(i18n, "flashcard.recovery.registered")}
                    {:else}
                        {t(i18n, "flashcard.recovery.ready")}
                    {/if}
                </span>
                <code class="glean-flashcard-recovery__id">{recovery.cardBlockId}</code>
                <div class="glean-flashcard-recovery__actions">
                    <button class="glean-btn glean-btn--pri" disabled={panelState === "missing" || panelState === "sourceChanged" || panelState === "needsConfirm"} onclick={() => void resume()}>
                        {t(i18n, recovery.phase === "registered" ? "flashcard.recovery.clean" : "flashcard.recovery.retry")}
                    </button>
                    <button class="glean-btn glean-btn--ghost" onclick={() => facade.openReadingDocument(recovery!.hostDocId)}>{t(i18n, recovery.mode === "in-place" ? "flashcard.recovery.openSource" : "flashcard.recovery.openHost")}</button>
                    {#if panelState === "missing" || panelState === "sourceChanged" || panelState === "needsConfirm"}
                        <button class="glean-btn glean-btn--ghost" onclick={() => void clearMissing()}>{t(i18n, "flashcard.recovery.clear")}</button>
                    {/if}
                </div>
                {#if message}<span class="glean-flashcard-recovery__message glean-flashcard-recovery__message--error" role="alert" aria-live="assertive">{message}</span>{/if}
            </div>
        {:else}
            <span class="glean-flashcard-recovery__message glean-flashcard-recovery__message--error" role="alert">{message}</span>
        {/if}
    </div>
</div>

<style>
    .glean-flashcard-recovery { min-width: 0; }
    .glean-flashcard-recovery .glean-set-row { border-color: var(--glean-border-soft); border-radius: var(--glean-radius-md); background: var(--glean-section-surface); }
    .glean-flashcard-recovery__body, .glean-flashcard-recovery__actions { display: flex; align-items: center; flex-wrap: wrap; gap: var(--glean-space-2); }
    .glean-flashcard-recovery__body { justify-content: flex-end; min-width: 0; }
    .glean-flashcard-recovery__status { display: inline-flex; align-items: center; padding: 4px 8px; border: 1px solid var(--glean-border-soft); border-radius: 999px; color: var(--glean-ink-2); background: var(--glean-inset-surface); font-size: var(--glean-text-xs); font-weight: 600; overflow-wrap: anywhere; }
    .glean-flashcard-recovery__status--ready, .glean-flashcard-recovery__status--registered { color: var(--glean-st-done-text); border-color: color-mix(in srgb, var(--glean-st-done) 28%, var(--glean-border-soft)); background: color-mix(in srgb, var(--glean-st-done) 8%, transparent); }
    .glean-flashcard-recovery__status--missing { color: var(--glean-st-inbox-text); background: color-mix(in srgb, var(--glean-st-inbox) 9%, transparent); }
    .glean-flashcard-recovery__id { max-width: min(100%, 240px); padding: 4px 10px; border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-pill); color: var(--glean-ink-2); background: var(--glean-inset-surface); font-size: var(--glean-text-xs); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .glean-flashcard-recovery__actions :global(button) { border-radius: var(--glean-radius-pill); }
    .glean-flashcard-recovery__message { color: var(--glean-ink-2); font-size: var(--glean-text-xs); line-height: 1.5; overflow-wrap: anywhere; }
    .glean-flashcard-recovery__message--busy { display: inline-flex; align-items: center; gap: var(--glean-space-2); color: var(--glean-color-action); }
    .glean-flashcard-recovery__message--error { color: var(--glean-danger); }
    .glean-flashcard-recovery__dot { width: 7px; height: 7px; flex: 0 0 7px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 12%, transparent); animation: glean-recovery-pulse 1.4s ease-in-out infinite; }
    .glean-flashcard-recovery :global(button):focus-visible { outline: 2px solid var(--glean-color-action); outline-offset: 2px; }
    @keyframes glean-recovery-pulse { 50% { opacity: .45; transform: scale(.82); } }
    @media (forced-colors: active) {
        .glean-flashcard-recovery__status { border: 1px solid Highlight; color: Highlight; }
        .glean-flashcard-recovery__id { border: 1px solid CanvasText; }
    }
    @media (prefers-reduced-motion: reduce) {
        .glean-flashcard-recovery__dot { animation: none !important; }
        .glean-flashcard-recovery__actions :global(button) { transition: var(--glean-motion-none) !important; transform: none !important; }
    }
    @media (max-width: 600px) {
        .glean-flashcard-recovery__body { justify-content: flex-start; }
        .glean-flashcard-recovery__actions { width: 100%; }
        .glean-flashcard-recovery__actions :global(button) { min-height: 44px; flex: 1 1 auto; }
    }
    @media (max-width: 360px) {
        .glean-flashcard-recovery__actions :global(button) { width: 100%; }
    }
</style>
