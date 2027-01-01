/** Unión con el lienzo: medidas en pulgadas, líneas de visión, cobertura, plantillas y herramientas de colocación. */
import { ID, icon, GAMES } from "./config.mjs";
import * as G from "./geometry.mjs";
import { upToken, spawn } from "./socket.mjs";
import { artFor, packArt } from "./scenery.mjs";
import { t as tr } from "./i18n.mjs";

export const ppi = () => (canvas.scene.grid.units === "in" ? canvas.dimensions.distancePixels : canvas.dimensions.size);
export const flag = (d) => d?.flags?.[ID] ?? {};
const hex = (c) => Number.parseInt(String(c).replace("#", ""), 16) || 0;
export const colorOf = (g) => ({ fg2: "#7fd8ff", fg1: "#d9a441", sg: "#ffb52e" })[g] ?? "#7fd8ff";

/* ───────── Figuras ───────── */
/** Diámetro de peana en pulgadas. Los manuales admiten de 25 a 32 mm; la mayor se ve mejor. */
export const BASES = { 25: 1, 28: 1.1, 32: 1.25 };
export const base = () => BASES[game.settings.get(ID, "base")] ?? 1.25;
export const widthOf = (a) => (a.type === "loot" ? 1 : base() * (a.has("grande") ? 1.5 : 1));
/** Mientras una ficha se anima, d.x y d.elevation van por detrás: la posición de verdad está en _source. */
export const elev = (d) => d._source?.elevation ?? d.elevation ?? 0;
export function posOf(d) {
  const s = canvas.dimensions.size, k = ppi(), at = d._source ?? d;
  return { x: (at.x + (d.width * s) / 2) / k, y: (at.y + (d.height * s) / 2) / k, r: (Math.max(d.width, d.height) * s) / 2 / k, id: d.id };
}
export function xyFor(d, p) {
  const s = canvas.dimensions.size, k = ppi();
  return { x: Math.round(p.x * k - (d.width * s) / 2), y: Math.round(p.y * k - (d.height * s) / 2) };
}
export const table = () => { const r = canvas.dimensions.sceneRect, k = ppi(); return { x0: r.x / k, y0: r.y / k, x1: (r.x + r.width) / k, y1: (r.y + r.height) / k }; };
export const center = () => { const t = table(); return { x: (t.x0 + t.x1) / 2, y: (t.y0 + t.y1) / 2 }; };
export const clampTable = (p, r = 0.5) => { const t = table(); return { x: Math.max(t.x0 + r, Math.min(t.x1 - r, p.x)), y: Math.max(t.y0 + r, Math.min(t.y1 - r, p.y)) }; };
export const figures = () => (canvas.scene?.tokens ?? []).filter((t) => t.actor?.isFigure && !t.actor.system.state.out && !t.actor.system.state.left && t.actor.system.health.value > 0);
export const loots = () => (canvas.scene?.tokens ?? []).filter((t) => t.actor?.type === "loot");
export const tokenOf = (actor) => (actor?.isToken ? actor.token : canvas.scene?.tokens.find((t) => t.actor?.uuid === actor?.uuid)) ?? null;
/** Dos figuras son enemigas si no están en el mismo bando; las criaturas sin control no se atacan entre sí. */
export const hostile = (a, b) => { const x = a.actor.side, y = b.actor.side; return x !== y && (!!x || !!y); };
const phased = (t) => !!t.actor.fx("plane");
export const gapOf = (a, b) => G.gap(posOf(a), posOf(b));
/** Enemigos en contacto: trabados en combate. */
export const engaged = (t) => (phased(t) ? [] : figures().filter((o) => o.id !== t.id && hostile(t, o) && !phased(o) && !flag(o).possess && gapOf(t, o) <= 0.12 && Math.abs(elev(t) - elev(o)) < 1));
/** Combate entero alrededor de una figura, para disparar contra él. */
export function melee(t) {
  const out = [t], q = [t];
  while (q.length) for (const o of engaged(q.pop())) if (!out.some((x) => x.id === o.id)) { out.push(o); q.push(o); }
  return out;
}
/** Aliados que apoyan a t contra foe: en combate con foe y con nadie más. */
export const supporters = (t, foe) => engaged(foe).filter((o) => o.id !== t.id && engaged(o).length === 1 && !flag(o).noSupport && !flag(foe).noSupport);
export const immobile = (a) => !!a.fx("pinned") || !!a.fx("skip");
export const canForce = (t) => !engaged(t).length && !immobile(t.actor) && !t.actor.state?.stunned && !t.actor.system.state.stunned;

