<script lang="ts">
    import type { ComponentProps } from "svelte";
    import StatsView from "../ui/StatsView.svelte";

    type ViewProps = ComponentProps<typeof StatsView>;
    let { initialProps }: { initialProps: ViewProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<ViewProps>({ ...initialProps });

    export function updateProps(nextProps: ViewProps): void {
        currentProps = { ...nextProps };
    }
</script>

<StatsView {...currentProps} />
