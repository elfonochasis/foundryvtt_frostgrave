/** Mesas y escenografía: tapetes, piezas, generadores, captura de la escena y escenarios propios. */
import { ID, GAMES, CAT, SCENARIOS } from "./config.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import { flag } from "./board.mjs";

const PX = 100; // píxeles por pulgada
export const GROUNDS = { fg2: [["mesa-hielo", "Plaza nevada"], ["mesa-lago", "Lago helado"]], fg1: [["mesa-ruinas", "Calles embarradas"], ["mesa-paramo", "Páramo"]], sg: [["mesa-puerto", "Puerto espacial"], ["mesa-nave", "Cubierta de nave"]] };
export const groundSrc = (n) => (n.includes("/") ? n : `systems/${ID}/assets/${n}.webp`);
const level = () => Scene.implementation.metadata?.defaultLevelId;
/** Escena a escala: 100 píxeles = 1″. En Foundry 14 el fondo va en el nivel de la escena. */
export async function createTable(g, { w = 3, h = w, ground = GROUNDS[g][0][0], name = "" } = {}) {
  const bg = groundSrc(ground), L = level();
  const s = await Scene.implementation.create({
    name: name || `${GAMES[g].short}: mesa de ${w} × ${h} pies`, width: w * 12 * PX, height: h * 12 * PX, padding: 0.08,
    ...(L ? { levels: [{ _id: L, name: "Mesa", background: { src: bg, color: "#1b2228" } }], initialLevel: L } : { background: { src: bg }, backgroundColor: "#1b2228" }),
    grid: { type: 0, size: PX, distance: 1, units: "in", alpha: 0 }, tokenVision: false, fog: L ? { mode: 0 } : { exploration: false }, environment: { globalLight: { enabled: true } }, flags: { [ID]: { table: g, ground } },
  });
  await s.view();
  return s;
}
/** Escala de la escena abierta comparada con la que esperan las reglas. */
export function scaleCheck() {
  if (!canvas.scene) return { ok: false, text: "Sin escena abierta" };
  const k = B.ppi(), T = B.table(), w = T.x1 - T.x0, h = T.y1 - T.y0, ok = canvas.scene.grid.units === "in" && k >= 40 && w >= 20 && h >= 20;
  return { ok, w, h, k, text: `${w.toFixed(0)} × ${h.toFixed(0)}″ (${(w / 12).toFixed(1)} × ${(h / 12).toFixed(1)} pies), ${Math.round(k)} px por pulgada` };
}
/** Ajusta la escala de la escena abierta para que su lado mayor mida los pies indicados. */
export const fitScale = (feet) => { const r = canvas.dimensions.sceneRect; return canvas.scene.update({ grid: { type: 0, size: Math.max(50, Math.round(Math.max(r.width, r.height) / (feet * 12))), distance: 1, units: "in" }, [`flags.${ID}.table`]: flag(canvas.scene).table ?? game.settings.get(ID, "game") }); };

