/** Mesa de guerra: escena, escenografía, escenario, contadores y despliegue. */
import { ID, GAMES, CAT, icon, esc, SCENARIOS, encounterTable, CREATURE } from "./config.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import * as A from "./actions.mjs";
import * as M from "./match.mjs";
import { Panel, act, opt } from "./app.mjs";
import { d20, say, face, warn, info, confirm, pick, setting } from "./ui.mjs";
import { GROUNDS, PLANS, createTable, generate, scaleCheck, fitScale, piecesToDrawings } from "./maps.mjs";
import { t as tr, registraDatos } from "./i18n.mjs";

const rnd = (a, b) => a + Math.random() * (b - a);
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
  if (s.slug === "valla") for (const [x, y, w, h] of [[0, -8, 16, 0.25], [0, 8, 16, 0.25], [-8, -4.8, 0.25, 6.4], [-8, 4.8, 0.25, 6.4], [8, -4.8, 0.25, 6.4], [8, 4.8, 0.25, 6.4]]) draws.push(B.drawingData(G.box(at(x, y), w, h), "bajo", { height: 2, cover: "ligera", name: tr("frostgrave.UI.VallaElectrica") }));
  if (s.slug === "pecio") { const T = B.table(), top = T.y0 - c.y, bot = T.y1 - c.y; for (const [a, b] of [[top, -8.9], [-7.1, -0.9], [0.9, 7.1], [8.9, bot]]) draws.push(B.drawingData(G.box(at(0, (a + b) / 2), 0.5, b - a), "ruina", { block: true, solid: true, name: tr("frostgrave.UI.Mamparo") })); }
  if (s.slug === "luna") { const T = B.table(), d = T.x1 - T.x0; for (const a of [45, 135]) draws.push(B.drawingData(G.box(c, d * 1.38, 2, a), "lava", { lava: true, name: tr("frostgrave.UI.Lava2") })); }
  if (s.slug === "vagoneta") { const T = B.table(); draws.push(B.drawingData(G.box(c, T.x1 - T.x0, 1), "marca", { name: tr("frostgrave.UI.Via") })); }
  if (["museo"].includes(s.slug)) for (const [x, y, w, h] of [[-3.5, -6, 5, 0.5], [3.5, 6, 5, 0.5], [6, -3.5, 0.5, 5], [-6, 3.5, 0.5, 5]]) draws.push(B.drawingData(G.box(at(x, y), w, h), "ruina", { block: true, height: 3, name: tr("frostgrave.UI.MuroRoto") }));
  draws.push(...piecesToDrawings(s.pieces));
  if (draws.length) await canvas.scene.createEmbeddedDocuments("Drawing", draws);
  if (loot.length) await M.placeLoot(loot);
  for (const [k, x, y, v] of s.layout ?? []) if (k === "c") await M.REMOTE.summon({ g: s.game, slug: v, n: 1, p: at(x, y) });
}
/** Contadores al azar cumpliendo las distancias del manual. */
export async function layLoot(g, players, { central = true, kind = null, nearOnly = false } = {}) {
  const T = B.table(), c = B.center(), laid = B.loots().map(B.posOf), miss = { n: 0 };
  let put = [], out = [];
  const ok = (p, d) => !put.some((q) => G.dist(p, q) < d);
  const add = (k, p) => { put.push(p); out.push({ kind: k, ...p, locked: g === "sg" }); };
  const tryPut = (k, gen, d, test = () => true) => { for (let i = 0; i < 300; i++) { const p = gen(); if (ok(p, d) && test(p)) return add(k, p); } miss.n++; };
  const inside = (m) => () => ({ x: rnd(T.x0 + m, T.x1 - m), y: rnd(T.y0 + m, T.y1 - m) });
  for (let turn = 0; turn < 40; turn++) { // si un reparto se atasca, se empieza de nuevo
    put = [...laid]; out = []; miss.n = 0;
    if (g === "fg1") for (let i = 0; i < players * 3; i++) tryPut("tesoro", inside(9), 6);
    if (g === "fg2") {
      if (central) add("central", c);
      for (let i = 0; i < players; i++) tryPut("tesoro", () => G.polar(c, Math.random() * 360, rnd(6, 8)), 6);
      if (!nearOnly) for (let i = 0; i < players; i++) tryPut("tesoro", inside(9), 6);
    }
    if (g === "sg") {
      if (central) { if (!kind) { const r = await d20("sg"); kind = r.fgDie <= 10 ? "datos" : "fisico"; await say({ g, title: tr("frostgrave.UI.BotinCentral"), rolls: [r], body: `${face(r.fgDie)}<p>${kind === "datos" ? "1-10: datos" : tr("frostgrave.UI.N1120Fisico")}.</p>` }); } add(kind, c); }
      const half = [(p) => p.y < c.y, (p) => p.y > c.y, (p) => p.x > c.x, (p) => p.x < c.x];
      for (const k of ["fisico", "datos"]) for (let i = 0; i < players; i++) tryPut(k, inside(1), 6, half[i % 4]);
    }
    if (!miss.n) break;
  }
  if (miss.n) warn("No hay sitio para todos los contadores: coloca el resto a mano.");
  await M.placeLoot(out);
}
const FEET = [[2, "2 pies · 60 cm"], [2.5, "2,5 pies · 75 cm"], [3, "3 pies · 90 cm"], [4, "4 pies · 120 cm"], [6, "6 pies · 180 cm"]];
const SIDES = ["Abajo", "Arriba", "Izquierda", "Derecha"];
/** Despliega una banda en su borde: a 3″ (2.ª ed.), 6″ (1.ª ed.) o 2″ (Stargrave), lejos de las esquinas. */
export async function deploy(band, side) {
  const g = band.system.game, T = B.table(), depth = { fg2: 3, fg1: 6, sg: 2 }[g], corner = g === "fg1" ? 1 : 6.5;
  const list = band.members.filter((m) => !["muerto", "reserva"].includes(m.system.camp.fate) && !m.system.camp.miss && !m.system.state.out && !B.tokenOf(m));
  const z = B.base() + 0.1, rows = Math.max(1, Math.floor((depth - 0.1) / z)), per = Math.ceil(list.length / rows), len = (side < 2 ? T.x1 - T.x0 : T.y1 - T.y0) - corner * 2, gap = Math.min(2.4, len / Math.max(1, per)), docs = [];
  for (const [i, m] of list.entries()) {
    const row = i % rows, col = Math.floor(i / rows) - (per - 1) / 2, a = z / 2 + 0.05 + row * z, b = col * gap, c = B.center();
    const p = [{ x: c.x + b, y: T.y1 - a }, { x: c.x + b, y: T.y0 + a }, { x: T.x0 + a, y: c.y + b }, { x: T.x1 - a, y: c.y + b }][side], d = (await m.getTokenDocument()).toObject();
    Object.assign(d, B.xyFor(d, p));
    docs.push(d);
  }
  if (docs.length) await canvas.scene.createEmbeddedDocuments("Token", docs);
  return docs.length;
}
export class TableApp extends Panel {
  static DEFAULT_OPTIONS = {
    id: "fg-table", classes: ["fg-table-app"], window: { title: "frostgrave.UI.MesaDeGuerra", icon: "fa-solid fa-dice-d20" }, position: { width: 620, height: 760 },
    actions: {
      newScene: async function () { const t = this.sc?.table, f = this.fgs; await createTable(this.g, { w: Number(f.w ?? t?.w ?? 3), h: Number(f.h ?? t?.h ?? 3), ground: f.ground || t?.ground || undefined, name: this.sc ? `${GAMES[this.g].short}: ${this.sc.name}` : "" }); this.render(); },
      scatter: async function () { info(`${(await generate(this.g, { plan: this.fgs.plan, density: Number(this.fgs.density ?? 1) })).length} piezas colocadas.`); },
      quick: async function () {
        if (this.bands.length > SIDES.length) return warn("Marca cuatro bandas como mucho: una por borde.");
        const run = (k) => this.options.actions[k].call(this, null, { dataset: {} });
        await run("newScene");
        if (!this.sc?.pieces?.length) await run("scatter");
        await run("lay");
        if (this.bands.length) await run("deploy");
        this.render();
      },
      unmission: function () { this.fgs.mission = ""; this.render(); },
      workshop: async function () { (await import("./workshop.mjs")).WorkshopApp.open(); },
      fit: async function () { await fitScale(Number(this.fgs.w ?? 3)); this.render(); },
      clear: async function () { if (await confirm(tr("frostgrave.UI.VaciarLaMesa"), tr("frostgrave.UI.SeBorranEscenografiaContadoresCriaturasY"), { g: this.g })) { const s = canvas.scene; await s.deleteEmbeddedDocuments("Drawing", s.drawings.filter((d) => B.flag(d).piece).map((d) => d.id)); await s.deleteEmbeddedDocuments("Token", s.tokens.map((t) => t.id)); } },
      random: async function () { const r = await d20(this.g), s = CAT[this.g].scenarios.find((x) => r.fgDie >= x.roll[0] && r.fgDie <= x.roll[1]); this.fgs.scenario = s.slug; await say({ g: this.g, title: s.name, sub: tr("frostgrave.UI.EscenarioAlAzar"), rolls: [r], body: `${face(r.fgDie)}<p>${esc(s.setup)}</p>`, img: icon("treasure-map") }); this.render(); },
      lay: async function () {
        const s = this.sc, n = Math.max(2, this.bands.length);
        if (B.loots().length && !(await confirm(tr("frostgrave.UI.ColocarContadores"), tr("frostgrave.UI.YaHayContadoresEnLaMesa"), { g: this.g }))) return;
        if (s) await layScenario(s);
        if (!s || s.std !== "no") await layLoot(this.g, n, { central: !s || s.std === "todo", kind: s?.central ?? null });
        else if (s.slug === "mausoleo") for (let i = 0; i < n; i++) { const p = A.freeSpot(G.polar(B.center(), Math.random() * 360, this.g === "fg2" ? 8 : 11), 0.5); await M.placeLoot([{ kind: "tesoro", ...p }]); await M.REMOTE.summon({ g: this.g, slug: "esqueleto", n: this.g === "fg1" ? 2 : 1, p: G.polar(p, 90, 1.2) }); }
        else if (s.slug === "vagoneta") await layLoot("fg2", n, { central: false, nearOnly: true });
        else if (s.slug === "boveda") await M.placeLoot(Array.from({ length: n * 2 }, () => { const m = B.pieces().filter((p) => p.label === "Columna" && G.dist(p.poly[0], B.center()) > 5); const q = m[Math.floor(Math.random() * m.length)].poly[0]; return { kind: "datos", x: q.x + 0.5, y: q.y, locked: true }; }));
      },
      deploy: async function () {
        if (this.bands.length > SIDES.length) return warn("Marca cuatro bandas como mucho: una por borde.");
        const order = [];
        for (const b of this.bands) { const r = await d20(this.g); order.push([b, r.fgDie, r]); }
        order.sort((a, b) => b[1] - a[1]);
        await say({ g: this.g, title: tr("frostgrave.UI.EleccionDeBorde"), rolls: order.map((o) => o[2]), body: order.map(([b, v], i) => `<div class="fg-roll">${face(v)}<div class="fg-who"><b>${esc(b.name)}</b><small>${SIDES[Number(this.fgs[`side-${b.id}`] ?? i)]}</small></div></div>`).join("") });
        for (const [i, [b]] of order.entries()) await deploy(b, Number(this.fgs[`side-${b.id}`] ?? i));
      },
      start: async function () { const l = this.bands.filter((b) => B.figures().some((t) => t.actor.side === b.id)); if (!l.length) return warn("Despliega al menos una banda."); if (new Set(l.map((b) => b.system.game)).size > 1) return warn("Las bandas deben ser de la misma ambientación."); await M.start(l, { scenario: this.fgs.scenario ?? "", unwanted: !!this.fgs.unwanted, mission: this.fgs.mission ?? "" }); this.close(); },
      stop: async function () { if (await confirm("Terminar", tr("frostgrave.UI.TerminarLaPartidaAhora"), { g: this.g })) { await M.stop(); this.render(); } },
      encounter: function () { return A.encounter(this.g); },
      attention: function () { return M.unwanted(M.get().turn); },
      creature: async function () { const l = CAT[this.g].creatures, k = await pick(tr("frostgrave.UI.ColocaUnaCriatura"), l.map((c) => ({ value: c.slug, label: c.name, img: icon(c.img), hint: c.family })), { g: this.g }); if (!k) return; const p = await B.pointTool({ x: 0, y: 0, width: 0, height: 0, actor: { system: { game: this.g } } }, { range: 999, rad: 0.5, title: CREATURE(this.g, k).name }); if (p) await M.REMOTE.summon({ g: this.g, slug: k, n: 1, p }); },
      loot1: async function () { const k = this.g === "sg" ? await pick(tr("frostgrave.UI.QueContador"), [{ value: "fisico", label: tr("frostgrave.UI.BotinFisico") }, { value: "datos", label: tr("frostgrave.UI.BotinDeDatos") }], { g: this.g }) : await pick(tr("frostgrave.UI.QueContador"), [{ value: "tesoro", label: tr("frostgrave.UI.Tesoro") }, { value: "central", label: tr("frostgrave.UI.TesoroCentral") }], { g: this.g }); if (!k) return; const p = await B.pointTool({ x: 0, y: 0, width: 0, height: 0, actor: { system: { game: this.g } } }, { range: 999, rad: 0.4, title: tr("frostgrave.UI.ColocaElContador"), reject: (q) => (B.loots().some((l) => G.dist(q, B.posOf(l)) < 6) ? tr("frostgrave.UI.AMenosDe6DeOtro") : null) }); if (p) await M.placeLoot([{ kind: k, ...p, locked: this.g === "sg" }]); },
    },
  };
  fgs = {};
  get g() { return setting("game"); }
  get gameKey() { return this.g; }
  get sc() { return SCENARIOS.find((s) => s.game === this.g && s.slug === this.fgs.scenario) ?? null; }
  get all() { return game.actors.filter((a) => a.type === "band" && a.system.game === this.g); }
  /** Sin tocar nada juegan todas; si hay más bandas que bordes, solo las dos primeras. */
  plays(b, i) { return this.fgs[`in-${b.id}`] ?? (this.all.length <= SIDES.length || i < 2); }
  get bands() { return this.all.filter((b, i) => this.plays(b, i)); }
  async changed(k) { if (k === "game") { await game.settings.set(ID, "game", this.fgs.game); this.fgs = {}; } if (k === "scenario") { delete this.fgs.w; delete this.fgs.h; this.fgs.ground = ""; } this.render(); }
  html() {
    const g = this.g, L = GAMES[g], s = this.sc, m = M.get(), sc = scaleCheck();
    return `<div class="fg-scroll" data-scroll="table">
    <section class="fg-games">${Object.values(GAMES).map((x) => `<label class="gm-${x.key} ${x.key === g ? "on" : ""}"><input type="radio" name="game" value="${x.key}" ${x.key === g ? "checked" : ""}><b>${esc(x.short)}</b></label>`).join("")}</section>
    ${m.active ? `<section><h2>${tr("frostgrave.UI.PartidaEnCurso")}</h2><p>${tr("frostgrave.UI.TurnoPP2", { p: m.turn || "–", p2: m.scene === canvas.scene?.id ? "" : tr("frostgrave.UI.SeJuegaEnOtraEscena") })}</p>${act("stop", tr("frostgrave.UI.TerminarLaPartida"), { ic: "checkered-flag" })}</section>` : ""}
    ${this.fgs.mission ? `<p class="fg-state abierta">${tr("frostgrave.UI.MisionDeCampana")} <b>${esc(this.fgs.mname ?? "")}</b> ${act("unmission", "Desvincular")}</p>` : ""}
    <section><h2>${tr("frostgrave.UI.N1Escenario")}</h2><div class="fg-row"><select name="scenario" aria-label="${tr("frostgrave.UI.Escenario")}">${opt([["", tr("frostgrave.UI.PartidaEstandar")], ...CAT[g].scenarios.map((x) => [x.slug, x.custom ? `${x.name} (propio)` : `${x.name} (p. ${x.page})`])], this.fgs.scenario ?? "")}</select>${act("random", tr("frostgrave.UI.AlAzar"), { ic: "rolling-dices" })}</div>
    ${s && (s.setup || s.rules.length || s.xp.length || s.loot) ? `<div class="fg-note"><p>${esc(s.setup)}</p><ul>${s.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>${s.xp.length ? `<p><b>${tr("frostgrave.UI.Experiencia2")}</b> ${s.xp.map(([v, t]) => `+${v} ${esc(t)}`).join(" · ")}</p>` : ""}${s.loot ? `<p><b>${L.loot}:</b> ${esc(s.loot)}</p>` : ""}</div>` : ""}
    </section>
    <section><h2>${tr("frostgrave.UI.N2Mesa")}</h2>${canvas.scene ? `<p class="fg-scale ${sc.ok ? "" : "bad"}"><b>${esc(canvas.scene.name)}</b> ${sc.text}${sc.ok ? "" : ` ${act("fit", tr("frostgrave.UI.AjustarEscala"))}`}</p>` : ""}
      <div class="fg-fields two"><label>${tr("frostgrave.UI.Ancho")} <select name="w">${opt(FEET, this.fgs.w ?? s?.table?.w ?? 3)}</select></label><label>${tr("frostgrave.UI.Alto")} <select name="h">${opt(FEET, this.fgs.h ?? s?.table?.h ?? 3)}</select></label><label>${tr("frostgrave.UI.Suelo")} <select name="ground">${opt([["", s?.table ? tr("frostgrave.UI.ElDelEscenario") : tr("frostgrave.UI.ElDeLaAmbientacion")], ...GROUNDS[g]], this.fgs.ground ?? "")}</select></label><label>${tr("frostgrave.UI.Escenografia")} <select name="plan">${opt(Object.entries(PLANS), this.fgs.plan ?? "ruinas")}</select></label></div>
      <div class="fg-row">${act("quick", tr("frostgrave.UI.MontarTodo"), { ic: "treasure-map", cls: "go", off: m.active, tip: tr("frostgrave.UI.CreaLaMesaReparteEscenografiaColoca") })}${act("workshop", tr("frostgrave.UI.TallerDeMapas"), { ic: "position-marker" })}</div>
      <details><summary>${tr("frostgrave.UI.PasoAPaso")}</summary><div class="fg-row wrap">${act("newScene", tr("frostgrave.UI.CrearLaMesa"), { ic: "treasure-map" })}${act("scatter", tr("frostgrave.UI.RepartirEscenografia"), { ic: "stone-wall", off: !canvas.scene })}${act("lay", tr("frostgrave.UI.ColocarPYPiezas", { p: g === "sg" ? tr("frostgrave.UI.Botin") : tr("frostgrave.UI.Tesoros") }), { ic: "open-treasure-chest", off: !canvas.scene })}${act("loot1", tr("frostgrave.UI.ContadorSuelto"), { ic: "swap-bag", off: !canvas.scene })}${act("clear", "Vaciar", { ic: "broom", off: !canvas.scene })}</div></details></section>
    <section><h2>3. ${g === "sg" ? "Tripulaciones" : "Bandas"}</h2>${this.all.length ? this.all.map((b, i) => `<label class="fg-band" style="--band:${b.system.color}"><input type="checkbox" name="in-${b.id}" ${this.plays(b, i) ? "checked" : ""}><img src="${esc(b.img)}" alt=""><b>${esc(b.name)}</b><small>${b.members.length} figuras</small><select name="side-${b.id}">${opt(SIDES.map((x, n) => [n, x]), this.fgs[`side-${b.id}`] ?? i % 4)}</select></label>`).join("") : `<p>${tr("frostgrave.UI.NoHayNingunaDeShortCreala", { short: esc(L.short) })}</p>`}<div class="fg-row">${act("deploy", "Desplegar", { ic: "three-friends", off: !this.bands.length })}</div></section>
    <section><h2>${tr("frostgrave.UI.N4AJugar")}</h2>${g === "sg" ? `<label class="chk"><input type="checkbox" name="unwanted" ${this.fgs.unwanted ? "checked" : ""}> ${tr("frostgrave.UI.AtencionIndeseadaAlFinalDeCada")}</label>` : ""}${act("start", tr("frostgrave.UI.EmpezarLaPartida"), { ic: "crossed-swords", cls: "go", off: m.active })}
    <h3>${tr("frostgrave.UI.AyudasDelDirector")}</h3><div class="fg-row wrap">${act("creature", tr("frostgrave.UI.ColocarCriatura"), { ic: "paw-print" })}${act("encounter", tr("frostgrave.UI.EncuentroAleatorio2"), { ic: "rolling-dices" })}${g === "sg" ? act("attention", tr("frostgrave.UI.AtencionIndeseada"), { ic: "pirate-skull" }) : ""}</div></section></div>`;
  }
}
export { encounterTable };

registraDatos({ SIDES });
