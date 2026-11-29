<script lang="ts">
// 触控契约：摘录操作的 min-height: 44px 由 src/index.scss 统一提供。
// 宽屏布局契约集中在 src/index.scss：@container glean-workbench (min-width: 760px)
// 下 .glean-highlights__items { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); }，
// .glean-highlights__empty { width: min(100%, 720px); align-self: center; }。
import { tick, untrack } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import { showMessage } from "../libs/notice";
import { installEscapeHandler } from "../libs/modal-focus";
import type { GleanFacade } from "../types";
import { t } from "../libs/i18n";
import {
    BUILTIN_ANNOTATION_TAGS, filterHighlights, formatHighlightShare, formatHighlightTime, groupHighlightsByArticle,
    highlightAnnotationKinds, highlightFacets, pageHighlights, renderArticleHighlightsMarkdown, resolveAnnotationTagDisplay,
    retainHighlightSelection, selectHighlights, type AnnotationKind, type AnnotationTagDef, type ArticleHighlightGroup, type HighlightFilter,
} from "../domain/highlights";
import {
    addAnnotationReply, copyHighlights, createArticleHighlightsDoc, deleteAnnotation, exportHighlightsCsv, HighlightExportError,
    highlightDocumentTitle, listDocHighlights, listLibraryHighlights, prepareHighlightExport, saveHighlightDraft,
    setAnnotationTag, updateHighlightMemo, type HighlightExportSession, type HighlightItem, type HighlightSaveReason,
} from "../services/highlights";
import { getWhaleBridgeStatus, loadWhaleCustomTags, openWhaleCommentEditor, refreshWhaleDecorationsInProtyle } from "../services/siyuan-comment-bridge";
import { findRelatedOutcome, type RelatedReason } from "../services/enrich-service";
import { makeQuoteCardPreview } from "./flashcard-dialog";
import { openQuoteCardDialog } from "./quote-card-dialog";
import AnnotationEditorDialog from "./AnnotationEditorDialog.svelte";
import type { GleanSettings } from "../services/settings";
import { loadUiPrefs } from "../services/prefs";
import { captureQuoteToCommonSafely, getBridgeSafely, sendExtractToCardsSafely } from "../libs/ecosystem-bridge-kit";
import { displayTagAlias, type TagAlias } from "../domain/ui-prefs";
import { moveLibraryCursor, resolveLibraryShortcut } from "../domain/library-keyboard";
import { loadIndex } from "../services/index-store";
import { pickRoamingArticle } from "../domain/roaming";
import { openRoamingDialog } from "./roaming-dialog";
import ActionPopover from "./ActionPopover.svelte";
import { formatBibTeX, formatGBT7714, formatCitation, citationSuccessKey, type CitationFormat, type CitationItem } from "../domain/citation";
import { buildHighlightFlashcardPayload } from "../domain/highlight-pipeline";
import { markHighlightCarded } from "../services/clip-store";
import { dispatchHighlightToFlashcard } from "../services/highlight-pipeline-service";
import AiThinkingCard from "./AiThinkingCard.svelte";

interface Props { facade: GleanFacade }
let { facade }: Props = $props();
const instanceId = $props.id();
const titleId = `glean-highlights-title-${instanceId}`;
const previewTitleId = `glean-highlights-preview-title-${instanceId}`;
const relatedTitleId = `glean-highlights-related-title-${instanceId}`;
const i18n = $derived(facade.i18n);
const currentDocId = $derived(facade.currentDocId());
const hasCardsInstalled = $derived(typeof window !== "undefined" && Boolean(getBridgeSafely("cards")));
const hasExamInstalled = $derived(typeof window !== "undefined" && Boolean(getBridgeSafely("exam")));
const hasCommonInstalled = $derived(typeof window !== "undefined" && Boolean(getBridgeSafely("common")));
let scope = $state<"current" | "library">("library");
let viewMode = $state<"timeline" | "article">("timeline");
let cardStatusFilter = $state<"all" | "pending" | "carded">("all");
let filterDrawerOpen = $state(false);
let batchCarding = $state(false);
let batchSelectMode = $state(false);
let items = $state<HighlightItem[]>([]);
let loading = $state(true);
let loadError = $state("");
let related = $state<Array<{ id: string; title: string }>>([]);
let relatedLoading = $state(false);
let relatedReason = $state<RelatedReason | null>("disabled");
let docTitle = $state("");
let cardingKey = $state("");
let search = $state("");
let searchInputEl = $state<HTMLInputElement | null>(null);
let site = $state("");
let tag = $state("");
let aiTag = $state("");
let color = $state("");
let annotationKind = $state<"" | AnnotationKind>("");
let annotationTag = $state("");
let sort = $state<NonNullable<HighlightFilter["sort"]>>("id");
let direction = $state<"asc" | "desc">("asc");
let whaleStatus = $state(getWhaleBridgeStatus(untrack(() => facade.pluginInstance.app)));
let whaleCustomTags = $state<AnnotationTagDef[]>([...BUILTIN_ANNOTATION_TAGS]);
let editingMemoId = $state("");
let editingMemoDraft = $state("");
let editingMemoBusy = $state(false);
let replyingId = $state("");
let replyDraft = $state("");
let replyBusy = $state(false);
let tagPickerId = $state("");
let confirmDeleteId = $state("");
let deletingId = $state("");
let savingCommonId = $state("");
let editingAnnotation = $state<HighlightItem | null>(null);
let page = $state(1);
let selected = $state<string[]>([]);
let session = $state<HighlightExportSession | null>(null);
let exportBusy = $state(false);
let exportError = $state("");
let exportStatus = $state("");
let retryAction = $state<"copy" | "csv" | "markdown" | "preview" | "save">("preview");
let tagAliases = $state<TagAlias[]>([]);
/** 摘录墙键盘光标（T-3399）：只描述当前页可见条目，不写入任何文章事实。 */
let cursorId = $state("");
let expandedTags = $state<Record<string, boolean>>({});
let expandedAiTags = $state<Record<string, boolean>>({});
let rootEl = $state<HTMLElement | null>(null);
let generation = 0;
let relatedGeneration = 0;
let relatedAbort = $state.raw<AbortController | null>(null);
let relatedCancelled = $state(false);
let loadedContext = "";
let tagAliasGeneration = 0;
const LARGE_ARTICLE_GROUP_THRESHOLD = 40;
const DEFAULT_EXPANDED_GROUP_LIMIT = 5;
let allGroupsOpen = $state<boolean | null>(null);
let groupOpenMap = $state<Record<string, boolean>>({});
const enrolledFlashcardIds = new SvelteSet<string>();
let cardingPipelineId = $state("");

function isGroupOpen(rootId: string, index = 0): boolean {
    if (Object.prototype.hasOwnProperty.call(groupOpenMap, rootId)) return Boolean(groupOpenMap[rootId]);
    if (allGroupsOpen !== null) return allGroupsOpen;
    return articleGroups.length <= LARGE_ARTICLE_GROUP_THRESHOLD || index < DEFAULT_EXPANDED_GROUP_LIMIT;
}

function toggleGroupOpen(rootId: string, index = 0): void {
    groupOpenMap = { ...groupOpenMap, [rootId]: !isGroupOpen(rootId, index) };
}

const facets = $derived(highlightFacets(items));
const availableColors = $derived(Array.from(new Set(items.map((i) => i.color || "yellow"))).sort());
const availableKinds = $derived(highlightAnnotationKinds(items));
const baseFiltered = $derived(filterHighlights(items, { search, site, tag, aiTag, color, annotationTag, annotationKind, sort, direction }));
const filtered = $derived.by(() => {
    if (cardStatusFilter === "all") return baseFiltered;
    if (cardStatusFilter === "carded") return baseFiltered.filter((it) => enrolledFlashcardIds.has(it.id) || Boolean(it.carded));
    return baseFiltered.filter((it) => !enrolledFlashcardIds.has(it.id) && !it.carded);
});
const cardedCount = $derived(items.filter((it) => enrolledFlashcardIds.has(it.id) || Boolean(it.carded)).length);
const pendingCardCount = $derived(Math.max(0, items.length - cardedCount));
const articleGroups = $derived(groupHighlightsByArticle(filtered));
const effectiveAllGroupsOpen = $derived(
    allGroupsOpen !== null ? allGroupsOpen : articleGroups.length <= LARGE_ARTICLE_GROUP_THRESHOLD
);
const highlightPageSize = 20;
const visible = $derived(pageHighlights(filtered, page, highlightPageSize));
const visibleIds = $derived(
    viewMode === "timeline"
        ? visible.items.map((item) => item.id)
        : articleGroups.filter((group, idx) => isGroupOpen(group.rootId, idx)).flatMap((group) => group.items.map((item) => item.id))
);

// 翻页、筛选或作用域变化后，光标只在仍可见时保留。
$effect(() => {
    if (cursorId && !visibleIds.includes(cursorId)) cursorId = "";
});
const labels = $derived({ title: t(i18n, "highlight.exportTitle"), original: t(i18n, "highlight.original"), source: t(i18n, "highlight.source") });

$effect(() => {
    let active = true;
    const syncTagAliases = (): void => {
        const request = ++tagAliasGeneration;
        void loadUiPrefs(facade.pluginInstance).then((prefs) => {
            if (active && request === tagAliasGeneration) tagAliases = prefs.tagAliases;
        }).catch(() => undefined);
    };
    syncTagAliases();
    whaleStatus = getWhaleBridgeStatus(facade.pluginInstance.app);
    void loadWhaleCustomTags(facade.pluginInstance.app).then((tags) => { if (active) whaleCustomTags = tags; });
    const onWhaleUpdated = () => {
        whaleStatus = getWhaleBridgeStatus(facade.pluginInstance.app);
        void loadHighlights(scope, scope === "current" ? currentDocId : "", facade.settings);
    };
    const onWhaleSettings = () => {
        whaleStatus = getWhaleBridgeStatus(facade.pluginInstance.app);
        void loadWhaleCustomTags(facade.pluginInstance.app, true).then((tags) => { if (active) whaleCustomTags = tags; });
    };
    const onDataChanged = () => {
        if (scope === "library" || Boolean(currentDocId)) {
            void loadHighlights(scope, scope === "current" ? currentDocId : "", facade.settings);
        }
    };
    document.addEventListener("glean:tag-aliases-changed", syncTagAliases);
    document.addEventListener("glean:data-changed", onDataChanged);
    window.addEventListener("siyuan-comment-updated", onWhaleUpdated);
    window.addEventListener("siyuan-comment-pin-updated", onWhaleUpdated);
    window.addEventListener("siyuan-comment-settings-updated", onWhaleSettings);
    return () => {
        active = false;
        tagAliasGeneration += 1;
        relatedAbort?.abort();
        relatedAbort = null;
        document.removeEventListener("glean:tag-aliases-changed", syncTagAliases);
        document.removeEventListener("glean:data-changed", onDataChanged);
        window.removeEventListener("siyuan-comment-updated", onWhaleUpdated);
        window.removeEventListener("siyuan-comment-pin-updated", onWhaleUpdated);
        window.removeEventListener("siyuan-comment-settings-updated", onWhaleSettings);
    };
});

$effect(() => {
    const targetScope = scope;
    const docId = targetScope === "current" ? currentDocId : "";
    const settings = facade.settings;
    untrack(() => void loadHighlights(targetScope, docId, settings));
    return () => {
        generation += 1;
        relatedAbort?.abort();
        relatedAbort = null;
    };
});

async function loadHighlights(targetScope: "current" | "library", docId: string, settings: GleanSettings, retryAttempt = 0) {
    const request = ++generation;
    relatedGeneration += 1;
    relatedAbort?.abort();
    relatedAbort = null;
    relatedCancelled = false;
    relatedLoading = false;
    related = [];
    relatedReason = "disabled";
    const context = `${targetScope}:${docId}`;
    if (context !== loadedContext) {
        items = [];
        selected = [];
        session = null;
        exportError = "";
        exportStatus = "";
        related = [];
        docTitle = "";
        page = 1;
        search = "";
        site = "";
        tag = "";
        aiTag = "";
        loadedContext = context;
    }
    loadError = "";
    loading = true;
    if (targetScope === "current" && !docId) {
        loading = false;
        return;
    }
    try {
        const next = targetScope === "library" ? await listLibraryHighlights(facade.pluginInstance, settings) : await listDocHighlights(docId);
        // 标题查询失败不应把"暂无摘录"污染成"加载失败"：降级为空串即可
        let title = "";
        if (targetScope === "current") {
            title = next[0]?.title || "";
            if (!title) {
                try {
                    title = await highlightDocumentTitle(docId);
                } catch (titleError) {
                    console.warn("[glean] 摘录标题查询失败:", titleError);
                }
            }
        }
        if (request !== generation) return;
        items = next;
        for (const entry of next) {
            if (entry.carded) enrolledFlashcardIds.add(entry.id);
        }
        if (editingAnnotation) {
            const refreshed = next.find((entry) => entry.id === editingAnnotation!.id);
            if (refreshed) editingAnnotation = refreshed;
        }
        selected = retainHighlightSelection(next, selected);
        docTitle = title;
        if (targetScope === "current") {
            void loadRelated(docId, next[0]?.text || docId, settings, request);
        }
    } catch (error) {
        if (request === generation) {
            const msg = `${error instanceof Error ? error.message : String(error)} ${String((error as { cause?: unknown })?.cause ?? "")}`;
            if (msg.includes("已过期") && retryAttempt < 1) {
                void loadHighlights(targetScope, docId, settings, retryAttempt + 1);
                return;
            }
            console.warn("[glean] 摘录加载失败:", error);
            loadError = t(i18n, "highlight.loadFailed");
        }
    } finally {
        if (request === generation) loading = false;
    }
}

