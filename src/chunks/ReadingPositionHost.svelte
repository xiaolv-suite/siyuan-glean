<script lang="ts">
    import type { ComponentProps } from "svelte";
    import ReadingPositionControls from "../ui/ReadingPositionControls.svelte";

    type PositionProps = ComponentProps<typeof ReadingPositionControls>;
    let { initialProps }: { initialProps: PositionProps } = $props();
    // host 是真实 DOM 节点、facade 含插件实例，禁止 $state 深度代理。
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<PositionProps>({ ...initialProps });

    export function updateProps(nextProps: PositionProps): void {
        currentProps = { ...nextProps };
    }
</script>

<ReadingPositionControls {...currentProps} />
