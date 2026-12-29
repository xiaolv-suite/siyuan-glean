import { chunkSpeechText, clampSpeechRate, resumeSpeechChunkIndex, speechLanguage } from "../../domain/speech";
import { saveUiPrefs } from "../../services/prefs";
import { isInWysiwygEditor, showDetachedPulseOverlay } from "../../libs/read-point-observer";

export type ReaderSpeechState = "idle" | "playing" | "paused";
export type ReaderSpeechScope = "full" | "selection";

export interface ReaderSpeechContext {
    getMode: () => "read" | "edit";
    getProtyleHost: () => HTMLDivElement | null;
    notify: (key: string, timeout: number) => void;
    getExcerptText: () => string;
    isSupported: () => boolean;
    getPluginInstance: () => unknown;
    getState: () => ReaderSpeechState;
    setState: (value: ReaderSpeechState) => void;
    getScope: () => ReaderSpeechScope | null;
    setScope: (value: ReaderSpeechScope | null) => void;
    getRate: () => number;
    setRate: (value: number) => void;
    setRateTouched: () => void;
    getChunks: () => string[];
    setChunks: (value: string[]) => void;
    getChunkIndex: () => number;
    setChunkIndex: (value: number) => void;
}

/** ReaderTab TTS 控制器：朗读分段、段落高亮脉冲与速率持久化。 */
export function createReaderSpeechController(ctx: ReaderSpeechContext) {
    let generation = 0;
    let activeTtsEl: HTMLElement | null = null;
    let clearActiveTtsOverlay: (() => void) | null = null;

    function clearTtsHighlight(): void {
        if (clearActiveTtsOverlay) {
            clearActiveTtsOverlay();
            clearActiveTtsOverlay = null;
        }
        if (activeTtsEl) {
            activeTtsEl.classList.remove("glean-tts-reading-pulse");
            activeTtsEl = null;
        }
    }

    function highlightTtsChunk(chunk: string): void {
        const protyleHost = ctx.getProtyleHost();
        if (!protyleHost || !chunk.trim()) return;
        clearTtsHighlight();
        const snippet = chunk.trim().slice(0, 30);
        const mode = ctx.getMode();
        const candidates = mode === "read"
            ? Array.from(protyleHost.querySelectorAll<HTMLElement>(".protyle-preview:not(.fn__none) .b3-typography [id], .protyle-preview:not(.fn__none) [data-node-id]"))
            : Array.from(protyleHost.querySelectorAll<HTMLElement>(".protyle-wysiwyg:not(.fn__none) [data-node-id]"));
        const blocks = candidates.length > 0
            ? candidates
            : Array.from(protyleHost.querySelectorAll<HTMLElement>("[data-node-id]"));
        for (const el of blocks) {
            if (el.textContent && el.textContent.includes(snippet)) {
                el.scrollIntoView({ behavior: (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) ? "auto" : "smooth", block: "nearest" });
                if (isInWysiwygEditor(el)) {
                    clearActiveTtsOverlay = showDetachedPulseOverlay(el, 0, "glean-tts-reading-pulse");
                } else {
                    el.classList.add("glean-tts-reading-pulse");
                    activeTtsEl = el;
                }
                break;
            }
        }
    }

    function speechSynthesis(): SpeechSynthesis | null {
        return ctx.isSupported() ? window.speechSynthesis : null;
    }

    function stopSpeech(): void {
        generation += 1;
        speechSynthesis()?.cancel();
        clearTtsHighlight();
        ctx.setState("idle");
    }

    function isVisibleProtylePane(el: HTMLElement | null | undefined): el is HTMLElement {
        if (!el) return false;
        if (el.classList.contains("fn__none") || el.closest(".fn__none")) return false;
        return el.clientHeight > 0 || el.getClientRects().length > 0;
    }

    function resolveActiveScrollContainer(host: HTMLElement | null | undefined, currentMode: "read" | "edit"): HTMLElement | null {
        if (!host) return null;
        const selectors = currentMode === "read"
            ? [".protyle-preview:not(.fn__none)", ".protyle-content:not(.fn__none)", ".protyle-wysiwyg:not(.fn__none)"]
            : [".protyle-content:not(.fn__none)", ".protyle-wysiwyg:not(.fn__none)", ".protyle-preview:not(.fn__none)"];
        let fallbackVisible: HTMLElement | null = null;
        for (const selector of selectors) {
            for (const el of Array.from(host.querySelectorAll<HTMLElement>(selector))) {
                if (!isVisibleProtylePane(el)) continue;
                if (el.scrollHeight > el.clientHeight + 1) return el;
                if (!fallbackVisible) fallbackVisible = el;
            }
        }
        return fallbackVisible;
    }

    function speechBodyText(): string {
        const protyleHost = ctx.getProtyleHost();
        const preview = Array.from(protyleHost?.querySelectorAll<HTMLElement>(".protyle-preview:not(.fn__none) .b3-typography, .protyle-preview:not(.fn__none)") ?? [])
            .find((el) => isVisibleProtylePane(el));
        const wysiwyg = Array.from(protyleHost?.querySelectorAll<HTMLElement>(".protyle-wysiwyg:not(.fn__none)") ?? [])
            .find((el) => isVisibleProtylePane(el));
        const root = (ctx.getMode() === "read" ? (preview ?? wysiwyg) : (wysiwyg ?? preview))
            ?? protyleHost?.querySelector<HTMLElement>(".protyle-preview, .protyle-wysiwyg")
            ?? protyleHost;
        return root?.innerText ?? "";
    }

    function speakCurrent(currentGeneration: number): void {
        if (currentGeneration !== generation || ctx.getState() !== "playing") return;
        const api = speechSynthesis();
        const chunks = ctx.getChunks();
        const chunk = chunks[ctx.getChunkIndex()];
        if (!api || !chunk) {
            ctx.setState("idle");
            clearTtsHighlight();
            return;
        }

        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.lang = speechLanguage(chunk);
        utterance.rate = ctx.getRate();
        utterance.onend = () => {
            if (currentGeneration !== generation || ctx.getState() !== "playing") return;
            const nextIndex = ctx.getChunkIndex() + 1;
            ctx.setChunkIndex(nextIndex);
            if (nextIndex >= ctx.getChunks().length) {
                ctx.setState("idle");
                clearTtsHighlight();
                return;
            }
            speakCurrent(currentGeneration);
        };
        utterance.onerror = (event) => {
            clearTtsHighlight();
            if (currentGeneration !== generation || event.error === "canceled" || event.error === "interrupted") return;
            ctx.setState("idle");
            ctx.notify("reader.speechFailed", 3000);
        };
        highlightTtsChunk(chunk);
        api.speak(utterance);
    }

    function startSpeech(scope: ReaderSpeechScope, continueCurrent = false): void {
        const api = speechSynthesis();
        if (!api) return;
        if (!continueCurrent) {
            const text = scope === "selection" ? ctx.getExcerptText() : speechBodyText();
            ctx.setChunks(chunkSpeechText(text));
            ctx.setChunkIndex(0);
            ctx.setScope(scope);
        } else {
            ctx.setChunkIndex(resumeSpeechChunkIndex(ctx.getChunks(), ctx.getChunkIndex()));
        }
        if (ctx.getChunkIndex() >= ctx.getChunks().length) {
            ctx.notify("reader.speechNoText", 2500);
            return;
        }
        api.cancel();
        generation += 1;
        ctx.setState("playing");
        speakCurrent(generation);
    }

    function toggleSpeechPause(): void {
        const api = speechSynthesis();
        if (!api) return;
        if (ctx.getState() === "playing") {
            api.pause();
            ctx.setState("paused");
        } else if (ctx.getState() === "paused") {
            api.resume();
            ctx.setState("playing");
        }
    }

    function setSpeechRate(value: number): void {
        ctx.setRateTouched();
        const next = clampSpeechRate(value);
        if (next === ctx.getRate()) return;
        ctx.setRate(next);
        void saveUiPrefs(ctx.getPluginInstance() as any, { speechRate: next }).catch(() => undefined);
        if (ctx.getState() !== "playing" && ctx.getState() !== "paused") return;
        const api = speechSynthesis();
        if (!api) return;
        const resumePaused = ctx.getState() === "paused";
        api.cancel();
        generation += 1;
        ctx.setState("playing");
        const current = generation;
        window.setTimeout(() => {
            speakCurrent(current);
            if (resumePaused && current === generation) {
                api.pause();
                ctx.setState("paused");
            }
        }, 0);
    }

    return {
        highlightTtsChunk,
        clearTtsHighlight,
        stopSpeech,
        isVisibleProtylePane,
        resolveActiveScrollContainer,
        speechBodyText,
        speakCurrent,
        startSpeech,
        toggleSpeechPause,
        setSpeechRate,
    };
}
