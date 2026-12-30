import { mount, unmount } from "svelte";
import InboxHost from "./InboxHost.svelte";
import ReadingContextHost from "./ReadingContextHost.svelte";
import WorkbenchPreviewHost from "./WorkbenchPreviewHost.svelte";
import type { GleanChunkMount } from "../libs/chunk-loader";

const mod: GleanChunkMount = {
    mount(target: HTMLElement, props: Record<string, unknown>) {
        const Host = (
            props?.kind === "reading-context"
                ? ReadingContextHost
                : props?.kind === "inbox" ? InboxHost : WorkbenchPreviewHost
        ) as any;
        const app = mount(Host, {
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
(w.__lvChunks ??= {})["siyuan-glean:workbench-preview"] = mod;
export default mod;
