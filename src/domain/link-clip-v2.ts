/**
 * URL 链接剪藏核心（Phase 1）：纯函数解析通用网页 / 微信公众号 / B 站视频公开元信息与专栏。
 * 不发起网络、不读写思源；所有网络与落盘由 services/link-clip-service 统一编排。
 */
import { canonicalUrlKey } from "./url";
import { canonicalWechatUrlKey, cleanWechatArticleUrl, displayWechatAuthor, extractWechatBiz, isWechatUrl } from "./wechat";
import { sanitizeRootPrefix, sanitizeDocTitleSegment } from "./path-sanitize";
import { siteFromUrl } from "./schema";

export type LinkClipPlatform = "generic" | "wechat" | "bilibili-video" | "bilibili-column" | "xiaohongshu";
export type LinkClipErrorCode =
    | "invalid-url" | "ssrf-blocked" | "timeout" | "network" | "http" | "challenge"
    | "empty-content" | "parse-failed" | "protocol" | "encrypted-notebook" | "duplicate" | "upload-failed";

export class LinkClipError extends Error {
    readonly code: LinkClipErrorCode;
    readonly status?: number;
    constructor(code: LinkClipErrorCode, message?: string, status?: number) {
        super(message || code);
        this.name = "LinkClipError";
        this.code = code;
        this.status = status;
    }
}

export interface LinkClipImage {
    url: string;
    referer?: string;
}

export interface LinkClipPreview {
    url: string;
    canonicalUrl: string;
    platform: LinkClipPlatform;
    title: string;
    author: string;
    site: string;
    publishedAt: string;
    description: string;
    markdown: string;
    images: LinkClipImage[];
    cover?: string;
    bvid?: string;
    cid?: number;
    accountId?: string;
}

export interface LinkClipPreviewResult {
    preview: LinkClipPreview;
    duplicate: { id: string; title: string; hpath: string } | null;
}

/* ------------------------------- URL 安全校验 ------------------------------- */

const PRIVATE_HOST = /^(?:localhost|.*\.localhost|.*\.local|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)$/i;

/** 出站 URL 白名单守卫（SSRF）：仅 http/https 公网地址，拒绝内网/环回/本地域名。 */
export function validateExternalClipUrl(raw: string): { ok: true; url: string; canonicalUrl: string } | { ok: false; code: "invalid-url" | "ssrf-blocked"; message: string } {
    const text = String(raw ?? "").trim();
    if (!text || text.length > 2048) return { ok: false, code: "invalid-url", message: "URL 为空或过长" };
    let parsed: URL;
    try {
        parsed = new URL(text);
    } catch {
        return { ok: false, code: "invalid-url", message: "URL 格式无效" };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { ok: false, code: "invalid-url", message: "仅支持 http/https 链接" };
    }
    if (parsed.username || parsed.password) {
        return { ok: false, code: "ssrf-blocked", message: "URL 不得包含凭据" };
    }
    const host = parsed.hostname.replace(/\.$/, "").toLowerCase();
    const bare = host.replace(/^\[|\]$/g, "");
    const privateV6 = bare === "::1" || bare === "::" || /^f[cd][0-9a-f]{2}:/i.test(bare) || /^fe[89ab][0-9a-f]:/i.test(bare);
    if (!host || PRIVATE_HOST.test(host) || privateV6) {
        return { ok: false, code: "ssrf-blocked", message: "禁止抓取本机或内网地址" };
    }
    const url = parsed.href;
    return { ok: true, url, canonicalUrl: canonicalUrlKey(url) || url };
}

export function classifyLinkPlatform(rawUrl: string): LinkClipPlatform {
    const text = String(rawUrl ?? "");
    if (isWechatUrl(text)) return "wechat";
    let host = "";
    try { host = new URL(text).hostname.toLowerCase(); } catch { return "generic"; }
    if (host === "b23.tv" || host.endsWith(".bilibili.com") || host === "bilibili.com") {
        if (/\/(?:read\/cv|opus)\d+/i.test(text)) return "bilibili-column";
        if (/BV[0-9A-Za-z]{10}/.test(text) || /\/video\/av\d+/i.test(text) || host === "b23.tv") return "bilibili-video";
    }
    return "generic";
}

/* ------------------------------- HTML 解析工具 ------------------------------- */

