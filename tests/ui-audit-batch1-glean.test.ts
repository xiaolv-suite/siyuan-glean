/**
 * UI 专项审计（Batch 1）小驴拾遗 P0/P1 回归门禁测试：
 * 1. ImportDialog (.glean-import) 纵向滚动与底部「开始导入」可见性
 * 2. 760px 断点双向导航（窄 TabCanvas < 760px 显示顶部导航，宽 Dock >= 760px 保持单列与顶部导航）
 * 3. forced-colors: active 下 .glean-icon / svg 不被涂成 background: currentColor 实心块
 * 4. icons.ts 所有线性 <symbol> 的描边子路径显式带 fill="none"
 * 5. .glean-drow__ops 在 391–480px 列表窗格下允许换行防右侧裁切
 * 6. LibraryQaPanel 消除 5 个未定义 CSS 变量
 * 7. ReaderTab 大纲区消除重复 DOM id={outlineTitleId}
 * 8. 核心视图硬编码中文走 t(i18n, ...)
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as sass from "sass-embedded";

const root = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

test("ImportDialog (.glean-import) 允许纵向滚动，防止长表预览裁切「开始导入」主按钮", async () => {
    const dialogsScss = read("src/styles/components/dialogs.scss");
    assert.match(dialogsScss, /\.glean-onboarding,\s*\.glean-import\s*\{[\s\S]*?overflow-y:\s*auto\s*!important;[\s\S]*?min-height:\s*0;/);
    const compiled = (await sass.compileAsync(resolve(root, "src/index.scss"))).css;
    assert.match(compiled, /\.glean-import\s*\{[\s\S]*?overflow-y:\s*auto\s*!important;/);
});

test("工作台 760px 断点消除双向导航真空（无 :has( 零漂移）", () => {
    const dock = read("src/ui/DockPanel.svelte");
    const scss = read("src/index.scss");
    assert.match(dock, /class:glean-panel--has-rail=\{!facade\.isMobile && isTabCanvas\}/);
    assert.match(dock, /<header class="glean-panel__head" class:glean-panel__head--rail-fallback=\{!facade\.isMobile && isTabCanvas\}>/);
    assert.match(scss, /\.glean-panel--shell\.glean-panel--has-rail:not\(\.glean-panel--mobile\) \.glean-views\s*\{\s*display:\s*none;\s*\}/);
    assert.match(scss, /@container glean-shell \(min-width: 760px\)[\s\S]*?\.glean-panel--shell:not\(\.glean-panel--has-rail\):not\(\.glean-panel--mobile\)\s*\{[\s\S]*?display:\s*flex;/);
    assert.match(scss, /@container glean-shell \(min-width: 760px\)[\s\S]*?\.glean-panel--shell\.glean-panel--has-rail:not\(\.glean-panel--mobile\) \.glean-panel__head--rail-fallback\s*\{\s*display:\s*none;\s*\}/);
    assert.match(scss, /\.glean-panel--shell\.glean-gm-shell\.glean-panel--has-rail:not\(\.glean-panel--mobile\)\s*\{/);
});

test("forced-colors: active 不得给 .glean-icon 与 svg 设 background: currentColor", () => {
    const scss = read("src/index.scss");
    const forcedBlock = scss.slice(scss.indexOf("@media (forced-colors: active)"));
    const bgCurrentRules = forcedBlock.match(/[^{}]*\{\s*background:\s*currentColor;/g) ?? [];
    assert.ok(bgCurrentRules.length >= 1);
    for (const rule of bgCurrentRules) {
        assert.doesNotMatch(rule, /\.glean-icon\b/, "forced-colors 禁止对 .glean-icon 设 background: currentColor");
        assert.doesNotMatch(rule, /\bsvg\b/, "forced-colors 禁止对 svg 设 background: currentColor");
    }
    assert.match(forcedBlock, /\.glean-icon,[\s\S]*?svg\s*\{[\s\S]*?background:\s*transparent;[\s\S]*?forced-color-adjust:\s*none;/);
});

test("icons.ts 所有线性 <symbol> 的描边图形子元素必须显式声明 fill=\"none\"", () => {
    const iconsSrc = read("src/bootstrap/icons.ts");
    const symbols = [...iconsSrc.matchAll(/<symbol\s+([^>]+)>([\s\S]*?)<\/symbol>/g)];
    assert.ok(symbols.length >= 25, "应解析出全量图标 symbol");
    for (const [, attrs, body] of symbols) {
        if (!/fill="none"/.test(attrs)) continue;
        const shapes = [...body.matchAll(/<(path|circle|rect|polyline|polygon|line|ellipse)\b([^>]*)\/?>/g)];
        for (const [fullTag, tag, shapeAttrs] of shapes) {
            if (/fill="currentColor"/.test(shapeAttrs) && tag === "circle" && /r="\.5"/.test(shapeAttrs)) {
                continue; // iconGleanTag 中心实心小圆点允许 currentColor
            }
            assert.match(shapeAttrs, /fill="none"/, `线性图标子元素缺失 fill="none": ${fullTag}`);
        }
    }
});

test(".glean-drow__ops 在 391–480px 列表窗格下允许换行防裁切", () => {
    const scss = read("src/index.scss");
    assert.match(scss, /@container glean-list-pane \(max-width: 480px\)[\s\S]*?\.glean-drow__ops\s*\{[\s\S]*?flex-wrap:\s*wrap\s*!important;[\s\S]*?white-space:\s*normal\s*!important;/);
});

test("LibraryQaPanel 消除 5 个未定义 CSS 变量", () => {
    const qa = read("src/ui/LibraryQaPanel.svelte");
    for (const badToken of ["--glean-color-border", "--glean-color-surface", "--glean-color-surface-2", "--glean-color-text", "--glean-color-muted"]) {
        assert.ok(!qa.includes(badToken), `LibraryQaPanel 不得引用未定义令牌 ${badToken}`);
    }
    assert.match(qa, /--glean-border-soft/);
    assert.match(qa, /--glean-card-surface/);
    assert.match(qa, /--glean-inset-surface/);
    assert.match(qa, /--glean-ink\b/);
    assert.match(qa, /--glean-ink-2/);
});

test("ReaderTab 大纲区消除重复 id={outlineTitleId}", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    const outlineIdMatches = reader.match(/id=\{outlineTitleId\}/g) ?? [];
    // all 模式在 summary 上 1 次，单页签模式在 flat title 上 1 次（互斥分支）
    assert.equal(outlineIdMatches.length, 2, "id={outlineTitleId} 仅应出现在互斥两个分支的标题节点上");
    assert.doesNotMatch(reader, /<details[^>]*id=\{outlineTitleId\}/);
    assert.doesNotMatch(reader, /<div[^>]*class="glean-reader__section glean-reader__section--card glean-reader__tab-panel"[^>]*id=\{outlineTitleId\}/);
});

test("核心视图高频文案已接入 t(i18n, ...)", () => {
    const reader = read("src/ui/ReaderTab.svelte");
    const fold = read("src/ui/FoldedReaderView.svelte");
    const qa = read("src/ui/LibraryQaPanel.svelte");
    const preview = read("src/ui/WorkbenchPreview.svelte");
    const flash = read("src/ui/FlashcardDialog.svelte");
    const stats = read("src/ui/StatsView.svelte");
    const chunkMount = read("src/ui/ChunkHostMount.svelte");
    const lazyHost = read("src/ui/LazyDialogChunkHost.svelte");

    assert.match(reader, /t\(i18n,\s*"ghost\.explainLabel"\)/);
    assert.match(reader, /t\(i18n,\s*"reader\.companionTabTools"\)/);
    assert.match(reader, /t\(i18n,\s*"reader\.outlineModeHeadings"\)/);
    assert.match(fold, /t\(i18n,\s*"foldReader\.aiEnrichBtn"\)/);
    assert.match(qa, /t\(i18n,\s*KIND_LABEL_KEYS\[c\.evidenceKind\]\)/);
    assert.match(preview, /t\(i18n,\s*"preview\.readerBtn"\)/);
    assert.match(flash, /t\(i18n,\s*"flashcard\.modeAria"\)/);
    assert.match(stats, /t\(i18n,\s*"stats\.exportReadAt"/);
    assert.match(chunkMount, /t\(resolvedI18n,\s*"chunk\.retryLoad"\)/);
    assert.match(lazyHost, /t\(resolvedI18n,\s*"chunk\.loadFailedTitle"/);
});

test("390 移动端关键触控目标 ≥44px：空态引导、设置页签与底栏/隐藏提示", () => {
    const scss = read("src/index.scss");
    const touchMedia = scss.slice(scss.indexOf("@media (max-width: 680px), (pointer: coarse)"));
    assert.match(touchMedia, /\.glean-empty__actions \.glean-btn\s*\{[\s\S]*?min-height:\s*44px;/);
    const settings = read("src/ui/SettingsView.svelte");
    // 组件作用域样式优先级高于全局 44px 规则，必须在组件内覆盖：顶部 8 个 tab 与底部/隐藏提示按钮
    assert.match(settings, /@media \(max-width: 640px\)\s*\{[\s\S]*?\.glean-settings__tab\s*\{[\s\S]*?min-height:\s*44px;/);
    const tail = settings.slice(settings.lastIndexOf("@media (max-width: 640px)"));
    assert.match(tail, /\.glean-settings \.glean-btn,\s*\.glean-settings \.glean-linkish\s*\{[\s\S]*?min-height:\s*44px;/);
});

test("阅读清单空态主 CTA：有待分拣时去待分拣确认 N 篇，无待分拣保留引导", () => {
    const dock = read("src/ui/DockPanel.svelte");
    assert.match(dock, /function emptyPrimaryText\(\): string \{\s*return triageCount \? t\(i18n, "library\.triage", \{ n: triageCount \}\) : t\(i18n, "panel\.openOnboarding"\);/);
    assert.match(dock, /function emptyPrimaryAction\(\): void \{\s*triageCount \? openBucket\("triage"\) : facade\.openOnboarding\(\);/);
    assert.equal((dock.match(/onclick=\{emptyPrimaryAction\}/g) ?? []).length, 4, "桌面/移动两处空态的 4 个主 CTA 都应走统一分支");
    const zh = JSON.parse(read("public/i18n/zh_CN.json"));
    const en = JSON.parse(read("public/i18n/en_US.json"));
    assert.equal(zh["library.triage"], "去待分拣确认 ${n} 篇");
    assert.equal(en["library.triage"], "Confirm ${n} in Triage");
});

test("隔离视觉预览夹具：注入完整 icons.ts symbol、mock 导出 Menu、按 initialView 直达视图", () => {
    const preview = read("scripts/visual/preview-workbench.mjs");
    assert.match(preview, /src\/bootstrap\/icons\.ts/);
    assert.doesNotMatch(preview, /readFileSync\(resolve\(repo, "src\/index\.ts"\)/);
    assert.match(preview, /dist\/chunks/);
    assert.match(preview, /plugins\\\/siyuan-glean/);
    const main = read("scripts/visual/fixtures/main.mjs");
    assert.match(main, /__lvSiyuan = siyuanMock/);
    assert.match(main, /__lvGleanNoticeKit = lvNoticeKit/);
    const icons = read("src/bootstrap/icons.ts");
    assert.match(icons, /<symbol id="iconGleanArrowDown"[^>]*>[\s\S]*?<\/symbol>/);
    const mock = read("scripts/visual/fixtures/siyuan-mock.mjs");
    assert.match(mock, /export class Menu\s*\{[\s\S]*?addItem\(/);
    const fixture = read("scripts/visual/fixtures/Preview.svelte");
    assert.match(fixture, /<DockPanel \{facade\} initialView=\{view\} \/>/);
    assert.doesNotMatch(fixture, /library: "库", stats: "统计", highlights: "高亮"/);
});

test("共享套件分包外置：secret-host/router/bridge 由主入口挂全局，避免懒分包重复打包", () => {
    const vite = read("vite.config.ts");
    const index = read("src/index.ts");
    for (const globalId of ["lv-glean-notice-kit", "lv-glean-secret-host", "lv-glean-ai-router", "lv-glean-ecosystem-bridge", "lv-glean-encrypted-notebook"]) {
        assert.ok(vite.includes(`"${globalId}"`), `vite 配置缺少外置模块 ${globalId}`);
    }
    for (const key of ["__lvGleanNoticeKit", "__lvGleanSecretHost", "__lvGleanAiRouter", "__lvGleanEcosystemBridge", "__lvGleanEncryptedNotebook"]) {
        assert.ok(index.includes(key), `主入口缺少共享全局 ${key}`);
    }
    assert.match(index, /getSharedAiRouter/);
    assert.doesNotMatch(index, /import \* as lvAiRouter/, "不得把 router 全量命名空间（含 resolveTier2ApiKey）挂到全局");
    const fixture = read("scripts/visual/fixtures/main.mjs");
    assert.match(fixture, /globalThis\.__lvGleanSecretHost = /);
    assert.match(fixture, /globalThis\.__lvGleanAiRouter = /);
    assert.match(fixture, /globalThis\.__lvGleanEcosystemBridge = /);
    assert.match(fixture, /globalThis\.__lvGleanEncryptedNotebook = /);
});
