import type { Plugin } from "siyuan";
import { listPluginStorage } from "../api/plugin-storage";
import { BACKUP_FORMAT, backupFieldPatch, diffBackupAttrs, parseBackup, type BackupDocument, type BackupFieldDiff, type BackupPackage } from "../domain/backup";
import { parseClipAttrs, type ClipPatch } from "../domain/schema";
import { localDate } from "../domain/checkin";
import { batchReadClipAttrs, ClipRestoreError, readClipAttributeSnapshot, reconcileIndex, restoreClipFields, type ClipAttributeSnapshot } from "./clip-store";
import { loadSettings, normalizeSettings, saveSettings, settingsEqual, SettingsConflictError, type GleanSettings } from "./settings";
import { loadUiPrefs, normalizeUiPrefs, saveUiPrefs, UiPrefsConflictError, type UiPrefs } from "./prefs";
import { traceDiagnostic } from "./diagnostic-ring";
import { trimBoundedLogEntries } from "../libs/core/lv-bounded-log";

export type RestoreRowState = "ready" | "missing" | "internal" | "unavailable" | "applied" | "changed" | "unknown" | "skipped" | "conflict";

/** 预览阶段被用户主动取消：UI 据此静默处理（T-3315 共享常量，避免裸字符串三处耦合）。 */
export const BACKUP_PREVIEW_CANCELLED = "Backup preview cancelled";
export interface RestoreRow {
    document: BackupDocument;
    snapshot: ClipAttributeSnapshot | null;
    fields: BackupFieldDiff[];
    state: RestoreRowState;
    allowDuplicate: boolean;
}
export interface RestoreSession {
    backup: BackupPackage;
    rows: RestoreRow[];
    preferences: { beforeSettings: GleanSettings; afterSettings: GleanSettings; beforeUiPrefs: UiPrefs; afterUiPrefs: UiPrefs; settingsSupported: boolean };
    busy: boolean;
    used: boolean;
}
export interface RestoreReport { applied: number; processed: number; selected: number; stopped: boolean; indexFresh: boolean; settings: RestoreRowState; uiPrefs: RestoreRowState }

export async function exportLibraryBackup(plugin: Plugin, settings: GleanSettings): Promise<string> {
    const index = await reconcileIndex(plugin, settings);
    const entries = Object.values(index.clips).filter((entry) => !entry.internal);
    const pairs = await batchReadClipAttrs(entries.map((entry) => entry.id));
    const byId = new Map(pairs.map((pair) => [pair.id, pair.attrs]));
    const documents: BackupDocument[] = [];
    for (const entry of entries.sort((first, second) => first.id.localeCompare(second.id))) {
        const raw = byId.get(entry.id);
        if (!raw) throw new Error("Backup attribute read incomplete");
        const attrs = parseClipAttrs(raw);
        if (!attrs.status || attrs.internal) continue;
        documents.push({ id: entry.id, title: entry.title, box: entry.box, hpath: entry.hpath, attrs: Object.fromEntries(Object.entries(raw).filter(([key]) => key.startsWith("custom-clip-"))) });
    }
    const manifest = (plugin as Plugin & { manifest?: { version?: unknown } }).manifest;
    const [savedSettings, uiPrefs] = await Promise.all([loadSettings(plugin, { strict: true }), loadUiPrefs(plugin, { strict: true })]);
    const backup: BackupPackage = {
        format: BACKUP_FORMAT,
        version: 1,
        createdAt: new Date().toISOString(),
        pluginVersion: typeof manifest?.version === "string" ? manifest.version : "unknown",
        documents,
        settings: { ...savedSettings },
        uiPrefs: { ...uiPrefs },
        index: { ...index },
    };
    const content = JSON.stringify(backup, null, 2);
    parseBackup(content);
    return content;
}