function decodeEntities(input: string): string {
    return String(input ?? "")
        .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
        })
        .replace(/&#(\d+);/g, (_, dec: string) => {
            const code = parseInt(dec, 10);
            return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
        })
        .replace(/&nbsp;/gi, " ")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&amp;/gi, "&");
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseTagAttrs(tag: string): Record<string, string> {
    const attrs: Record<string, string> = {};
    const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(tag))) {
        attrs[m[1]!.toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
    }
    return attrs;
}

function extractMeta(html: string): Record<string, string> {
    const meta: Record<string, string> = {};
    const re = /<meta\b[^>]*>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
        const attrs = parseTagAttrs(m[0]);
        const key = (attrs.property || attrs.name || attrs.itemprop || "").trim().toLowerCase();
        const content = (attrs.content || "").trim();
        if (key && content && !(key in meta)) meta[key] = content;
    }
    return meta;
}

function stripComments(input: string): string {
    let out = "";
    let cursor = 0;
    while (cursor < input.length) {
        const start = input.indexOf("<!--", cursor);
        if (start < 0) { out += input.slice(cursor); break; }
        out += input.slice(cursor, start);
        const end = input.indexOf("-->", start + 4);
        if (end < 0) break;
        cursor = end + 3;
    }
    return out;
}

function stripResidualTags(input: string): string {
    let out = "";
    let cursor = 0;
    while (cursor < input.length) {
        const ch = input[cursor]!;
        if (ch === "<") {
            const end = input.indexOf(">", cursor + 1);
            if (end >= 0) { out += " "; cursor = end + 1; continue; }
            out += "&lt;"; cursor += 1; continue;
        }
        if (ch === ">") { out += "&gt;"; cursor += 1; continue; }
        out += ch; cursor += 1;
    }
    return out;
}

function removeBlockElements(input: string): string {
    let text = stripComments(input);
    const names = ["script", "style", "noscript", "template", "svg", "iframe", "object", "form", "button", "select"];
    for (const name of names) {
        let changed = true;
        while (changed) {
            const before = text;
            const re = new RegExp(`<${name}\\b[^>]*>[\\s\\S]*?</${name}\\s*>`, "gi");
            text = text.replace(re, " ");
            changed = text !== before;
        }
    }
    return text;
}

function stripTags(html: string): string {
    const cleaned = stripResidualTags(decodeEntities(removeBlockElements(String(html ?? ""))));
    return cleaned.replace(/\s+/g, " ").trim();
}

function safeHttpUrl(raw: string | undefined, baseUrl: string): string {
    const value = String(raw ?? "").trim();
    if (!value) return "";
    try {
        const resolved = new URL(value, baseUrl);
        if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return "";
        return resolved.href;
    } catch {
        return "";
    }
}

function balancedInner(html: string, openIndex: number, tag: string): string | null {
    const openEnd = html.indexOf(">", openIndex);
    if (openEnd < 0) return null;
    const re = new RegExp(`<\\/?${tag}\\b[^>]*>`, "gi");
    re.lastIndex = openEnd + 1;
    let depth = 1;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
        if (/^<\//.test(m[0])) {
            depth -= 1;
            if (depth === 0) return html.slice(openEnd + 1, m.index);
        } else if (!/\/>$/.test(m[0])) {
            depth += 1;
        }
    }
    return html.slice(openEnd + 1);
}

function findElementByAttr(html: string, tag: string, attr: string, needle: string, mode: "exact" | "contains" = "exact"): string | null {
    const n = escapeRegExp(needle);
    const attrValue = mode === "exact"
        ? `["']${n}["']`
        : `["'][^"']*\\b${n}\\b[^"']*["']`;
    const re = new RegExp(`<${tag}\\b[^>]*\\b${attr}\\s*=\\s*${attrValue}[^>]*>`, "i");
    const m = re.exec(html);
    return m ? balancedInner(html, m.index, tag) : null;
}

/* ------------------------------- HTML -> Markdown ------------------------------- */

export interface HtmlMarkdownResult {
    markdown: string;
    images: LinkClipImage[];
}

