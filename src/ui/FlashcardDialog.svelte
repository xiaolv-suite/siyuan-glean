<script lang="ts">
    import { onMount, untrack } from "svelte";
    import { showMessage } from "../libs/notice";
    import { t } from "../libs/i18n";
    import { installEscapeHandler } from "../libs/modal-focus";
    import { aiFailureKey } from "../libs/ai-feedback";
    import {
        FLASHCARD_AI_QUOTE_LIMIT, FLASHCARD_BACK_LIMIT, FLASHCARD_FRONT_LIMIT,
        canUseInPlaceFlashcard, hasCardedBlockAttrs, readInPlaceCardQuestion, validateFlashcard, validateInPlaceRiffTitle,
        type FlashcardMode, type FlashcardSource,
    } from "../domain/flashcard";
    import {
        cancelFlashcardSession, confirmFlashcard, confirmInPlaceFlashcard,
        createFlashcardSession, draftQuestionCard, listAvailableRiffDecks, questionCardEnabled,
    } from "../services/flashcard-service";
    import type { RiffDeck } from "../api/riff";
    import { markHighlightCarded } from "../services/clip-store";
    import { getBlockAttrs } from "../api/client";
    import type { GleanFacade } from "../types";
    import AiThinkingCard from "./AiThinkingCard.svelte";
    import DirtyCloseBar from "./DirtyCloseBar.svelte";
    import { createFlashcardCloseController } from "./flashcard-close-controller";

    interface Props { facade: GleanFacade; source: FlashcardSource; onClose?: () => void; registerCloseGuard?: (guard: () => boolean) => () => void }
    let { facade, source, onClose, registerCloseGuard }: Props = $props();
    let rootEl = $state<HTMLElement | null>(null);
    const session = createFlashcardSession(untrack(() => source));
    const initialFront = session.draft.front;
    const initialBack = session.draft.back;
    const i18n = $derived(facade.i18n);
    let front = $state(session.draft.front);
    let back = $state(session.draft.back);
    const isDirty = $derived(front !== initialFront || back !== initialBack);
    let settings = $state.raw(untrack(() => facade.settings));
    let busy = $state(false);
    let aiDrafting = $state(false);
    let aiAbort = $state.raw<AbortController | null>(null);
    let confirming = $state(false);
    let closeConfirmOpen = $state(false);
    let saveState = $state(session.state);
    let message = $state("");
    let cardId = $state("");
    let hostId = $state("");
    let disposed = false;
    const inPlaceSupported = $derived(canUseInPlaceFlashcard(source));
    let cardMode = $state<FlashcardMode>(untrack(() => canUseInPlaceFlashcard(source) ? "in-place" : "standalone"));
    let availableDecks = $state<RiffDeck[]>([]);
    let selectedDeckName = $state(untrack(() => (facade.settings?.integration?.flashcardDeck || "拾遗卡片").trim() || "拾遗卡片"));
    const locked = $derived(saveState !== "ready");
    const aiOn = $derived(questionCardEnabled(settings));
    const validation = $derived(
        cardMode === "in-place"
            ? validateInPlaceRiffTitle(front)
            : validateFlashcard({ front, back }),
    );
    const validationLimit = $derived(validation === "frontTooLong" ? FLASHCARD_FRONT_LIMIT : FLASHCARD_BACK_LIMIT);
    const channel = $derived(settings.ai.channel === "custom" ? settings.ai.customModel || t(i18n, "settings.channelCustom") : t(i18n, "settings.channelSiyuan"));

    onMount(() => {
        const refreshSettings = () => { settings = facade.settings; };
        document.addEventListener("glean:data-changed", refreshSettings);
        void listAvailableRiffDecks().then((decks) => {
            if (!disposed) availableDecks = decks;
        });
        if (source.blockId) {
            void getBlockAttrs(source.blockId).then((attrs) => {
                if (disposed || message) return;
                if (hasCardedBlockAttrs(attrs)) {
                    const existingTitle = readInPlaceCardQuestion(attrs);
                    message = existingTitle
                        ? t(i18n, "flashcard.alreadyCardedWithTitleHint", { question: existingTitle })
                        : t(i18n, "flashcard.alreadyCardedHint");
                }
            }).catch(() => undefined);
        }
        return () => {
            disposed = true;
            aiAbort?.abort();
            aiAbort = null;
            cancelFlashcardSession(session);
            document.removeEventListener("glean:data-changed", refreshSettings);
        };
    });

    function cancelQuestionDraft(): void {
        if (!aiDrafting) return;
        aiAbort?.abort();
        aiAbort = null;
        aiDrafting = false;
        busy = confirming;
        message = t(i18n, "flashcard.save.cancelled");
    }

    async function questionDraft(): Promise<void> {
        if (busy || locked) return;
        const controller = new AbortController();
        aiAbort = controller;
        aiDrafting = true;
        busy = true;
        message = "";
        try {
            const outcome = await draftQuestionCard(facade.pluginInstance, session, facade.settings, { signal: controller.signal });
            if (disposed || controller.signal.aborted) return;
            if (outcome.ok) {
                front = session.draft.front;
                back = session.draft.back;
                message = t(i18n, "flashcard.aiReady");
            } else {
                const reason = outcome.reason ?? "error";
                message = outcome.policyReason
                    || t(i18n, aiFailureKey(reason) ?? (reason === "sourceChanged" || reason === "readFailed" || reason === "cancelled" || reason === "busy" ? `flashcard.save.${reason}` : `flashcard.ai.${reason}`));
            }
        } finally {
            if (aiAbort === controller) aiAbort = null;
            if (!disposed) {
                aiDrafting = false;
                busy = confirming;
            }
        }
    }

    async function confirm(closeAfter = false): Promise<void> {
        if (busy || saveState === "saved" || saveState === "unknown" || (saveState === "ready" && validation)) return;
        busy = true;
        confirming = true;
        message = "";
        try {
            const outcome = cardMode === "in-place"
                ? await confirmInPlaceFlashcard(facade.pluginInstance, session, facade.settings, {
                    front,
                    deckName: selectedDeckName,
                    deckId: availableDecks.find((d) => d.name === selectedDeckName)?.id,
                })
                : await confirmFlashcard(facade.pluginInstance, session, facade.settings, { front, back });
            if (outcome.reason === "noBlockId") {
                cardMode = "standalone";
                message = t(i18n, "flashcard.save.noBlockId");
                return;
            }
            const result = outcome.ok
                ? t(i18n, cardMode === "in-place" ? "flashcard.inPlaceDone" : "flashcard.done")
                : t(i18n, `flashcard.save.${outcome.reason ?? "setupFailed"}`, { id: outcome.cardBlockId ?? outcome.hostDocId ?? "", name: outcome.notebookName ?? "" });
            if (outcome.ok) {
                if (source.blockId && cardMode !== "in-place") {
                    await markHighlightCarded(source.blockId).catch(() => undefined);
                }
                facade.notifyDataChanged();
            }
            if (disposed) {
                showMessage(outcome.ok ? t(i18n, "flashcard.backgroundSaved", { id: outcome.cardBlockId ?? "" }) : result, 10000);
                return;
            }
            saveState = session.state;
            cardId = outcome.cardBlockId ?? session.cardBlockId;
            hostId = outcome.hostDocId ?? session.hostDocId;
            message = result;
            if (closeAfter && outcome.ok) {
                closeConfirmOpen = false;
                onClose?.();
            }
        } finally {
            if (!disposed) {
                busy = false;
                confirming = false;
            }
        }
    }
    const closeController = createFlashcardCloseController({
        getState: () => ({ busy, confirming, closeConfirmOpen, isDirty, saveState, hasValidation: Boolean(validation) }),
        openDirtyBar: () => { closeConfirmOpen = true; },
        closeDirtyBar: () => { closeConfirmOpen = false; },
        close: () => onClose?.(),
        save: (closeAfter) => confirm(closeAfter),
    });

    function requestClose(): void {
        closeController.requestClose();
    }

    function keepEditing(): void {
        closeController.keepEditing();
    }

    function discardAndClose(): void {
        closeController.discardAndClose();
    }

    async function saveAndClose(): Promise<void> {
        await closeController.saveAndClose();
    }

    $effect(() => registerCloseGuard?.(closeController.guard));
    $effect(() => {
        if (!rootEl) return;
        return installEscapeHandler(rootEl, (event) => {
            if (aiDrafting) {
                event.preventDefault();
                event.stopPropagation();
                cancelQuestionDraft();
                return true;
            }
            if (busy) return true;
            event.preventDefault();
            event.stopPropagation();
            requestClose();
            return true;
        });
    });
