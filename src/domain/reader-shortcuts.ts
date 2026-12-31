import { isImeComposing } from "../libs/core/lv-ime";
export type ReaderShortcut = "scrollDown" | "scrollUp" | "edit" | "done" | "later" | "reference" | "openSource" | "excerpt" | "help" | "nextHighlight" | "prevHighlight" | "toggleImmersive" | "copyBlockRef";

export interface ReaderKeyInput {
    key: string;
    mode: "read" | "edit";
    focused: boolean;
    blocked: boolean;
    defaultPrevented?: boolean;
    isComposing?: boolean;
    keyCode?: number;
    ctrlKey?: boolean;
    altKey?: boolean;
    metaKey?: boolean;
    shiftKey?: boolean;
    repeat?: boolean;
}

export function readerShortcut(input: ReaderKeyInput): ReaderShortcut | null {
    if (input.mode !== "read" || !input.focused || input.blocked || input.defaultPrevented
        || isImeComposing(input) || input.ctrlKey || input.altKey || input.metaKey) return null;
    if (input.shiftKey && input.key !== "?" && input.key !== "H" && input.key !== "F") return null;
    const shortcut: ReaderShortcut | null = input.key === "j" ? "scrollDown"
        : input.key === "k" ? "scrollUp"
        : input.key === "e" ? "edit"
        : input.key === "m" ? "done"
        : (input.key === "a" || input.key === "l") ? "later"
        : input.key === "b" ? "reference"
        : input.key === "o" ? "openSource"
        : input.key === "x" ? "excerpt"
        : input.key === "h" ? "nextHighlight"
        : input.key === "H" ? "prevHighlight"
        : input.key === "F" ? "toggleImmersive"
        : input.key === "y" ? "copyBlockRef"
        : input.key === "?" ? "help" : null;
    if (input.repeat && shortcut !== "scrollDown" && shortcut !== "scrollUp") return null;
    return shortcut;
}
