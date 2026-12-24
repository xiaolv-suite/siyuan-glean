<script lang="ts">
    import { t, type I18nBundle } from "../libs/i18n";

    interface Props {
        i18n: I18nBundle;
        busy?: boolean;
        saving?: boolean;
        onSaveClose: () => void;
        onDiscard: () => void;
        onKeep: () => void;
    }

    let { i18n, busy = false, saving = false, onSaveClose, onDiscard, onKeep }: Props = $props();
</script>

<div
    class="glean-dirty-close-bar"
    role="group"
    aria-label={t(i18n, "dialog.unsavedChanges")}
    style="display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;width:100%;padding:6px 0;"
>
    <span style="margin-right:auto;font-size:12px;color:var(--glean-ink-2);">{t(i18n, "dialog.unsavedChanges")}</span>
    <button type="button" class="glean-btn glean-btn--ghost" disabled={saving} onclick={onKeep}>{t(i18n, "dialog.keepEditing")}</button>
    <button type="button" class="glean-btn glean-btn--ghost" disabled={saving} onclick={onDiscard}>{t(i18n, "dialog.discardChanges")}</button>
    <button type="button" class="glean-btn glean-btn--pri" disabled={busy || saving} aria-busy={saving} onclick={onSaveClose}>{t(i18n, "dialog.saveAndClose")}</button>
</div>
