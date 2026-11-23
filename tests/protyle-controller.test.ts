import test from "node:test";
import assert from "node:assert/strict";
import { createProtyleController, type ProtyleInstance } from "../src/libs/protyle-controller.ts";
import { DisposerRegistry } from "../src/core/disposer.ts";

test("ProtyleController: destroy 深度置空 mount 容器 DOM，彻底防止浮层脱落与残留", () => {
    let mountReplaced = false;
    let mountRemoved = false;
    let destroyed = false;

    const fakeMount = {
        className: "",
        replaceChildren: () => {
            mountReplaced = true;
        },
        remove: () => {
            mountRemoved = true;
        },
    };

    const fakeHost = {
        ownerDocument: {
            createElement: () => fakeMount,
        },
        replaceChildren: () => {},
    } as unknown as HTMLElement;

    const instance: ProtyleInstance = {
        switchMode: () => {},
        resize: () => {},
        destroy: () => {
            destroyed = true;
        },
    };

    const controller = createProtyleController({
        host: fakeHost,
        mode: "preview",
        create: (_mount, ready) => {
            ready(instance);
            return instance;
        },
    });

    controller.destroy();

    assert.equal(destroyed, true, "Protyle 内核实例必须调用 destroy");
    assert.equal(mountReplaced, true, "mount 容器必须调用 replaceChildren 深度置空");
    assert.equal(mountRemoved, true, "mount 必须调用 remove");
});

test("ProtyleController: 接入 Disposer 统一纳管，父级释放自动级联销毁控制器", () => {
    const disposer = new DisposerRegistry();
    let destroyed = false;

    const fakeHost = {
        ownerDocument: {
            createElement: () => ({
                className: "",
                replaceChildren: () => {},
                remove: () => {},
            }),
        },
        replaceChildren: () => {},
    } as unknown as HTMLElement;

    const instance: ProtyleInstance = {
        switchMode: () => {},
        resize: () => {},
        destroy: () => {
            destroyed = true;
        },
    };

    const controller = createProtyleController({
        host: fakeHost,
        mode: "preview",
        disposer,
        create: (_mount, ready) => {
            ready(instance);
            return instance;
        },
    });

    assert.equal(destroyed, false);
    disposer.dispose();
    assert.equal(destroyed, true, "disposer.dispose() 必须自动触发 controller.destroy()");
});
