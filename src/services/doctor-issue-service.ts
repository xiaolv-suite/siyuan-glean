/**
 * Wave 4 · T-W4-08：小驴拾遗 lv-doctor 脱敏诊断摘要与 GitHub Issue 预填跳转闭环（纯领域层）。
 * 仅经 ../libs/lv-en-wire 访问 lv-doctor；0-Key / 0-正文 / 仅白名单字段；导出前强制 assertDoctorExportSafe。
 */
import {
    assertDoctorExportSafe,
    buildDoctorExport,
    evaluateDoctor,
    redactDoctorText,
    type LvDoctorCheckResult,
    type LvDoctorReport,
    type LvDoctorSnapshot,
} from "../libs/lv-en-wire";

export const GLEAN_BUG_ISSUE_BASE_URL = "https://github.com/xiaolv-suite/siyuan-glean/issues/new";
export const GLEAN_BUG_ISSUE_TEMPLATE = "bug_report.yml";
export const GLEAN_KIT_PROTOCOL = 210;
export const MAX_ISSUE_URL_LENGTH = 3600;

export type GleanIssueFrontendOption = "桌面端" | "Android" | "iOS" | "浏览器端";
export type GleanDoctorExportPayload = ReturnType<typeof buildDoctorExport>;

export interface GleanDoctorCollectInput {
    pluginVersion: string;
    siyuanVersion?: string;
    frontend: string;
    userAgent?: string;
    generatedAt?: number;
    index: { fresh: boolean; clipCount: number; candidateCount: number; failurePhase?: string };
    featureSwitches: { ai: boolean; aiDedup: boolean; relatedReading: boolean; formatting: boolean; bridgeWrite: boolean; checkin: boolean };
    ai: { channel: "siyuan" | "custom"; enrichMode: "off" | "manual" | "auto"; hasCustomKey: boolean };
    notebooks?: { selectedIDs?: readonly string[]; list?: ReadonlyArray<{ id?: string; encrypted?: boolean; unlocked?: boolean; state?: string }> };
    runtimeStats?: { avItems?: number; pageSize?: number; boundRows?: number; knownTruncated?: boolean };
    breadcrumbCount?: number | null;
}

export interface GleanDoctorBundle {
    report: LvDoctorReport;
    exportPayload: GleanDoctorExportPayload;
    json: string;
    issueUrl: string;
    urlTruncated: boolean;
}

const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const SAFE_VER_RE = /^[0-9A-Za-z._+-]{1,32}$/;
const FRONTENDS = new Set(["desktop", "desktop-window", "mobile", "browser-desktop", "browser-mobile"]);
const PHASES = new Set(["reconcile", "unknown", "none"]);
const countOf = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : 0);
const safeId = (v: unknown, i: number) => (SAFE_ID_RE.test(String(v ?? "").trim()) ? String(v).trim() : `nb-${i + 1}`);

function safeVer(raw: unknown): string {
    const s = String(raw ?? "").trim();
    if (!s) return "unknown";
    if (SAFE_VER_RE.test(s)) return s;
    const r = redactDoctorText(s, 32).replace(/[，。！？；\s]+/g, "-");
    return SAFE_VER_RE.test(r) ? r : "unknown";
}

export function mapFrontendToIssueOption(frontend: string, userAgent = ""): GleanIssueFrontendOption {
    const f = String(frontend ?? "").trim().toLowerCase();
    if (f === "mobile") return /\b(?:iphone|ipad|ipod|ios)\b/i.test(String(userAgent ?? "")) ? "iOS" : "Android";
    return f === "browser-desktop" || f === "browser-mobile" ? "浏览器端" : "桌面端";
}

/** 仅按白名单字段构建 lv-doctor 快照：0 Key、0 端点 URL、0 笔记本名/标题/正文。 */
export function buildGleanDoctorSnapshot(input: GleanDoctorCollectInput): LvDoctorSnapshot {
    const f = String(input.frontend ?? "").trim().toLowerCase();
    const safeFrontend = FRONTENDS.has(f) ? f : "unknown";
    const clips = countOf(input.index.clipCount);
    const candidates = countOf(input.index.candidateCount);
    const phase = PHASES.has(String(input.index.failurePhase ?? "")) ? String(input.index.failurePhase) : "unknown";
    const channel = input.ai.channel === "custom" ? "custom" : "siyuan";
    const mode = input.ai.enrichMode === "auto" || input.ai.enrichMode === "manual" ? input.ai.enrichMode : "off";
    const hasKey = input.ai.hasCustomKey === true;
    const sw = input.featureSwitches;
    const details = [
        `前端：${safeFrontend}`,
        `AI 通道：${channel}（模式：${mode} / 密钥槽：${channel === "custom" ? (hasKey ? "已绑定" : "未绑定") : "思源本体"}）`,
        `开关：ai=${+sw.ai} dedup=${+sw.aiDedup} related=${+sw.relatedReading} fmt=${+sw.formatting} bridge=${+sw.bridgeWrite} checkin=${+sw.checkin}`,
    ];
    if (input.breadcrumbCount != null) details.push(`诊断环记录：${countOf(input.breadcrumbCount)} 条`);

    const extra: LvDoctorCheckResult = {
        id: "glean-library-status",
        title: "拾遗读库与开关",
        status: input.index.fresh ? "ok" : "warn",
        summary: input.index.fresh ? `读库正常：剪藏 ${clips} 篇 / 候选 ${candidates} 篇` : `读库对账降级（阶段：${phase}）`,
        details,
        safeForExport: true,
    };
    const stats = input.runtimeStats;
    return {
        generatedAt: Number.isFinite(Number(input.generatedAt)) ? Number(input.generatedAt) : Date.now(),
        versions: { kitProtocol: GLEAN_KIT_PROTOCOL, siyuanVersion: safeVer(input.siyuanVersion), pluginVersion: safeVer(input.pluginVersion) },
        glean: {
            avItems: stats?.avItems !== undefined ? countOf(stats.avItems) : clips,
            pageSize: Number.isFinite(Number(stats?.pageSize)) ? Number(stats?.pageSize) : 200,
            boundRows: stats?.boundRows !== undefined ? countOf(stats.boundRows) : undefined,
            knownTruncated: stats?.knownTruncated === true,
        },
        notebooks: input.notebooks
            ? {
                selectedIDs: (input.notebooks.selectedIDs ?? []).map(safeId),
                list: (input.notebooks.list ?? []).map((nb, i) => ({
                    id: safeId(nb.id, i),
                    encrypted: nb.encrypted === true,
                    unlocked: nb.unlocked === true,
                    state: typeof nb.state === "string" && /^[A-Za-z]{1,16}$/.test(nb.state) ? nb.state : undefined,
                })),
            }
            : undefined,
        ai: {
            channels: [{ id: channel, label: channel, kind: channel, enabled: mode !== "off", hasKey: channel === "custom" ? hasKey : true, keyStorage: channel === "custom" ? (hasKey ? "siyuan-slot" : "none") : "none" }],
            activeChannelId: channel,
            siyuanOnly: channel === "siyuan",
        },
        extraChecks: [extra],
    };
}

