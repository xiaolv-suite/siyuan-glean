<script lang="ts">
    import type { ComponentProps } from "svelte";
    import ImportDialog from "../ui/ImportDialog.svelte";

    type DialogProps = ComponentProps<typeof ImportDialog>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<ImportDialog {...currentProps} />
