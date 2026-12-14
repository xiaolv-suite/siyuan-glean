export function getFrontend() {
    return "desktop";
}
export function showMessage(message) {
    window.dispatchEvent(new CustomEvent("glean:preview-message", { detail: String(message) }));
}
export function openTab() {}
export function openMobileFileById() {}
export function fetchPost(route, body, callback) {
    Promise.resolve(globalThis.__SY4_UI_POST__(route, body)).then((res) => callback(res));
}
export async function fetchSyncPost(route, body) {
    return globalThis.__SY4_UI_POST__(route, body);
}
export function getAllEditor() {
    return [];
}
export class Dialog {
    constructor(options = {}) {
        this.element = document.createElement("div");
        this.element.className = "glean-preview-dialog";
        this.element.innerHTML = options.content ?? "";
        document.body.appendChild(this.element);
    }
    destroy() { this.element.remove(); }
    close() { this.destroy(); }
}
export class Protyle {}
export class Menu {
    constructor() { this.items = []; }
    addItem(item) { this.items.push(item); return this; }
    addSeparator() { return this; }
    popup() {}
    close() {}
}
export function subMenu() { return {}; }
