/**
 * 设置搜索（T-2713 快赢切片）：全量设置项目的纯检索索引与匹配/排序逻辑。
 *
 * 只读、无状态、不依赖 DOM / Svelte / 思源 API：
 * - 条目用既有 i18n 键（titleKey/descKey/extraKeys）与少量稳定技术别名描述；
 * - 未知语言键回退原键名（由调用方 lookup 决定），缺键测试在单测里守门；
 * - 归一化 NFKC + 小写 + 空白折叠；多关键词按 AND 匹配标题/描述/别名/技术关键词；
 * - 排序：精确标题 > 标题前缀 > 标题包含 > 描述/别名命中，再按目录顺序稳定排序。
 */

export type SettingsSearchSectionId =
    | "workspace"
    | "resurface"
    | "reading"
    | "ai"
    | "aiChannel"
    | "integration"
    | "data"
    | "maintenance";

export interface SettingsSearchEntry {
    id: string;
    section: SettingsSearchSectionId;
    titleKey: string;
    descKey?: string;
    /** 额外用于匹配、但不展示在结果里的既有 i18n 键（如选项标签、同义说明）。 */
    extraKeys?: readonly string[];
    /** 技术别名/近义词（ASCII 大小写不敏感；不放裸中文，中文走既有文案键）。 */
    keywords?: readonly string[];
    /** 目标行按当前草稿状态不可见时的回退定位（如自定义通道字段、打卡事项）。 */
    fallbackId?: string;
}

export interface SettingsSearchHit {
    entry: SettingsSearchEntry;
    title: string;
    description: string;
    score: number;
}

