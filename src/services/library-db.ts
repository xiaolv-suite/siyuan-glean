/**
 * 挂库向导编排（T-1200）：一键创建/找回「读库数据库」并把收录文档挂入。
 * 幂等可续建（照搬人脉 D-0019 语义）：按标题找回宿主文档 → 找回库块 → 对账补绑 → 补字段。
 */
import type { Plugin } from "siyuan";
import {
    batchGetBlockAttrs,
    createDocWithMd,
    findCreatedDocInNotebook,
    isValidBlockId,
    listNotebooks,
    withCreateDocSingleFlight,
    type DocRow,
} from "../api/client";
import { sanitizeRootPrefix } from "../domain/path-sanitize";
import {
    addField,
    bindDocsAsRows,
    createAvPager,
    createDatabaseInDoc,
    findAvInDoc,
    findDocsByTitle,
    mapBoundDocIds,
    renderView,
    setCellNumber,
    setCellSelect,
    setCellText,
    setCellUrl,
    type AvPageSnapshot,
    type AvReadCoverage,
    type AvRef,
} from "../api/av";
import { readClipAttributeSnapshot, reconcileIndex, writeClip } from "./clip-store";
import { parseClipAttrs } from "../domain/schema";
import { resolveGleanRootPrefix, type GleanSettings } from "./settings";

import {
    EXTENDED_LIBRARY_FIELDS,
    LIBRARY_FIELDS,
    type LibraryFieldDef,
} from "../domain/library-db.ts";

export { EXTENDED_LIBRARY_FIELDS, LIBRARY_FIELDS, type LibraryFieldDef };

export const LIBRARY_DOC_TITLE = "读库数据库";
const AV_DISCOVERY_ATTEMPTS = 6;
const AV_DISCOVERY_DELAY_MS = 300;

export interface EnsureFieldsOptions {
    extended?: boolean;
}

export interface LibraryAnchor {
    notebookId: string;
    hostDocId: string;
    av: AvRef;
    /** 稳定键 → keyID */
    fieldMap: Record<string, string>;
}

/** SQL 索引可能晚于 AV 插入事务；重试找回，避免刷新时再插入第二个数据库块。 */
async function findAvWithRetry(hostDocId: string): Promise<AvRef | null> {
    for (let attempt = 0; attempt < AV_DISCOVERY_ATTEMPTS; attempt += 1) {
        const av = await findAvInDoc(hostDocId);
        if (av) return av;
        if (attempt + 1 < AV_DISCOVERY_ATTEMPTS) {
            await new Promise((resolve) => setTimeout(resolve, AV_DISCOVERY_DELAY_MS));
        }
    }
    return null;
}

