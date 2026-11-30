<script lang="ts">
    import { onDestroy, onMount, tick } from "svelte";
    import { invalidateGleanChunk, loadGleanChunk, type GleanChunkName } from "../libs/chunk-loader";

    interface Props {
        chunkName: GleanChunkName;
        title: string;
        loadingText?: string;
        chunkProps?: Record<string, unknown>;
        onClose?: () => void;
        registerCloseGuard?: (guard: () => boolean) => () => void;
    }

    let {
        chunkName,
        title,
        loadingText = "正在按需加载窗口模块…",
        chunkProps = {},
        onClose,
        registerCloseGuard,
    }: Props = $props();

    let mountTarget: HTMLDivElement | undefined = $state();
    let loading = $state(true);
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
        loading = true;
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
            errorMsg = `${title}加载失败：${String(err instanceof Error ? err.message : err)}。请确认插件 chunks/${chunkName}.js 完整后重试。`;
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
        <p class="glean-empty__desc" style="margin-top:6px">{loadingText}</p>
    </div>
{:else if errorMsg}
    <div class="glean-empty" role="alert" style="padding:36px 20px;text-align:center">
        <div class="glean-empty__title">{title}加载失败</div>
        <p class="glean-empty__desc" style="margin-top:6px;max-width:440px;margin-inline:auto">{errorMsg}</p>
        <div style="display:flex;justify-content:center;gap:8px;margin-top:14px">
            <button type="button" class="glean-btn glean-btn--primary" onclick={() => void loadAndMount(true)}>重试加载</button>
            {#if onClose}
                <button type="button" class="glean-btn glean-btn--ghost" onclick={onClose}>关闭</button>
            {/if}
        </div>
    </div>
{:else}
    <div class="glean-chunk-host" style="display:contents" bind:this={mountTarget}></div>
{/if}
