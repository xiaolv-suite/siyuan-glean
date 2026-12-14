/**
 * 闪卡端点层（T-1502，契约内核源码+spike ⑧ 双实证）：
 * - 3.8 旧端点：createRiffDeck {name} → deck；getRiffDecks {} → deck 列表；
 *   addRiffCards {deckID, blockIDs[]} —— block 必须已存在（内核 ValidateFlashcardBlockIDs）。
 * - 3.9 V2：先探测 /api/flashcard/getMigrationStatus；状态为 Active 时直连
 *   listEntities(reviewSet) / mutateEntities(reviewSet) / createQuickSources + setReviewSetMemberships。
 *   其余状态（Legacy / Preparing / LegacyDiverged / 端点缺失 / 探测失败）一律回退旧 /api/riff/*，
 *   不在 V2 非 Active 时写入，避免制造 LegacyDiverged 跨端分歧。
 */
import { kernelPost, newNodeId } from "./client";

export interface RiffDeck {
    id: string;
    name: string;
    size?: number;
}

const V2_PROBE_TIMEOUT_MS = 2_000;
/** 非 Active 结果的复查间隔：3.8 上避免每次牌组操作都多打一次 404，探测失败后仍可自愈。 */
const V2_NEGATIVE_CACHE_MS = 60_000;
const V2_LIST_KEY = "flashcard-v2-review-sets";

let v2Active = false;
let v2Missing = false;
let v2ProbedAt = 0;

/** 清空 V2 探测缓存（工作空间切换 / 测试隔离）。 */
export function clearFlashcardV2DetectionCache(): void {
    v2Active = false;
    v2Missing = false;
    v2ProbedAt = 0;
}

/** 探测思源 3.9 闪卡 V2 迁移状态；只缓存 Active，非 Active 在 TTL 内复查。 */
async function isFlashcardV2Active(): Promise<boolean> {
    if (v2Active) return true;
    if (v2Missing) return false;
    const now = Date.now();
    if (v2ProbedAt > 0 && now - v2ProbedAt < V2_NEGATIVE_CACHE_MS) return false;
    v2ProbedAt = now;
    try {
        const data = await kernelPost<{ state?: unknown }>("/api/flashcard/getMigrationStatus", {}, {
            timeoutMs: V2_PROBE_TIMEOUT_MS,
            retryable: false,
        });
        if (data?.state === "Active") {
            v2Active = true;
            return true;
        }
        return false;
    } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        const message = error instanceof Error ? error.message : String(error ?? "");
        if (code === 404 || /\b404\b|not found|未找到|不存在/iu.test(message)) {
            // 3.1~3.8 没有 /api/flashcard/* 路由；插件重载/升级后才会重新探测。
            v2Missing = true;
        }
        return false;
    }
}

interface V2Entity {
    entityID?: unknown;
    deleted?: unknown;
    payload?: Record<string, unknown> | null;
}

function v2Deck(entity: V2Entity): RiffDeck | null {
    if (!entity || entity.deleted === true) return null;
    const payload = entity.payload ?? {};
    const id = String(entity.entityID ?? payload.id ?? "").trim();
    if (!id) return null;
    return { id, name: String(payload.name ?? "").trim() || id };
}

function v2Op(): string {
    return newNodeId();
}

