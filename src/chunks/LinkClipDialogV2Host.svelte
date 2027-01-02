<script lang="ts">
    import type { ComponentProps } from "svelte";
    import LinkClipDialogV2 from "../ui/LinkClipDialogV2.svelte";

    type DialogProps = ComponentProps<typeof LinkClipDialogV2>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<LinkClipDialogV2 {...currentProps} />
