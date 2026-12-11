<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import type { GleanFacade } from "../types";
    import type { GleanIndex } from "../services/index-store";
    import { t } from "../libs/i18n";
    import { showMessage } from "../libs/notice";
    import { installEscapeHandler } from "../libs/modal-focus";
    import AiThinkingCard from "./AiThinkingCard.svelte";
    import {
        isLibraryQaAiConfigured,
        runLocalLibraryQa,
        synthesizeLibraryQaWithAi,
        type LocalLibraryQaRunResult,
    } from "../services/library-qa-service";
    import type { LibraryQaEvidenceKind } from "../domain/library-qa";

    interface Props {
        facade: GleanFacade;
        index: GleanIndex;
        initialQuery?: string;
        onOpenTarget?: (docId: string, blockId?: string) => void;
        onClose?: () => void;
    }

    let { facade, index, initialQuery = "", onOpenTarget, onClose }: Props = $props();

    const i18n = $derived(facade.i18n);
    const instanceId = $props.id();
    const titleId = `glean-qa-title-${instanceId}`;
    const inputId = `glean-qa-input-${instanceId}`;

    let rootEl = $state<HTMLElement | null>(null);
    let inputEl = $state<HTMLInputElement | null>(null);
    // svelte-ignore state_referenced_locally
    let query = $state(initialQuery);
    let searching = $state(false);
    let result = $state.raw<LocalLibraryQaRunResult | null>(null);
    let searchError = $state("");

    let aiBusy = $state(false);
    let aiAnswer = $state("");
    let aiError = $state("");
    let aiDestination = $state("");
    let aiOfflineDraft = $state(false);
    let aiDraftHint = $state("");
    let aiAbortController = $state.raw<AbortController | null>(null);
    let disposed = false;

    const aiConfigured = $derived(isLibraryQaAiConfigured(facade.settings));

    const KIND_LABEL_KEYS: Record<LibraryQaEvidenceKind, string> = {
        highlight: "qa.kind.highlight",
        memo: "qa.kind.memo",
        summary: "qa.kind.summary",
        note: "qa.kind.note",
        title: "qa.kind.title",
        body: "qa.kind.body",
        tag: "qa.kind.tag",
    };

    onMount(() => {
        inputEl?.focus();
        if (query.trim()) {
            void executeSearch();
        }
    });

    onDestroy(() => {
        disposed = true;
        aiAbortController?.abort();
    });

    $effect(() => {
        if (!rootEl || !onClose) return;
        return installEscapeHandler(rootEl, (event) => {
            if (event.isComposing || event.keyCode === 229) return false;
            if (aiBusy) {
                aiAbortController?.abort();
                return true;
            }
            if (query && document.activeElement === inputEl) {
                query = "";
                return true;
            }
            onClose();
            return true;
        });
    });

    let searchGeneration = 0;
    let pendingSearch = false;

    async function executeSearch(): Promise<void> {
        if (searching) {
            pendingSearch = true;
            return;
        }
        const gen = ++searchGeneration;
        aiAbortController?.abort();
        aiBusy = false;
        aiAnswer = "";
        aiError = "";
        aiDestination = "";
        aiOfflineDraft = false;
        aiDraftHint = "";
        searchError = "";
        searching = true;
        try {
            const next = await runLocalLibraryQa(facade, index, query);
            if (!disposed && gen === searchGeneration) {
                result = next;
            }
        } catch (err) {
            if (!disposed && gen === searchGeneration) {
                searchError = String(err instanceof Error ? err.message : err);
            }
        } finally {
            if (!disposed) {
                searching = false;
                if (pendingSearch) {
                    pendingSearch = false;
                    void executeSearch();
                }
            }
        }
    }

    function cancelAiSynthesis(): void {
        if (!aiBusy && !aiAbortController) return;
        aiAbortController?.abort();
        aiAbortController = null;
        aiBusy = false;
    }

    async function runAiSynthesis(): Promise<void> {
        if (aiBusy || !result || result.status !== "grounded" || result.citations.length === 0) return;
        aiBusy = true;
        aiError = "";
        aiAnswer = "";
        aiOfflineDraft = false;
        aiDraftHint = "";
        const ctrl = new AbortController();
        aiAbortController = ctrl;
        try {
            const res = await synthesizeLibraryQaWithAi(facade, result.query, result.citations, {
                signal: ctrl.signal,
            });
            if (disposed || ctrl.signal.aborted) return;
            if (res.ok && res.answer) {
                aiAnswer = res.answer;
                aiDestination = res.destinationLabel || "";
                aiOfflineDraft = false;
                aiDraftHint = "";
            } else if (res.offlineDraft && res.answer) {
                // 第 5 级离线草稿：可见但不冒充 AI 成功，显式标注来源
                aiAnswer = res.answer;
                aiDestination = res.destinationLabel || "";
                aiOfflineDraft = true;
                aiDraftHint = res.message || t(i18n, "qa.offlineDraftHint");
            } else {
                aiError = res.message || t(i18n, "qa.aiFailed");
            }
        } catch (err) {
            if (!disposed && !ctrl.signal.aborted) {
                aiError = String(err instanceof Error ? err.message : err);
            }
        } finally {
            if (aiAbortController === ctrl) aiAbortController = null;
            if (!disposed) aiBusy = false;
        }
    }

    async function copyBlockRef(blockRef: string): Promise<void> {
        if (!blockRef) return;
        try {
            await navigator.clipboard.writeText(blockRef);
            showMessage(t(i18n, "qa.refCopied"), 2200);
        } catch {
            showMessage(t(i18n, "qa.refCopyFailed"), 2600);
        }
    }
