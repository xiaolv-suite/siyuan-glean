import {
    createBridgeCallerProofSession,
    type BridgeCallerProof,
    type BridgeCallerProofSession,
} from "../libs/ecosystem-bridge-kit";

let gleanCallerProofSession: BridgeCallerProofSession | null = null;
let gleanCallerProofPlugin: unknown;

export function initGleanBridgeCallerProof(plugin: unknown): BridgeCallerProof | undefined {
    if (!gleanCallerProofSession || gleanCallerProofPlugin !== plugin) {
        gleanCallerProofSession?.dispose();
        gleanCallerProofPlugin = plugin;
        gleanCallerProofSession = createBridgeCallerProofSession(plugin, { source: "glean" });
    }
    return gleanCallerProofSession.ensureBound();
}

export function clearGleanBridgeCallerProof(plugin: unknown): void {
    if (!gleanCallerProofSession) return;
    if (plugin === undefined || plugin === gleanCallerProofPlugin) {
        gleanCallerProofSession.dispose();
        gleanCallerProofSession = null;
        gleanCallerProofPlugin = undefined;
    }
}

export function getGleanBridgeCallerProof(): BridgeCallerProof | undefined {
    return gleanCallerProofSession?.getProof();
}