</script>

<div class="glean-flashcard" bind:this={rootEl} aria-labelledby="glean-flashcard-title" aria-describedby="glean-flashcard-desc" aria-busy={busy}>
    <header class="glean-flashcard__head">
        <div>
            <h3 id="glean-flashcard-title">{t(i18n, "flashcard.confirm")}</h3>
            <p id="glean-flashcard-desc" class="glean-flashcard__hint">{cardMode === "in-place" ? t(i18n, "flashcard.inPlaceZeroPollutionHint") : t(i18n, "flashcard.previewHint")}</p>
        </div>
        <span class="glean-flashcard__mode">{cardMode === "in-place" ? "IN-PLACE" : "CARD"}</span>
    </header>
    <div class="glean-flashcard__mode-bar glean-flashcard__surface" role="group" aria-label={t(i18n, "flashcard.modeAria")}>
        <button
            type="button"
            class="glean-btn {cardMode === "in-place" ? "glean-btn--pri" : "glean-btn--ghost"}"
            disabled={busy || locked || !inPlaceSupported}
            onclick={() => { cardMode = "in-place"; }}
        >{t(i18n, "flashcard.mode.inPlace")}</button>
        <button
            type="button"
            class="glean-btn {cardMode === "standalone" ? "glean-btn--pri" : "glean-btn--ghost"}"
            disabled={busy || locked}
            onclick={() => { cardMode = "standalone"; }}
        >{t(i18n, "flashcard.mode.standalone")}</button>
    </div>
    {#if !inPlaceSupported}
        <p class="glean-flashcard__hint">{t(i18n, "flashcard.inPlaceNoBlockHint")}</p>
    {/if}
    {#if cardMode === "in-place"}
        <label class="glean-flashcard__deck-row glean-flashcard__surface">
            <span>{t(i18n, "flashcard.inPlaceDeckLabel")}</span>
            {#if availableDecks.length > 0}
                <select class="b3-select" bind:value={selectedDeckName} disabled={busy || locked}>
                    {#if !availableDecks.some((d) => d.name === selectedDeckName)}
                        <option value={selectedDeckName}>{selectedDeckName}</option>
                    {/if}
                    {#each availableDecks as deck (deck.id)}
                        <option value={deck.name}>{deck.name}</option>
                    {/each}
                </select>
            {:else}
                <input class="b3-text-field" type="text" maxlength="60" bind:value={selectedDeckName} disabled={busy || locked} />
            {/if}
        </label>
    {/if}
    <div class="glean-flashcard__source glean-flashcard__surface">
        <span>{t(i18n, "flashcard.source")}: {source.title || source.docId || t(i18n, "flashcard.sourceUnknown")}</span>
        {#if source.docId}
            <button class="glean-btn glean-btn--ghost" onclick={() => { onClose?.(); facade.openReadingDocument(source.docId!); }}>{t(i18n, "flashcard.source")}</button>
        {/if}
    </div>
    <details class="glean-flashcard__quote glean-flashcard__surface" open={cardMode === "in-place"}>
        <summary>{t(i18n, "flashcard.quote")}</summary>
        <pre>{source.quote}</pre>
    </details>
    <div class="glean-flashcard__sides" class:glean-flashcard__sides--single={cardMode === "in-place"}>
        <label>
            <span>{cardMode === "in-place" ? t(i18n, "flashcard.inPlaceQuestionLabel") : t(i18n, "flashcard.front")} ({[...front].length}/{FLASHCARD_FRONT_LIMIT})</span>
            <textarea class="b3-text-field" bind:value={front} disabled={busy || locked} rows={cardMode === "in-place" ? 4 : 7} aria-invalid={validation === "emptyFront" || validation === "frontTooLong"} aria-describedby={validation && !locked ? "glean-flashcard-error" : undefined} onkeydown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); void confirm(); } }}></textarea>
        </label>
        {#if cardMode === "standalone"}
            <label>
                <span>{t(i18n, "flashcard.back")} ({[...back].length}/{FLASHCARD_BACK_LIMIT})</span>
                <textarea class="b3-text-field" bind:value={back} disabled={busy || locked} rows="10" aria-invalid={validation === "emptyBack" || validation === "backTooLong"} aria-describedby={validation && !locked ? "glean-flashcard-error" : undefined} onkeydown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); void confirm(); } }}></textarea>
            </label>
        {/if}
    </div>
    {#if validation && !locked}
        <p id="glean-flashcard-error" class="glean-flashcard__error" role="alert">{t(i18n, `flashcard.validation.${validation}`, { n: validationLimit })}</p>
    {/if}
    <p class="glean-flashcard__hint">
        {aiOn ? t(i18n, "flashcard.aiPrivacy", { n: FLASHCARD_AI_QUOTE_LIMIT, channel }) : t(i18n, "flashcard.aiOff")}
    </p>
    {#if aiDrafting}
        <AiThinkingCard
            scenario="question-gen"
            title={t(i18n, "flashcard.aiDraft")}
            compact
            signal={aiAbort?.signal}
            onCancel={cancelQuestionDraft}
        />
    {:else}
        <div class="glean-flashcard__status {confirming || busy ? "glean-flashcard__status--busy" : message ? "glean-flashcard__status--message" : ""}" role="status" aria-live="polite" aria-atomic="true">{confirming ? t(i18n, "flashcard.saving") : busy ? t(i18n, "panel.loading") : message}</div>
    {/if}
    {#if closeConfirmOpen}
        <DirtyCloseBar
            {i18n}
            busy={busy}
            saving={confirming}
            onSaveClose={() => void saveAndClose()}
            onDiscard={discardAndClose}
            onKeep={keepEditing}
        />
    {/if}
    <div class="glean-flashcard__actions glean-flashcard__actions--footer">
        {#if aiOn}
            <button class="glean-btn glean-btn--ghost" disabled={busy || locked} onclick={() => void questionDraft()}>{t(i18n, "flashcard.aiDraft")}</button>
        {:else if !locked}
            <button class="glean-btn glean-btn--ghost" disabled={busy} onclick={() => facade.openSettings()}>{t(i18n, "panel.settings")}</button>
        {/if}
        {#if saveState === "ready" || saveState === "inserted"}
            <button class="glean-btn glean-btn--pri" disabled={busy || (saveState === "ready" && !!validation)} onclick={() => void confirm()}>{t(i18n, saveState === "inserted" ? "flashcard.retryRegister" : "flashcard.confirm")}</button>
        {/if}
        {#if cardId || hostId}
            <button class="glean-btn glean-btn--ghost" onclick={() => { onClose?.(); facade.openReadingDocument(hostId || cardId, hostId && cardId && cardId !== hostId ? cardId : undefined); }}>{t(i18n, "flashcard.openCard")}</button>
        {/if}
        <button class="glean-btn glean-btn--ghost" onclick={requestClose}>{t(i18n, saveState === "ready" && !confirming ? "action.cancel" : "action.close")}</button>
    </div>
</div>

<style>
    .glean-flashcard {
        display: flex;
        flex-direction: column;
        gap: var(--glean-space-3);
        width: 100%;
        min-width: 0;
        padding: var(--glean-space-5);
        box-sizing: border-box;
        overflow: auto;
        color: var(--glean-ink);
    }
    .glean-flashcard__head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--glean-space-3); padding: var(--glean-space-3) var(--glean-space-4); border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-lg, 12px); background: var(--glean-card-surface); box-shadow: var(--glean-shadow-card); }
    .glean-flashcard__head h3 { margin: 0; font-size: var(--glean-text-xl); line-height: 1.35; }
    .glean-flashcard__head .glean-flashcard__hint { margin-top: var(--glean-space-1); }
    .glean-flashcard__mode { flex: 0 0 auto; padding: 4px 10px; border: 1px solid color-mix(in srgb, var(--glean-color-action) 24%, var(--glean-border-soft)); border-radius: var(--glean-radius-pill); color: var(--glean-color-action); background: var(--glean-primary-soft); font: 600 var(--glean-text-xs)/1.2 var(--b3-font-family); letter-spacing: .05em; }
    .glean-flashcard__hint { margin: 0; color: var(--glean-ink-2); font-size: var(--glean-text-sm); line-height: 1.6; overflow-wrap: anywhere; }
    .glean-flashcard__source, .glean-flashcard__actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--glean-space-2); overflow-wrap: anywhere; }
    .glean-flashcard__actions--footer { position: sticky; bottom: calc(-1 * var(--glean-space-5)); z-index: 2; margin-top: auto; padding-top: var(--glean-space-3); padding-bottom: var(--glean-space-2); background: var(--glean-app-background); border-top: 1px solid var(--glean-border-soft); }
    .glean-flashcard__source {
        justify-content: space-between;
        min-height: 36px;
        padding: var(--glean-space-2) var(--glean-space-3);
        border: 1px solid var(--glean-border-soft);
        border-radius: var(--glean-radius-lg, 16px);
        background: var(--glean-section-surface);
        font-size: var(--glean-text-sm);
    }
    .glean-flashcard__source > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .glean-flashcard__quote { margin: 0; padding: var(--glean-space-2) var(--glean-space-3); border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-lg, 16px); background: var(--glean-inset-surface); }
    .glean-flashcard__quote summary { min-height: 32px; display: flex; align-items: center; cursor: pointer; color: var(--glean-ink-2); font-size: var(--glean-text-sm); font-weight: 650; }
    .glean-flashcard__quote pre { margin: var(--glean-space-2) 0 0; padding-top: var(--glean-space-2); border-top: 1px solid var(--glean-border-soft); white-space: pre-wrap; overflow-wrap: break-word; max-height: 160px; overflow: auto; font: inherit; font-size: var(--glean-text-sm); line-height: 1.65; }
    .glean-flashcard__sides { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--glean-space-3); }
    .glean-flashcard__sides--single { grid-template-columns: minmax(0, 1fr); }
    .glean-flashcard__mode-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--glean-space-2); padding: var(--glean-space-2); border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-lg, 14px); background: var(--glean-section-surface); }
    .glean-flashcard__deck-row { display: flex; align-items: center; justify-content: space-between; gap: var(--glean-space-3); padding: var(--glean-space-2) var(--glean-space-3); border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-lg, 14px); background: var(--glean-section-surface); font-size: var(--glean-text-sm); font-weight: 600; color: var(--glean-ink-2); }
    .glean-flashcard__deck-row select, .glean-flashcard__deck-row input { max-width: 240px; min-width: 120px; }
    .glean-flashcard__sides label { display: flex; flex-direction: column; gap: var(--glean-space-2); min-width: 0; color: var(--glean-ink-2); font-size: var(--glean-text-sm); font-weight: 650; }
    .glean-flashcard__sides label span { font-variant-numeric: tabular-nums; }
    .glean-flashcard__sides textarea { width: 100%; min-height: 180px; box-sizing: border-box; resize: vertical; border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-md); padding: var(--glean-space-2-5); background: var(--glean-inset-surface); line-height: 1.65; }
    .glean-flashcard__sides textarea:focus { border-color: color-mix(in srgb, var(--glean-color-action) 55%, var(--glean-border-soft)); box-shadow: 0 0 0 3px var(--glean-primary-soft); }
    .glean-flashcard__error { margin: 0; border: 1px solid color-mix(in srgb, var(--glean-danger) 35%, var(--glean-border-soft)); color: var(--glean-danger); border-radius: var(--glean-radius-pill); background: var(--glean-error-surface); padding: var(--glean-space-2) var(--glean-space-3); overflow-wrap: anywhere; font-size: var(--glean-text-sm); font-variant-numeric: tabular-nums; }
    .glean-flashcard__status { min-height: 28px; display: flex; align-items: center; padding: 4px var(--glean-space-2); border-radius: var(--glean-radius-pill); color: var(--glean-ink-2); background: var(--glean-status-surface); overflow-wrap: anywhere; font-size: var(--glean-text-xs); }
    .glean-flashcard__status--busy { color: var(--glean-color-action); background: var(--glean-primary-soft); }
    .glean-flashcard__status--message { border: 1px solid var(--glean-border-soft); }
    .glean-flashcard__actions { padding-top: var(--glean-space-2); border-top: 1px solid var(--glean-border-soft); }
    .glean-flashcard__actions .glean-btn { border-radius: var(--glean-radius-pill); padding: var(--glean-space-1-5) var(--glean-space-3-5); }
    .glean-flashcard button:focus-visible, .glean-flashcard textarea:focus-visible, .glean-flashcard summary:focus-visible { outline: 2px solid var(--glean-color-action); outline-offset: 2px; }
    @media (forced-colors: active) {
        .glean-flashcard__mode { border: 1px solid Highlight; color: Highlight; }
        .glean-flashcard__error { border: 1px solid LinkText; color: LinkText; }
        .glean-flashcard__sides textarea { border: 1px solid CanvasText; }
    }
    @media (prefers-reduced-motion: reduce) {
        .glean-flashcard__actions .glean-btn,
        .glean-flashcard__source .glean-btn { transition: var(--glean-motion-none) !important; transform: none !important; }
    }
    @media (max-width: 600px) {
        .glean-flashcard__sides { grid-template-columns: minmax(0, 1fr); }
        .glean-flashcard__actions :global(button),
        .glean-flashcard__actions .glean-btn,
        .glean-flashcard__source .glean-btn,
        .glean-flashcard__quote summary { min-height: 44px; }
        .glean-flashcard { padding: var(--glean-space-4) var(--glean-space-3) calc(var(--glean-space-5) + env(safe-area-inset-bottom, 0px)); }
        .glean-flashcard__source { align-items: flex-start; flex-direction: column; }
        .glean-flashcard__source > span { white-space: normal; }
    }
    @media (max-width: 600px) and (max-height: 500px) {
        .glean-flashcard__actions--footer { position: static; }
        .glean-flashcard__sides textarea { min-height: 110px; }
    }
    :global([data-glean-keyboard-open="true"]) .glean-flashcard__actions--footer {
        position: static;
    }
    :global([data-glean-keyboard-open="true"]) .glean-flashcard__sides textarea {
        min-height: 110px;
    }
    @media (max-width: 360px) {
        .glean-flashcard__actions .glean-btn { width: 100%; justify-content: center; }
    }
</style>
