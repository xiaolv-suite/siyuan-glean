/**
 * T-W4-06② 只读死链体检纯函数层：只解析/分类/渲染，不 import siyuan、api、DOM 或写接口。
 */
import { findMarkdownLinks, stripFrontmatter, trimUrlPunctuation } from "./url.ts";

export type DeadLinkKind = "http" | "siyuan-block" | "asset";
export type DeadLinkVerdict = "alive" | "dead" | "unverified";
export type DeadLinkScope = "current" | "library";

export interface ExtractedDeadLink {
    line: number;
    text: string;
    target: string;
    kind: DeadLinkKind;
}

export interface DeadLinkOccurrence extends ExtractedDeadLink {
    scope: DeadLinkScope;
    sourceId: string;
    sourceTitle: string;
    sourcePath: string;
}

export interface DeadLinkResult extends DeadLinkOccurrence {
    verdict: DeadLinkVerdict;
    reason: string;
}

export interface DeadLinkSummary {
    total: number;
    dead: number;
    alive: number;
    unverified: number;
}

export interface DeadLinkReport {
    scope: DeadLinkScope;
    sourceTitle: string;
    sourcePath: string;
    checkedAt: string;
    offline: boolean;
    items: DeadLinkResult[];
    summary: DeadLinkSummary;
}

const BLOCK_ID = /^\d{14}-[0-9a-z]{7}$/i;

/** 仅识别可判定的只读链接：http(s)、思源块引用、assets 本地资源；其余 scheme 跳过。 */
export function classifyDeadLinkTarget(raw: string): { target: string; kind: DeadLinkKind } | null {
    const value = trimUrlPunctuation(String(raw ?? "").trim());
    if (!value || value.startsWith("#") || /^(?:javascript|mailto|tel|data):/i.test(value)) return null;
    const block = /^siyuan:\/\/blocks\/([0-9a-z-]{16,})/i.exec(value);
    if (block && BLOCK_ID.test(block[1])) return { target: `siyuan://blocks/${block[1]}`, kind: "siyuan-block" };
    if (/^https?:\/\//i.test(value)) return { target: value, kind: "http" };
    const asset = /^(?:\.\/|\/)?(assets\/[^\s"'<>?#]+)/i.exec(value);
    if (asset) return { target: asset[1], kind: "asset" };
    return null;
}

/** 从 Markdown 提取链接；跳过 frontmatter、围栏代码块、行内代码，避免把示例代码误报为死链。 */
export function extractDeadLinks(markdown: string): ExtractedDeadLink[] {
    const out: ExtractedDeadLink[] = [];
    const lines = stripFrontmatter(String(markdown ?? "")).split(/\r?\n/);
    let fence = "";
    const push = (line: number, raw: string, text: string) => {
        const hit = classifyDeadLinkTarget(raw);
        if (hit) out.push({ line, text: text.trim().slice(0, 120), target: hit.target, kind: hit.kind });
    };
    for (let i = 0; i < lines.length; i += 1) {
        const rawLine = lines[i];
        const fenceMark = /^\s*(```+|~~~+)/.exec(rawLine);
        if (fenceMark) {
            const ch = fenceMark[1][0];
            if (!fence) fence = ch;
            else if (fence === ch) fence = "";
            continue;
        }
        if (fence) continue;
        const masked = rawLine.replace(/(`+)([^`]*?)\1/g, (m) => " ".repeat(m.length));
        const markdownLinks = findMarkdownLinks(masked);
        for (const link of markdownLinks) push(i + 1, link.href, link.text);
        let rest = masked;
        for (const link of [...markdownLinks].sort((a, b) => b.start - a.start)) {
            rest = rest.slice(0, link.start) + " ".repeat(link.end - link.start) + rest.slice(link.end);
        }
        for (const m of rest.matchAll(/<((?:https?:\/\/|siyuan:\/\/blocks\/)[^>\s]+)>/g)) {
            push(i + 1, m[1], m[1]);
            rest = rest.slice(0, m.index!) + " ".repeat(m[0].length) + rest.slice(m.index! + m[0].length);
        }
        for (const m of rest.matchAll(/\(\(\s*(\d{14}-[0-9a-z]{7})\s+[^)]*\)\)/gi)) {
            push(i + 1, `siyuan://blocks/${m[1]}`, m[1]);
            rest = rest.slice(0, m.index!) + " ".repeat(m[0].length) + rest.slice(m.index! + m[0].length);
        }
        for (const m of rest.matchAll(/(?:^|[\s(])((?:https?:\/\/|assets\/)[^\s<>()]+)/gi)) push(i + 1, m[1], m[1]);
    }
    return out;
}

export function summarizeDeadLinks(items: readonly DeadLinkResult[]): DeadLinkSummary {
    const summary: DeadLinkSummary = { total: items.length, dead: 0, alive: 0, unverified: 0 };
    for (const item of items) summary[item.verdict] += 1;
    return summary;
}

export function renderDeadLinkText(report: DeadLinkReport): string {
    const s = report.summary;
    const head = [
        `只读死链体检（${report.scope === "current" ? "当前文档" : "拾遗库"}）`,
        `来源：${report.sourceTitle}${report.sourcePath ? `（${report.sourcePath}）` : ""}`,
        `时间：${report.checkedAt}；模式：${report.offline ? "本地/离线（外链未探测）" : "含外链联网探测"}`,
        `汇总：共 ${s.total} 条｜死链 ${s.dead}｜存活 ${s.alive}｜未确认 ${s.unverified}`,
    ];
    const rows = report.items.map((it) => `- [${it.verdict}] ${it.kind}${it.line > 0 ? ` L${it.line}` : ""} ${it.target} — ${it.reason}`);
    return [...head, ...rows].join("\n");
}

export function renderDeadLinkJson(report: DeadLinkReport): string {
    return `${JSON.stringify(report, null, 2)}\n`;
}

function csvCell(value: unknown): string {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function renderDeadLinkCsv(report: DeadLinkReport): string {
    const header = ["scope", "sourceTitle", "sourcePath", "line", "text", "target", "kind", "verdict", "reason", "checkedAt"];
    const rows = report.items.map((it) => [it.scope, it.sourceTitle, it.sourcePath, it.line, it.text, it.target, it.kind, it.verdict, it.reason, report.checkedAt]);
    return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}
