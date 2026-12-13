/**
 * perf:check 专用内核 API 替身（不进产物，只供 scripts/perf/benchmark.mjs 使用）。
 *
 * 合成性能基线只测域逻辑耗时，绝不接触真实内核：所有内核调用都转发到
 * benchmark.mjs 注入的 globalThis.__gleanPerfApi（确定性合成数据）。
 * 未注入的实现显式抛错（fail-closed），避免性能脚本悄悄发起真实内核调用。
 *
 * 需要新增内核导出时：在这里补一行 delegate 即可，类型导出无需登记。
 */
function delegate(name) {
    return (...args) => {
        const impl = globalThis.__gleanPerfApi?.[name];
        if (typeof impl !== "function") {
            throw new Error(`[perf] kernel API "${name}" is not stubbed by the synthetic perf harness`);
        }
        return impl(...args);
    };
}

export const appendBlock = delegate("appendBlock");
export const batchGetBlockAttrs = delegate("batchGetBlockAttrs");
export const createDocWithMd = delegate("createDocWithMd");
export const deleteBlock = delegate("deleteBlock");
export const embeddingStat = delegate("embeddingStat");
export const exportMdContent = delegate("exportMdContent");
export const findBlockIdByTextInDoc = delegate("findBlockIdByTextInDoc");
export const findCreatedDocInNotebook = delegate("findCreatedDocInNotebook");
export const formatKernelErrorForUser = delegate("formatKernelErrorForUser");
export const getBlockAttrs = delegate("getBlockAttrs");
export const getBlockKramdown = delegate("getBlockKramdown");
export const getHighlightBlocks = delegate("getHighlightBlocks");
export const insertBlockAfter = delegate("insertBlockAfter");
export const insertBlockDomIds = delegate("insertBlockDomIds");
export const insertBlockMarkdownAfter = delegate("insertBlockMarkdownAfter");
export const isKernelRequestError = delegate("isKernelRequestError");
export const isValidBlockId = delegate("isValidBlockId");
export const kernelErrorKind = delegate("kernelErrorKind");
export const listAllNotebookAccess = delegate("listAllNotebookAccess");
export const listChildBlocks = delegate("listChildBlocks");
export const listCrossDocSiyuanComments = delegate("listCrossDocSiyuanComments");
export const listHeadingBlocks = delegate("listHeadingBlocks");
export const listHighlightBlocks = delegate("listHighlightBlocks");
export const listHighlightDocuments = delegate("listHighlightDocuments");
export const listNotebooks = delegate("listNotebooks");
export const moveDocs = delegate("moveDocs");
export const newNodeId = delegate("newNodeId");
export const postKernelEnvelope = delegate("postKernelEnvelope");
export const prependBlockDom = delegate("prependBlockDom");
export const prependBlockMarkdown = delegate("prependBlockMarkdown");
export const querySql = delegate("querySql");
export const readSiyuanCommentSettings = delegate("readSiyuanCommentSettings");
/**
 * 中央加密本写入口卫兵由真实 api/client 在创建文档前调用。perf 夹具只跑域逻辑、
 * 不建文档也不接触真实内核，因此注册即丢弃，避免触发未注入的内核调用。
 */
export function registerDocWriteGuard(_guard) {}
export const removeDoc = delegate("removeDoc");
export const searchLibraryBodyBlocks = delegate("searchLibraryBodyBlocks");
export const semanticSearchBlock = delegate("semanticSearchBlock");
export const setBlockAttrs = delegate("setBlockAttrs");
export const updateBlock = delegate("updateBlock");
export const withCreateDocSingleFlight = delegate("withCreateDocSingleFlight");
