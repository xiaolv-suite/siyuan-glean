<script lang="ts">
    import type { ComponentProps } from "svelte";
    import LinkClipDialog from "../ui/LinkClipDialog.svelte";

    type DialogProps = ComponentProps<typeof LinkClipDialog>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<LinkClipDialog {...currentProps} />
