/**
 * 小驴人脉信任清单只读角标投影（Phase 2）。
 * 纯函数：不写属性、不写正文、不调用人脉写接口；无匹配/未知平台/人脉未安装一律返回 null。
 */
export type CreatorTrustLevel = "core" | "recommended" | "watch" | "avoid";
export interface CreatorTrustBadge {
    level: "core" | "avoid";
    emoji: "🛡️" | "⛔";
    label: string;
    domains: string[];
    text: string;
    contactId?: string;
}
export interface CreatorTrustQuery {
    platform: "wechat" | "bilibili" | "xiaohongshu" | "douyin" | "zhihu" | "x" | "youtube" | "blog" | "podcast" | "other";
    accountId?: string;
    name?: string;
}

export function platformForClip(site: string, url: string): CreatorTrustQuery["platform"] | null {
    const text = `${String(site ?? "")} ${String(url ?? "")}`.toLowerCase();
    if (/mp\.weixin\.qq\.com|weixin\.qq\.com|微信公众号|微信/.test(text)) return "wechat";
    if (/bilibili\.com|b23\.tv|哔哩哔哩|\bb站\b/.test(text)) return "bilibili";
    if (/xiaohongshu\.com|xhslink\.com|小红书/.test(text)) return "xiaohongshu";
    if (/douyin\.com|抖音/.test(text)) return "douyin";
    if (/zhihu\.com|知乎/.test(text)) return "zhihu";
    if (/(?:^|\s)(?:x\.com|twitter\.com)(?:\/|\s|$)/.test(text)) return "x";
    if (/youtube\.com|youtu\.be/.test(text)) return "youtube";
    return null;
}

export function buildCreatorTrustQuery(site: string, author: string, url: string, accountId?: string): CreatorTrustQuery | null {
    const platform = platformForClip(site, url);
    if (!platform) return null;
    const name = String(author ?? "").trim().slice(0, 120);
    const account = String(accountId ?? "").trim().slice(0, 200);
    if (!name && !account) return null;
    return { platform, ...(account ? { accountId: account } : {}), ...(name ? { name } : {}) };
}

export function trustCacheKey(query: CreatorTrustQuery): string {
    return `${query.platform}|${query.accountId || ""}|${(query.name || "").toLowerCase()}`;
}

export function badgeFromTrustRecord(record: unknown): CreatorTrustBadge | null {
    if (!record || typeof record !== "object") return null;
    const raw = record as Record<string, unknown>;
    const levelRaw = String(raw.trustLevel ?? "").trim().toLowerCase();
    if (levelRaw !== "core" && levelRaw !== "avoid") return null;
    const domains = Array.isArray(raw.domains) ? raw.domains.map((d) => String(d ?? "").trim()).filter(Boolean).slice(0, 2) : [];
    const emoji = levelRaw === "core" ? "🛡️" : "⛔";
    const label = levelRaw === "core" ? "核心信任" : "避雷拉黑";
    const text = `${emoji} ${label}${domains.length ? ` · ${domains.join(" / ")}` : ""}`;
    const contactId = String(raw.docId ?? raw.id ?? "").trim() || undefined;
    return { level: levelRaw, emoji, label, domains, text, ...(contactId ? { contactId } : {}) };
}