function cancelRelated(): void {
    if (!relatedLoading) return;
    relatedGeneration += 1;
    relatedAbort?.abort();
    relatedAbort = null;
    relatedLoading = false;
    relatedCancelled = true;
}

async function loadRelated(docId: string, query: string, settings: GleanSettings, listRequest: number): Promise<void> {
    const request = ++relatedGeneration;
    relatedAbort?.abort();
    const controller = new AbortController();
    relatedAbort = controller;
    relatedCancelled = false;
    related = [];
    relatedReason = null;
    relatedLoading = true;
    try {
        const outcome = await findRelatedOutcome(docId, query, [], { plugin: facade.pluginInstance, settings, signal: controller.signal });
        if (controller.signal.aborted || outcome.aborted || request !== relatedGeneration || listRequest !== generation) return;
        related = outcome.items;
        relatedReason = outcome.reason;
    } catch {
        if (!controller.signal.aborted && request === relatedGeneration && listRequest === generation) {
            related = [];
            relatedReason = "error";
        }
    } finally {
        if (relatedAbort === controller) relatedAbort = null;
        if (request === relatedGeneration && listRequest === generation) relatedLoading = false;
    }
}

function retryRelated(): void {
    const docId = currentDocId;
    if (scope !== "current" || !docId || loading || loadError || relatedLoading) return;
    void loadRelated(docId, items[0]?.text || docId, facade.settings, generation);
}

function refresh() {
    session = null;
    exportError = "";
    exportStatus = "";
    void loadHighlights(scope, scope === "current" ? currentDocId : "", facade.settings);
}

function toggle(id: string) {
    selected = selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id];
}

function selectPage() {
    selected = [...new Set([...selected, ...visible.items.map((item) => item.id)])];
}

function clearFilters() {
    search = "";
    site = "";
    tag = "";
    aiTag = "";
    color = "";
    annotationKind = "";
    annotationTag = "";
    page = 1;
}

const hasFilters = $derived(Boolean(search.trim() || site || tag || aiTag || color || annotationKind || annotationTag));

function beginEditMemo(item: HighlightItem): void {
    editingMemoId = item.id;
    editingMemoDraft = item.memo || "";
    replyingId = "";
    tagPickerId = "";
}

async function submitEditMemo(item: HighlightItem): Promise<void> {
    if (editingMemoBusy) return;
    editingMemoBusy = true;
    try {
        const saved = await updateHighlightMemo(item, editingMemoDraft, facade.pluginInstance.app);
        items = items.map((entry) => entry.id === item.id ? { ...entry, memo: saved || undefined } : entry);
        editingMemoId = "";
        editingMemoDraft = "";
        if (item.annotationKind === "siyuan-comment") refreshWhaleDecorationsInProtyle(facade.pluginInstance.app, item.rootId);
        facade.notifyDataChanged();
        showMessage(t(i18n, "highlight.memoSaved"), 2000);
    } catch (error) {
        console.warn("[glean] 摘录墙保存想法失败:", error);
        showMessage(t(i18n, "msg.actionFailed"), 2500);
    } finally {
        editingMemoBusy = false;
    }
}

async function applyTag(item: HighlightItem, nextTag: string): Promise<void> {
    const resolved = item.annotationTag === nextTag ? "" : nextTag;
    try {
        await setAnnotationTag(item, resolved, facade.pluginInstance.app);
        items = items.map((entry) => entry.id === item.id ? { ...entry, annotationTag: resolved || undefined } : entry);
        tagPickerId = "";
        if (item.annotationKind === "siyuan-comment") refreshWhaleDecorationsInProtyle(facade.pluginInstance.app, item.rootId);
        facade.notifyDataChanged();
        showMessage(t(i18n, "highlight.tagUpdated"), 1800);
    } catch (error) {
        console.warn("[glean] 摘录墙更新标记失败:", error);
        showMessage(t(i18n, "msg.actionFailed"), 2500);
    }
}

async function submitReply(item: HighlightItem): Promise<void> {
    if (replyBusy || !replyDraft.trim()) return;
    replyBusy = true;
    try {
        const nextReplies = await addAnnotationReply(item, replyDraft, facade.pluginInstance.app);
        items = items.map((entry) => entry.id === item.id ? { ...entry, replies: nextReplies } : entry);
        replyDraft = "";
        replyingId = "";
        if (item.annotationKind === "siyuan-comment") refreshWhaleDecorationsInProtyle(facade.pluginInstance.app, item.rootId);
        facade.notifyDataChanged();
        showMessage(t(i18n, "highlight.replyAdded"), 2000);
    } catch (error) {
        console.warn("[glean] 摘录墙追加追记失败:", error);
        showMessage(t(i18n, "msg.actionFailed"), 2500);
    } finally {
        replyBusy = false;
    }
}

async function handleDelete(item: HighlightItem, immediate = false): Promise<void> {
    if (deletingId) return;
    if (!immediate && !item.sourceMissing && confirmDeleteId !== item.id) {
        confirmDeleteId = item.id;
        window.setTimeout(() => { if (confirmDeleteId === item.id) confirmDeleteId = ""; }, 3200);
        return;
    }
    confirmDeleteId = "";
    deletingId = item.id;
    try {
        await deleteAnnotation(item, item.source?.type === "b" && item.annotationKind !== "native-memo" ? "delete-block" : "unmark");
        items = items.filter((entry) => entry.id !== item.id);
        selected = selected.filter((id) => id !== item.id);
        showMessage(t(i18n, "highlight.deleted"), 2000);
        facade.notifyDataChanged();
    } catch (error) {
        console.warn("[glean] 摘录墙删除批注失败:", error);
        showMessage(t(i18n, "msg.actionFailed"), 2500);
    } finally {
        deletingId = "";
    }
}

function reasonText(reason: HighlightSaveReason): string {
    const keys: Record<HighlightSaveReason, string> = {
        changed: "highlight.changed", readFailed: "highlight.readFailed", empty: "highlight.emptySelection",
        invalid: "highlight.invalidSelection", busy: "highlight.busy", createUnknown: "highlight.createUnknown", markFailed: "highlight.markFailed",
    };
    return t(i18n, keys[reason]);
}

async function runExport(action: "copy" | "csv" | "markdown" | "preview") {
    if (exportBusy || loading) return;
    exportBusy = true;
    exportError = "";
    exportStatus = "";
    retryAction = action;
    try {
        if (action === "copy") {
            await copyHighlights(items, selected, labels, (text) => navigator.clipboard.writeText(text));
            exportStatus = t(i18n, "highlight.copied");
        } else if (action === "csv") {
            const csv = await exportHighlightsCsv(items, selected);
            const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `${labels.title}.csv`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            exportStatus = t(i18n, "highlight.exported");
        } else if (action === "markdown") {
            const prep = await prepareHighlightExport(items, selected, labels);
            const blob = new Blob([prep.markdown], { type: "text/markdown;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `${labels.title}.md`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            exportStatus = t(i18n, "highlight.exported");
        } else if (!session) {
            session = await prepareHighlightExport(items, selected, labels);
        }
    } catch (error) {
        console.warn("[glean] 摘录导出失败:", error);
        exportError = error instanceof HighlightExportError ? reasonText(error.reason) : t(i18n, "msg.actionFailed");
    } finally {
        exportBusy = false;
    }
}

async function exportColorCardsZettelkasten(): Promise<void> {
    if (exportBusy || loading || selected.length === 0) return;
    exportBusy = true;
    exportError = "";
    exportStatus = "";

    const selectedHighlights = items.filter((it) => selected.includes(it.id));
    if (selectedHighlights.length === 0) {
        exportBusy = false;
        return;
    }

    const colorGroups = new Map<string, typeof selectedHighlights>();
    for (const h of selectedHighlights) {
        const c = h.color || "yellow";
        const list = colorGroups.get(c) ?? [];
        list.push(h);
        colorGroups.set(c, list);
    }

    const colorNameMap: Record<string, string> = {
        yellow: t(i18n, "reader.color.yellow"),
        red: t(i18n, "reader.color.red"),
        green: t(i18n, "reader.color.green"),
        blue: t(i18n, "reader.color.blue"),
    };

    const lines: string[] = [`# 🗃️ ${t(i18n, "highlight.zettelHeading")}\n`];
    for (const [color, groupItems] of colorGroups.entries()) {
        const colorTitle = colorNameMap[color] || color;
        lines.push(`## ${colorTitle} (${groupItems.length})\n`);
        for (const item of groupItems) {
            const docTitle = item.title || t(i18n, "panel.untitled");
            lines.push(`### 💡 ${item.text.replace(/\r?\n/g, " ").slice(0, 30)}...`);
            lines.push(item.text.split(/\r?\n/).map((l) => `> ${l}`).join("\n"));
            if (item.memo?.trim()) {
                const memoLines = item.memo.trim().split(/\r?\n/);
                lines.push("");
                lines.push(memoLines.map((l, idx) => idx === 0 ? `> **${t(i18n, "highlight.memoThought")}:** ${l}` : `> ${l}`).join("\n"));
            }
            if (item.rootId) {
                lines.push(`\n- 来源：((${item.rootId} '《${docTitle}》'))`);
            }
            if (item.id) {
                lines.push(`- 锚点：((${item.id} '*'))`);
            }
            lines.push("");
        }
    }

    const markdownText = lines.join("\n");
    try {
        await navigator.clipboard.writeText(markdownText);
        exportStatus = t(i18n, "highlight.zettelCopied", { n: selectedHighlights.length, groups: colorGroups.size });
        showMessage(exportStatus, 3000);
    } catch {
        exportError = t(i18n, "msg.actionFailed");
    } finally {
        exportBusy = false;
    }
}

async function save() {
    if (!session || exportBusy) return;
    exportBusy = true;
    exportError = "";
    exportStatus = "";
    retryAction = "save";
    try {
        const result = await saveHighlightDraft(facade.pluginInstance, session);
        if (result.ok) {
            exportStatus = t(i18n, "highlight.saved");
            facade.notifyDataChanged();
        } else {
            exportError = reasonText(result.reason ?? "readFailed");
        }
    } catch (error) {
        console.warn("[glean] 制卡保存失败:", error);
        exportError = t(i18n, "msg.actionFailed");
    } finally {
        exportBusy = false;
    }
}

function retryExport() {
    if (retryAction === "save") void save();
    else void runExport(retryAction);
}

async function card(item: HighlightItem) {
    if (cardingKey) return;
    cardingKey = item.id;
    try {
        makeQuoteCardPreview(facade, { title: item.title || docTitle, quote: item.text, docId: item.rootId, blockId: item.id });
    } catch (error) {
        console.warn("[glean] 分享卡生成失败:", error);
        showMessage(t(i18n, "msg.actionFailed"), 3000);
    } finally {
        cardingKey = "";
    }
}

async function pushToCards(item: HighlightItem): Promise<void> {
    if (cardingKey) return;
    cardingKey = item.id;
    try {
        const res = await sendExtractToCardsSafely({
            content: item.text,
            sourceBlockId: item.sourceBlockId || item.id,
            sourceDocId: item.rootId,
            sourceTitle: item.title || docTitle,
            tags: item.tags,
        });
        if (res.ok) {
            enrolledFlashcardIds.add(item.id);
            void markHighlightCarded(item.id).catch(() => undefined);
            if (item.sourceBlockId && item.sourceBlockId !== item.id) {
                void markHighlightCarded(item.sourceBlockId).catch(() => undefined);
            }
            showMessage(t(i18n, "reader.extractedToCards"), 2500);
        } else {
            void card(item);
        }
    } catch {
        void card(item);
    } finally {
        cardingKey = "";
    }
}

async function saveToCommon(item: HighlightItem): Promise<void> {
    if (savingCommonId) return;
    savingCommonId = item.id;
    try {
        const res = await captureQuoteToCommonSafely({
            quote: item.text,
            sourceDocId: item.rootId,
            sourceBlockId: item.sourceBlockId || item.id,
            sourceTitle: item.title || docTitle,
            tags: item.tags,
        });
        if (res.ok) {
            showMessage(t(i18n, "quoteCard.savedToCommon"), 2500);
        } else {
            try {
                await navigator.clipboard.writeText(item.text);
                showMessage(t(i18n, "quoteCard.commonMissingFallbackCopied"), 3000);
            } catch {
                showMessage(t(i18n, "msg.actionFailed"), 2500);
            }
        }
    } catch {
        showMessage(t(i18n, "msg.actionFailed"), 2500);
    } finally {
        savingCommonId = "";
    }
}

function quoteCard(item: HighlightItem): void {
    openQuoteCardDialog(facade, {
        quote: item.text,
        title: item.title || docTitle,
        site: item.site,
        url: item.url,
        color: item.color,
        docId: item.rootId,
        blockId: item.id,
    });
}

async function exam(item: HighlightItem): Promise<void> {
    const examBridge = getBridgeSafely<Record<string, unknown>>("exam");
    if (examBridge && typeof examBridge.quickGenerateQuestion === "function") {
        try {
            await (examBridge.quickGenerateQuestion as (options: unknown) => Promise<unknown>)({
                title: item.title || docTitle,
                text: item.text,
                docId: item.rootId,
                blockId: item.id,
            });
            showMessage(t(i18n, "reader.examStarted"), 2500);
        } catch (error) {
            console.warn("[LvGlean] 摘录考试出题失败:", error);
            showMessage(t(i18n, "msg.actionFailed"), 3000);
        }
    } else {
        showMessage(t(i18n, "reader.examGhostHint"), 3000);
    }
}

let copyingId = $state("");

async function copyQuote(item: HighlightItem): Promise<void> {
    if (copyingId) return;
    copyingId = item.id;
    try {
        const text = formatHighlightShare(item);
        if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            showMessage(t(i18n, "highlight.shareCopied"), 2500);
        } else {
            showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
        }
    } catch {
        showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
    } finally {
        copyingId = "";
    }
}

async function copyQuoteBlockRef(item: HighlightItem): Promise<void> {
    const textSnippet = item.text.replace(/[\r\n]+/g, " ").trim().slice(0, 30);
    const refText = `((${item.id} '${textSnippet}'))`;
    try {
        if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(refText);
            showMessage(t(i18n, "reader.blockRefCopied"), 2000);
        } else {
            showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
        }
    } catch {
        showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
    }
}

