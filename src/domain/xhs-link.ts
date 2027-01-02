/**
 * 小红书降级处理（Phase 2）：公开页面 OG 尽力提取 + 分享文案解析。
 * 明确不做反爬签名逆向、不绕过登录/验证码/风控、不内置公共解析代理。
 */
import type { LinkClipPreview } from "./link-clip-v2";

export interface XhsShareTextParts {
    url: string;
    title: string;
    description: string;
    author: string;
    tags: string[];
}

export interface XhsPublicPageParts {
    title: string;
    description: string;
    author: string;
    cover: string;
    tags: string[];
}

const XHS_URL_PATTERN = /https?:\/\/(?:www\.)?(?:xiaohongshu\.com|xhslink\.com)\/[^\s<>"'，。！？、；)）]+/i;
const XHS_SHARE_HINT = /小红书|xhslink\.com|xiaohongshu\.com/i;
const XHS_BLOCK_PATTERN = /(?:安全验证|请完成验证|滑动验证|验证码|登录后查看|请先登录|你访问的页面|当前笔记暂时无法浏览|笔记不存在|404|just a moment|verify you are human|captcha|risk control)/i;

export function isXhsInput(raw: string): boolean {
    const text = String(raw ?? "").trim();
    return Boolean(text) && (XHS_URL_PATTERN.test(text) || XHS_SHARE_HINT.test(text));
}

function cleanUrlCandidate(raw: string): string {
    let value = raw.trim().replace(/[),.;，。；]+$/u, "");
    try {
        const url = new URL(value);
        if (url.protocol !== "http:" && url.protocol !== "https:") return "";
        const host = url.hostname.toLowerCase();
        if (!(host === "xiaohongshu.com" || host.endsWith(".xiaohongshu.com") || host === "xhslink.com" || host.endsWith(".xhslink.com"))) return "";
        const drop = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "share_source", "share_medium", "share_token", "share_from", "share_id", "xhsshare", "spm", "from", "source", "appuid", "apptime", "author_share", "share_from_user_hidden", "type", "theme", "xsec_source"]);
        const kept: Array<[string, string]> = [];
        for (const [key, val] of url.searchParams.entries()) {
            if (key.toLowerCase().startsWith("utm_") || drop.has(key.toLowerCase())) continue;
            kept.push([key, val]);
        }
        kept.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
        const qs = kept.map(([k, v]) => `${k}=${v}`).join("&");
        const path = url.pathname.replace(/\/+$/, "") || "/";
        return `${url.protocol}//${host}${path}${qs ? `?${qs}` : ""}`;
    } catch {
        return "";
    }
}

export function extractXhsUrl(raw: string): string {
    const match = XHS_URL_PATTERN.exec(String(raw ?? ""));
    return match ? cleanUrlCandidate(match[0]) : "";
}

