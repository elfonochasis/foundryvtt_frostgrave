/** Base de ventanas y hojas: HTML por cadenas, desplazamiento vertical y foco conservados. */
import { ID, icon, esc } from "./config.mjs";
import { keepScroll, theme } from "./ui.mjs";
const { ApplicationV2 } = foundry.applications.api;
export const Paint = (Base) => class extends Base {
  async _renderHTML() { return this.html(); }
  _replaceHTML(result, content) {
    content.classList.add("fg-window");
    keepScroll(content, () => { content.innerHTML = result; });
  }
  get gameKey() { return this.document?.system.game; }
  _onRender(ctx, opt) {
    super._onRender?.(ctx, opt);
    const e = this.element;
    for (const c of [...e.classList]) if (c.startsWith("fgt-")) e.classList.remove(c);
    e.classList.add(...theme(this.gameKey).split(" "));
  }
  /** Los paneles sin documento guardan sus campos en this.fgs. */
  _attachFrameListeners() {
    super._attachFrameListeners?.();
    this.element.addEventListener("change", (ev) => {
      const t = ev.target.closest("[data-item-field]");
      if (t && this.document) {
        ev.stopPropagation();
        const i = this.document.items?.get(t.closest("[data-item-id]")?.dataset.itemId);
        return void i?.update({ [t.dataset.itemField]: t.type === "checkbox" ? t.checked : t.type === "number" ? Number(t.value) : t.value });
      }
      this.onField?.(ev.target);
    }, true);
  }
};
export class Panel extends Paint(ApplicationV2) {
  static DEFAULT_OPTIONS = { classes: ["fg-app"], tag: "div", window: { resizable: true }, position: { width: 560, height: 680 } };
  static open(...a) { const id = this.DEFAULT_OPTIONS.id, w = foundry.applications.instances.get(id); if (w && !a.length) { w.bringToFront?.(); return w.render({ force: true }); } return new this(...a).render({ force: true }); }
  onField(t) { if (!t.name) return; this.fgs ??= {}; this.fgs[t.name] = t.type === "checkbox" ? t.checked : t.type === "number" || t.type === "range" ? Number(t.value) : t.value; this.changed?.(t.name); }
}
export const img = (n, alt = "") => `<img class="fg-ic" src="${n.includes("/") ? esc(n) : icon(n)}" alt="${esc(alt)}">`;
export const act = (a, label, o = {}) => `<button type="button" data-action="${a}" ${Object.entries(o.data ?? {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")} class="${o.cls ?? ""}" ${o.off ? "disabled" : ""} ${o.tip ? `title="${esc(o.tip)}"` : ""}>${o.ic ? img(o.ic) : ""}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
export const opt = (list, v) => list.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("");
export { ID, esc };