/* ───────── Piezas ───────── */
const rnd = (a, b) => a + Math.random() * (b - a);
const roller = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const blob = (p, r, seed = 1 + Math.floor(Math.random() * 1e6)) => { const q = roller(seed); return Array.from({ length: 14 }, (_, i) => G.polar(p, (i / 14) * 360, r * (0.8 + q() * 0.32))); };
const at = (p, a, x, y) => G.polar(G.polar(p, a, x), a + 90, y);
const WALL = { block: true, height: 3, name: "Muro alto" };
const bit = (poly, key, piece) => ({ poly, key, piece });
const wall = (p, a, x, y, l, w) => bit(G.box(at(p, a, x, y), l, w, a), "ruina", WALL);
const house = (p, a, w, h) => { const g = 1.6, T = 0.45, lx = (w - g) / 2, ly = (h - g) / 2; return [-1, 1].flatMap((s) => [-1, 1].flatMap((e) => [wall(p, a, e * (g / 2 + lx / 2), (s * h) / 2, lx + T, T), wall(p, a, (s * w) / 2, e * (g / 2 + ly / 2), T, ly)])); };
/** Catálogo: nombre, grupo, icono y make(punto, grados, tamaño, semilla) → [{poly, key, piece}]. */
export const KIT = {
  muro: ["Muro recto", "Construcciones", "stone-wall", (p, a, z) => [wall(p, a, 0, 0, 4 * z, 0.5)]],
  esquina: ["Esquina en ruinas", "Construcciones", "broken-wall", (p, a, z) => [wall(p, a, 0, -1.5 * z, 4 * z, 0.5), wall(p, a, -2 * z + 0.25, 0.25, 0.5, 3 * z)]],
  casa: ["Casa con puertas", "Construcciones", "house", (p, a, z) => house(p, a, 5 * z, 4.4 * z)],
  edificio: ["Edificio macizo", "Construcciones", "barn", (p, a, z) => [bit(G.box(p, 4 * z, 3 * z, a), "edificio", { block: true, height: 3, name: "Edificio" })]],
  torre: ["Torre", "Construcciones", "stone-tower", (p, a, z) => [bit(B.circlePoly(p, 1.6 * z, 20), "edificio", { block: true, height: 6, name: "Torre" })]],
  columna: ["Columna", "Construcciones", "ionic-column", (p, a, z) => [bit(B.circlePoly(p, 0.5 * z, 14), "ruina", { block: true, height: 3, name: "Columna alta" })]],
  bajo: ["Muro bajo", "Obstáculos", "brick-wall", (p, a, z) => [bit(G.box(p, 3 * z, 0.5, a), "bajo", { height: 1, cover: "pesada", name: "Muro bajo" })]],
  cajas: ["Cajas", "Obstáculos", "wooden-crate", (p, a, z) => [bit(G.box(p, 1.4 * z, 1 * z, a), "puente", { height: 1, cover: "pesada", name: "Cajas" })]],
  contenedor: ["Contenedor", "Obstáculos", "cargo-crate", (p, a, z) => [bit(G.box(p, 4 * z, 1.8 * z, a), "edificio", { block: true, height: 2, name: "Contenedor" })]],
  escombro: ["Terreno difícil", "Suelo", "stone-pile", (p, a, z, s) => [bit(blob(p, 2 * z, s), "escombro", { rough: true, name: "Terreno difícil" })]],
  maleza: ["Maleza", "Suelo", "high-grass", (p, a, z, s) => [bit(blob(p, 1.4 * z, s), "maleza", { rough: true, cover: "ligera", name: "Maleza" })]],
  vado: ["Agua poco profunda", "Suelo", "wave-crest", (p, a, z, s) => [bit(blob(p, 2.4 * z, s), "agua", { rough: true, name: "Agua poco profunda" })]],
  agua: ["Agua profunda", "Suelo", "drowning", (p, a, z, s) => [bit(blob(p, 2.4 * z, s), "agua", { rough: true, deep: true, name: "Agua profunda" })]],
  lava: ["Lava", "Suelo", "small-fire", (p, a, z, s) => [bit(blob(p, 1.8 * z, s), "lava", { lava: true, name: "Lava" })]],
};
export const build = (k, p, deg = 0, size = 1, seed = undefined) => KIT[k][3](p, deg, size, seed);
export const toDrawings = (bits) => bits.map((b) => B.drawingData(b.poly, b.key, b.piece));
const mean = (P) => ({ x: P.reduce((n, q) => n + q.x, 0) / P.length, y: P.reduce((n, q) => n + q.y, 0) / P.length });
export const mirrored = (bits, c = B.center()) => bits.map((b) => ({ ...b, poly: b.poly.map((q) => ({ x: 2 * c.x - q.x, y: 2 * c.y - q.y })) }));

