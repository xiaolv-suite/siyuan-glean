/**
 * 思源 hpath 解析（3.9+）。
 *
 * 3.9 起文档标题允许包含 `/`，在 hpath 中以 `\/` 转义（`\\` 表示字面反斜杠）。
 * 直接 `hpath.split("/")` 会把「A/B」这样一个标题劈成两层目录，父目录、同系列文章、
 * 面包屑与标题都会错。本模块是拾遗唯一的 hpath 切分事实源。
 */

const NODE_TITLE_ESCAPES: Record<string, string> = { "/": "/", "\\": "\\" };

/** hpath → 路径段（不含空段）。兼容未转义的旧数据。 */
export function splitHPath(hpath: unknown): string[] {
    const raw = typeof hpath === "string" ? hpath : "";
    const parts: string[] = [];
    let current = "";
    for (let index = 0; index < raw.length; index += 1) {
        const char = raw[index];
        const next = raw[index + 1];
        if (char === "\\" && next !== undefined && NODE_TITLE_ESCAPES[next] !== undefined) {
            current += NODE_TITLE_ESCAPES[next];
            index += 1;
            continue;
        }
        if (char === "/") {
            if (current) parts.push(current);
            current = "";
            continue;
        }
        current += char;
    }
    if (current) parts.push(current);
    return parts;
}

/** hpath → 末段标题（不劈断含 `/` 的标题）。 */
export function docTitleFromHPath(hpath: unknown, fallback = ""): string {
    const parts = splitHPath(hpath);
    return parts.length ? parts[parts.length - 1] : fallback;
}

/** 路径段 → hpath（标题内的 `/`、`\` 按思源规则转义）。 */
export function joinHPath(parts: readonly string[]): string {
    const safe = parts
        .map((part) => String(part ?? "").replace(/\\/g, "\\\\").replace(/\//g, "\\/"))
        .filter(Boolean);
    return safe.length ? `/${safe.join("/")}` : "/";
}

/** hpath → 父目录 hpath（顶层文档返回空串）。按段回退，不会在含 `/` 的标题内部切断。 */
export function parentHPath(hpath: unknown): string {
    const parts = splitHPath(hpath);
    return parts.length > 1 ? joinHPath(parts.slice(0, -1)) : "";
}
