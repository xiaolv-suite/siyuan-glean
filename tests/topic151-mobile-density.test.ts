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
import { keepNonLegacyWarnings } from "./helpers/svelte-legacy-warnings.mjs";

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

    // 顶栏 48 / 筛选摘要 ≥48 / 触发器真实 44（T-P1-12 收口 doc#280）
    assert.match(style, /\.glean-panel--mobile\.glean-gm-shell \.glean-mobile-topbar\s*\{[^}]*height:\s*48px !important;[^}]*min-height:\s*48px !important;[^}]*box-sizing:\s*border-box;/s);
    assert.match(style, /\.glean-panel--mobile \.glean-mobile-filter-summary\s*\{[^}]*height:\s*auto;[^}]*min-height:\s*48px;/s);
    assert.match(style, /\.glean-panel--mobile \.glean-mobile-filter-trigger\s*\{[^}]*height:\s*44px !important;[^}]*min-height:\s*44px !important;/s);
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
    const result = compile(dockSrc, { filename: "DockPanel.svelte", generate: "client", warningFilter: keepNonLegacyWarnings });
    assert.deepEqual(result.warnings, [], "DockPanel.svelte 编译必须无警告");
    const css = result.css?.code ?? "";
    assert.match(css, /@media \(max-width: 640px\)/);
    assert.match(css, /@container glean-workbench \(max-width: 340px\)/);
    assert.match(css, /\.glean-panel--mobile\.glean-gm-shell \.glean-mobile-topbar/);
    assert.match(css, /\.glean-panel--mobile\.glean-gm-shell \.glean-card__foot-right \.glean-action-popover__trigger::after/);
    assert.doesNotMatch(css, /:has\(/);
    assert.doesNotMatch(css, /:root\b/);
});

