<script lang="ts">
/** 收集箱区（T-1500）：云端收集箱条目列表 → 一键迁入读库。不可用时保留原因和重试入口。 */
import { showMessage } from "../libs/notice";
import type { GleanFacade } from "../types";
import { t } from "../libs/i18n";
import { removeShorthands, type Shorthand } from "../api/inbox";
import { checkInbox, InboxRecoveryError, migrateShorthand } from "../services/inbox-service";
import { clearInboxRecovery, loadAllInboxRecoveries, publishInboxRecoverySync, subscribeInboxRecoverySync } from "../services/inbox-recovery";
import type { InboxRecovery } from "../domain/inbox-recovery";

interface Props {
    facade: GleanFacade;
    onMutated: () => void;
}

let { facade, onMutated }: Props = $props();

const instanceId = $props.id();
const windowSyncId = `inbox-win-${instanceId}-${Math.random().toString(36).slice(2, 8)}`;
const titleId = `glean-inbox-title-${instanceId}`;
const contentId = `glean-inbox-content-${instanceId}`;
const i18n = $derived(facade.i18n);

let available = $state(false);
let checked = $state(false);
let expanded = $state(false);
let items = $state<Shorthand[]>([]);
let currentPage = $state(1);
let hasMore = $state(false);
let loadingMore = $state(false);
let busyId = $state("");
let duplicate = $state<{ item: Shorthand; existingId: string } | null>(null);
let pendingRemoval = $state<Record<string, string>>({});
let pendingCapture = $state<Record<string, string>>({});
let unknownRecovery = $state<Record<string, boolean>>({});
let recoveryMap = $state<Record<string, InboxRecovery>>({});
let refreshSeq = 0;

function applyRecoveries(map: Record<string, InboxRecovery>) {
    recoveryMap = { ...map };
    const nextRemoval: Record<string, string> = {};
    const nextCapture: Record<string, string> = {};
    const nextUnknown: Record<string, boolean> = {};
    for (const checkpoint of Object.values(map)) {
        if (checkpoint.phase === "remove-pending" && checkpoint.docId) nextRemoval[checkpoint.shorthandId] = checkpoint.docId;
        if (checkpoint.phase === "capture-pending" && checkpoint.docId) nextCapture[checkpoint.shorthandId] = checkpoint.docId;
        if (checkpoint.phase === "unknown") nextUnknown[checkpoint.shorthandId] = true;
    }
    pendingRemoval = nextRemoval;
    pendingCapture = nextCapture;
    unknownRecovery = nextUnknown;
}

function clearRecoverySlot(shorthandId: string) {
    const next = { ...recoveryMap };
    delete next[shorthandId];
    applyRecoveries(next);
}

function recoveryMessage(error: unknown): string {
    if (!(error instanceof InboxRecoveryError)) {
        // 加密本等写入口卫兵抛的是可读中文错误（notebookName），直接展示而不是降级成通用失败。
        const readable = (error as { notebookName?: unknown } | null)?.notebookName;
        if (typeof readable === "string" && error instanceof Error && error.message.trim()) return error.message;
        console.warn("[glean] 收集箱操作失败:", error);
        return t(i18n, "msg.actionFailed");
    }
    const messages: Record<InboxRecoveryError["reason"], string> = {
        readFailed: "inbox.recoveryReadFailed",
        invalid: "inbox.recoveryInvalid",
        checkpointFailed: "inbox.recoveryCheckpointFailed",
        clearFailed: "inbox.recoveryCheckpointFailed",
        busy: "inbox.recoveryBusy",
        createUnknown: "inbox.recoveryCreateUnknown",
        captureFailed: "inbox.recoveryCaptureFailed",
        removeFailed: "inbox.cloudRemoveFailed",
        conflict: "inbox.duplicate",
    };
    return t(i18n, messages[error.reason]);
}

function rememberRecovery(checkpoint: InboxRecovery | undefined) {
    if (checkpoint) {
        applyRecoveries({ ...recoveryMap, [checkpoint.shorthandId]: checkpoint });
    }
}

async function refresh() {
    // 代际守卫：设置变更/窗口同步会连续触发刷新，晚到的旧响应不得覆盖新状态与恢复记录。
    const seq = ++refreshSeq;
    if (!facade.settings.cloudInboxEnabled) {
        available = false;
        checked = true;
        items = [];
        return;
    }
    try {
        const status = await checkInbox(1);
        if (seq !== refreshSeq) return;
        available = status.available;
        items = status.page?.shorthands ?? [];
        currentPage = 1;
        hasMore = Boolean(status.page?.hasMore);
        try {
            const recoveries = await loadAllInboxRecoveries(facade.pluginInstance);
            if (seq !== refreshSeq) return;
            applyRecoveries(recoveries);
        } catch (error) {
            if (seq !== refreshSeq) return;
            applyRecoveries({});
            showMessage(recoveryMessage(error), 5000);
        }
    } catch {
        if (seq === refreshSeq) available = false;
    } finally {
        if (seq === refreshSeq) checked = true;
    }
}

