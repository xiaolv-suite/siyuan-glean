/** Phase 2 扩展懒分包：B站可选字幕 API + SESSDATA 配置弹窗（保持主包/既有分包零膨胀）。 */
import { mount, unmount } from "svelte";
import LinkClipExtHost from "../ui/LinkClipExtHost.svelte";
import type { GleanChunkMount } from "../libs/chunk-loader";
import { linkClipExtApi } from "../services/link-clip-ext";

const mod = {
    mount(target: HTMLElement, props: Record<string, unknown>) {
        const app = mount(LinkClipExtHost, {
            target,
            props: props as any,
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
    api: linkClipExtApi,
} satisfies GleanChunkMount & { api: typeof linkClipExtApi };

const w = window as unknown as { __lvChunks?: Record<string, unknown> };
(w.__lvChunks ??= {})["siyuan-glean:link-clip-ext"] = mod;
export default mod;