/* ───────── Generador ───────── */
export const PLANS = { ruinas: "Ruinas dispersas", calles: "Barrio con calles", plaza: "Plaza central", canal: "Canal con puentes" };
const MIX = { fg2: ["esquina", "esquina", "esquina", "casa", "torre", "muro", "escombro", "escombro", "maleza", "bajo", "bajo"], fg1: ["esquina", "esquina", "casa", "edificio", "muro", "escombro", "escombro", "maleza", "bajo", "bajo", "cajas"], sg: ["contenedor", "contenedor", "edificio", "esquina", "muro", "escombro", "maleza", "cajas", "cajas", "bajo"] };
const pickOf = (l) => l[Math.floor(Math.random() * l.length)];
const radius = (bits, p) => Math.max(...bits.flatMap((b) => b.poly.map((q) => G.dist(p, q))));
/** Reparte escenografía según un plano. Deja libres el centro y las franjas de despliegue. */
export async function generate(g, { plan = "ruinas", density = 1, mirror = false } = {}) {
  const T = B.table(), W = T.x1 - T.x0, H = T.y1 - T.y0, c = B.center(), used = B.pieces().map((p) => { const m = mean(p.poly); return { ...m, r: radius([p], m) }; }), out = [];
  const inside = (bits) => bits.every((b) => b.poly.every((q) => q.x > T.x0 + 0.3 && q.x < T.x1 - 0.3 && q.y > T.y0 + 0.3 && q.y < T.y1 - 0.3));
  const put = (bits, p, gap, band = 3) => {
    const r = radius(bits, p), tall = bits.some((b) => b.piece.height > 1);
    if (!inside(bits) || G.dist(p, c) < r + 1.2 || used.some((u) => G.dist(u, p) < u.r + r + gap)) return false;
    if (tall && (p.y - r < T.y0 + band || p.y + r > T.y1 - band)) return false;
    if (mirror && 2 * G.dist(p, c) < 2 * r + gap) return false;
    out.push(...bits); used.push({ ...p, r });
    if (mirror) { out.push(...mirrored(bits, c)); used.push({ x: 2 * c.x - p.x, y: 2 * c.y - p.y, r }); }
    return true;
  };
  const deg = () => Math.floor(rnd(0, 24)) * 15, any = () => ({ x: rnd(T.x0 + 1, T.x1 - 1), y: rnd(T.y0 + 1, T.y1 - 1) });
  if (plan === "canal") {
    const w = 3.2, gaps = [0.25, 0.75].map((f) => T.x0 + W * f), cuts = [T.x0, ...gaps.flatMap((x) => [x - 1.2, x + 1.2]), T.x1];
    for (let i = 0; i < cuts.length; i += 2) out.push(bit(G.box({ x: (cuts[i] + cuts[i + 1]) / 2, y: c.y }, cuts[i + 1] - cuts[i], w), "agua", { rough: true, name: "Canal" }));
    for (const x of gaps) out.push(bit(G.box({ x, y: c.y }, 2.4, w + 1), "puente", { name: "Puente" }));
    for (let x = T.x0; x <= T.x1; x += 2) used.push({ x, y: c.y, r: w / 2 });
  }
  if (plan === "calles") {
    const nx = Math.max(2, Math.round(W / 9)), ny = Math.max(2, Math.round((H - 6) / 8)), sx = W / nx, sy = (H - 6) / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (Math.random() < 0.55 + density * 0.3) { const p = { x: T.x0 + sx * (i + 0.5), y: T.y0 + 3 + sy * (j + 0.5) }; put(build(pickOf(g === "sg" ? ["contenedor", "edificio", "casa"] : ["casa", "casa", "edificio", "esquina"]), p, pickOf([0, 90]), rnd(0.9, 1.1)), p, 1); }
  }
  if (plan === "plaza") for (let i = 0; i < 6; i++) { const p = G.polar(c, i * 60 + 30, Math.min(W, H) * 0.29); put(build(pickOf(["casa", "esquina", "edificio"]), p, i * 60 + 120, 1), p, 0.6); if (i % 2) { const q = G.polar(c, i * 60, 5.5); put(build("columna", q), q, 0.5); } }
  const goal = Math.round(((W * H) / 58) * density) * (plan === "ruinas" ? 1 : 0.5), list = MIX[g];
  for (let n = 0, tries = 0; n < goal && tries < 1200; tries++) { const p = any(), k = pickOf(plan === "ruinas" ? list : list.filter((x) => !["casa", "edificio", "torre", "contenedor"].includes(x))); if (put(build(k, p, deg(), rnd(0.8, 1.15)), p, 1)) n += mirror ? 2 : 1; }
  const made = await canvas.scene.createEmbeddedDocuments("Drawing", toDrawings(out));
  return made.map((d) => d.id);
}