export const SETTINGS_SEARCH_ENTRIES: readonly SettingsSearchEntry[] = [
    { id: "anchorNotebooks", section: "workspace", titleKey: "settings.anchorNotebooks", descKey: "settings.anchorNotebooksDesc", keywords: ["notebook", "library", "workspace"] },
    { id: "snapshotOnCapture", section: "workspace", titleKey: "settings.snapshotOnCapture", descKey: "settings.snapshotOnCaptureHint", keywords: ["snapshot", "html", "capture", "asset"] },
    { id: "cloudInboxEnabled", section: "workspace", titleKey: "settings.cloudInboxEnabled", descKey: "settings.cloudInboxEnabledDesc", keywords: ["cloud", "inbox", "sync", "vip"] },
    { id: "autoTriageEnabled", section: "workspace", titleKey: "settings.autoTriageEnabled", descKey: "settings.autoTriageEnabledDesc", keywords: ["triage", "auto"] },
    { id: "resurfaceCount", section: "resurface", titleKey: "settings.resurfaceCount", keywords: ["resurface", "daily", "count"] },
    { id: "resurfaceIncludeDone", section: "resurface", titleKey: "settings.resurfaceIncludeDone", keywords: ["resurface", "done", "highlights"] },
    { id: "inboxQuota", section: "resurface", titleKey: "settings.inboxQuota", keywords: ["inbox", "quota", "threshold"] },
    { id: "staleDays", section: "resurface", titleKey: "settings.staleDays", keywords: ["stale", "archive", "days"] },
    { id: "readerNativeTab", section: "reading", titleKey: "settings.readerNativeTab", descKey: "settings.readerNativeTabHint", keywords: ["reader", "native", "tab"] },
    { id: "readerMode", section: "reading", titleKey: "settings.readerMode", descKey: "settings.readerModeHint", extraKeys: ["reader.modeRead", "reader.modeEdit"], keywords: ["reader", "mode", "read", "edit"] },
    { id: "aiEnrichMode", section: "ai", titleKey: "settings.aiEnrichMode", descKey: "settings.aiEnrichModeDesc", extraKeys: ["settings.modeOff", "settings.modeManual", "settings.modeAuto"], keywords: ["ai", "enrich", "mode", "auto", "manual", "off"] },
    { id: "aiDailyCap", section: "ai", titleKey: "settings.aiDailyCap", descKey: "settings.aiDailyCapDesc", keywords: ["ai", "quota", "limit", "cap", "token"] },
    { id: "aiTodayUsage", section: "ai", titleKey: "settings.aiTodayUsage", descKey: "settings.aiTodayUsageDesc", keywords: ["ai", "usage", "quota", "count"] },
    { id: "aiDedup", section: "ai", titleKey: "settings.aiDedup", descKey: "settings.aiDedupDesc", keywords: ["ai", "dedup", "semantic", "embedding", "duplicate"] },
    { id: "aiRelated", section: "ai", titleKey: "settings.aiRelated", keywords: ["ai", "related", "recommend"] },
    { id: "aiFormatting", section: "ai", titleKey: "formatting.enable", descKey: "formatting.enableHint", keywords: ["format", "formatting"] },
    { id: "aiActions", section: "ai", titleKey: "settings.aiSummaryActions", keywords: ["ai", "actions", "summary", "preset"] },
    { id: "aiAuthorSuggestion", section: "ai", titleKey: "author.suggestion.enable", descKey: "author.suggestion.enableHint", keywords: ["author", "suggestion"] },
    { id: "aiQuestionCard", section: "ai", titleKey: "flashcard.aiEnable", descKey: "flashcard.aiEnableHint", keywords: ["flashcard", "question", "card"] },
    { id: "aiReaderAi", section: "ai", titleKey: "settings.aiReaderAi", descKey: "settings.aiReaderAiDesc", keywords: ["reader", "reading", "ai"] },
    { id: "aiArticleQuestion", section: "ai", titleKey: "reader.articleQuestion.enable", descKey: "reader.articleQuestion.enableHint", keywords: ["article", "question", "reader"] },
    { id: "aiChannel", section: "aiChannel", titleKey: "settings.aiChannel", descKey: "settings.aiChannelDesc", extraKeys: ["settings.channelSiyuan", "settings.channelCustom"], keywords: ["ai", "channel", "provider", "endpoint", "api"] },
    { id: "customBaseUrl", section: "aiChannel", titleKey: "settings.customBaseUrl", fallbackId: "aiChannel", keywords: ["custom", "url", "endpoint", "api", "base"] },
    { id: "customModel", section: "aiChannel", titleKey: "settings.customModel", fallbackId: "aiChannel", keywords: ["custom", "model", "llm", "api"] },
    { id: "customSecretName", section: "aiChannel", titleKey: "settings.customSecretName", descKey: "settings.customSecretDesc", fallbackId: "aiChannel", keywords: ["custom", "secret", "key", "token", "vault"] },
    { id: "testConnection", section: "aiChannel", titleKey: "settings.testConnection", fallbackId: "aiChannel", keywords: ["custom", "test", "connection", "endpoint"] },
    { id: "checkinEnable", section: "integration", titleKey: "settings.checkinEnable", descKey: "settings.checkinEnableDesc", keywords: ["checkin", "integration"] },
    { id: "bridgeReadEnabled", section: "integration", titleKey: "settings.bridgeReadEnabled", descKey: "settings.bridgeReadEnabledDesc", keywords: ["bridge", "read", "state"] },
    { id: "bridgeWriteEnabled", section: "integration", titleKey: "settings.bridgeWriteEnable", descKey: "settings.bridgeWriteEnableDesc", keywords: ["bridge", "write", "read"] },
    { id: "flashcardDeck", section: "integration", titleKey: "settings.flashcardDeck", descKey: "settings.flashcardDeckDesc", keywords: ["flashcard", "deck"] },
    { id: "dailyNoteEnabled", section: "integration", titleKey: "settings.dailyNoteEnable", descKey: "settings.dailyNoteEnableDesc", keywords: ["daily", "note"] },
    { id: "checkinItem", section: "integration", titleKey: "settings.checkinItem", fallbackId: "checkinEnable", keywords: ["checkin", "item"] },
    { id: "mountBoard", section: "data", titleKey: "board.mountTitle", descKey: "board.mountDesc", keywords: ["board", "kanban", "database"] },
    { id: "exportLibraryCsv", section: "data", titleKey: "settings.exportLibraryCsv", descKey: "settings.exportLibraryCsvDesc", keywords: ["csv", "export"] },
    { id: "exportDiagnostic", section: "data", titleKey: "settings.exportDiagnostic", descKey: "settings.exportDiagnosticDesc", extraKeys: ["settings.copyDoctorSummary", "settings.openBugIssue"], keywords: ["diagnostic", "export", "doctor", "issue", "bug", "copy"] },
    { id: "crashBreadcrumbs", section: "data", titleKey: "settings.crashBreadcrumbsTitle", descKey: "settings.crashBreadcrumbsDesc", keywords: ["crash", "breadcrumbs", "diagnostic"] },
    { id: "exportMarkdownArchive", section: "data", titleKey: "settings.exportMarkdownArchive", descKey: "settings.exportMarkdownArchiveDesc", keywords: ["markdown", "archive", "export"] },
    { id: "unregisterList", section: "data", titleKey: "unregister.listTitle", descKey: "unregister.entryDesc", keywords: ["unregister", "remove"] },
    { id: "vault", section: "data", titleKey: "vault.title", descKey: "vault.desc", keywords: ["vault", "backup", "restore"] },
    { id: "importData", section: "data", titleKey: "import.title", descKey: "import.entryDesc", keywords: ["import", "pocket", "omnivore", "wallabag", "weread"] },
    { id: "portableConfig", section: "data", titleKey: "settings.portableConfig", descKey: "settings.portableConfigDesc", keywords: ["portable", "export", "import", "config"] },
    { id: "rebuildIndex", section: "maintenance", titleKey: "settings.rebuildIndex", descKey: "settings.rebuildIndexDesc", keywords: ["rebuild", "index", "cache"] },
    { id: "aiLog", section: "maintenance", titleKey: "settings.aiLog", descKey: "settings.aiLogDesc", keywords: ["log", "failure", "ai"] },
];

