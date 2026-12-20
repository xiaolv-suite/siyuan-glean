/**
 * 小驴打卡桥（T-1505）：window.siyuanCheckin v5 消费端。
 * 准入纪律（打卡契约五项）：探测→whenReady→能力协商→写入（用户显式开启才调用）→失败隔离不抛裸异常。
 * externalRef 幂等：glean:<docId>:<localDate>（domain/checkin.ts）。
 */
import { readingEventNote, readingEventRef } from "../domain/checkin";
import { logCheckinEventOutcome } from "../libs/ecosystem-bridge-kit";
import { getGleanBridgeCallerProof } from "./bridge-caller-proof";

/** window.siyuanCheckin v5 的最小消费切片（防御式 any 进、规范对象出）。 */
interface CheckinApi {
    protocol?: string;
    isReady?: () => boolean;
    whenReady?: () => Promise<void> | void;
    hasCapability?: (name: string) => boolean;
    queryItems?: (options?: { kinds?: string[]; limit?: number }) => Promise<Array<{ id: string; name: string; kind?: string; unit?: string; archived?: boolean }>> | Array<{ id: string; name: string; kind?: string; unit?: string; archived?: boolean }>;
    recordEvent?: (input: {
        itemId: string;
        value?: number;
        unit?: string;
        source: "api";
        externalRef?: string;
        note?: string;
        occurredAt?: string;
    }) => Promise<unknown> | unknown;
}

function api(): CheckinApi | null {
    if (typeof window === "undefined") return null;
    const host = window as unknown as {
        siyuanCheckin?: CheckinApi;
        xiaolvCheckin?: CheckinApi;
        lvCheckin?: CheckinApi;
        LvCheckin?: CheckinApi;
    };
    const candidate = host.siyuanCheckin || host.xiaolvCheckin || host.lvCheckin || host.LvCheckin;
    if (!candidate || candidate.protocol !== "siyuan-checkin") return null;
    return candidate;
}

async function readyApi(capability: string): Promise<CheckinApi | null> {
    const checkin = api();
    if (!checkin) return null;
    try {
        if (checkin.whenReady) await checkin.whenReady();
    } catch {
        return null;
    }
    if (!checkin.hasCapability?.(capability)) return null;
    return checkin;
}

export interface CheckinItemOption {
    id: string;
    name: string;
    kind: string;
    unit?: string;
}

/** 列出可作"阅读"打卡目标的项目（duration/binary/quantity；排除归档由宿主默认处理）。 */
export async function listCheckinItems(): Promise<CheckinItemOption[]> {
    const checkin = await readyApi("items.query");
    if (!checkin?.queryItems) return [];
    try {
        const items = await checkin.queryItems({ limit: 200 });
        return (items ?? [])
            .filter((item) => Boolean(item?.id))
            .map((item) => ({ id: item.id, name: item.name, kind: item.kind ?? "", ...(item.unit ? { unit: item.unit } : {}) }));
    } catch {
        return [];
    }
}

export type ReadingRecordResult = "recorded" | "duplicate" | "blocked" | "rejected" | "discarded" | "unavailable";

const TIME_UNIT_PATTERN = /^(?:min|mins|minute|minutes|m|分钟|分)$/i;

/**
 * 记录"读完一篇"或阅读时长事件（fire-and-forget 友好）。
 * - 若未传入 readMinutes，自动尝试从文章根属性回读 readMinutes/minutes；
 * - 对齐打卡项的真实 kind/unit（如 duration + "分钟" 传真实分钟数，避免单位不匹配被拦截）；
 * - 同日多篇不同文章按 docId 独立 externalRef 累计，互不覆盖。
 */
