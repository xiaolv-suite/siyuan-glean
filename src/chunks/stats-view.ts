/**
 * 「统计与工具」分包入口（v4 二级分包 + 发布体积门禁）：
 * 该分包同时承载「统计回顾」与「今日拾遗」两页——两者是同一个工具中心的两个 tab，
 * 同屏只会渲染其一，因此共用同一份按需加载产物，避免把 90 KB 级的今日拾遗视图常驻主包
 * （主入口 dist/index.js 有 1,344,032 B 的发布体积上限，见 tests/v4-slim-glean-chunks-qa.test.mjs）。
 * 具体挂载哪个视图由宿主传入的 `view` 决定，缺省仍是统计回顾。
 */
import { mount, unmount } from "svelte";
import StatsViewHost from "./StatsViewHost.svelte";
import ResurfaceViewHost from "./ResurfaceViewHost.svelte";
import type { GleanChunkMount } from "../libs/chunk-loader";

const mod: GleanChunkMount = {
    mount(target: HTMLElement, props: Record<string, unknown>) {
        const Host = props?.view === "resurface" ? ResurfaceViewHost : StatsViewHost;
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
(w.__lvChunks ??= {})["siyuan-glean:stats-view"] = mod;
export default mod;