/** 找回或创建读库库锚点（幂等、防重名误命中、单飞并发锁）。 */
export async function ensureLibraryAnchor(settings: GleanSettings, plugin: Plugin, options: EnsureFieldsOptions = {}): Promise<LibraryAnchor> {
    const notebookId = settings.anchorNotebooks[0];
    if (!notebookId) throw new Error("请先设置读库笔记本");
    const notebooks = await listNotebooks().catch(() => []);
    const rootPrefix = settings.rootPath?.trim()
        ? sanitizeRootPrefix(settings.rootPath, "/04-小驴拾遗")
        : resolveGleanRootPrefix(settings, notebooks, notebookId);
    const targetHPath = `${rootPrefix}/${LIBRARY_DOC_TITLE}`;
    const compatibleHPaths = new Set([
        targetHPath,
        `/04-小驴拾遗/${LIBRARY_DOC_TITLE}`,
        `/小驴拾遗/${LIBRARY_DOC_TITLE}`,
        `/${LIBRARY_DOC_TITLE}`,
    ]);

    return withCreateDocSingleFlight(notebookId, targetHPath, async () => {
        const candidates = await findDocsByTitle(notebookId, LIBRARY_DOC_TITLE);
        let hostDoc: DocRow | null = null;
        if (candidates.length > 0) {
            const pairs = await batchGetBlockAttrs(candidates.map((doc) => doc.id));
            const attrMap = new Map(pairs.map((p) => [p.id, p.attrs]));

            const nonClipCandidates = candidates.filter((doc) => {
                const attrs = attrMap.get(doc.id);
                return !attrs?.["custom-clip-status"] && !attrs?.["custom-clip-url"];
            });
            const internalHosts = nonClipCandidates.filter((doc) => attrMap.get(doc.id)?.["custom-clip-internal"] === "true");
            if (internalHosts.length === 1) {
                hostDoc = internalHosts[0];
            } else if (internalHosts.length > 1) {
                const exactPathInternals = internalHosts.filter((doc) => compatibleHPaths.has(doc.hpath));
                if (exactPathInternals.length === 1) {
                    hostDoc = exactPathInternals[0];
                } else {
                    throw new Error(`发现多个「${LIBRARY_DOC_TITLE}」宿主文档，请先清理重复宿主`);
                }
            } else {
                // 兼容历史向导建出但尚未打 custom-clip-internal 标的旧宿主（含旧 /小驴拾遗 与 / 根路径）
                const legacyAtPath = nonClipCandidates.filter((doc) => compatibleHPaths.has(doc.hpath));
                if (legacyAtPath.length > 1) {
                    throw new Error(`目标路径「${targetHPath}」存在多个同名文档，请先清理冲突文档`);
                }
                if (legacyAtPath.length === 1) {
                    const legacyAv = await findAvInDoc(legacyAtPath[0].id);
                    if (!legacyAv) {
                        throw new Error(`目标路径「${targetHPath}」已存在普通用户文档，请先重命名或更改根路径后再挂库`);
                    }
                    hostDoc = legacyAtPath[0];
                }
            }
        }

        if (!hostDoc) {
            let created = "";
            try {
                created = await createDocWithMd(notebookId, targetHPath, `# ${LIBRARY_DOC_TITLE}\n\n`);
                if (!isValidBlockId(created)) {
                    throw new Error("createDocWithMd 返回无效宿主文档 ID");
                }
            } catch (createErr) {
                const recovered = await findCreatedDocInNotebook(notebookId, targetHPath).catch(() => null);
                if (recovered && isValidBlockId(recovered)) {
                    created = recovered;
                } else {
                    throw createErr instanceof Error ? createErr : new Error("创建读库数据库宿主文档失败");
                }
            }
            // 仅对本次新建的插件宿主打标；旧同名文档仍由路径与 AV 核对识别，避免误标用户文档。
            await writeClip(plugin, created, { internal: true });
            hostDoc = { id: created, content: LIBRARY_DOC_TITLE, hpath: targetHPath, box: notebookId, updated: "" };
        }
        let av = await findAvWithRetry(hostDoc.id);
        if (!av) {
            av = await createDatabaseInDoc(hostDoc.id);
        }
        const fieldMap = await ensureFields(av, options);
        return { notebookId, hostDocId: hostDoc.id, av, fieldMap };
    });
}

/** 对账补字段：按列名找回 keyID，缺的补建（返回 fieldMap）。 */
async function ensureFields(av: AvRef, options: EnsureFieldsOptions = {}): Promise<Record<string, string>> {
    const fields = options.extended ? EXTENDED_LIBRARY_FIELDS : LIBRARY_FIELDS;
    // 列信息随第 1 页返回：大库补字段不再为拿列名整库读 5,000+ 行。
    let rendered: AvPageSnapshot | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
        rendered = await createAvPager(av.avId, av.dbBlockId).first();
        if (Array.isArray(rendered.columns)) break;
        await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const columns = rendered?.columns;
    if (!Array.isArray(columns)) throw new Error("Database columns unavailable");
    const fieldMap: Record<string, string> = {};
    let previousKeyId = columns.length > 0 ? columns[columns.length - 1].id : "";
    for (const field of fields) {
        const found = columns.find((column) => column.name === field.name);
        if (found) {
            fieldMap[field.key] = found.id;
        } else {
            fieldMap[field.key] = await addField(av.avId, field.name, field.type, previousKeyId);
            previousKeyId = fieldMap[field.key];
        }
    }
    return fieldMap;
}

