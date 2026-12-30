/**
 * 工作台壳分包入口（dock-panel）：Dock / 工作台页签 / 桌面弹层 / 移动全屏共用。
 * 统一输出确定性 IIFE，0 require、0 `:has(`；新增分包须同步六处清单。
 */
import { mount, unmount } from "svelte";
import DockPanelHost from "./DockPanelHost.svelte";
import type { GleanChunkMount } from "../libs/chunk-loader";

const mod: GleanChunkMount = {
    mount(target: HTMLElement, props: Record<string, unknown>) {
        const app = mount(DockPanelHost, {
            target,
            props: { initialProps: props as any },
        }) as unknown as { updateProps?: (next: Record<string, unknown>) => void };
        return {
            update(nextProps: Record<string, unknown>) {
                app.updateProps?.(nextProps);
            },
            destroy() {
                void unmount(app as any);
            },
        };
    },
};

const w = window as unknown as { __lvChunks?: Record<string, unknown> };
(w.__lvChunks ??= {})["siyuan-glean:dock-panel"] = mod;
export default mod;
