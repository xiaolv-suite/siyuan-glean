<script lang="ts">
/** B 站可选字幕 SESSDATA 配置（Phase 2）：凭据仅经 lv-secret-host 托管，不落明文，不回显。 */
import { onMount } from "svelte";
import { t } from "../libs/i18n";
import { showMessage } from "../libs/notice";
import type { GleanFacade } from "../types";
import { normalizeSessdataInput, sessdataStatus, saveSessdata, clearSessdata } from "../services/link-clip-ext";

interface Props {
    facade: GleanFacade;
    onClose?: () => void;
    registerCloseGuard?: (guard: () => boolean) => () => void;
}

let { facade, onClose, registerCloseGuard }: Props = $props();
const i18n = $derived(facade.i18n);
const instanceId = $props.id();
const idPrefix = `glean-bili-sub-${instanceId}`;
const inputId = `${idPrefix}-input`;
let status = $state<{configured: boolean; source?: string}>({configured: false});
let value = $state("");
let busy = $state(false);
let clearing = $state(false);
let error = $state("");

function refresh(): void {
    status = sessdataStatus();
}

function reasonText(reason?: string): string {
    const known = new Set(["invalid", "empty", "readonly_or_non_admin", "secrets_read_failed", "secret_unverified", "session-unavailable"]);
    const key = `biliSub.error.${known.has(reason || "") ? reason : "generic"}`;
    const text = t(i18n, key);
    return text && text !== key ? text : t(i18n, "biliSub.error.generic");
}

async function save(): Promise<void> {
    if (busy || clearing) return;
    error = "";
    const normalized = normalizeSessdataInput(value);
    if (!normalized.ok) {
        error = reasonText(normalized.reason);
        return;
    }
    busy = true;
    try {
        const result = await saveSessdata(normalized.value);
        if (result.ok) {
            value = "";
            refresh();
            showMessage(t(i18n, "biliSub.saved"), 2600);
        } else {
            error = reasonText(result.reason);
        }
    } finally {
        busy = false;
    }
}

async function clear(): Promise<void> {
    if (busy || clearing) return;
    error = "";
    clearing = true;
    try {
        const result = await clearSessdata();
        if (result.ok) {
            value = "";
            refresh();
            showMessage(t(i18n, "biliSub.cleared"), 2400);
        } else {
            error = reasonText(result.reason);
        }
    } finally {
        clearing = false;
    }
}

onMount(() => {
    refresh();
});
$effect(() => registerCloseGuard?.(() => !busy && !clearing));
</script>

<div class="glean-migrate glean-bili-sub" aria-labelledby={`${idPrefix}-title`}>
    <div class="glean-dlg-head glean-import__head">
        <div>
            <h2 id={`${idPrefix}-title`} class="glean-dlg-head__t">{t(i18n, "biliSub.title")}</h2>
            <div class="glean-dlg-head__sub">{t(i18n, "biliSub.intro")}</div>
        </div>
    </div>
    {#if error}<p class="glean-import__warning" role="alert">{error}</p>{/if}
    <div class="glean-set-group">
        <div class="glean-set-row">
            <div class="glean-set-row__lb">{t(i18n, "biliSub.statusLabel")}</div>
            <div class="glean-set-row__desc" data-bili-sub-status={status.configured ? "configured" : "missing"} role="status">
                {status.configured ? t(i18n, "biliSub.statusConfigured") : t(i18n, "biliSub.statusMissing")}
            </div>
        </div>
        <div class="glean-set-row glean-import__field">
            <label class="glean-set-row__lb" for={inputId}>{t(i18n, "biliSub.label")}</label>
            <input id={inputId} class="glean-mini-input" type="password" autocomplete="off" spellcheck="false" placeholder={t(i18n, "biliSub.placeholder")} bind:value={value} disabled={busy || clearing} />
            <div class="glean-set-row__desc">{t(i18n, "biliSub.note")}</div>
        </div>
    </div>
    <div class="glean-migrate__ops glean-migrate__ops--footer">
        {#if onClose}<button class="glean-btn glean-btn--ghost" disabled={busy || clearing} onclick={onClose}>{t(i18n, "action.close")}</button>{/if}
        <button class="glean-btn glean-btn--ghost" disabled={busy || clearing || !status.configured} onclick={() => void clear()}>{clearing ? t(i18n, "biliSub.clearing") : t(i18n, "biliSub.clear")}</button>
        <button class="glean-btn glean-btn--pri" disabled={busy || clearing || !value.trim()} aria-busy={busy} onclick={() => void save()}>{busy ? t(i18n, "biliSub.saving") : t(i18n, "biliSub.save")}</button>
    </div>
</div>

<style>
    .glean-bili-sub { display: grid; gap: var(--glean-space-2); }
    .glean-bili-sub .glean-import__warning { margin: 0; overflow-wrap: anywhere; }
    @media (max-width: 560px) { .glean-bili-sub :is(button, input) { min-height: 44px; } }
</style>
