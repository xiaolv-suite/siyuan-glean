import { canonicalWechatUrlKey } from "./wechat.ts";

/**
 * URL 的唯一比较键（S2/T-1707）。
 *
 * 这是查重用的规范化，不是用户可见 URL 的格式化：调用方仍应把原始
 * URL 写入 custom-clip-url。只接受 http(s)，去掉 hash、默认端口和非根
 * 路径末尾的斜杠；query 的顺序和值保持不变，避免改变来源语义。
 */
export function normalizeUrl(raw: string): string {
    const value = String(raw ?? "").trim();
    if (!value) return "";
    try {
        const parsed = new URL(value);
        const protocol = parsed.protocol.toLowerCase();
        if (protocol !== "http:" && protocol !== "https:") return "";
        parsed.protocol = protocol;
        parsed.hostname = parsed.hostname.toLowerCase();
        if ((protocol === "http:" && parsed.port === "80") || (protocol === "https:" && parsed.port === "443")) {
            parsed.port = "";
        }
        parsed.hash = "";
        if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, "");
        return parsed.toString();
    } catch {
        return "";
    }
}

/** 剥离思源导出的 YAML frontmatter；仅匹配真正的 key: value 元数据，不误吞 `---` 包裹的正文或模板头。 */
export function stripFrontmatter(markdown: string): string {
    return markdown.replace(/^\uFEFF?---[ \t]*\r?\n(?:[A-Za-z0-9_-]+:[^\r\n]*(?:\r?\n|$))+(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/, "");
}

/** 来源证据比较键：在 normalizeUrl 基础上解码 `%28/%29` 等百分号编码差异（仅比较，不改用户 URL）。 */
export function comparableUrl(raw: string): string {
    const normal = normalizeUrl(raw);
    if (!normal) return "";
    try { return decodeURI(normal); } catch { return normal; }
}

export interface MarkdownLinkMatch {
    text: string;
    href: string;
    start: number;
    end: number;
}

/** 找出一行内所有 `[text](href)` 链接；目标地址支持成对括号与 `"title"`。 */
export function findMarkdownLinks(line: string): MarkdownLinkMatch[] {
    const links: MarkdownLinkMatch[] = [];
    for (let i = 0; i < line.length; i += 1) {
        if (line[i] !== "[") continue;
        const close = line.indexOf("]", i + 1);
        if (close < 0 || line[close + 1] !== "(") continue;
        let j = close + 2;
        let depth = 1;
        let href = "";
        let end = -1;
        while (j < line.length) {
            const ch = line[j];
            if (ch === "\\" && j + 1 < line.length) { href += line[j + 1]; j += 2; continue; }
            if (ch === "(") depth += 1;
            else if (ch === ")") { if (--depth === 0) { end = j + 1; break; } }
            else if (depth === 1 && /\s/.test(ch)) {
                const title = /^\s+(?:"[^"]*")?\s*\)/.exec(line.slice(j));
                if (title) end = j + title[0].length;
                break;
            }
            href += ch;
            j += 1;
        }
        if (end < 0) { i = close; continue; }
        links.push({ text: line.slice(i + 1, close), href, start: i, end });
        i = end - 1;
    }
    return links;
}

/** 仅当整段文本恰好是一个 `[text](href)`（允许首尾空白）时返回解析结果。 */
export function parseStandaloneMarkdownLink(value: string): MarkdownLinkMatch | null {
    const content = value.trim();
    const links = findMarkdownLinks(content);
    return links.length === 1 && links[0].start === 0 && links[0].end === content.length ? links[0] : null;
}

/** 去掉 URL 尾部标点，但保留 URL 自身成对的右括号（如 `Mercury_(planet)`）。 */
export function trimUrlPunctuation(value: string): string {
    let url = String(value ?? "").trim();
    while (url && /[),.;!?'"\]]/.test(url[url.length - 1])) {
        if (url.endsWith(")")) {
            let balance = 0;
            for (const ch of url) balance += ch === "(" ? 1 : ch === ")" ? -1 : 0;
            if (balance >= 0) break;
        }
        url = url.slice(0, -1);
    }
    return url;
}

const TRACKING_QUERY_PARAMS = new Set([
    "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
    "fbclid", "gclid", "dclid", "msclkid", "_hsenc", "_hsmi", "mkt_tok",
    "chksm", "mpshare", "scene", "subscene", "clicktime", "enterid", "ascene", "devicetype", "version", "nettype", "lang", "pass_ticket", "wx_header",
    "poc_token", "exportkey", "abtest_cookie", "sessionid", "key", "uin",
    "spm_id_from", "from_source", "from", "vd_source", "share_source", "share_medium"
]);

/**
 * 提取 URL 的权威内容比较键（T-1799 / T-3372）：
 * 1. 基础规范化（协议/域名小写、去掉默认端口、去尾斜杠、去 hash）；
 * 2. 剥离无损分享/推广跟踪参数（如 utm_*、chksm、spm_id_from 等）；
 * 3. 对剩余的合法业务参数按字母排序，生成稳定的内容指纹。
 */
export function canonicalUrlKey(raw: string): string {
    const value = String(raw ?? "").trim();
    if (!value) return "";
    try {
        const parsed = new URL(value);
        const protocol = parsed.protocol.toLowerCase();
        if (protocol !== "http:" && protocol !== "https:") return "";
        parsed.protocol = protocol;
        parsed.hostname = parsed.hostname.toLowerCase();
        if ((protocol === "http:" && parsed.port === "80") || (protocol === "https:" && parsed.port === "443")) {
            parsed.port = "";
        }
        parsed.hash = "";
        while (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
            parsed.pathname = parsed.pathname.slice(0, -1);
        }
        const entries = [...parsed.searchParams.entries()]
            .filter(([k]) => !TRACKING_QUERY_PARAMS.has(k.toLowerCase()) && !k.toLowerCase().startsWith("utm_"));
        entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        parsed.search = "";
        for (const [k, v] of entries) {
            parsed.searchParams.append(k, v);
        }
        return parsed.toString();
    } catch {
        return "";
    }
}

export function isSimilarUrl(urlA: string, urlB: string): boolean {
    const wechatA = canonicalWechatUrlKey(urlA);
    const wechatB = canonicalWechatUrlKey(urlB);
    if (wechatA && wechatB && wechatA === wechatB) return true;
    const keyA = canonicalUrlKey(urlA);
    const keyB = canonicalUrlKey(urlB);
    return Boolean(keyA && keyB && keyA === keyB);
}
