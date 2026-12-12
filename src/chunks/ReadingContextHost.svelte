<script lang="ts">
    import type { ComponentProps } from "svelte";
    import ReadingContext from "../ui/ReadingContext.svelte";

    type ContextProps = ComponentProps<typeof ReadingContext>;
    let { initialProps }: { initialProps: ContextProps } = $props();
    // facade 含插件实例/回调，raw 状态避免 $state 深层代理。
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<ContextProps>({ ...initialProps });

    export function updateProps(nextProps: ContextProps): void {
        currentProps = { ...nextProps };
    }
</script>

<ReadingContext {...currentProps} />
