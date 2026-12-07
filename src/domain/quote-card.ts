export type QuoteCardTheme = "teal" | "paper" | "obsidian" | "minimal";

export interface QuoteCardSource {
    quote: string;
    title?: string;
    author?: string;
    site?: string;
    url?: string;
    color?: string;
    time?: string;
    docId?: string;
    blockId?: string;
}

export interface QuoteCardThemeConfig {
    key: QuoteCardTheme;
    nameKey: string;
    isDark: boolean;
    background: string;
    canvasGradientStops?: readonly [string, string];
    canvasBackground: string;
    canvasBorderColor: string;
    previewSwatchColor: string;
    textColor: string;
    secondaryColor: string;
    accentColor: string;
    border: string;
    watermarkColor: string;
    badgeBackground: string;
    stampColor: string;
    stampBackground: string;
    stampBorderColor: string;
}

export const QUOTE_CARD_THEMES: readonly QuoteCardThemeConfig[] = [
    {
        key: "teal",
        nameKey: "quoteCard.themeTeal",
        isDark: true,
        background: "linear-gradient(135deg, #0F172A 0%, #064E3B 100%)",
        canvasGradientStops: ["#0F172A", "#064E3B"],
        canvasBackground: "#064E3B",
        canvasBorderColor: "rgba(85, 189, 141, 0.4)",
        previewSwatchColor: "#064E3B",
        textColor: "#F8FAFC",
        secondaryColor: "#94A3B8",
        accentColor: "#55BD8D",
        border: "1px solid rgba(85, 189, 141, 0.35)",
        watermarkColor: "rgba(248, 250, 252, 0.45)",
        badgeBackground: "rgba(255, 255, 255, 0.12)",
        stampColor: "#F87171",
        stampBackground: "rgba(248, 113, 113, 0.14)",
        stampBorderColor: "#F87171",
    },
    {
        key: "paper",
        nameKey: "quoteCard.themePaper",
        isDark: false,
        background: "#FBF8F1",
        canvasBackground: "#FBF8F1",
        canvasBorderColor: "#E7DFD0",
        previewSwatchColor: "#FBF8F1",
        textColor: "#292524",
        secondaryColor: "#78716C",
        accentColor: "#D97706",
        border: "1px solid #E7DFD0",
        watermarkColor: "rgba(120, 113, 108, 0.5)",
        badgeBackground: "rgba(0, 0, 0, 0.06)",
        stampColor: "#DC2626",
        stampBackground: "rgba(220, 38, 38, 0.08)",
        stampBorderColor: "#DC2626",
    },
    {
        key: "obsidian",
        nameKey: "quoteCard.themeObsidian",
        isDark: true,
        background: "#090D16",
        canvasBackground: "#090D16",
        canvasBorderColor: "rgba(16, 185, 129, 0.3)",
        previewSwatchColor: "#090D16",
        textColor: "#F1F5F9",
        secondaryColor: "#94A3B8",
        accentColor: "#10B981",
        border: "1px solid rgba(16, 185, 129, 0.3)",
        watermarkColor: "rgba(148, 163, 184, 0.55)",
        badgeBackground: "rgba(255, 255, 255, 0.12)",
        stampColor: "#F87171",
        stampBackground: "rgba(248, 113, 113, 0.14)",
        stampBorderColor: "#F87171",
    },
    {
        key: "minimal",
        nameKey: "quoteCard.themeMinimal",
        isDark: false,
        background: "#FFFFFF",
        canvasBackground: "#FFFFFF",
        canvasBorderColor: "#E2E8F0",
        previewSwatchColor: "#FFFFFF",
        textColor: "#0F172A",
        secondaryColor: "#475569",
        accentColor: "#5B6AD0",
        border: "1px solid #E2E8F0",
        watermarkColor: "rgba(71, 85, 105, 0.55)",
        badgeBackground: "rgba(0, 0, 0, 0.06)",
        stampColor: "#DC2626",
        stampBackground: "rgba(220, 38, 38, 0.08)",
        stampBorderColor: "#DC2626",
    },
];

export const QUOTE_COLOR_BADGE_HEX: Record<string, string> = {
    red: "#EF4444",
    blue: "#3B82F6",
    green: "#10B981",
    yellow: "#EAB308",
};

export function resolveQuoteColorHex(color?: string): string {
    return (color && QUOTE_COLOR_BADGE_HEX[color]) || QUOTE_COLOR_BADGE_HEX.yellow;
}

export function resolveQuoteCardTheme(key: QuoteCardTheme = "teal"): QuoteCardThemeConfig {
    return QUOTE_CARD_THEMES.find((theme) => theme.key === key) ?? QUOTE_CARD_THEMES[0];
}

