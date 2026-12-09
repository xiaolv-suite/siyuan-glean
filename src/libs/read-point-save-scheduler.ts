/**
 * 阅读断点写回调度器（Read-Point Save Scheduler）
 *
 * 快速滚屏时观察者会连续给出不同的视口中心块；若每次立即调用 saveReadPoint，
 * 每次都会触发一次 getBlockAttrs + 属性写回。本调度器把连续的块变化合并为
 * 「停止滚动后一次写回」，并在恢复冻结期间丢弃写入。
 */

export interface ReadPointSaveSchedulerOptions {
    /** 停止滚动后的写回延迟，默认 1200ms */
    delayMs?: number;
    /** 返回 true 时丢弃当前及待写回（如断点恢复中） */
    isFrozen?: () => boolean;
    /** 返回 false 时丢弃（组件已卸载或文档已切换） */
    isCurrent?: (docId: string) => boolean;
    save: (docId: string, blockId: string) => void | Promise<unknown>;
}

export interface ReadPointSaveScheduler {
    /** 记录最新断点；重复调用只保留最后一次块 ID，并重置延迟 */
    schedule: (docId: string, blockId: string) => void;
    /** 立即写出待写回断点（仅未冻结且文档仍当前时） */
    flush: () => void;
    /** 销毁；flushPending 为 true 时先尝试写出待写回 */
    dispose: (flushPending?: boolean) => void;
    /** 当前待写回的块 ID（诊断/测试用） */
    pendingBlockId: () => string | null;
}

export function createReadPointSaveScheduler(options: ReadPointSaveSchedulerOptions): ReadPointSaveScheduler {
    const delayMs = Math.max(0, Number(options.delayMs ?? 1200));
    let pendingDocId = "";
    let pendingBlockId: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const clearTimer = () => {
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
    };

    const canSave = (docId: string, blockId: string): boolean => {
        if (disposed || !docId || !blockId) return false;
        if (options.isFrozen?.()) return false;
        if (options.isCurrent && !options.isCurrent(docId)) return false;
        return true;
    };

    const flush = () => {
        clearTimer();
        const docId = pendingDocId;
        const blockId = pendingBlockId;
        pendingDocId = "";
        pendingBlockId = null;
        if (!blockId || !canSave(docId, blockId)) return;
        try {
            void options.save(docId, blockId);
        } catch {
            /* 写回失败由 save 调用方降级，不阻塞后续滚动 */
        }
    };

    return {
        schedule(docId: string, blockId: string) {
            if (disposed || !docId || !blockId) return;
            if (options.isFrozen?.()) return;
            pendingDocId = docId;
            pendingBlockId = blockId;
            clearTimer();
            timer = setTimeout(flush, delayMs);
        },
        flush,
        dispose(flushPending = false) {
            if (disposed) return;
            if (flushPending) flush();
            disposed = true;
            clearTimer();
            pendingDocId = "";
            pendingBlockId = null;
        },
        pendingBlockId() {
            return pendingBlockId;
        },
    };
}
