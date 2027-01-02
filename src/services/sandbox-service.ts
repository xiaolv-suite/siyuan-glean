/**
 * T-P1-09：小驴拾遗「30 秒可逆体验沙盒模式」。
 *
 * 设计约束：
 * - 默认关闭：没有状态文件/未进入时不创建任何示例数据。
 * - 一键进入：在空读库创建 2 篇示范精读文章并把 docId 登记到独立状态文件（幂等，已登记文档仍存在则复用）。
 * - 一键清空零残留：只处理状态文件登记的示范文档（再核对标题白名单），删文档后回读确认消失、
 *   清理派生索引，最后才清掉本地状态；绝不触碰真实读库数据。
 */
import type { Plugin } from "siyuan";
import {
    isValidBlockId,
    querySql,
    removeDocByID,
} from "../api/client.ts";
import {
    isIndexCorrupted,
    loadIndex,
    removeDocFromIndex,
    saveIndex,
    withIndexLock,
} from "./index-store.ts";
import { createStarterArticles } from "./starter-service.ts";

export const SANDBOX_STATE_FILE = "glean-sandbox.json";
/** 示范文章标题白名单：清空时只删除标题匹配的已登记文档，防止状态文件被篡改误删真实数据。 */
const SANDBOX_DOC_TITLES = new Set(["小驴拾遗 · 新手快速入门指南", "深度工作：如何在碎片化时代建立心流"]);

export interface SandboxState {
    version: 1;
    active: boolean;
    notebookId: string;
    docIds: string[];
    createdAt: string;
}

export interface SandboxEnterResult {
    ok: boolean;
    /** 没有可用读库笔记本时，界面应引导用户完成引导/设置锚点。 */
    needNotebook?: boolean;
    createdCount: number;
    docIds: string[];
    skipped?: boolean;
}

export interface SandboxClearResult {
    ok: boolean;
    removedDocs: number;
    removedDocIds: string[];
    warnings: string[];
    residual: number;
}

let sandboxLock: Promise<unknown> = Promise.resolve();

function withSandboxLock<T>(task: () => Promise<T>): Promise<T> {
    const run = sandboxLock.then(task, task);
    sandboxLock = run.catch(() => undefined);
    return run;
}

function sqlQuote(value: string): string {
    return value.replace(/'/g, "''");
}

export async function loadSandboxState(plugin: Plugin): Promise<SandboxState | null> {
    try {
        const raw = await plugin.loadData(SANDBOX_STATE_FILE);
        if (!raw || typeof raw !== "object") return null;
        const obj = raw as Record<string, unknown>;
        const rawIds = Array.isArray(obj.docIds) ? obj.docIds : [];
        const docIds = rawIds.filter((id): id is string => typeof id === "string" && isValidBlockId(id));
        return {
            version: 1,
            active: obj.active === true,
            notebookId: typeof obj.notebookId === "string" ? obj.notebookId : "",
            docIds,
            createdAt: typeof obj.createdAt === "string" ? obj.createdAt : "",
        };
    } catch {
        return null;
    }
}

async function saveSandboxState(plugin: Plugin, state: SandboxState): Promise<void> {
    await plugin.saveData(SANDBOX_STATE_FILE, state);
}

/** 默认关闭：仅当状态激活且记录了沙盒文档时为 true。 */
export async function isSandboxActive(plugin: Plugin): Promise<boolean> {
    const state = await loadSandboxState(plugin);
    return Boolean(state && state.active && state.docIds.length > 0);
}

async function findExistingDocIds(ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const list = ids.map((id) => `'${sqlQuote(id)}'`).join(",");
    const rows = await querySql<{ id?: unknown }>(
        `SELECT id FROM blocks WHERE type = 'd' AND id IN (${list}) LIMIT 200`
    );
    const existing: string[] = [];
    for (const row of rows ?? []) {
        const id = typeof row?.id === "string" ? row.id.trim() : "";
        if (id) existing.push(id);
    }
    return existing;
}

async function waitUntilGone(ids: string[], timeoutMs = 3000): Promise<string[]> {
    if (ids.length === 0) return [];
    const deadline = Date.now() + timeoutMs;
    let remaining = await findExistingDocIds(ids);
    while (remaining.length > 0 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 120));
        remaining = await findExistingDocIds(ids);
    }
    return remaining;
}

/**
 * 一键进入 30 秒体验沙盒：
 * - 已有带标记的示范文档时直接复用（幂等，不重复建文）；
 * - 否则在指定读库笔记本创建 2 篇示范精读文章，逐篇打上 custom-clip-sandbox 标记后写入本地状态。
 */
