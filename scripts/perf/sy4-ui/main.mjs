import { mount } from "svelte";
import Bench from "./Bench.svelte";
import "../../../src/index.scss";
import i18n from "../../../public/i18n/zh_CN.json";
import { buildDataset, buildIndex, installMock, NOTEBOOK_ID } from "./bench-data.mjs";

globalThis.__GLEAN_I18N = i18n;
const dataset = buildDataset(5001);
const index = buildIndex(dataset);
globalThis.__SY4_UI_INDEX__ = index;
globalThis.__SY4_UI_NOTEBOOK__ = NOTEBOOK_ID;
const params = new URLSearchParams(location.search);
const latencyMs = Number(params.get("latency") ?? "12");
installMock({ latencyMs, dataset });

const bench = { startedAt: performance.now(), firstRowMs: null, firstRowCount: 0, callsAtFirstRow: null, page2Ms: null, maxRows: 0 };
globalThis.__SY4_BENCH__ = bench;
const rowTitles = () => Array.from(document.querySelectorAll(".glean-drow__ti, .glean-kcard__t, .glean-card__title")).map((el) => el.textContent ?? "");
const tick = () => {
    const titles = rowTitles();
    if (titles.length > 0 && bench.firstRowMs === null) {
        bench.firstRowMs = performance.now() - bench.startedAt;
        bench.firstRowCount = titles.length;
        bench.callsAtFirstRow = structuredClone(globalThis.__SY4_UI_CALLS__ ?? {});
        window.__SY4_MARK_FIRST_ROW__ = true;
    }
    if (bench.page2Ms === null && (globalThis.__SY4_UI_CALLS__?.avAt?.length ?? 0) >= 2) {
        bench.page2Ms = globalThis.__SY4_UI_CALLS__.avAt[1] - bench.startedAt;
    }
    if (titles.length > bench.maxRows) bench.maxRows = titles.length;
    globalThis.__SY4_ROW_TITLES__ = titles;
    setTimeout(tick, 2);
};
setTimeout(tick, 0);

const browserFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    if (url.origin !== location.origin || url.pathname.startsWith("/api/")) {
        return Promise.reject(new Error("基准页禁止真实内核请求"));
    }
    return browserFetch(input, init);
};

mount(Bench, { target: document.querySelector("#app") });
