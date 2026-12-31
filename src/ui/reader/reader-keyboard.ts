import { isImeComposing } from "../../libs/core/lv-ime";
import { readerShortcut } from "../../domain/reader-shortcuts";
import { isFindShortcut } from "../../domain/reader-search";
import { excerptFromSelection } from "../../services/excerpt-service";

export interface ReaderKeyContext {
    mode: "read" | "edit";
    excerpt: { text: string; blockId: string } | null;
    docId: string | null;
    context: { id: string; status: string } | null;
    statusBusy: boolean;
    searchOpen: boolean;
    shortcutHelp: boolean;
    moreToolsOpen: boolean;
    appearanceOpen: boolean;
    marginNotesOpen: boolean;
    aiResult: unknown;
    questionResult: unknown;
    ghostreaderOpen: boolean;
    ghostreaderResult: unknown;
    ghostreaderSnapshot: unknown;
    memoInputOpen: boolean;
    immersive: boolean;
    protyleHost: HTMLDivElement | null;
    readerRoot: HTMLDivElement | null;
    zenMode: boolean;
    notify: (key: string, timeout: number) => void;
    excerptBusy: boolean;
    docHighlights: readonly unknown[];
    openSource: () => void;
    toggleZenMode: () => void;
    exitZenMode: () => void;
    setMode: (mode: "read" | "edit") => void;
    incrementalExtractToCards: () => Promise<void>;
    cycleTheme: () => void;
    extractToHorizonTask: () => Promise<void>;
    roamNext: () => Promise<void>;
    toggleFavorite: () => Promise<void>;
    copyCitation: (format: "gbt" | "bibtex") => Promise<void>;
    quoteCardFromExcerpt: () => void;
    quoteCardFromHighlight: (highlight: any) => void;
    takeSnapshot: () => Promise<void>;
    toggleFoldReader: () => void;
    closeReaderSearch: () => void;
    cancelGhostreader: () => void;
    exitImmersive: () => Promise<void> | void;
    enterImmersive: () => void;
    copyArticleBlockRef: () => Promise<void>;
    writeStatus: (status: any) => Promise<void>;
    jumpToNextHighlight: () => void;
    jumpToPrevHighlight: () => void;
    quoteExcerpt: () => Promise<void>;
    revealReaderToolbar: (ms?: number) => void;
}

