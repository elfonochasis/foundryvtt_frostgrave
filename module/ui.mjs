/** Diálogos, chat y dados con el aspecto de cada ambientación. */
import { ID, icon, esc } from "./config.mjs";
import { t as tr } from "./i18n.mjs";
const { DialogV2 } = foundry.applications.api;
export const setting = (k) => game.settings.get(ID, k);
export const theme = (g) => `fgt fgt-${g ?? setting("game")}`;
const form = (dlg) => {
  const el = (dlg.element ?? dlg).querySelector("form") ?? dlg.element ?? dlg, o = {};
  for (const i of el.querySelectorAll("[name]")) {
    if (i.type === "radio") { if (i.checked) o[i.name] = i.value; }
    else if (i.type === "checkbox") { if (i.dataset.list) { o[i.name] ??= []; if (i.checked) o[i.name].push(i.value); } else o[i.name] = i.checked; }
    else o[i.name] = i.type === "number" || i.type === "range" ? Number(i.value) : i.value;
  }
  return o;
};
/** Diálogo con varios botones. Devuelve {action, ...campos} o null. */
export async function ask(title, content, { g, buttons = [["ok", "Aceptar"]], width = 460, onRender } = {}) {
  let dead = null;
  const r = await DialogV2.wait({
    window: { title }, classes: ["fg-dialog", ...theme(g).split(" ")], position: { width }, rejectClose: false, modal: false,
    content: `<div class="fgd">${content}</div>`,
    buttons: buttons.map(([action, label, ic], i) => ({ action, label, icon: ic ? `fa-solid ${ic}` : undefined, default: i === 0, callback: (e, b, d) => { dead = { ...form(d), action }; return action; } })),
    render: (e, d) => onRender?.(d.element ?? d ?? e.target?.element),
  }).catch(() => null);
  return r ? dead : null;
}
export const confirm = async (title, content, o = {}) => (await ask(title, `<p>${content}</p>`, { ...o, buttons: [["si", tr("frostgrave.UI.Si2")], ["no", "No"]] }))?.action === "si";
/** Lista de opciones [{value, label, img, hint, disabled}]. */
export async function pick(title, options, { g, intro = "", width = 440 } = {}) {
  if (!options.length) return null;
  const rows = options.map((o, i) => `<label class="fg-opt${o.disabled ? " off" : ""}"><input type="radio" name="v" value="${i}" ${o.disabled ? "disabled" : ""} ${i === options.findIndex((x) => !x.disabled) ? "checked" : ""}>${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}<span><b>${esc(o.label)}</b>${o.hint ? `<small>${esc(o.hint)}</small>` : ""}</span></label>`).join("");
  const r = await ask(title, `${intro ? `<p>${intro}</p>` : ""}<div class="fg-opts">${rows}</div>`, { g, width, buttons: [["ok", "Elegir"], ["no", "Cancelar"]] });
  return r?.action === "ok" && r.v !== undefined ? options[Number(r.v)].value : null;
}
export async function number(title, { g, min = 0, max = 20, value = min, intro = "" } = {}) {
  const r = await ask(title, `${intro ? `<p>${intro}</p>` : ""}<label class="fg-num"><input type="range" name="n" min="${min}" max="${max}" value="${value}" oninput="this.nextElementSibling.value=this.value"><output>${value}</output></label>`, { g, buttons: [["ok", "Aceptar"], ["no", "Cancelar"]] });
  return r?.action === "ok" ? r.n : null;
}
export const warn = (t) => (ui.notifications.warn(t), null);
export const info = (t) => (ui.notifications.info(t), null);

/** Tira 1d20 con el juego de dados de la ambientación (Dice So Nice lo recoge). */
export async function d20(g) {
  const r = await new Roll("1d20").evaluate();
  for (const d of r.dice) { d.options.appearance = { colorset: `fg-${g ?? setting("game")}` }; }
  r.fgDie = r.total;
  return r;
}
/** Dado dibujado en la tarjeta. */
export const face = (n, cls = "") => `<span class="fg-die${n === 20 ? " crit" : n === 1 ? " fumble" : ""} ${cls}" title="1d20"><b>${n}</b></span>`;
/** Línea «dado + modificadores = total» con el desglose a la vista. */
export const line = (name, die, parts, total, cls = "") =>
  `<div class="fg-roll ${cls}">${face(die)}<div class="fg-who"><b>${esc(name)}</b><small>${parts.filter(([, v]) => v).map(([l, v]) => `${esc(l)} ${v > 0 ? "+" : "−"}${Math.abs(v)}`).join(" · ") || tr("frostgrave.UI.SinModificadores")}</small></div><span class="fg-total">${total}</span></div>`;
