/**
 * W5-B2 路径 C 第三轮：glean 主包 ↔ dock-panel 懒分包共享 lv-ui-prefs（canonical sharedSlots）。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { GLEAN_UI_PREFS_SHARED_SLOT } from "../src/libs/shared-kit-shared-slot.ts";
import { peekSharedSlot } from "../src/libs/core/lv-shared-slots.ts";
import * as lvUiPrefs from "../src/libs/lv-ui-prefs.ts";

const ROOT = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

test("槽名遵循 plugin.<repo>.<lib>，主包 index.ts 启动时同步写入 canonical sharedSlots（无新增字符串全局键）", () => {
    assert.equal(GLEAN_UI_PREFS_SHARED_SLOT, "plugin.siyuan-glean.lv-ui-prefs");
    const config = read("vite.config.ts");
    const slotFile = read("src/libs/shared-kit-shared-slot.ts");
    const shareFile = read("src/libs/shared-kit-shell-share.ts");
    const indexSrc = read("src/index.ts");

    assert.ok(slotFile.includes(`"${GLEAN_UI_PREFS_SHARED_SLOT}"`));
    assert.ok(config.includes(GLEAN_UI_PREFS_SHARED_SLOT));
    assert.ok(config.includes("externalizeGleanSharedKitSlots"));
    assert.ok(config.includes("resolveEffectiveMotion"));
    assert.ok(shareFile.includes("resolveEffectiveMotion"));
    assert.ok(shareFile.includes("writeSharedSlot"));
    assert.equal(/__LV_[A-Z0-9_]+__/.test(shareFile), false, "共享槽写入器不得新增 __LV_*__ 全局");
    assert.equal(/window\.__/.test(shareFile), false, "共享槽写入器不得新增 window 字符串全局键");
    assert.ok(indexSrc.includes('import "./libs/shared-kit-shell-share"'));
    assert.ok(
        indexSrc.indexOf('import "./libs/shared-kit-shell-share"') < indexSrc.indexOf("class LvGleanPlugin"),
        "共享槽写入必须在主包插件类定义/实例化前静态导入",
    );
});

test("主包写入后 canonical 槽位可读到 dock-panel 实际消费的 resolveEffectiveMotion（与模块同引用）", async () => {
    await import("../src/libs/shared-kit-shell-share.ts");
    const kit = peekSharedSlot<Record<string, unknown>>(
        globalThis as unknown as Record<string | symbol, any>,
        GLEAN_UI_PREFS_SHARED_SLOT,
    );
    assert.ok(kit && typeof kit === "object", "主包启动后 slot 必须存在");
    assert.equal(typeof kit.resolveEffectiveMotion, "function");
    assert.equal(kit.resolveEffectiveMotion, lvUiPrefs.resolveEffectiveMotion, "槽内实现必须与主包模块同引用");
});

test("构建产物：dock-panel.js 不再内联 lv-ui-prefs，改为读取共享槽；主包保留唯一实现并写槽", () => {
    const dist = join(ROOT, "dist");
    const dockPath = join(dist, "chunks/dock-panel.js");
    if (!existsSync(dockPath)) return;
    const dock = readFileSync(dockPath, "utf8");
    const index = read("dist/index.js");
    const prefsUniqueMarker = "lv_ui_prefs_v1";
    assert.ok(index.includes(prefsUniqueMarker), "主包应保留唯一一份 lv-ui-prefs 实现");
    assert.ok(index.includes(GLEAN_UI_PREFS_SHARED_SLOT), "主包应写入 canonical 槽名");
    assert.ok(dock.includes(GLEAN_UI_PREFS_SHARED_SLOT), "dock-panel.js 应读取 canonical 槽名");
    assert.equal(dock.includes(prefsUniqueMarker), false, "dock-panel.js 不得再内联 lv-ui-prefs 实现");
    assert.equal(dock.includes("lv-ui-prefs-updated"), false, "dock-panel.js 不得再内联 lv-ui-prefs 事件实现");
});
