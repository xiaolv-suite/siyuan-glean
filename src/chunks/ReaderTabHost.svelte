<script lang="ts">
    /**
     * 阅读页签宿主（懒分包 reader-dialogs）：ReaderTab 约 357 KB 的模板/逻辑只在
     * 用户真正打开阅读页签时随分包加载，主包不再常驻。
     * tabId 在页签生命周期内不变；updateProps 仅为分包契约对齐（其余宿主同款）。
     */
    import ReaderTab from "../ui/ReaderTab.svelte";
    import type { GleanFacade } from "../types";

    export interface ReaderTabHostProps {
        facade: GleanFacade;
        tabId: string;
    }

    let { initialProps }: { initialProps: ReaderTabHostProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<ReaderTabHostProps>(initialProps);

    export function updateProps(nextProps: ReaderTabHostProps): void {
        currentProps = nextProps;
    }
</script>

<ReaderTab facade={currentProps.facade} tabId={currentProps.tabId} />
