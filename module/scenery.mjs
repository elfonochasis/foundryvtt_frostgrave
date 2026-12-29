/** Aspecto de la escenografía: elige la pieza renderizada que corresponde a cada polígono y la dibuja con su sombra. Las reglas solo miran el polígono. */
import { ID } from "./config.mjs";
import * as G from "./geometry.mjs";

/** Lienzo de cada imagen en pulgadas, variantes por ambientación y altura para la sombra. */
const ART = {
  muro: { l: [15, 22, 30, 40], h: 1.5, up: 2.6 }, bajo: { w: 3.9, h: 1.5, n: 2, up: 0.9 }, edificio: { w: 4.9, h: 3.9, sg: [4.8, 3.8], n: 2, up: 3 }, torre: { w: 4, h: 4, up: 5 }, columna: { w: 1.9, h: 1.9, sg: [1.8, 1.8], up: 2.6 },
  cajas: { w: 2.2, h: 1.8, n: 2, up: 0.8 }, contenedor: { w: 4.9, h: 2.7, n: { sg: 3 }, up: 2 }, escombro: { w: 5, h: 5, n: 3, up: 0.35 }, maleza: { w: 3.8, h: 3.8, n: 3, up: 0.7 }, agua: { w: 6, h: 6, n: 2 }, vado: { w: 6, h: 6, n: 2 }, lava: { w: 4.6, h: 4.6, n: 2, all: "fg2", glow: ["#ff6a1a", 5.5] },
  puente: { w: 3, h: 5, up: 0.5 }, canal: { w: 8, h: 5.2 }, piso: { w: 5.4, h: 4.8, n: 2 }, rincon: { w: 4.6, h: 4 }, plaza: { w: 11.6, h: 11.6 },
  tronco: { w: 3.4, h: 2.2, up: 0.4 }, tocon: { w: 2.8, h: 2, up: 0.5 }, hoguera: { w: 2.8, h: 2.8, up: 0.2, glow: ["#ff8a2a", 4.5] }, obelisco: { w: 2.4, h: 2.4, up: 1.8 }, barriles: { w: 1.8, h: 1.8, sg: [1.9, 1.7], up: 0.6 }, rocas: { w: 2.8, h: 2.4, up: 0.7 },
  generador: { w: 2.6, h: 1.8, up: 0.8 }, neumaticos: { w: 1.9, h: 1.8, up: 0.4 }, tuberias: { w: 3.2, h: 1.7, up: 0.5 }, carga: { w: 2.3, h: 1.7, up: 0.7 }, nube: { w: 1, h: 1, all: "fg2" },
};
export const artSrc = (n) => `systems/${ID}/assets/terreno/${n}.webp`;
const hash = (p) => Math.abs(Math.floor(Math.sin(p.x * 12.9898 + p.y * 78.233) * 43758.5453));
/** Una imagen: nombre, centro en pulgadas, escala y giro. */
export function art(name, g, p, { a = 0, sx = 1, sy = sx, v = 0, len = 0 } = {}) {
  const A = ART[name], [w, h] = A.l ? [len / 10 + 0.9, A.h] : (A[g] ?? [A.w, A.h]), n = typeof A.n === "object" ? (A.n[g] ?? 1) : (A.n ?? 1);
  return { n: `${name}-${A.all ?? g}-${len || (v || hash(p)) % n + 1}`, k: name, x: p.x, y: p.y, w: w * sx, h: h * sy, a };
}
const mid = (P) => ({ x: P.reduce((n, q) => n + q.x, 0) / P.length, y: P.reduce((n, q) => n + q.y, 0) / P.length });
/** Rectángulo de cuatro vértices: centro, lado largo, lado corto y giro del largo. */
const boxOf = (P) => { const [a, b, c] = P, u = G.dist(a, b), v = G.dist(b, c), long = u >= v, s = long ? a : b, e = long ? b : c; return { ...mid(P), l: Math.max(u, v), w: Math.min(u, v), a: (Math.atan2(e.y - s.y, e.x - s.x) * 180) / Math.PI }; };
/** Reparte un tramo largo en módulos y elige el largo más parecido. */
function run(name, g, B, unit) {
  const A = ART[name], n = Math.max(1, Math.round(B.l / unit)), l = B.l / n;
  return Array.from({ length: n }, (_, i) => {
    const p = G.polar(B, B.a, (i - (n - 1) / 2) * l), flip = hash(p) % 2 ? 180 : 0, sy = Math.min(1.5, Math.max(0.55, B.w / 0.5));
    if (!A.l) return art(name, g, p, { a: B.a + flip, sx: l / 3, sy });
    const len = A.l.reduce((x, y) => (Math.abs(y / 10 - l) < Math.abs(x / 10 - l) ? y : x)); return art(name, g, p, { a: B.a + flip, sx: l / (len / 10), sy, len });
  });
}
/** Imagen que le toca a un polígono según su tipo de terreno. Devuelve [] si se queda con el relleno liso. */
export function artFor(poly, key, piece, g) {
  if (piece.power && !["niebla", "humo", "vapor", "agua", "lava", "puente"].includes(key)) return [];
  const four = poly.length === 4, B = four ? boxOf(poly) : null, c = mid(poly), r = four ? 0 : poly.reduce((n, q) => n + G.dist(c, q), 0) / poly.length;
  if (["niebla", "humo", "vapor"].includes(key)) { const R = four ? B.l / 2 : r; return [{ ...art("nube", g, c), w: R * 2.5, h: (four ? Math.max(B.w, B.l * 0.3) : R * 2) * 1.25, a: four ? B.a : 0, tint: { niebla: "#eaf5fb", humo: "#4c5054", vapor: "#f4f6f0" }[key] }]; }
  if (four) {
    if (key === "ruina" && B.w <= 1) return run("muro", g, B, B.l > 4.8 ? 3.6 : 99);
    if (key === "bajo" && B.w <= 1) return run("bajo", g, B, B.l > 4 ? 3 : 99);
    if (["ruina", "edificio"].includes(key)) return B.l / B.w > 1.8 ? [art("contenedor", g, c, { a: B.a, sx: B.l / 4, sy: B.w / 1.8 })] : [art("edificio", g, c, { a: B.a, sx: B.l / 4, sy: B.w / 3 })];
    if (key === "puente") return B.l < 2.2 ? [art("cajas", g, c, { a: B.a, sx: B.l / 1.4, sy: B.w })] : [art("puente", g, c, { a: B.a - 90, sx: B.w / 2.4, sy: B.l / 4.2 })];
    if (key === "agua") return [{ ...art("canal", g, c), n: `canal-${g}-1`, w: B.l, h: (5.2 * B.w) / 3.2, a: B.a, tile: B.w / 3.2, off: c.x - B.l / 2 }];
    return [];
  }
  const s = { ruina: ["columna", 0.5], edificio: ["torre", 1.6], escombro: ["escombro", 2 * 0.96], maleza: ["maleza", 1.4 * 0.96], agua: [piece.deep ? "agua" : "vado", 2.4 * 0.96], lava: ["lava", 1.8 * 0.96] }[key];
  return s ? [art(s[0], g, c, { sx: r / s[1], a: s[0] === "columna" ? 0 : hash(c) % 360 })] : [];
}
/** Contorno irregular de la variante v; es el mismo con el que se renderizó la imagen. */
export const VARIANTS = (k) => ART[k].n ?? 1;

