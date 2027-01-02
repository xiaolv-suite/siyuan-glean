<script lang="ts">
  import { isImeComposing } from "../libs/core/lv-ime";
/** URL 链接剪藏（T-P1-13 Phase 1）：粘贴链接 → 显式抓取预览 → 确认后建文并本地化图片。 */
import { onDestroy, onMount } from "svelte";
import { showMessage } from "../libs/notice";
import { lvActivity } from "../libs/notice";
import { listNotebooks } from "../api/client";
import { annotateNotebookOptions, type AnnotatedNotebookOption, type NotebookOptionInput } from "../libs/lv-encrypted-notebook";
import { kernel38WriteBanner } from "../services/encrypted-notebook";
import { previewLinkClip, saveLinkClip } from "../services/link-clip-service-v2";
import { LinkClipError, platformLabelKey, previewExcerpt, type LinkClipPreview } from "../domain/link-clip-v2";
import { installEscapeHandler } from "../libs/modal-focus";
import { t } from "../libs/i18n";
import type { GleanFacade } from "../types";

interface Props {
    facade: GleanFacade;
    onClose: () => void;
    registerCloseGuard?: (guard: () => boolean) => () => void;
}

let { facade, onClose, registerCloseGuard }: Props = $props();
let rootEl = $state<HTMLElement | null>(null);
const i18n = $derived(facade.i18n);
const instanceId = $props.id();
const idPrefix = `glean-linkclip-${instanceId}`;
const titleId = `${idPrefix}-title`;
const descId = `${idPrefix}-desc`;
const urlId = `${idPrefix}-url`;
const notebookIdControl = `${idPrefix}-notebook`;
const folderId = `${idPrefix}-folder`;

let url = $state("");
let preview = $state<LinkClipPreview | null>(null);
let duplicate = $state<{id: string; title: string; hpath: string} | null>(null);
let trustBadge = $state<{level: string; text: string} | null>(null);
let subtitleNotice = $state("");
let xhsDegraded = $state(false);
let loading = $state(false);
let saving = $state(false);
let error = $state("");
let notebooks = $state<AnnotatedNotebookOption[]>([]);
let notebookLoading = $state(false);
let notebookError = $state(false);
let notebookId = $state("");
let folder = $state("");
let includeImages = $state(true);
let mounted = false;
let controller: AbortController | null = null;

const targetAvailable = $derived(notebooks.some((notebook: any) => String(notebook.value ?? notebook.id) === notebookId && !notebook.disabled));
const selectedNotebook = $derived(notebooks.find((notebook: any) => String(notebook.value ?? notebook.id) === notebookId));
const writeBanner = $derived(kernel38WriteBanner({
    notebookName: selectedNotebook?.encrypted ? selectedNotebook.label : undefined,
    action: t(i18n, "linkClip.action"),
}, t(i18n, "import.degraded38Notice")));
const excerpt = $derived(preview ? previewExcerpt(preview, 240) : "");

async function loadNotebooks(): Promise<void> {
    if (notebookLoading) return;
    notebookLoading = true;
    try {
        const items = annotateNotebookOptions(await listNotebooks() as unknown as NotebookOptionInput[], { action: t(i18n, "linkClip.action") });
        if (!mounted) return;
        notebooks = items;
        const selectable = items.filter((item) => !item.disabled);
        if (!selectable.some((item) => item.value === notebookId)) notebookId = selectable[0]?.value ?? "";
        notebookError = false;
    } catch {
        if (mounted) notebookError = true;
    } finally {
        if (mounted) notebookLoading = false;
    }
}

function errorText(err: unknown): string {
    const code = err instanceof LinkClipError ? err.code : "network";
    const key = `linkClip.error.${code}`;
    const mapped = t(i18n, key);
    if (mapped && mapped !== key) return mapped;
    return err instanceof Error && err.message ? err.message : t(i18n, "linkClip.error.network");
}

function resetPreview(): void {
    preview = null;
    duplicate = null;
    trustBadge = null;
    subtitleNotice = "";
    xhsDegraded = false;
    error = "";
}

