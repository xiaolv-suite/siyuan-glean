import { t } from "../../libs/i18n";
import { formatAPA, formatBibTeX, formatGBT7714, formatMLA, type CitationItem } from "../../domain/citation";
import { exportSelectedClipsCsv } from "../../services/library-export-service";
import { localDateStamp } from "../../domain/ui-prefs";

export interface DockBatchCopyContext {
    getFacade: () => any;
    getI18n: () => Parameters<typeof t>[0];
    notify: (key: string, params: Record<string, string | number> | undefined, timeout: number) => void;
    getIndex: () => { clips: Record<string, any>; candidates: Record<string, any> };
    getSelection: () => ReadonlySet<string>;
    isBusy: () => boolean;
    setBusy: (busy: boolean) => void;
    reload: () => Promise<void>;
}

/** DockPanel 批量复制/导出：把选中条目渲染为块引用、引文与 CSV（不触碰选择集）。 */
export function createDockBatchCopy(ctx: DockBatchCopyContext) {
    function citationItem(id: string): CitationItem {
        const clip = ctx.getIndex().clips[id] || ctx.getIndex().candidates[id];
        return {
            id,
            title: clip?.title || t(ctx.getI18n(), "panel.untitled"),
            author: clip?.author,
            site: clip?.site,
            url: clip?.url,
            time: clip?.time,
        };
    }

    async function copyWith(
        ids: string[],
        render: (id: string, index: number) => string,
        separator: string,
        successKey: string,
    ): Promise<void> {
        try {
            const lines = ids.map((id, index) => render(id, index));
            await navigator.clipboard.writeText(lines.join(separator));
            ctx.notify(successKey, { n: ids.length }, 2500);
        } catch {
            ctx.notify("msg.actionFailed", undefined, 2000);
        }
    }

    async function batchCopyBlockRefs(): Promise<void> {
        const selection = ctx.getSelection();
        if (selection.size === 0) return;
        const ids = Array.from(selection);
        return copyWith(ids, (id) => {
            const entry = ctx.getIndex().clips[id] || ctx.getIndex().candidates[id];
            const title = entry?.title || t(ctx.getI18n(), "panel.untitled");
            return `- ((${id} '${title}'))`;
        }, "\n", "library.batchBlockRefsCopied");
    }

    async function batchCopyCitations(): Promise<void> {
        const selection = ctx.getSelection();
        if (selection.size === 0) return;
        const ids = Array.from(selection);
        return copyWith(ids, (id, index) => `[${index + 1}] ${formatGBT7714(citationItem(id))}`, "\n", "library.batchCitationsCopied");
    }

    async function batchCopyBibTeX(): Promise<void> {
        const selection = ctx.getSelection();
        if (selection.size === 0) return;
        const ids = Array.from(selection);
        return copyWith(ids, (id) => formatBibTeX(citationItem(id)), "\n\n", "library.batchBibtexCopied");
    }

    async function batchCopyAPA(): Promise<void> {
        const selection = ctx.getSelection();
        if (selection.size === 0) return;
        const ids = Array.from(selection);
        return copyWith(ids, (id, index) => `[${index + 1}] ${formatAPA(citationItem(id))}`, "\n", "library.batchApaCopied");
    }

    async function batchCopyMLA(): Promise<void> {
        const selection = ctx.getSelection();
        if (selection.size === 0) return;
        const ids = Array.from(selection);
        return copyWith(ids, (id, index) => `[${index + 1}] ${formatMLA(citationItem(id))}`, "\n", "library.batchMlaCopied");
    }

    async function batchCopySummaryList(): Promise<void> {
        const selection = ctx.getSelection();
        if (selection.size === 0) return;
        const ids = Array.from(selection);
        const lines = ids.map((id) => {
            const clip = ctx.getIndex().clips[id] || ctx.getIndex().candidates[id];
            const title = clip?.title || t(ctx.getI18n(), "panel.untitled");
            const parts = [`- **[${title}](siyuan://blocks/${id})**`];
            if (clip?.author) parts.push(t(ctx.getI18n(), "library.summaryAuthor", { author: clip.author }));
            if (clip?.site) parts.push(t(ctx.getI18n(), "library.summarySite", { site: clip.site }));
            if (clip?.minutes) parts.push(`*⏱️ ${clip.minutes}m*`);
            if (clip?.tags?.length) parts.push(`#${clip.tags.join(" #")}`);
            let line = parts.join(" · ");
            if (clip?.summary) line += `\n  > ${clip.summary.trim()}`;
            return line;
        });
        try {
            await navigator.clipboard.writeText(lines.join("\n\n"));
            ctx.notify("library.batchSummaryListCopied", { n: ids.length }, 2500);
        } catch {
            ctx.notify("msg.actionFailed", undefined, 2000);
        }
    }

    async function batchExportCsv(): Promise<void> {
        if (ctx.isBusy() || ctx.getSelection().size === 0) return;
        ctx.setBusy(true);
        const ids = Array.from(ctx.getSelection());
        try {
            const facade = ctx.getFacade();
            const csvContent = await exportSelectedClipsCsv(facade.pluginInstance, facade.settings, ids);
            const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `glean-selected-${localDateStamp()}.csv`;
            document.body.append(a);
            a.click();
            a.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            ctx.notify("library.batchExportedCsv", { n: ids.length }, 2500);
        } catch {
            ctx.notify("msg.actionFailed", undefined, 3000);
        } finally {
            ctx.setBusy(false);
        }
    }

    return {
        batchCopyBlockRefs,
        batchCopyCitations,
        batchCopyBibTeX,
        batchCopyAPA,
        batchCopyMLA,
        batchCopySummaryList,
        batchExportCsv,
    };
}