export async function previewBackupRestore(plugin: Plugin, content: string, signal?: AbortSignal): Promise<RestoreSession> {
    const backup = parseBackup(content);
    const [beforeSettings, beforeUiPrefs] = await Promise.all([loadSettings(plugin, { strict: true }), loadUiPrefs(plugin, { strict: true })]);
    const afterSettings = normalizeSettings(backup.settings);
    afterSettings.snapshotOnCapture = false;
    const hasLocalCustomAi = beforeSettings.ai.channel === "custom"
        || Boolean(beforeSettings.ai.customBaseUrl.trim())
        || Boolean(beforeSettings.ai.customModel.trim());
    afterSettings.ai = {
        ...afterSettings.ai,
        ...(hasLocalCustomAi ? {
            channel: beforeSettings.ai.channel,
            customBaseUrl: beforeSettings.ai.customBaseUrl,
            customModel: beforeSettings.ai.customModel,
            customSecretName: beforeSettings.ai.customSecretName,
        } : {}),
        enrichMode: "off",
        dedupOnEnrich: false,
        relatedWhileReading: false,
        formattingEnabled: false,
        presetActions: false,
        authorSuggestionEnabled: false,
        questionCardEnabled: false,
        articleQuestionEnabled: false,
        readerAiEnabled: false,
    };
    afterSettings.integration = { ...afterSettings.integration, checkinEnabled: false, bridgeWriteEnabled: false };
    afterSettings.reader.defaultMode = "read";
    const rows: RestoreRow[] = [];
    for (let offset = 0; offset < backup.documents.length; offset += 20) {
        if (signal?.aborted) throw new Error(BACKUP_PREVIEW_CANCELLED);
        const batch = await Promise.all(backup.documents.slice(offset, offset + 20).map(async (document): Promise<RestoreRow> => {
            try {
                const snapshot = await readClipAttributeSnapshot(document.id);
                if (parseClipAttrs(snapshot.attrs).internal) return { document, snapshot, fields: [], state: "internal", allowDuplicate: false };
                return { document, snapshot, fields: diffBackupAttrs(snapshot.attrs, document.attrs), state: "ready", allowDuplicate: false };
            } catch (error) {
                return { document, snapshot: null, fields: [], state: error instanceof ClipRestoreError && error.reason === "missing" ? "missing" : "unavailable", allowDuplicate: false };
            }
        }));
        rows.push(...batch);
    }
    if (signal?.aborted) throw new Error(BACKUP_PREVIEW_CANCELLED);
    return { backup, rows, busy: false, used: false, preferences: { beforeSettings, afterSettings, beforeUiPrefs, afterUiPrefs: normalizeUiPrefs(backup.uiPrefs), settingsSupported: backup.settings.version === 1 } };
}

export async function applyBackupRestore(
    plugin: Plugin,
    session: RestoreSession,
    options: { confirmed: boolean; signal?: AbortSignal; onProgress?: (processed: number, selected: number) => void; restoreSettings?: boolean; restoreUiPrefs?: boolean; updateSettings?: (next: GleanSettings, expected: GleanSettings) => Promise<void> },
): Promise<RestoreReport> {
    if (!options.confirmed || session.busy || session.used) throw new Error("Restore requires a fresh confirmed preview");
    const plans = session.rows.filter((row) => row.state === "ready" && row.snapshot).map((row) => {
        const fields = row.fields.filter((field) => field.selected && field.supported).map((field) => ({ ...field }));
        const patch: ClipPatch = {};
        for (const field of fields) {
            const value = backupFieldPatch(field.key, field.after);
            if (!value) throw new Error("Unsupported restore field");
            Object.assign(patch, value);
        }
        return { row, patch, fields, id: row.document.id, snapshot: { meta: { ...row.snapshot!.meta }, attrs: { ...row.snapshot!.attrs } }, allowDuplicate: row.allowDuplicate === true };
    }).filter((plan) => plan.fields.length > 0);
    if (!plans.length && !options.restoreSettings && !options.restoreUiPrefs) throw new Error("No restore fields selected");
    if (options.restoreSettings && !session.preferences.settingsSupported) throw new Error("Unsupported settings version");
    session.busy = true;
    session.used = true;
    const report: RestoreReport = { applied: 0, processed: 0, selected: plans.length, stopped: false, indexFresh: false, settings: "skipped", uiPrefs: "skipped" };
    try {
        for (const plan of plans) {
            if (options.signal?.aborted) { report.stopped = true; break; }
            try {
                await restoreClipFields(plugin, plan.id, plan.snapshot, plan.patch, plan.allowDuplicate);
                plan.row.state = "applied";
                report.applied += 1;
            } catch (error) {
                plan.row.state = error instanceof ClipRestoreError ? error.reason : "unknown";
            }
            report.processed += 1;
            options.onProgress?.(report.processed, report.selected);
        }
        if (report.stopped) for (const plan of plans.slice(report.processed)) plan.row.state = "skipped";
        if (options.signal?.aborted) report.stopped = true;
        const preferences = session.preferences;
        if (!report.stopped && options.restoreSettings) {
            try {
                if (options.updateSettings) await options.updateSettings(preferences.afterSettings, preferences.beforeSettings);
                else await saveSettings(plugin, preferences.afterSettings, { expected: preferences.beforeSettings });
                if (!settingsEqual(await loadSettings(plugin, { strict: true }), preferences.afterSettings)) throw new Error("Settings readback changed");
                report.settings = "applied";
            } catch (error) { report.settings = error instanceof SettingsConflictError ? "changed" : "unknown"; }
        }
        if (options.signal?.aborted) report.stopped = true;
        if (!report.stopped && options.restoreUiPrefs) {
            try {
                await saveUiPrefs(plugin, preferences.afterUiPrefs, { expected: preferences.beforeUiPrefs });
                if (JSON.stringify(await loadUiPrefs(plugin, { strict: true })) !== JSON.stringify(preferences.afterUiPrefs)) throw new Error("Preferences readback changed");
                report.uiPrefs = "applied";
            } catch (error) { report.uiPrefs = error instanceof UiPrefsConflictError ? "changed" : "unknown"; }
        }
        try { await reconcileIndex(plugin, await loadSettings(plugin, { strict: true })); report.indexFresh = true; } catch { report.indexFresh = false; }
        return report;
    } finally { session.busy = false; }
}