export async function moveTo(d, p, opts = {}) { return upToken(d, xyFor(d, p), opts); }
/** Recorre los puntos de un camino animando cada tramo. */
export async function walk(d, points) {
  for (const p of points.slice(1)) {
    await moveTo(d, p, { animate: true });
    const o = d.object;
    if (o?.animationContexts?.size) await Promise.race([o.movementAnimationPromise ?? Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]);
  }
}

/* ───────── Escenografía y plantillas ───────── */
export function shapeOf(d) {
  const k = ppi(), s = d.shape, w = s.width, h = s.height, rot = ((d.rotation ?? 0) * Math.PI) / 180, cx = d.x + w / 2, cy = d.y + h / 2;
  const pts = s.type === "p" ? s.points : s.type === "r" ? [0, 0, w, 0, w, h, 0, h] : Array.from({ length: 48 }, (_, i) => (i % 2 ? h / 2 + (Math.sin(((i - 1) / 48) * 2 * Math.PI) * h) / 2 : w / 2 + (Math.cos((i / 48) * 2 * Math.PI) * w) / 2));
  const poly = [];
  for (let i = 0; i < pts.length; i += 2) {
    const x = d.x + pts[i] - cx, y = d.y + pts[i + 1] - cy;
    poly.push({ x: (cx + x * Math.cos(rot) - y * Math.sin(rot)) / k, y: (cy + x * Math.sin(rot) + y * Math.cos(rot)) / k });
  }
  return { poly };
}
/** Piezas que cuentan para las reglas: {doc, poly, rough, height, solid, block, cover, key…}. */
export const pieces = () => (canvas.scene?.drawings ?? []).filter((d) => flag(d).piece).map((d) => ({ doc: d, ...shapeOf(d), ...flag(d).piece }));
export const terrain = () => pieces().filter((p) => p.rough || p.height || p.solid);
export const walls = () => { const k = ppi(); return canvas.scene.walls.filter((w) => w.move && !(w.door && w.ds === 1)).map((w) => [{ x: w.c[0] / k, y: w.c[1] / k }, { x: w.c[2] / k, y: w.c[3] / k }]); };
export const moveOpts = (a) => {
  const s = a.system, fx = (k) => !!a.fx(k), ghost = a.has("etereo") || a.has("volador") || fx("plane") || fx("burrow");
  return { fly: a.has("volador") || a.has("etereo") || fx("plane") || fx("burrow"), noRough: ghost || a.has("levita") || a.has("excavador") || a.has("agil"), noClimb: ghost || a.has("levita") || a.has("trepador") || a.has("excavador") };
};
/** Para buscar camino: lo que cuesta trepar más de lo que la figura mueve en una acción hay que rodearlo. */
export const passable = (T, a) => { const o = moveOpts(a), m = a.system.eff.move; return o.fly || o.noClimb ? T : T.map((t) => (t.height && 2 * Math.ceil(t.height) + 1 > m ? { ...t, solid: true } : t)); };
export const circlePoly = (p, r, n = 40) => Array.from({ length: n }, (_, i) => ({ x: p.x + Math.cos((i / n) * 2 * Math.PI) * r, y: p.y + Math.sin((i / n) * 2 * Math.PI) * r }));
const STYLE = {
  niebla: ["#cfe6f2", 0.75, "#eef9ff"], humo: ["#565b60", 0.85, "#2b2e31"], vapor: ["#d8dcd6", 0.7, "#ffffff"], barro: ["#5b4630", 0.6, "#35281a"], muro: ["#8fd3ee", 0.9, "#0d2430"], holo: ["#2ec4b6", 0.4, "#7ff5ea"], fuerza: ["#7fb7ff", 0.3, "#d6e8ff"],
  puente: ["#ffffff", 1, "#2b1d0f", "madera"], runa: ["#ff7a1a", 0.6, "#ffd23f"], circulo: ["#ffe9a8", 0.2, "#ffd23f"], ojo: ["#b88cff", 0.7, "#ffffff"], agua: ["#ffffff", 0.9, "#0e3040", "agua"], lava: ["#ffffff", 0.95, "#3d0c04", "lava"],
  ruina: ["#ffffff", 1, "#0d1114", "muro-*"], bajo: ["#d8cfbc", 1, "#0d1114", "muro-*"], escombro: ["#ffffff", 0.9, "#2c2b28", "escombro"], maleza: ["#ffffff", 0.9, "#17240f", "maleza"], edificio: ["#ffffff", 1, "#0d1114", "tejado-*"], marca: ["#0b1012", 0.55, "#ffffff"], adorno: ["#8a8f94", 0.6, "#2b2e31"],
};
/** Dato de Drawing a partir de un polígono en pulgadas. Con imagen propia, el relleno queda invisible y scenery.mjs la dibuja encima; extra.art la fija a mano. */
export function drawingData(poly, key, piece = {}, extra = {}) {
  const k = ppi(), xs = poly.map((p) => p.x * k), ys = poly.map((p) => p.y * k), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, [fill, alpha, stroke, tx] = STYLE[key] ?? STYLE.marca;
  const g = flag(canvas.scene).table ?? game.settings.get(ID, "game"), { art: kept, ...rules } = piece, list = extra.art ?? (kept ? null : artFor(poly, key, rules, g)), art = kept ?? (extra.art || list?.length ? packArt(list, poly) : null);
  return { author: game.user.id, x, y, shape: { type: "p", width: w, height: h, points: poly.flatMap((p) => [p.x * k - x, p.y * k - y]) }, fillType: tx ? 2 : 1, ...(tx ? { texture: `systems/${ID}/assets/terreno/${tx.replace("*", g)}.webp` } : {}), fillColor: fill, fillAlpha: art ? 0.01 : alpha, strokeColor: stroke, strokeWidth: Math.max(3, Math.round(k / (tx ? 16 : 26))), strokeAlpha: art ? 0.01 : 0.95, ...(extra.sort ? { sort: extra.sort } : {}), text: extra.text ?? "", fontSize: Math.round(k * 0.42), textColor: "#ffffff", textAlpha: extra.text ? 1 : 0.01, hidden: false, locked: !!extra.locked, flags: { [ID]: { piece: { key, ...rules, ...(art ? { art } : {}) }, ...(extra.flags ?? {}) } } };
}
export const placeShape = (poly, key, piece, extra) => spawn("Drawing", [drawingData(poly, key, piece, extra)]);

