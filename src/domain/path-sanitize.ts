/**
 * 思源文档标题与路径段消毒工具（纯函数层）
 * 统一拦截非法字符、`%`、控制字符、换行、`.`/`..` 与清洗后空段。
 */

import { joinHPath, splitHPath } from "./hpath.ts";

const ILLEGAL_SEGMENT_CHARS_RE = /[/\\:<>|?*"~%\p{Cc}\p{Cf}\u2028\u2029\r\n]+/gu;

/**
 * 清洗单个文档标题或目录段：
 * - 剔除 `/`, `\`, `:`, `<`, `>`, `|`, `?`, `*`, `"`, `~`, `%`、控制字符与换行
 * - 折叠空白并按 Unicode 码点截断长度
 * - 拦截 `.`、`..` 与清洗后空串，返回 fallback
 */
export function sanitizeDocTitleSegment(raw: string, fallback = "未命名文档", maxLen = 80): string {
    const cleaned = String(raw ?? "")
        .replace(ILLEGAL_SEGMENT_CHARS_RE, " ")
        .replace(/\s+/g, " ")
        .trim();
    const bounded = [...cleaned].slice(0, Math.max(1, maxLen)).join("").trim();
    if (!bounded || /^[.\s]+$/.test(bounded)) {
        return fallback;
    }
    return bounded;
}

/**
 * 按路径段清洗笔记本内根前缀路径（返回 `""` 或 `/seg1/seg2`）。
 * 跳过空段、`.`、`..` 及清洗后为空的段。
 * 段切分走 hpath 转义规则：标题里的 `\/` 是字面斜杠，不是目录分隔符。
 */
export function sanitizeRootPrefix(rawPath: string | undefined, defaultPrefix = ""): string {
    const text = String(rawPath ?? "").trim();
    if (!text) return defaultPrefix;
    const segments = splitHPath(text)
        .map((seg) => sanitizeExistingPathSegment(seg))
        .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..");
    return segments.length > 0 ? joinHPath(segments) : defaultPrefix;
}

/** 已存在路径段的清洗：保留标题内的 `/`、`\`（3.9 合法，由 joinHPath 重新转义），
 *  只剔除内核不接受的结构字符/控制字符，避免把「A/B」写成「A B」落到别的目录。 */
function sanitizeExistingPathSegment(raw: string): string {
    return String(raw ?? "")
        .replace(/[:<>|?*"~%\p{Cc}\p{Cf}\u2028\u2029\r\n]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * 仅允许安全 `http:` / `https:` URL 进入 Markdown 链接，剔除空白与尖括号防链接逃逸。
 */
export function sanitizeSafeHttpUrl(rawUrl: string | undefined): string {
    const raw = String(rawUrl ?? "").trim();
    if (!raw || /[\s<>"'\u0000-\u001f]/.test(raw)) {
        // 先剥除可能由外部拼入的空白/控制字符再二次校验；若仍不合法则返回空串
        const stripped = raw.replace(/[\s\u0000-\u001f]+/g, "");
        if (!stripped) return "";
        try {
            const parsed = new URL(stripped);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
            if (/[<>()"\s]/.test(parsed.href)) return "";
            return parsed.href;
        } catch {
            return "";
        }
    }
    try {
        const parsed = new URL(raw);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
        return raw.replace(/[<>()"\s]/g, "");
    } catch {
        return "";
    }
}
