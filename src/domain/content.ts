/**
 * 收录正文元数据（S2/T-1707）。纯函数层只接收导出的 Markdown，供迁移、
 * 收集箱和显式收录入口共用；它不会读写文档，也不会把查重规范化后的 URL
 * 反写回用户正文。
 */
import { stripMarkdown } from "./migrate.ts";
import { inspectCandidate } from "./candidate-policy.ts";
import { comparableUrl, normalizeUrl, parseStandaloneMarkdownLink, stripFrontmatter, trimUrlPunctuation } from "./url.ts";
import { countWords, estimateMinutes, siteFromUrl, type ClipContentType, type ClipTimeSource } from "./schema.ts";
import { isWechatUrl, extractWechatAuthor, extractWechatTime, extractWechatSeries, extractWechatCover, extractWechatDescription } from "./wechat.ts";

export interface ClipMarkdownMetadata {
    /** 正文中找到的来源 URL；未找到时为空。 */
    url: string;
    site: string;
    words: number;
    minutes: number;
    contentType: ClipContentType;
    author?: string;
    series?: string;
    time?: string;
    timeSource?: ClipTimeSource;
    summary?: string;
    cover?: string;
}

export interface InspectMarkdownOptions {
    /** 入口已知的来源 URL；仅用于元数据，不改变正文。 */
    url?: string;
    /** 用户/入口已明确类型时优先使用。 */
    contentType?: ClipContentType;
}

function parseListLink(trimmed: string) {
    const marker = /^[-*+]\s+/.exec(trimmed);
    return marker ? parseStandaloneMarkdownLink(trimmed.slice(marker[0].length)) : null;
}