/** Da imagen a las piezas de mesas creadas antes de la 1.6. */
export async function upgradePieces() {
  const g = flag(canvas.scene).table; if (!g) return;
  const L = pieces().filter((p) => !p.art && !p.power && !p.doc.rotation && p.doc.fillAlpha > 0.05).map((p) => ({ p, a: artFor(p.poly, p.key, p, g) })).filter((x) => x.a.length);
  if (L.length) await canvas.scene.updateEmbeddedDocuments("Drawing", L.map(({ p, a }) => ({ _id: p.doc.id, fillAlpha: 0.01, strokeAlpha: 0.01, [`flags.${ID}.piece.art`]: packArt(a, p.poly) })));
}

/* ───────── Línea de visión y cobertura ───────── */
const wallHit = (a, b) => { const k = ppi(); try { return CONFIG.Canvas.polygonBackends.sight.testCollision({ x: a.x * k, y: a.y * k }, { x: b.x * k, y: b.y * k }, { type: "sight", mode: "any" }); } catch { return false; } };
/**
 * Visión desde un punto a una figura. Se trazan cinco líneas al ancho de la peana:
 * con una libre hay visión; las tapadas por piezas en contacto dan cobertura y el resto cuenta como terreno interpuesto.
 */
export function sight(from, target, { shooter = null, game: g = "fg2", limit = 99, ignore = [] } = {}) {
  const T = posOf(target), d = G.dist(from, T), L = d || 1, nx = -(T.y - from.y) / L, ny = (T.x - from.x) / L;
  const lines = [-0.85, -0.42, 0, 0.42, 0.85].map((f) => ({ x: T.x + nx * f * T.r, y: T.y + ny * f * T.r }));
  const all = pieces().filter((p) => p.block || p.cover || p.height), me = shooter ? posOf(shooter) : { ...from, r: 0 };
  const cut = lines.map(() => false);
  let cover = 0, inter = 0;
  const why = [];
  for (const p of all) {
    const own = G.shapeDist(me, p) <= me.r + 0.15, tall = p.block, hits = lines.map((l) => G.crossShape(from, l, p)), n = hits.filter(Boolean).length;
    if (!n) continue;
    if (tall) hits.forEach((h, i) => (cut[i] ||= h));
    if (own) continue;
    if (G.shapeDist(T, p) <= T.r + 0.15) { const c = p.cover === "ligera" || n < 3 ? 2 : p.height && !p.block ? 2 : 4; if (c > cover) cover = c; why.push(c === 4 ? tr("frostgrave.UI.CoberturaPesada") : tr("frostgrave.UI.CoberturaLigera")); }
    else if (hits[2] || n >= 3) inter++;
  }
  lines.forEach((l, i) => (cut[i] ||= wallHit(from, l)));
  let figs = 0, blockedBy = null, hid = false;
  for (const o of figures()) {
    if (o.id === target.id || o.id === shooter?.id || ignore.includes(o.id)) continue;
    const q = posOf(o);
    if (G.dist(from, q) < d && [-1, 0, 1].some((f) => G.segDist(q, from, { x: T.x + nx * f * T.r, y: T.y + ny * f * T.r }) < q.r)) hid = true;
    if (G.dist(from, q) >= d || G.segDist(q, from, T) > q.r * 0.8) continue;
    if (g === "sg" && shooter && hostile(shooter, o) && hostile(shooter, target)) blockedBy ??= o.name;
    if (G.gap(q, T) <= 0.15) cover = Math.max(cover, 2); else if (G.gap(q, me) > 0.15 || !shooter) figs++;
  }
  const camo = target.actor.fx("camo") || target.actor.has("camaleon") ? 12 : 99;
  const clear = cut.some((c) => !c) && !blockedBy && d - T.r <= Math.min(limit, camo);
  return { clear, hid, cover, inter: inter + figs, blockedBy, dist: Math.max(0, d - T.r - (shooter ? me.r : 0)), far: d - T.r > Math.min(limit, camo) };
}
export const sees = (a, b, o = {}) => sight(posOf(a), b, { shooter: a, game: a.actor.system.game, limit: sightLimit(), ...o }).clear;
let limitFn = () => 99;
export const setSightLimit = (fn) => (limitFn = fn);
export const sightLimit = () => limitFn();
/** Visión hasta un punto cualquiera. */
export const seesPoint = (a, p) => { const A = posOf(a), ps = pieces().filter((q) => q.block); return !ps.some((q) => G.crossShape(A, p, q) && !G.inShape(p, q) && !(G.shapeDist(A, q) <= A.r + 0.1)) && !wallHit(A, p); };