export async function enterSandbox(plugin: Plugin, notebookId?: string): Promise<SandboxEnterResult> {
    return withSandboxLock(async () => {
        const target = String(notebookId ?? "").trim();
        if (!target) {
            return { ok: false, needNotebook: true, createdCount: 0, docIds: [] };
        }
        const state = await loadSandboxState(plugin);
        if (state && state.active && state.docIds.length > 0) {
            try {
                const existing = await findExistingDocIds(state.docIds);
                if (existing.length > 0) {
                    await saveSandboxState(plugin, { ...state, active: true, docIds: existing });
                    return { ok: true, createdCount: 0, docIds: existing, skipped: true };
                }
            } catch {
                // SQL 暂不可用时信任本地激活状态，避免重复建文。
                return { ok: true, createdCount: 0, docIds: state.docIds, skipped: true };
            }
        }

        const created = await createStarterArticles(plugin, target);
        if (!created.ok) {
            return { ok: false, createdCount: 0, docIds: [] };
        }
        const docIds = [...new Set(created.docIds.filter(isValidBlockId))];
        if (docIds.length === 0) {
            return { ok: false, createdCount: 0, docIds: [] };
        }
        await saveSandboxState(plugin, {
            version: 1,
            active: true,
            notebookId: target,
            docIds,
            createdAt: new Date().toISOString(),
        });
        return { ok: true, createdCount: created.createdCount, docIds };
    });
}

/** 读取文档当前标题与路径（不存在返回 null）；用于清空前核对登记文档仍是示范文章。 */
async function queryDocTitle(docId: string): Promise<string | null> {
    const rows = await querySql<{ content?: unknown }>(
        `SELECT id, content FROM blocks WHERE id = '${sqlQuote(docId)}' AND type = 'd' LIMIT 1`
    );
    const row = rows?.[0];
    if (!row) return null;
    return typeof row.content === "string" ? row.content : "";
}

async function removeFromIndex(plugin: Plugin, removedIds: string[]): Promise<void> {
    if (removedIds.length === 0) return;
    await withIndexLock(async () => {
        if (isIndexCorrupted()) return;
        const index = await loadIndex(plugin);
        for (const id of removedIds) removeDocFromIndex(index, id);
        await saveIndex(plugin, index);
    });
}

/**
 * 一键彻底清空体验沙盒（零残留）：
 * 1. 合并本地状态与 SQL 标记反查出的候选文档；
 * 2. 逐篇回读 IAL，只删除仍带 custom-clip-sandbox="true" 的文档（防止误删真实数据）；
 * 3. 清理派生索引中对应对条目；
 * 4. 回读 SQL 确认无残留后才清除本地状态；有残留则保留状态并返回 warnings 供重试。
 */
export async function clearSandbox(plugin: Plugin): Promise<SandboxClearResult> {
    return withSandboxLock(async () => {
        const state = await loadSandboxState(plugin);
        const warnings: string[] = [];
        if (!state || state.docIds.length === 0) {
            if (state) await plugin.saveData(SANDBOX_STATE_FILE, null);
            return { ok: true, removedDocs: 0, removedDocIds: [], warnings: [], residual: 0 };
        }

        const removed: string[] = [];
        const remaining: string[] = [];
        for (const docId of state.docIds.filter(isValidBlockId)) {
            let title: string | null;
            try {
                title = await queryDocTitle(docId);
            } catch {
                warnings.push(`无法核对沙盒登记文档，已跳过：${docId}`);
                remaining.push(docId);
                continue;
            }
            if (title === null) continue; // 已不存在，视为已清理
            if (!SANDBOX_DOC_TITLES.has(title)) {
                // 状态登记与真实文档标题不符（可能被篡改）：绝不删除，只跳过。
                warnings.push(`已跳过非沙盒示范文档：${docId}`);
                continue;
            }
            try {
                await removeDocByID(docId);
                removed.push(docId);
            } catch {
                warnings.push(`沙盒文档删除失败：${docId}`);
                remaining.push(docId);
            }
        }

        if (removed.length > 0) {
            try {
                await removeFromIndex(plugin, removed);
            } catch {
                warnings.push("派生索引清理未完成，刷新对账后自动恢复");
            }
            try {
                const stillThere = await waitUntilGone(removed);
                for (const id of stillThere) {
                    warnings.push(`沙盒文档删除后仍可见：${id}`);
                    if (!remaining.includes(id)) remaining.push(id);
                }
            } catch {
                warnings.push("沙盒文档删除复核失败，请重试");
                for (const id of removed) if (!remaining.includes(id)) remaining.push(id);
            }
        }

        if (remaining.length === 0) {
            await plugin.saveData(SANDBOX_STATE_FILE, null);
        } else {
            await saveSandboxState(plugin, {
                version: 1,
                active: true,
                notebookId: state.notebookId,
                docIds: remaining,
                createdAt: state.createdAt,
            });
        }

        return {
            ok: remaining.length === 0,
            removedDocs: removed.length,
            removedDocIds: removed,
            warnings,
            residual: remaining.length,
        };
    });
}