/** ReaderTab 全局键盘分发（F11/Alt 组合键/阅读快捷键），状态读写全部经上下文代理。 */
export function handleReaderKey(event: KeyboardEvent, ctx: ReaderKeyContext): void {
    if (isImeComposing(event)) return;
    const modalOpen = Array.from(document.querySelectorAll<HTMLElement>('.b3-dialog, .b3-menu, [role="menu"], [role="dialog"], [aria-modal="true"]'))
        .some((element) => element.getClientRects().length > 0);
    if (event.key === "F11") {
        event.preventDefault();
        event.stopPropagation();
        ctx.toggleZenMode();
        return;
    }
    if (event.key === "Escape" && ctx.zenMode) {
        event.preventDefault();
        event.stopPropagation();
        ctx.exitZenMode();
        return;
    }
    if (event.altKey && (event.repeat || modalOpen)) return;
    if (event.altKey && (event.key === "e" || event.key === "E")) {
        event.preventDefault();
        event.stopPropagation();
        ctx.setMode(ctx.mode === "read" ? "edit" : "read");
        return;
    }
    if (event.altKey && (event.key === "x" || event.key === "X")) {
        if (ctx.excerpt?.text) {
            event.preventDefault();
            event.stopPropagation();
            void ctx.incrementalExtractToCards();
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        ctx.notify("flashcard.noSelection", 2500);
        return;
    }
    if (event.altKey && (event.key === "p" || event.key === "P")) {
        event.preventDefault();
        event.stopPropagation();
        ctx.cycleTheme();
        return;
    }
    if (event.altKey && (event.key === "t" || event.key === "T")) {
        if (ctx.excerpt?.text) {
            event.preventDefault();
            event.stopPropagation();
            void ctx.extractToHorizonTask();
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        ctx.notify("reader.excerptHint", 2500);
        return;
    }
    if (event.altKey && (event.key === "r" || event.key === "R" || event.key === "b" || event.key === "B")) {
        event.preventDefault();
        event.stopPropagation();
        void ctx.roamNext();
        return;
    }
    if (event.altKey && (event.key === "m" || event.key === "M")) {
        event.preventDefault();
        event.stopPropagation();
        ctx.marginNotesOpen = !ctx.marginNotesOpen;
        return;
    }
    if (event.altKey && (event.key === "f" || event.key === "F")) {
        event.preventDefault();
        event.stopPropagation();
        void ctx.toggleFavorite();
        return;
    }
    if (event.altKey && (event.key === "c" || event.key === "C")) {
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey) {
            void ctx.copyCitation("bibtex");
        } else {
            void ctx.copyCitation("gbt");
        }
        return;
    }
    if (event.altKey && (event.key === "q" || event.key === "Q")) {
        event.preventDefault();
        event.stopPropagation();
        if (ctx.excerpt?.text) {
            ctx.quoteCardFromExcerpt();
        } else if (ctx.docHighlights.length > 0) {
            ctx.quoteCardFromHighlight(ctx.docHighlights[0]);
        }
        return;
    }
    if (event.altKey && (event.key === "s" || event.key === "S")) {
        event.preventDefault();
        event.stopPropagation();
        void ctx.takeSnapshot();
        return;
    }
    if (event.altKey && (event.key === "z" || event.key === "Z")) {
        event.preventDefault();
        event.stopPropagation();
        ctx.toggleFoldReader();
        return;
    }
    const root = ctx.readerRoot;
    const target = event.target instanceof Element ? event.target : null;
    const active = document.activeElement;
    const blockedTarget = target?.closest('input, textarea, select, button, a, [role="textbox"], [role="combobox"], [role="menu"], [role="menuitem"], [role="dialog"], [contenteditable]:not([contenteditable="false"])');
    if (event.key === "Escape") {
        if (ctx.searchOpen) {
            event.preventDefault();
            event.stopPropagation();
            ctx.closeReaderSearch();
            return;
        }
        if (ctx.shortcutHelp) {
            event.preventDefault();
            event.stopPropagation();
            ctx.shortcutHelp = false;
            return;
        }
        if (ctx.moreToolsOpen || ctx.appearanceOpen) {
            event.preventDefault();
            event.stopPropagation();
            ctx.moreToolsOpen = false;
            ctx.appearanceOpen = false;
            return;
        }
        if (ctx.aiResult || ctx.questionResult) {
            event.preventDefault();
            event.stopPropagation();
            ctx.aiResult = null;
            ctx.questionResult = null;
            return;
        }
        if (ctx.ghostreaderOpen || ctx.ghostreaderResult) {
            event.preventDefault();
            event.stopPropagation();
            ctx.cancelGhostreader();
            ctx.ghostreaderOpen = false;
            ctx.ghostreaderSnapshot = null;
            return;
        }
        if (ctx.excerpt || ctx.memoInputOpen) {
            event.preventDefault();
            event.stopPropagation();
            ctx.excerpt = null;
            ctx.memoInputOpen = false;
            return;
        }
        if (ctx.immersive) {
            event.preventDefault();
            event.stopPropagation();
            void ctx.exitImmersive();
            return;
        }
        return;
    }
    if (isFindShortcut(event) || (event.key === "/" && ctx.mode === "read" && !blockedTarget && !modalOpen && !event.ctrlKey && !event.altKey && !event.metaKey)) {
        event.preventDefault();
        event.stopPropagation();
        ctx.searchOpen = true;
        return;
    }
    if ((event.key === " " || event.key === "Spacebar") && ctx.mode === "read" && !blockedTarget && !modalOpen && !event.ctrlKey && !event.altKey && !event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        ctx.revealReaderToolbar(600);
        const scroller = Array.from(ctx.protyleHost?.querySelectorAll<HTMLElement>(".protyle-content, .protyle-preview, .protyle-wysiwyg") ?? [])
            .find((element) => element.clientHeight > 0 && element.scrollHeight > element.clientHeight + 1) ?? ctx.protyleHost;
        scroller?.scrollBy({ top: (event.shiftKey ? -1 : 1) * Math.max(200, (scroller.clientHeight || 600) * 0.8), behavior: (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) ? "auto" : "smooth" });
        return;
    }
    const action = readerShortcut({
        key: event.key, mode: ctx.mode, focused: Boolean(root && active && root.contains(active) && root.getClientRects().length),
        blocked: Boolean(blockedTarget || modalOpen), defaultPrevented: event.defaultPrevented,
        isComposing: event.isComposing, keyCode: event.keyCode, ctrlKey: event.ctrlKey,
        altKey: event.altKey, metaKey: event.metaKey, shiftKey: event.shiftKey, repeat: event.repeat,
    });
    if (!action || !ctx.docId) return;
    if (action === "openSource") {
        event.preventDefault();
        event.stopPropagation();
        ctx.openSource();
        return;
    }
    if (action === "toggleImmersive") {
        event.preventDefault();
        event.stopPropagation();
        if (ctx.immersive) ctx.exitImmersive();
        else ctx.enterImmersive();
        return;
    }
    if (action === "copyBlockRef") {
        event.preventDefault();
        event.stopPropagation();
        void ctx.copyArticleBlockRef();
        return;
    }
    if (action === "later") {
        if (!ctx.context || ctx.context.id !== ctx.docId || ctx.statusBusy || ctx.context.status === "later") return;
        event.preventDefault();
        event.stopPropagation();
        void ctx.writeStatus("later");
        return;
    }
    if (action === "reference") {
        if (!ctx.context || ctx.context.id !== ctx.docId || ctx.statusBusy || ctx.context.status === "reference") return;
        event.preventDefault();
        event.stopPropagation();
        void ctx.writeStatus("reference");
        return;
    }
    if (action === "done" && (!ctx.context || ctx.context.id !== ctx.docId || ctx.statusBusy || ctx.context.status === "done")) return;
    if (action === "excerpt") {
        ctx.excerpt = excerptFromSelection(ctx.protyleHost, window.getSelection(), ctx.docId);
        if (!ctx.excerpt?.text || !ctx.docId || ctx.excerptBusy) return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (action === "nextHighlight") {
        ctx.jumpToNextHighlight();
        return;
    }
    if (action === "prevHighlight") {
        ctx.jumpToPrevHighlight();
        return;
    }
    if (action === "scrollDown" || action === "scrollUp") {
        ctx.revealReaderToolbar(600);
        const scroller = Array.from(ctx.protyleHost?.querySelectorAll<HTMLElement>(".protyle-content, .protyle-preview") ?? [])
            .find((element) => element.clientHeight > 0 && element.scrollHeight > element.clientHeight + 1) ?? ctx.protyleHost;
        scroller?.scrollBy({ top: (action === "scrollDown" ? 1 : -1) * Math.max(80, (scroller.clientHeight || 500) / 4), behavior: "auto" });
    } else if (action === "edit") ctx.setMode("edit");
    else if (action === "done") void ctx.writeStatus("done");
    else if (action === "excerpt") void ctx.quoteExcerpt();
    else ctx.shortcutHelp = !ctx.shortcutHelp;
}
