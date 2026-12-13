<script lang="ts">
    import { onDestroy, onMount, tick } from "svelte";
    import { invalidateGleanChunk, isGleanChunkLoaded, loadGleanChunk, type GleanChunkName } from "../libs/chunk-loader";
    import { t, type I18nBundle } from "../libs/i18n";

    interface Props {
        chunkName: GleanChunkName;
        title: string;
        loadingText?: string;
        chunkProps?: Record<string, unknown>;
        onClose?: () => void;
        registerCloseGuard?: (guard: () => boolean) => () => void;
        i18n?: I18nBundle;
    }

    let {
        chunkName,
        title,
        loadingText,
        chunkProps = {},
        onClose,
        registerCloseGuard,
        i18n,
    }: Props = $props();

    const resolvedI18n = $derived(
        i18n
        ?? (chunkProps?.i18n as I18nBundle | undefined)
        ?? ((chunkProps?.facade as { i18n?: I18nBundle } | undefined)?.i18n)
        ?? {}
    );
    const effectiveLoadingText = $derived(loadingText ?? t(resolvedI18n, "chunk.loadingDialogDefault"));

    let mountTarget: HTMLDivElement | undefined = $state();
    // 已加载过的分包直接挂载首帧，跳过「加载中」骨架（重复打开弹层不再闪屏）。
    // svelte-ignore state_referenced_locally
    let loading = $state(!isGleanChunkLoaded(chunkName));
    let errorMsg = $state("");
    let alive = true;
    let loadSeq = 0;
    let mountedHandle: { update?(nextProps: Record<string, unknown>): void; destroy(): void } | null = null;

    function mergedProps(): Record<string, unknown> {
        return {
            ...chunkProps,
            onClose,
            registerCloseGuard,
        };
    }

    async function loadAndMount(forceRetry = false): Promise<void> {
        const seq = ++loadSeq;
        if (forceRetry) {
            invalidateGleanChunk(chunkName);
        }
        loading = forceRetry || !isGleanChunkLoaded(chunkName);
        errorMsg = "";
        try {
            const mod = await loadGleanChunk(chunkName);
            if (!alive || seq !== loadSeq) return;
            loading = false;
            await tick();
            if (!alive || seq !== loadSeq || !mountTarget) return;
            mountedHandle?.destroy();
            mountedHandle = mod.mount(mountTarget, mergedProps());
        } catch (err) {
            if (!alive || seq !== loadSeq) return;
            errorMsg = t(resolvedI18n, "chunk.loadFailedDesc", {
                title,
                error: String(err instanceof Error ? err.message : err),
                chunk: chunkName,
            });
            loading = false;
        }
    }

    $effect(() => {
        const nextProps = mergedProps();
        if (mountedHandle && !loading && !errorMsg) {
            mountedHandle.update?.(nextProps);
        }
    });

    onMount(() => {
        void loadAndMount();
    });

    onDestroy(() => {
        alive = false;
        loadSeq += 1;
        mountedHandle?.destroy();
        mountedHandle = null;
    });
</script>

{#if loading}
    <div class="glean-empty" role="status" aria-live="polite" style="padding:36px 20px;text-align:center">
        <div class="glean-empty__title">{title}</div>
        <p class="glean-empty__desc" style="margin-top:6px">{effectiveLoadingText}</p>
    </div>
{:else if errorMsg}
    <div class="glean-empty" role="alert" style="padding:36px 20px;text-align:center">
        <div class="glean-empty__title">{t(resolvedI18n, "chunk.loadFailedTitle", { title })}</div>
        <p class="glean-empty__desc" style="margin-top:6px;max-width:440px;margin-inline:auto">{errorMsg}</p>
        <div style="display:flex;justify-content:center;gap:8px;margin-top:14px">
            <button type="button" class="glean-btn glean-btn--primary" onclick={() => void loadAndMount(true)}>{t(resolvedI18n, "chunk.retryLoad")}</button>
            {#if onClose}
                <button type="button" class="glean-btn glean-btn--ghost" onclick={onClose}>{t(resolvedI18n, "action.close")}</button>
            {/if}
        </div>
    </div>
{:else}
    <div class="glean-chunk-host" style="display:contents" bind:this={mountTarget}></div>
{/if}