export function normalizeSettingsSearchText(value: string): string {
    return String(value ?? "")
        .normalize("NFKC")
        .toLocaleLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * 在全部设置项目里检索。lookup 通常为 `(key) => t(i18n, key)`；
 * 返回已按相关性排序的命中，结果不修改任何设置/草稿/DOM。
 */
export function searchSettings(
    lookup: (key: string) => string,
    rawQuery: string,
): SettingsSearchHit[] {
    const query = normalizeSettingsSearchText(rawQuery);
    if (!query) return [];
    const tokens = query.split(" ").filter(Boolean);
    const scored: Array<SettingsSearchHit & { order: number }> = [];
    for (const [order, entry] of SETTINGS_SEARCH_ENTRIES.entries()) {
        const titleRaw = lookup(entry.titleKey);
        const descriptionRaw = entry.descKey ? lookup(entry.descKey) : "";
        const title = normalizeSettingsSearchText(titleRaw);
        const description = normalizeSettingsSearchText(descriptionRaw);
        const extras = (entry.extraKeys ?? []).map((key) => normalizeSettingsSearchText(lookup(key)));
        const keywords = (entry.keywords ?? []).map((keyword) => normalizeSettingsSearchText(keyword));
        const searchable = [title, description, ...extras, ...keywords].join(" ");
        if (!tokens.every((token) => searchable.includes(token))) continue;

        let score = 0;
        if (title === query) score += 1200;
        else if (title.startsWith(query)) score += 700;
        else if (title.includes(query)) score += 450;
        if (description.includes(query)) score += 90;
        if (extras.some((text) => text.includes(query))) score += 80;
        if (keywords.some((text) => text.includes(query))) score += 70;
        for (const token of tokens) {
            if (title.includes(token)) score += 40;
            if (description.includes(token)) score += 12;
            if (extras.some((text) => text.includes(token))) score += 10;
            if (keywords.some((text) => text.includes(token))) score += 8;
        }
        scored.push({ entry, title: titleRaw, description: descriptionRaw, score, order });
    }
    return scored
        .sort((first, second) => second.score - first.score || first.order - second.order)
        .map(({ order: _order, ...hit }) => hit);
}