export function formatQuoteCardAttribution(title?: string, author?: string, site?: string): string {
    const cleanTitle = (title || "").trim();
    const cleanAuthor = (author || "").trim();
    const cleanSite = (site || "").trim();
    if (!cleanTitle && !cleanAuthor && !cleanSite) return "";
    let res = "";
    if (cleanTitle) res += `《${cleanTitle}》`;
    if (cleanAuthor) res += (res ? ` · ${cleanAuthor}` : cleanAuthor);
    else if (cleanSite) res += (res ? ` · ${cleanSite}` : cleanSite);
    return res ? `—— ${res}` : "";
}

export function formatQuoteShareText(source: QuoteCardSource): string {
    const quote = (source.quote || "").trim();
    const attr = formatQuoteCardAttribution(source.title, source.author, source.site);
    return attr ? `“${quote}”\n\n${attr}` : `“${quote}”`;
}

export type QuoteCardFontSize = "sm" | "md" | "lg";

export interface QuoteCardFontConfig {
    key: QuoteCardFontSize;
    nameKey: string;
    fontSize: number;
    lineHeight: number;
    quoteMarkSize: number;
}

export const QUOTE_CARD_FONTS: Record<QuoteCardFontSize, QuoteCardFontConfig> = {
    sm: { key: "sm", nameKey: "quoteCard.fontSm", fontSize: 15, lineHeight: 26, quoteMarkSize: 30 },
    md: { key: "md", nameKey: "quoteCard.fontMd", fontSize: 17, lineHeight: 30, quoteMarkSize: 36 },
    lg: { key: "lg", nameKey: "quoteCard.fontLg", fontSize: 21, lineHeight: 36, quoteMarkSize: 42 },
};

export function resolveQuoteCardFont(size: QuoteCardFontSize = "md"): QuoteCardFontConfig {
    return QUOTE_CARD_FONTS[size] || QUOTE_CARD_FONTS.md;
}

export const QUOTE_CARD_METRICS = {
    canvasWidth: 640,
    padding: 44,
    scale: 2,
    topHeaderHeight: 44,
    stampSize: 36,
    stampGap: 12,
    stampMaxChars: 4,
    attrGapTop: 16,
    attrLineHeight: 20,
    footerHeightWithExtras: 40,
    footerHeightCompact: 16,
} as const;

export interface QuoteCardLayoutMetrics {
    canvasWidth: number;
    padding: number;
    scale: number;
    maxTextWidth: number;
    topHeaderHeight: number;
    hasStamp: boolean;
    stampText: string;
    stampSize: number;
    stampReserveWidth: number;
    attrMaxWidth: number;
    attrGapTop: number;
    attrLineHeight: number;
    footerHeight: number;
    previewFooterReservePx: number;
}

export function computeQuoteCardLayoutMetrics(options: {
    showWatermark: boolean;
    signature: string;
}): QuoteCardLayoutMetrics {
    const stampText = (options.signature || "").trim().slice(0, QUOTE_CARD_METRICS.stampMaxChars);
    const hasStamp = stampText.length > 0;
    const maxTextWidth = QUOTE_CARD_METRICS.canvasWidth - QUOTE_CARD_METRICS.padding * 2;
    const stampReserveWidth = hasStamp ? QUOTE_CARD_METRICS.stampSize + QUOTE_CARD_METRICS.stampGap : 0;
    const footerHeight = (options.showWatermark || hasStamp)
        ? QUOTE_CARD_METRICS.footerHeightWithExtras
        : QUOTE_CARD_METRICS.footerHeightCompact;
    return {
        canvasWidth: QUOTE_CARD_METRICS.canvasWidth,
        padding: QUOTE_CARD_METRICS.padding,
        scale: QUOTE_CARD_METRICS.scale,
        maxTextWidth,
        topHeaderHeight: QUOTE_CARD_METRICS.topHeaderHeight,
        hasStamp,
        stampText,
        stampSize: QUOTE_CARD_METRICS.stampSize,
        stampReserveWidth,
        attrMaxWidth: Math.max(80, maxTextWidth - stampReserveWidth),
        attrGapTop: QUOTE_CARD_METRICS.attrGapTop,
        attrLineHeight: QUOTE_CARD_METRICS.attrLineHeight,
        footerHeight,
        previewFooterReservePx: hasStamp && !options.showWatermark ? QUOTE_CARD_METRICS.footerHeightWithExtras : 0,
    };
}

export function wrapMeasuredLines(
    text: string,
    maxWidth: number,
    measureText: (candidate: string) => number,
    options: { splitParagraphs?: boolean } = {},
): string[] {
    const raw = String(text || "");
    if (!raw.trim()) return [];
    const safeMax = Math.max(20, maxWidth);
    const paragraphs = options.splitParagraphs
        ? raw.split(/\r?\n/).filter((p) => p.trim())
        : [raw.replace(/\r?\n/g, " ").trim()];
    const lines: string[] = [];
    for (const para of paragraphs) {
        let current = "";
        for (const ch of para) {
            const candidate = current + ch;
            if (measureText(candidate) > safeMax && current) {
                lines.push(current);
                current = ch;
            } else {
                current = candidate;
            }
        }
        if (current) lines.push(current);
    }
    return lines;
}
