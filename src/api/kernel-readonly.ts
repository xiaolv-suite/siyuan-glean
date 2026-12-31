// 薄适配：只读内核传输实现归位共享 kit `core/lv-kernel-readonly.ts`（T-W2-17）。
// 保留拾遗既有导出名；childBlocks 直接复用共享实现。
import {
    createKernelReadonlyTransport as createSharedKernelReadonlyTransport,
    type KernelReadonlyApiLike,
    type KernelReadonlyFetchResponseLike,
    type KernelReadonlyNotebook,
    type KernelReadonlyStorageObjectLike,
    type KernelReadonlyTransport as SharedKernelReadonlyTransport,
} from "../libs/core/lv-kernel-readonly";

export type {
    KernelReadonlyApiLike,
    KernelReadonlyNotebook,
    KernelReadonlyStorageObjectLike,
};

/** 兼容旧名：传输只依赖 ok / status / text。 */
export type KernelReadonlyResponseLike = KernelReadonlyFetchResponseLike;

export type KernelReadonlyTransport = Pick<
    SharedKernelReadonlyTransport,
    "storageJson" | "sqlRows" | "notebookAccess" | "childBlocks"
>;

export function createKernelReadonlyTransport(api: KernelReadonlyApiLike): KernelReadonlyTransport {
    const transport = createSharedKernelReadonlyTransport(api);
    return {
        storageJson: transport.storageJson,
        sqlRows: transport.sqlRows,
        notebookAccess: transport.notebookAccess,
        childBlocks: transport.childBlocks,
    };
}