function assertSafeOrThrow(json: string): void {
    const check = assertDoctorExportSafe(json);
    if (!check.ok) throw new Error(`Doctor export rejected: ${check.violations.join(", ")}`);
}

/** 生成预填 bug_report.yml 的 GitHub Issue URL（严格控长并过脱敏自检）。 */
export function buildGleanBugIssueUrl(
    exportPayload: GleanDoctorExportPayload,
    options: { frontend: string; userAgent?: string; maxUrlLength?: number },
): { url: string; truncated: boolean } {
    const maxLen = Math.max(1200, Math.floor(options.maxUrlLength ?? MAX_ISSUE_URL_LENGTH));
    const fe = mapFrontendToIssueOption(options.frontend, options.userAgent);
    const makeUrl = (evidence: string) => {
        const u = new URL(GLEAN_BUG_ISSUE_BASE_URL);
        u.searchParams.set("template", GLEAN_BUG_ISSUE_TEMPLATE);
        u.searchParams.set("plugin-version", exportPayload.product.pluginVersion || "unknown");
        u.searchParams.set("siyuan-version", exportPayload.product.siyuanVersion || "unknown");
        u.searchParams.set("frontend", fe);
        u.searchParams.set("evidence", evidence);
        return u.toString();
    };
    const candidates: Array<{ json: string; truncated: boolean; note: string }> = [
        { json: JSON.stringify(exportPayload, null, 2), truncated: false, note: "" },
        { json: JSON.stringify(exportPayload), truncated: false, note: "" },
        { json: JSON.stringify({ ...exportPayload, checks: exportPayload.checks.map((c) => ({ ...c, details: [] })) }), truncated: true, note: "\n(完整脱敏 JSON 已复制到剪贴板)" },
        { json: JSON.stringify({ ...exportPayload, checks: exportPayload.checks.filter((c) => c.status !== "skipped").map((c) => ({ ...c, details: [] })) }), truncated: true, note: "\n(完整脱敏 JSON 已复制到剪贴板)" },
    ];
    let last = { url: "", truncated: true };
    for (const c of candidates) {
        assertSafeOrThrow(c.json);
        const url = makeUrl(`\`\`\`json\n${c.json}\n\`\`\`${c.note}`);
        last = { url, truncated: c.truncated };
        if (url.length <= maxLen) return last;
    }
    return last;
}

/** 一键评估、脱敏投影、负向自检并产出复制文本与预填 Issue 链接。 */
export function createGleanDoctorBundle(input: GleanDoctorCollectInput): GleanDoctorBundle {
    const snapshot = buildGleanDoctorSnapshot(input);
    const report = evaluateDoctor(snapshot);
    const exportPayload = buildDoctorExport(report, snapshot.versions);
    const json = JSON.stringify(exportPayload, null, 2);
    assertSafeOrThrow(json);
    const { url: issueUrl, truncated: urlTruncated } = buildGleanBugIssueUrl(exportPayload, { frontend: input.frontend, userAgent: input.userAgent });
    return { report, exportPayload, json, issueUrl, urlTruncated };
}

export function isApprovedGleanIssueUrl(rawUrl: string): boolean {
    try {
        const u = new URL(rawUrl);
        return u.protocol === "https:" && u.hostname === "github.com" && u.pathname === "/xiaolv-suite/siyuan-glean/issues/new" && u.searchParams.get("template") === GLEAN_BUG_ISSUE_TEMPLATE;
    } catch {
        return false;
    }
}

export async function copyDiagnosticText(text: string): Promise<boolean> {
    try {
        if (typeof navigator !== "undefined" && typeof navigator.clipboard?.writeText === "function") {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        console.warn("[小驴拾遗] clipboard write failed; falling back to execCommand");
    }
    if (typeof document === "undefined" || !document.body) return false;
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.opacity = "0";
    area.style.pointerEvents = "none";
    document.body.appendChild(area);
    try {
        area.select();
        return typeof document.execCommand === "function" && document.execCommand("copy");
    } catch {
        return false;
    } finally {
        area.remove();
    }
}

export function openApprovedGleanIssueUrl(issueUrl: string): boolean {
    if (!isApprovedGleanIssueUrl(issueUrl) || typeof window === "undefined" || typeof window.open !== "function") return false;
    window.open(new URL(issueUrl).toString(), "_blank", "noopener,noreferrer");
    return true;
}