async function fetchPreview(): Promise<void> {
    if (loading || saving) return;
    const raw = url.trim();
    if (!raw) {
        error = t(i18n, "linkClip.error.invalid-url");
        return;
    }
    controller?.abort();
    controller = typeof AbortController === "function" ? new AbortController() : null;
    loading = true;
    error = "";
    preview = null;
    duplicate = null;
    trustBadge = null;
    subtitleNotice = "";
    xhsDegraded = false;
    try {
        const xhs = await (facade as any).linkClipExtPreview?.(raw, { signal: controller?.signal });
        if (xhs) {
            if (!xhs.ok || !xhs.preview) {
                if (mounted) {
                    const key = `linkClip.error.${xhs.code || "network"}`;
                    const mapped = t(i18n, key);
                    error = mapped && mapped !== key ? mapped : (xhs.message || t(i18n, "linkClip.error.network"));
                }
                return;
            }
            if (!mounted) return;
            preview = xhs.preview;
            duplicate = xhs.duplicate ?? null;
            xhsDegraded = Boolean(xhs.degraded);
        } else {
            const result = await previewLinkClip(facade.pluginInstance, raw, { signal: controller?.signal });
            if (!mounted) return;
            preview = result.preview;
            duplicate = result.duplicate;
            xhsDegraded = false;
            const enriched = await (facade as any).linkClipEnrichPreview?.(preview, { signal: controller?.signal });
            if (mounted && enriched?.preview) {
                preview = enriched.preview;
                if (enriched.subtitle && !["not-bilibili", "already"].includes(enriched.subtitle.state)) {
                    const sk = `linkClip.subtitle.${enriched.subtitle.state}`;
                    const mapped = t(i18n, sk, { n: enriched.subtitle.count ?? 0 });
                    subtitleNotice = mapped && mapped !== sk ? mapped : "";
                }
            }
        }
        if (!mounted || !preview) return;
        trustBadge = await (facade as any).linkClipTrustBadge?.(preview.site, preview.author, preview.url, preview.accountId ?? "") ?? null;
    } catch (err) {
        if (mounted) error = errorText(err);
    } finally {
        if (mounted) loading = false;
        controller = null;
    }
}

async function confirmSave(): Promise<void> {
    if (!preview || saving || loading || duplicate || !targetAvailable) return;
    saving = true;
    error = "";
    try {
        const result = await saveLinkClip(facade.pluginInstance, preview, { notebookId, folder, includeImages });
        if (!mounted) return;
        facade.notifyDataChanged();
        lvActivity.record({ source: "拾遗", category: "clip", title: `链接剪藏 ${result.title}`, linkBlockId: result.docId });
        showMessage(t(i18n, result.imagesFailed > 0 ? "linkClip.savedWithImageFallback" : "linkClip.saved", { title: result.title, n: result.imagesUploaded, failed: result.imagesFailed }), 3500);
        onClose();
    } catch (err) {
        if (mounted) error = err instanceof LinkClipError && err.code === "duplicate" ? t(i18n, "linkClip.error.duplicate", { title: err.message }) : errorText(err);
    } finally {
        if (mounted) saving = false;
    }
}

function openDuplicate(): void {
    if (!duplicate) return;
    onClose();
    facade.openReadingDocument(duplicate.id);
}

function handleKeydown(event: KeyboardEvent): boolean {
    if (isImeComposing(event)) return false;
    if (event.key === "Escape" && !loading && !saving) {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return true;
    }
    return false;
}

onMount(() => {
    mounted = true;
    folder = folder || `${String(facade.settings?.rootPath || "/04-小驴拾遗").replace(/\/+$/, "") || "/04-小驴拾遗"}/剪藏`;
    void loadNotebooks();
});
onDestroy(() => {
    mounted = false;
    controller?.abort();
});
$effect(() => registerCloseGuard?.(() => !loading && !saving));
$effect(() => {
    if (!rootEl) return;
    return installEscapeHandler(rootEl, handleKeydown);
});
</script>

