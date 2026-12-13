import { mount, unmount } from "svelte";
import AiThinkingHost from "./AiThinkingHost.svelte";
import ClipRankHost from "./ClipRankHost.svelte";
import ReaderDialogsHost from "./ReaderDialogsHost.svelte";
import ReaderTabHost from "./ReaderTabHost.svelte";
import ReadingPositionHost from "./ReadingPositionHost.svelte";
import type { GleanChunkMount } from "../libs/chunk-loader";

const mod: GleanChunkMount = {
    mount(target: HTMLElement, props: Record<string, unknown>) {
        const Host = (
            props?.kind === "reader"
                ? ReaderTabHost
                : props?.kind === "ai-thinking"
                    ? AiThinkingHost
                    : props?.kind === "rank-controls"
                        ? ClipRankHost
                        : props?.kind === "reading-position" ? ReadingPositionHost : ReaderDialogsHost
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
(w.__lvChunks ??= {})["reader-dialogs"] = mod;
export default mod;