export async function recordReadingDone(
    itemId: string,
    docId: string,
    docTitle: string,
    readMinutes?: number,
    options: { sessionSuffix?: string; now?: Date } = {},
): Promise<ReadingRecordResult> {
    if (!itemId) return "unavailable";
    let resolvedMinutes = typeof readMinutes === "number" && Number.isFinite(readMinutes) && readMinutes > 0
        ? Math.round(readMinutes)
        : 0;
    if (resolvedMinutes <= 0 && docId) {
        try {
            const { readClip } = await import("./clip-store");
            const attrs = await readClip(docId);
            const attrMinutes = attrs?.readMinutes && attrs.readMinutes > 0
                ? attrs.readMinutes
                : (attrs?.minutes && attrs.minutes > 0 ? attrs.minutes : 0);
            if (attrMinutes > 0) resolvedMinutes = Math.round(attrMinutes);
        } catch {
            // 降级为默认计量
        }
    }

    let targetItem: CheckinItemOption | undefined;
    try {
        const items = await listCheckinItems();
        targetItem = items.find((it) => it.id === itemId);
    } catch {
        targetItem = undefined;
    }

    const isDurationTarget = targetItem
        ? (targetItem.kind === "duration" || TIME_UNIT_PATTERN.test(targetItem.unit || ""))
        : resolvedMinutes > 0;
    const value = isDurationTarget ? Math.max(1, resolvedMinutes || 1) : 1;
    const unit = targetItem?.unit?.trim() || undefined;
    const externalRef = readingEventRef(docId, options.now, options.sessionSuffix);
    const note = readingEventNote(docTitle, isDurationTarget ? value : undefined);

    try {
        const outcome = await logCheckinEventOutcome({
            itemId,
            value,
            unit,
            externalRef,
            note,
            callerProof: getGleanBridgeCallerProof(),
        });
        if (outcome.state === "applied" && outcome.data === true) return "recorded";
        if (outcome.state === "unknown") {
            // KIT-13：桥写结果 unknown 时用同一 externalRef 幂等补一次；仍未知则不落旧单条 API，避免重复记录/双写。
            const retry = await logCheckinEventOutcome({
                itemId,
                value,
                unit,
                externalRef,
                note,
                callerProof: getGleanBridgeCallerProof(),
            });
            if (retry.state === "applied" && retry.data === true) return "recorded";
            console.warn("[g] checkin write unconfirmed:", externalRef, retry.message || outcome.message || "unknown");
            return "unavailable";
        }
        // rejected/unavailable/not_ready/unsupported：继续尝试旧自研/兼容 recordEvent，保持向后兼容。
    } catch (e) {
        console.warn("[g] checkin fallback:", e);
    }
    const checkin = await readyApi("events.record");
    if (!checkin?.recordEvent) {
        console.warn("[g] events.record off");
        return "unavailable";
    }
    try {
        const result = await checkin.recordEvent({
            itemId,
            value,
            unit,
            source: "api",
            externalRef,
            note,
        });
        if (result && typeof result === "object" && "kind" in (result as Record<string, unknown>)) {
            return (result as { kind: ReadingRecordResult }).kind;
        }
        // recordEvent 单条兼容语义：事件副本=recorded、重复=已有副本、undefined=未写入
        return result ? "recorded" : "rejected";
    } catch (error) {
        console.warn(`[g] recordEvent fail ${externalRef}`, error);
        return "unavailable";
    }
}

export interface CompleteClipSideEffectOptions {
    title?: string;
    readMinutes?: number;
    fallbackMinutes?: number;
    sessionSuffix?: string;
    now?: Date;
}

/**
 * 文章标为「已读完 (done)」后的统一生态联动：
 * 1. 若开启小驴打卡联动，按真实阅读分钟数向对应打卡项记录事件；
 * 2. 若开启日记联动，幂等写入/更新今日日记「#### 🐴 小驴记录」折叠区（内部走底座全局日记单飞锁）。
 */
export function postCompleteClipSideEffects(
    facade: {
        settings: {
            anchorNotebooks?: string[];
            integration?: {
                checkinEnabled?: boolean;
                checkinItemId?: string;
                dailyNoteEnabled?: boolean;
            };
        };
    },
    docId: string,
    options: CompleteClipSideEffectOptions = {},
): void {
    const integration = facade.settings?.integration;
    if (integration?.checkinEnabled && integration?.checkinItemId) {
        const mins = options.readMinutes && options.readMinutes > 0
            ? options.readMinutes
            : options.fallbackMinutes;
        void recordReadingDone(
            integration.checkinItemId,
            docId,
            options.title ?? "",
            mins,
            { sessionSuffix: options.sessionSuffix, now: options.now },
        ).catch(() => undefined);
    }
    if (integration?.dailyNoteEnabled) {
        const notebookId = facade.settings?.anchorNotebooks?.[0] || "";
        void (async () => {
            const { recordDailyNoteReading } = await import("./daily-note-service");
            await recordDailyNoteReading(notebookId, docId);
        })().catch(() => undefined);
    }
}