async function renderWithRetry(avId: string, dbBlockId: string, attempts: number, expectedRows = 0) {
    let last: Awaited<ReturnType<typeof renderView>> | null = null;
    for (let i = 0; i < attempts; i += 1) {
        last = await renderView(avId, dbBlockId, false);
        // 无法证明完整时重试也补不齐，交给调用方标记范围并暂停写入。
        if (last?.read && !last.read.complete) return last;
        // 思源事务落库后，alpha/稳定版都可能短暂返回空 rows。空库仍是合法结果，
        // 但已有候选文档时必须等绑定行可见，避免把全部文章重复绑定。
        if ((last?.view?.rows?.length ?? 0) >= expectedRows) return last;
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return last;
}

export interface BindResult {
    bound: number;
    boundDocIds: string[];
    /** 库内已有的绑定文档 ID */
    existingDocIds: string[];
    synced: number;
    failures: Array<{ docId: string; reason: "unbound" | "unavailable" | "changed" | "write" | "readback" }>;
    /** 分页读取无法证明完整时给出范围；此时未做任何绑定或状态写入 */
    incomplete?: AvReadCoverage;
}

/** 把索引里全部收录文档挂入库（跳过已绑定的），并把状态列对齐。 */
const bindingPlugins = new WeakSet<Plugin>();

export async function bindAllClipsToLibrary(plugin: Plugin, settings: GleanSettings, options: EnsureFieldsOptions = {}): Promise<BindResult> {
    if (bindingPlugins.has(plugin)) throw new Error("Database refresh already running");
    bindingPlugins.add(plugin);
    try { return await bindClipsToLibrary(plugin, settings, options); }
    finally { bindingPlugins.delete(plugin); }
}

async function bindClipsToLibrary(plugin: Plugin, settings: GleanSettings, options: EnsureFieldsOptions = {}): Promise<BindResult> {
    const index = await reconcileIndex(plugin, settings);
    const clips = Object.values(index.clips).filter((clip) => clip.status && !clip.internal);
    const anchor = await ensureLibraryAnchor(settings, plugin, options);

    const rendered = await renderWithRetry(anchor.av.avId, anchor.av.dbBlockId, 5, clips.length > 0 ? 1 : 0);
    const rows = rendered?.view?.rows ?? [];
    if (typeof window !== "undefined") {
        const stats = (window as any).__LV_GLEAN_DOCTOR_STATS__ ?? {};
        (window as any).__LV_GLEAN_DOCTOR_STATS__ = { ...stats, boundRows: rows.length };
    }
    // 主键单元格 value.block.id = 绑定文档 ID（人脉 DATA-CONTRACT §1.3）
    const existingDocIds = rows
        .map((row) => row.cells.find((cell) => cell.value.type === "block")?.value.block?.id)
        .filter((id): id is string => Boolean(id));
    const read = rendered?.read;
    if (read && !read.complete) {
        // 读不全时任何「未绑定」判断都可能是误判；保留原绑定，交 UI 提示范围并让用户重试。
        return { bound: 0, boundDocIds: [], existingDocIds, synced: 0, failures: [], incomplete: read };
    }
    // Membership checks dominate refreshes for large libraries. Keep the
    // ordered array for the result contract, but use O(1) lookups while
    // computing the missing rows instead of scanning it for every clip.
    const existingDocIdSet = new Set(existingDocIds);

    const missing = clips.filter((clip) => !existingDocIdSet.has(clip.id));
    const bindingErrors = new Set<string>();
    if (missing.length > 0) {
        // 分批 ≤50 绑定（与迁移器同款纪律）
        for (let i = 0; i < missing.length; i += 50) {
            const batch = missing.slice(i, i + 50);
            try {
                await bindDocsAsRows(
                    anchor.av.avId,
                    anchor.av.dbBlockId,
                    batch.map((clip) => clip.id),
                    batch.map((clip) => clip.title || "无标题")
                );
            } catch { batch.forEach((clip) => bindingErrors.add(clip.id)); }
        }
    }

    // 状态列对齐：换算 itemID 后把 select 列补到与文档属性一致
    const allDocIds = clips.map((clip) => clip.id);
    const idMap = await mapBoundDocIds(anchor.av.avId, allDocIds);
    const failures: BindResult["failures"] = [];
    const attempted: Array<{ docId: string; itemId: string; status: string; writeFailed: boolean }> = [];
    for (const clip of clips) {
        const itemId = idMap[clip.id];
        if (!itemId) { failures.push({ docId: clip.id, reason: bindingErrors.has(clip.id) ? "write" : "unbound" }); continue; }
        let status: string;
        let currentAttrs: ReturnType<typeof parseClipAttrs> | null = null;
        try {
            const current = parseClipAttrs((await readClipAttributeSnapshot(clip.id)).attrs);
            if (!current.status || current.internal) { failures.push({ docId: clip.id, reason: "changed" }); continue; }
            status = current.status;
            currentAttrs = current;
        } catch { failures.push({ docId: clip.id, reason: "unavailable" }); continue; }
        let writeFailed = false;
        try {
            await setCellSelect(anchor.av.avId, anchor.fieldMap.status, itemId, status);
        } catch { writeFailed = true; }
        if (options.extended && !writeFailed && currentAttrs) {
            try {
                if (anchor.fieldMap.author && currentAttrs.author) {
                    await setCellText(anchor.av.avId, anchor.fieldMap.author, itemId, currentAttrs.author);
                }
                if (anchor.fieldMap.priority && currentAttrs.priority !== undefined) {
                    await setCellNumber(anchor.av.avId, anchor.fieldMap.priority, itemId, currentAttrs.priority);
                }
                if (anchor.fieldMap.rating && currentAttrs.rating !== undefined) {
                    await setCellNumber(anchor.av.avId, anchor.fieldMap.rating, itemId, currentAttrs.rating);
                }
                if (anchor.fieldMap.words && currentAttrs.words !== undefined) {
                    await setCellNumber(anchor.av.avId, anchor.fieldMap.words, itemId, currentAttrs.words);
                }
                if (anchor.fieldMap.minutes && currentAttrs.minutes !== undefined) {
                    await setCellNumber(anchor.av.avId, anchor.fieldMap.minutes, itemId, currentAttrs.minutes);
                }
                if (anchor.fieldMap.readMinutes && currentAttrs.readMinutes !== undefined) {
                    await setCellNumber(anchor.av.avId, anchor.fieldMap.readMinutes, itemId, currentAttrs.readMinutes);
                }
                if (anchor.fieldMap.summary && currentAttrs.summary) {
                    await setCellText(anchor.av.avId, anchor.fieldMap.summary, itemId, currentAttrs.summary);
                }
                if (anchor.fieldMap.url && currentAttrs.url) {
                    await setCellUrl(anchor.av.avId, anchor.fieldMap.url, itemId, currentAttrs.url);
                }
            } catch (extErr) {
                console.debug("[glean] AV 扩展字段同步降级:", extErr);
            }
        }
        attempted.push({ docId: clip.id, itemId, status, writeFailed });
    }

    let observed: Awaited<ReturnType<typeof renderView>> | null = null;
    try {
        for (let attempt = 0; attempt < 3; attempt += 1) {
            observed = await renderView(anchor.av.avId, anchor.av.dbBlockId, false);
            if (attempted.every((entry) => observed?.view?.rows?.some((row) => row.id === entry.itemId
                && row.cells.some((cell) => cell.value.keyID === anchor.fieldMap.status && cell.value.mSelect?.[0]?.content === entry.status)))) break;
            if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 200));
        }
    } catch { observed = null; }
    let synced = 0;
    for (const entry of attempted) {
        try {
            const current = parseClipAttrs((await readClipAttributeSnapshot(entry.docId)).attrs);
            if (current.status !== entry.status || current.internal) { failures.push({ docId: entry.docId, reason: "changed" }); continue; }
        } catch { failures.push({ docId: entry.docId, reason: "unavailable" }); continue; }
        const value = observed?.view?.rows?.find((row) => row.id === entry.itemId)?.cells.find((cell) => cell.value.keyID === anchor.fieldMap.status)?.value;
        if (value?.mSelect?.[0]?.content === entry.status) synced += 1;
        else failures.push({ docId: entry.docId, reason: entry.writeFailed ? "write" : "readback" });
    }
    const boundDocIds = missing.filter((clip) => Boolean(idMap[clip.id])).map((clip) => clip.id);
    return { bound: boundDocIds.length, boundDocIds, existingDocIds, synced, failures };
}