/* ───────── Herramientas sobre el lienzo ───────── */
let active = null;
export const cancelTool = () => active?.(null);
const label = (txt, x, y, color) => { const t = new PIXI.Text(txt, { fontFamily: tr("frostgrave.UI.SignikaSansSerif"), fontWeight: "bold", fontSize: Math.max(18, 22 / (canvas.stage?.scale?.x || 1)), fill: color, stroke: 0x000000, strokeThickness: 5 }); t.anchor.set(0.5, 1.4); t.position.set(x, y); return t; };
/** Bucle de colocación. draw(g, p, add) pinta; click(p, ev) devuelve un resultado, o undefined para seguir. */
function tool({ hint, draw, click, back, press }) {
  cancelTool();
  const view = canvas.app.view ?? canvas.app.canvas, box = new PIXI.Container(), g = new PIXI.Graphics();
  box.eventMode = "none";
  box.addChild(g);
  box.zIndex = 1200; // por encima de las fichas
  canvas.interface.addChild(box);
  const tip = document.createElement("div");
  tip.className = "fg-tip";
  tip.textContent = hint;
  document.body.append(tip);
  return new Promise((res) => {
    let last = null, raf = 0;
    const pt = (e) => { const q = canvas.canvasCoordinatesFromClient({ x: e.clientX, y: e.clientY }), k = ppi(); return { x: q.x / k, y: q.y / k }; };
    const paint = () => { raf = 0; if (!last || g.destroyed) return; g.clear(); while (box.children.length > 1) box.removeChildAt(1).destroy(); draw(g, last, (c) => box.addChild(c)); };
    const move = (e) => { last = pt(e); raf ||= requestAnimationFrame(paint); };
    const end = (v) => { window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key, true); window.removeEventListener("contextmenu", ctx, true); cancelAnimationFrame(raf); if (!box.destroyed) box.destroy({ children: true }); tip.remove(); active = null; res(v ?? null); };
    const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const ctx = (e) => e.target === view && stop(e);
    const down = (e) => {
      if (e.target !== view || e.button === 1) return;
      stop(e);
      if (e.button === 2) return back?.() ? move(e) : end(null);
      const v = click(pt(e), e);
      if (v !== undefined) end(v); else move(e);
    };
    const key = (e) => { if (e.key === "Escape") { stop(e); end(null); } else if (!e.target?.closest?.("input, textarea, select") && press?.(e.key)) { stop(e); raf ||= requestAnimationFrame(paint); } };
    active = end;
    window.addEventListener("pointermove", move, true); window.addEventListener("pointerdown", down, true); window.addEventListener("keydown", key, true); window.addEventListener("contextmenu", ctx, true);
  });
}
/**
 * Plantilla de movimiento: anillo con el alcance, recorrido con su coste y silueta final.
 * free ignora terreno (saltos, teletransporte); reject(p) devuelve un motivo si el destino no vale.
 */
