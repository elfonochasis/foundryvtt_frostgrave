/** Unión con el lienzo: medidas en pulgadas, líneas de visión, cobertura, plantillas y herramientas de colocación. */
import { ID, icon, GAMES } from "./config.mjs";
import * as G from "./geometry.mjs";
import { upToken, spawn } from "./socket.mjs";

export const ppi = () => (canvas.scene.grid.units === "in" ? canvas.dimensions.distancePixels : canvas.dimensions.size);
export const flag = (d) => d?.flags?.[ID] ?? {};
const hex = (c) => Number.parseInt(String(c).replace("#", ""), 16) || 0;
export const colorOf = (g) => ({ fg2: "#7fd8ff", fg1: "#d9a441", sg: "#ffb52e" })[g] ?? "#7fd8ff";

/* ───────── Figuras ───────── */
export function posOf(d) {
  const s = canvas.dimensions.size, k = ppi();
  return { x: (d.x + (d.width * s) / 2) / k, y: (d.y + (d.height * s) / 2) / k, r: (Math.max(d.width, d.height) * s) / 2 / k, id: d.id };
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
export const engaged = (t) => (phased(t) ? [] : figures().filter((o) => o.id !== t.id && hostile(t, o) && !phased(o) && !flag(o).possess && gapOf(t, o) <= 0.12 && Math.abs((t.elevation ?? 0) - (o.elevation ?? 0)) < 1));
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
export const circlePoly = (p, r, n = 40) => Array.from({ length: n }, (_, i) => ({ x: p.x + Math.cos((i / n) * 2 * Math.PI) * r, y: p.y + Math.sin((i / n) * 2 * Math.PI) * r }));
const STYLE = {
  niebla: ["#cfe6f2", 0.75, "#eef9ff"], humo: ["#565b60", 0.85, "#2b2e31"], vapor: ["#d8dcd6", 0.7, "#ffffff"], barro: ["#5b4630", 0.55, "#35281a"], muro: ["#6c7f8c", 0.95, "#1b2a34"], holo: ["#2ec4b6", 0.4, "#7ff5ea"], fuerza: ["#7fb7ff", 0.3, "#d6e8ff"],
  puente: ["#d9c89f", 0.9, "#6b5227"], runa: ["#ff7a1a", 0.6, "#ffd23f"], circulo: ["#ffe9a8", 0.2, "#ffd23f"], ojo: ["#b88cff", 0.7, "#ffffff"], agua: ["#2d6f8f", 0.6, "#123647"], lava: ["#e2491b", 0.75, "#ffb52e"], ruina: ["#7b8790", 1, "#20282e"], escombro: ["#8b8f8c", 0.45, "#43494b"], bajo: ["#9a8f7c", 0.95, "#3b342a"], maleza: ["#5d6f4a", 0.6, "#2f3b24"], marca: ["#000000", 0.35, "#ffffff"], edificio: ["#58656e", 0.55, "#141b20"],
};
/** Dato de Drawing a partir de un polígono en pulgadas. */
export function drawingData(poly, key, piece = {}, extra = {}) {
  const k = ppi(), xs = poly.map((p) => p.x * k), ys = poly.map((p) => p.y * k), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, [fill, alpha, stroke] = STYLE[key] ?? STYLE.marca;
  return { author: game.user.id, x, y, shape: { type: "p", width: w, height: h, points: poly.flatMap((p) => [p.x * k - x, p.y * k - y]) }, fillType: 1, fillColor: fill, fillAlpha: alpha, strokeColor: stroke, strokeWidth: Math.max(2, Math.round(k / 28)), strokeAlpha: 0.9, text: extra.text ?? "", fontSize: Math.round(k * 0.34), textColor: "#ffffff", textAlpha: extra.text ? 1 : 0.01, hidden: false, locked: !!extra.locked, flags: { [ID]: { piece: { key, ...piece }, ...(extra.flags ?? {}) } } };
}
export const placeShape = (poly, key, piece, extra) => spawn("Drawing", [drawingData(poly, key, piece, extra)]);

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
    if (G.shapeDist(T, p) <= T.r + 0.15) { const c = p.cover === "ligera" || n < 3 ? 2 : p.height && !p.block ? 2 : 4; if (c > cover) cover = c; why.push(c === 4 ? "Cobertura pesada" : "Cobertura ligera"); }
    else if (hits[2] || n >= 3) inter++;
  }
  lines.forEach((l, i) => (cut[i] ||= wallHit(from, l)));
  let figs = 0, blockedBy = null;
  for (const o of figures()) {
    if (o.id === target.id || o.id === shooter?.id || ignore.includes(o.id)) continue;
    const q = posOf(o);
    if (G.dist(from, q) >= d || G.segDist(q, from, T) > q.r * 0.8) continue;
    if (g === "sg" && shooter && hostile(shooter, o) && hostile(shooter, target)) blockedBy ??= o.name;
    if (G.gap(q, T) <= 0.15) cover = Math.max(cover, 2); else if (G.gap(q, me) > 0.15 || !shooter) figs++;
  }
  const camo = target.actor.fx("camo") || target.actor.has("camaleon") ? 12 : 99;
  const clear = cut.some((c) => !c) && !blockedBy && d - T.r <= Math.min(limit, camo);
  return { clear, cover, inter: inter + figs, blockedBy, dist: Math.max(0, d - T.r - (shooter ? me.r : 0)), far: d - T.r > Math.min(limit, camo) };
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
const label = (txt, x, y, color) => { const t = new PIXI.Text(txt, { fontFamily: "Signika, sans-serif", fontWeight: "bold", fontSize: Math.max(16, ppi() * 0.34), fill: color, stroke: 0x000000, strokeThickness: 5 }); t.anchor.set(0.5, 1.4); t.position.set(x, y); return t; };
/** Bucle de colocación. draw(g, p, add) pinta; click(p, ev) devuelve un resultado, o undefined para seguir. */
function tool({ hint, draw, click, back }) {
  cancelTool();
  const view = canvas.app.view ?? canvas.app.canvas, box = new PIXI.Container(), g = new PIXI.Graphics();
  box.eventMode = "none";
  box.addChild(g);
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
    const key = (e) => { if (e.key === "Escape") { stop(e); end(null); } };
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
    const from = pts.at(-1), bad = (a, b) => W.some(([u, v]) => G.segHit(a, b, u, v)) || G.pathCost([a, b], T, opts).blocked;
    let tail = [p];
    if (!free && !opts.fly && bad(from, p)) { const f = G.findPath(from, p, { terrain: T, walls: W, blockers: others.filter((o) => !foes.some((x) => x.id === o.id)), bounds: table(), r: A.r, opts }); if (f.length > 1) tail = f.slice(1); }
    const path = [...pts, ...tail], c = G.pathCost(path, T, opts), spent = G.pathCost(pts, T, opts).cost;
    const cut = c.cost > budget + 1e-6 ? [...pts, ...G.cutPath([from, ...tail], budget - spent, T, opts).slice(1)] : path;
    let q = cut.at(-1), snap = null;
    for (const o of foes) { const L = G.dist(q, o); if (L < A.r + o.r + 0.35) { q = L < 0.01 ? { x: o.x + A.r + o.r, y: o.y } : G.toward(o, q, A.r + o.r + 0.02); snap = o; } }
    cut[cut.length - 1] = q;
    const hit = others.find((o) => !foes.some((x) => x.id === o.id) && G.dist(q, o) < A.r + o.r - 0.05), off = !G.inShape(q, { poly: [{ x: table().x0, y: table().y0 }, { x: table().x1, y: table().y0 }, { x: table().x1, y: table().y1 }, { x: table().x0, y: table().y1 }] });
    return { points: cut, cost: Math.min(budget, G.pathCost(cut, T, opts).cost), end: q, contact: !!snap, off, why: hit ? "Ahí ya hay una figura" : G.pathCost(cut, T, opts).blocked && !free ? "Paso cerrado" : reject?.(q, { contact: !!snap, off }) ?? null };
  };
  return { plan, A, k, color, foes };
}
export function pathTool(d, { budget, free = false, title = "Movimiento", reject, straight = false }) {
  const { plan: P, A, k, color, foes } = planner(d, { budget, free, reject });
  let pts = [A], cur = null;
  const plan = (p) => P(p, pts);
  return tool({
    hint: `${title}: clic para terminar · Mayús + clic añade un giro · clic derecho deshace · Esc cancela`,
    draw: (g, p, add) => {
      cur = plan(p);
      const red = 0xff4433, c = cur.why ? red : color;
      g.lineStyle(3, color, 0.9).beginFill(color, 0.07).drawCircle(A.x * k, A.y * k, (budget + A.r) * k).endFill();
      for (const o of foes) if (!free) g.lineStyle(2, red, 0.35).beginFill(red, 0.06).drawCircle(o.x * k, o.y * k, (o.r + 1) * k).endFill();
      g.lineStyle(A.r * 2 * k, c, 0.16).moveTo(A.x * k, A.y * k);
      for (const q of cur.points.slice(1)) g.lineTo(q.x * k, q.y * k);
      g.lineStyle(4, c, 1).moveTo(A.x * k, A.y * k);
      for (const q of cur.points.slice(1)) g.lineTo(q.x * k, q.y * k);
      for (const q of pts.slice(1)) g.lineStyle(2, 0xffffff, 1).beginFill(c, 1).drawCircle(q.x * k, q.y * k, 5).endFill();
      g.lineStyle(4, c, 1).beginFill(c, 0.35).drawCircle(cur.end.x * k, cur.end.y * k, A.r * k).endFill();
      add(label(cur.why ?? `${cur.cost.toFixed(1)}″ de ${budget}″${cur.contact ? " · ¡combate!" : cur.off ? " · fuera de la mesa" : ""}`, cur.end.x * k, cur.end.y * k - A.r * k, cur.why ? 0xff8877 : 0xffffff));
    },
    click: (p, e) => { cur = plan(p); if (cur.why) return void ui.notifications.warn(cur.why); if (e.shiftKey && !straight && cur.cost < budget - 0.05 && !cur.contact) { pts = cur.points; return; } return cur; },
    back: () => { if (pts.length < 2) return false; pts = pts.slice(0, -1); return true; },
  });
}
/** Elige un punto a cierta distancia, con una plantilla circular. */
export function pointTool(d, { range = 24, rad = 0.5, title = "Elige un punto", los = false, color, reject }) {
  const A = posOf(d), k = ppi(), c = hex(color ?? colorOf(d.actor.system.game));
  const bad = (p) => (G.dist(A, p) - A.r > range + 0.01 ? "Fuera de alcance" : los && !seesPoint(d, p) ? "Sin línea de visión" : (reject?.(p) ?? null));
  return tool({
    hint: `${title}: clic para colocar · Esc cancela`,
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
export function lineTool(d, { l, w, range = 24, title = "Coloca la pieza" }) {
  const A = posOf(d), k = ppi(), c = hex(colorOf(d.actor.system.game));
  let at = null;
  const near = (poly) => G.shapeDist(A, { poly }) - A.r <= range + 0.01;
  const poly = (p) => (at ? G.box(at, l, w, (Math.atan2(p.y - at.y, p.x - at.x) * 180) / Math.PI) : G.box(p, l, w, 0));
  return tool({
    hint: `${title}: primer clic, el centro · segundo, la orientación · clic derecho deshace`,
    draw: (g, p) => { const P = poly(p), ok = near(P); g.lineStyle(2, c, 0.5).drawCircle(A.x * k, A.y * k, Math.min(range, 40) * k + A.r * k); g.lineStyle(4, ok ? c : 0xff4433, 1).beginFill(ok ? c : 0xff4433, 0.35).drawPolygon(P.flatMap((q) => [q.x * k, q.y * k])).endFill(); },
    click: (p) => { if (!at) { at = p; return; } const P = poly(p); return near(P) ? { poly: P, at } : void ui.notifications.warn("Fuera de alcance"); },
    back: () => { if (!at) return false; at = null; return true; },
  });
}
/** Plantilla de lanzallamas del manual. */
export function flameTool(d, { title = "Lanzallamas", avoid = null } = {}) {
  const A = posOf(d), k = ppi();
  const make = (p) => { const deg = (Math.atan2(p.y - A.y, p.x - A.x) * 180) / Math.PI, o = G.polar(A, deg, A.r); return { deg, poly: G.flame(o, deg) }; };
  const clash = (f) => avoid && Math.abs(((f.deg - avoid.deg + 540) % 360) - 180) < 21;
  return tool({
    hint: `${title}: apunta y haz clic · Esc cancela`,
    draw: (g, p) => {
      const f = make(p), c = clash(f) ? 0xff4433 : 0xff8a1f;
      g.lineStyle(3, 0xffe08a, 1).beginFill(c, 0.45).drawPolygon(f.poly.flatMap((q) => [q.x * k, q.y * k])).endFill();
      for (const t of flameHits(d, f.poly)) { const z = posOf(t); g.lineStyle(3, 0xffffff, 1).drawCircle(z.x * k, z.y * k, z.r * k + 3); }
    },
    click: (p) => { const f = make(p); return clash(f) ? void ui.notifications.warn("Las plantillas no pueden solaparse") : f; },
  });
}
/** Figuras tocadas por la plantilla que no estén tapadas del todo por terreno sólido. */
export const flameHits = (d, poly) => figures().filter((t) => t.id !== d.id && G.touches(posOf(t), { poly }) && sight(posOf(d), t, { shooter: d, game: "fg2" }).clear);

/** Destello breve sobre el lienzo, visible para todos. */
export function flash(shape, color = "#ff8a1f", ms = 900, broadcast = true) {
  if (broadcast) game.socket.emit(`system.${ID}`, { fx: { shape, color, ms } });
  const g = new PIXI.Graphics(), k = ppi(), c = hex(color), t0 = performance.now();
  g.eventMode = "none";
  if (shape.line) g.lineStyle(5, c, 1).moveTo(shape.line[0].x * k, shape.line[0].y * k).lineTo(shape.line[1].x * k, shape.line[1].y * k);
  else if (shape.circle) g.lineStyle(4, 0xffffff, 0.9).beginFill(c, 0.55).drawCircle(shape.circle.x * k, shape.circle.y * k, shape.circle.r * k).endFill();
  else g.lineStyle(3, 0xffffff, 0.8).beginFill(c, 0.55).drawPolygon(shape.poly.flatMap((q) => [q.x * k, q.y * k])).endFill();
  canvas.interface.addChild(g);
  const tick = () => { const t = (performance.now() - t0) / ms; if (g.destroyed) return canvas.app.ticker.remove(tick); g.alpha = 1 - t; if (t >= 1) { canvas.app.ticker.remove(tick); g.destroy(); } };
  canvas.app.ticker.add(tick);
}

/* ───────── Indicadores sobre las fichas ───────── */
const texOf = new Map();
const tex = (n) => { if (!texOf.has(n)) texOf.set(n, PIXI.Texture.from(icon(n))); return texOf.get(n); };
export function badge(token) {
  const a = token.document.actor;
  token._fg?.destroy({ children: true });
  token._fg = null;
  if (!a?.isFigure || !token.mesh) return;
  let on = true;
  try { on = game.settings.get(ID, "badges"); } catch { /* aún sin registrar */ }
  if (!on) return;
  const s = a.system, box = new PIXI.Container(), w = token.w, h = token.h, u = Math.min(w, h), band = game.actors.get(a.side), col = hex(band?.system.color ?? "#b3261e");
  box.eventMode = "none";
  const g = box.addChild(new PIXI.Graphics());
  g.lineStyle(Math.max(3, u * 0.05), col, 1).drawCircle(w / 2, h / 2, u / 2);
  const hp = s.health.value / s.health.max;
  g.lineStyle(Math.max(4, u * 0.09), hp > 0.6 ? 0x59c36a : hp > 0.3 ? 0xf0b429 : 0xe5482d, 1).arc(w / 2, h / 2, u / 2 + u * 0.07, Math.PI / 2, Math.PI / 2 + Math.PI * 2 * Math.max(0, hp));
  g.lineStyle(2, 0x000000, 0.8).beginFill(0x101418, 0.95).drawCircle(w * 0.5, h * 1.0, u * 0.17).endFill();
  const t = box.addChild(new PIXI.Text(String(s.health.value), { fontFamily: "Signika, sans-serif", fontWeight: "bold", fontSize: u * 0.24, fill: 0xffffff }));
  t.anchor.set(0.5);
  t.position.set(w * 0.5, h * 1.0);
  const marks = [];
  if (s.state.loot.length) marks.push(["swap-bag", 0xffd23f]);
  if (s.wounded) marks.push(["bleeding-wound", 0xff5544]);
  if (s.state.poisoned) marks.push(["poison-bottle", 0x7bd14a]);
  if (s.state.stunned) marks.push(["knocked-out-stars", 0xffe08a]);
  if (a.gear((i) => i.system.jammed).length) marks.push(["jammed", 0xffa04d]);
  if (a.effectsOf.length) marks.push(["sparkles", 0x9fd8ff]);
  marks.slice(0, 5).forEach(([n, c], i) => { const m = box.addChild(new PIXI.Sprite(tex(n === "jammed" ? "cross-mark" : n))), z = u * 0.26, an = -Math.PI * 0.85 + i * 0.55; m.width = m.height = z; m.anchor.set(0.5); m.tint = c; m.position.set(w / 2 + Math.cos(an) * u * 0.56, h / 2 + Math.sin(an) * u * 0.56); });
  if (s.act.done) { g.beginFill(0x000000, 0.42).lineStyle(0).drawCircle(w / 2, h / 2, u / 2).endFill(); }
  if (token.document.actor.id && active_ === token.id) g.lineStyle(4, 0xffffff, 1).drawCircle(w / 2, h / 2, u / 2 + u * 0.16);
  token._fg = token.addChild(box);
}
let active_ = null;
export const setActive = (id) => { active_ = id; for (const t of canvas.tokens?.placeables ?? []) badge(t); };
export const refreshBadges = foundry.utils.debounce(() => { for (const t of canvas.tokens?.placeables ?? []) badge(t); }, 60);
