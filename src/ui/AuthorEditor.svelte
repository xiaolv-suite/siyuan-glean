<script lang="ts">
  import { isImeComposing } from "../libs/core/lv-ime";
    import { onMount, untrack, tick } from "svelte";
    import { showMessage } from "../libs/notice";
    import type { GleanFacade } from "../types";
    import { t } from "../libs/i18n";
    import { shouldAutoFocusOnOpen } from "../libs/mobile-focus-guard";
    import { aiFailureKey } from "../libs/ai-feedback";
    import { createLatestRequestGate } from "../libs/latest-request";
    import { AuthorEditError, readClipAuthor, saveClipAuthor, type AuthorEditSnapshot } from "../services/clip-store";
    import type { AuthorSuggestion } from "../domain/author";
    import { authorSuggestionEnabled, suggestClipAuthor } from "../services/author-service";
    import { activeAiSettings } from "../services/enrich-service";
    import { DEFAULT_SETTINGS, type GleanSettings } from "../services/settings";
    import { ensurePersonSafely, getBridgeSafely, searchPersonSafely, type ContactsPerson } from "../libs/ecosystem-bridge-kit";
    import { getGleanBridgeCallerProof } from "../services/bridge-caller-proof";
    import AiThinkingCard from "./AiThinkingCard.svelte";
    import DirtyCloseBar from "./DirtyCloseBar.svelte";

    interface Props { facade: GleanFacade; docId: string; onSaved?: () => void | Promise<void> }
    let { facade, docId, onSaved }: Props = $props();
    const i18n = $derived(facade.i18n);
    const hasContactsInstalled = $derived(typeof window !== "undefined" && Boolean(getBridgeSafely("contacts")));
    let contactPerson = $state<ContactsPerson | null>(null);
    let editing = $state(false);
    let busy = $state(false);
    let enrolling = $state(false);
    let draft = $state("");
    let snapshot = $state<AuthorEditSnapshot | null>(null);
    const isDirty = $derived(Boolean(editing && snapshot && draft !== snapshot.raw));
    let closeConfirmOpen = $state(false);
    let errorKey = $state("");
    let needsReload = $state(false);
    let settings = $state.raw<GleanSettings>(DEFAULT_SETTINGS);
    const aiOn = $derived(authorSuggestionEnabled(settings));
    let suggesting = $state(false);
    let suggestion = $state<AuthorSuggestion | null>(null);
    let suggestionMessage = $state("");
    let suggestionCustomMessage = $state("");
    let suggestionAdopted = $state(false);
    let suggestionDocId = "";
    let suggestionExpectedAuthor = "";
    let suggestionAbort = $state.raw<AbortController | null>(null);
    let input = $state<HTMLInputElement | null>(null);
    let trigger = $state<HTMLButtonElement | null>(null);
    let rootEl = $state<HTMLDivElement | null>(null);
    let mounted = false;

    $effect(() => {
        const el = rootEl;
        if (!el) return;
        el.addEventListener("keydown", handleWindowKeydown);
        return () => el.removeEventListener("keydown", handleWindowKeydown);
    });
    const requests = createLatestRequestGate();
    const suggestionRequests = createLatestRequestGate();

    onMount(() => {
        mounted = true;
        const refreshSettings = () => {
            settings = activeAiSettings(facade.pluginInstance, facade.settings);
            if (!authorSuggestionEnabled(settings)) clearSuggestion();
        };
        refreshSettings();
        document.addEventListener("glean:data-changed", refreshSettings);
        return () => {
            mounted = false;
            requests.invalidate();
            suggestionRequests.invalidate();
            document.removeEventListener("glean:data-changed", refreshSettings);
        };
    });

    $effect(() => {
        docId;
        untrack(() => {
            requests.invalidate();
            clearSuggestion();
            editing = false;
            busy = false;
            draft = "";
            snapshot = null;
            closeConfirmOpen = false;
            errorKey = "";
            needsReload = false;
        });
    });

    async function load(keepDraft = false): Promise<void> {
        if (busy) return;
        clearSuggestion();
        const id = docId;
        const isCurrent = requests.begin();
        busy = true;
        editing = true;
        snapshot = null;
        errorKey = "";
        try {
            const next = await readClipAuthor(id);
            if (!mounted || !isCurrent() || docId !== id) return;
            snapshot = next;
            if (!keepDraft) draft = next.raw;
            needsReload = false;
            busy = false;
            await tick();
            if (mounted && isCurrent() && docId === id && shouldAutoFocusOnOpen()) input?.focus();
        } catch {
            if (mounted && isCurrent() && docId === id) { errorKey = "author.loadFailed"; needsReload = true; }
        } finally {
            if (mounted && isCurrent() && docId === id) busy = false;
        }
    }

    function handleWindowKeydown(event: KeyboardEvent): void {
        if (event.repeat || isImeComposing(event)) return;
        if (event.key === "Escape" && editing && !busy) {
            event.preventDefault();
            event.stopPropagation();
            if (suggestion) {
                clearSuggestion();
            } else {
                requestClose();
            }
        }
    }

    function handleInputKeydown(event: KeyboardEvent): void {
        if (event.repeat || isImeComposing(event)) return;
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            void save();
        }
    }

    function close(): void {
        if (busy) return;
        requests.invalidate();
        clearSuggestion();
        closeConfirmOpen = false;
        editing = false;
        snapshot = null;
        draft = "";
        trigger?.focus();
    }

    function requestClose(): void {
        if (busy) return;
        if (closeConfirmOpen) { closeConfirmOpen = false; return; }
        if (isDirty) { closeConfirmOpen = true; return; }
        close();
    }

    function keepEditing(): void {
        closeConfirmOpen = false;
    }

    function discardAndClose(): void {
        closeConfirmOpen = false;
        close();
    }

    async function saveAndClose(): Promise<void> {
        if (busy) return;
        closeConfirmOpen = false;
        await save();
    }

    async function save(): Promise<void> {
        if (busy || !snapshot || needsReload) return;
        clearSuggestion();
        const id = docId;
        const expected = snapshot.raw;
        const text = draft;
        const refresh = onSaved;
        const isCurrent = requests.begin();
        busy = true;
        errorKey = "";
        try {
            const result = await saveClipAuthor(facade.pluginInstance, id, expected, text);
            facade.notifyDataChanged();
            if (!mounted || !isCurrent() || docId !== id) return;
            editing = false;
            closeConfirmOpen = false;
            draft = "";
            snapshot = null;
            showMessage(t(i18n, result.indexSyncFailed ? "msg.writeIndexPending" : "author.saved"), result.indexSyncFailed ? 4000 : 2500);
            trigger?.focus();
            await refresh?.();
        } catch (error) {
            if (!mounted || !isCurrent() || docId !== id) return;
            const reason = error instanceof AuthorEditError ? error.reason : "failed";
            errorKey = `author.${reason}`;
            needsReload = reason !== "invalid";
        } finally {
            if (mounted && isCurrent() && docId === id) busy = false;
        }
    }

    function clearSuggestion(): void {
        suggestionAbort?.abort();
        suggestionAbort = null;
        suggestionRequests.invalidate();
        suggesting = false;
        suggestion = null;
        suggestionMessage = "";
        suggestionCustomMessage = "";
        suggestionAdopted = false;
        suggestionDocId = "";
        suggestionExpectedAuthor = "";
    }

    async function suggest(): Promise<void> {
        if (busy || suggesting || !snapshot || needsReload) return;
        clearSuggestion();
        settings = activeAiSettings(facade.pluginInstance, facade.settings);
        if (!authorSuggestionEnabled(settings)) { suggestionMessage = "author.suggestion.off"; return; }
        const id = docId;
        const expectedAuthor = snapshot.raw;
        const isCurrent = suggestionRequests.begin();
        const active = () => mounted && editing && isCurrent() && docId === id;
        const controller = new AbortController();
        suggestionAbort = controller;
        suggesting = true;
        try {
            const outcome = await suggestClipAuthor(facade.pluginInstance, id, () => facade.settings, { expectedAuthor, isCurrent: active, signal: controller.signal });
            if (!active() || controller.signal.aborted) return;
            settings = activeAiSettings(facade.pluginInstance, facade.settings);
            if (!authorSuggestionEnabled(settings)) { clearSuggestion(); return; }
            if (outcome.ok) {
                suggestion = outcome.suggestion;
                suggestionDocId = id;
                suggestionExpectedAuthor = expectedAuthor;
            } else if (outcome.reason !== "cancelled") {
                suggestionCustomMessage = outcome.policyReason ?? "";
                suggestionMessage = outcome.policyReason ? "" : (aiFailureKey(outcome.reason) ?? `author.suggestion.${outcome.reason}`);
                if (outcome.reason === "changed") needsReload = true;
            }
        } catch {
            if (active() && !controller.signal.aborted) suggestionMessage = "author.suggestion.error";
        } finally {
            if (suggestionAbort === controller) suggestionAbort = null;
            if (active()) suggesting = false;
        }
    }

    function adoptSuggestion(): void {
        settings = activeAiSettings(facade.pluginInstance, facade.settings);
        if (!authorSuggestionEnabled(settings)) { clearSuggestion(); return; }
        if (!mounted || busy || suggesting || !editing || !snapshot || needsReload || !suggestion || suggestionDocId !== docId || suggestionExpectedAuthor !== snapshot.raw) return;
        draft = suggestion.author;
        suggestionAdopted = true;
        input?.focus();
    }

    $effect(() => {
        const raw = snapshot?.raw?.trim();
        const targetDocId = docId;
        let active = true;
        if (raw && hasContactsInstalled) {
            void searchPersonSafely(raw).then((p) => {
                if (active && mounted && docId === targetDocId && snapshot?.raw?.trim() === raw) {
                    contactPerson = p;
                }
            });
        } else {
            contactPerson = null;
        }
        return () => {
            active = false;
        };
    });

    function openContact(): void {
        if (!contactPerson?.docId) return;
        facade.openReadingDocument(contactPerson.docId);
        close();
    }

    async function enrollContact(): Promise<void> {
        const raw = snapshot?.raw;
        const targetDocId = docId;
        if (!raw || enrolling || busy) return;
        enrolling = true;
        try {
            const res = await ensurePersonSafely(raw, { docId: targetDocId, callerProof: getGleanBridgeCallerProof() });
            if (!mounted || docId !== targetDocId) return;
            if (res.ok && res.person) {
                contactPerson = res.person;
                showMessage(t(i18n, res.created ? "author.enrolledToContacts" : "author.linkedToContacts"), 2500);
            } else {
                showMessage(t(i18n, "msg.actionFailed"), 2500);
            }
        } finally {
            enrolling = false;
        }
    }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div class="glean-author-editor" bind:this={rootEl}>
    <button type="button" class="glean-btn glean-btn--ghost" bind:this={trigger} aria-expanded={editing} aria-controls={`glean-author-editor-form-${docId}`} disabled={busy} onclick={(event) => { event.stopPropagation(); if (editing) requestClose(); else void load(); }}>{t(i18n, "author.edit")}</button>
    {#if editing}
        <form id={`glean-author-editor-form-${docId}`} class="glean-author-editor__form" aria-busy={busy} onsubmit={(event) => { event.preventDefault(); void save(); }}>
            {#if busy}<p class="glean-author-editor__status glean-author-editor__status--busy" role="status" aria-live="polite"><span class="glean-author-editor__status-dot" aria-hidden="true"></span>{t(i18n, "panel.loading")}</p>{/if}
            <label for={`glean-author-editor-input-${docId}`}>{t(i18n, "author.label")}
                <input id={`glean-author-editor-input-${docId}`} class="b3-text-field" bind:this={input} bind:value={draft} disabled={busy} autocomplete="off" maxlength="120" onkeydown={handleInputKeydown} />
            </label>
            <p class="glean-author-editor__hint">{t(i18n, "author.hint")}</p>
            {#if snapshot}
                <div class="glean-author-editor__current" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
                    <div>
                        <span>{t(i18n, "author.current")}</span>
                        <strong>{snapshot.raw || t(i18n, "author.unknown")}</strong>
                    </div>
                    {#if hasContactsInstalled && snapshot.raw}
                        {#if contactPerson}
                            <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" title={t(i18n, "author.openInContacts")} onclick={openContact}>
                                <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanUser" /></svg>
                                <span>{t(i18n, "author.linkedContact")}</span>
                            </button>
                        {:else}
                            <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" disabled={busy || enrolling} aria-busy={enrolling} title={t(i18n, "author.enrollHint")} onclick={() => void enrollContact()}>
                                <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanUser" /></svg>
                                <span>{t(i18n, "author.enrollToContacts")}</span>
                            </button>
                        {/if}
                    {/if}
                </div>
            {/if}
            {#if snapshot && aiOn}
                <button type="button" class="glean-btn glean-btn--ghost" disabled={busy || suggesting || needsReload} onclick={() => void suggest()}>{t(i18n, "author.suggestion.request")}</button>
            {/if}
            {#if suggesting}
                <AiThinkingCard
                    scenario="general"
                    title={t(i18n, "author.suggestion.request")}
                    subtitle={t(i18n, "author.suggestion.loading")}
                    compact
                    signal={suggestionAbort?.signal}
                    onCancel={clearSuggestion}
                />
            {/if}
            {#if suggestionCustomMessage}<p class="glean-author-editor__status" role="status">{suggestionCustomMessage}</p>{:else if suggestionMessage}<p class="glean-author-editor__status" role="status">{t(i18n, suggestionMessage)}</p>{/if}
            {#if suggestion && aiOn}
                <section class="glean-author-editor__suggestion" aria-labelledby={`glean-author-editor-suggestion-title-${docId}`}>
                    <p id={`glean-author-editor-suggestion-title-${docId}`} class="glean-author-editor__suggestion-head" role="heading" aria-level="4"><span>{t(i18n, "author.suggestion.source")}</span><span class="glean-author-editor__badge">AI</span></p>
                    <p class="glean-author-editor__suggested-author"><span>{t(i18n, "author.label")}</span><strong>{suggestion.author}</strong></p>
                    <p class="glean-author-editor__evidence-label">{t(i18n, "author.suggestion.evidence")}</p>
                    <blockquote>{suggestion.evidence}</blockquote>
                    <div class="glean-author-editor__actions">
                        <button type="button" class="glean-btn" disabled={busy || suggesting || needsReload} onclick={adoptSuggestion}>{t(i18n, "author.suggestion.adopt")}</button>
                        <button type="button" class="glean-btn glean-btn--ghost" onclick={clearSuggestion}>{t(i18n, "author.suggestion.discard")}</button>
                    </div>
                </section>
            {/if}
            {#if suggestionAdopted}<p class="glean-author-editor__status glean-author-editor__status--success" role="status">{t(i18n, "author.suggestion.draftHint")}</p>{/if}
            {#if errorKey}<p class="glean-author-editor__status glean-author-editor__status--error" role="alert">{t(i18n, errorKey)}</p>{/if}
            <div class="glean-author-editor__actions">
                <button type="submit" class="glean-btn" disabled={busy || !snapshot || needsReload}>{t(i18n, "author.save")}</button>
                <button type="button" class="glean-btn glean-btn--ghost" disabled={busy} onclick={() => void load(true)}>{t(i18n, "author.reload")}</button>
                <button type="button" class="glean-btn glean-btn--ghost" disabled={busy} onclick={requestClose}>{t(i18n, "author.cancel")}</button>
            </div>
            {#if closeConfirmOpen}
                <DirtyCloseBar
                    {i18n}
                    busy={busy}
                    saving={busy}
                    onSaveClose={() => void saveAndClose()}
                    onDiscard={discardAndClose}
                    onKeep={keepEditing}
                />
            {/if}
        </form>
    {/if}
</div>

<style>
    .glean-author-editor { min-width: 0; }
    .glean-author-editor__form { display: grid; gap: var(--glean-space-3); padding: var(--glean-space-4); border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-lg, 16px); background: var(--glean-status-surface); color: var(--glean-ink-2); box-shadow: var(--glean-shadow-card); }
    .glean-author-editor__form label { display: grid; gap: var(--glean-space-1); color: var(--glean-ink); font-size: var(--glean-text-sm); font-weight: 600; }
    .glean-author-editor__form input { width: 100%; min-width: 0; min-height: 36px; box-sizing: border-box; border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-pill); padding-inline: var(--glean-space-3); background: var(--glean-inset-surface); transition: border-color 160ms var(--glean-ease-out), box-shadow 160ms var(--glean-ease-out); }
    .glean-author-editor__form input:focus { border-color: color-mix(in srgb, var(--glean-color-action) 60%, var(--glean-border-soft)); box-shadow: 0 0 0 3px var(--glean-primary-soft); }
    .glean-author-editor__form p { margin: 0; font-size: var(--glean-text-sm); line-height: 1.55; overflow-wrap: anywhere; }
    .glean-author-editor__hint { color: var(--glean-ink-2); }
    .glean-author-editor__current { display: flex; align-items: baseline; flex-wrap: wrap; gap: var(--glean-space-1); color: var(--glean-ink-2); }
    .glean-author-editor__current span { font-size: var(--glean-text-xs); }
    .glean-author-editor__current strong { color: var(--glean-ink); font-weight: 600; }
    .glean-author-editor__actions { display: flex; flex-wrap: wrap; gap: var(--glean-space-2); }
    .glean-author-editor__actions .glean-btn { border-radius: var(--glean-radius-pill); padding: var(--glean-space-1-5) var(--glean-space-3-5); }
    .glean-author-editor__suggestion { display: grid; gap: var(--glean-space-2); min-width: 0; padding: var(--glean-space-3); border: 1px solid color-mix(in srgb, var(--glean-color-action) 26%, var(--glean-border-soft)); border-radius: var(--glean-radius-lg, 16px); background: var(--glean-grad-soft); box-shadow: var(--glean-shadow-card); }
    .glean-author-editor__suggestion-head { display: flex; align-items: center; justify-content: space-between; gap: var(--glean-space-2); color: var(--glean-ink); font-weight: 600; }
    .glean-author-editor__badge { padding: 3px 8px; border: 1px solid color-mix(in srgb, var(--glean-color-action) 32%, var(--glean-border-soft)); border-radius: var(--glean-radius-pill); color: var(--glean-color-action); background: var(--glean-primary-soft); font-size: var(--glean-text-xs); letter-spacing: .04em; }
    .glean-author-editor__suggested-author { display: flex; align-items: baseline; flex-wrap: wrap; gap: var(--glean-space-2); }
    .glean-author-editor__suggested-author span, .glean-author-editor__evidence-label { color: var(--glean-ink-2); font-size: var(--glean-text-xs); }
    .glean-author-editor__suggested-author strong { color: var(--glean-ink); font-size: var(--glean-text-lg); }
    .glean-author-editor__suggestion blockquote { margin: 0; padding: var(--glean-space-2) var(--glean-space-3); border-left: 3px solid var(--glean-color-action); border-radius: 0 var(--glean-radius-sm) var(--glean-radius-sm) 0; background: color-mix(in srgb, var(--glean-card-surface) 65%, transparent); white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.6; }
    .glean-author-editor__status { display: flex; align-items: center; gap: var(--glean-space-2); padding: var(--glean-space-2) var(--glean-space-3); border: 1px solid var(--glean-border-soft); border-radius: var(--glean-radius-pill); background: var(--glean-status-surface); }
    .glean-author-editor__status--busy { color: var(--glean-color-action); }
    .glean-author-editor__status--success { color: var(--glean-st-done-text); border-color: color-mix(in srgb, var(--glean-st-done) 28%, var(--glean-border-soft)); background: color-mix(in srgb, var(--glean-st-done) 8%, transparent); }
    .glean-author-editor__status--error { color: var(--glean-danger); border-color: color-mix(in srgb, var(--glean-danger) 28%, var(--glean-border-soft)); background: var(--glean-error-surface); }
    .glean-author-editor__status-dot { width: 7px; height: 7px; flex: 0 0 7px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 12%, transparent); animation: glean-author-pulse 1.4s ease-in-out infinite; }
    .glean-author-editor :global(button):focus-visible, .glean-author-editor input:focus-visible { outline: 2px solid var(--glean-color-action); outline-offset: 2px; }
    @keyframes glean-author-pulse { 50% { opacity: .45; transform: scale(.82); } }
    @media (forced-colors: active) {
        .glean-author-editor__form { border: 1px solid CanvasText; }
        .glean-author-editor__suggestion { border: 1px solid CanvasText; }
        .glean-author-editor__badge { border: 1px solid Highlight; color: Highlight; }
        .glean-author-editor__status--success,
        .glean-author-editor__status--error { border: 1px solid Highlight; }
    }
    @media (prefers-reduced-motion: reduce) {
        .glean-author-editor__status-dot { animation: none !important; }
        .glean-author-editor__form input { transition: var(--glean-motion-none) !important; }
        .glean-author-editor__actions .glean-btn { transition: var(--glean-motion-none) !important; transform: none !important; }
    }
    @media (max-width: 560px) {
        .glean-author-editor__form { padding: var(--glean-space-3); }
        .glean-author-editor__form input { min-height: 44px; }
        .glean-author-editor__actions :global(button) { min-height: 44px; flex: 1 1 120px; }
    }
</style>
