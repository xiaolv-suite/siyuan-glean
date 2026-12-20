/**
 * topic#151 移动端密度 v1（拾遗第二批）静态与编译门禁：
 * 移动覆盖只进入 dock-panel 懒分包 CSS（不涨主包 index.css 预算），
 * 限定 @media (max-width:640px) + .glean-panel--mobile 作用域，422 热区走真实 ::after 高度，
 * 不带 :has(、不改 :root、不使用会被 1px 边框 border-box 吃掉的 inset:-5px 0。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compile } from "svelte/compiler";

const root = resolve(import.meta.dirname, "..");
const dockSrc = readFileSync(resolve(root, "src/ui/DockPanel.svelte"), "utf8");
const styleMatch = /<style>([\s\S]*?)<\/style>/.exec(dockSrc);
const style = styleMatch?.[1] ?? "";

test("topic#151 拾遗移动端密度：仅 dock-panel 分包媒体块，热区用真实 44px ::after", () => {
    assert.ok(styleMatch, "DockPanel.svelte must keep its style block");
    assert.match(style, /:global\s*\{/, "移动规则通过 :global 注入 dock-panel.css");
    assert.match(style, /@media \(max-width: 640px\)/, "全部移动密度规则必须限定在 ≤640px 媒体查询");
    assert.match(style, /@container glean-workbench \(max-width: 340px\)/, "窄容器/130% 字体使用紧凑按钮间距");
    assert.doesNotMatch(style, /:has\(/, "不得使用 :has(");
    assert.doesNotMatch(style, /:root\b/, "不得写入 :root");
    assert.doesNotMatch(style, /inset\s*:\s*-5px\s+0/, "1px 边框 border-box 下禁止 inset:-5px 0（实际只有 42px）");

    // 顶栏 48 / 筛选摘要 40 / 触发器视觉 34 + 伪元素 44 热区
    assert.match(style, /\.glean-panel--mobile\.glean-gm-shell \.glean-mobile-topbar\s*\{[^}]*height:\s*48px !important;[^}]*min-height:\s*48px !important;[^}]*box-sizing:\s*border-box;/s);
    assert.match(style, /\.glean-panel--mobile \.glean-mobile-filter-summary\s*\{[^}]*height:\s*40px;[^}]*min-height:\s*40px;/s);
    assert.match(style, /\.glean-panel--mobile \.glean-mobile-filter-trigger\s*\{[^}]*height:\s*34px !important;[^}]*min-height:\s*34px !important;/s);
    assert.match(style, /\.glean-panel--mobile \.glean-mobile-filter-trigger::after\s*\{[^}]*top:\s*50%;[^}]*left:\s*-1px;[^}]*right:\s*-1px;[^}]*height:\s*var\(--lv-m-hit,\s*44px\);[^}]*transform:\s*translateY\(-50%\);/s);

    // 卡片 padding 8 10 / gap 6 / 标题两行截断且真实命中 44 / 底部按钮视觉 34 + 44 伪元素
    assert.match(style, /\.glean-panel--mobile\.glean-gm-shell \.glean-list > \.glean-card\s*\{[^}]*padding:\s*8px 10px !important;/s);
    assert.match(style, /\.glean-panel--mobile \.glean-list\s*\{[^}]*gap:\s*6px !important;/s);
    assert.match(style, /\.glean-panel--mobile\.glean-gm-shell \.glean-card__title\s*\{[^}]*min-height:\s*44px !important;[^}]*line-height:\s*17px !important;[^}]*-webkit-line-clamp:\s*2 !important;/s);
    assert.match(style, /\.glean-panel--mobile\.glean-gm-shell \.glean-card__foot-right > \.glean-btn,\s*\.glean-panel--mobile\.glean-gm-shell \.glean-card__foot-right \.glean-action-popover__trigger\s*\{[^}]*height:\s*34px !important;[^}]*min-height:\s*34px !important;/s);
    assert.match(style, /\.glean-panel--mobile\.glean-gm-shell \.glean-card__foot-right \.glean-action-popover__trigger::after\s*\{[^}]*height:\s*var\(--lv-m-hit,\s*44px\);[^}]*transform:\s*translateY\(-50%\);/s);
    assert.match(style, /\.glean-panel--mobile \.glean-list-more \.glean-btn::after\s*\{[^}]*height:\s*var\(--lv-m-hit,\s*44px\);/s);
    assert.match(style, /\.glean-panel--mobile\.glean-gm-shell \.glean-card__meta \.glean-card__site-btn\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*2;[^}]*height:\s*44px !important;/s);
});

test("topic#151 拾遗移动端密度：Svelte 编译无警告且 CSS 无 :has(", () => {
    const result = compile(dockSrc, { filename: "DockPanel.svelte", generate: "client" });
    assert.deepEqual(result.warnings, [], "DockPanel.svelte 编译必须无警告");
    const css = result.css?.code ?? "";
    assert.match(css, /@media \(max-width: 640px\)/);
    assert.match(css, /@container glean-workbench \(max-width: 340px\)/);
    assert.match(css, /\.glean-panel--mobile\.glean-gm-shell \.glean-mobile-topbar/);
    assert.match(css, /\.glean-panel--mobile\.glean-gm-shell \.glean-card__foot-right \.glean-action-popover__trigger::after/);
    assert.doesNotMatch(css, /:has\(/);
    assert.doesNotMatch(css, /:root\b/);
});