async function loadMore() {
    if (loadingMore || !hasMore) return;
    loadingMore = true;
    try {
        const nextPage = currentPage + 1;
        const status = await checkInbox(nextPage);
        if (!status.available || !status.page) {
            hasMore = false;
            return;
        }
        const seen = new Set(items.map((it) => it.oId));
        const fresh = status.page.shorthands.filter((it) => !seen.has(it.oId));
        items = [...items, ...fresh];
        currentPage = nextPage;
        hasMore = Boolean(status.page.hasMore);
    } catch {
        showMessage(t(i18n, "msg.actionFailed"), 3000);
    } finally {
        loadingMore = false;
    }
}

$effect(() => {
    void refresh();
});

$effect(() => {
    return subscribeInboxRecoverySync((msg) => {
        applyRecoveries(msg.map);
        if (msg.type === "cleared" && msg.removedFromCloud) {
            items = items.filter((entry) => entry.oId !== msg.shorthandId);
            if (duplicate?.item.oId === msg.shorthandId) duplicate = null;
        }
    }, { senderId: windowSyncId });
});

async function migrate(item: Shorthand, allowDuplicate = false) {
    if (busyId) return;
    busyId = item.oId;
    try {
        const latestMap = await loadAllInboxRecoveries(facade.pluginInstance).catch(() => recoveryMap);
        applyRecoveries(latestMap);
        if (latestMap[item.oId]?.phase === "unknown") {
            showMessage(t(i18n, "inbox.recoveryCreateUnknown"), 4500);
            return;
        }
        const notebookId = facade.settings.anchorNotebooks[0];
        if (!notebookId) {
            showMessage(t(i18n, "panel.noAnchorHint"), 4000);
            return;
        }
        const result = await migrateShorthand(facade.pluginInstance, item, { notebookId, allowDuplicate, senderId: windowSyncId });
        if (result.duplicate && result.existing) {
            clearRecoverySlot(item.oId);
            duplicate = { item, existingId: result.existing.id };
            return;
        }
        if (result.recovery) rememberRecovery(result.recovery);
        else if (result.cloudRemoved) clearRecoverySlot(item.oId);
        if (result.cloudRemoved) {
            showMessage(t(i18n, "inbox.migrated"), 3000);
            items = items.filter((entry) => entry.oId !== item.oId);
            facade.notifyDataChanged();
        } else {
            // 云端删除失败时只弹失败提示（文案已含"本地已创建"），避免两条 toast 互相覆盖
            pendingRemoval[item.oId] = result.docId;
            showMessage(t(i18n, "inbox.cloudRemoveFailed"), 3500);
        }
        onMutated();
    } catch (error) {
        if (error instanceof InboxRecoveryError) rememberRecovery(error.recovery);
        showMessage(recoveryMessage(error), 5000);
    } finally {
        busyId = "";
    }
}

async function dismiss(item: Shorthand) {
    if (busyId) return;
    busyId = item.oId;
    try {
        await removeShorthands([item.oId]);
        facade.notifyDataChanged();
        // 先更新本地列表：检查点清理失败不应让已删除的云端条目继续留在界面上
        items = items.filter((entry) => entry.oId !== item.oId);
        delete pendingRemoval[item.oId];
        const targetRecovery = recoveryMap[item.oId];
        if (targetRecovery) {
            try {
                await clearInboxRecovery(facade.pluginInstance, targetRecovery, true, { removedFromCloud: true, senderId: windowSyncId });
                clearRecoverySlot(item.oId);
            } catch (error) {
                showMessage(recoveryMessage(error), 5000);
            }
        } else {
            publishInboxRecoverySync({ type: "cleared", shorthandId: item.oId, map: recoveryMap, removedFromCloud: true }, { senderId: windowSyncId });
        }
        if (duplicate?.item.oId === item.oId) duplicate = null;
    } catch (error) {
        showMessage(recoveryMessage(error), 5000);
    } finally {
        busyId = "";
    }
}
</script>

