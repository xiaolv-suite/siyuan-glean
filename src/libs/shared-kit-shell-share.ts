/**
 * W5-B2 路径 C 第三轮（glean 共享 kit 库去重）：
 * 主包启动时把内联的 lv-ui-prefs 写入 canonical sharedSlots（plugin.siyuan-glean.lv-ui-prefs），
 * 供 dock-panel 分包（DockPanel.svelte）的虚拟代理读取，避免该分包再内联一份 lv-ui-prefs。
 *
 * 约束：只共享 dock-panel 图实际消费的值导出（resolveEffectiveMotion）；不新增任何 window 字符串全局键 / __LV_*__ 全局。
 */
import { writeSharedSlot } from "./core/lv-shared-slots";
import { GLEAN_UI_PREFS_SHARED_SLOT } from "./shared-kit-shared-slot";
import { resolveEffectiveMotion } from "./lv-ui-prefs";

export const gleanSharedKitRegistries: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    [GLEAN_UI_PREFS_SHARED_SLOT, { resolveEffectiveMotion }],
];

/** 主包 index.js 启动时同步执行（模块顶层副作用）；幂等，重复调用只是覆盖同 owner 同版本槽。 */
export function installGleanSharedKitSlots(): void {
    const host = (typeof globalThis !== "undefined" ? globalThis : window) as unknown as Record<string | symbol, unknown>;
    for (const [slot, value] of gleanSharedKitRegistries) {
        try {
            writeSharedSlot(host, slot, value, { ownerId: "siyuan-glean", version: 1 });
        } catch (err) {
            /* 共享槽写入失败不阻塞主包启动；dock-panel 代理会按缺失降级 */
            console.warn(`[siyuan-glean] shared slot write failed: ${slot}`, err);
        }
    }
}

installGleanSharedKitSlots();
