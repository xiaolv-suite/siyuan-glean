/**
 * W5-B2 路径 C 第三轮（glean 共享 kit 库去重）：
 * 主包与 dock-panel 懒分包共享同一份 lv-ui-prefs 的 canonical sharedSlots 槽名。
 *
 * 槽挂在既有 canonical 状态树 Symbol.for("xiaolv.runtime.v2") 的 sharedSlots Map 上
 * （由 src/libs/core/lv-shared-slots.ts 管理），不新增任何 window 字符串全局键 / __LV_*__ 全局。
 * 槽命名：plugin.<repo>.<lib>。
 * 写入方：src/libs/shared-kit-shell-share.ts（主包 index.js 启动时同步写入）；
 * 读取方：chunks/dock-panel.js 构建期由 vite.config.ts 的 externalizeGleanSharedKitSlots() 生成的虚拟代理。
 */
export const GLEAN_UI_PREFS_SHARED_SLOT = "plugin.siyuan-glean.lv-ui-prefs";
