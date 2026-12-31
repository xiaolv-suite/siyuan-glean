<script lang="ts">
  import { isImeComposing } from "../libs/core/lv-ime";
    /**
     * 恢复策略对话框（T-1872，D-0033 / DATA-CONTRACT §7.6）。
     * 仅宿主内的文章弹出（非宿主文章恢复走既有直接动作）：仅恢复 / 恢复并移出宿主。
     * 恢复 = 状态写回 later；移出目标 = 宿主所在文件夹（从当前位置推导，无隐式状态）。
     */
    import { showMessage } from "../libs/notice";
    import { onMount } from "svelte";
    import type { GleanFacade } from "../types";
    import { t } from "../libs/i18n";
    import { installEscapeHandler } from "../libs/modal-focus";
    import { writeClip } from "../services/clip-store";
    import { docHostContext, moveDocOutOfHost, type DocHostContext } from "../services/lifecycle-service";

    interface Props {
        facade: GleanFacade;
        docId: string;
        /** svelteDialog 注入的关闭回调 */
        onClose: () => void;
        registerCloseGuard?: (guard: () => boolean) => () => void;
    }

    let { facade, docId, onClose, registerCloseGuard }: Props = $props();
    let rootEl = $state<HTMLElement | null>(null);
    const i18n = $derived(facade.i18n);
    let pending = $state(false);
    let contextLoading = $state(true);
    let contextError = $state(false);
    let actionError = $state("");
    let lastMoveOut = $state(false);
    // T-1876 可发现性：移出目标目录
    let ctx = $state<DocHostContext | null>(null);

    async function loadContext(): Promise<void> {
        if (contextLoading) return;
        contextLoading = true;
        contextError = false;
        try {
            ctx = await docHostContext(docId);
        } catch {
            contextError = true;
        } finally {
            contextLoading = false;
        }
    }

    onMount(() => {
        contextLoading = false;
        void loadContext();
    });

    async function settle(feedbackKey: string, moveOut: boolean): Promise<void> {
        if (pending) return;
        pending = true;
        actionError = "";
        lastMoveOut = moveOut;
        let movedOut = false;
        try {
            if (moveOut) {
                await moveDocOutOfHost(docId);
                movedOut = true;
            }
            const result = await writeClip(facade.pluginInstance, docId, { status: "later" }, { forceStatus: true });
            facade.notifyDataChanged();
            showMessage(t(i18n, result.indexSyncFailed ? "msg.statusIndexPending" : feedbackKey), result.indexSyncFailed ? 4000 : 3000);
            pending = false;
            onClose();
        } catch (error) {
            console.warn("[glean] 恢复失败:", error);
            // 仅当移出宿主已成功而后续写状态失败时，重试才跳过移出；移出本身失败必须完整重试
            actionError = movedOut ? "restore.partialMoved" : "msg.actionFailed";
            showMessage(t(i18n, actionError), 4000);
        } finally {
            pending = false;
        }
    }

    function handleWindowKeydown(e: KeyboardEvent): void {
        if (isImeComposing(e)) return;
        if (e.repeat) return;
        if (e.key === "Escape" && !pending) {
            e.preventDefault();
            e.stopPropagation();
            onClose();
        }
    }
    $effect(() => registerCloseGuard?.(() => !pending));
    $effect(() => {
        if (!rootEl) return;
        return installEscapeHandler(rootEl, (event) => {
            handleWindowKeydown(event);
            return true;
        });
    });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div class="glean-archive-dlg" bind:this={rootEl} aria-busy={pending || contextLoading}>
    <div class="glean-archive-dlg__hint">{t(i18n, "restore.hint")}</div>
    {#if contextLoading}<p class="glean-load-error" role="status" aria-live="polite">{t(i18n, "panel.loading")}</p>{/if}
    {#if contextError}<div class="glean-load-error" role="alert" aria-live="assertive"><span>{t(i18n, "msg.actionFailed")}</span><button class="glean-btn" disabled={contextLoading} onclick={() => void loadContext()}>{t(i18n, "action.retry")}</button></div>{/if}
    {#if actionError}<div class="glean-load-error" role="alert" aria-live="assertive"><span>{t(i18n, actionError)}</span><button class="glean-btn" disabled={pending} onclick={() => void settle(lastMoveOut ? "restore.doneMoved" : "restore.done", actionError === "restore.partialMoved" ? false : lastMoveOut)}>{t(i18n, "action.retry")}</button></div>{/if}
    <button class="glean-archive-dlg__opt" disabled={pending || contextLoading || contextError} aria-busy={pending} onclick={() => void settle("restore.done", false)}>
        <span class="glean-archive-dlg__icon" aria-hidden="true"><svg class="glean-icon" aria-hidden="true"><use href="#iconGleanArrowUp" /></svg></span>
        <span class="glean-archive-dlg__body">
            <span class="glean-archive-dlg__name">{t(i18n, "restore.inPlace")}</span>
            <span class="glean-archive-dlg__desc">{t(i18n, "restore.inPlaceHint")}</span>
        </span>
    </button>
    <button class="glean-archive-dlg__opt" disabled={pending || contextLoading || contextError} aria-busy={pending} onclick={() => void settle("restore.doneMoved", true)}>
        <span class="glean-archive-dlg__icon" aria-hidden="true"><svg class="glean-icon" aria-hidden="true"><use href="#iconGleanExternal" /></svg></span>
        <span class="glean-archive-dlg__body">
            <span class="glean-archive-dlg__name">{t(i18n, "restore.moveOut")}</span>
            <span class="glean-archive-dlg__desc">
                {t(i18n, "restore.moveOutHint")}
                {#if ctx?.moveOutTarget !== null && ctx?.moveOutTarget !== undefined}
                    <span class="glean-archive-dlg__path">
                        {t(i18n, "archive.targetPath", { path: ctx.moveOutTarget || t(i18n, "common.rootFolder") })}
                    </span>
                {/if}
            </span>
        </span>
    </button>
</div>
