<script lang="ts">
    import type { ComponentProps } from "svelte";
    import WorkbenchPreview from "../ui/WorkbenchPreview.svelte";

    type PreviewProps = ComponentProps<typeof WorkbenchPreview>;
    let { initialProps }: { initialProps: PreviewProps } = $props();
    // 预览 props 含 entry 对象与回调；用 raw 避免深度代理影响对象身份与性能。
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<PreviewProps>({ ...initialProps });

    export function updateProps(nextProps: PreviewProps): void {
        currentProps = { ...nextProps };
    }
</script>

<WorkbenchPreview {...currentProps} />
