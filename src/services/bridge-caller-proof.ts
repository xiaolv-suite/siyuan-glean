import {
    bindTrustedBridgeCaller,
    unbindTrustedBridgeCaller,
    type BridgeCallerProof,
} from "../libs/ecosystem-bridge-kit";

let gleanCallerProof: BridgeCallerProof | undefined;

export function initGleanBridgeCallerProof(plugin: unknown): BridgeCallerProof | undefined {
    try {
        gleanCallerProof = bindTrustedBridgeCaller(plugin);
    } catch {
        gleanCallerProof = undefined;
    }
    return gleanCallerProof;
}

export function clearGleanBridgeCallerProof(plugin: unknown): void {
    unbindTrustedBridgeCaller(plugin);
    gleanCallerProof = undefined;
}

export function getGleanBridgeCallerProof(): BridgeCallerProof | undefined {
    return gleanCallerProof;
}
