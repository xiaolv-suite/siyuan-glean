/**
 * 迁移启发式（DATA-CONTRACT §2）：从剪藏文档正文提取来源 URL。
 * 规划书铁律：正文启发式只用于迁移器回填时提取 URL，绝不作为剪藏唯一判定。
 *
 * 官方剪藏扩展默认模板的正文第二行是 `- [url](urlDecoded)` 链接行；
 * 不同模板/手工导入的形态各异，这里做多策略匹配并给每个候选打分。
 */

export interface UrlCandidate {
    url: string;
    /** 0-100：来源越靠前/形态越像剪藏模板，分越高 */
    score: number;
    reason: string;
}

import { comparableUrl, findMarkdownLinks, normalizeUrl as canonicalUrl, trimUrlPunctuation } from "./url.ts";

function isHttpUrl(value: string): boolean {
    return /^https?:\/\//i.test(value);
}

/**
 * 从 markdown 文本提取来源 URL 候选列表（按得分降序）。
 * 只看前 30 行——剪藏模板的链接行总在开头。
 */
export function extractUrlCandidates(markdown: string): UrlCandidate[] {
    const candidates: UrlCandidate[] = [];
    const seen = new Set<string>();
    const lines = markdown.split(/\r?\n/).slice(0, 30);

    lines.forEach((line, lineIndex) => {
        // 策略一：裸 URL 行（collect 收集箱/部分工具直接贴 URL）
        const bare = line.trim();
        if (isHttpUrl(bare) && !bare.includes(" ")) {
            push({ url: trimUrlPunctuation(bare), score: 80 - lineIndex, reason: "bare-url-line" });
        }
        // 策略二：markdown 链接，链接文本本身也是 URL 或与 href 同源（官方剪藏模板形态）
        for (const match of findMarkdownLinks(line)) {
            const text = trimUrlPunctuation(match.text);
            const href = trimUrlPunctuation(match.href);
            if (!isHttpUrl(href)) continue;
            const textKey = comparableUrl(text);
            const looksLikeClipper = isHttpUrl(text) || (textKey !== "" && textKey === comparableUrl(href));
            push({
                url: href,
                score: (looksLikeClipper ? 90 : 50) - lineIndex,
                reason: looksLikeClipper ? "clipper-template-link" : "markdown-link",
            });
        }
    });

    function push(candidate: UrlCandidate) {
        const key = canonicalUrl(candidate.url) || candidate.url.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        candidates.push(candidate);
    }

    return candidates.sort((a, b) => b.score - a.score);
}

/** 取最优候选；无候选返回 null。 */
export function bestUrlCandidate(markdown: string): UrlCandidate | null {
    return extractUrlCandidates(markdown)[0] ?? null;
}

const HTML_ENTITY: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©",
    hellip: "…", mdash: "—", ndash: "–", ouml: "ö", auml: "ä", uuml: "ü",
};

function decodeEntities(text: string): string {
    return text.replace(/&(?:#(\d+)|#[xX]([\da-f]+)|([a-z][\da-z]+));/gi, (all, dec: string | undefined, hex: string | undefined, name: string | undefined) => {
        if (dec !== undefined || hex !== undefined) {
            const codePoint = dec !== undefined ? Number(dec) : parseInt(hex ?? "", 16);
            if (!codePoint || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) return "";
            try { return String.fromCodePoint(codePoint); } catch { return all; }
        }
        return HTML_ENTITY[String(name ?? "").toLowerCase()] ?? all;
    });
}

/**
 * 粗略剥 markdown 标记，供字数统计用（不追求渲染级精度）。
 * 代码块/行内代码保留语义文本（只剥围栏与反引号），HTML 标签与属性剥离后
 * 只留下可见文本；避免代码密集页面字数被清零或属性词虚高。
 */
export function stripMarkdown(markdown: string): string {
    const codeSegments: string[] = [];
    const stash = (content: string): string => `\u0000${codeSegments.push(content) - 1}\u0000`;
    let text = String(markdown ?? "").replace(/\r\n?/g, "\n");
    text = text.replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n([\s\S]*?)^ {0,3}\1[`~]*[ \t]*$/gm, (_m, _fence, body: string) => stash(body.replace(/\n$/, "")));
    text = text.replace(/(`+)([\s\S]*?)\1/g, (_m, _fence, content: string) => {
        let code = content.replace(/\n/g, " ");
        if (code.length > 1 && code[0] === " " && code.endsWith(" ") && /[^ ]/.test(code)) code = code.slice(1, -1);
        return stash(code);
    });
    // 图片整体不作为正文；链接保留可见文字。
    text = text.replace(/!\[[^\]\n]*\]\((?:[^()\n]|\([^()\n]*\))*\)/g, " ");
    text = text.replace(/^ {0,3}\[[^\]\n]+\]:[ \t]*\S+.*$/gm, " ");
    text = text.replace(/\[([^\]\n]+)\]\[[^\]\n]*\]/g, "$1");
    text = text.split("\n").map((line) => {
        const links = findMarkdownLinks(line);
        if (!links.length) return line;
        let out = "";
        let cursor = 0;
        for (const link of links) {
            out += line.slice(cursor, link.start) + link.text;
            cursor = link.end;
        }
        return out + line.slice(cursor);
    }).join("\n");
    // 自动链接与 HTML/实体：剥离标签和属性，保留可见文本与实体语义。
    text = text.replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/gi, "$1");
    text = text.replace(/<!--[\s\S]*?-->/g, " ");
    text = text.replace(/<![^>\n]*>/g, " ");
    text = text.replace(/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*?)?\/?>/g, " ");
    text = decodeEntities(text);
    // Markdown 块标记。
    text = text.replace(/^#{1,6}[ \t]+/gm, "");
    text = text.replace(/^ {0,3}>+[ \t]?/gm, "");
    text = text.replace(/^[ \t]*[-+*][ \t]+/gm, "");
    text = text.replace(/[*_~]+/g, "");
    text = text.replace(/\{[^}]*\}/g, " ");
    return text.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => codeSegments[Number(index)] ?? "");
}
