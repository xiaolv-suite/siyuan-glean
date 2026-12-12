<script lang="ts">
    import type { ComponentProps } from "svelte";
    import HighlightView from "../ui/HighlightView.svelte";

    type ViewProps = ComponentProps<typeof HighlightView>;
    let { initialProps }: { initialProps: ViewProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<ViewProps>({ ...initialProps });

    export function updateProps(nextProps: ViewProps): void {
        currentProps = { ...nextProps };
    }
</script>

<HighlightView {...currentProps} />