const DAILY_BACKUP_FILE_RE = /^daily-backup-(\d{4}-\d{2}-\d{2})[^/\\]*\.json$/;
const DAILY_BACKUP_RETENTION = 7;

function dailyBackupDate(filename: string): string | null {
    return DAILY_BACKUP_FILE_RE.exec(filename)?.[1] ?? null;
}

function sortDailyBackupFilenames(names: Iterable<string>): string[] {
    return [...new Set(names)]
        .map((name) => ({ name, date: dailyBackupDate(name) }))
        .filter((entry): entry is { name: string; date: string } => Boolean(entry.date))
        .sort((left, right) => right.date.localeCompare(left.date) || right.name.localeCompare(left.name))
        .map((entry) => entry.name);
}

/** 以文件日期为时间戳走统一有界裁剪，保留最新 maxEntries 份（同日期按原排序稳定保留）。 */
function trimDailyBackupFilenames(names: Iterable<string>, maxEntries = DAILY_BACKUP_RETENTION): string[] {
    const ranked = sortDailyBackupFilenames(names).map((name) => ({ name, at: dailyBackupDate(name) ?? "" }));
    return trimBoundedLogEntries(ranked, {
        maxEntries,
        order: "newest-first",
        timestampKeys: ["at"],
    }).map((entry) => entry.name);
}

function pluginStorageDirectoryName(plugin: Plugin): string {
    const raw = typeof (plugin as { name?: unknown }).name === "string" ? (plugin as { name: string }).name : "";
    return /^[a-z0-9][a-z0-9_-]{0,127}$/i.test(raw) ? raw : "siyuan-glean";
}

/**
 * 每日启动时自动化本地轮转备份（BL-43）
 * 每天仅备份一次，并在 local storage 中保留最近 7 份历史快照
 */
export async function runDailyAutoBackup(
    plugin: Plugin,
    settings: GleanSettings,
): Promise<{ ok: boolean; skipped?: boolean; filename?: string }> {
    const today = localDate();
    const indexData = (await plugin.loadData("daily-backup-index.json").catch(() => null)) as {
        snapshots?: Array<{ date: string; filename: string; count: number; createdAt: string }>;
    } | null;
    const snapshots = indexData?.snapshots ?? [];
    if (snapshots.some((s) => s.date === today)) {
        return { ok: true, skipped: true };
    }

    try {
        const content = JSON.stringify(JSON.parse(await exportLibraryBackup(plugin, settings)));
        const parsedBackup = JSON.parse(content) as { documents?: unknown[] };
        const documentCount = Array.isArray(parsedBackup.documents) ? parsedBackup.documents.length : 0;
        const filename = `daily-backup-${today}.json`;
        await plugin.saveData(filename, content);
        let directoryBackups: string[] = [];
        try {
            const entries = await listPluginStorage(pluginStorageDirectoryName(plugin));
            directoryBackups = entries.filter((entry) => !entry.isDir).map((entry) => entry.name).filter((name) => Boolean(dailyBackupDate(name)));
        } catch {
            // 目录枚举不可用时退回索引列表清理，不阻断每日备份。
        }
        const candidateFiles = sortDailyBackupFilenames([
            filename,
            ...directoryBackups,
            ...snapshots.map((snapshot) => snapshot.filename).filter((name): name is string => typeof name === "string"),
        ]);
        const retained = trimDailyBackupFilenames(candidateFiles);
        if (!retained.includes(filename)) {
            if (retained.length >= DAILY_BACKUP_RETENTION) retained[retained.length - 1] = filename;
            else retained.push(filename);
        }
        const retainedSorted = sortDailyBackupFilenames(retained);
        const snapshotByFilename = new Map(snapshots.filter((snapshot) => snapshot && typeof snapshot.filename === "string").map((snapshot) => [snapshot.filename, snapshot]));
        const todayEntry = { date: today, filename, count: documentCount, createdAt: new Date().toISOString() };
        const nextSnapshots = retainedSorted.map((name) => {
            if (name === filename) return todayEntry;
            const existing = snapshotByFilename.get(name);
            if (existing) return existing;
            return { date: dailyBackupDate(name) ?? today, filename: name, count: 0, createdAt: "" };
        });
        await plugin.saveData("daily-backup-index.json", { snapshots: nextSnapshots });
        const retainedFilenames = new Set(retainedSorted);
        for (const evicted of candidateFiles) {
            if (evicted === filename || retainedFilenames.has(evicted) || typeof plugin.removeData !== "function") continue;
            try {
                await plugin.removeData(evicted);
            } catch (removeErr) {
                console.warn(`[glean] 清理过期自动备份文件失败 (${evicted}):`, removeErr);
            }
        }
        console.debug(`[LvGlean] 每日自动本地备份已完成（${filename}）`);
        traceDiagnostic(plugin, "backup.daily", `documents=${documentCount} retained=${retainedSorted.length}`, "lifecycle");
        return { ok: true, filename };
    } catch (error) {
        console.warn("[glean] 自动本地轮转备份失败:", error);
        return { ok: false };
    }
}
