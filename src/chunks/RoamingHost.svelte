<script lang="ts">
    import type { ComponentProps } from "svelte";
    import RoamingDrawerDialog from "../ui/RoamingDrawerDialog.svelte";

    type DialogProps = ComponentProps<typeof RoamingDrawerDialog>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<RoamingDrawerDialog {...currentProps} />