/* ───────── Escenarios propios ───────── */
const r2 = (n) => Math.round(n * 100) / 100;
/** Lee la mesa abierta: escenografía, criaturas sin banda y contadores, en pulgadas desde el centro. */
export function capture() {
  const c = B.center(), T = B.table(), rel = (p) => [r2(p.x - c.x), r2(p.y - c.y)];
  return {
    table: { w: r2((T.x1 - T.x0) / 12), h: r2((T.y1 - T.y0) / 12), ground: flag(canvas.scene).ground ?? canvas.scene.background?.src ?? "" },
    pieces: B.pieces().map((p) => ({ pts: p.poly.flatMap(rel), key: p.key, piece: { ...flag(p.doc).piece, key: undefined }, text: p.doc.text ?? "" })),
    layout: [...B.figures().filter((t) => t.actor.type === "creature" && !t.actor.system.band).map((t) => ["c", ...rel(B.posOf(t)), t.actor.system.kind]), ...B.loots().map((t) => ["t", ...rel(B.posOf(t)), t.actor.system.kind])],
  };
}
export const piecesToDrawings = (list) => { const c = B.center(); return (list ?? []).map((p) => { const poly = []; for (let i = 0; i < p.pts.length; i += 2) poly.push({ x: c.x + p.pts[i], y: c.y + p.pts[i + 1] }); const { key: _k, ...piece } = p.piece ?? {}; return B.drawingData(poly, p.key, piece, { text: p.text }); }); };
export const blank = (g) => ({ game: g, slug: `propio-${foundry.utils.randomID(8)}`, custom: true, name: "Escenario nuevo", roll: [0, 0], page: "", setup: "", rules: [], xp: [], loot: "", std: "todo", layout: [], pieces: [], events: [], target: "centro" });
const WHEN = ["inicio", "iniciativa", "recoger", "criaturas", "fin", "manual"];
/** Descarta lo que no se entiende de un escenario importado; devuelve null si no es utilizable. */
export function clean(s) {
  if (!s || !CAT[s.game] || typeof s.name !== "string") return null;
  const g = s.game, text = (v, n = 2000) => String(v ?? "").slice(0, n), num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d), arr = (v) => (Array.isArray(v) ? v : []), known = (k) => CAT[g].creatures.some((c) => c.slug === k);
  return {
    ...blank(g), slug: /^propio-\w+$/.test(s.slug) ? s.slug : blank(g).slug, name: text(s.name, 120) || "Sin nombre", setup: text(s.setup, 4000), rules: arr(s.rules).map((r) => text(r)).filter(Boolean), loot: text(s.loot), std: ["todo", "sinCentral", "no"].includes(s.std) ? s.std : "todo", target: s.target === "botin" ? "botin" : "centro",
    xp: arr(s.xp).filter(Array.isArray).map(([v, t, m]) => [num(v), text(t, 300), ...(num(m) > 0 ? [num(m)] : [])]),
    layout: arr(s.layout).filter((l) => Array.isArray(l) && ((l[0] === "c" && known(l[3])) || (l[0] === "t" && ["tesoro", "central", "datos", "fisico"].includes(l[3])))).map((l) => [l[0], num(l[1]), num(l[2]), l[3]]),
    pieces: arr(s.pieces).filter((p) => Array.isArray(p?.pts) && p.pts.length >= 6 && p.pts.every(Number.isFinite)).map((p) => ({ pts: p.pts, key: text(p.key, 20), piece: p.piece && typeof p.piece === "object" ? p.piece : {}, text: text(p.text, 60) })),
    table: s.table ? { w: Math.min(8, Math.max(1, num(s.table.w, 3))), h: Math.min(8, Math.max(1, num(s.table.h, 3))), ground: text(s.table.ground, 300) } : undefined,
    events: arr(s.events).filter((e) => WHEN.includes(e?.when)).map((e) => ({ when: e.when, text: text(e.text), ...(num(e.turn) > 0 ? { turn: num(e.turn) } : {}), ...(num(e.after) > 0 ? { after: num(e.after) } : {}), ...(num(e.min) > 1 ? { min: num(e.min) } : {}), ...(e.once ? { once: true } : {}), ...(Array.isArray(e.spawn) && known(e.spawn[0]) ? { spawn: [e.spawn[0], Math.max(1, num(e.spawn[1], 1))], at: ["borde", "esquina", "tesoro", "centro"].includes(e.at) ? e.at : 2 } : {}) })),
  };
}
export const customs = () => game.settings.get(ID, "scenarios") ?? [];
/** Suma los escenarios propios a los del manual para que sirvan en todas partes. */
export function syncCustom() {
  const l = customs().map(clean).filter(Boolean);
  for (const list of [SCENARIOS, ...Object.values(CAT).map((c) => c.scenarios)]) for (let i = list.length - 1; i >= 0; i--) if (list[i].custom) list.splice(i, 1);
  for (const s of l) { SCENARIOS.push(s); CAT[s.game].scenarios.push(s); }
}
export const saveScenario = (s) => { const x = clean(s), l = customs(), i = l.findIndex((y) => y.slug === x.slug); if (i < 0) l.push(x); else l[i] = x; return game.settings.set(ID, "scenarios", l); };
export const dropScenario = (slug) => game.settings.set(ID, "scenarios", customs().filter((s) => s.slug !== slug));
