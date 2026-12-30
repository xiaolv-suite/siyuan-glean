import { mount, unmount } from "svelte";
import AnnotationEditorHost from "./AnnotationEditorHost.svelte";
import type { GleanChunkMount } from "../libs/chunk-loader";

const mod: GleanChunkMount = {
    mount(target: HTMLElement, props: Record<string, unknown>) {
        const app = mount(AnnotationEditorHost, {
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
(w.__lvChunks ??= {})["siyuan-glean:annotation-editor"] = mod;
export default mod;