export function htmlToMarkdown(html: string, baseUrl: string, referer?: string): HtmlMarkdownResult {
    const images: LinkClipImage[] = [];
    const seen = new Set<string>();
    const imageReferer = referer || (() => { try { return new URL(baseUrl).origin + "/"; } catch { return undefined; } })();
    let text = removeBlockElements(String(html ?? ""));
    text = text.replace(/<img\b[^>]*>/gi, (tag) => {
        const attrs = parseTagAttrs(tag);
        const src = safeHttpUrl(attrs["data-src"] || attrs["data-original"] || attrs["data-lazy-src"] || attrs["src"], baseUrl);
        if (!src) return "";
        if (!seen.has(src)) {
            seen.add(src);
            images.push({ url: src, ...(imageReferer ? { referer: imageReferer } : {}) });
        }
        return `![${(attrs.alt || "").replace(/[[\]]/g, "")}](${src})`;
    });
    text = text.replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => {
        const url = safeHttpUrl(href, baseUrl);
        const label = stripTags(inner).replace(/[[\]]/g, "");
        return url && label ? `[${label}](${url})` : label;
    });
    text = text.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level: string, inner: string) => `\n\n${"#".repeat(Math.min(6, Number(level)))} ${stripTags(inner)}\n\n`);
    text = text.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag: string, inner: string) => `**${stripTags(inner)}**`);
    text = text.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag: string, inner: string) => `*${stripTags(inner)}*`);
    text = text.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner: string) => `\n\n> ${stripTags(inner)}\n\n`);
    text = text.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner: string) => `\n- ${stripTags(inner)}`);
    text = text.replace(/<(?:br|hr)\b[^>]*\/?>/gi, "\n");
    text = text.replace(/<\/(?:p|div|section|article|main|tr|table|ul|ol|pre|figure|figcaption)>/gi, "\n\n");
    text = text.replace(/<(?:p|div|section|article|main|tr|table|ul|ol|figure|figcaption)\b[^>]*>/gi, "\n");
    text = stripResidualTags(decodeEntities(text))
        .replace(/\r\n?/g, "\n")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n[ \t]+/g, "\n")
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    return { markdown: text, images };
}

function mergeImages(primary: LinkClipImage[], extra: Array<LinkClipImage | undefined>): LinkClipImage[] {
    const out = [...primary];
    const seen = new Set(out.map((item) => item.url));
    for (const img of extra) {
        if (img && img.url && !seen.has(img.url)) {
            seen.add(img.url);
            out.push(img);
        }
    }
    return out;
}

/* ------------------------------- 通用网页 ------------------------------- */

const CHALLENGE_PATTERN = /(?:环境异常|完成验证|访问过于频繁|请输入验证码|滑块验证|安全验证|verify you are human|just a moment|cf-chl|geetest|captcha|登录后(?:查看|阅读)|请先登录)/i;

function extractMainHtml(html: string): string {
    const openArticle = /<article\b[^>]*>/i.exec(html);
    if (openArticle) {
        const inner = balancedInner(html, openArticle.index, "article");
        if (inner) return inner;
    }
    const openMain = /<main\b[^>]*>/i.exec(html);
    if (openMain) {
        const inner = balancedInner(html, openMain.index, "main");
        if (inner) return inner;
    }
    for (const needle of ["article", "post-content", "entry-content", "rich_media_content", "article-content", "post-body", "content-body"]) {
        const cls = new RegExp(`<(div|section)\\b[^>]*\\bclass\\s*=\\s*["'][^"']*\\b${needle}\\b[^"']*["'][^>]*>`, "i").exec(html);
        if (cls) {
            const inner = balancedInner(html, cls.index, cls[1]!);
            if (inner && stripTags(inner).length > 40) return inner;
        }
    }
    const openBody = /<body\b[^>]*>/i.exec(html);
    if (openBody) return balancedInner(html, openBody.index, "body") ?? html;
    return html;
}