/** Planificador de caminos: gasto por terreno, escalada, contacto y límites de la mesa. */
export function planner(d, { budget, free = false, reject }) {
  const A = posOf(d), k = ppi(), T = free ? [] : terrain(), W = free ? [] : walls(), opts = free ? { fly: true } : moveOpts(d.actor), color = hex(colorOf(d.actor.system.game));
  const foes = figures().filter((o) => o.id !== d.id && hostile(d, o)).map(posOf), others = figures().filter((o) => o.id !== d.id).map(posOf);
  const plan = (p, pts = [A]) => {
    const from = pts.at(-1), P = passable(T, d.actor), bad = (a, b) => W.some(([u, v]) => G.segHit(a, b, u, v)) || G.pathCost([a, b], P, opts).blocked;
    let tail = [p];
    if (!free && !opts.fly && bad(from, p)) { const f = G.findPath(from, p, { terrain: passable(T, d.actor), walls: W, blockers: others.filter((o) => !foes.some((x) => x.id === o.id)), bounds: table(), r: A.r, opts }); if (f.length > 1) tail = f.slice(1); }
    const path = [...pts, ...tail], c = G.pathCost(path, T, opts), spent = G.pathCost(pts, T, opts).cost;
    const cut = c.cost > budget + 1e-6 ? [...pts, ...G.cutPath([from, ...tail], budget - spent, T, opts).slice(1)] : path;
    let q = cut.at(-1), snap = null;
    for (const o of foes) { const L = G.dist(q, o); if (L < A.r + o.r + 0.35) { q = L < 0.01 ? { x: o.x + A.r + o.r, y: o.y } : G.toward(o, q, A.r + o.r + 0.02); snap = o; } }
    cut[cut.length - 1] = q;
    const hit = others.find((o) => !foes.some((x) => x.id === o.id) && G.dist(q, o) < A.r + o.r - 0.05), off = !G.inShape(q, { poly: [{ x: table().x0, y: table().y0 }, { x: table().x1, y: table().y0 }, { x: table().x1, y: table().y1 }, { x: table().x0, y: table().y1 }] });
    return { points: cut, cost: Math.min(budget, G.pathCost(cut, T, opts).cost), end: q, contact: !!snap, off, why: hit ? tr("frostgrave.UI.AhiYaHayUnaFigura") : G.pathCost(cut, T, opts).blocked && !free ? tr("frostgrave.UI.PasoCerrado") : reject?.(q, { contact: !!snap, off }) ?? null };
  };
  return { plan, A, k, color, foes };
}
export function pathTool(d, { budget, free = false, title = "Movimiento", reject, straight = false }) {
  const { plan: P, A, k, color, foes } = planner(d, { budget, free, reject });
  let pts = [A], cur = null;
  const plan = (p) => P(p, pts);
  return tool({
    hint: tr("frostgrave.UI.TitleClicParaTerminarMayusClic", { title }),
    draw: (g, p, add) => {
      cur = plan(p);
      const red = 0xff4433, c = cur.why ? red : color;
      g.lineStyle(8, 0x05080a, 0.7).drawCircle(A.x * k, A.y * k, (budget + A.r) * k).lineStyle(4, color, 1).beginFill(color, 0.07).drawCircle(A.x * k, A.y * k, (budget + A.r) * k).endFill();
      for (const o of foes) if (!free) g.lineStyle(2, red, 0.35).beginFill(red, 0.06).drawCircle(o.x * k, o.y * k, (o.r + 1) * k).endFill();
      g.lineStyle(A.r * 2 * k, c, 0.16).moveTo(A.x * k, A.y * k);
      for (const q of cur.points.slice(1)) g.lineTo(q.x * k, q.y * k);
      for (const [w, col] of [[10, 0x05080a], [5, c]]) { g.lineStyle(w, col, 1).moveTo(A.x * k, A.y * k); for (const q of cur.points.slice(1)) g.lineTo(q.x * k, q.y * k); }
      for (const q of pts.slice(1)) g.lineStyle(2, 0xffffff, 1).beginFill(c, 1).drawCircle(q.x * k, q.y * k, 5).endFill();
      g.lineStyle(4, c, 1).beginFill(c, 0.35).drawCircle(cur.end.x * k, cur.end.y * k, A.r * k).endFill();
      add(label(cur.why ?? tr("frostgrave.UI.PDeBudgetP2", { p: cur.cost.toFixed(1), budget, p2: cur.contact ? tr("frostgrave.UI.Combate") : cur.off ? tr("frostgrave.UI.FueraDeLaMesa") : "" }), cur.end.x * k, cur.end.y * k - A.r * k, cur.why ? 0xff8877 : 0xffffff));
    },
    click: (p, e) => { cur = plan(p); if (cur.why) return void ui.notifications.warn(cur.why); if (e.shiftKey && !straight && cur.cost < budget - 0.05 && !cur.contact) { pts = cur.points; return; } return cur; },
    back: () => { if (pts.length < 2) return false; pts = pts.slice(0, -1); return true; },
  });
}
/** Elige un punto a cierta distancia, con una plantilla circular. */
export function pointTool(d, { range = 24, rad = 0.5, title = tr("frostgrave.UI.EligeUnPunto"), los = false, color, reject }) {
  const A = posOf(d), k = ppi(), c = hex(color ?? colorOf(d.actor.system.game));
  const bad = (p) => (G.dist(A, p) - A.r > range + 0.01 ? tr("frostgrave.UI.FueraDeAlcance") : los && !seesPoint(d, p) ? tr("frostgrave.UI.SinLineaDeVision") : (reject?.(p) ?? null));
  return tool({
    hint: tr("frostgrave.UI.TitleClicParaColocarEscCancela", { title }),
    draw: (g, p, add) => {
      const why = bad(p), q = why ? 0xff4433 : c;
      if (range < 90) g.lineStyle(2, c, 0.6).beginFill(c, 0.04).drawCircle(A.x * k, A.y * k, (range + A.r) * k).endFill();
      g.lineStyle(2, q, 0.7).moveTo(A.x * k, A.y * k).lineTo(p.x * k, p.y * k);
      g.lineStyle(4, q, 1).beginFill(q, 0.25).drawCircle(p.x * k, p.y * k, rad * k).endFill();
      const hit = figures().filter((t) => G.dist(posOf(t), p) <= rad + posOf(t).r);
      for (const t of hit) { const z = posOf(t); g.lineStyle(3, 0xffffff, 1).drawCircle(z.x * k, z.y * k, z.r * k + 3); }
      add(label(why ?? `${Math.max(0, G.dist(A, p) - A.r).toFixed(1)}″${rad > 0.6 ? ` · ${hit.length} figura${hit.length === 1 ? "" : "s"}` : ""}`, p.x * k, p.y * k - rad * k, 0xffffff));
    },
    click: (p) => { const w = bad(p); return w ? void ui.notifications.warn(w) : p; },
  });
}
/** Coloca una pieza alargada: primer clic, el centro; segundo, la orientación. */
export function lineTool(d, { l, w, range = 24, title = tr("frostgrave.UI.ColocaLaPieza") }) {
  const A = posOf(d), k = ppi(), c = hex(colorOf(d.actor.system.game));
  let at = null;
  const near = (poly) => G.shapeDist(A, { poly }) - A.r <= range + 0.01;
  const poly = (p) => (at ? G.box(at, l, w, (Math.atan2(p.y - at.y, p.x - at.x) * 180) / Math.PI) : G.box(p, l, w, 0));
  return tool({
    hint: tr("frostgrave.UI.TitlePrimerClicElCentroSegundo", { title }),
    draw: (g, p) => { const P = poly(p), ok = near(P); g.lineStyle(2, c, 0.5).drawCircle(A.x * k, A.y * k, Math.min(range, 40) * k + A.r * k); g.lineStyle(4, ok ? c : 0xff4433, 1).beginFill(ok ? c : 0xff4433, 0.35).drawPolygon(P.flatMap((q) => [q.x * k, q.y * k])).endFill(); },
    click: (p) => { if (!at) { at = p; return; } const P = poly(p); return near(P) ? { poly: P, at } : void ui.notifications.warn(tr("frostgrave.UI.FueraDeAlcance")); },
    back: () => { if (!at) return false; at = null; return true; },
  });
}
/** Sello del taller: coloca piezas seguidas hasta pulsar Esc. make(p, grados, escala) da polígonos; put(polígonos) las crea. */
export function stampTool({ make, put, title }) {
  const k = ppi(), c = hex(colorOf(game.settings.get(ID, "game")));
  let deg = 0, size = 1;
  return tool({
    hint: tr("frostgrave.UI.TitleClicColocaRGiraY", { title }),
    draw: (g, p, add) => {
      const P = make(p, deg, size);
      for (const poly of P) g.lineStyle(4, 0xffffff, 1).beginFill(c, 0.45).drawPolygon(poly.flatMap((q) => [q.x * k, q.y * k])).endFill();
      const xs = P.flat().map((q) => q.x), ys = P.flat().map((q) => q.y);
      add(label(`${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} × ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)}″`, p.x * k, Math.min(...ys) * k, 0xffffff));
    },
    click: (p) => void put(make(p, deg, size)),
    press: (key) => { if (/^r$/i.test(key)) deg = (deg + (key === "R" ? 345 : 15)) % 360; else if (key === "+") size = Math.min(2.5, size + 0.25); else if (key === "-") size = Math.max(0.5, size - 0.25); else return false; return true; },
  });
}
/** Goma: cada clic borra la pieza o el contador que haya debajo. */
export function eraseTool(kill) {
  const k = ppi(), at = (p) => pieces().findLast((x) => G.inShape(p, x)) ?? null;
  return tool({ hint: tr("frostgrave.UI.GomaClicBorraLaPiezaEsc"), draw: (g, p) => { const x = at(p); if (x) g.lineStyle(5, 0xff4433, 1).beginFill(0xff4433, 0.45).drawPolygon(x.poly.flatMap((q) => [q.x * k, q.y * k])).endFill(); else g.lineStyle(3, 0xff4433, 1).drawCircle(p.x * k, p.y * k, 0.3 * k); }, click: (p) => void (at(p) && kill(at(p).doc)) });
}
/** Plantilla de lanzallamas del manual. */
export function flameTool(d, { title = "Lanzallamas", avoid = null } = {}) {
  const A = posOf(d), k = ppi();
  const make = (p) => { const deg = (Math.atan2(p.y - A.y, p.x - A.x) * 180) / Math.PI, o = G.polar(A, deg, A.r); return { deg, poly: G.flame(o, deg) }; };
  const clash = (f) => avoid && Math.abs(((f.deg - avoid.deg + 540) % 360) - 180) < 21;
  return tool({
    hint: tr("frostgrave.UI.TitleApuntaYHazClicEsc", { title }),
    draw: (g, p) => {
      const f = make(p), c = clash(f) ? 0xff4433 : 0xff8a1f;
      g.lineStyle(3, 0xffe08a, 1).beginFill(c, 0.45).drawPolygon(f.poly.flatMap((q) => [q.x * k, q.y * k])).endFill();
      for (const t of flameHits(d, f.poly)) { const z = posOf(t); g.lineStyle(3, 0xffffff, 1).drawCircle(z.x * k, z.y * k, z.r * k + 3); }
    },
    click: (p) => { const f = make(p); return clash(f) ? void ui.notifications.warn(tr("frostgrave.UI.LasPlantillasNoPuedenSolaparse")) : f; },
  });
}
/** Figuras tocadas por la plantilla que no estén tapadas del todo por terreno sólido. */
export const flameHits = (d, poly) => figures().filter((t) => t.id !== d.id && G.touches(posOf(t), { poly }) && sight(posOf(d), t, { shooter: d, game: "fg2" }).clear);

