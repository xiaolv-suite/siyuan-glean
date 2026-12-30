import { mount } from "svelte";
import Preview from "./Preview.svelte";
import "../../../src/index.scss";
import "./preview.css";
import i18n from "../../../public/i18n/zh_CN.json";
import * as siyuanMock from "siyuan";
import * as svelteRuntime from "svelte";
import * as svelteInternalClient from "svelte/internal/client";
import * as svelteReactivity from "svelte/reactivity";
import * as lvNoticeKit from "../../../src/libs/lv-notice-kit.ts";
import * as lvAiRouter from "../../../src/libs/lv-ai-router.ts";
import * as lvEcosystemBridge from "../../../src/libs/ecosystem-bridge-kit.ts";
import * as lvEncryptedNotebook from "../../../src/libs/lv-encrypted-notebook.ts";
import * as gleanSchema from "../../../src/domain/schema.ts";
import * as gleanSettingsService from "../../../src/services/settings.ts";
import * as gleanIndexStore from "../../../src/services/index-store.ts";
import * as gleanPrefs from "../../../src/services/prefs.ts";
import { getLvSecretHostService } from "../../../src/libs/lv-secret-host.ts";

globalThis.__GLEAN_I18N = i18n;
globalThis.__lvSiyuan = siyuanMock;
globalThis.__lvGleanSvelte = svelteRuntime;
globalThis.__lvGleanSvelteInternalClient = svelteInternalClient;
globalThis.__lvGleanSvelteInitOperations = {};
globalThis.__lvGleanSvelteReactivity = svelteReactivity;
globalThis.__lvGleanNoticeKit = lvNoticeKit;
globalThis.__lvGleanSecretHost = { getLvSecretHostService };
globalThis.__lvGleanAiRouter = lvAiRouter;
globalThis.__lvGleanEcosystemBridge = lvEcosystemBridge;
globalThis.__lvGleanEncryptedNotebook = lvEncryptedNotebook;
globalThis.__lvGleanSchema = gleanSchema;
globalThis.__lvGleanSettingsService = gleanSettingsService;
globalThis.__lvGleanIndexStore = gleanIndexStore;
globalThis.__lvGleanPrefs = gleanPrefs;

// 真实服务经 mock SDK 调用内存接口；漏出的 fetch 不得触达真实服务。
const browserFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    if (url.origin !== location.origin || url.pathname.startsWith("/api/")) {
        return Promise.reject(new Error("隔离预览禁止网络业务请求"));
    }
    return browserFetch(input, init);
};
mount(Preview, { target: document.querySelector("#app") });