export function parseGenericHtml(html: string, rawUrl: string): LinkClipPreview {
    const valid = validateExternalClipUrl(rawUrl);
    if (!valid.ok) throw new LinkClipError(valid.code, valid.message);
    const meta = extractMeta(html);
    const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
    const title = (meta["og:title"] || meta["twitter:title"] || stripTags(titleTag) || "").trim() || new URL(valid.url).hostname;
    const site = (meta["og:site_name"] || siteFromUrl(valid.url) || new URL(valid.url).hostname).trim();
    const author = (meta["author"] || meta["article:author"] || meta["og:article:author"] || "").trim();
    const publishedAt = (meta["article:published_time"] || meta["og:article:published_time"] || meta["date"] || "").trim();
    const description = (meta["og:description"] || meta["description"] || meta["twitter:description"] || "").trim();
    const main = extractMainHtml(html);
    const converted = htmlToMarkdown(main, valid.url);
    let markdown = converted.markdown;
    if (markdown.length < 20 && description) markdown = description;
    if (!markdown.trim()) {
        if (CHALLENGE_PATTERN.test(html)) throw new LinkClipError("challenge", "页面要求验证或登录");
        throw new LinkClipError("empty-content", "未提取到可读正文");
    }
    const coverUrl = safeHttpUrl(meta["og:image"] || meta["twitter:image"] || meta["image"], valid.url);
    const cover = coverUrl || undefined;
    const images = mergeImages(converted.images, cover ? [{ url: cover, referer: new URL(valid.url).origin + "/" }] : []);
    return {
        url: valid.url,
        canonicalUrl: valid.canonicalUrl,
        platform: "generic",
        title: title.slice(0, 200),
        author: author.slice(0, 80),
        site: site.slice(0, 80),
        publishedAt: publishedAt.slice(0, 40),
        description: description.slice(0, 500),
        markdown,
        images,
        ...(cover ? { cover } : {}),
    };
}

/* ------------------------------- 微信公众号 ------------------------------- */