async function copyQuoteCitation(item: HighlightItem, format: CitationFormat = "gbt"): Promise<void> {
    const citItem: CitationItem = {
        id: item.rootId,
        title: item.title,
        site: item.site,
        url: item.url,
        time: item.id.slice(0, 8),
    };
    const citText = formatCitation(citItem, format);
    const msgKey = citationSuccessKey(format);
    try {
        if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(citText);
            showMessage(t(i18n, msgKey), 2000);
        } else {
            showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
        }
    } catch {
        showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
    }
}

async function copySelectedHighlightCitations(format: CitationFormat = "gbt"): Promise<void> {
    if (!selected.length) return;
    const selectedItems = selectHighlights(items, selected);
    const seen = new Set<string>();
    const lines: string[] = [];
    for (const item of selectedItems) {
        if (seen.has(item.rootId)) continue;
        seen.add(item.rootId);
        const citItem: CitationItem = {
            id: item.rootId,
            title: item.title,
            site: item.site,
            url: item.url,
            time: item.id.slice(0, 8),
        };
        if (format === "bibtex") {
            lines.push(formatBibTeX(citItem));
        } else if (format === "apa") {
            lines.push(`[${lines.length + 1}] ${formatCitation(citItem, "apa")}`);
        } else if (format === "mla") {
            lines.push(`[${lines.length + 1}] ${formatCitation(citItem, "mla")}`);
        } else {
            lines.push(`[${lines.length + 1}] ${formatGBT7714(citItem)}`);
        }
    }
    const sep = format === "bibtex" ? "\n\n" : "\n";
    const msgKey = format === "bibtex"
        ? "highlight.batchBibtexCopied"
        : (format === "apa"
            ? "highlight.batchApaCopied"
            : (format === "mla"
                ? "highlight.batchMlaCopied"
                : "highlight.batchCitationsCopied"));
    try {
        if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(lines.join(sep));
            showMessage(t(i18n, msgKey, { n: lines.length }), 2500);
        } else {
            showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
        }
    } catch {
        showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
    }
}

async function copySelectedHighlightBlockRefs(): Promise<void> {
    if (!selected.length) return;
    const selectedItems = selectHighlights(items, selected);
    const lines = selectedItems.map((item) => {
        const snippet = item.text.replace(/[\r\n]+/g, " ").trim().slice(0, 30);
        return `- ((${item.id} '${snippet}')) · 《${item.title || t(i18n, "panel.untitled")}》`;
    });
    try {
        if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(lines.join("\n"));
            showMessage(t(i18n, "reader.blockRefCopied"), 2500);
        } else {
            showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
        }
    } catch {
        showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
    }
}

function openDoc(id: string, focusBlockId?: string) {
    facade.openReadingDocument(id, focusBlockId);
}

async function copyArticleQuotes(group: ArticleHighlightGroup): Promise<void> {
    if (exportBusy || loading) return;
    exportBusy = true;
    exportError = "";
    try {
        const md = renderArticleHighlightsMarkdown(group, labels);
        if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(md);
            showMessage(t(i18n, "highlight.copied"), 2500);
        } else {
            showMessage(t(i18n, "highlight.clipboardUnavailable"), 3000);
        }
    } catch (error) {
        console.warn("[glean] 文章摘录复制失败:", error);
        showMessage(t(i18n, "msg.actionFailed"), 3000);
    } finally {
        exportBusy = false;
    }
}

function exportArticleQuotes(group: ArticleHighlightGroup): void {
    if (exportBusy || loading) return;
    try {
        const md = renderArticleHighlightsMarkdown(group, labels);
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        const safeTitle = (group.title || group.rootId).replace(/[\/\\?%*:|"<>]/g, "_").slice(0, 50);
        anchor.download = `${safeTitle}-highlights.md`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showMessage(t(i18n, "highlight.exported"), 2500);
    } catch (error) {
        console.warn("[glean] 文章摘录导出失败:", error);
        showMessage(t(i18n, "msg.actionFailed"), 3000);
    } finally {
        exportBusy = false;
    }
}

async function createDocFromArticleQuotes(group: ArticleHighlightGroup): Promise<void> {
    if (exportBusy || loading) return;
    exportBusy = true;
    try {
        const result = await createArticleHighlightsDoc(facade.pluginInstance, group, labels);
        if (result.ok && result.docId) {
            showMessage(t(i18n, "highlight.articleDocCreated"), 3000);
            facade.notifyDataChanged();
            openDoc(result.docId);
        } else {
            showMessage(t(i18n, "msg.actionFailed"), 3000);
        }
    } catch (error) {
        console.warn("[glean] 创建读书笔记失败:", error);
        showMessage(t(i18n, "msg.actionFailed"), 3000);
    } finally {
        exportBusy = false;
    }
}

async function batchMakeFlashcards(): Promise<void> {
    if (batchCarding || exportBusy) return;
    const uncarded = filtered.filter((it) => !enrolledFlashcardIds.has(it.id) && !it.carded);
    if (uncarded.length === 0) {
        showMessage(t(i18n, "highlight.batchCardedEmpty"), 2400);
        return;
    }
    batchCarding = true;
    let count = 0;
    try {
        for (const item of uncarded) {
            const payload = buildHighlightFlashcardPayload({
                highlightText: item.text,
                contextText: item.source?.content || item.source?.markdown || item.text,
                sourceBlockId: item.sourceBlockId || item.id,
                sourceDocId: item.rootId || undefined,
                sourceTitle: item.title || "",
                deckName: facade.settings?.integration?.flashcardDeck,
                docTags: item.tags || [],
            });
            const res = await dispatchHighlightToFlashcard(facade, payload);
            if (res.success && res.mode === "automated") {
                enrolledFlashcardIds.add(item.id);
                count += 1;
                if (item.id !== payload.sourceBlockId) {
                    void markHighlightCarded(item.id).catch(() => undefined);
                }
            } else if (res.success) {
                break;
            }
        }
        if (count > 0) {
            showMessage(t(i18n, "highlight.batchCardedResult", { n: count }), 2800);
        }
    } catch (err) {
        console.warn("[glean] 批量制卡失败:", err);
        showMessage(t(i18n, "msg.actionFailed"), 2500);
    } finally {
        batchCarding = false;
    }
}

async function copyFilteredHighlights(): Promise<void> {
    const targets = selected.length > 0 ? items.filter((it) => selected.includes(it.id)) : filtered;
    if (targets.length === 0) return;
    try {
        await copyHighlights(items, targets.map((it) => it.id), labels, (text) => navigator.clipboard.writeText(text));
        showMessage(t(i18n, "highlight.copied"), 2200);
    } catch {
        showMessage(t(i18n, "msg.actionFailed"), 2200);
    }
}

async function makeFlashcardFromHighlight(item: HighlightItem): Promise<void> {
    if (batchCarding || cardingPipelineId || exportBusy) return;
    cardingPipelineId = item.id;
    try {
        const payload = buildHighlightFlashcardPayload({
            highlightText: item.text,
            contextText: item.source?.content || item.source?.markdown || item.text,
            sourceBlockId: item.sourceBlockId || item.id,
            sourceDocId: item.rootId || undefined,
            sourceTitle: item.title || "",
            deckName: facade.settings?.integration?.flashcardDeck,
            docTags: item.tags || [],
        });
        const res = await dispatchHighlightToFlashcard(facade, payload);
        if (res.success && res.mode === "automated") {
            enrolledFlashcardIds.add(item.id);
            if (item.id !== payload.sourceBlockId) {
                void markHighlightCarded(item.id).catch(() => undefined);
            }
        }
    } catch (err) {
        console.warn("[glean] 高亮制卡失败:", err);
        showMessage(t(i18n, "msg.actionFailed"), 2500);
    } finally {
        cardingPipelineId = "";
    }
}

function hasBlockingOverlay(): boolean {
    if (rootEl?.querySelector(":popover-open")) return true;
    if (typeof document === "undefined") return false;
    const overlays = document.querySelectorAll<HTMLElement>(".b3-menu, .b3-dialog, dialog[open], [role='dialog'][aria-modal='true'], .glean-dialog");
    return Array.from(overlays).some((element) => element.getClientRects().length > 0 && !(rootEl && element.contains(rootEl)));
}

$effect(() => {
    const root = rootEl;
    if (!root) return;
    return installEscapeHandler(root, () => {
        if (hasBlockingOverlay()) return false;
        if (editingMemoId) {
            editingMemoId = "";
            return true;
        }
        if (replyingId) {
            replyingId = "";
            return true;
        }
        if (tagPickerId) {
            tagPickerId = "";
            return true;
        }
        if (search) {
            search = "";
            page = 1;
            return true;
        }
        if (searchInputEl && document.activeElement === searchInputEl) {
            searchInputEl.blur();
            return true;
        }
        if (filterDrawerOpen) {
            filterDrawerOpen = false;
            return true;
        }
        if (session && !exportBusy) {
            session = null;
            exportError = "";
            exportStatus = "";
            return true;
        }
        if (cursorId) {
            const previous = cursorId;
            cursorId = "";
            focusHighlightRow(previous);
            return true;
        }
        return false;
    });
});

function onWindowKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) return;
    if (hasBlockingOverlay()) return;
    if (!rootEl || rootEl.getClientRects().length === 0) return;
    const evtTarget = event.target instanceof Node ? event.target : null;
    if (!rootEl.contains(evtTarget) && !rootEl.contains(document.activeElement)) return;
    if ((event.ctrlKey || event.metaKey) && (event.key === "f" || event.key === "F")) {
        const target = event.target instanceof Element ? event.target : null;
        const textEntry = Boolean(target?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])"));
        if (!textEntry) {
            event.preventDefault();
            event.stopPropagation();
            searchInputEl?.focus();
            searchInputEl?.select();
            return;
        }
    }
    if (event.key === "Escape") {
        if (session && !exportBusy) {
            event.preventDefault();
            event.stopPropagation();
            session = null;
            exportError = "";
            exportStatus = "";
            return;
        }
        if (cursorId) {
            event.preventDefault();
            event.stopPropagation();
            const previous = cursorId;
            cursorId = "";
            focusHighlightRow(previous);
        }
        return;
    }
    handleHighlightShortcut(event);
}

