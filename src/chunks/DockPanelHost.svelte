<script lang="ts">
    /**
     * 工作台壳宿主（懒分包 dock-panel）：DockPanel 约 294 KB 源码及读库/筛选/批量/导出等
     * 低频逻辑只在真正打开 Dock、工作台页签或弹层时加载，主入口不再静态携带。
     * props 由分包加载器经 updateProps 更新（对象身份可变化，不能依赖引用不变）。
     */
    import type { ComponentProps } from "svelte";
    import DockPanel from "../ui/DockPanel.svelte";

    type DockPanelProps = ComponentProps<typeof DockPanel>;
    type DockPanelHostProps = DockPanelProps & { kind?: string };

    let { initialProps }: { initialProps: DockPanelHostProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DockPanelHostProps>({ ...initialProps });

    export function updateProps(nextProps: DockPanelHostProps): void {
        currentProps = { ...nextProps };
    }
</script>

<DockPanel
    facade={currentProps.facade}
    initialPreviewId={currentProps.initialPreviewId}
    initialView={currentProps.initialView}
    tabId={currentProps.tabId}
    onClose={currentProps.onClose}
/>
