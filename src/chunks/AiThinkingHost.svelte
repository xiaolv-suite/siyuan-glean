<script lang="ts">
    import type { ComponentProps } from "svelte";
    import AiThinkingCard from "../ui/AiThinkingCard.svelte";

    type ThinkingProps = ComponentProps<typeof AiThinkingCard>;
    let { initialProps }: { initialProps: ThinkingProps } = $props();
    // signal 为 AbortSignal，禁止 $state 深度代理。
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<ThinkingProps>({ ...initialProps });

    export function updateProps(nextProps: ThinkingProps): void {
        currentProps = { ...nextProps };
    }
</script>

<AiThinkingCard {...currentProps} />
