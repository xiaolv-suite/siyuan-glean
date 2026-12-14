export const FLASHCARD_RECOVERY_VERSION = 1 as const;
export const FLASHCARD_RECOVERY_FILE = "flashcard-recovery.json";
export const FLASHCARD_RECOVERY_PHASES = ["insert-intent", "inserted", "registered"] as const;
export type FlashcardRecoveryPhase = (typeof FLASHCARD_RECOVERY_PHASES)[number];
export const FLASHCARD_RECOVERY_MODES = ["standalone", "in-place"] as const;
export type FlashcardRecoveryMode = (typeof FLASHCARD_RECOVERY_MODES)[number];

export interface FlashcardRecovery {
    version: 1;
    taskId: string;
    phase: FlashcardRecoveryPhase;
    /** 旧记录没有 mode，按独立卡片处理；新记录显式标注原位属性制卡。 */
    mode: FlashcardRecoveryMode;
    deckId: string;
    hostDocId: string;
    cardBlockId: string;
    createdAt: string;
    updatedAt: string;
}

function record(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

const REQUIRED_KEYS = ["version", "taskId", "phase", "deckId", "hostDocId", "cardBlockId", "createdAt", "updatedAt"];
const ALLOWED_KEYS = new Set([...REQUIRED_KEYS, "mode"]);

function requireKeys(value: Record<string, unknown>): void {
    if (Object.keys(value).some((key) => !ALLOWED_KEYS.has(key)) || REQUIRED_KEYS.some((key) => !Object.hasOwn(value, key))) {
        throw new Error("Invalid flashcard recovery");
    }
}

function timestamp(value: unknown): string {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) throw new Error("Invalid flashcard recovery timestamp");
    return value;
}

function boundedText(value: unknown, maximum: number): value is string {
    return typeof value === "string" && value.length > 0 && value.length <= maximum && !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(value);
}

function validNodeId(value: unknown): value is string {
    return typeof value === "string" && /^\d{14}-[0-9a-z]{7}$/.test(value);
}

export function parseFlashcardRecovery(value: unknown): FlashcardRecovery | null {
    if (value === null || value === undefined || value === "") return null;
    let input = value;
    if (typeof value === "string") {
        try {
            input = JSON.parse(value);
        } catch {
            throw new Error("Invalid flashcard recovery");
        }
    }
    if (!record(input)) throw new Error("Invalid flashcard recovery");
    requireKeys(input);
    if (input.version !== FLASHCARD_RECOVERY_VERSION || !boundedText(input.taskId, 96) || !/^flashcard-[a-z0-9-]{1,80}$/.test(input.taskId)) throw new Error("Invalid flashcard recovery identity");
    if (!FLASHCARD_RECOVERY_PHASES.includes(input.phase as FlashcardRecoveryPhase)) throw new Error("Invalid flashcard recovery phase");
    const mode = input.mode ?? "standalone";
    if (!FLASHCARD_RECOVERY_MODES.includes(mode as FlashcardRecoveryMode)) throw new Error("Invalid flashcard recovery mode");
    if (!boundedText(input.deckId, 256) || !validNodeId(input.hostDocId) || !validNodeId(input.cardBlockId)) throw new Error("Invalid flashcard recovery target");
    const createdAt = timestamp(input.createdAt);
    const updatedAt = timestamp(input.updatedAt);
    if (updatedAt < createdAt) throw new Error("Invalid flashcard recovery order");
    return {
        version: 1,
        taskId: input.taskId,
        phase: input.phase as FlashcardRecoveryPhase,
        mode: mode as FlashcardRecoveryMode,
        deckId: input.deckId,
        hostDocId: input.hostDocId,
        cardBlockId: input.cardBlockId,
        createdAt,
        updatedAt,
    };
}

export function createFlashcardRecovery(deckId: string, hostDocId: string, cardBlockId: string, now = new Date(), mode: FlashcardRecoveryMode = "standalone"): FlashcardRecovery {
    const stamp = now.toISOString();
    const taskId = `flashcard-${stamp.replace(/\D/g, "").slice(0, 14)}-${Math.random().toString(36).slice(2, 10)}`;
    return parseFlashcardRecovery({
        version: 1,
        taskId,
        phase: "insert-intent",
        mode,
        deckId,
        hostDocId,
        cardBlockId,
        createdAt: stamp,
        updatedAt: stamp,
    })!;
}

export function advanceFlashcardRecovery(recovery: FlashcardRecovery, phase: FlashcardRecoveryPhase, now = new Date()): FlashcardRecovery {
    if (phase === "insert-intent" && recovery.phase !== "insert-intent") throw new Error("Flashcard recovery cannot move backward");
    if (phase === "inserted" && recovery.phase === "registered") throw new Error("Flashcard recovery cannot move backward");
    const updatedAt = new Date(Math.max(now.getTime(), Date.parse(recovery.updatedAt))).toISOString();
    return parseFlashcardRecovery({ ...recovery, phase, updatedAt })!;
}