export const btn = (action, label, data = {}, ic = "") => `<button type="button" data-fg="${action}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${ic ? `<img src="${icon(ic)}" alt="">` : ""}${esc(label)}</button>`;
export async function say({ g, title, sub = "", img = "", body = "", rolls = [], buttons = [], tone = "", actor = null, whisper, flags = {} }) {
  g ??= actor?.system?.game ?? setting("game");
  const content = `<div class="fg-card ${theme(g)} ${tone}"><header>${img ? `<img src="${esc(img)}" alt="">` : ""}<div><h3>${esc(title)}</h3>${sub ? `<small>${esc(sub)}</small>` : ""}</div></header><section>${body}</section>${buttons.length ? `<footer>${buttons.join("")}</footer>` : ""}</div>`;
  const speaker = actor ? ChatMessage.getSpeaker({ actor, token: actor.token ?? undefined }) : { alias: tr("frostgrave.UI.Frostgrave") };
  return ChatMessage.create({ content, speaker, rolls, whisper, ...(rolls.length ? { sound: CONFIG.sounds?.dice } : {}), flags: { [ID]: { game: g, ...flags } } });
}
export const CHAT = {};
/** Marca la tarjeta como resuelta para que nadie repita el botón. */
export const settle = async (message, text = "") => {
  if (!message) return;
  const el = document.createElement("div");
  el.innerHTML = message.content;
  const foot = el.querySelector(".fg-card footer");
  if (foot) foot.outerHTML = text ? `<div class="fg-done">${esc(text)}</div>` : "";
  const { asGM } = await import("./socket.mjs");
  return message.isAuthor || game.user.isGM ? message.update({ content: el.innerHTML }) : asGM("message", { id: message.id, content: el.innerHTML });
};
let busy = false;
export function hookChat() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const f = message.flags?.[ID];
    if (f) html.classList.add("fg-message", `fgm-${f.game}`);
    for (const b of html.querySelectorAll("[data-fg]"))
      b.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (busy) return;
        busy = true;
        try { await CHAT[b.dataset.fg]?.(message, b.dataset, b); } finally { busy = false; }
      });
  });
}
/** Colores de dado para Dice So Nice, uno por ambientación. */
export function hookDice() {
  Hooks.once("diceSoNiceReady", (dsn) => {
    const add = (k, d) => dsn.addColorset({ name: `fg-${k}`, category: tr("frostgrave.UI.FrostgraveYStargrave"), ...d }, "default");
    add("fg2", { description: tr("frostgrave.UI.HieloDeFelstad"), foreground: "#ffffff", background: ["#2f6ea5", "#1c5187", "#4a8cc2"], outline: "#0b2947", edge: "#ffc13b", texture: "ice", material: "glass", font: "Alegreya" });
    add("fg1", { description: tr("frostgrave.UI.TintaSobreHielo"), foreground: "#17161b", background: ["#f7f9fd", "#e8edf7"], outline: "none", edge: "#9399ad", texture: "marble", material: "plastic", font: "Alegreya" });
    add("sg", { description: tr("frostgrave.UI.ChapaDeNave"), foreground: "#15191c", background: ["#cfd1d4", "#b9bec2"], outline: "none", edge: "#456673", texture: "metal", material: "metal", font: "Aldrich" });
  });
}
/** Conserva desplazamiento y foco cuando una ventana se repinta. */
export function keepScroll(root, fn) {
  const at = [...root.querySelectorAll("[data-scroll]")].map((e) => [e.dataset.scroll, e.scrollTop]), foc = root.contains(document.activeElement) ? document.activeElement.name : null;
  fn();
  for (const [k, v] of at) { const e = root.querySelector(`[data-scroll="${k}"]`); if (e) e.scrollTop = v; }
  if (foc) root.querySelector(`[name="${CSS.escape(foc)}"]`)?.focus({ preventScroll: true });
}