/** Lleva la cámara a una figura solo si ha quedado fuera de la vista. */
export const look = (t) => { const p = t.object?.center; if (!p) return; const v = canvas.clientCoordinatesFromCanvas?.(p), m = 160; if (!v || v.x < m || v.y < m || v.x > window.innerWidth - m - 300 || v.y > window.innerHeight - m) canvas.animatePan({ x: p.x, y: p.y, duration: 350 }); };
/** Destello breve sobre el lienzo, visible para todos. */
export function flash(shape, color = "#ff8a1f", ms = 900, broadcast = true) {
  if (broadcast) game.socket.emit(`system.${ID}`, { fx: { shape, color, ms } });
  const g = new PIXI.Graphics(), k = ppi(), c = hex(color), t0 = performance.now();
  g.eventMode = "none";
  if (shape.line) g.lineStyle(5, c, 1).moveTo(shape.line[0].x * k, shape.line[0].y * k).lineTo(shape.line[1].x * k, shape.line[1].y * k);
  else if (shape.path) { const at = (q) => [q.x * k, q.y * k], e = shape.path.at(-1); for (const [w, col, al] of [[12, 0x05080a, 0.7], [6, c, 1]]) { g.lineStyle(w, col, al).moveTo(...at(shape.path[0])); for (const q of shape.path.slice(1)) g.lineTo(...at(q)); g.drawCircle(...at(e), (shape.r ?? 0.5) * k); } }
  else if (shape.circle) g.lineStyle(4, 0xffffff, 0.9).beginFill(c, 0.55).drawCircle(shape.circle.x * k, shape.circle.y * k, shape.circle.r * k).endFill();
  else g.lineStyle(3, 0xffffff, 0.8).beginFill(c, 0.55).drawPolygon(shape.poly.flatMap((q) => [q.x * k, q.y * k])).endFill();
  g.zIndex = 1200;
  canvas.interface.addChild(g);
  const tick = () => { const t = (performance.now() - t0) / ms; if (g.destroyed) return canvas.app.ticker.remove(tick); g.alpha = 1 - t; if (t >= 1) { canvas.app.ticker.remove(tick); g.destroy(); } };
  canvas.app.ticker.add(tick);
}