/**
 * 摘录墙行级键盘导航（T-3399）：与读库共用同一个键位仲裁层，
 * J/K 移动，X 勾选，Enter 打开原文；Escape 由上面的窗口处理器收口。
 */
function handleHighlightShortcut(event: KeyboardEvent): void {
    const target = event.target instanceof Element ? event.target : null;
    const textEntry = Boolean(target?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])"));
    const nativeAction = Boolean(target?.closest("button, a[href], summary, [role='button']"));
    const action = resolveLibraryShortcut(event, {
        textEntry,
        nativeAction,
        overlay: hasBlockingOverlay(),
        cursorActive: Boolean(cursorId),
        hasSelection: selected.length > 0,
    });
    // 只接管 J/K/X/Enter/Y/C/B 与 / 检索；方向键仍交给列表原生滚动。
    if (!action || action.type === "clearCursor") return;
    if (action.type === "roaming") {
        event.preventDefault();
        event.stopPropagation();
        void triggerRoaming();
        return;
    }
    if (action.type === "focusSearch") {
        event.preventDefault();
        event.stopPropagation();
        searchInputEl?.focus();
        searchInputEl?.select();
        return;
    }
    if (action.type === "clearSelection") {
        event.preventDefault();
        event.stopPropagation();
        selected = [];
        return;
    }
    if (!["move", "toggleSelect", "activate", "copyBlockRef", "copyCitation", "copyBibTeX"].includes(action.type)) return;
    event.preventDefault();
    event.stopPropagation();
    if (action.type === "move") {
        setCursor(moveLibraryCursor(visibleIds, cursorId, action.delta));
        return;
    }
    const item = viewMode === "timeline"
        ? visible.items.find((entry) => entry.id === cursorId)
        : articleGroups.flatMap((group) => group.items).find((entry) => entry.id === cursorId);
    if (!item) return;
    if (action.type === "toggleSelect") toggle(item.id);
    if (action.type === "activate") openDoc(item.rootId, item.id);
    if (action.type === "copyBlockRef") void copyQuoteBlockRef(item);
    if (action.type === "copyCitation") void copyQuote(item);
    if (action.type === "copyBibTeX") void copyQuoteCitation(item, "bibtex");
}

async function triggerRoaming(): Promise<void> {
    try {
        const index = await loadIndex(facade.pluginInstance);
        const candidates = Object.values(index.clips);
        const pick = pickRoamingArticle(candidates);
        if (pick) {
            openRoamingDialog(facade, pick, (id, readPoint) => {
                facade.openReadingDocument(id, readPoint);
            });
        } else {
            showMessage(t(i18n, "roaming.emptyPool"), 2500);
        }
    } catch (error) {
        console.warn("[glean] 摘录墙漫游异常:", error);
        showMessage(t(i18n, "msg.actionFailed"), 2500);
    }
}

function setCursor(id: string): void {
    cursorId = id;
    if (id) focusHighlightRow(id);
}

function focusHighlightRow(id: string): void {
    void tick().then(() => {
        if (!id) return;
        rootEl?.querySelector<HTMLElement>(`[data-glean-highlight-id="${CSS.escape(id)}"] .glean-highlights__quote input`)?.focus({ preventScroll: true });
    });
}
</script>

<svelte:window onkeydown={onWindowKeyDown} />

