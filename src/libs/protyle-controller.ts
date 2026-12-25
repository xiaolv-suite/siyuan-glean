import type { IDisposerRegistry } from "../core/disposer";

export type ProtyleMode = "preview" | "wysiwyg";

export interface ProtyleInstance {
    switchMode(mode: ProtyleMode): void;
    resize(): void;
    destroy(): void;
}

export interface ModeSwitchEvent {
    from: ProtyleMode;
    to: ProtyleMode;
    status: "applied" | "skipped" | "cancelled" | "error";
    error?: unknown;
}

export interface ProtyleController {
    setMode(mode: ProtyleMode): boolean;
    resize(): void;
    destroy(): void;
    getInstance?: () => ProtyleInstance | null;
}

export interface ControllerOptions {
    host: HTMLElement;
    mode: ProtyleMode;
    create: (mount: HTMLElement, ready: (instance: ProtyleInstance) => void) => ProtyleInstance;
    observe?: (host: HTMLElement, resize: () => void) => () => void;
    onReady?: (instance?: any) => void;
    onError?: (error: unknown) => void;
    onModeSwitch?: (event: ModeSwitchEvent) => void;
    disposer?: IDisposerRegistry;
}

export function createProtyleController(options: ControllerOptions): ProtyleController {
    const mount = options.host.ownerDocument.createElement("div");
    mount.className = "glean-protyle-mount";
    options.host.replaceChildren(mount);
    let instance: ProtyleInstance | null = null;
    let disposed = false;
    let ready = false;
    let mode = options.mode;
    let appliedMode = mode;
    /** destroy() 已销毁过的实例；after 回调迟到时避免对同一实例二次 destroy（内核注销重复执行）。 */
    let destroyedInstance: ProtyleInstance | null = null;
    let disconnect = () => {};
    /** 阅读↔编辑切换防重入锁与取消令牌：重复调用不叠加 switchMode，destroy 使在途切换失效。 */
    let modeSwitching = false;
    let modeSwitchToken = 0;

    function reportModeSwitch(from: ProtyleMode, to: ProtyleMode, status: ModeSwitchEvent["status"], error?: unknown): void {
        try {
            options.onModeSwitch?.({ from, to, status, ...(error === undefined ? {} : { error }) });
        } catch {
            // 诊断回调不得影响主流程
        }
    }

    function invoke(action: (current: ProtyleInstance) => void): void {
        if (disposed || !instance || !ready) return;
        try { action(instance); } catch (error) { options.onError?.(error); }
    }

    const controller: ProtyleController = {
        setMode(next) {
            if (disposed) return false;
            if (modeSwitching) {
                reportModeSwitch(appliedMode, next, "cancelled");
                return false;
            }
            mode = next;
            if (mode === appliedMode) {
                reportModeSwitch(appliedMode, mode, "skipped");
                return false;
            }
            if (!ready || !instance) return false;
            const from = appliedMode;
            const target = mode;
            const token = ++modeSwitchToken;
            modeSwitching = true;
            try {
                if (disposed || token !== modeSwitchToken) {
                    reportModeSwitch(from, target, "cancelled");
                    return false;
                }
                instance.switchMode(target);
                appliedMode = target;
                reportModeSwitch(from, target, "applied");
                return true;
            } catch (error) {
                reportModeSwitch(from, target, "error", error);
                options.onError?.(error);
                return false;
            } finally {
                if (token === modeSwitchToken) modeSwitching = false;
            }
        },
        resize() { invoke((current) => current.resize()); },
        getInstance() { return disposed ? null : instance; },
        destroy() {
            if (disposed) return;
            disposed = true;
            modeSwitchToken += 1;
            modeSwitching = false;
            disconnect();
            try { instance?.destroy(); } catch (error) { options.onError?.(error); }
            destroyedInstance = instance;
            try { mount.replaceChildren?.(); } catch {}
            mount.remove();
            instance = null;
        },
    };

    if (options.disposer) {
        options.disposer.add(() => controller.destroy());
    }

    try {
        instance = options.create(mount, (current) => {
            if (disposed) {
                if (current !== destroyedInstance) {
                    try { current.destroy(); } catch { }
                }
                return;
            }
            instance = current;
            ready = true;
            try {
                options.onReady?.(current);
            } catch (err) {
                console.error("[ProtyleController] onReady error:", err);
            }
            controller.setMode(mode);
            controller.resize();
        });
        disconnect = options.observe?.(options.host, () => controller.resize()) ?? disconnect;
    } catch (error) {
        controller.destroy();
        options.onError?.(error);
    }
    return controller;
}