function extractWxTimestamp(html: string, meta: Record<string, string>): string {
    const ct = /var\s+ct\s*=\s*["'](\d{10,13})["']/i.exec(html)?.[1] || /create_time\s*[:=]\s*["']?(\d{10,13})/i.exec(html)?.[1];
    if (ct) {
        const n = Number(ct);
        const ms = n < 1e12 ? n * 1000 : n;
        const d = new Date(ms);
        if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
    const text = stripTags(findElementByAttr(html, "em", "id", "publish_time") || "");
    return (text || meta["article:published_time"] || meta["og:article:published_time"] || "").slice(0, 40);
}

export function parseWechatArticleHtml(html: string, rawUrl: string): LinkClipPreview {
    const valid = validateExternalClipUrl(rawUrl);
    if (!valid.ok) throw new LinkClipError(valid.code, valid.message);
    const meta = extractMeta(html);
    const contentHtml = findElementByAttr(html, "div", "id", "js_content")
        || findElementByAttr(html, "div", "id", "js_content_area");
    if (!contentHtml || !stripTags(contentHtml).trim()) {
        if (CHALLENGE_PATTERN.test(html)) throw new LinkClipError("challenge", "公众号页面要求验证或访问受限");
        throw new LinkClipError("empty-content", "公众号正文为空或未加载");
    }
    const title = (stripTags(findElementByAttr(html, "h1", "id", "activity-name") || "")
        || meta["og:title"] || meta["twitter:title"] || stripTags(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "")
        || "微信公众号文章").slice(0, 200);
    const authorRaw = stripTags(findElementByAttr(html, "a", "id", "js_name") || "")
        || meta["author"] || meta["og:article:author"] || "";
    const author = displayWechatAuthor(authorRaw) || authorRaw.slice(0, 80);
    const description = (meta["og:description"] || meta["description"] || "").trim().slice(0, 500);
    const converted = htmlToMarkdown(contentHtml, valid.url, "https://mp.weixin.qq.com/");
    if (!converted.markdown.trim()) throw new LinkClipError("empty-content", "公众号正文为空");
    const cover = safeHttpUrl(meta["og:image"] || meta["twitter:image"], valid.url) || undefined;
    const cleanedUrl = cleanWechatArticleUrl(valid.url) || valid.url;
    const images = mergeImages(converted.images, cover ? [{ url: cover, referer: "https://mp.weixin.qq.com/" }] : []);
    return {
        url: cleanedUrl,
        canonicalUrl: canonicalWechatUrlKey(cleanedUrl) || valid.canonicalUrl,
        platform: "wechat",
        title,
        author,
        site: "微信公众号",
        ...(extractWechatBiz(`${valid.url} ${html}`) ? { accountId: extractWechatBiz(`${valid.url} ${html}`)! } : {}),
        publishedAt: extractWxTimestamp(html, meta),
        description,
        markdown: converted.markdown,
        images,
        ...(cover ? { cover } : {}),
    };
}

/* ------------------------------- B 站视频 ------------------------------- */

function formatDuration(seconds: unknown): string {
    const n = Number(seconds);
    if (!Number.isFinite(n) || n < 0) return "";
    const s = Math.round(n);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

function formatUnixDate(seconds: unknown): string {
    const n = Number(seconds);
    if (!Number.isFinite(n) || n <= 0) return "";
    const ms = n < 1e12 ? n * 1000 : n;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function buildBilibiliVideoUrl(rawUrl: string, bvid: string): string {
    let p = "";
    try {
        const u = new URL(rawUrl);
        const pv = u.searchParams.get("p");
        if (pv && /^\d+$/.test(pv)) p = `?p=${pv}`;
    } catch { /* ignore */ }
    return bvid ? `https://www.bilibili.com/video/${bvid}${p}` : rawUrl;
}

export function parseBilibiliVideoPayload(payload: unknown, rawUrl: string): LinkClipPreview {
    if (!payload || typeof payload !== "object") throw new LinkClipError("parse-failed", "B 站接口返回为空");
    const root = payload as Record<string, unknown>;
    if (typeof root.code === "number" && root.code !== 0) {
        const code = root.code;
        throw new LinkClipError(code === -412 || code === -352 || code === -403 ? "challenge" : "http", `B 站接口返回 ${code}`, code);
    }
    const data = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;
    const bvid = String(data.bvid ?? "").trim();
    const title = stripTags(String(data.title ?? "")) || (bvid || "B 站视频");
    const owner = (data.owner && typeof data.owner === "object" ? data.owner : {}) as Record<string, unknown>;
    const author = String(owner.name ?? "").trim().slice(0, 80);
    const desc = String(data.desc ?? "").trim();
    const duration = formatDuration(data.duration);
    const publishedAt = formatUnixDate(data.pubdate);
    const cover = safeHttpUrl(String(data.pic ?? ""), "https://www.bilibili.com/") || undefined;
    const pages = Array.isArray(data.pages) ? data.pages as Array<Record<string, unknown>> : [];
    const url = buildBilibiliVideoUrl(rawUrl, bvid);
    const valid = validateExternalClipUrl(url);
    if (!valid.ok) throw new LinkClipError(valid.code, valid.message);
    const lines: string[] = [];
    if (cover) lines.push(`![封面](${cover})`, "");
    if (author || duration || publishedAt) {
        const metaBits = [author ? `UP 主：${author}` : "", duration ? `时长：${duration}` : "", publishedAt ? `发布：${publishedAt}` : ""].filter(Boolean);
        lines.push(`> ${metaBits.join(" · ")}`, "");
    }
    if (desc) lines.push(desc, "");
    if (pages.length > 1) {
        lines.push("## 分 P");
        for (const page of pages) {
            const index = Number(page.page) || 1;
            const part = String(page.part ?? `P${index}`).trim();
            const dur = formatDuration(page.duration);
            const pUrl = `https://www.bilibili.com/video/${bvid}?p=${index}`;
            lines.push(`${index}. [${part}](${pUrl})${dur ? ` · ${dur}` : ""}`);
        }
        lines.push("");
    }
    lines.push(`[在哔哩哔哩打开原视频](${url})`);
    const images = cover ? [{ url: cover, referer: "https://www.bilibili.com/" }] : [];
    return {
        url,
        canonicalUrl: valid.canonicalUrl,
        platform: "bilibili-video",
        title: title.slice(0, 200),
        author,
        site: "哔哩哔哩",
        ...(bvid ? { bvid } : {}),
        ...(Number(data.cid) > 0 ? { cid: Number(data.cid) } : (Number(pages[0]?.cid) > 0 ? { cid: Number(pages[0]?.cid) } : {})),
        ...(String(owner.mid ?? "").trim() ? { accountId: String(owner.mid).trim() } : {}),
        publishedAt,
        description: desc.slice(0, 500),
        markdown: lines.join("\n").trim(),
        images,
        ...(cover ? { cover } : {}),
    };
}

/* ------------------------------- B 站专栏 ------------------------------- */

export function parseBilibiliColumnHtml(html: string, rawUrl: string): LinkClipPreview {
    const valid = validateExternalClipUrl(rawUrl);
    if (!valid.ok) throw new LinkClipError(valid.code, valid.message);
    const meta = extractMeta(html);
    const contentHtml = findElementByAttr(html, "div", "class", "opus-module-content", "contains")
        || findElementByAttr(html, "div", "id", "read-article-holder")
        || findElementByAttr(html, "div", "class", "article-holder", "contains")
        || (() => {
            const m = /<article\b[^>]*>/i.exec(html);
            return m ? balancedInner(html, m.index, "article") : null;
        })();
    if (!contentHtml || !stripTags(contentHtml).trim()) {
        if (CHALLENGE_PATTERN.test(html)) throw new LinkClipError("challenge", "B 站专栏要求验证或登录");
        throw new LinkClipError("empty-content", "B 站专栏正文为空");
    }
    const title = (meta["og:title"] || meta["twitter:title"] || stripTags(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "") || "B 站专栏").slice(0, 200);
    const author = (meta["author"] || meta["og:article:author"] || stripTags(findElementByAttr(html, "a", "class", "up-name", "contains") || "") || "").trim().slice(0, 80);
    const publishedAt = (meta["article:published_time"] || meta["og:article:published_time"] || "").trim().slice(0, 40);
    const description = (meta["og:description"] || meta["description"] || "").trim().slice(0, 500);
    const converted = htmlToMarkdown(contentHtml, valid.url, "https://www.bilibili.com/");
    if (!converted.markdown.trim()) throw new LinkClipError("empty-content", "B 站专栏正文为空");
    const cover = safeHttpUrl(meta["og:image"] || meta["twitter:image"], valid.url) || undefined;
    const images = mergeImages(converted.images, cover ? [{ url: cover, referer: "https://www.bilibili.com/" }] : []);
    return {
        url: valid.url,
        canonicalUrl: valid.canonicalUrl,
        platform: "bilibili-column",
        title,
        author,
        site: "哔哩哔哩",
        publishedAt,
        description,
        markdown: converted.markdown,
        images,
        ...(cover ? { cover } : {}),
    };
}

/* ------------------------------- 文档组装 ------------------------------- */

export function previewExcerpt(preview: Pick<LinkClipPreview, "description" | "markdown">, max = 180): string {
    const source = (preview.description || preview.markdown || "").replace(/[#>*`_\[\]()!-]/g, " ").replace(/\s+/g, " ").trim();
    return source.length > max ? `${source.slice(0, max)}…` : source;
}

export function buildLinkClipMarkdown(preview: LinkClipPreview, imageMap: ReadonlyMap<string, string> = new Map()): string {
    let body = String(preview.markdown ?? "").trim();
    for (const [remote, local] of imageMap) {
        if (!remote || !local) continue;
        body = body.split(`](${remote})`).join(`](${local})`);
        body = body.split(remote).join(local);
    }
    for (const image of preview.images || []) {
        if (!image?.url) continue;
        const local = imageMap.get(image.url);
        const target = local || image.url;
        if (!body.includes(target)) body += `\n\n![图片](${target})`;
    }
    const metaLines: string[] = [];
    const bits = [preview.site, preview.author, preview.publishedAt].filter(Boolean);
    if (bits.length > 0) metaLines.push(`> ${bits.join(" · ")}`);
    metaLines.push(`> [原文链接](${preview.url})`);
    const parts = [metaLines.join("\n"), body, `---\n\n原链接：${preview.url}`].filter((part) => part.trim().length > 0);
    return `${parts.join("\n\n")}\n`;
}

export function buildLinkClipDocumentPath(folder: string | undefined, title: string): { folder: string; title: string; hPath: string } {
    const safeFolder = sanitizeRootPrefix(folder || "/04-小驴拾遗/剪藏", "/04-小驴拾遗/剪藏");
    const safeTitle = sanitizeDocTitleSegment(title, "链接剪藏", 80);
    const normalizedFolder = safeFolder ? (safeFolder.startsWith("/") ? safeFolder : `/${safeFolder}`) : "";
    return { folder: normalizedFolder || "/", title: safeTitle, hPath: `${normalizedFolder}/${safeTitle}` };
}

export function platformLabelKey(platform: LinkClipPlatform): string {
    return `linkClip.platform.${platform}`;
}