<div class="glean-panel glean-highlights glean-gm-highlights" class:glean-panel--mobile={facade.isMobile} tabindex="-1" bind:this={rootEl} aria-busy={loading || exportBusy || batchCarding} aria-labelledby={titleId}>
    <div class="glean-highlights__head">
        <div class:glean-sr-only={facade.isMobile}>
            <h2 id={titleId} class="glean-highlights__title">{scope === "current" ? t(i18n, "highlight.title") : t(i18n, "highlight.wallTitle")}</h2>
            <p class="glean-highlights__subtitle">{scope === "current" ? (docTitle || t(i18n, "highlight.current")) : t(i18n, "highlight.wallDesc")}</p>
        </div>
        <div class="glean-gm-header-right">
            <button type="button" class="glean-btn glean-gm-btn" disabled={loading || exportBusy || filtered.length === 0} onclick={() => void copyFilteredHighlights()}>
                {t(i18n, "highlight.copyFiltered")}
            </button>
            <button type="button" class="glean-btn glean-gm-btn glean-gm-btn--primary" disabled={loading || exportBusy || batchCarding || pendingCardCount === 0} onclick={() => void batchMakeFlashcards()}>
                {t(i18n, "highlight.batchMakeFlashcard")}
            </button>
            <ActionPopover label={t(i18n, "library.moreActions")} compact>
                <button type="button" class="glean-btn glean-btn--ghost" aria-pressed={scope === "library"} onclick={() => (scope = "library")}>{t(i18n, "highlight.allLibrary")}{scope === "library" ? " ✓" : ""}</button>
                <button type="button" class="glean-btn glean-btn--ghost" aria-pressed={scope === "current"} onclick={() => (scope = "current")}>{t(i18n, "highlight.current")}{scope === "current" ? " ✓" : ""}</button>
                <div class="glean-gm-popover-sep"></div>
                <button type="button" class="glean-btn glean-btn--ghost" aria-pressed={viewMode === "timeline"} onclick={() => (viewMode = "timeline")}>{t(i18n, "highlight.viewTimeline")}{viewMode === "timeline" ? " ✓" : ""}</button>
                <button type="button" class="glean-btn glean-btn--ghost" aria-pressed={viewMode === "article"} onclick={() => (viewMode = "article")}>{t(i18n, "highlight.viewArticle")}{viewMode === "article" ? " ✓" : ""}</button>
                {#if viewMode === "article" && articleGroups.length > 0}
                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => { allGroupsOpen = !effectiveAllGroupsOpen; groupOpenMap = {}; }}>
                        {t(i18n, effectiveAllGroupsOpen ? "highlight.collapseAll" : "highlight.expandAll")}
                    </button>
                {/if}
                <div class="glean-gm-popover-sep"></div>
                <button type="button" class="glean-btn glean-btn--ghost glean-highlights__refresh" disabled={loading || exportBusy} onclick={refresh}>{t(i18n, "action.refresh")}</button>
                <button type="button" class="glean-btn glean-btn--ghost glean-highlights__roam" onclick={() => void triggerRoaming()}>{t(i18n, "roaming.button")}</button>
                <button type="button" class="glean-btn glean-btn--ghost" aria-pressed={batchSelectMode} onclick={() => { batchSelectMode = !batchSelectMode; }}>{t(i18n, "highlight.selectPage")}{batchSelectMode ? " ✓" : ""}</button>
            </ActionPopover>
        </div>
    </div>

    <!-- 1px 细线 3 格摘要带 -->
    <div class="glean-stat-strip glean-gm-metric-strip" role="region" aria-label={t(i18n, "highlight.title")}>
        <div class="glean-stat-strip__item">
            <span class="glean-stat-strip__lbl">{t(i18n, "highlight.statTotal")}</span>
            <span class="glean-stat-strip__val">{items.length}</span>
        </div>
        <div class="glean-stat-strip__divider" aria-hidden="true"></div>
        <div class="glean-stat-strip__item glean-stat-strip__item--done">
            <span class="glean-stat-strip__lbl">{t(i18n, "highlight.statCarded")}</span>
            <span class="glean-stat-strip__val">{cardedCount}</span>
        </div>
        <div class="glean-stat-strip__divider" aria-hidden="true"></div>
        <div class="glean-stat-strip__item">
            <span class="glean-stat-strip__lbl">{t(i18n, "highlight.statPending")}</span>
            <span class="glean-stat-strip__val">{pendingCardCount}</span>
        </div>
    </div>

    <!-- 单行检索 + 制卡状态筛选 + 高级筛选抽屉开关 -->
    <div class="glean-gm-filter-bar">
        <div class="glean-search glean-gm-search-field">
            <svg class="glean-search__icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanSearch" /></svg>
            <input
                bind:this={searchInputEl}
                type="search"
                bind:value={search}
                oninput={() => page = 1}
                onkeydown={(event) => {
                    if (event.isComposing || event.keyCode === 229) return;
                    if (event.key === "Escape" && search) {
                        event.preventDefault();
                        event.stopPropagation();
                        search = "";
                        page = 1;
                    } else if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        searchInputEl?.blur();
                    }
                }}
                placeholder={t(i18n, "highlight.searchPlaceholder")}
                aria-label={t(i18n, "action.search")}
            />
            {#if search}
                <button type="button" class="glean-highlights__search-clear" onclick={() => { search = ""; page = 1; searchInputEl?.focus(); }} title={t(i18n, "library.clearFilters")} aria-label={t(i18n, "library.clearFilters")}>
                    <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanClose" /></svg>
                </button>
            {/if}
        </div>
        <div class="glean-gm-seg" role="group" aria-label={t(i18n, "highlight.title")}>
            <button type="button" class="glean-gm-seg-btn" class:is-active={cardStatusFilter === "all"} aria-pressed={cardStatusFilter === "all"} onclick={() => { cardStatusFilter = "all"; page = 1; }}>{t(i18n, "highlight.filterAllStatus")}</button>
            <button type="button" class="glean-gm-seg-btn" class:is-active={cardStatusFilter === "pending"} aria-pressed={cardStatusFilter === "pending"} onclick={() => { cardStatusFilter = "pending"; page = 1; }}>{t(i18n, "highlight.filterPending")}</button>
            <button type="button" class="glean-gm-seg-btn" class:is-active={cardStatusFilter === "carded"} aria-pressed={cardStatusFilter === "carded"} onclick={() => { cardStatusFilter = "carded"; page = 1; }}>{t(i18n, "highlight.filterCarded")}</button>
        </div>
        <button type="button" class="glean-btn glean-gm-btn" class:glean-gm-btn--accent={filterDrawerOpen || hasFilters} aria-expanded={filterDrawerOpen} onclick={() => { filterDrawerOpen = !filterDrawerOpen; }}>
            <span>{t(i18n, "library.filterButton")} ▾</span>
        </button>
    </div>

    {#if filterDrawerOpen}
        <div class="glean-gm-filter-drawer">
            <div class="glean-highlights__filters" role="search" aria-label={t(i18n, "action.search")}>
                <label>{t(i18n, "library.filterSite")}<select bind:value={site} onchange={() => page = 1}><option value="">{t(i18n, "action.filterAll")}</option>{#each facets.sites as value}<option value={value}>{value}</option>{/each}</select></label>
                <label>{t(i18n, "library.filterTag")}<select bind:value={tag} onchange={() => page = 1}><option value="">{t(i18n, "action.filterAll")}</option>{#each facets.tags as value}<option value={value}>{displayTagAlias(tagAliases, value)}</option>{/each}</select></label>
                <label>{t(i18n, "library.filterAiTag")}<select bind:value={aiTag} onchange={() => page = 1}><option value="">{t(i18n, "action.filterAll")}</option>{#each facets.aiTags as value}<option value={value}>{value}</option>{/each}</select></label>
                {#if availableKinds.length > 1 || availableKinds.includes("siyuan-comment")}
                    <label>{t(i18n, "highlight.filterKind")}<select bind:value={annotationKind} onchange={() => page = 1}><option value="">{t(i18n, "action.filterAll")}</option><option value="glean">{t(i18n, "highlight.kindGlean")}</option><option value="siyuan-comment">{t(i18n, "highlight.kindWhale")}</option><option value="native-memo">{t(i18n, "highlight.kindMemo")}</option></select></label>
                {/if}
                {#if facets.annotationTags.length > 0}
                    <label>{t(i18n, "highlight.filterAnnotationTag")}<select bind:value={annotationTag} onchange={() => page = 1}><option value="">{t(i18n, "action.filterAll")}</option>{#each facets.annotationTags as val}{@const tagInfo = resolveAnnotationTagDisplay(val, whaleCustomTags)}<option value={val}>{tagInfo ? `${tagInfo.icon} ${tagInfo.label}` : val}</option>{/each}</select></label>
                {/if}
                {#if availableColors.length > 1}
                    <label>{t(i18n, "reader.filterByColor")}<select bind:value={color} onchange={() => page = 1}><option value="">{t(i18n, "action.filterAll")}</option>{#each availableColors as c}<option value={c}>{t(i18n, `reader.color.${c}`)}</option>{/each}</select></label>
                {/if}
                <label>{t(i18n, "library.sort")}<select bind:value={sort} onchange={() => page = 1}><option value="id">{t(i18n, "action.sortTime")}</option><option value="title">{t(i18n, "library.sortTitle")}</option><option value="site">{t(i18n, "library.filterSite")}</option></select></label>
                <button class="glean-filter-dir" aria-pressed={direction === "asc"} aria-label={`${t(i18n, "library.toggleDirection")}: ${t(i18n, direction === "asc" ? "library.directionAscending" : "library.directionDescending")}`} title={`${t(i18n, "library.toggleDirection")}: ${t(i18n, direction === "asc" ? "library.directionAscending" : "library.directionDescending")}`} onclick={() => { direction = direction === "asc" ? "desc" : "asc"; page = 1; }}><span class="glean-filter-dir__icon" aria-hidden="true"><svg class="glean-icon glean-icon--xs"><use href={direction === "asc" ? "#iconGleanArrowUp" : "#iconGleanArrowDown"} /></svg></span><span class="glean-filter-dir__label">{t(i18n, "library.toggleDirection")}</span></button>
                <button type="button" class="glean-btn glean-btn--ghost glean-btn--sm" onclick={clearFilters}>{t(i18n, "library.clearFilters")}</button>
            </div>
        </div>
    {/if}

    {#if loading && items.length === 0}
        <div class="glean-highlights__loading" role="status" aria-live="polite" aria-label={t(i18n, "panel.loading")}>
            {#each [0, 1, 2] as placeholder (placeholder)}
                <div class="glean-highlights__loading-card" aria-hidden="true">
                    <span></span><span></span><span></span>
                </div>
            {/each}
        </div>
    {/if}
    {#if loadError}
        <div class="glean-highlights__error" role="alert"><p>{loadError}</p><button type="button" class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading} onclick={refresh}>{t(i18n, "action.retry")}</button></div>
    {/if}
    {#if batchSelectMode || selected.length > 0}
    <div class="glean-highlights__tools glean-highlights__tools--selection" class:glean-highlights__tools--has-selection={selected.length > 0}>
        <div class="glean-highlights__selection-actions" role="group" aria-label={t(i18n, "action.selected")}>
            <span class="glean-highlights__selection-count" aria-live="polite" aria-atomic="true">{t(i18n, "action.selected")} {selected.length}</span>
            <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !visible.items.length} onclick={selectPage}>{t(i18n, "highlight.selectPage")}</button>
            {#if selected.length > 0}
                <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={exportBusy} onclick={() => selected = []}>{t(i18n, "highlight.clearSelection")}</button>
            {/if}
        </div>
        <div class="glean-highlights__export-actions" role="group" aria-label={t(i18n, "highlight.exportTitle")} style:display={selected.length > 0 ? "flex" : "none"}>
            <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !selected.length} onclick={() => void runExport("copy")}>{t(i18n, "highlight.copy")}</button>
            <button class="glean-btn glean-btn--pri glean-btn--sm glean-highlights__preview-action" disabled={loading || exportBusy || !selected.length || !!session} onclick={() => void runExport("preview")}>{t(i18n, "highlight.preview")}</button>
            <details class="glean-highlights__export-more" open={!facade.isMobile}>
                <summary class="glean-btn glean-btn--ghost glean-btn--sm glean-highlights__export-more-summary">{t(i18n, "library.moreActions")}</summary>
                <div class="glean-highlights__export-more-body">
                    <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !selected.length} onclick={() => void copySelectedHighlightBlockRefs()} title={t(i18n, "action.copyBlockRef")}><svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanCopy" /></svg> <span>{t(i18n, "action.copyBlockRef")}</span></button>
                    <div class="glean-citation-group" role="group" aria-label={t(i18n, "citation.formatGroup")}>
                        <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !selected.length} onclick={() => void copySelectedHighlightCitations("gbt")} title={t(i18n, "citation.copyGBT")}><svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanNews" /></svg> <span>{t(i18n, "citation.copyGBT")}</span></button>
                        <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !selected.length} onclick={() => void copySelectedHighlightCitations("bibtex")} title={t(i18n, "citation.copyBibTeX")}><svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanArchive" /></svg> <span>BibTeX</span></button>
                        <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !selected.length} onclick={() => void copySelectedHighlightCitations("apa")} title={t(i18n, "citation.copyAPA")}><svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanLocal" /></svg> <span>APA</span></button>
                        <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !selected.length} onclick={() => void copySelectedHighlightCitations("mla")} title={t(i18n, "citation.copyMLA")}><svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanCard" /></svg> <span>MLA</span></button>
                    </div>
                    <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !selected.length} onclick={() => void runExport("csv")}>{t(i18n, "highlight.csv")}</button>
                    <button class="glean-btn glean-btn--ghost glean-btn--sm" disabled={loading || exportBusy || !selected.length} onclick={() => void runExport("markdown")}>{t(i18n, "highlight.markdown")}</button>
                    <button class="glean-btn glean-btn--ghost glean-btn--sm glean-highlights__zettel-btn" disabled={loading || exportBusy || !selected.length} onclick={() => void exportColorCardsZettelkasten()}>{t(i18n, "highlight.exportZettel")}</button>
                </div>
            </details>
        </div>
    </div>
    {/if}
    {#if exportError}
        <div class="glean-highlights__error" role="alert">
            <p>{exportError}</p>
            {#if !(retryAction === "save" && session?.state === "unknown")}<button disabled={exportBusy || loading} onclick={retryExport}>{t(i18n, "action.retry")}</button>{/if}
        </div>
    {/if}
    {#if exportStatus}<p class="glean-highlights__status" role="status">{exportStatus}</p>{/if}
    {#if session}
        <section class="glean-highlights__preview" aria-labelledby={previewTitleId}>
            <h3 id={previewTitleId}>{t(i18n, "highlight.preview")}</h3>
            <p>{t(i18n, "highlight.exportHint")}</p>
            <p>{session.hpath}</p>
            <pre>{session.markdown}</pre>
            <div class="glean-highlights__tools">
                {#if session.state === "ready" || session.state === "created"}<button type="button" class="glean-btn glean-btn--pri glean-btn--sm" disabled={exportBusy} onclick={() => void save()}>{t(i18n, session.state === "created" ? "highlight.retryMark" : "highlight.confirm")}</button>{/if}
                {#if session.createdDocId}<button type="button" class="glean-btn glean-btn--ghost glean-btn--sm" onclick={() => openDoc(session!.createdDocId)}>{t(i18n, "action.openDoc")}</button>{/if}
                <button type="button" class="glean-btn glean-btn--ghost glean-btn--sm" disabled={exportBusy} onclick={() => { session = null; exportError = ""; exportStatus = ""; }}>{t(i18n, "action.close")}</button>
            </div>
        </section>
    {/if}
    {#if !loading && !loadError && scope === "current" && !currentDocId}
        <div class="glean-empty glean-highlights__empty"><div class="glean-empty__art"><svg aria-hidden="true"><use href="#iconGleanWheat" /></svg></div><div class="glean-empty__title">{t(i18n, "highlight.noDoc")}</div><div class="glean-empty__hint">{t(i18n, "highlight.noDocHint")}</div></div>
    {:else if !loading && !loadError && !visible.items.length}
        {#if hasFilters}
            <div class="glean-empty glean-highlights__empty" role="status"><div class="glean-empty__hint">{t(i18n, "library.noMatch")}</div><button class="glean-btn glean-btn--ghost" onclick={clearFilters}>{t(i18n, "library.clearFilters")}</button></div>
        {:else}
            <div class="glean-empty glean-highlights__empty"><div class="glean-empty__art"><svg aria-hidden="true"><use href="#iconGleanWheat" /></svg></div><div class="glean-empty__title">{t(i18n, scope === "library" ? "highlight.allLibraryEmpty" : "highlight.empty")}</div><div class="glean-empty__hint">{t(i18n, scope === "library" ? "highlight.allLibraryEmptyHint" : "highlight.emptyHint")}</div></div>
        {/if}
    {/if}
    {#if !loadError}
        {#if viewMode === "timeline"}
            <div class="glean-highlights__items">
                {#each visible.items as item (item.id)}
                    {@const tagInfo = resolveAnnotationTagDisplay(item.annotationTag, whaleCustomTags)}
                    <article class="glean-highlights__item glean-highlights__item--color-{item.color || 'yellow'}" data-glean-highlight-id={item.id} class:glean-highlights__item--cursor={cursorId === item.id} class:glean-highlights__item--checked={selected.includes(item.id)} aria-current={cursorId === item.id ? "true" : undefined} aria-busy={cardingKey === item.id}>
                        <div class="glean-highlights__item-head">
                            <span class="glean-reader__highlight-dot glean-reader__highlight-dot--{item.color || 'yellow'}" style={item.customColor ? `background:${item.customColor}` : undefined} aria-hidden="true"></span>
                            <span class="glean-highlights__item-label">{t(i18n, "highlight.quoteTag")}</span>
                            {#if tagInfo}
                                <span class="glean-annotation-tag glean-annotation-tag--{item.annotationTag}" style={tagInfo.color ? `color:${tagInfo.color};border-color:color-mix(in srgb, ${tagInfo.color} 30%, transparent)` : undefined}>
                                    {tagInfo.icon} {tagInfo.label}
                                </span>
                            {/if}
                            {#if item.annotationKind === "siyuan-comment"}
                                <span class="glean-annotation-kind" title={t(i18n, "highlight.kindWhaleHint")}>{t(i18n, "highlight.kindWhale")}</span>
                            {:else if item.annotationKind === "native-memo"}
                                <span class="glean-annotation-kind" title={t(i18n, "highlight.kindMemoHint")}>{t(i18n, "highlight.kindMemo")}</span>
                            {/if}
                            {#if item.sourceMissing}
                                <span class="glean-annotation-kind glean-annotation-kind--deleted">{t(i18n, "highlight.sourceDeleted")}</span>
                            {/if}
                            <span class="glean-highlights__item-index">{(visible.page - 1) * highlightPageSize + visible.items.indexOf(item) + 1}</span>
                        </div>
                        <label class="glean-highlights__quote"><input type="checkbox" checked={selected.includes(item.id)} disabled={exportBusy} onchange={() => toggle(item.id)} aria-label={`${t(i18n, "highlight.quoteTag")} ${(visible.page - 1) * highlightPageSize + visible.items.indexOf(item) + 1}: ${item.text.slice(0, 120)}`} /><span>{item.text}</span></label>
                        {#if editingMemoId === item.id}
                            <div class="glean-annotation-inline-edit">
                                <textarea
                                    class="glean-mini-input glean-annotation-inline-edit__input"
                                    rows="2"
                                    bind:value={editingMemoDraft}
                                    placeholder={t(i18n, "highlight.memoPlaceholderEdit")}
                                    onkeydown={(e) => {
                                        if (e.isComposing || e.keyCode === 229) return;
                                        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); void submitEditMemo(item); }
                                        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); editingMemoId = ""; }
                                    }}
                                ></textarea>
                                <div class="glean-annotation-inline-edit__actions">
                                    <button type="button" class="glean-btn glean-btn--pri glean-btn--xs" disabled={editingMemoBusy} onclick={() => void submitEditMemo(item)}>{t(i18n, "action.save")}</button>
                                    <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" onclick={() => { editingMemoId = ""; }}>{t(i18n, "action.cancel")}</button>
                                </div>
                            </div>
                        {:else if item.memo}
                            <div class="glean-highlights__memo-bubble" role="note" aria-label={t(i18n, "highlight.memoThought")} ondblclick={() => beginEditMemo(item)}>
                                <span class="glean-highlights__memo-icon" aria-hidden="true">💡</span>
                                <span class="glean-highlights__memo-text">{item.memo}</span>
                            </div>
                        {/if}
                        {#if item.replies?.length}
                            <div class="glean-annotation-replies">
                                {#each item.replies as reply (reply.id)}
                                    <div class="glean-annotation-reply">
                                        <span class="glean-annotation-reply__body">{reply.md}</span>
                                        {#if reply.time || reply.author}
                                            <span class="glean-annotation-reply__meta">{[reply.author, reply.time].filter(Boolean).join(" · ")}</span>
                                        {/if}
                                    </div>
                                {/each}
                            </div>
                        {/if}
                        {#if tagPickerId === item.id}
                            <div class="glean-annotation-tag-picker" role="group" aria-label={t(i18n, "highlight.filterAnnotationTag")}>
                                {#each whaleCustomTags as tagDef (tagDef.value)}
                                    <button
                                        type="button"
                                        class="glean-annotation-tag-picker__btn"
                                        class:glean-annotation-tag-picker__btn--active={item.annotationTag === tagDef.value}
                                        onclick={() => void applyTag(item, tagDef.value)}
                                    >{tagDef.icon} {tagDef.label}</button>
                                {/each}
                                {#if item.annotationTag}
                                    <button type="button" class="glean-annotation-tag-picker__btn" onclick={() => void applyTag(item, "")}>{t(i18n, "highlight.tagClear")}</button>
                                {/if}
                            </div>
                        {/if}
                        {#if replyingId === item.id}
                            <div class="glean-annotation-inline-edit">
                                <input
                                    class="glean-mini-input glean-annotation-inline-edit__input"
                                    bind:value={replyDraft}
                                    placeholder={t(i18n, "highlight.replyPlaceholder")}
                                    onkeydown={(e) => {
                                        if (e.isComposing || e.keyCode === 229) return;
                                        if (e.key === "Enter") { e.preventDefault(); void submitReply(item); }
                                        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); replyingId = ""; }
                                    }}
                                />
                                <div class="glean-annotation-inline-edit__actions">
                                    <button type="button" class="glean-btn glean-btn--pri glean-btn--xs" disabled={replyBusy || !replyDraft.trim()} onclick={() => void submitReply(item)}>{t(i18n, "action.save")}</button>
                                    <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" onclick={() => { replyingId = ""; }}>{t(i18n, "action.cancel")}</button>
                                </div>
                            </div>
                        {/if}
                        <p class="glean-highlights__meta" title={item.sourceMissing ? t(i18n, "highlight.sourceDeleted") : (item.title || t(i18n, "panel.untitled"))}>
                            {item.sourceMissing ? (item.title ? `${item.title}（${t(i18n, "highlight.sourceDeleted")}）` : t(i18n, "highlight.sourceDeleted")) : (item.title || t(i18n, "panel.untitled"))} {item.site ? ` · ${item.site}` : ""}
                            {#if formatHighlightTime(item.id)}<span class="glean-highlights__time"> · {formatHighlightTime(item.id)}</span>{/if}
                        </p>
                        {#if item.tags?.length}<p class="glean-highlights__meta glean-highlights__tags"><span>{t(i18n, "library.filterTag")}</span>{#each (expandedTags[item.id] ? item.tags : item.tags.slice(0, 3)) as value}<span class="glean-highlights__tag">{value}</span>{/each}{#if (item.tags?.length ?? 0) > 3 && !expandedTags[item.id]}<button type="button" class="glean-highlights__tag glean-highlights__tag--more" onclick={() => expandedTags[item.id] = true}>+{(item.tags?.length ?? 0) - 3}</button>{/if}</p>{/if}
                        {#if item.aiTags?.length}<p class="glean-highlights__meta glean-highlights__tags glean-highlights__tags--ai"><span>{t(i18n, "library.filterAiTag")}</span>{#each (expandedAiTags[item.id] ? item.aiTags : item.aiTags.slice(0, 3)) as value}<span class="glean-highlights__tag">{value}</span>{/each}{#if (item.aiTags?.length ?? 0) > 3 && !expandedAiTags[item.id]}<button type="button" class="glean-highlights__tag glean-highlights__tag--more" onclick={() => expandedAiTags[item.id] = true}>+{(item.aiTags?.length ?? 0) - 3}</button>{/if}</p>{/if}
                        <div class="glean-highlights__tools glean-highlights__tools--card glean-gm-hl-foot">
                            <div class="glean-gm-hl-foot-left">
                                {#if item.sourceMissing}
                                    <button type="button" class="glean-btn--danger-soft" disabled={Boolean(deletingId)} aria-busy={deletingId === item.id} onclick={() => void handleDelete(item, true)} title={t(i18n, "highlight.cleanDeadCard")}>
                                        <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanTrash" /></svg>
                                        <span>{t(i18n, "highlight.cleanDeadCard")}</span>
                                    </button>
                                {:else}
                                    <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" onclick={() => openDoc(item.rootId, item.sourceBlockId || item.id)}>
                                        <span>{t(i18n, "highlight.jumpBack")}</span>
                                    </button>
                                {/if}
                                <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" aria-busy={copyingId === item.id} disabled={Boolean(copyingId)} onclick={() => void copyQuote(item)}>
                                    <span>{t(i18n, "reader.copy")}</span>
                                </button>
                                <ActionPopover label={t(i18n, "library.moreActions")} compact>
                                    <button type="button" class="glean-btn glean-btn--ghost glean-highlights__edit-btn" onclick={() => { editingAnnotation = item; }} title={t(i18n, "annotationEditor.openEditor")}>
                                        <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanEdit" /></svg>
                                        <span>{t(i18n, "highlight.editMemo")}</span>
                                    </button>
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => { tagPickerId = tagPickerId === item.id ? "" : item.id; replyingId = ""; }}>
                                        <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanTag" /></svg>
                                        <span>{t(i18n, "highlight.filterAnnotationTag")}</span>
                                    </button>
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => { replyingId = replyingId === item.id ? "" : item.id; replyDraft = ""; tagPickerId = ""; }}>
                                        <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanComment" /></svg>
                                        <span>{t(i18n, "highlight.addReply")}</span>
                                    </button>
                                    {#if item.annotationKind === "siyuan-comment" && whaleStatus.installed}
                                        <button type="button" class="glean-btn glean-btn--ghost" onclick={(e) => openWhaleCommentEditor(facade.pluginInstance.app, item.commentBlockId || item.id, e.currentTarget as HTMLElement)}>🐋 {t(i18n, "highlight.whaleEdit")}</button>
                                    {/if}
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => quoteCard(item)}>
                                        <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanSpark" /></svg>
                                        <span>{t(i18n, "quoteCard.action")}</span>
                                    </button>
                                    <div class="glean-gm-popover-sep"></div>
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => openDoc(item.rootId)}>{t(i18n, "action.openDoc")}</button>
                                    {#if item.commentDocId}
                                        <button type="button" class="glean-btn glean-btn--ghost" onclick={() => openDoc(item.commentDocId!, item.commentBlockId || item.id)}>{t(i18n, "highlight.jumpToComment")}</button>
                                    {/if}
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteBlockRef(item)}><span>{t(i18n, "action.copyBlockRef")}</span></button>
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteCitation(item, "gbt")}><span>{t(i18n, "citation.copyGBT")}</span></button>
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteCitation(item, "bibtex")}><span>BibTeX</span></button>
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteCitation(item, "apa")}><span>APA</span></button>
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteCitation(item, "mla")}><span>MLA</span></button>
                                    {#if hasCardsInstalled}
                                        <button type="button" class="glean-btn glean-btn--ghost" aria-busy={cardingKey === item.id} disabled={Boolean(cardingKey)} onclick={() => void pushToCards(item)}><span>{t(i18n, "quoteCard.pushToCards")}</span></button>
                                    {/if}
                                    {#if hasCommonInstalled}
                                        <button type="button" class="glean-btn glean-btn--ghost" disabled={Boolean(savingCommonId)} aria-busy={savingCommonId === item.id} onclick={() => void saveToCommon(item)}><span>{t(i18n, "quoteCard.saveToCommon")}</span></button>
                                    {/if}
                                    <button type="button" class="glean-btn glean-btn--ghost" class:glean-ghost-btn={!hasCardsInstalled} aria-busy={cardingKey === item.id} disabled={Boolean(cardingKey)} onclick={() => void card(item)}><span>{t(i18n, "flashcard.make")}</span></button>
                                    <button type="button" class="glean-btn glean-btn--ghost" class:glean-ghost-btn={!hasExamInstalled} disabled={exportBusy} onclick={() => void exam(item)}><span>{t(i18n, "reader.examMake")}</span></button>
                                    <div class="glean-gm-popover-sep"></div>
                                    <button type="button" class="glean-btn glean-btn--ghost" disabled={Boolean(deletingId)} aria-busy={deletingId === item.id} data-keep-popover-open={confirmDeleteId !== item.id && !item.sourceMissing ? "true" : undefined} onclick={() => void handleDelete(item)}>{t(i18n, confirmDeleteId === item.id ? "highlight.deleteConfirm" : "highlight.deleteAnnotation")}</button>
                                </ActionPopover>
                            </div>
                            <button
                                type="button"
                                class="glean-btn glean-btn--xs glean-highlights__pipeline-btn glean-gm-btn--accent"
                                class:glean-highlights__pipeline-btn--enrolled={enrolledFlashcardIds.has(item.id)}
                                class:glean-gm-btn--fresh={enrolledFlashcardIds.has(item.id)}
                                disabled={batchCarding || Boolean(cardingPipelineId) || exportBusy || enrolledFlashcardIds.has(item.id)}
                                onclick={() => void makeFlashcardFromHighlight(item)}
                                title={enrolledFlashcardIds.has(item.id) ? t(i18n, "pipeline.cardCreatedBadge") : t(i18n, "pipeline.makeFlashcard")}
                                aria-label={enrolledFlashcardIds.has(item.id) ? t(i18n, "pipeline.cardCreatedBadge") : t(i18n, "pipeline.makeFlashcard")}
                            >
                                <span>{enrolledFlashcardIds.has(item.id) ? t(i18n, "pipeline.cardCreatedBadge") : `+ ${t(i18n, "pipeline.makeFlashcard")}`}</span>
                            </button>
                        </div>
                    </article>
                {/each}
            </div>
            {#if !loading && visible.pages > 1}
                <nav class="glean-highlights__tools glean-highlights__pagination" aria-label={t(i18n, "highlight.pageInfo", { page: visible.page, pages: visible.pages, n: visible.total })}>
                    <button disabled={visible.page <= 1} onclick={() => page = visible.page - 1}>{t(i18n, "highlight.previousPage")}</button>
                    <span>{t(i18n, "highlight.pageInfo", { page: visible.page, pages: visible.pages, n: visible.total })}</span>
                    <button disabled={visible.page >= visible.pages} onclick={() => page = visible.page + 1}>{t(i18n, "highlight.nextPage")}</button>
                </nav>
            {/if}
        {:else}
            <div class="glean-highlights__article-groups">
                {#each articleGroups as group, groupIdx (group.rootId)}
                    {@const groupSourceMissing = group.items.some((entry) => entry.sourceMissing)}
                    <div class="glean-highlights__article-group">
                        <div class="glean-highlights__article-header">
                            <button
                                type="button"
                                class="glean-highlights__article-toggle"
                                aria-expanded={isGroupOpen(group.rootId, groupIdx)}
                                onclick={() => toggleGroupOpen(group.rootId, groupIdx)}
                            >
                                <span class="glean-highlights__article-title" title={groupSourceMissing ? t(i18n, "highlight.sourceDeleted") : (group.title || t(i18n, "panel.untitled"))}>
                                    {groupSourceMissing ? (group.title ? `${group.title}（${t(i18n, "highlight.sourceDeleted")}）` : t(i18n, "highlight.sourceDeleted")) : (group.title || t(i18n, "panel.untitled"))}
                                </span>
                                {#if group.site}<span class="glean-highlights__article-site"> · {group.site}</span>{/if}
                                <span class="glean-chip">{t(i18n, "highlight.groupCount", { n: group.items.length })}</span>
                            </button>
                            <div class="glean-highlights__article-actions" role="group" aria-label={t(i18n, "library.moreActions")}>
                                {#if !groupSourceMissing}
                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={(e) => { e.stopPropagation(); openDoc(group.rootId); }}>{t(i18n, "action.openDoc")}</button>
                                {/if}
                                <button type="button" class="glean-btn glean-btn--ghost" disabled={exportBusy} onclick={(e) => { e.stopPropagation(); void copyArticleQuotes(group); }} title={t(i18n, "highlight.copyArticleQuotes")}>
                                    <svg class="glean-icon" aria-hidden="true"><use href="#iconGleanCopy" /></svg>
                                    {t(i18n, "highlight.copyArticleQuotes")}
                                </button>
                                <button type="button" class="glean-btn glean-btn--ghost" disabled={exportBusy} onclick={(e) => { e.stopPropagation(); exportArticleQuotes(group); }} title={t(i18n, "highlight.exportArticleQuotes")}>
                                    <svg class="glean-icon" aria-hidden="true"><use href="#iconGleanDownload" /></svg>
                                    {t(i18n, "highlight.exportArticleQuotes")}
                                </button>
                                <button type="button" class="glean-btn glean-btn--ghost" disabled={exportBusy} onclick={(e) => { e.stopPropagation(); void createDocFromArticleQuotes(group); }} title={t(i18n, "highlight.createArticleDoc")}>
                                    <svg class="glean-icon" aria-hidden="true"><use href="#iconGleanNews" /></svg>
                                    {t(i18n, "highlight.createArticleDoc")}
                                </button>
                            </div>
                        </div>
                        {#if isGroupOpen(group.rootId, groupIdx)}
                        <div class="glean-highlights__items glean-highlights__items--grouped">
                            {#each group.items as item, itemIndex (item.id)}
                                {@const tagInfo = resolveAnnotationTagDisplay(item.annotationTag, whaleCustomTags)}
                                <article class="glean-highlights__item glean-highlights__item--color-{item.color || 'yellow'}" data-glean-highlight-id={item.id} class:glean-highlights__item--cursor={cursorId === item.id} class:glean-highlights__item--checked={selected.includes(item.id)} aria-current={cursorId === item.id ? "true" : undefined} aria-busy={cardingKey === item.id}>
                                    <div class="glean-highlights__item-head">
                                        <span class="glean-reader__highlight-dot glean-reader__highlight-dot--{item.color || 'yellow'}" style={item.customColor ? `background:${item.customColor}` : undefined} aria-hidden="true"></span>
                                        <span class="glean-highlights__item-label">{t(i18n, "highlight.quoteTag")}</span>
                                        {#if tagInfo}
                                            <span class="glean-annotation-tag glean-annotation-tag--{tagInfo.value}" style={tagInfo.color ? `color:${tagInfo.color};border-color:color-mix(in srgb, ${tagInfo.color} 30%, transparent)` : undefined}>
                                                {tagInfo.icon} {tagInfo.label}
                                            </span>
                                        {/if}
                                        {#if item.annotationKind === "siyuan-comment"}
                                            <span class="glean-annotation-kind" title={t(i18n, "highlight.kindWhaleHint")}>{t(i18n, "highlight.kindWhale")}</span>
                                        {:else if item.annotationKind === "native-memo"}
                                            <span class="glean-annotation-kind" title={t(i18n, "highlight.kindMemoHint")}>{t(i18n, "highlight.kindMemo")}</span>
                                        {/if}
                                        {#if item.sourceMissing}
                                            <span class="glean-annotation-kind glean-annotation-kind--deleted">{t(i18n, "highlight.sourceDeleted")}</span>
                                        {/if}
                                        <span class="glean-highlights__item-index">{itemIndex + 1}</span>
                                    </div>
                                    <label class="glean-highlights__quote"><input type="checkbox" checked={selected.includes(item.id)} disabled={exportBusy} onchange={() => toggle(item.id)} aria-label={`${t(i18n, "highlight.quoteTag")} ${itemIndex + 1}: ${item.text.slice(0, 120)}`} /><span>{item.text}</span></label>
                                    {#if editingMemoId === item.id}
                                        <div class="glean-annotation-inline-edit">
                                            <textarea
                                                class="glean-mini-input glean-annotation-inline-edit__input"
                                                rows="2"
                                                bind:value={editingMemoDraft}
                                                placeholder={t(i18n, "highlight.memoPlaceholderEdit")}
                                                onkeydown={(e) => {
                                                    if (e.isComposing || e.keyCode === 229) return;
                                                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); void submitEditMemo(item); }
                                                    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); editingMemoId = ""; }
                                                }}
                                            ></textarea>
                                            <div class="glean-annotation-inline-edit__actions">
                                                <button type="button" class="glean-btn glean-btn--pri glean-btn--xs" disabled={editingMemoBusy} onclick={() => void submitEditMemo(item)}>{t(i18n, "action.save")}</button>
                                                <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" onclick={() => { editingMemoId = ""; }}>{t(i18n, "action.cancel")}</button>
                                            </div>
                                        </div>
                                    {:else if item.memo}
                                        <div class="glean-highlights__memo-bubble" role="note" aria-label={t(i18n, "highlight.memoThought")}>
                                            <span class="glean-highlights__memo-icon" aria-hidden="true">💡</span>
                                            <span class="glean-highlights__memo-text">{item.memo}</span>
                                        </div>
                                    {/if}
                                    {#if item.replies?.length}
                                        <div class="glean-annotation-replies">
                                            {#each item.replies as reply (reply.id)}
                                                <div class="glean-annotation-reply">
                                                    <span class="glean-annotation-reply__body">{reply.md}</span>
                                                    {#if reply.time || reply.author}
                                                        <span class="glean-annotation-reply__meta">{[reply.author, reply.time].filter(Boolean).join(" · ")}</span>
                                                    {/if}
                                                </div>
                                            {/each}
                                        </div>
                                    {/if}
                                    {#if tagPickerId === item.id}
                                        <div class="glean-annotation-tag-picker" role="group" aria-label={t(i18n, "highlight.filterAnnotationTag")}>
                                            {#each whaleCustomTags as tagDef (tagDef.value)}
                                                <button
                                                    type="button"
                                                    class="glean-annotation-tag-picker__btn"
                                                    class:glean-annotation-tag-picker__btn--active={item.annotationTag === tagDef.value}
                                                    onclick={() => void applyTag(item, tagDef.value)}
                                                >{tagDef.icon} {tagDef.label}</button>
                                            {/each}
                                            {#if item.annotationTag}
                                                <button type="button" class="glean-annotation-tag-picker__btn" onclick={() => void applyTag(item, "")}>{t(i18n, "highlight.tagClear")}</button>
                                            {/if}
                                        </div>
                                    {/if}
                                    {#if replyingId === item.id}
                                        <div class="glean-annotation-inline-edit">
                                            <input
                                                class="glean-mini-input glean-annotation-inline-edit__input"
                                                bind:value={replyDraft}
                                                placeholder={t(i18n, "highlight.replyPlaceholder")}
                                                onkeydown={(e) => {
                                                    if (e.isComposing || e.keyCode === 229) return;
                                                    if (e.key === "Enter") { e.preventDefault(); void submitReply(item); }
                                                    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); replyingId = ""; }
                                                }}
                                            />
                                            <div class="glean-annotation-inline-edit__actions">
                                                <button type="button" class="glean-btn glean-btn--pri glean-btn--xs" disabled={replyBusy || !replyDraft.trim()} onclick={() => void submitReply(item)}>{t(i18n, "action.save")}</button>
                                                <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" onclick={() => { replyingId = ""; }}>{t(i18n, "action.cancel")}</button>
                                            </div>
                                        </div>
                                    {/if}
                                    {#if formatHighlightTime(item.id)}<p class="glean-highlights__meta"><span class="glean-highlights__time">{formatHighlightTime(item.id)}</span></p>{/if}
                                    <div class="glean-highlights__tools glean-highlights__tools--card glean-gm-hl-foot">
                                        <div class="glean-gm-hl-foot-left">
                                            {#if item.sourceMissing}
                                                <button type="button" class="glean-btn--danger-soft" disabled={Boolean(deletingId)} aria-busy={deletingId === item.id} onclick={() => void handleDelete(item, true)} title={t(i18n, "highlight.cleanDeadCard")}>
                                                    <svg class="glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanTrash" /></svg>
                                                    <span>{t(i18n, "highlight.cleanDeadCard")}</span>
                                                </button>
                                            {:else}
                                                <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" onclick={() => openDoc(group.rootId, item.sourceBlockId || item.id)}>
                                                    <span>{t(i18n, "highlight.jumpBack")}</span>
                                                </button>
                                            {/if}
                                            <button type="button" class="glean-btn glean-btn--ghost glean-btn--xs" aria-busy={copyingId === item.id} disabled={Boolean(copyingId)} onclick={() => void copyQuote(item)}>
                                                <span>{t(i18n, "reader.copy")}</span>
                                            </button>
                                            <ActionPopover label={t(i18n, "library.moreActions")} compact>
                                                <button type="button" class="glean-btn glean-btn--ghost glean-highlights__edit-btn" onclick={() => { editingAnnotation = item; }}><span>{t(i18n, "highlight.editMemo")}</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => { tagPickerId = tagPickerId === item.id ? "" : item.id; replyingId = ""; }}><span>{t(i18n, "highlight.filterAnnotationTag")}</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => { replyingId = replyingId === item.id ? "" : item.id; replyDraft = ""; tagPickerId = ""; }}><span>{t(i18n, "highlight.addReply")}</span></button>
                                                {#if item.annotationKind === "siyuan-comment" && whaleStatus.installed}
                                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={(e) => openWhaleCommentEditor(facade.pluginInstance.app, item.commentBlockId || item.id, e.currentTarget as HTMLElement)}>🐋 {t(i18n, "highlight.whaleEdit")}</button>
                                                {/if}
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => quoteCard(item)}><span>{t(i18n, "quoteCard.action")}</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => openDoc(item.rootId)}>{t(i18n, "action.openDoc")}</button>
                                                {#if item.commentDocId}
                                                    <button type="button" class="glean-btn glean-btn--ghost" onclick={() => openDoc(item.commentDocId!, item.commentBlockId || item.id)}>{t(i18n, "highlight.jumpToComment")}</button>
                                                {/if}
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteBlockRef(item)}><span>{t(i18n, "action.copyBlockRef")}</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteCitation(item, "gbt")}><span>{t(i18n, "citation.copyGBT")}</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteCitation(item, "bibtex")}><span>BibTeX</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteCitation(item, "apa")}><span>APA</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" onclick={() => void copyQuoteCitation(item, "mla")}><span>MLA</span></button>
                                                {#if hasCardsInstalled}
                                                    <button type="button" class="glean-btn glean-btn--ghost" aria-busy={cardingKey === item.id} disabled={Boolean(cardingKey)} onclick={() => void pushToCards(item)}><span>{t(i18n, "quoteCard.pushToCards")}</span></button>
                                                {/if}
                                                {#if hasCommonInstalled}
                                                    <button type="button" class="glean-btn glean-btn--ghost" disabled={Boolean(savingCommonId)} aria-busy={savingCommonId === item.id} onclick={() => void saveToCommon(item)}><span>{t(i18n, "quoteCard.saveToCommon")}</span></button>
                                                {/if}
                                                <button type="button" class="glean-btn glean-btn--ghost" class:glean-ghost-btn={!hasCardsInstalled} aria-busy={cardingKey === item.id} disabled={Boolean(cardingKey)} onclick={() => void card(item)}><span>{t(i18n, "flashcard.make")}</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" class:glean-ghost-btn={!hasExamInstalled} disabled={exportBusy} onclick={() => void exam(item)}><span>{t(i18n, "reader.examMake")}</span></button>
                                                <button type="button" class="glean-btn glean-btn--ghost" disabled={Boolean(deletingId)} aria-busy={deletingId === item.id} data-keep-popover-open={confirmDeleteId !== item.id && !item.sourceMissing ? "true" : undefined} onclick={() => void handleDelete(item)}>{t(i18n, confirmDeleteId === item.id ? "highlight.deleteConfirm" : "highlight.deleteAnnotation")}</button>
                                            </ActionPopover>
                                        </div>
                                        <button
                                            type="button"
                                            class="glean-btn glean-btn--xs glean-highlights__pipeline-btn glean-gm-btn--accent"
                                            class:glean-highlights__pipeline-btn--enrolled={enrolledFlashcardIds.has(item.id)}
                                            class:glean-gm-btn--fresh={enrolledFlashcardIds.has(item.id)}
                                            disabled={batchCarding || Boolean(cardingPipelineId) || exportBusy || enrolledFlashcardIds.has(item.id)}
                                            onclick={() => void makeFlashcardFromHighlight(item)}
                                            title={enrolledFlashcardIds.has(item.id) ? t(i18n, "pipeline.cardCreatedBadge") : t(i18n, "pipeline.makeFlashcard")}
                                            aria-label={enrolledFlashcardIds.has(item.id) ? t(i18n, "pipeline.cardCreatedBadge") : t(i18n, "pipeline.makeFlashcard")}
                                        >
                                            <span>{enrolledFlashcardIds.has(item.id) ? t(i18n, "pipeline.cardCreatedBadge") : `+ ${t(i18n, "pipeline.makeFlashcard")}`}</span>
                                        </button>
                                    </div>
                                </article>
                            {/each}
                        </div>
                        {/if}
                    </div>
                {/each}
            </div>
        {/if}
    {/if}
    {#if scope === "current" && currentDocId && !loading && !loadError}
        <section class="glean-highlights__related" aria-labelledby={relatedTitleId} aria-busy={relatedLoading}>
            <div class="glean-sect" id={relatedTitleId}>✨ {t(i18n, "ai.relatedTitle")}</div>
            {#if relatedLoading}
                <AiThinkingCard
                    scenario="doc-judge"
                    title={t(i18n, "ai.relatedTitle")}
                    subtitle={t(i18n, "reader.relatedLoading")}
                    compact
                    signal={relatedAbort?.signal}
                    onCancel={cancelRelated}
                />
            {:else if relatedCancelled}
                <div class="glean-highlights__related-error" role="status">
                    <p>{t(i18n, "reader.relatedCancelled")}</p>
                    <button class="glean-btn glean-btn--ghost" disabled={relatedLoading} onclick={retryRelated}>{t(i18n, "reader.relatedRetry")}</button>
                </div>
            {:else if relatedReason === "ok" && related.length}
                {#each related as item (item.id)}<button class="glean-rel" onclick={() => openDoc(item.id)}><span class="glean-rel__t">{item.title}</span><svg class="glean-rel__go glean-icon glean-icon--xs" aria-hidden="true"><use href="#iconGleanArrowRight" /></svg></button>{/each}
                <div class="glean-highlights__meta">AI · {t(i18n, "ai.actionsPreview")}</div>
            {:else if relatedReason === "error"}
                <div class="glean-highlights__related-error" role="alert">
                    <p>{t(i18n, "reader.relatedFailed")}</p>
                    <button class="glean-btn glean-btn--ghost" disabled={relatedLoading} onclick={retryRelated}>{t(i18n, "reader.relatedRetry")}</button>
                </div>
            {:else if relatedReason === "embedding-disabled"}
                <p class="glean-highlights__related-state" role="status">{t(i18n, "reader.relatedEmbeddingDisabled")}</p>
            {:else if relatedReason === "disabled"}
                <p class="glean-highlights__related-state" role="status">{t(i18n, "reader.relatedDisabled")}</p>
            {:else}
                <div class="glean-highlights__related-empty" role="status">
                    <span class="glean-empty__art" aria-hidden="true"><svg><use href="#iconGleanWheat" /></svg></span>
                    <span>{t(i18n, "reader.relatedNoHits")}</span>
                </div>
            {/if}
        </section>
    {/if}

    {#if !facade.isMobile}
        <details class="glean-kbdhint-fold">
            <summary class="glean-kbdhint-fold__summary"><kbd>?</kbd> <span>{t(i18n, "reader.shortcuts")}</span></summary>
            <div class="glean-kbdhint" class:glean-kbdhint--active={Boolean(cursorId)}>
                <span class="glean-kbdhint__keys" aria-hidden="true">
                    <kbd>J</kbd><kbd>K</kbd> {t(i18n, "library.keyboardMove")}
                    <kbd>X</kbd> {t(i18n, "library.keyboardSelect")}
                    <kbd>Enter</kbd> {t(i18n, "library.keyboardView")}
                    <kbd>Y</kbd> {t(i18n, "action.copyBlockRef")}
                    <kbd>C</kbd> {selected.length > 0 ? t(i18n, "library.keyboardClearSelection") : t(i18n, "highlight.copyShare")}
                    <kbd>Shift+C</kbd> BibTeX
                    <kbd>B</kbd> {t(i18n, "roaming.button")}
                    <kbd>/</kbd> {t(i18n, "action.search")}
                    <kbd>Esc</kbd> {t(i18n, "library.keyboardExit")}
                </span>
            </div>
        </details>
        <span class="glean-sr-only" role="status" aria-live="polite">
            {cursorId ? t(i18n, "highlight.keyboardCursorSelected") : ""}
        </span>
    {/if}
    <AnnotationEditorDialog
        item={editingAnnotation}
        items={filtered}
        {i18n}
        app={facade.pluginInstance.app}
        whaleTags={whaleCustomTags}
        whaleInstalled={whaleStatus.installed}
        onSelectItem={(next) => { editingAnnotation = next; }}
        onClose={() => { editingAnnotation = null; }}
        onUpdated={(next) => {
            items = items.map((entry) => entry.id === next.id ? next : entry);
            if (next.annotationKind === "siyuan-comment") refreshWhaleDecorationsInProtyle(facade.pluginInstance.app, next.rootId);
            facade.notifyDataChanged();
        }}
        onDeleted={(id) => {
            items = items.filter((entry) => entry.id !== id);
            selected = selected.filter((sid) => sid !== id);
            facade.notifyDataChanged();
        }}
        onJumpToSource={(hl) => openDoc(hl.rootId, hl.sourceBlockId || hl.id)}
        onJumpToComment={(hl) => { if (hl.commentDocId) openDoc(hl.commentDocId, hl.commentBlockId || hl.id); }}
    />
</div>

<style>
    .glean-highlights {
        flex: 1 1 auto;
        box-sizing: border-box;
        min-height: 0;
        padding: 24px;
        gap: 20px;
        overflow-y: auto;
        font-size: 14px;
        line-height: 1.6;
    }
    .glean-highlights__related { display: grid; gap: var(--glean-space-2); min-width: 0; }
    .glean-highlights__related-state { margin: 0; color: var(--glean-ink-2); font-size: var(--glean-text-sm); overflow-wrap: anywhere; }
    .glean-highlights__related-empty { display: flex; align-items: center; gap: var(--glean-space-2); color: var(--glean-ink-2); font-size: var(--glean-text-sm); }
    .glean-highlights__related-empty .glean-empty__art { flex: 0 0 32px; width: 32px; height: 32px; }
    .glean-highlights__related-error { display: flex; flex-wrap: wrap; align-items: center; gap: var(--glean-space-2); padding: var(--glean-space-2); border: 1px solid var(--glean-danger); border-radius: var(--glean-radius-md); }
    .glean-highlights__related-error p { flex: 1 1 220px; margin: 0; color: var(--glean-danger); font-size: var(--glean-text-sm); overflow-wrap: anywhere; }

    .glean-highlights__head {
        gap: 16px;
        padding: 0;
        flex-wrap: wrap;
    }

    .glean-highlights__title {
        font-size: 20px;
        font-weight: 650;
        line-height: 1.35;
        letter-spacing: -0.015em;
    }

    .glean-highlights__subtitle {
        margin-top: 8px;
        font-size: 13px;
        line-height: 1.7;
    }

    .glean-highlights__tools--scope {
        box-sizing: border-box;
        min-width: 0;
        max-width: 100%;
        gap: 4px;
        padding: 4px;
        border: 1px solid var(--glean-border-soft);
        border-radius: 10px;
        background: var(--glean-inset-surface);
        box-shadow: none;
    }

    .glean-highlights__tools--scope button {
        min-height: 32px;
        padding: 5px 12px;
        border: 0;
        border-radius: 7px;
        background: transparent;
        font-size: 12px;
    }

    .glean-highlights__filters {
        gap: 12px;
        padding: 16px;
        border: 1px solid var(--glean-border-soft);
        border-radius: 12px;
        background: var(--glean-card-surface);
        box-shadow: var(--glean-shadow-card);
        align-items: end;
    }

    .glean-highlights__filters label {
        min-width: 0;
        gap: 6px;
        font-size: 12px;
        font-weight: 500;
    }

    .glean-highlights input[type="search"],
    .glean-highlights select,
    .glean-highlights button {
        min-height: 36px;
        border-radius: var(--glean-radius-pill);
        padding-inline: 12px;
        font-size: 13px;
        box-shadow: none;
    }

    .glean-highlights__filters select {
        min-width: 0;
        width: 100%;
        background: var(--glean-inset-surface);
    }

    .glean-highlights__tools--selection {
        padding: 8px 16px;
        border-radius: var(--glean-radius-pill);
        background: var(--glean-primary-soft);
        box-shadow: none;
    }

    .glean-highlights__selection-count {
        background: transparent;
        font-size: 13px;
    }

    .glean-highlights__items {
        gap: 16px;
    }

    .glean-highlights__item,
    .glean-highlights__preview,
    .glean-highlights__loading-card {
        padding: 20px;
        border: 1px solid var(--glean-border-soft);
        border-radius: 16px;
        background: var(--glean-card-surface);
        box-shadow: none;
    }

    .glean-highlights__item {
        display: flex;
        flex-direction: column;
        height: 100%;
        box-sizing: border-box;
        transition: border-color 160ms var(--glean-ease-out), background-color 160ms var(--glean-ease-out);
    }

    .glean-highlights .glean-highlights__item:hover {
        border-color: color-mix(in srgb, var(--glean-accent-b) 36%, var(--glean-border-soft));
        box-shadow: var(--glean-shadow-card-hover);
        transform: translateY(-1px);
    }

    .glean-highlights__item::before,
    .glean-highlights__preview::before {
        display: none;
    }

    .glean-highlights__item--checked {
        background: var(--glean-selection-surface);
    }

    .glean-highlights__item-head {
        margin-bottom: 10px;
        padding-left: 0;
        font-size: 12px;
    }

    .glean-highlights__quote {
        padding: 10px 12px;
        border-radius: var(--glean-radius-md, 12px);
        background: color-mix(in srgb, var(--glean-inset-surface) 75%, transparent);
        border: 1px solid color-mix(in srgb, var(--glean-border-soft) 75%, transparent);
    }

    .glean-highlights__quote span {
        padding: 0;
        font-size: 14px;
        font-weight: 450;
        line-height: 1.75;
    }

    .glean-highlights__quote input {
        margin: 3px 0;
    }

    .glean-highlights__meta {
        margin: 10px 0 0 0;
        font-size: 12px;
        line-height: 1.65;
    }

    .glean-highlights__tools--card {
        margin-top: auto;
        padding-top: 12px;
        gap: 6px;
        justify-content: flex-start;
    }

    .glean-highlights__edit-btn {
        background: var(--glean-primary-soft) !important;
        color: var(--glean-color-action) !important;
        font-weight: 600;
    }

    .glean-highlights__item > .glean-highlights__tools--card {
        margin-top: auto;
    }

    .glean-highlights__preview h3 {
        font-size: 16px;
        line-height: 1.5;
    }

    .glean-highlights__empty {
        min-height: 280px;
        gap: 12px;
    }

    .glean-highlights__empty .glean-empty__title {
        font-size: 19px;
        line-height: 1.5;
    }

    .glean-highlights__empty .glean-empty__hint {
        max-width: 42ch;
        font-size: 13px;
        line-height: 1.8;
    }

    .glean-highlights__status,
    .glean-highlights__error {
        padding: 12px 16px;
        font-size: 13px;
        box-shadow: none;
    }

    @container glean-workbench (min-width: 760px) {
        .glean-highlights__items {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
            align-items: stretch;
        }

        .glean-highlights__empty {
            width: min(100%, 720px);
            align-self: center;
        }
    }

    @container glean-workbench (max-width: 560px) {
        .glean-highlights {
            padding: 16px;
            gap: 16px;
        }

        .glean-highlights__title {
            font-size: 20px;
        }

        .glean-highlights__tools--scope {
            width: 100%;
        }

        .glean-highlights__tools--scope button {
            flex: 1 1 auto;
        }

        .glean-highlights__filters {
            padding: 16px;
            gap: 12px;
        }

        .glean-highlights__item,
        .glean-highlights__preview {
            padding: 16px;
        }

        .glean-highlights input[type="search"],
        .glean-highlights select,
        .glean-highlights button {
            min-height: 44px;
        }

        .glean-highlights__tools--card {
            justify-content: flex-start;
            flex-wrap: wrap;
        }

        .glean-highlights__error {
            flex-wrap: wrap;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .glean-highlights__item {
            transition: none;
        }
    }

    .glean-highlights__article-groups {
        display: grid;
        gap: var(--glean-space-3);
        min-width: 0;
    }

    .glean-highlights__article-group {
        border: 1px solid var(--glean-border-soft);
        border-radius: var(--glean-radius-lg);
        background: var(--glean-card-surface);
        padding: var(--glean-space-3) var(--glean-space-4);
        box-shadow: var(--glean-shadow-card);
    }

    .glean-highlights__article-header {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--glean-space-2);
        font-weight: 600;
        font-size: var(--glean-text-md);
        padding-bottom: var(--glean-space-2);
    }

    .glean-highlights__article-toggle {
        display: inline-flex;
        align-items: center;
        gap: var(--glean-space-2);
        min-width: 0;
        padding: 0;
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }

    .glean-highlights__article-title {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .glean-highlights__article-site {
        color: var(--glean-ink-2);
        font-size: var(--glean-text-xs);
        font-weight: 400;
    }

    .glean-highlights__article-actions {
        margin-left: auto;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--glean-space-1-5);
    }

    .glean-highlights__items--grouped {
        margin-top: var(--glean-space-3);
        padding-top: var(--glean-space-3);
        border-top: 1px dashed var(--glean-border-soft);
    }

    @media (max-width: 640px) {
        .glean-highlights {
            padding: 12px;
            gap: 12px;
        }

        .glean-highlights__title {
            font-size: 20px;
        }

        .glean-highlights__item,
        .glean-highlights__preview {
            padding: 14px;
        }
    }
</style>
