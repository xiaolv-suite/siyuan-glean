<script lang="ts">
    import type { ComponentProps } from "svelte";
    import MigrateDialog from "../ui/MigrateDialog.svelte";

    type DialogProps = ComponentProps<typeof MigrateDialog>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<MigrateDialog {...currentProps} />
