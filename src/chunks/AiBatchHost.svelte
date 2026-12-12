<script lang="ts">
    import type { ComponentProps } from "svelte";
    import AiBatchPanel from "../ui/AiBatchPanel.svelte";

    type PanelProps = Omit<ComponentProps<typeof AiBatchPanel>, "open"> & {
        open?: boolean;
        onOpenChange?: (next: boolean) => void;
    };

    let { initialProps }: { initialProps: PanelProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<PanelProps>({ ...initialProps });
    // svelte-ignore state_referenced_locally
    let localOpen = $state(Boolean(initialProps.open));

    export function updateProps(nextProps: PanelProps): void {
        currentProps = { ...nextProps };
        localOpen = Boolean(nextProps.open);
    }

    $effect(() => {
        if (!localOpen && currentProps.open) {
            currentProps.onOpenChange?.(false);
        }
    });
</script>

<AiBatchPanel
    facade={currentProps.facade}
    bind:open={localOpen}
    docIds={currentProps.docIds}
    docTitles={currentProps.docTitles}
/>
