// W5-B3 Stage B: lv-notice-kit 将写锁/日记分区实现下沉 lv-kit-compass-daily；
// Node 测试默认不加载浏览器 chunk，这里预注册 official public 分包到 __LV_KIT_CHUNKS__，
// 让 withDocLock 等入口在单测中走同一份 daily 实现（不改变生产加载路径）。
import { createRequire } from "node:module";
import { resolve } from "node:path";
const req = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "..");
try {
  req(resolve(root, "public/lv-kit-compass-daily.js"));
} catch {
  /* 分包缺失由各测试断言暴露 */
}
globalThis.__LV_KIT_CHUNKS__ = globalThis.__LV_KIT_CHUNKS__ || {};
