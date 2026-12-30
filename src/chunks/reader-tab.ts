import { mount, unmount } from "svelte";
import ReaderTabHost from "./ReaderTabHost.svelte";
import type { GleanChunkMount } from "../libs/chunk-loader";

/** 阅读页签独立懒分包：ReaderTab（约 350 KB 源码）不再与弹窗类共用 reader-dialogs.js。 */
const mod: GleanChunkMount = {
    mount(target: HTMLElement, props: Record<string, unknown>) {
        const app = mount(ReaderTabHost, {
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
(w.__lvChunks ??= {})["siyuan-glean:reader-tab"] = mod;
export default mod;