/* ───────── Dibujo ───────── */
const SUN = { x: 0.17, y: 0.2 }; // pulgadas de sombra por pulgada de altura
const shades = new Map();
const load = (src) => { const f = foundry.canvas?.loadTexture ?? globalThis.loadTexture; return f ? f(src) : new Promise((ok, no) => { const t = PIXI.Texture.from(src); t.baseTexture.valid ? ok(t) : (t.baseTexture.once("loaded", () => ok(t)), t.baseTexture.once("error", no)); }); };
/** Silueta desenfocada de una imagen, a un sexto de su tamaño. */
function shadeOf(n, tex) {
  if (shades.has(n)) return shades.get(n);
  const src = tex.baseTexture.resource?.source; if (!src) return null;
  const s = 6, pad = 5, w = Math.ceil(tex.width / s), h = Math.ceil(tex.height / s), a = new OffscreenCanvas(w + pad * 2, h + pad * 2), b = new OffscreenCanvas(a.width, a.height), x = a.getContext("2d"), y = b.getContext("2d");
  x.drawImage(src, pad, pad, w, h); x.globalCompositeOperation = "source-in"; x.fillStyle = "#05080c"; x.fillRect(0, 0, a.width, a.height); y.filter = "blur(1.6px)"; y.drawImage(a, 0, 0);
  const c = document.createElement("canvas"); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0);
  const t = PIXI.Texture.from(c); t.fgx = a.width / w; t.fgy = a.height / h; shades.set(n, t); return t;
}
let halo;
const glowTexture = () => { if (halo) return halo; const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "#fff"); g.addColorStop(0.35, "#ffffff66"); g.addColorStop(1, "#fff0"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (halo = PIXI.Texture.from(c)); };
const num = (c) => Number.parseInt(c.slice(1), 16);
/** Viste un dibujo del lienzo con sus imágenes. Si alguna no carga, queda el relleno de color. */
export async function dress(d) {
  const doc = d.document, pc = doc.flags?.[ID]?.piece, host = d.shape ?? d, A = pc?.art;
  if (!A?.list?.length || host.destroyed) return;
  const k = canvas.scene.grid.units === "in" ? canvas.dimensions.distancePixels : canvas.dimensions.size, sig = [doc.shape.width, doc.shape.height, doc.rotation, k, pc.breached, A.list.length].join();
  if (d._fgArt?.parent === host && d._fgSig === sig) return;
  d._fgSig = sig;
  const T = await Promise.all(A.list.map((a) => load(artSrc(a.n)).catch(() => null)));
  if (host.destroyed || d._fgSig !== sig) return;
  if (d._fgArt && !d._fgArt.destroyed) d._fgArt.destroy({ children: true });
  const box = (d._fgArt = new PIXI.Container()), low = new PIXI.Container(), top = new PIXI.Container(), rx = doc.shape.width / k / A.w, ry = doc.shape.height / k / A.h, rot = ((doc.rotation ?? 0) * Math.PI) / 180;
  box.eventMode = "none"; box.addChild(low, top); if (pc.breached) box.alpha = 0.5;
  A.list.forEach((a, i) => {
    const t = T[i], x = a.x * rx * k, y = a.y * ry * k, w = a.w * rx * k, h = a.h * ry * k, an = (a.a * Math.PI) / 180, up = (ART[a.k]?.up ?? 0) * Math.min(1.4, Math.sqrt(a.w * a.h / ((ART[a.k].w ?? a.w) * ART[a.k].h)));
    if (!t) { const g = top.addChild(new PIXI.Graphics()); g.beginFill(num(doc.fillColor?.css ?? String(doc.fillColor)) || 0x888888, 0.8).drawPolygon(doc.shape.points).endFill(); return; }
    const S = up ? shadeOf(a.n, t) : null;
    if (S) for (const f of [0.25, 0.5, 0.75, 1]) { const s = low.addChild(new PIXI.Sprite(S)), ox = SUN.x * up * f * k, oy = SUN.y * up * f * k; s.anchor.set(0.5); s.width = w * S.fgx; s.height = h * S.fgy; s.rotation = an; s.alpha = 0.2; s.position.set(x + ox * Math.cos(rot) + oy * Math.sin(rot), y - ox * Math.sin(rot) + oy * Math.cos(rot)); }
    let s;
    if (a.tile) { s = new PIXI.TilingSprite(t, w, h); s.tileScale.set(h / t.height); s.tilePosition.x = -((a.off * k) % (t.width * s.tileScale.x)); t.baseTexture.wrapMode = PIXI.WRAP_MODES.REPEAT; } else { s = new PIXI.Sprite(t); s.width = w; s.height = h; }
    s.anchor.set(0.5); s.position.set(x, y); s.rotation = an; if (a.tint) s.tint = num(a.tint); top.addChild(s);
    const G_ = ART[a.k]?.glow; if (G_) { const q = top.addChild(new PIXI.Sprite(glowTexture())); q.anchor.set(0.5); q.position.set(x, y); q.width = q.height = G_[1] * k * (a.w / ART[a.k].w); q.tint = num(G_[0]); q.blendMode = PIXI.BLEND_MODES.ADD; q.alpha = 0.3; }
  });
  host.addChild(box);
}
/** Datos que se guardan en el dibujo: imágenes en coordenadas del propio polígono. */
export const packArt = (list, poly) => { const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys), r = (n) => Math.round(n * 1000) / 1000; return { w: r(Math.max(...xs) - x), h: r(Math.max(...ys) - y), list: list.map((a) => ({ ...a, x: r(a.x - x), y: r(a.y - y), w: r(a.w), h: r(a.h) })) }; };
export function hook() {
  Hooks.on("drawDrawing", (d) => void dress(d));
  Hooks.on("refreshDrawing", (d) => void dress(d));
}
