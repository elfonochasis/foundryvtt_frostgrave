/** Taller: constructor de mapas (piezas, planos, simetría) y de escenarios (texto, contadores, criaturas y sucesos). */
import { GAMES, CAT, esc } from "./config.mjs";
import * as B from "./board.mjs";
import { Panel, act, opt } from "./app.mjs";
import { confirm, info, pick, setting, warn } from "./ui.mjs";
import { GROUNDS, KIT, PLANS, artOf, kitOf, blank, build, capture, clean, createTable, customs, dropScenario, fitScale, generate, groundSrc, mirrored, saveScenario, scaleCheck, toDrawings, table } from "./maps.mjs";

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const WHEN = [["inicio", "Al empezar el turno"], ["iniciativa", "Tras la iniciativa"], ["recoger", "Al recoger un contador"], ["criaturas", "En la fase de criaturas"], ["fin", "Al final del turno"], ["manual", "Con un botón"]];
const WHERE = [["borde", "Por un borde"], ["esquina", "En una esquina"], ["centro", "En el centro"], ["tesoro", "Junto a un contador"], ["2", "Junto a quien recoge"]];
/** Miniatura de una pieza. */
const thumb = (k, g) => { const L = artOf(k, g, { x: 0, y: 0 }), m = Math.max(...L.flatMap((a) => [Math.abs(a.x) + a.w / 2, Math.abs(a.y) + a.h / 2])) * 0.94; return `<svg viewBox="${-m} ${-m} ${2 * m} ${2 * m}" aria-hidden="true">${L.map((a) => `<image href="${a.src}" x="${a.x - a.w / 2}" y="${a.y - a.h / 2}" width="${a.w}" height="${a.h}" preserveAspectRatio="none" transform="rotate(${a.a} ${a.x} ${a.y})"/>`).join("")}</svg>`; };
export const download = (data, name) => foundry.utils.saveDataToFile(JSON.stringify(data, null, 1), "application/json", `${name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "frostgrave"}.json`);
/** Pide un archivo JSON y lo devuelve ya leído, o null. */
export const upload = () => new Promise((res) => { const i = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json" }); i.addEventListener("change", async () => { try { res(JSON.parse(await i.files[0].text())); } catch { res(warn("Ese archivo no es un JSON válido.")); } }); i.addEventListener("cancel", () => res(null)); i.click(); });

export class WorkshopApp extends Panel {
  static DEFAULT_OPTIONS = {
    id: "fg-workshop", classes: ["fg-workshop"], window: { title: "Taller de mapas y escenarios", icon: "fa-solid fa-compass-drafting" }, position: { width: 480, height: 780 },
    actions: {
      view: function (e, t) { this.tab = t.dataset.k; this.render(); },
      scene: async function () { const f = this.fgs; await createTable(this.g, { w: Number(f.w ?? 3), h: Number(f.h ?? 3), ground: f.src || f.ground || undefined, name: f.sname }); this.done = []; this.render(); },
      ground: function (e, t) { this.fgs.ground = t.dataset.k; this.render(); },
      fit: async function () { await fitScale(Math.max(Number(this.fgs.w ?? 3), Number(this.fgs.h ?? 3))); this.render(); },
      plan: async function () { const ids = await generate(table(), { plan: this.fgs.plan, density: Number(this.fgs.density ?? 1), mirror: !!this.fgs.mirror }); this.done.push(ids); this.render(); },
      piece: async function (e, t) {
        if (!canvas.scene) return warn("Crea antes una mesa.");
        const k = t.dataset.k; let seed = 1 + Math.floor(Math.random() * 1e6);
        this.piece = k; await this.render();
        const bits = (p, deg, size) => { const l = build(k, p, deg, size, seed); return this.fgs.mirror ? [...l, ...mirrored(l)] : l; };
        await B.stampTool({ title: KIT[k][0], make: (...a) => ((this.last = bits(...a)), this.last.map((b) => b.poly)), put: async () => { const l = this.last; seed = 1 + Math.floor(Math.random() * 1e6); const made = await canvas.scene.createEmbeddedDocuments("Drawing", toDrawings(l)); this.done.push(made.map((d) => d.id)); this.render(); } });
        if (this.piece === k) { this.piece = ""; if (this.rendered) this.render(); }
      },
      erase: async function () { this.piece = "goma"; await this.render(); await B.eraseTool((d) => d.delete()); if (this.piece === "goma") { this.piece = ""; if (this.rendered) this.render(); } },
      undo: async function () { const ids = (this.done.pop() ?? []).filter((i) => canvas.scene.drawings.has(i)); if (ids.length) await canvas.scene.deleteEmbeddedDocuments("Drawing", ids); this.render(); },
      wipe: async function () { const l = B.pieces().map((p) => p.doc.id); if (l.length && (await confirm("Quitar la escenografía", `Se borran ${l.length} piezas de esta escena.`, { g: this.g }))) { await canvas.scene.deleteEmbeddedDocuments("Drawing", l); this.done = []; this.render(); } },
      fresh: function () { this.d = blank(this.g); this.render(); },
      load: function (e, t) { this.d = foundry.utils.deepClone(customs().find((s) => s.slug === t.dataset.k)); this.render(); },
      base: async function () { const s = await pick("Partir de un escenario del manual", CAT[this.g].scenarios.filter((x) => !x.custom).map((x) => ({ value: x, label: x.name, hint: x.setup })), { g: this.g, width: 540 }); if (!s) return; this.d = clean({ ...s, slug: "", name: `${s.name} (copia)`, layout: s.layout?.map((l) => l.slice(0, 4)), events: s.events }); info("Copiados textos, contadores, criaturas y sucesos sencillos. Para las piezas, colócalas desde la mesa de guerra y pulsa «Leer la mesa abierta»."); this.render(); },
      close2: async function () { if (this.dirty && !(await confirm("Cambios sin guardar", "¿Salir sin guardar este escenario?", { g: this.g }))) return; this.d = null; this.dirty = false; this.render(); },
      grab: async function () { if (!canvas.scene) return warn("Abre antes la mesa que quieres guardar."); const c = capture(); Object.assign(this.d, c); if (c.layout.some((l) => l[0] === "t")) this.d.std = "no"; this.dirty = true; info(`Guardado en el escenario: ${many(c.pieces.length, "pieza", "piezas")}, ${many(c.layout.filter((l) => l[0] === "c").length, "criatura", "criaturas")} y ${many(c.layout.filter((l) => l[0] === "t").length, "contador", "contadores")}.`); this.render(); },
      add: function (e, t) { const k = t.dataset.k; (this.d[k] ??= []).push(k === "xp" ? [10, ""] : { when: "fin", text: "" }); this.dirty = true; this.render(); },
      cut: function (e, t) { this.d[t.dataset.k].splice(Number(t.dataset.n), 1); this.dirty = true; this.render(); },
      save: async function () { if (!this.d.name.trim()) return warn("Ponle un nombre."); await saveScenario(this.d); this.d = foundry.utils.deepClone(customs().find((s) => s.slug === this.d.slug)); this.dirty = false; info(`«${this.d.name}» guardado. Ya sale en la mesa de guerra y en las campañas.`); this.render(); },
      drop: async function (e, t) { const s = customs().find((x) => x.slug === t.dataset.k); if (s && (await confirm("Borrar escenario", `¿Borrar «${esc(s.name)}»? No se puede deshacer.`, { g: this.g }))) { await dropScenario(s.slug); this.render(); } },
      send: function (e, t) { const s = customs().find((x) => x.slug === t.dataset.k); if (s) download(s, s.name); },
      bring: async function () { const s = clean(await upload()); if (!s) return warn("El archivo no contiene un escenario válido."); if (customs().some((x) => x.slug === s.slug)) s.slug = blank(s.game).slug; await saveScenario(s); info(`«${s.name}» importado.`); this.render(); },
      play: async function (e, t) { const { TableApp } = await import("./table.mjs"), w = new TableApp(); w.fgs.scenario = t.dataset.k; await w.render({ force: true }); },
    },
  };
  tab = "mapa";
  done = [];
  d = null;
  dirty = false;
  get g() { return setting("game"); }
  get gameKey() { return this.g; }
  async close(o) { B.cancelTool(); return super.close(o); }
  changed(k) { if (["mirror"].includes(k)) this.render(); }
  onField(t) {
    if (!t.name?.startsWith("d.")) return super.onField(t);
    const [, k, n, f] = t.name.split("."), v = t.type === "checkbox" ? t.checked : t.type === "number" ? Number(t.value) || 0 : t.value;
    this.dirty = true;
    if (n === undefined) this.d[k] = k === "rules" ? v.split("\n").filter((x) => x.trim()) : v;
    else if (k === "xp") this.d.xp[n][f] = v;
    else { const e = this.d.events[n]; if (f === "who") { if (v) { e.spawn = [v, e.spawn?.[1] ?? 1]; e.at ??= "borde"; } else { delete e.spawn; delete e.at; } this.render(); } else if (f === "n") e.spawn[1] = Math.max(1, v); else if (f === "at") e.at = v === "2" ? 2 : v; else e[f] = v; }
  }
  html() {
    return `<nav class="fg-tabs">${[["mapa", "Mapa"], ["esc", "Escenarios"]].map(([k, l]) => `<button type="button" data-action="view" data-k="${k}" class="${this.tab === k ? "on" : ""}">${l}</button>`).join("")}</nav><div class="fg-scroll" data-scroll="${this.tab}${this.d ? "-d" : ""}">${this.tab === "mapa" ? this.map() : this.d ? this.editor() : this.list()}</div>${this.tab === "esc" && this.d ? `<footer class="fg-foot">${act("close2", "Volver")}<span>${this.dirty ? "Hay cambios sin guardar" : ""}</span>${act("save", "Guardar", { ic: "save", cls: "go" })}</footer>` : ""}`;
  }
  map() {
    const f = this.fgs ??= {}, g = this.g, sc = scaleCheck(), ground = f.ground ?? GROUNDS[g][0][0], feet = [[2, "2 pies · 60 cm"], [2.5, "2,5 pies · 75 cm"], [3, "3 pies · 90 cm"], [4, "4 pies · 120 cm"], [6, "6 pies · 180 cm"]], groups = Map.groupBy ? Map.groupBy(kitOf(table()), ([, v]) => v[1]) : kitOf(table()).reduce((m, x) => m.set(x[1][1], [...(m.get(x[1][1]) ?? []), x]), new Map());
    return `<section><h2>Mesa</h2><p class="fg-scale ${sc.ok ? "" : "bad"}">${canvas.scene ? `<b>${esc(canvas.scene.name)}</b> ${sc.text}` : "No hay ninguna escena abierta."}${canvas.scene && !sc.ok ? ` ${act("fit", "Ajustar escala", { tip: "Hace que el mapa mida los pies elegidos abajo" })}` : ""}</p>
      <div class="fg-fields two"><label>Ancho <select name="w">${opt(feet, f.w ?? 3)}</select></label><label>Alto <select name="h">${opt(feet, f.h ?? 3)}</select></label></div>
      <div class="fg-grounds">${GROUNDS[g].map(([k, l]) => `<button type="button" data-action="ground" data-k="${k}" class="${ground === k ? "on" : ""}"><img src="${groundSrc(k)}" alt=""><span>${l}</span></button>`).join("")}</div>
      <div class="fg-fields two"><label>Nombre <input type="text" name="sname" value="${esc(f.sname ?? "")}" placeholder="Muelle de los ahogados"></label><label>Mapa propio <input type="text" name="src" value="${esc(f.src ?? "")}" placeholder="ruta/mapa.webp"></label></div>${act("scene", "Crear mesa nueva", { ic: "treasure-map", cls: canvas.scene ? "" : "go" })}</section>
    <section><h2>Generar escenografía</h2><div class="fg-fields two"><label>Plano <select name="plan">${opt(Object.entries(PLANS), f.plan ?? "ruinas")}</select></label><label>Densidad <select name="density">${opt([[0.6, "Despejada"], [1, "Densa (manual)"], [1.5, "Laberinto"]], f.density ?? 1)}</select></label></div>
      <label class="chk"><input type="checkbox" name="mirror" ${f.mirror ? "checked" : ""}> Simétrico: cada pieza se repite enfrente</label><div class="fg-row">${act("plan", "Generar", { ic: "rolling-dices", off: !canvas.scene })}${act("undo", "Deshacer", { ic: "anticlockwise-rotation", off: !this.done.length })}${act("erase", "Goma", { ic: "cross-mark", cls: this.piece === "goma" ? "on" : "", off: !canvas.scene })}${act("wipe", "Vaciar", { ic: "broom", off: !canvas.scene })}</div></section>
    <section><h2>Piezas</h2><p>Elige una y ve haciendo clic en la mesa. <kbd>R</kbd> gira, <kbd>+</kbd> y <kbd>−</kbd> cambian el tamaño, <kbd>Esc</kbd> termina.</p>${[...groups].map(([name, l]) => `<h3>${name}</h3><div class="fg-kit">${l.map(([k, [n]]) => `<button type="button" data-action="piece" data-k="${k}" class="${this.piece === k ? "on" : ""}" ${canvas.scene ? "" : "disabled"}>${thumb(k, table())}<span>${n}</span></button>`).join("")}</div>`).join("")}</section>`;
  }
  list() {
    const l = customs().filter((s) => s.game === this.g);
    return `<section><h2>Escenarios de ${GAMES[this.g].short}</h2>${l.length ? `<ul class="fg-casts">${l.map((s) => `<li><div><b>${esc(s.name)}</b><small>${esc(s.setup || "Sin descripción")}</small><small>${many(s.pieces.length, "pieza", "piezas")} · ${many(s.events.length, "suceso", "sucesos")}</small></div><span class="fg-tools">${act("play", "", { ic: "crossed-swords", tip: "Llevar a la mesa de guerra", data: { k: s.slug } })}${act("load", "", { ic: "quill-ink", tip: "Editar", data: { k: s.slug } })}${act("send", "", { ic: "save", tip: "Exportar a un archivo", data: { k: s.slug } })}${act("drop", "", { ic: "trash-can", tip: "Borrar", data: { k: s.slug } })}</span></li>`).join("")}</ul>` : `<p>Aún no has hecho ninguno. Monta la mesa en la pestaña Mapa, crea aquí un escenario y pulsa «Leer la mesa»: se guardan piezas, criaturas y contadores.</p>`}<div class="fg-row wrap">${act("fresh", "Escenario nuevo", { ic: "scroll-unfurled", cls: "go" })}${act("base", "Partir de uno del manual", { ic: "open-book" })}${act("bring", "Importar", { ic: "cargo-crate" })}</div></section>`;
  }
  editor() {
    const d = this.d, g = d.game, mobs = [["", "Nadie: solo aviso"], ...CAT[g].creatures.map((c) => [c.slug, c.name])], n = (k) => d.layout.filter((l) => l[0] === k).length;
    return `<section><div class="fg-fields"><label>Nombre <input type="text" name="d.name" value="${esc(d.name)}"></label></div><label class="fg-block">Preparación <textarea name="d.setup" rows="4" placeholder="Qué hay en la mesa y dónde empieza cada banda">${esc(d.setup)}</textarea></label><label class="fg-block">Reglas especiales, una por línea <textarea name="d.rules" rows="4">${esc(d.rules.join("\n"))}</textarea></label></section>
    <section><h2>Mesa guardada</h2><p>${d.pieces?.length || d.layout.length ? `${d.table?.w ?? 3} × ${d.table?.h ?? 3} pies, ${many(d.pieces?.length ?? 0, "pieza", "piezas")}, ${many(n("c"), "criatura", "criaturas")} y ${many(n("t"), "contador", "contadores")}.` : "Vacía: se usará la mesa que haya abierta."}</p>${act("grab", "Leer la mesa abierta", { ic: "position-marker" })}
      <div class="fg-fields two"><label>${GAMES[g].loot} al azar <select name="d.std">${opt([["todo", "Reparto normal del manual"], ["sinCentral", "Normal, sin el central"], ["no", "Solo los colocados en la mesa"]], d.std)}</select></label>${g === "sg" ? `<label>Punto objetivo <select name="d.target">${opt([["centro", "El centro"], ["botin", "El botín más cercano"]], d.target)}</select></label>` : ""}</div></section>
    <section><h2>Sucesos</h2>${d.events.map((e, i) => `<fieldset class="fg-event"><legend>Suceso ${i + 1}</legend><div class="fg-fields two"><label>Cuándo <select name="d.events.${i}.when">${opt(WHEN, e.when)}</select></label><label>Solo el turno <input type="number" min="0" name="d.events.${i}.turn" value="${e.turn ?? 0}" title="0 = todos"></label></div><label class="fg-block">Qué ocurre <input type="text" name="d.events.${i}.text" value="${esc(e.text)}" placeholder="Se abre la cripta y algo sale de ella"></label><div class="fg-fields three"><label>Aparece <select name="d.events.${i}.who">${opt(mobs, e.spawn?.[0] ?? "")}</select></label>${e.spawn ? `<label>Cuántos <input type="number" min="1" max="12" name="d.events.${i}.n" value="${e.spawn[1]}"></label><label>Dónde <select name="d.events.${i}.at">${opt(WHERE, String(e.at ?? "borde"))}</select></label>` : ""}</div><div class="fg-row"><label class="fg-in">Con 1d20 de <input type="number" min="0" max="20" name="d.events.${i}.min" value="${e.min ?? 0}" title="0 = siempre"> o más</label><label class="chk"><input type="checkbox" name="d.events.${i}.once" ${e.once ? "checked" : ""}> Una sola vez</label>${act("cut", "", { ic: "trash-can", tip: "Quitar el suceso", data: { k: "events", n: i } })}</div></fieldset>`).join("")}${act("add", "Añadir suceso", { ic: "hourglass", data: { k: "events" } })}</section>
    <section><h2>Experiencia y ${GAMES[g].loot.toLowerCase()}</h2>${d.xp.map(([v, t], i) => `<div class="fg-row"><input type="number" class="fg-short" name="d.xp.${i}.0" value="${v}" aria-label="Puntos"><input type="text" name="d.xp.${i}.1" value="${esc(t)}" placeholder="Por cerrar el portal" aria-label="Motivo">${act("cut", "", { ic: "trash-can", tip: "Quitar", data: { k: "xp", n: i } })}</div>`).join("")}${act("add", "Añadir experiencia", { ic: "laurel-crown", data: { k: "xp" } })}<label class="fg-block">Nota sobre ${GAMES[g].loot.toLowerCase()} <input type="text" name="d.loot" value="${esc(d.loot)}"></label></section>`;
  }
}
