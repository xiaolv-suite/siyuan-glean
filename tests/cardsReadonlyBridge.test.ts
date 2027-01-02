import test from "node:test";
import assert from "node:assert/strict";
import {
    getCardsSessionResultReadonly,
    hasCardsCapability,
    queryCardsReadonly,
    subscribeCardsSessionEnded,
} from "../src/services/cardsReadonlyBridge.ts";

test("T-P2-01 glean: 缺能力时全部静默降级", async () => {
    delete (globalThis as any).xiaolvCards;
    delete (globalThis as any).lvCards;
    assert.equal(hasCardsCapability("queryCards"), false);
    assert.equal(await queryCardsReadonly({ docID: "doc-1" }), null);
    assert.equal(await getCardsSessionResultReadonly("s-1"), null);
    const off = subscribeCardsSessionEnded(() => {});
    assert.equal(typeof off, "function");
    off();
});

test("T-P2-01 glean: queryCards/getSessionResult 走能力协商并只读最小字段", async () => {
    const calls: any[] = [];
    (globalThis as any).xiaolvCards = {
        hasCapability: (name: string) => ["queryCards", "getSessionResult", "subscribe"].includes(name),
        queryCards: async (opts: any) => { calls.push(["queryCards", opts]); return { ok: true, data: { items: [{ id: "c-1", front: "题干", state: "new", due: null }, { id: "" }] } }; },
        getSessionResult: async (id: string) => ({ ok: true, data: { sessionID: id, reviewed: 3, again: 1, hard: 0, good: 2, easy: 0, durationMs: 900 } }),
    };
    assert.deepEqual(await queryCardsReadonly({ docID: "doc-1", pageSize: 5 }), [{ id: "c-1", front: "题干", state: "new", due: null }]);
    assert.deepEqual(calls[0], ["queryCards", { docID: "doc-1", pageSize: 5, page: 1 }]);
    assert.equal((await getCardsSessionResultReadonly("s-1"))?.good, 2);
    assert.equal(await getCardsSessionResultReadonly("  "), null);
    delete (globalThis as any).xiaolvCards;
});

test("T-P2-01 glean: subscribe 优先 bridge，异常隔离并可取消", () => {
    let listener: any = null;
    const offBridge = () => { listener = null; };
    let subscribed = 0;
    (globalThis as any).xiaolvCards = {
        hasCapability: (name: string) => name === "subscribe",
        subscribe: (_evt: string, cb: any) => { subscribed += 1; listener = cb; return offBridge; },
    };
    const seen: any[] = [];
    const off = subscribeCardsSessionEnded((d) => seen.push(d));
    assert.equal(subscribed, 1);
    listener({ sessionID: "s-1", reviewed: 2 });
    assert.deepEqual(seen, [{ sessionID: "s-1", reviewed: 2 }]);
    off();
    assert.equal(listener, null);
    subscribeCardsSessionEnded(() => { throw new Error("boom"); })({});
    delete (globalThis as any).xiaolvCards;
});
