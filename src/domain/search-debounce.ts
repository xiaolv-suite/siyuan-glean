/**
 * 搜索防抖 + Abort 协同（T-P1-11 B）：连续敲字仅最后一次查询落到内核，
 * 旧请求立即 Abort，避免连敲字把内核 SQL/FTS 打满。
 */
export interface DebouncedSearchOptions<T> {
    delayMs?: number;
    now?: () => number;
    setTimeoutFn?: (fn: () => void, ms: number) => unknown;
    clearTimeoutFn?: (handle: unknown) => void;
    onRun?: (term: string, signal?: AbortSignal) => Promise<T>;
}

export function createSearchDebouncer<T = unknown>(
    runner: (term: string, signal?: AbortSignal) => Promise<T>,
    options: DebouncedSearchOptions<T> = {},
): { schedule(term: string): Promise<T>; cancel(): void; dispose(): void } {
    const delayMs = Math.max(0, Math.min(2000, Math.floor(options.delayMs ?? 180)));
    const setTimer = options.setTimeoutFn ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
    const clearTimer = options.clearTimeoutFn ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
    let timer: unknown = null;
    let controller: AbortController | null = null;
    let pendingResolve: ((value: T) => void) | null = null;
    let pendingReject: ((reason?: unknown) => void) | null = null;
    const cancel = (): void => {
        if (timer !== null) { clearTimer(timer); timer = null; }
        try { controller?.abort(); } catch { /* ignore */ }
        controller = null;
        if (pendingReject) { pendingReject(abortError()); pendingReject = null; }
        if (pendingResolve) { pendingResolve = null; }
    };
    return {
        schedule(term) {
            cancel();
            controller = typeof AbortController === "function" ? new AbortController() : null;
            return new Promise<T>((resolve, reject) => {
                pendingResolve = resolve;
                pendingReject = reject;
                timer = setTimer(() => {
                    timer = null;
                    const sig = controller?.signal;
                    const res = runner(term, sig);
                    pendingReject = null;
                    pendingResolve = null;
                    res.then(resolve, reject);
                }, delayMs);
            });
        },
        cancel,
        dispose: cancel,
    };
}

export function abortError(): Error {
    const err = new Error("aborted");
    err.name = "AbortError";
    return err;
}
