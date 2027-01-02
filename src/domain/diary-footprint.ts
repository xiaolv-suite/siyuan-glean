export interface DiaryFootprintEntry {
    eventId?: string;
    date?: string;
    time?: string;
    source: string;
    sourceLabel?: string;
    icon?: string;
    text: string;
}

const SOURCE_LABELS: Record<string, { label: string; icon: string }> = {
    "siyuan-home": { label: "管家", icon: "🏠" },
    "siyuan-contacts": { label: "人脉", icon: "🤝" },
    "siyuan-checkin": { label: "打卡", icon: "🏃" },
    "siyuan-glean": { label: "拾遗", icon: "📖" },
    "siyuan-exam": { label: "考试", icon: "📝" },
    "siyuan-speed-switch": { label: "雷切", icon: "⚡" },
    "siyuan-lv-cards": { label: "闪卡", icon: "🃏" },
    "xiaolv-common": { label: "常用", icon: "⚡" },
};

function readIalAttr(ial: unknown, name: string): string {
    if (!ial) return "";
    const raw = typeof ial === "string" ? ial : JSON.stringify(ial);
    const m = raw.match(new RegExp(`(?:^|[\\s{])${name}="([^"]*)"`));
    return m?.[1]
        ? m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
        : "";
}

export function buildFootprintEntriesFromLifeLogRows(
    rows: ReadonlyArray<Record<string, unknown>>,
    date: string,
): DiaryFootprintEntry[] {
    const entries: DiaryFootprintEntry[] = [];
    const seen = new Set<string>();
    for (const row of rows || []) {
        const id = String(row.id || "").trim();
        if (!id) continue;
        const content = String(row.content || "").replace(/\u200b/g, " ").trim();
        const markdown = String(row.markdown || "").replace(/\{:[^}]*\}\s*$/g, "").trim();
        const rawText = (markdown || content).replace(/^[-*+]\s+/, "").trim();
        if (!rawText) continue;
        const ial = row.ial;
        const timeMatch = rawText.match(/^(\d{2}:\d{2})\b/);
        const time = timeMatch?.[1] || "";
        const body = rawText.replace(/^\d{2}:\d{2}\s*/, "").trim() || rawText;
        const source = readIalAttr(ial, "custom-lv-source") || readIalAttr(ial, "custom-lv-life-source") || "siyuan-glean";
        const eventId = readIalAttr(ial, "custom-lv-event-id") || id;
        if (seen.has(eventId)) continue;
        seen.add(eventId);
        const meta = SOURCE_LABELS[source] || { label: source || "小驴", icon: "🐾" };
        entries.push({
            eventId,
            date,
            time,
            source,
            sourceLabel: meta.label,
            icon: meta.icon,
            text: body,
        });
    }
    return entries;
}
