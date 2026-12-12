<script lang="ts">
    import ArchiveDialog from "../ui/ArchiveDialog.svelte";
    import RestoreDialog from "../ui/RestoreDialog.svelte";
    import UnregisterDialog from "../ui/UnregisterDialog.svelte";
    import UnregisteredDocsDialog from "../ui/UnregisteredDocsDialog.svelte";
    import type { GleanFacade } from "../types";

    export interface LifecycleDialogHostProps {
        kind: "archive" | "restore" | "unregister" | "unregistered";
        facade: GleanFacade;
        docId?: string;
        onClose?: () => void;
        registerCloseGuard?: (guard: () => boolean) => () => void;
    }

    let { initialProps }: { initialProps: LifecycleDialogHostProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<LifecycleDialogHostProps>({ ...initialProps });

    export function updateProps(nextProps: LifecycleDialogHostProps): void {
        currentProps = { ...nextProps };
    }
</script>

{#if currentProps.kind === "archive"}
    <ArchiveDialog
        facade={currentProps.facade}
        docId={currentProps.docId ?? ""}
        onClose={() => currentProps.onClose?.()}
        registerCloseGuard={currentProps.registerCloseGuard}
    />
{:else if currentProps.kind === "restore"}
    <RestoreDialog
        facade={currentProps.facade}
        docId={currentProps.docId ?? ""}
        onClose={() => currentProps.onClose?.()}
        registerCloseGuard={currentProps.registerCloseGuard}
    />
{:else if currentProps.kind === "unregister"}
    <UnregisterDialog
        facade={currentProps.facade}
        docId={currentProps.docId ?? ""}
        onClose={() => currentProps.onClose?.()}
        registerCloseGuard={currentProps.registerCloseGuard}
    />
{:else}
    <UnregisteredDocsDialog
        facade={currentProps.facade}
        onClose={() => currentProps.onClose?.()}
        registerCloseGuard={currentProps.registerCloseGuard}
    />
{/if}