function isStandaloneSourceLinkLine(trimmed: string): boolean {
    const link = parseStandaloneMarkdownLink(trimmed.replace(/^[-*+]\s+/, ""));
    return Boolean(link && /^https?:\/\//i.test(trimUrlPunctuation(link.href)));
}

/** 官方默认剪藏模板的链接行：列表项里的独立 `[url](url)`，支持括号与百分号编码差异。 */
function isTemplateLink(trimmed: string): boolean {
    const link = parseListLink(trimmed);
    if (!link) return false;
    const text = trimUrlPunctuation(link.text);
    const href = trimUrlPunctuation(link.href);
    return /^https?:\/\//i.test(text) && /^https?:\/\//i.test(href) && comparableUrl(text) === comparableUrl(href);
}

/** 只在文档开头元数据区跳过官方模板头（含来源链接行 + 日期行或 `---` 收尾），不吞正文普通列表。 */
function templateHeaderLength(lines: string[], start: number): number {
    let end = start;
    let hasLink = false;
    let hasDate = false;
    while (end < lines.length && end - start < 6) {
        const trimmed = lines[end].trim();
        if (!/^[-*+]\s+/.test(trimmed) && trimmed !== "-") break;
        hasLink ||= isTemplateLink(trimmed);
        hasDate ||= /^[-*+]\s+\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?\s*$/.test(trimmed);
        end += 1;
    }
    const count = end - start;
    if (!count || !hasLink) return 0;
    let next = end;
    while (next < lines.length && !lines[next].trim()) next += 1;
    const closed = next < lines.length && /^(?:-{3,}|\*{3,}|_{3,})$/.test(lines[next].trim());
    return hasDate || closed ? count : 0;
}

/**
 * 去掉剪藏模板的标题、来源链接和元信息后再计数。
 * 这样 `- [URL](URL)`、官方模板头（标题/站点、摘要、日期）、来源站点和
 * 导入提示不会被误报为可读正文；正文里的普通 `- ` 列表保持不动。
 */
function articleBody(markdown: string): string {
    const lines = stripFrontmatter(String(markdown ?? "")).split(/\r?\n/);
    let titleRemoved = false;
    let headerOpen = true;
    const body: string[] = [];
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const trimmed = line.trim();
        if (headerOpen) {
            const templateCount = templateHeaderLength(lines, i);
            if (templateCount > 0) { i += templateCount - 1; continue; }
            if (!trimmed || /^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) continue;
            if (/^#{1,6}\s+/.test(trimmed) && !titleRemoved) { titleRemoved = true; continue; }
            headerOpen = false;
        }
        if (/^#{1,6}\s+/.test(trimmed) && (!titleRemoved || body.every((item) => !item.trim()))) {
            titleRemoved = true;
            continue;
        }
        // Official clipper/source line and a plain URL line.
        if (isStandaloneSourceLinkLine(trimmed)) continue;
        if (/^https?:\/\/\S+$/i.test(trimmed)) continue;
        // Common generated metadata lines; they are not article content.
        if (/^(?:[-*+]\s*)?(?:来源|收藏于|已读于|标签|由迁移导入器带入)\s*[：:]/.test(trimmed)) continue;
        if (/^>\s*由迁移导入器带入/.test(trimmed)) continue;
        if (/^(?:[-*+]\s*)?收录于[合话专][集题栏]/i.test(trimmed)) continue;
        if (/^(?:[-*+]\s*)?(?:点击上方.*关注|长按二维码.*关注|喜欢本文.*点赞|预览时标签不可点|后台回复.*领取|商务合作\s*[:：]|点击.*?阅读原文|排版设计\s*[:：]|秀米XIUMI|135编辑器|新媒体管家|壹伴|往期推荐|精彩回顾|延伸阅读|推荐阅读|赞赏作者|喜欢作者)/i.test(trimmed)) continue;
        if (/^<(?:mpvoice|mpvideo|mp-common-profile|mp-miniprogram)\b/i.test(trimmed)) continue;
        body.push(line);
    }
    return stripMarkdown(body.join("\n")).replace(/\s+/g, " ").trim();
}

/** 统一计算 URL、站点、正文长度、预计时长和阅读载体类型。 */
export function inspectClipMarkdown(markdown: string, options: InspectMarkdownOptions = {}): ClipMarkdownMetadata {
    // 与候选资格规则共用精确模板判定；普通正文内联链接不是来源。
    const suppliedUrl = String(options.url ?? "").trim();
    const candidateUrl = inspectCandidate({ markdown }).url;
    const url = (suppliedUrl && normalizeUrl(suppliedUrl) ? suppliedUrl : candidateUrl).trim();
    const body = articleBody(markdown);
    const rawWords = countWords(body);
    const contentType = options.contentType ?? (url ? (rawWords > 0 ? "fulltext" : "link") : "local");
    const words = contentType === "link" ? 0 : rawWords;
    let author: string | undefined = undefined;
    let series: string | undefined = undefined;
    let time: string | undefined = undefined;
    let timeSource: ClipTimeSource | undefined = undefined;
    let summary: string | undefined = undefined;
    let cover: string | undefined = undefined;
    if (url && isWechatUrl(url)) {
        const wechatAuthor = extractWechatAuthor(markdown);
        if (wechatAuthor) author = wechatAuthor;
        const wechatSeries = extractWechatSeries(markdown);
        if (wechatSeries) series = wechatSeries;
        const wechatTime = extractWechatTime(markdown);
        if (wechatTime) {
            time = wechatTime;
            timeSource = "source";
        }
        const wechatDesc = extractWechatDescription(markdown);
        if (wechatDesc) summary = wechatDesc;
        const wechatCover = extractWechatCover(markdown);
        if (wechatCover) cover = wechatCover;
    }
    return {
        url,
        site: url ? siteFromUrl(url) : "",
        words,
        minutes: estimateMinutes(words),
        contentType,
        ...(author ? { author } : {}),
        ...(series ? { series } : {}),
        ...(time ? { time, timeSource } : {}),
        ...(summary ? { summary } : {}),
        ...(cover ? { cover } : {}),
    };
}

export { articleBody };

export type FulltextBodyState = "ok" | "missing" | "unmeasured" | "na";

/**
 * 全文载体的正文诊断（T-1727）。只基于已记录的测量值判断：
 * words > 0 = 正常；words = 0 = 已测量为空（剪入失败或正文被清空）；
 * 缺测量键 = 未检测。绝不猜测：非全文载体返回 na。
 */
export function fulltextBodyState(contentType: string | undefined, words: number | undefined): FulltextBodyState {
    if (contentType !== "fulltext") return "na";
    if (words === undefined) return "unmeasured";
    return words > 0 ? "ok" : "missing";
}