{#if checked && available}
    <div class="glean-inbox" role="region" aria-labelledby={titleId} aria-busy={Boolean(busyId)}>
        <button type="button" class="glean-inbox__toggle" aria-expanded={expanded} aria-controls={contentId} onclick={() => (expanded = !expanded)}>
            <span id={titleId} class="glean-meta-icon"><svg class="glean-icon glean-icon--sm" aria-hidden="true"><use href="#iconGleanInbox" /></svg>{t(i18n, "inbox.title")}</span>
            <span class="glean-inbox__count">{items.length}</span>
            <span class="glean-inbox__spacer"></span>
            <span class="glean-inbox__arrow" aria-hidden="true"><svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href={expanded ? "#iconGleanArrowDown" : "#iconGleanArrowRight"} /></svg></span>
        </button>
        {#if expanded}
            <div id={contentId} role="group" aria-labelledby={titleId}>
                {#if items.length === 0}
                    <div class="glean-inbox__empty" role="status">{t(i18n, "inbox.empty")}</div>
                {:else}
                    {#each items as item (item.oId)}
                        <div class="glean-inbox__item" aria-busy={busyId === item.oId}>
                            <div class="glean-inbox__body">
                                <div class="glean-inbox__title" title={item.shorthandTitle || item.shorthandURL || t(i18n, "panel.untitled")}>{item.shorthandTitle || item.shorthandURL || t(i18n, "panel.untitled")}</div>
                                {#if item.shorthandURL}
                                    <div class="glean-inbox__url" title={item.shorthandURL}>{item.shorthandURL}</div>
                                {/if}
                            </div>
                            <div class="glean-inbox__ops">
                                <button type="button" class="glean-cap-btn" aria-busy={busyId === item.oId} disabled={Boolean(busyId) || Boolean(unknownRecovery[item.oId])} onclick={() => pendingRemoval[item.oId] ? void dismiss(item) : void migrate(item)}>
                                    {t(i18n, pendingRemoval[item.oId] ? "inbox.retryCloudRemoval" : pendingCapture[item.oId] ? "inbox.retryCapture" : unknownRecovery[item.oId] ? "inbox.recoveryUnknownShort" : "inbox.migrate")}
                                </button>
                                <button type="button" class="glean-inbox__dismiss" aria-busy={busyId === item.oId} disabled={Boolean(busyId)} title={t(i18n, "inbox.dismiss")} aria-label={t(i18n, "inbox.dismiss")} onclick={() => void dismiss(item)}><svg class="glean-icon" aria-hidden="true"><use href="#iconGleanClose" /></svg></button>
                            </div>
                        </div>
                        {#if pendingRemoval[item.oId]}
                            <div class="glean-inbox__duplicate" role="group" aria-label={t(i18n, "inbox.cloudRemoveFailed")}>
                                <span role="alert">{t(i18n, "inbox.cloudRemoveFailed")}</span>
                                <button type="button" class="glean-op-btn" onclick={() => facade.openReadingDocument(pendingRemoval[item.oId])}>{t(i18n, "inbox.openExisting")}</button>
                            </div>
                        {/if}
                        {#if pendingCapture[item.oId]}
                            <div class="glean-inbox__duplicate" role="group" aria-label={t(i18n, "inbox.recoveryCaptureFailed")}>
                                <span role="alert">{t(i18n, "inbox.recoveryCaptureFailed")}</span>
                                <button type="button" class="glean-op-btn" onclick={() => facade.openReadingDocument(pendingCapture[item.oId])}>{t(i18n, "inbox.openExisting")}</button>
                            </div>
                        {/if}
                        {#if unknownRecovery[item.oId]}
                            <div class="glean-inbox__duplicate" role="group" aria-label={t(i18n, "inbox.recoveryUnknown")}>
                                <span role="alert">{t(i18n, "inbox.recoveryUnknown")}</span>
                            </div>
                        {/if}
                        {#if duplicate?.item.oId === item.oId}
                            <div class="glean-inbox__duplicate" role="group" aria-label={t(i18n, "inbox.duplicate")}>
                                <span role="status">{t(i18n, "inbox.duplicate")}</span>
                                <button type="button" class="glean-op-btn" onclick={() => duplicate && facade.openReadingDocument(duplicate.existingId)}>{t(i18n, "inbox.openExisting")}</button>
                                <button type="button" class="glean-op-btn" disabled={Boolean(busyId)} onclick={() => void migrate(item, true)}>{t(i18n, "inbox.keepDuplicate")}</button>
                                <button type="button" class="glean-op-btn" onclick={() => (duplicate = null)}>{t(i18n, "action.cancel")}</button>
                            </div>
                        {/if}
                    {/each}
                    {#if hasMore}
                        <div class="glean-inbox__more" style="margin-top: 8px; text-align: center;">
                            <button type="button" class="glean-btn glean-btn--ghost glean-btn--sm" aria-busy={loadingMore} disabled={loadingMore} onclick={() => void loadMore()}>
                                {loadingMore ? t(i18n, "panel.loading") : t(i18n, "inbox.loadMore")}
                            </button>
                        </div>
                    {/if}
                {/if}
            </div>
        {/if}
    </div>
{/if}

<style>
    /* 样式集中在 src/index.scss（设计系统） */
</style>
