<script lang="ts">
    import type { ComponentProps } from "svelte";
    import ClipRankControls from "../ui/ClipRankControls.svelte";

    type RankProps = ComponentProps<typeof ClipRankControls>;
    let { initialProps }: { initialProps: RankProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<RankProps>({ ...initialProps });

    export function updateProps(nextProps: RankProps): void {
        currentProps = { ...nextProps };
    }
</script>

<ClipRankControls {...currentProps} />