function stripShareNoise(text: string): string {
    return text
        .replace(/复制本条信息[^\n]*/g, " ")
        .replace(/打开【?小红书】?[^\n]*/g, " ")
        .replace(/查看精彩内容[!！。.]*/g, " ")
        .replace(/小红书号[:：]?\s*\S+/g, " ")
        .replace(/https?:\/\/\S+/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
}

export function parseXhsShareText(raw: string): XhsShareTextParts {
    const input = String(raw ?? "").trim();
    const url = extractXhsUrl(input);
    const withoutUrl = input.replace(XHS_URL_PATTERN, " ");
    const tags = Array.from(new Set((withoutUrl.match(/#([^\s#，,。！？!?]+)/gu) || []).map((tag) => tag.replace(/^#/, "").trim()).filter(Boolean))).slice(0, 20);
    const cleaned = stripShareNoise(withoutUrl.replace(/#[^\s#，,。！？!?]+/gu, " "));
    const authorMatch = /(?:作者|博主|小红书号)[:：]\s*([^\s，,。.!！?？]{1,60})/u.exec(cleaned) || /@([^\s，,。.!！?？]{1,60})/u.exec(cleaned);
    const author = (authorMatch?.[1] || "").trim();
    const body = cleaned.replace(/(?:作者|博主|小红书号)[:：]\s*\S+/u, " ").replace(/@\S+/u, " ").replace(/\s+/g, " ").trim();
    const title = body.slice(0, 120) || (url ? "小红书笔记" : "");
    return { url, title, description: body.slice(0, 1200), author, tags };
}

export function parseXhsPublicHtml(html: string, _rawUrl: string): { ok: true; page: XhsPublicPageParts } | { ok: false; code: "challenge" | "empty" } {
    const source = String(html ?? "");
    const meta = (key: string): string => {
        const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`<meta\\b[^>]*(?:property|name)\\s*=\\s*["']${escaped}["'][^>]*>`, "i");
        const tag = re.exec(source)?.[0] || "";
        return decodeHtml((/content\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] || "").trim());
    };
    const title = meta("og:title") || decodeHtml(stripTagScanner(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(source)?.[1] || "").trim());
    const description = meta("og:description") || meta("description");
    const author = meta("author") || meta("og:article:author") || meta("og:xhs:note_author") || "";
    const cover = meta("og:image") || "";
    const tags = Array.from(new Set((description.match(/#[^\s#，,。！？!?]+/gu) || []).map((tag) => tag.replace(/^#/, "").trim()).filter(Boolean))).slice(0, 12);
    const blocked = XHS_BLOCK_PATTERN.test(source) && !title && !description;
    if (blocked) return { ok: false, code: "challenge" };
    if (!title && !description) return { ok: false, code: "empty" };
    return { ok: true, page: { title: (title || "小红书笔记").slice(0, 200), description: description.slice(0, 1200), author: author.slice(0, 80), cover, tags } };
}

function stripTagScanner(input: string): string {
    let out = "";
    let cursor = 0;
    while (cursor < input.length) {
        const ch = input[cursor]!;
        if (ch === "<") {
            const end = input.indexOf(">", cursor + 1);
            if (end >= 0) { cursor = end + 1; continue; }
            break;
        }
        out += ch;
        cursor += 1;
    }
    return out;
}

function decodeHtml(value: string): string {
    // 保留 &lt; &gt; &amp; 原样，避免反斜杠/实体双重解码还原出 HTML 标签。
    return String(value ?? "")
        .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
            const code = parseInt(hex, 16);
            return code > 31 && code < 0x110000 && code !== 60 && code !== 62 && code !== 38 ? String.fromCodePoint(code) : "";
        })
        .replace(/&#(\d+);/g, (_, dec: string) => {
            const code = parseInt(dec, 10);
            return code > 31 && code < 0x110000 && code !== 60 && code !== 62 && code !== 38 ? String.fromCodePoint(code) : "";
        })
        .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&nbsp;/gi, " ");
}

function escapeMdLine(text: string): string {
    return String(text ?? "").replace(/[<>]/g, (ch) => (ch === "<" ? "&lt;" : "&gt;")).replace(/\s+/g, " ").trim();
}

export function buildXhsPreview(input: { url: string; title: string; description: string; author: string; tags: string[]; cover?: string; degraded: boolean; source: "public" | "share-text" }): LinkClipPreview {
    const url = cleanUrlCandidate(input.url) || input.url;
    const title = escapeMdLine(input.title || "小红书笔记").slice(0, 200);
    const desc = escapeMdLine(input.description).slice(0, 2000);
    const tagLine = input.tags.length ? `\n\n标签：${input.tags.map((tag) => `#${escapeMdLine(tag)}`).join(" ")}` : "";
    const lines: string[] = [`> 来源：[小红书](${url})${input.author ? ` · 作者：${escapeMdLine(input.author)}` : ""}`, ""];
    if (input.cover) lines.push(`![封面](${input.cover})`, "");
    lines.push(desc || "（仅获取到公开标题；正文请粘贴 App 分享文案或手动复制。）", tagLine.trim());
    if (input.degraded) lines.push("", "> 说明：公开页面受登录/验证/风控限制，已按分享文案/公开元信息降级收录；未绕过任何登录或验证。");
    const images = input.cover ? [{ url: input.cover, referer: "https://www.xiaohongshu.com/" }] : [];
    return {
        url,
        canonicalUrl: url,
        platform: "xiaohongshu",
        title,
        author: escapeMdLine(input.author).slice(0, 80),
        site: "小红书",
        publishedAt: "",
        description: desc.slice(0, 500),
        markdown: lines.join("\n").trim(),
        images,
        ...(input.cover ? { cover: input.cover } : {}),
    };
}

export function xhsCodeForFailure(code: "challenge" | "empty" | "no-link"): "challenge" | "empty-content" | "xhs-no-link" {
    if (code === "no-link") return "xhs-no-link";
    return code === "challenge" ? "challenge" : "empty-content";
}