async function getV2RiffDecks(): Promise<RiffDeck[]> {
    const data = await kernelPost<{ entities?: V2Entity[] }>("/api/flashcard/listEntities", {
        entityType: "reviewSet",
        options: { limit: 500, offset: 0 },
    }, {
        requestKey: V2_LIST_KEY,
        latestKey: V2_LIST_KEY,
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    const entities = Array.isArray(data?.entities) ? data.entities : [];
    return entities.map(v2Deck).filter((deck): deck is RiffDeck => Boolean(deck));
}

async function createV2RiffDeck(name: string): Promise<RiffDeck> {
    const entityID = newNodeId();
    const now = Date.now();
    const data = await kernelPost<{ revisions?: Array<{ entityID?: unknown }> }>("/api/flashcard/mutateEntities", {
        operationID: v2Op(),
        mutations: [{
            entityType: "reviewSet",
            entityID,
            requireAbsent: true,
            updatedAt: now,
            deleted: false,
            payload: {
                id: entityID,
                name,
                order: { mode: "priorityDue" },
                newLimit: 20,
                reviewLimit: 200,
                defaultReviewMode: "normal",
            },
        }],
    }, { retryable: false });
    const createdID = String(data?.revisions?.[0]?.entityID ?? entityID).trim();
    if (!createdID) throw new Error("闪卡 V2 未返回有效卡组 ID");
    return { id: createdID, name, size: 0 };
}

interface V2CardQueryRow {
    card?: { id?: unknown; sourceID?: unknown; blockID?: unknown };
    id?: unknown;
    sourceID?: unknown;
    blockID?: unknown;
    references?: Array<{ entityID?: unknown; entityType?: unknown }>;
}

/** 按源块反查 V2 已有卡：中断重试与跨组入组复用同一张卡，不再 createQuickSources 重复建卡。 */
async function findV2CardsByBlock(blockIDs: string[]): Promise<Map<string, string[]>> {
    const found = new Map<string, string[]>();
    if (blockIDs.length === 0) return found;
    let rows: V2CardQueryRow[];
    try {
        const data = await kernelPost<{ cards?: V2CardQueryRow[] }>("/api/flashcard/queryCards", {
            query: {
                version: 1,
                root: blockIDs.length === 1
                    ? { operator: "predicate", field: "blockID", comparator: "equal", value: blockIDs[0] }
                    : { operator: "predicate", field: "blockID", comparator: "in", value: blockIDs },
            },
            options: {
                // 与闪卡侧一致：只复用活跃卡，绝不能把已删除/停用的旧卡重新写回成员关系。
                now: Date.now(), includeInactive: false, includeSuspended: true, includeBuried: true,
                includePaused: true, groupBySource: false, limit: 50, offset: 0,
            },
        }, { retryable: true });
        rows = Array.isArray(data?.cards) ? data.cards : [];
    } catch {
        // 旧内核不支持按块查询时保留旧链路；真实已有卡会由 createQuickSources 拒绝重复建源。
        return found;
    }
    for (const row of rows) {
        const card = row?.card ?? row;
        const cardID = String(card?.id ?? "").trim();
        if (!cardID) continue;
        const hits = new Set<string>();
        for (const value of [card?.blockID, row?.blockID, card?.sourceID, row?.sourceID]) {
            const id = String(value ?? "").trim();
            if (id) hits.add(id);
        }
        for (const ref of Array.isArray(row?.references) ? row.references : []) {
            if (!ref?.entityType || ref.entityType === "block") {
                const id = String(ref?.entityID ?? "").trim();
                if (id) hits.add(id);
            }
        }
        for (const blockID of blockIDs) {
            if (!hits.has(blockID)) continue;
            const list = found.get(blockID) ?? [];
            if (!list.includes(cardID)) list.push(cardID);
            found.set(blockID, list);
        }
    }
    return found;
}

async function addV2RiffCards(deckID: string, blockIDs: string[]): Promise<RiffDeck> {
    const uniqueBlockIDs = [...new Set((Array.isArray(blockIDs) ? blockIDs : [])
        .map((id) => String(id ?? "").trim())
        .filter(Boolean))];
    if (uniqueBlockIDs.length === 0) throw new Error("闪卡 V2 缺少可用来源块");
    // 3.9 坑：createQuickSources 对已有卡的块返回 0 source。先反查已有卡，只对真正的新块建源；
    // 这样中断后重试、双击/连点或批量重复项都只会在同一源和卡组里得到一张卡。
    const existing = await findV2CardsByBlock(uniqueBlockIDs);
    const pendingBlockIDs = uniqueBlockIDs.filter((id) => (existing.get(id)?.length ?? 0) === 0);
    const cardIDs = [...new Set([...existing.values()].flat())];
    if (pendingBlockIDs.length > 0) {
        const created = await kernelPost<{
            cardIDs?: unknown[];
            cards?: Array<{ id?: unknown; cardID?: unknown; card?: { id?: unknown; cardID?: unknown } }>;
        }>("/api/flashcard/createQuickSources", {
            operationID: v2Op(),
            blockIDs: pendingBlockIDs,
            // 3.9 createQuickSources 的必填字段：缺失会被内核拒绝。
            createdAt: Date.now(),
        }, { retryable: false });
        for (const id of [
            ...(created?.cardIDs ?? []).map((id) => String(id ?? "").trim()),
            ...(created?.cards ?? []).map((item) => {
                const card = item?.card ?? item;
                return String(card?.id ?? card?.cardID ?? "").trim();
            }),
        ].filter(Boolean)) {
            if (!cardIDs.includes(id)) cardIDs.push(id);
        }
    }
    if (cardIDs.length === 0) {
        throw new Error("闪卡 V2 createQuickSources 未返回卡片 ID，无法加入卡组");
    }
    await kernelPost("/api/flashcard/setReviewSetMemberships", {
        operationID: v2Op(),
        reviewSetID: deckID,
        cardIDs,
        mode: "include",
        changedAt: Date.now(),
    }, { retryable: false });
    return { id: deckID, name: "" };
}

export async function getRiffDecks(): Promise<RiffDeck[]> {
    if (await isFlashcardV2Active()) return getV2RiffDecks();
    const data = await kernelPost<RiffDeck[]>("/api/riff/getRiffDecks", {}, {
        requestKey: "all",
        latestKey: "all",
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    return Array.isArray(data) ? data : [];
}

export async function createRiffDeck(name: string): Promise<RiffDeck> {
    if (await isFlashcardV2Active()) return createV2RiffDeck(name);
    return kernelPost<RiffDeck>("/api/riff/createRiffDeck", { name });
}

export async function addRiffCards(deckID: string, blockIDs: string[]): Promise<RiffDeck> {
    if (await isFlashcardV2Active()) return addV2RiffCards(deckID, blockIDs);
    return kernelPost<RiffDeck>("/api/riff/addRiffCards", { deckID, blockIDs });
}
