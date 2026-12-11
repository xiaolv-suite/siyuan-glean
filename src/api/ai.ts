/**
 * AI 端点层（T-1300/T-1302，v3.8.5 契约已在内核源码核实）：
 * - chatGPT 请求是 **{msg: string}** 单字符串（apicontract.AIMessageRequest），响应 data 为字符串
 * - editor 动作三件：lsActions（NoBody→{id,name,action}[]）/ saveAction {id?,name,action} / removeAction {id}
 * 无模型配置时内核返回非 0 code——调用方必须静默降级（D-0004），此处不吞错误。
 */
import { formatKernelErrorForUser, kernelPost } from "./client";
import { getSharedAiRouter } from "../libs/lv-ai-router";

/** 调用思源内置 AI 主链（经由全生态 lvAiRouter，下线旧 chatGPT 直调）。失败抛错由上层降级。 */
export async function chatGPT(msg: string, options: { signal?: AbortSignal } = {}): Promise<string> {
    const router = getSharedAiRouter();
    const res = await router.chat({
        source: "siyuan-glean",
        preferredProvider: "siyuan",
        messages: [{ role: "user", content: msg }],
        ...(options.signal ? { signal: options.signal } : {}),
    });
    if (options.signal?.aborted) {
        throw new DOMException("The operation was aborted", "AbortError");
    }
    if (res.ok && !res.isFallback && res.provider !== "rule_fallback" && res.content) {
        return res.content;
    }
    // 第 5 级离线草稿：不悄悄丢弃，也不当成功返回——把草稿挂在错误对象上，
    // 需要展示的调用方可以读取 offlineDraft 并标注「离线草稿 · 非 AI 生成」。
    if (res.content?.trim() && (res.isFallback === true || res.provider === "rule_fallback")) {
        const err = new Error(formatKernelErrorForUser(res.error || "思源内置 AI 通道暂不可用")) as Error & {
            offlineDraft?: string;
            provider?: string;
        };
        err.name = "GleanOfflineDraftError";
        err.offlineDraft = res.content;
        err.provider = res.provider;
        throw err;
    }
    throw new Error(formatKernelErrorForUser(res.error || "思源内置 AI 通道暂不可用"));
}

export interface AIEditorAction {
    id: string;
    name: string;
    action: string;
}

export async function listAIEditorActions(): Promise<AIEditorAction[]> {
    const data = await kernelPost<AIEditorAction[]>("/api/ai/editor/lsActions", {}, {
        requestKey: "all",
        latestKey: "all",
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    return Array.isArray(data) ? data : [];
}

/** id 传空串即新建动作。 */
export async function saveAIEditorAction(id: string, name: string, action: string): Promise<AIEditorAction> {
    return kernelPost<AIEditorAction>("/api/ai/editor/saveAction", { id, name, action });
}

export async function removeAIEditorAction(id: string): Promise<void> {
    await kernelPost("/api/ai/editor/removeAction", { id });
}
