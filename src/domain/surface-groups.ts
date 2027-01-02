import type { ClipStatus } from "./schema";

export type SurfaceGroupMode = "status" | "topic";

export interface SurfacePickGroup {
    key: string;
    status?: ClipStatus;
    topic?: string;
    picks: any[];
}

/** 每日返场多篇按状态/主题轻量分组（纯函数，不改写文章属性）。 */
export function groupSurfacePicks(picks: any[], mode: SurfaceGroupMode = "status"): SurfacePickGroup[] {
    const groups = new Map<string, SurfacePickGroup>();
    for (const pick of picks || []) {
        const topic = mode === "topic" ? (pick.item.aiTags || []).map((tag: unknown) => String(tag || "").trim()).find(Boolean) : "";
        const status = (pick.item.status || "inbox") as ClipStatus;
        const key = mode === "topic" ? `topic:${topic ? topic.toLocaleLowerCase() : "__other"}` : `status:${status}`;
        let group = groups.get(key);
        if (!group) groups.set(key, group = mode === "topic" ? {key, topic: topic || undefined, picks: []} : {key, status, picks: []});
        group.picks.push(pick);
    }
    const order: Record<string, number> = {inbox: 0, later: 1, reading: 2, done: 3, reference: 4, archived: 5};
    return [...groups.values()].sort((a, b) => mode === "topic"
        ? b.picks.length - a.picks.length || a.key.localeCompare(b.key)
        : (order[a.status || ""] ?? 9) - (order[b.status || ""] ?? 9));
}