<div class="glean-migrate glean-linkclip" bind:this={rootEl} aria-labelledby={titleId} aria-describedby={descId} aria-busy={loading || saving}>
    <div class="glean-dlg-head glean-import__head">
        <div class="glean-brand__mark glean-dlg-head__mark">
            <svg aria-hidden="true"><use href="#iconGleanWheat" /></svg>
        </div>
        <div>
            <h2 id={titleId} class="glean-dlg-head__t">{t(i18n, "linkClip.title")}</h2>
            <div id={descId} class="glean-dlg-head__sub">{t(i18n, "linkClip.intro")}</div>
        </div>
    </div>

    {#if error}<p class="glean-import__warning glean-linkclip__error" role="alert">{error}</p>{/if}

    <div class="glean-set-group">
        <div class="glean-set-row glean-import__field">
            <label class="glean-set-row__lb" for={urlId}>{t(i18n, "linkClip.urlLabel")}</label>
            <input id={urlId} class="glean-mini-input glean-linkclip__url" type="text" inputmode="url" bind:value={url} placeholder={t(i18n, "linkClip.urlPlaceholder")} disabled={loading || saving} oninput={resetPreview} onkeydown={(e) => { if (isImeComposing(e)) return; if (e.key === "Enter") { e.preventDefault(); void fetchPreview(); } }} />
            <button class="glean-btn glean-btn--pri" disabled={loading || saving || !url.trim()} aria-busy={loading} onclick={() => void fetchPreview()}>{loading ? t(i18n, "linkClip.fetching") : t(i18n, "linkClip.fetchPreview")}</button>
            <button class="glean-btn glean-btn--ghost glean-btn--xs" data-link-clip-subtitle-settings onclick={() => (facade as any).openBiliSubtitleSettings?.()}>{t(i18n, "biliSub.configureAction")}</button>
            <div class="glean-set-row__desc">{t(i18n, "linkClip.fetchHint")}</div>
        </div>
        <div class="glean-set-row glean-import__field">
            <div class="glean-set-row__lb">
                {t(i18n, "import.notebook")}
                <div class="glean-set-row__desc">{t(i18n, "import.notebookDesc")}</div>
            </div>
            <label class="glean-sr-only" for={notebookIdControl}>{t(i18n, "import.notebook")}</label>
            <select id={notebookIdControl} class="b3-select glean-import__select" disabled={loading || saving || notebookLoading || notebookError} bind:value={notebookId}>
                {#each notebooks as notebook (notebook.value)}
                    <option value={notebook.value} disabled={notebook.disabled} title={notebook.disabledReason}>{notebook.label}{notebook.disabled ? ` · ${notebook.disabledReason}` : ""}</option>
                {/each}
            </select>
            {#if writeBanner.show}<div class="glean-set-row__desc glean-import__warning" role="status">{writeBanner.text}</div>{/if}
            {#if notebookLoading}<div class="glean-set-row__desc" role="status">{t(i18n, "panel.loading")}</div>{:else if notebookError}<div class="glean-set-row__desc glean-import__warning" role="status">{t(i18n, "import.notebookFailed")}</div>{/if}
            {#if notebookError || (!notebookLoading && notebooks.length === 0)}
                <div><button class="glean-btn glean-btn--ghost" disabled={notebookLoading} onclick={() => void loadNotebooks()}>{t(i18n, "action.retry")}</button></div>
            {/if}
            {#if !notebookLoading && !notebookError && notebooks.length === 0}<div class="glean-set-row__desc glean-import__warning">{t(i18n, "import.noNotebook")}</div>{/if}
        </div>
        <div class="glean-set-row glean-import__field">
            <label class="glean-set-row__lb" for={folderId}>{t(i18n, "import.folder")}</label>
            <input id={folderId} class="glean-mini-input glean-import__folder" bind:value={folder} disabled={loading || saving} />
            <label class="glean-import-confirm__check"><input type="checkbox" bind:checked={includeImages} disabled={loading || saving} /><span>{t(i18n, "linkClip.includeImages")}</span></label>
        </div>
    </div>

    {#if loading}
        <p class="glean-set-row__desc glean-linkclip__loading" role="status" aria-live="polite">{t(i18n, "linkClip.loadingHint")}</p>
    {/if}

    {#if preview}
        <section class="glean-import-confirm glean-linkclip__preview" data-link-clip-preview aria-labelledby={`${idPrefix}-preview-title`}>
            <h3 id={`${idPrefix}-preview-title`} class="glean-import-confirm__title">{preview.title}</h3>
            {#if trustBadge}<span class="glean-badge" data-link-clip-trust={trustBadge.level}>{trustBadge.text}</span>{/if}
            {#if subtitleNotice}<p class="glean-set-row__desc" data-link-clip-subtitle role="status">{subtitleNotice}</p>{/if}
            {#if xhsDegraded}<p class="glean-import__warning" data-link-clip-xhs-degraded role="status">{t(i18n, "linkClip.xhsDegradedHint")}</p>{/if}
            <p class="glean-import-confirm__desc">
                {t(i18n, platformLabelKey(preview.platform))} · {preview.site || "—"}{#if preview.author} · {preview.author}{/if}{#if preview.publishedAt} · {preview.publishedAt}{/if}
            </p>
            <p class="glean-import-confirm__desc">{t(i18n, "linkClip.imageCount", { n: preview.images.length })} · {preview.url}</p>
            {#if duplicate}
                <p class="glean-import__warning" role="status" data-link-clip-duplicate>
                    {t(i18n, "linkClip.duplicateFound", { title: duplicate.title })}
                    <button class="glean-btn glean-btn--ghost glean-btn--xs" onclick={openDuplicate}>{t(i18n, "linkClip.openExisting")}</button>
                </p>
            {/if}
            {#if excerpt}<p class="glean-import-confirm__desc glean-linkclip__excerpt">{excerpt}</p>{/if}
        </section>
        <div class="glean-migrate__ops glean-migrate__ops--footer">
            <button class="glean-btn glean-btn--ghost" disabled={saving || loading} onclick={onClose}>{t(i18n, "action.cancel")}</button>
            <button class="glean-btn glean-btn--pri" disabled={saving || loading || Boolean(duplicate) || !targetAvailable || notebookLoading || notebookError} aria-busy={saving} onclick={() => void confirmSave()}>{saving ? t(i18n, "linkClip.saving") : t(i18n, "linkClip.save")}</button>
        </div>
    {:else}
        <div class="glean-migrate__ops glean-migrate__ops--footer">
            <button class="glean-btn glean-btn--ghost" disabled={loading || saving} onclick={onClose}>{t(i18n, "action.cancel")}</button>
        </div>
    {/if}
</div>

<style>
    .glean-linkclip__preview { display: grid; gap: var(--glean-space-1-5); margin-top: var(--glean-space-2); }
    .glean-linkclip__preview .glean-import-confirm__title,
    .glean-linkclip__preview .glean-import-confirm__desc,
    .glean-linkclip__error { margin: 0; overflow-wrap: anywhere; }
    .glean-linkclip__excerpt { color: var(--glean-ink-2); }
    @media (max-width: 560px) { .glean-linkclip :is(button, input, select), .glean-linkclip .glean-import-confirm__check { min-height: 44px; } }
</style>