</script>

<section
    bind:this={rootEl}
    class="glean-qa-panel"
    aria-labelledby={titleId}
    aria-busy={searching || aiBusy}
>
    <header class="glean-qa-panel__head">
        <div>
            <h3 id={titleId} class="glean-qa-panel__title">{t(i18n, "qa.title")}</h3>
            <p class="glean-qa-panel__subtitle">{t(i18n, "qa.subtitle")}</p>
        </div>
        {#if onClose}
            <button
                type="button"
                class="glean-btn glean-btn--ghost"
                aria-label={t(i18n, "action.close")}
                onclick={onClose}
            >
                <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanClose" /></svg>
                {t(i18n, "action.close")}
            </button>
        {/if}
    </header>

    <form
        class="glean-qa-panel__form"
        onsubmit={(e) => {
            e.preventDefault();
            void executeSearch();
        }}
    >
        <label for={inputId} class="glean-sr-only">{t(i18n, "qa.inputPlaceholder")}</label>
        <input
            id={inputId}
            bind:this={inputEl}
            type="text"
            class="b3-text-field glean-qa-panel__input"
            placeholder={t(i18n, "qa.inputPlaceholder")}
            bind:value={query}
        />
        <button
            type="submit"
            class="glean-btn glean-btn--primary"
            disabled={searching}
        >
            <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanSearch" /></svg>
            {searching ? t(i18n, "qa.searching") : t(i18n, "qa.searchBtn")}
        </button>
    </form>

    {#if searchError}
        <div class="glean-load-error" role="alert">
            <span>{searchError}</span>
        </div>
    {:else if result}
        {#if result.partialEvidenceWarning}
            <p class="glean-qa-panel__warn" role="status">{result.partialEvidenceWarning}</p>
        {/if}

        {#if result.status === "empty_query"}
            <div class="glean-empty" role="status">
                <div class="glean-empty__title">{t(i18n, "qa.emptyQueryTitle")}</div>
                <p class="glean-empty__desc">{result.insufficientReason}</p>
            </div>
        {:else if result.status === "insufficient"}
            <div class="glean-empty" role="status" aria-live="polite">
                <div class="glean-empty__title">{t(i18n, "qa.insufficientTitle")}</div>
                <p class="glean-empty__desc">{result.insufficientReason}</p>
            </div>
        {:else}
            <div class="glean-qa-panel__results" aria-live="polite">
                <div class="glean-qa-panel__summary-head">
                    <span class="glean-qa-panel__badge">{t(i18n, "qa.localBadge")}</span>
                    <span class="glean-qa-panel__meta">{t(i18n, "qa.hitSummary", { n: result.citations.length, docs: result.scannedDocs })}</span>
                    {#if aiConfigured}
                        <button
                            type="button"
                            class="glean-btn glean-btn--ghost"
                            disabled={aiBusy}
                            onclick={() => void runAiSynthesis()}
                        >
                            <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanSpark" /></svg>
                            {aiBusy ? t(i18n, "qa.aiSynthesizing") : t(i18n, "qa.aiSynthesizeBtn")}
                        </button>
                    {:else}
                        <span class="glean-qa-panel__hint">{t(i18n, "qa.aiUnconfiguredHint")}</span>
                    {/if}
                </div>

                {#if aiBusy}
                    <AiThinkingCard
                        scenario="general"
                        title={t(i18n, "qa.aiSynthesizing")}
                        subtitle={t(i18n, "qa.aiAnswerLabel")}
                        cancelLabel={t(i18n, "qa.aiCancel")}
                        compact
                        signal={aiAbortController?.signal}
                        onCancel={cancelAiSynthesis}
                    />
                {:else if aiAnswer}
                    <div
                        class="glean-qa-panel__ai-card"
                        class:is-offline-draft={aiOfflineDraft}
                        role="region"
                        aria-label={t(i18n, "qa.aiAnswerLabel")}
                        data-ai-offline-draft={aiOfflineDraft ? "true" : undefined}
                    >
                        <div class="glean-qa-panel__ai-head">
                            <strong>{t(i18n, "qa.aiAnswerLabel")}</strong>
                            {#if aiOfflineDraft}
                                <span class="glean-qa-panel__badge is-warn" data-ai-offline-draft-tag>
                                    ⚠️ {t(i18n, "qa.offlineDraftTag")}
                                </span>
                            {/if}
                            {#if aiDestination}
                                <span class="glean-qa-panel__hint">{aiDestination}</span>
                            {/if}
                        </div>
                        {#if aiOfflineDraft && aiDraftHint}
                            <p class="glean-qa-panel__hint" data-ai-offline-draft-hint>{aiDraftHint}</p>
                        {/if}
                        <div class="glean-qa-panel__ai-body">{aiAnswer}</div>
                    </div>
                {:else if aiError}
                    <div class="glean-load-error" role="alert">
                        <span>{aiError}</span>
                    </div>
                {/if}

                <ul class="glean-qa-panel__list">
                    {#each result.citations as c (c.index)}
                        <li class="glean-qa-panel__item">
                            <div class="glean-qa-panel__item-top">
                                <span class="glean-qa-panel__idx">[{c.index}]</span>
                                <button
                                    type="button"
                                    class="glean-qa-panel__doc-link"
                                    onclick={() => onOpenTarget?.(c.docId, c.blockId && c.blockId !== c.docId ? c.blockId : undefined)}
                                >
                                    {c.title}
                                </button>
                                <span class="glean-qa-panel__kind">{t(i18n, KIND_LABEL_KEYS[c.evidenceKind])}</span>
                            </div>
                            <p class="glean-qa-panel__snippet">{c.snippet}</p>
                            <div class="glean-qa-panel__item-actions">
                                <code class="glean-qa-panel__ref" title={c.blockRef}>{c.blockRef}</code>
                                <div class="glean-qa-panel__btn-row">
                                    <button
                                        type="button"
                                        class="glean-btn glean-btn--ghost"
                                        onclick={() => onOpenTarget?.(c.docId, c.blockId && c.blockId !== c.docId ? c.blockId : undefined)}
                                    >
                                        <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanExternal" /></svg>
                                        {c.blockId && c.blockId !== c.docId ? t(i18n, "qa.locateBlock") : t(i18n, "qa.openDoc")}
                                    </button>
                                    <button
                                        type="button"
                                        class="glean-btn glean-btn--ghost"
                                        onclick={() => void copyBlockRef(c.blockRef)}
                                    >
                                        <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanCopy" /></svg>
                                        {t(i18n, "qa.copyRef")}
                                    </button>
                                </div>
                            </div>
                        </li>
                    {/each}
                </ul>
            </div>
        {/if}
    {/if}
</section>

<style>
    .glean-qa-panel {
        margin: 8px 0 12px;
        padding: 12px 14px;
        border: 1px solid var(--glean-border-soft, var(--b3-border-color));
        border-radius: 10px;
        background: var(--glean-card-surface, var(--b3-theme-surface));
        color: var(--glean-ink, var(--b3-theme-on-surface));
        display: flex;
        flex-direction: column;
        gap: 10px;
    }
    .glean-qa-panel__head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
    }
    .glean-qa-panel__title {
        margin: 0;
        font-size: 14px;
        font-weight: 600;
    }
    .glean-qa-panel__subtitle {
        margin: 2px 0 0;
        font-size: 12px;
        color: var(--glean-ink-2, var(--b3-theme-on-surface-light));
    }
    .glean-qa-panel__form {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
    }
    .glean-qa-panel__input {
        flex: 1 1 220px;
        min-width: 0;
    }
    .glean-qa-panel__summary-head {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        font-size: 12px;
    }
    .glean-qa-panel__badge {
        padding: 2px 8px;
        border-radius: 999px;
        border: 1px solid var(--glean-border-soft, var(--b3-border-color));
        font-size: 11px;
        font-weight: 600;
    }
    .glean-qa-panel__badge.is-warn {
        border-color: color-mix(in srgb, #d97706 45%, transparent);
        background: color-mix(in srgb, #f59e0b 16%, var(--b3-theme-background));
        color: color-mix(in srgb, #b45309 85%, var(--b3-theme-on-background));
    }
    .glean-qa-panel__meta,
    .glean-qa-panel__hint,
    .glean-qa-panel__warn {
        font-size: 12px;
        color: var(--glean-ink-2, var(--b3-theme-on-surface-light));
        margin: 0;
    }
    .glean-qa-panel__ai-card {
        padding: 10px 12px;
        border-radius: 8px;
        border: 1px solid var(--glean-border-soft, var(--b3-border-color));
        background: var(--glean-inset-surface, var(--b3-theme-background));
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .glean-qa-panel__ai-card.is-offline-draft {
        border-color: color-mix(in srgb, #d97706 42%, var(--glean-border-soft, var(--b3-border-color)));
        box-shadow: inset 3px 0 0 #d97706;
    }
    .glean-qa-panel__ai-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        font-size: 12.5px;
    }
    .glean-qa-panel__ai-body {
        font-size: 13px;
        line-height: 1.55;
        white-space: pre-wrap;
    }
    .glean-qa-panel__results {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }
    .glean-qa-panel__list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .glean-qa-panel__item {
        padding: 10px 12px;
        border-radius: 8px;
        border: 1px solid var(--glean-border-soft, var(--b3-border-color));
        background: var(--glean-inset-surface, var(--b3-theme-background));
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .glean-qa-panel__item-top {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
    }
    .glean-qa-panel__idx {
        font-size: 12px;
        font-weight: 600;
        color: var(--glean-color-action, var(--b3-theme-primary));
    }
    .glean-qa-panel__doc-link {
        background: transparent;
        border: none;
        padding: 0;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        color: var(--glean-ink, var(--b3-theme-on-surface));
        cursor: pointer;
        text-align: left;
    }
    .glean-qa-panel__doc-link:hover {
        text-decoration: underline;
    }
    .glean-qa-panel__kind {
        font-size: 11px;
        padding: 1px 6px;
        border-radius: 4px;
        border: 1px solid var(--glean-border-soft, var(--b3-border-color));
        color: var(--glean-ink-2, var(--b3-theme-on-surface-light));
    }
    .glean-qa-panel__snippet {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.5;
        overflow-wrap: anywhere;
    }
    .glean-qa-panel__item-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
    }
    .glean-qa-panel__ref {
        font-size: 11px;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--glean-ink-2, var(--b3-theme-on-surface-light));
    }
    .glean-qa-panel__btn-row {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
    }
</style>
