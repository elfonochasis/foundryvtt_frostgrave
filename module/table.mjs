/** Mesa de guerra: escena, escenografía, escenario, contadores y despliegue. */
import { ID, GAMES, CAT, icon, esc, SCENARIOS, encounterTable, CREATURE } from "./config.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import * as A from "./actions.mjs";
import * as M from "./match.mjs";
import { Panel, act, opt } from "./app.mjs";
import { d20, say, face, warn, info, confirm, pick, setting } from "./ui.mjs";
import { spawn } from "./socket.mjs";

const PX = 100, MAPS = { fg2: "mesa-hielo", fg1: "mesa-ruinas", sg: "mesa-puerto" };
const level = () => Scene.implementation.metadata?.defaultLevelId;
/** Escena a escala: una casilla = una pulgada. En Foundry 14 el fondo va en el nivel de la escena. */
export async function createTable(g, feet = 3, src = "") {
  const bg = src || `systems/${ID}/assets/${MAPS[g]}.webp`, L = level();
  const s = await Scene.implementation.create({
    name: `${GAMES[g].short}: mesa de ${feet}′`, width: feet * 12 * PX, height: feet * 12 * PX, padding: 0.08,
    ...(L ? { levels: [{ _id: L, name: "Mesa", background: { src: bg, color: "#1b2228" } }], initialLevel: L } : { background: { src: bg }, backgroundColor: "#1b2228" }),
    grid: { type: 0, size: PX, distance: 1, units: "in", alpha: 0 }, tokenVision: false, fog: L ? { mode: 0 } : { exploration: false }, environment: { globalLight: { enabled: true } }, flags: { [ID]: { table: g } },
  });
  await s.view();
  return s;
}
const rnd = (a, b) => a + Math.random() * (b - a);
/** Escenografía al azar: mucho terreno, como pide el manual. Solo dibuja piezas; muévelas a tu gusto. */
export async function scatter(g, density = 1) {
  const T = B.table(), W = T.x1 - T.x0, H = T.y1 - T.y0, n = Math.round((W * H * density) / 58), used = B.pieces().map((p) => ({ x: p.poly.reduce((a, q) => a + q.x, 0) / p.poly.length, y: p.poly.reduce((a, q) => a + q.y, 0) / p.poly.length, r: 2 })), out = [], c = B.center();
  for (let i = 0, tries = 0; i < n && tries < 900; tries++) {
    const k = Math.random(), r = k < 0.45 ? 2.6 : k < 0.7 ? 1.8 : 1.5, p = { x: rnd(T.x0 + r + 0.5, T.x1 - r - 0.5), y: rnd(T.y0 + r + 2.5, T.y1 - r - 2.5) };
    if (G.dist(p, c) < r + 1 || used.some((u) => G.dist(u, p) < u.r + r + 1)) continue;
    used.push({ ...p, r });
    i++;
    const a = Math.floor(rnd(0, 24)) * 15;
    if (k < 0.45) {
      const l1 = rnd(3, 4.6), l2 = rnd(2, 3.6), P = (dx, dy) => { const q = G.polar(p, a, dx); return G.polar(q, a + 90, dy); };
      if (g === "sg" && k < 0.2) out.push(B.drawingData(G.box(p, rnd(3, 4.4), rnd(1.6, 2.2), a), "edificio", { block: true, height: 2, name: "Contenedor" }));
      else { out.push(B.drawingData(G.box(P(0, -l2 / 2), l1, 0.5, a), "ruina", { block: true, height: 3, name: "Muro en ruinas" })); out.push(B.drawingData(G.box(P(-l1 / 2 + 0.25, 0.25), 0.5, l2, a), "ruina", { block: true, height: 3, name: "Muro en ruinas" })); }
    } else if (k < 0.7) out.push(B.drawingData(blob(p, r), "escombro", { rough: true, name: "Terreno difícil" }));
    else if (k < 0.88) out.push(B.drawingData(G.box(p, rnd(2.2, 3.4), 0.45, a), "bajo", { height: 1, cover: "pesada", name: "Muro bajo" }));
    else out.push(B.drawingData(blob(p, 1), "maleza", { cover: "ligera", rough: true, name: g === "sg" ? "Matorral" : "Zarzas heladas" }));
  }
  await canvas.scene.createEmbeddedDocuments("Drawing", out);
  return out.length;
}
const blob = (p, r) => Array.from({ length: 11 }, (_, i) => G.polar(p, (i / 11) * 360, r * rnd(0.75, 1.1)));
export const KIT = [
  ["ruina", "Muro alto (3″)", (p, a) => G.box(p, 4, 0.5, a), { block: true, height: 3 }], ["edificio", "Edificio o contenedor", (p, a) => G.box(p, 4, 3, a), { block: true, height: 3 }], ["bajo", "Muro bajo (1″)", (p, a) => G.box(p, 3, 0.45, a), { height: 1, cover: "pesada" }],
  ["escombro", "Terreno difícil", (p) => blob(p, 2), { rough: true }], ["maleza", "Maleza (cobertura ligera)", (p) => blob(p, 1.2), { rough: true, cover: "ligera" }], ["agua", "Agua poco profunda", (p) => blob(p, 2.5), { rough: true }], ["agua", "Agua profunda", (p) => blob(p, 2.5), { rough: true, deep: true }], ["lava", "Lava", (p) => blob(p, 2), { lava: true }],
];
/** Casa con una puerta en cada muro. */
function house(p, w, h, name) {
  const g = 1.3, out = [], T = 0.4;
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const lx = (w - g) / 2, ly = (h - g) / 2;
    out.push(B.drawingData(G.box({ x: p.x + e * (g / 2 + lx / 2), y: p.y + (s * h) / 2 }, lx, T), "ruina", { block: true, height: 3, name }));
    out.push(B.drawingData(G.box({ x: p.x + (s * w) / 2, y: p.y + e * (g / 2 + ly / 2) }, T, ly), "ruina", { block: true, height: 3, name }));
  }
  return out;
}
/** Coloca las piezas que pide el escenario. */
export async function layScenario(s) {
  const c = B.center(), at = (x, y) => ({ x: c.x + x, y: c.y + y }), draws = [], loot = [];
  for (const [k, x, y, v, a, b] of s.layout ?? []) {
    if (k === "h") draws.push(...house(at(x, y), a, b, v));
    if (k === "m") draws.push(B.drawingData(B.circlePoly(at(x, y), a ?? 0.7), v === "Agujero" ? "marca" : "marca", { label: v, name: v }, { text: v }));
    if (k === "z") draws.push(B.drawingData(B.circlePoly(at(x, y), a), b ?? "agua", { rough: true, deep: b === "agua", name: v }));
    if (k === "t") loot.push({ kind: v, ...at(x, y), locked: ["datos", "fisico"].includes(v) });
  }
  if (s.slug === "valla") for (const [x, y, w, h] of [[0, -8, 16, 0.25], [0, 8, 16, 0.25], [-8, -4.8, 0.25, 6.4], [-8, 4.8, 0.25, 6.4], [8, -4.8, 0.25, 6.4], [8, 4.8, 0.25, 6.4]]) draws.push(B.drawingData(G.box(at(x, y), w, h), "bajo", { height: 2, cover: "ligera", name: "Valla eléctrica" }));
  if (s.slug === "pecio") { const T = B.table(), top = T.y0 - c.y, bot = T.y1 - c.y; for (const [a, b] of [[top, -8.9], [-7.1, -0.9], [0.9, 7.1], [8.9, bot]]) draws.push(B.drawingData(G.box(at(0, (a + b) / 2), 0.5, b - a), "ruina", { block: true, solid: true, name: "Mamparo" })); }
  if (s.slug === "luna") { const T = B.table(), d = T.x1 - T.x0; for (const a of [45, 135]) draws.push(B.drawingData(G.box(c, d * 1.38, 2, a), "lava", { lava: true, name: "Lava" })); }
  if (s.slug === "vagoneta") { const T = B.table(); draws.push(B.drawingData(G.box(c, T.x1 - T.x0, 1), "marca", { name: "Vía" })); }
  if (["museo"].includes(s.slug)) for (const [x, y, w, h] of [[-3.5, -6, 5, 0.5], [3.5, 6, 5, 0.5], [6, -3.5, 0.5, 5], [-6, 3.5, 0.5, 5]]) draws.push(B.drawingData(G.box(at(x, y), w, h), "ruina", { block: true, height: 3, name: "Muro roto" }));
  if (draws.length) await canvas.scene.createEmbeddedDocuments("Drawing", draws);
  if (loot.length) await M.placeLoot(loot);
  for (const [k, x, y, v] of s.layout ?? []) if (k === "c") await M.REMOTE.summon({ g: s.game, slug: v, n: 1, p: at(x, y) });
}
/** Contadores al azar cumpliendo las distancias del manual. */
export async function layLoot(g, players, { central = true, kind = null, nearOnly = false } = {}) {
  const T = B.table(), c = B.center(), put = B.loots().map(B.posOf), out = [], ok = (p, d) => !put.some((q) => G.dist(p, q) < d);
  const add = (k, p) => { put.push(p); out.push({ kind: k, ...p, locked: g === "sg" }); };
  const tryPut = (k, gen, d, test = () => true) => { for (let i = 0; i < 900; i++) { const p = gen(); if (ok(p, d) && test(p)) return add(k, p); } warn("No hay sitio para todos los contadores: coloca el resto a mano."); };
  const inside = (m) => () => ({ x: rnd(T.x0 + m, T.x1 - m), y: rnd(T.y0 + m, T.y1 - m) });
  if (g === "fg1") for (let i = 0; i < players * 3; i++) tryPut("tesoro", inside(9), 6);
  if (g === "fg2") {
    if (central) add("central", c);
    for (let i = 0; i < players; i++) tryPut("tesoro", () => G.polar(c, Math.random() * 360, rnd(6, 8)), 6);
    if (!nearOnly) for (let i = 0; i < players; i++) tryPut("tesoro", inside(9), 6);
  }
  if (g === "sg") {
    if (central) { let k = kind; if (!k) { const r = await d20("sg"); k = r.fgDie <= 10 ? "datos" : "fisico"; await say({ g, title: "Botín central", rolls: [r], body: `${face(r.fgDie)}<p>${k === "datos" ? "1-10: datos" : "11-20: físico"}.</p>` }); } add(k, c); }
    const half = [(p) => p.y < c.y, (p) => p.y > c.y, (p) => p.x > c.x, (p) => p.x < c.x];
    for (const k of ["fisico", "datos"]) for (let i = 0; i < players; i++) tryPut(k, inside(1), 6, half[i % 4]);
  }
  await M.placeLoot(out);
}
const SIDES = ["Abajo", "Arriba", "Izquierda", "Derecha"];
/** Despliega una banda en su borde: a 3″ (2.ª ed.), 6″ (1.ª ed.) o 2″ (Stargrave), lejos de las esquinas. */
export async function deploy(band, side) {
  const g = band.system.game, T = B.table(), depth = { fg2: 3, fg1: 6, sg: 2 }[g], corner = g === "fg1" ? 1 : 6.5;
  const list = band.members.filter((m) => !["muerto", "reserva"].includes(m.system.camp.fate) && !m.system.camp.miss && !m.system.state.out && !B.tokenOf(m));
  const rows = Math.max(1, Math.floor((depth - 0.1) / 1.1)), per = Math.ceil(list.length / rows), len = (side < 2 ? T.x1 - T.x0 : T.y1 - T.y0) - corner * 2, gap = Math.min(2.4, len / Math.max(1, per)), docs = [];
  for (const [i, m] of list.entries()) {
    const row = i % rows, col = Math.floor(i / rows) - (per - 1) / 2, a = 0.55 + row * 1.1, b = col * gap, c = B.center();
    const p = [{ x: c.x + b, y: T.y1 - a }, { x: c.x + b, y: T.y0 + a }, { x: T.x0 + a, y: c.y + b }, { x: T.x1 - a, y: c.y + b }][side], d = (await m.getTokenDocument()).toObject();
    Object.assign(d, B.xyFor(d, p));
    docs.push(d);
  }
  if (docs.length) await canvas.scene.createEmbeddedDocuments("Token", docs);
  return docs.length;
}
export class TableApp extends Panel {
  static DEFAULT_OPTIONS = {
    id: "fg-table", classes: ["fg-table-app"], window: { title: "Mesa de guerra", icon: "fa-solid fa-dice-d20" }, position: { width: 620, height: 760 },
    actions: {
      newScene: async function () { await createTable(this.g, Number(this.fgs.feet ?? 3), this.fgs.src ?? ""); this.render(); },
      scatter: async function () { info(`${await scatter(this.g, Number(this.fgs.density ?? 1))} piezas colocadas. Puedes moverlas con la herramienta de dibujo.`); },
      clear: async function () { if (await confirm("Vaciar la mesa", "Se borran escenografía, contadores, criaturas y figuras de esta escena. Las hojas de las bandas no cambian.", { g: this.g })) { const s = canvas.scene; await s.deleteEmbeddedDocuments("Drawing", s.drawings.filter((d) => B.flag(d).piece).map((d) => d.id)); await s.deleteEmbeddedDocuments("Token", s.tokens.map((t) => t.id)); } },
      kit: async function (e, t) { const [key, name, make, piece] = KIT[Number(t.dataset.n)], deg = Math.floor(Math.random() * 24) * 15; const p = await B.pointTool({ x: 0, y: 0, width: 0, height: 0, actor: { system: { game: this.g } } }, { range: 999, rad: 1.5, title: `Coloca: ${name}` }); if (p) await spawn("Drawing", [B.drawingData(make(p, deg), key, { ...piece, name })]); },
      random: async function () { const r = await d20(this.g), s = CAT[this.g].scenarios.find((x) => r.fgDie >= x.roll[0] && r.fgDie <= x.roll[1]); this.fgs.scenario = s.slug; await say({ g: this.g, title: s.name, sub: "Escenario al azar", rolls: [r], body: `${face(r.fgDie)}<p>${esc(s.setup)}</p>`, img: icon("treasure-map") }); this.render(); },
      lay: async function () {
        const s = this.sc, n = Math.max(2, this.bands.length);
        if (B.loots().length && !(await confirm("Colocar contadores", "Ya hay contadores en la mesa. ¿Añadir más?", { g: this.g }))) return;
        if (s) await layScenario(s);
        if (!s || s.std !== "no") await layLoot(this.g, n, { central: !s || s.std === "todo", kind: s?.central ?? null });
        else if (s.slug === "mausoleo") for (let i = 0; i < n; i++) { const p = A.freeSpot(G.polar(B.center(), Math.random() * 360, this.g === "fg2" ? 8 : 11), 0.5); await M.placeLoot([{ kind: "tesoro", ...p }]); await M.REMOTE.summon({ g: this.g, slug: "esqueleto", n: this.g === "fg1" ? 2 : 1, p: G.polar(p, 90, 1.2) }); }
        else if (s.slug === "vagoneta") await layLoot("fg2", n, { central: false, nearOnly: true });
        else if (s.slug === "boveda") await M.placeLoot(Array.from({ length: n * 2 }, () => { const m = B.pieces().filter((p) => p.label === "Columna" && G.dist(p.poly[0], B.center()) > 5); const q = m[Math.floor(Math.random() * m.length)].poly[0]; return { kind: "datos", x: q.x + 0.5, y: q.y, locked: true }; }));
      },
      deploy: async function () {
        const order = [];
        for (const b of this.bands) { const r = await d20(this.g); order.push([b, r.fgDie, r]); }
        order.sort((a, b) => b[1] - a[1]);
        await say({ g: this.g, title: "Elección de borde", rolls: order.map((o) => o[2]), body: order.map(([b, v], i) => `<div class="fg-roll">${face(v)}<div class="fg-who"><b>${esc(b.name)}</b><small>${SIDES[Number(this.fgs[`side-${b.id}`] ?? i)]}</small></div></div>`).join("") });
        for (const [i, [b]] of order.entries()) await deploy(b, Number(this.fgs[`side-${b.id}`] ?? i));
      },
      start: async function () { const l = this.bands.filter((b) => B.figures().some((t) => t.actor.side === b.id)); if (!l.length) return warn("Despliega al menos una banda."); if (new Set(l.map((b) => b.system.game)).size > 1) return warn("Las bandas deben ser de la misma ambientación."); await M.start(l, { scenario: this.fgs.scenario ?? "", unwanted: !!this.fgs.unwanted }); this.close(); },
      stop: async function () { if (await confirm("Terminar", "¿Terminar la partida ahora?", { g: this.g })) { await M.stop(); this.render(); } },
      encounter: function () { return A.encounter(this.g); },
      attention: function () { return M.unwanted(M.get().turn); },
      creature: async function () { const l = CAT[this.g].creatures, k = await pick("Coloca una criatura", l.map((c) => ({ value: c.slug, label: c.name, img: icon(c.img), hint: c.family })), { g: this.g }); if (!k) return; const p = await B.pointTool({ x: 0, y: 0, width: 0, height: 0, actor: { system: { game: this.g } } }, { range: 999, rad: 0.5, title: CREATURE(this.g, k).name }); if (p) await M.REMOTE.summon({ g: this.g, slug: k, n: 1, p }); },
      loot1: async function () { const k = this.g === "sg" ? await pick("¿Qué contador?", [{ value: "fisico", label: "Botín físico" }, { value: "datos", label: "Botín de datos" }], { g: this.g }) : await pick("¿Qué contador?", [{ value: "tesoro", label: "Tesoro" }, { value: "central", label: "Tesoro central" }], { g: this.g }); if (!k) return; const p = await B.pointTool({ x: 0, y: 0, width: 0, height: 0, actor: { system: { game: this.g } } }, { range: 999, rad: 0.4, title: "Coloca el contador", reject: (q) => (B.loots().some((l) => G.dist(q, B.posOf(l)) < 6) ? "A menos de 6″ de otro contador" : null) }); if (p) await M.placeLoot([{ kind: k, ...p, locked: this.g === "sg" }]); },
    },
  };
  fgs = {};
  get g() { return setting("game"); }
  get gameKey() { return this.g; }
  get sc() { return SCENARIOS.find((s) => s.game === this.g && s.slug === this.fgs.scenario) ?? null; }
  get all() { return game.actors.filter((a) => a.type === "band" && a.system.game === this.g); }
  get bands() { return this.all.filter((b) => this.fgs[`in-${b.id}`] ?? true); }
  async changed(k) { if (k === "game") { await game.settings.set(ID, "game", this.fgs.game); this.fgs = {}; } if (k !== "src") this.render(); }
  html() {
    const g = this.g, L = GAMES[g], s = this.sc, m = M.get();
    return `<div class="fg-scroll" data-scroll="table">
    <section class="fg-games">${Object.values(GAMES).map((x) => `<label class="gm-${x.key} ${x.key === g ? "on" : ""}"><input type="radio" name="game" value="${x.key}" ${x.key === g ? "checked" : ""}><b>${esc(x.short)}</b></label>`).join("")}</section>
    ${m.active ? `<section><h2>Partida en curso</h2><p>Turno ${m.turn || "–"}. ${m.scene === canvas.scene?.id ? "" : "Se juega en otra escena."}</p>${act("stop", "Terminar la partida", { ic: "checkered-flag" })}</section>` : ""}
    <section><h2>1 · La mesa</h2><div class="fg-fields"><label>Lado <select name="feet">${opt([[2, "2 pies (60 cm)"], [3, "3 pies (90 cm)"], [4, "4 pies (120 cm)"]], this.fgs.feet ?? 3)}</select></label><label>Mapa propio (opcional) <input type="text" name="src" value="${esc(this.fgs.src ?? "")}" placeholder="ruta/a/tu/mapa.webp"></label></div>${act("newScene", "Crear la mesa", { ic: "treasure-map" })}
    <div class="fg-fields"><label>Escenografía <select name="density">${opt([[0.6, "Despejada"], [1, "Densa (recomendada)"], [1.5, "Laberinto"]], this.fgs.density ?? 1)}</select></label></div><div class="fg-row">${act("scatter", "Repartir escenografía", { ic: "stone-wall" })}${act("clear", "Vaciar", { ic: "broom" })}</div>
    <details><summary>Colocar piezas a mano</summary><div class="fg-row wrap">${KIT.map(([, n], i) => act("kit", n, { data: { n: i } })).join("")}</div></details></section>
    <section><h2>2 · El escenario</h2><div class="fg-row"><select name="scenario">${opt([["", "Partida estándar"], ...CAT[g].scenarios.map((x) => [x.slug, `${x.name} (p. ${x.page})`])], this.fgs.scenario ?? "")}</select>${act("random", "Al azar", { ic: "rolling-dices" })}</div>
    ${s ? `<div class="fg-note"><p>${esc(s.setup)}</p><ul>${s.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>${s.xp.length ? `<p><b>Experiencia:</b> ${s.xp.map(([v, t]) => `+${v} ${esc(t)}`).join(" · ")}</p>` : ""}${s.loot ? `<p><b>${L.loot}:</b> ${esc(s.loot)}</p>` : ""}</div>` : ""}
    <div class="fg-row">${act("lay", `Colocar ${g === "sg" ? "botín" : "tesoros"} y piezas`, { ic: "open-treasure-chest" })}${act("loot1", "Contador suelto", { ic: "swap-bag" })}</div></section>
    <section><h2>3 · ${g === "sg" ? "Tripulaciones" : "Bandas"}</h2>${this.all.length ? this.all.map((b, i) => `<label class="fg-band" style="--band:${b.system.color}"><input type="checkbox" name="in-${b.id}" ${this.fgs[`in-${b.id}`] ?? true ? "checked" : ""}><img src="${esc(b.img)}" alt=""><b>${esc(b.name)}</b><small>${b.members.length} figuras</small><select name="side-${b.id}">${opt(SIDES.map((x, n) => [n, x]), this.fgs[`side-${b.id}`] ?? i % 4)}</select></label>`).join("") : `<p>No hay ninguna de ${esc(L.short)}. Créala desde la pestaña de actores.</p>`}<div class="fg-row">${act("deploy", "Desplegar", { ic: "three-friends", off: !this.bands.length })}</div></section>
    <section><h2>4 · A jugar</h2>${g === "sg" ? `<label class="chk"><input type="checkbox" name="unwanted" ${this.fgs.unwanted ? "checked" : ""}> Atención indeseada al final de cada turno</label>` : ""}${act("start", "Empezar la partida", { ic: "crossed-swords", cls: "go", off: m.active })}
    <h3>Ayudas del director</h3><div class="fg-row wrap">${act("creature", "Colocar criatura", { ic: "paw-print" })}${act("encounter", "Encuentro aleatorio", { ic: "rolling-dices" })}${g === "sg" ? act("attention", "Atención indeseada", { ic: "pirate-skull" }) : ""}</div></section></div>`;
  }
}
export { encounterTable };
