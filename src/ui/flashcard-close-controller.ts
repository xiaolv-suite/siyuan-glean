export interface FlashcardCloseState {
    busy: boolean;
    confirming: boolean;
    closeConfirmOpen: boolean;
    isDirty: boolean;
    saveState: string;
    hasValidation: boolean;
}

export interface FlashcardCloseActions {
    getState: () => FlashcardCloseState;
    openDirtyBar: () => void;
    closeDirtyBar: () => void;
    close: () => void;
    save: (closeAfter: boolean) => Promise<void>;
}

export function decideFlashcardCloseGuard(state: Pick<FlashcardCloseState, "busy" | "confirming" | "closeConfirmOpen" | "isDirty">): {allow: boolean; openDirtyBar: boolean} {
    if (state.busy || state.confirming || state.closeConfirmOpen) return {allow: false, openDirtyBar: false};
    if (state.isDirty) return {allow: false, openDirtyBar: true};
    return {allow: true, openDirtyBar: false};
}

export function decideFlashcardCloseRequest(state: Pick<FlashcardCloseState, "busy" | "closeConfirmOpen" | "isDirty">): "ignore" | "close-dirty-bar" | "open-dirty-close-bar" | "close" {
    if (state.busy) return "ignore";
    if (state.closeConfirmOpen) return "close-dirty-bar";
    if (state.isDirty) return "open-dirty-close-bar";
    return "close";
}

export function decideFlashcardSaveAndClose(state: Pick<FlashcardCloseState, "busy" | "saveState" | "hasValidation">): "ignore" | "blocked-validation" | "save" {
    if (state.busy) return "ignore";
    if (state.saveState === "ready" && state.hasValidation) return "blocked-validation";
    return "save";
}

export function createFlashcardCloseController(actions: FlashcardCloseActions) {
    return {
        guard(): boolean {
            const decision = decideFlashcardCloseGuard(actions.getState());
            if (decision.openDirtyBar) actions.openDirtyBar();
            return decision.allow;
        },
        requestClose(): void {
            const decision = decideFlashcardCloseRequest(actions.getState());
            if (decision === "open-dirty-close-bar") actions.openDirtyBar();
            else if (decision === "close-dirty-bar") actions.closeDirtyBar();
            else if (decision === "close") actions.close();
        },
        keepEditing(): void {
            actions.closeDirtyBar();
        },
        discardAndClose(): void {
            actions.closeDirtyBar();
            actions.close();
        },
        async saveAndClose(): Promise<void> {
            const decision = decideFlashcardSaveAndClose(actions.getState());
            if (decision === "ignore") return;
            if (decision === "blocked-validation") {
                actions.closeDirtyBar();
                return;
            }
            actions.closeDirtyBar();
            await actions.save(true);
        },
    };
}