// M-Glean：移动端禁自动弹键盘 / 顶栏收紧 / 搜索与安全区修复静态契约
test("M-Glean：移动端自动聚焦守卫覆盖 QA 面板、批注编辑器、作者编辑与搜索初始态", () => {
    const guard = readFileSync(resolve(root, "src/libs/mobile-focus-guard.ts"), "utf8");
    assert.match(guard, /export function shouldAutoFocusOnOpen\(\): boolean/);
    assert.match(guard, /pointer: coarse/);
    assert.match(guard, /max-width: 680px/);

    const qa = readFileSync(resolve(root, "src/ui/LibraryQaPanel.svelte"), "utf8");
    assert.match(qa, /import \{ shouldAutoFocusOnOpen \} from "\.\.\/libs\/mobile-focus-guard";/);
    assert.match(qa, /if \(shouldAutoFocusOnOpen\(\)\) inputEl\?\.focus\(\);\s*\n\s*else rootEl\?\.focus\(\{ preventScroll: true \}\);/);
    assert.match(qa, /class="glean-qa-panel"[\s\S]*?tabindex="-1"/);

    const ann = readFileSync(resolve(root, "src/ui/AnnotationEditorDialog.svelte"), "utf8");
    assert.match(ann, /import \{ shouldAutoFocusOnOpen \} from "\.\.\/libs\/mobile-focus-guard";/);
    assert.equal((ann.match(/shouldAutoFocusOnOpen\(\)/g) ?? []).length >= 2, true);
    assert.match(ann, /if \(shouldAutoFocusOnOpen\(\)\) textareaEl\?\.focus\(\{ preventScroll: true \}\);\s*\n\s*else el\.focus\(\{ preventScroll: true \}\);/);
    // HIGH#3：两个 effect 的 tick/setTimeout 聚焦都必须可取消（cleanup 清 timer + active 守卫），防止 A -> null -> A 重开抢焦点
    assert.equal((ann.match(/let timer: number \| undefined;/g) ?? []).length >= 2, true);
    assert.equal((ann.match(/window\.clearTimeout\(timer\)/g) ?? []).length, 2);
    assert.equal((ann.match(/if \(!active\) return;/g) ?? []).length >= 2, true);
    assert.equal((ann.match(/active = false;\s*\n\s*if \(timer !== undefined\) \{/g) ?? []).length >= 2, true);

    const author = readFileSync(resolve(root, "src/ui/AuthorEditor.svelte"), "utf8");
    assert.match(author, /if \(mounted && isCurrent\(\) && docId === id && shouldAutoFocusOnOpen\(\)\) input\?\.focus\(\);/);

    assert.match(dockSrc, /let searchOpen = \$state\(false\);/);
    assert.match(dockSrc, /class="glean-btn glean-btn--pri glean-btn--xs glean-gm-mobile-cap-btn" title=\{t\(i18n, "nav\.captureArticle"\)\} aria-label=\{t\(i18n, "nav\.captureArticle"\)\}/);
    assert.match(dockSrc, /class="glean-gm-mobile-cap-btn__label">\+ \{t\(i18n, "nav\.captureArticle"\)\}<\/span>/);
});

test("M-Glean：顶栏 44×44 紧凑图标钮 + 窄屏防压缩 + 搜索/粘性页脚安全区样式", () => {
    const scss = readFileSync(resolve(root, "src/index.scss"), "utf8");
    assert.match(scss, /\.glean-mobile-topbar \.glean-gm-mobile-cap-btn \{[^}]*width: 44px !important;[^}]*min-width: 44px !important;[^}]*height: 44px !important;[^}]*overflow: visible !important;/s);
    assert.match(scss, /\.glean-gm-mobile-cap-btn__label \{\s*\n\s*display: none !important;/);
    assert.match(scss, /\.glean-mobile-topbar > button \{\s*\n\s*flex-shrink: 0 !important;/);
    assert.match(scss, /@media \(max-width: 360px\) \{\s*\n\s*\.glean-mobile-topbar__copy \{\s*\n\s*min-width: 0 !important;/);
    assert.match(scss, /\.glean-mobile-topbar__sub \{\s*\n\s*font-size: 12px !important;[\s\S]*?white-space: nowrap !important;/);
    // HIGH#1：不得出现 SCSS 嵌套导致编译后双重 `.glean-panel--mobile.glean-gm-shell .glean-panel--mobile.glean-gm-shell` 死选择器
    assert.doesNotMatch(scss, /\.glean-panel--mobile\.glean-gm-shell\s+\.glean-panel--mobile\.glean-gm-shell/);
    // MINOR：≤430px 顶栏 padding/gap 仅在一处（主包 index.scss）维护，dock-panel 分包不再覆写，避免等特异性互相覆盖
    assert.match(scss, /@media \(max-width: 430px\) \{[\s\S]*?\.glean-mobile-topbar \{\s*\n\s*padding: 4px 6px !important;\s*\n\s*gap: 2px !important;/);
    assert.doesNotMatch(dockSrc, /\.glean-panel--mobile\.glean-gm-shell \.glean-mobile-topbar \{[^}]*padding:/);
    assert.doesNotMatch(dockSrc, /\.glean-panel--mobile\.glean-gm-shell \.glean-mobile-topbar \{[^}]*gap:/);

    const imp = readFileSync(resolve(root, "src/ui/ImportDialog.svelte"), "utf8");
    assert.match(imp, /\.glean-import-progress__check \{[^}]*flex-wrap: wrap;[^}]*min-width: 0;/s);
    assert.match(imp, /\.glean-import-progress__check span \{[^}]*min-width: 0;[^}]*overflow-wrap: anywhere;/s);

    const flash = readFileSync(resolve(root, "src/ui/FlashcardDialog.svelte"), "utf8");
    assert.match(flash, /\.glean-flashcard__actions--footer \{[^}]*padding-bottom: max\(var\(--glean-space-2\), env\(safe-area-inset-bottom, 0px\)\);/s);
    assert.match(flash, /\.glean-flashcard \{ padding: var\(--glean-space-4\) var\(--glean-space-3\) var\(--glean-space-5\); \}/);
    assert.doesNotMatch(flash, /\.glean-flashcard \{ padding: var\(--glean-space-4\) var\(--glean-space-3\) calc\(var\(--glean-space-5\) \+ env/);

    const fmt = readFileSync(resolve(root, "src/ui/FormattingDialog.svelte"), "utf8");
    assert.match(fmt, /\.glean-formatting__toolbar--footer \{[^}]*padding-bottom: max\(var\(--glean-space-2\), env\(safe-area-inset-bottom, 0px\)\);/s);
    assert.match(fmt, /\.glean-formatting \{ padding: var\(--glean-space-3\); padding-bottom: var\(--glean-space-4\); \}/);
    assert.doesNotMatch(fmt, /padding-bottom: calc\(var\(--glean-space-4\) \+ env\(safe-area-inset-bottom/);

    // HIGH#2：`.glean-highlights__search-wrap` 全仓零引用（实际模板用 `.glean-search.glean-gm-search-field`），回退无效 32px 改动
    const hlScss = readFileSync(resolve(root, "src/styles/components/highlights.scss"), "utf8");
    assert.match(hlScss, /\.glean-highlights__search-wrap \{[\s\S]*?input\[type="search"\] \{\s*\n\s*padding-right: 24px;/);
    assert.doesNotMatch(hlScss, /\.glean-highlights__search-wrap \{[\s\S]*?input\[type="search"\] \{\s*\n\s*padding-right: 32px;/);
    const statsScss = readFileSync(resolve(root, "src/styles/components/stats.scss"), "utf8");
    assert.match(statsScss, /\.glean-stats__completed-search \{[\s\S]*?\.glean-stats__field \{\s*\n\s*min-height: 32px;\s*\n\s*padding: 4px 36px 4px 12px;/);

    // MINOR：主包陈旧被遮蔽的 formatting/flashcard 安全区规则已清理，仅保留 backup/migrate
    assert.doesNotMatch(scss, /\.glean-formatting,\s*\n\s*\.glean-backup,\s*\n\s*\.glean-flashcard \{/);
});