/* ───────── Indicadores sobre las fichas ───────── */
const texOf = new Map();
const tex = (n) => { if (!texOf.has(n)) texOf.set(n, PIXI.Texture.from(icon(n))); return texOf.get(n); };
/** Aro de banda, Salud en número y color, estados arriba, y contorno para quien puede activarse o está activo. */
export function badge(token) {
  const a = token.document.actor;
  token._fg?.destroy({ children: true });
  token._fg = null;
  if (!a?.isFigure || !token.mesh || !game.settings.get(ID, "badges")) return;
  const s = a.system, box = new PIXI.Container(), w = token.w, h = token.h, u = Math.min(w, h), R = u / 2, x = w / 2, y = h / 2, col = hex(game.actors.get(a.side)?.system.color ?? "#ff3b30");
  box.eventMode = "none";
  const g = box.addChild(new PIXI.Graphics()), id = token.document.id, ring = (r, width, c, al = 1) => g.lineStyle(width, c, al).drawCircle(x, y, r);
  if (s.act.done) g.beginFill(0x05080a, 0.55).drawCircle(x, y, R * 0.92).endFill();
  ring(R * 0.95, u * 0.15, 0x05080a);
  ring(R * 0.95, u * 0.09, col, s.act.done ? 0.55 : 1);
  if (active_ === id) { ring(R * 1.2, u * 0.13, 0x05080a); ring(R * 1.2, u * 0.08, 0xffffff); } else if (ready_.has(id)) { ring(R * 1.13, u * 0.07, 0x05080a); ring(R * 1.13, u * 0.035, 0xffffff); }
  const hp = s.health.value / s.health.max, hc = hp > 0.6 ? 0x7be38b : hp > 0.3 ? 0xffc93c : 0xff6a55, txt = box.addChild(new PIXI.Text(String(s.health.value), { fontFamily: tr("frostgrave.UI.SignikaSansSerif"), fontWeight: "bold", fontSize: u * 0.29, fill: 0x05080a }));
  txt.resolution = 3;
  const pw = Math.max(u * 0.36, txt.width + u * 0.16), ph = u * 0.31;
  g.lineStyle(u * 0.045, 0x05080a, 1).beginFill(hc).drawRoundedRect(x - pw / 2, h * 0.98 - ph / 2, pw, ph, ph / 2).endFill();
  txt.anchor.set(0.5);
  txt.position.set(x, h * 0.98);
  const marks = [];
  if (s.state.loot.length) marks.push(["swap-bag", 0xffc93c]);
  if (s.wounded) marks.push(["bleeding-wound", 0xff6a55]);
  if (s.state.poisoned) marks.push(["poison-bottle", 0x8fe05a]);
  if (s.state.stunned) marks.push(["knocked-out-stars", 0xffe08a]);
  if (a.gear((i) => i.system.jammed).length) marks.push(["cross-mark", 0xffa04d]);
  if (a.effectsOf.length) marks.push(["sparkles", 0x9fd8ff]);
  marks.slice(0, 4).forEach(([n, c], i, l) => {
    const an = -Math.PI / 2 + (i - (l.length - 1) / 2) * 0.62, z = u * 0.17, cx = x + Math.cos(an) * R, cy = y + Math.sin(an) * R, m = new PIXI.Sprite(tex(n));
    g.lineStyle(u * 0.03, 0x05080a, 1).beginFill(c).drawCircle(cx, cy, z).endFill();
    m.anchor.set(0.5); m.width = m.height = z * 1.5; m.tint = 0x05080a; m.position.set(cx, cy);
    box.addChild(m);
  });
  token._fg = token.addChild(box);
}
let ready_ = new Set();
/** Marca quién puede activarse ahora y dibuja las 3″ alrededor de su líder. */
export function setReady(ids, boss = null) {
  const key = [...ids, "|", boss?.id, boss?.x, boss?.y].join(), k = ppi();
  if (key === setReady.key) return;
  setReady.key = key;
  ready_ = new Set(ids);
  if (setReady.g && !setReady.g.destroyed) setReady.g.destroy();
  setReady.g = null;
  if (boss) { const p = posOf(boss), g = (setReady.g = new PIXI.Graphics()), c = hex(game.actors.get(boss.actor.side)?.system.color); g.eventMode = "none"; g.lineStyle(7, 0x05080a, 0.6).drawCircle(p.x * k, p.y * k, (p.r + 3) * k).lineStyle(3, c, 1).beginFill(c, 0.06).drawCircle(p.x * k, p.y * k, (p.r + 3) * k).endFill(); g.zIndex = 150; canvas.interface.addChild(g); }
  refreshBadges();
}
let active_ = null;
export const setActive = (id) => { if (active_ === id) return; active_ = id; refreshBadges(); };
export const refreshBadges = foundry.utils.debounce(() => { for (const t of canvas.tokens?.placeables ?? []) badge(t); }, 60);
