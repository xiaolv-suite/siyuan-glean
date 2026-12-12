<script lang="ts">
    import type { ComponentProps } from "svelte";
    import InboxSection from "../ui/InboxSection.svelte";

    type InboxProps = ComponentProps<typeof InboxSection>;
    let { initialProps }: { initialProps: InboxProps } = $props();
    // facade 含插件实例/回调，raw 状态避免 $state 深层代理。
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<InboxProps>({ ...initialProps });

    export function updateProps(nextProps: InboxProps): void {
        currentProps = { ...nextProps };
    }
</script>

<InboxSection {...currentProps} />
