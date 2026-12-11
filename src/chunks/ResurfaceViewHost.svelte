<script lang="ts">
    import type { ComponentProps } from "svelte";
    import ResurfaceView from "../ui/ResurfaceView.svelte";

    type ViewProps = ComponentProps<typeof ResurfaceView>;
    let { initialProps }: { initialProps: ViewProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<ViewProps>({ ...initialProps });

    export function updateProps(nextProps: ViewProps): void {
        currentProps = { ...nextProps };
    }
</script>

<ResurfaceView {...currentProps} />
