<script lang="ts">
    import type { ComponentProps } from "svelte";
    import QuoteCardDialog from "../ui/QuoteCardDialog.svelte";

    type DialogProps = ComponentProps<typeof QuoteCardDialog>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<QuoteCardDialog {...currentProps} />
