import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const styles = readFileSync(resolve(root, "src/index.scss"), "utf8");

test("normal theme scope restores the 8 host bridge aliases (not only forced-colors)", () => {
    const tokens = readFileSync(resolve(root, "src/styles/tokens.scss"), "utf8");
    // 只取正常主题的第一个 :where(...) 块，明确排除 dark 块与 index.scss 的 forced-colors 映射。
    const darkBlockIndex = tokens.search(/^\s*:where\(\[data-theme-mode/m);
    assert.ok(darkBlockIndex > 0, "tokens.scss dark scope block missing");
    const normalScope = tokens.slice(0, darkBlockIndex);
    for (const alias of [
        ["--b3-theme-primary", "var(--glean-color-action)"],
        ["--b3-theme-on-primary", "var(--glean-on-action)"],
        ["--b3-theme-primary-light", "color-mix(in srgb, var(--glean-color-action) 12%, transparent)"],
        ["--b3-theme-background", "var(--glean-app-background)"],
        ["--b3-theme-surface", "var(--glean-card-surface)"],
        ["--b3-theme-surface-light", "var(--glean-card-surface-elevated)"],
        ["--b3-theme-on-background", "var(--glean-ink)"],
        ["--b3-border-color", "var(--glean-line)"],
    ] as const) {
        assert.ok(
            normalScope.includes(`${alias[0]}: ${alias[1]};`),
            `normal theme scope must keep host bridge ${alias[0]}: ${alias[1]};`,
        );
    }
});

test("forced-colors maps glean tokens and host bridge variables to system keywords", () => {
    assert.match(styles, /@media \(forced-colors: active\)/);
    const forcedBlock = styles.slice(styles.indexOf("@media (forced-colors: active)"));

    // Glean tokens
    assert.match(forcedBlock, /--glean-accent-a:\s*Highlight;/);
    assert.match(forcedBlock, /--glean-accent-b:\s*Highlight;/);
    assert.match(forcedBlock, /--glean-border-soft:\s*CanvasText;/);
    assert.match(forcedBlock, /--glean-glass:\s*Canvas;/);
    assert.match(forcedBlock, /--glean-glass-border:\s*CanvasText;/);

    // Host bridge variables
    assert.match(forcedBlock, /--b3-theme-primary:\s*Highlight;/);
    assert.match(forcedBlock, /--b3-theme-on-primary:\s*HighlightText;/);
    assert.match(forcedBlock, /--b3-theme-background:\s*Canvas;/);
    assert.match(forcedBlock, /--b3-theme-surface:\s*Canvas;/);
    assert.match(forcedBlock, /--b3-theme-on-background:\s*CanvasText;/);
    assert.match(forcedBlock, /--b3-border-color:\s*CanvasText;/);
});

test("forced-colors gives cards, inputs, and components 1px CanvasText borders", () => {
    const forcedBlock = styles.slice(styles.indexOf("@media (forced-colors: active)"));
    assert.match(forcedBlock, /\.glean-card[\s\S]*?border:\s*1px solid CanvasText;/);
    assert.match(forcedBlock, /\.glean-kcard/);
    assert.match(forcedBlock, /\.glean-drow/);
    assert.match(forcedBlock, /\.b3-button/);
    assert.match(forcedBlock, /\.b3-text-field/);
    assert.match(forcedBlock, /\.b3-select/);
});

test("forced-colors gives dialogs, drawers, and popovers 2px CanvasText borders", () => {
    const forcedBlock = styles.slice(styles.indexOf("@media (forced-colors: active)"));
    assert.match(forcedBlock, /\.glean-dialog,[\s\S]*?\.glean-drawer,[\s\S]*?\.b3-dialog__container\s*\{[\s\S]*?border:\s*2px solid CanvasText !important;/);
});

test("forced-colors maps primary buttons and selected tabs to Highlight and HighlightText", () => {
    const forcedBlock = styles.slice(styles.indexOf("@media (forced-colors: active)"));
    assert.match(forcedBlock, /\.glean-btn--primary,[\s\S]*?\.b3-button--primary\s*\{[\s\S]*?background:\s*Highlight !important;[\s\S]*?color:\s*HighlightText !important;/);
    assert.match(forcedBlock, /\.glean-tabs__item\.is-active[\s\S]*?outline:\s*2px solid Highlight !important;[\s\S]*?background:\s*Highlight !important;[\s\S]*?color:\s*HighlightText !important;/);
});

test("forced-colors provides high-contrast focus rings with 2px offset", () => {
    const forcedBlock = styles.slice(styles.indexOf("@media (forced-colors: active)"));
    assert.match(forcedBlock, /:focus-visible\s*\{[\s\S]*?outline:\s*2px solid Highlight !important;[\s\S]*?outline-color:\s*Highlight !important;[\s\S]*?outline-offset:\s*2px;/);
});

test("forced-colors preserves status dots, badges, switches, and SVGs with forced-color-adjust: none", () => {
    const forcedBlock = styles.slice(styles.indexOf("@media (forced-colors: active)"));
    assert.match(forcedBlock, /\.glean-status-dot[\s\S]*?forced-color-adjust:\s*none;/);
    assert.match(forcedBlock, /\.glean-heat-cell/);
    assert.match(forcedBlock, /\.glean-sw/);
    assert.match(forcedBlock, /input\[type="checkbox"\]\.b3-switch/);
    assert.match(forcedBlock, /svg/);
});

test("forced-colors handles body-level .b3-dialog isolation without leaking into host elements", () => {
    const forcedBlock = styles.slice(styles.indexOf("@media (forced-colors: active)"));
    assert.match(forcedBlock, /\.b3-dialog\.glean-dialog-host\s*\{/);
    assert.doesNotMatch(forcedBlock, /(^|\n)\s*\.b3-dialog\s*\{/);
    assert.doesNotMatch(forcedBlock, /:has\(/);
    assert.match(forcedBlock, /\.b3-dialog__header\s*\{[\s\S]*?border-bottom:\s*1px solid CanvasText !important;/);
    assert.match(forcedBlock, /\.b3-dialog__action\s*\{[\s\S]*?border-top:\s*1px solid CanvasText !important;/);
});

test("prefers-contrast: more enhances borders, tabs, and body dialogs", () => {
    assert.match(styles, /@media \(prefers-contrast: more\)/);
    const contrastBlock = styles.slice(styles.indexOf("@media (prefers-contrast: more)"));
    assert.match(contrastBlock, /--glean-border-soft:\s*var\(--glean-ink\);/);
    assert.match(contrastBlock, /\.glean-tabs__item\.is-active[\s\S]*?font-weight:\s*700;/);
    assert.match(contrastBlock, /\.b3-dialog\.glean-dialog-host\s*\{/);
    assert.doesNotMatch(contrastBlock, /(^|\n)\s*\.b3-dialog\s*\{/);
    assert.doesNotMatch(contrastBlock, /:has\(/);
    assert.match(contrastBlock, /\.b3-dialog__container\s*\{[\s\S]*?border:\s*2px solid var\(--glean-ink\);/);
});

function readSrc(rel: string): string {
    return readFileSync(resolve(root, rel), "utf8");
}

function parseHex(hex: string): [number, number, number] {
    const raw = hex.replace("#", "");
    const full = raw.length === 3 ? raw.split("").map((ch) => ch + ch).join("") : raw;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

function channelLuminance(channel: number): number {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
    const [r, g, b] = parseHex(hex);
    return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

function contrastRatio(a: string, b: string): number {
    const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
}

function toHex(rgb: [number, number, number]): string {
    return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

function mixHex(first: string, percent: number, second: string): string {
    const a = parseHex(first);
    const b = parseHex(second);
    return toHex(a.map((v, i) => v * percent + b[i] * (1 - percent)) as [number, number, number]);
}

function compositeHex(foreground: string, alpha: number, background: string): string {
    const fg = parseHex(foreground);
    const bg = parseHex(background);
    return toHex(fg.map((v, i) => v * alpha + bg[i] * (1 - alpha)) as [number, number, number]);
}

test("WeChat text uses AA ink token while base green stays for dots and decorations", () => {
    const tokens = readSrc("src/styles/tokens.scss");
    const wechat = readSrc("src/styles/components/wechat.scss");
    const preview = readSrc("src/ui/WorkbenchPreview.svelte");
    const inkValues = [...tokens.matchAll(/--glean-color-wechat-ink:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m[1].toUpperCase());
    assert.deepEqual(inkValues, ["#0B7A3E", "#34D399"]);
    assert.ok(contrastRatio(inkValues[0], "#FFFFFF") >= 4.5);
    assert.ok(contrastRatio(inkValues[0], "#F7F8FA") >= 4.5);
    assert.ok(contrastRatio(inkValues[0], "#F1F3F7") >= 4.5);
    assert.ok(contrastRatio(inkValues[0], compositeHex("#07C160", 0.12, "#FFFFFF")) >= 4.5);
    assert.ok(contrastRatio(inkValues[0], compositeHex("#07C160", 0.16, "#FFFFFF")) >= 4.5);
    assert.ok(contrastRatio(inkValues[0], compositeHex("#07C160", 0.2, "#FFFFFF")) >= 4.5);
    for (const bg of ["#14161B", "#1C1F26", "#1F242E"]) {
        assert.ok(contrastRatio(inkValues[1], bg) >= 4.5, `wechat dark ink on ${bg}`);
    }
    assert.ok(contrastRatio(inkValues[1], compositeHex("#07C160", 0.2, "#1C1F26")) >= 4.5);
    assert.match(wechat, /\.glean-source-wechat\s*\{[^}]*color:\s*var\(--glean-color-wechat-ink\);/);
    assert.match(wechat, /\.glean-wechat-publisher__badge\s*\{[^}]*color:\s*var\(--glean-color-wechat-ink\);/);
    assert.match(wechat, /\.glean-mini-tag--series\s*\{[^}]*color:\s*var\(--glean-color-wechat-ink\);/);
    assert.match(wechat, /&__badge\s*\{[^}]*color:\s*var\(--glean-color-wechat-ink\);/);
    assert.equal((preview.match(/color:\s*var\(--glean-color-wechat-ink\);/g) ?? []).length, 2);
    assert.doesNotMatch(preview, /color:\s*color-mix\(in srgb,\s*var\(--glean-color-wechat/);
    assert.match(wechat, /\.glean-wechat-dot\s*\{[^}]*background:\s*var\(--glean-color-wechat\);/);
    assert.match(wechat, /\.glean-wechat-publisher__dot\s*\{[^}]*background:\s*var\(--glean-color-wechat\);/);
});

test("inbox and done status text variants reach AA 4.5 on canvas, cards and tinted chips", () => {
    const indexScss = styles;
    const dialogs = readSrc("src/styles/components/dialogs.scss");
    const slicing = readSrc("src/styles/components/slicing.scss");
    const aiBatch = readSrc("src/ui/AiBatchPanel.svelte");
    const inboxMix = /--glean-st-inbox-text:\s*color-mix\(in srgb,\s*var\(--glean-st-inbox\)\s*(\d+)%,\s*var\(--glean-ink\)\)/.exec(indexScss);
    assert.ok(inboxMix, "inbox text color-mix definition missing");
    const inboxText = mixHex("#D97706", Number(inboxMix[1]) / 100, "#16181D");
    for (const bg of ["#FFFFFF", "#F7F8FA", "#FAFBFD", "#F1F3F7"]) {
        assert.ok(contrastRatio(inboxText, bg) >= 4.5, `inbox text ${inboxText} on ${bg}`);
    }
    assert.ok(contrastRatio(inboxText, compositeHex("#D97706", 0.14, "#FFFFFF")) >= 4.5);
    const doneMix = /--glean-st-done-text:\s*color-mix\(in srgb,\s*var\(--glean-st-done\)\s*(\d+)%,\s*var\(--glean-ink\)\)/.exec(indexScss);
    assert.ok(doneMix, "done text color-mix definition missing");
    const doneText = mixHex("#059669", Number(doneMix[1]) / 100, "#16181D");
    for (const bg of ["#FFFFFF", "#F7F8FA", "#FAFBFD", "#F1F3F7"]) {
        assert.ok(contrastRatio(doneText, bg) >= 4.5, `done text ${doneText} on ${bg}`);
    }
    assert.ok(contrastRatio(doneText, compositeHex("#059669", 0.14, "#FFFFFF")) >= 4.5);
    assert.match(indexScss, /--glean-st-inbox-text:\s*#eab364;/i);
    assert.match(indexScss, /--glean-st-done-text:\s*#6ee7b7;/i);
    assert.ok(contrastRatio("#eab364", "#14161B") >= 4.5);
    assert.ok(contrastRatio("#eab364", "#1C1F26") >= 4.5);
    assert.ok(contrastRatio("#6ee7b7", "#14161B") >= 4.5);
    assert.ok(contrastRatio("#6ee7b7", "#1C1F26") >= 4.5);
    assert.match(dialogs, /&:nth-child\(1\) \.glean-mstat__n\s*\{\s*color:\s*var\(--glean-st-done-text\);/);
    assert.match(dialogs, /&:nth-child\(3\) \.glean-mstat__n\s*\{\s*color:\s*var\(--glean-st-inbox-text\);/);
    assert.match(dialogs, /\.glean-step__ball\s*\{[^}]*color:\s*var\(--glean-st-done-text\);/);
    assert.match(dialogs, /\.glean-import__warning\s*\{\s*color:\s*var\(--glean-st-inbox-text\) !important;/);
    assert.match(indexScss, /\.glean-drow__len--short,\s*\.glean-tier-badge--short\s*\{\s*color:\s*var\(--glean-st-done-text\);/);
    assert.match(indexScss, /\.glean-drow__len--long,\s*\.glean-tier-badge--long\s*\{\s*color:\s*var\(--glean-st-inbox-text\);/);
    assert.match(indexScss, /\.glean-candidates\s*\{[\s\S]*?\bb\s*\{\s*color:\s*var\(--glean-st-inbox-text\);/);
    assert.match(indexScss, /\.glean-mrow__st--ok\s*\{[^}]*color:\s*var\(--glean-st-done-text\);/);
    assert.match(indexScss, /\.glean-mrow__st--manual\s*\{[^}]*color:\s*var\(--glean-st-inbox-text\);/);
    assert.match(indexScss, /\.glean-onb-progress__item--done \.glean-onb-progress__dot\s*\{[^}]*color:\s*var\(--glean-st-done-text\);/);
    assert.match(slicing, /&:hover:not\(:disabled\)\s*\{[^}]*color:\s*var\(--glean-st-inbox-text\);/);
    assert.match(slicing, /\.glean-star-btn--on\s*\{\s*color:\s*var\(--glean-st-inbox-text\);/);
    assert.match(aiBatch, /glean-ai-batch__count--pending[\s\S]*?color:\s*var\(--glean-st-inbox-text/);
    assert.match(aiBatch, /glean-ai-batch__count--done[\s\S]*?color:\s*var\(--glean-st-done-text/);
    assert.match(indexScss, /\.glean-dot--inbox\s*\{[^}]*background:\s*var\(--glean-st-inbox\);/);
    assert.match(indexScss, /\.glean-dot--done\s*\{[^}]*background:\s*var\(--glean-st-done\);/);
});

test("archived swipe action reuses muted text token at AA while base archived color stays for dots", () => {
    const tokens = readSrc("src/styles/tokens.scss");
    const indexScss = styles;
    const mutedValues = [...tokens.matchAll(/--glean-gm-muted:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m[1].toUpperCase());
    assert.deepEqual(mutedValues, ["#5A6275", "#848C9E"]);
    assert.ok(contrastRatio("#5A6275", "#F7F8FA") >= 4.5);
    assert.ok(contrastRatio("#5A6275", "#FFFFFF") >= 4.5);
    assert.ok(contrastRatio("#848C9E", "#14161B") >= 4.5);
    assert.ok(contrastRatio("#848C9E", "#1C1F26") >= 4.5);
    assert.match(indexScss, /\.glean-surf-swipe__action--archive\s*\{\s*justify-content:\s*flex-end;\s*color:\s*var\(--glean-gm-muted\);/);
    assert.doesNotMatch(indexScss, /\.glean-surf-swipe__action--archive\s*\{[^}]*var\(--glean-st-arch\)/);
    assert.match(indexScss, /\.glean-dot--archived\s*\{[^}]*background:\s*var\(--glean-st-arch\);/);
});

test("action/brand color deepened to AA 4.5 across light surfaces; dark action stays AA", () => {
    const tokens = readSrc("src/styles/tokens.scss");
    const indexScss = styles;
    const palette = readSrc("src/domain/theme-palette.ts");
    assert.match(tokens, /--glean-color-action:\s*#5564CE;/);
    assert.match(tokens, /--glean-gm-accent:\s*#5564CE;/);
    assert.match(indexScss, /--glean-color-action:\s*#5564CE;/);
    assert.match(indexScss, /--glean-gm-accent:\s*#5564CE;/);
    assert.match(palette, /brand:\s*"#5564CE"/);
    assert.match(palette, /previewHex:\s*"#5564CE"/);
    for (const bg of ["#FFFFFF", "#F7F8FA", "#FAFBFD", "#F1F3F7"]) {
        assert.ok(contrastRatio("#5564CE", bg) >= 4.5, `action on ${bg}`);
    }
    assert.ok(contrastRatio("#5564CE", "#F7F8FA") > contrastRatio("#5B6AD0", "#F7F8FA"));
    assert.ok(contrastRatio("#8492EA", "#14161B") >= 4.5);
    assert.ok(contrastRatio("#8492EA", "#1C1F26") >= 4.5);
});

test("pending review heading/title use defined ink-2 instead of undefined ink-1", () => {
    assert.doesNotMatch(styles, /var\(--glean-ink-1\)/, "no bare var(--glean-ink-1) without fallback");
    assert.match(styles, /\.glean-pending-review__head\s*\{[\s\S]*?strong\s*\{\s*color:\s*var\(--glean-ink-2\);/);
    assert.match(styles, /\.glean-pending-review__title\s*\{[^}]*color:\s*var\(--glean-ink-2\);/);
    assert.match(styles, /color:\s*var\(--glean-ink-1,\s*var\(--glean-ink-2\)\);/, "mobile sheet fallback remains");
});

test("GL-UX-08 later status text uses AA text token in restore/swipe/inbox/medium badges", () => {
    const laterTextLight = mixHex("#2563EB", 0.72, "#16181D");
    for (const bg of ["#FFFFFF", "#F7F8FA", "#FAFBFD", "#F1F3F7"]) {
        assert.ok(contrastRatio(laterTextLight, bg) >= 4.5, `later text ${laterTextLight} on ${bg}`);
    }
    assert.ok(contrastRatio("#93c5fd", "#14161B") >= 4.5);
    assert.ok(contrastRatio("#93c5fd", "#1C1F26") >= 4.5);
    assert.ok(contrastRatio("#93c5fd", "#1F242E") >= 4.5);
    assert.match(styles, /&--restore\s*\{\s*color:\s*var\(--glean-st-later-text\);/);
    assert.match(styles, /\.glean-surf-swipe__action--later\s*\{[^}]*color:\s*var\(--glean-st-later-text\);/);
    assert.match(styles, /\.glean-inbox__count\s*\{[^}]*color:\s*var\(--glean-st-later-text\);/);
    assert.match(styles, /\.glean-drow__len--medium,\s*\.glean-tier-badge--medium\s*\{\s*color:\s*var\(--glean-st-later-text\);/);
    assert.doesNotMatch(styles, /\.glean-surf-swipe__action--later\s*\{[^}]*color:\s*var\(--glean-st-later\);/);
    assert.doesNotMatch(styles, /&--restore\s*\{\s*color:\s*var\(--glean-st-later\);/);
});
