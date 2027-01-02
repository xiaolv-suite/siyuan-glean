/** Phase 2 URL 链接剪藏增强对话框独立懒分包（严禁抬高 Phase 1 link-clip 基线）。 */
import { mount, unmount } from "svelte";
import LinkClipDialogV2Host from "./LinkClipDialogV2Host.svelte";
import type { GleanChunkMount } from "../libs/chunk-loader";

const mod: GleanChunkMount = {
    mount(target: HTMLElement, props: Record<string, unknown>) {
        const app = mount(LinkClipDialogV2Host, {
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
(w.__lvChunks ??= {})["siyuan-glean:link-clip-v2"] = mod;
export default mod;
