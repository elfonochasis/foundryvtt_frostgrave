/** Geometría en pulgadas, sin Foundry. Punto = {x, y}. */
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const toward = (a, b, d) => { const L = dist(a, b); return L ? lerp(a, b, d / L) : { x: a.x + d, y: a.y }; };
export const away = (a, from, d) => toward(a, { x: 2 * a.x - from.x, y: 2 * a.y - from.y }, d);
/** Separación entre peanas: {x, y, r}. */
export const gap = (a, b) => Math.max(0, dist(a, b) - (a.r ?? 0) - (b.r ?? 0));
export const polar = (p, deg, d) => ({ x: p.x + Math.cos((deg * Math.PI) / 180) * d, y: p.y + Math.sin((deg * Math.PI) / 180) * d });
export function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
export function segHit(a, b, c, d) {
  const p = cross(a, b, c), q = cross(a, b, d), r = cross(c, d, a), s = cross(c, d, b);
  return p * q < 0 && r * s < 0;
}
export const inPoly = (p, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i].y > p.y !== P[j].y > p.y && p.x < ((P[j].x - P[i].x) * (p.y - P[i].y)) / (P[j].y - P[i].y) + P[i].x) c = !c;
  return c;
};
export const polyHit = (a, b, P) => P.some((q, i) => segHit(a, b, q, P[(i + 1) % P.length]));
/** Rectángulo girado centrado en p. */
export function box(p, w, h, deg = 0) {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => ({ x: p.x + x * c - y * s, y: p.y + x * s + y * c }));
}
/** Pieza = {circle:{x,y,r}} o {poly:[...]}. */
export const inShape = (p, s) => (s.circle ? dist(p, s.circle) <= s.circle.r : inPoly(p, s.poly));
export const shapeDist = (p, s) => (s.circle ? Math.max(0, dist(p, s.circle) - s.circle.r) : inPoly(p, s.poly) ? 0 : Math.min(...s.poly.map((q, i) => segDist(p, q, s.poly[(i + 1) % s.poly.length]))));
export const crossShape = (a, b, s) => (s.circle ? segDist(s.circle, a, b) < s.circle.r : polyHit(a, b, s.poly) || inPoly(a, s.poly) || inPoly(b, s.poly));
/** Plantilla de lanzallamas del manual: 8″ de largo, de 0,4″ en la boca a 3″ en el extremo. */
export function flame(p, deg) {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  return [[0, -0.2], [8, -1.5], [8, 1.5], [0, 0.2]].map(([x, y]) => ({ x: p.x + x * c - y * s, y: p.y + x * s + y * c }));
}
/** ¿Toca la peana la pieza? */
export const touches = (t, s, extra = 0) => shapeDist(t, s) <= (t.r ?? 0) + extra;

/**
 * Coste en pulgadas de un tramo. terrain: [{poly|circle, rough, height, solid}].
 * El terreno difícil cuenta doble; un obstáculo cuesta 2″ por pulgada (o fracción) de altura.
 */
export function pathCost(points, terrain, { noRough = false, noClimb = false, fly = false } = {}) {
  let cost = 0, blocked = null;
  const over = new Set();
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], L = dist(a, b), n = Math.max(1, Math.ceil(L / 0.25));
    for (let k = 0; k < n; k++) {
      const m = lerp(a, b, (k + 0.5) / n), rough = !noRough && !fly && terrain.some((t) => t.rough && inShape(m, t));
      cost += (L / n) * (rough ? 2 : 1);
    }
    for (const t of terrain) {
      if (!crossShape(a, b, t)) continue;
      if (t.solid) blocked ??= { from: a, to: b, t };
      if (t.height && !noClimb && !fly && !over.has(t) && !(i === 1 && inShape(points[0], t))) { over.add(t); cost += 2 * Math.ceil(t.height); }
    }
  }
  return { cost: Math.round(cost * 100) / 100, blocked };
}

/**
 * Camino más barato en una rejilla de medio paso. Devuelve los puntos desde a hasta lo más cerca posible de b.
 * walls: [[p, q], …] muros infranqueables; blockers: peanas {x,y,r}; bounds: {x0,y0,x1,y1}.
 */
export function findPath(a, b, { terrain = [], walls = [], blockers = [], bounds, r = 0.5, near = 0, step = 0.5, opts = {} }) {
  const key = (i, j) => i * 4096 + j, X = (i) => a.x + i * step, Y = (j) => a.y + j * step, O = 2048;
  const seen = new Map([[key(O, O), { g: 0, i: O, j: O, from: null }]]), open = [{ f: dist(a, b), k: key(O, O) }];
  const P = (n) => ({ x: X(n.i - O), y: Y(n.j - O) }), done = new Set();
  let best = null, bestD = Infinity, count = 0;
  const free = (p) => p.x - r >= bounds.x0 && p.y - r >= bounds.y0 && p.x + r <= bounds.x1 && p.y + r <= bounds.y1 && !blockers.some((c) => dist(p, c) < r + c.r - 0.05) && !terrain.some((t) => t.solid && !opts.fly && shapeDist(p, t) < r * 0.5);
  const push = (e) => { let i = open.push(e) - 1; for (let u; i && open[(u = (i - 1) >> 1)].f > e.f; i = u) open[i] = open[u]; open[i] = e; };
  const pop = () => { const top = open[0], e = open.pop(); if (open.length) { let i = 0; for (let c; (c = 2 * i + 1) < open.length; i = c) { if (c + 1 < open.length && open[c + 1].f < open[c].f) c++; if (open[c].f >= e.f) break; open[i] = open[c]; } open[i] = e; } return top; };
  while (open.length && count++ < 20000) {
    const { k } = pop();
    if (done.has(k)) continue;
    done.add(k);
    const n = seen.get(k), p = P(n), d = dist(p, b);
    if (d < bestD - 1e-6) { bestD = d; best = n; }
    if (d <= near + step * 0.5) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i = n.i + di, j = n.j + dj, q = key(i, j);
      if (done.has(q)) continue;
      const np = P({ i, j });
      if (!free(np) || walls.some(([u, v]) => segHit(p, np, u, v) || segDist(np, u, v) < r * 0.35)) continue;
      const g = n.g + pathCost([p, np], terrain, opts).cost;
      if (g < (seen.get(q)?.g ?? Infinity)) { seen.set(q, { g, i, j, from: k }); push({ f: g + dist(np, b), k: q }); }
    }
  }
  const raw = [];
  for (let n = best; n; n = n.from == null ? null : seen.get(n.from)) raw.unshift({ ...P(n), g: n.g });
  // Tensa el camino: quita los escalones de la rejilla si el tramo recto está libre y no cuesta más
  const clear = (u, v) => { const n = Math.ceil(dist(u, v) / 0.2); for (let i = 1; i <= n; i++) { const p = lerp(u, v, i / n); if (!free(p) || walls.some(([c, d]) => segDist(p, c, d) < r * 0.35)) return false; } return !walls.some(([c, d]) => segHit(u, v, c, d)) && pathCost([u, v], terrain, opts).cost <= v.g - u.g + 0.02; };
  const out = [raw[0]];
  for (let i = 0; i < raw.length - 1; ) { let j = Math.min(raw.length - 1, i + 60); while (j > i + 1 && !clear(raw[i], raw[j])) j--; out.push(raw[j]); i = j; }
  return out;
}
/** Recorta un camino a un presupuesto de movimiento. */
export function cutPath(points, budget, terrain = [], opts = {}) {
  const out = [points[0]];
  let left = budget;
  for (let i = 1; i < points.length; i++) {
    const a = out.at(-1), c = pathCost([a, points[i]], terrain, opts).cost;
    if (c <= left + 1e-6) { out.push(points[i]); left -= c; continue; }
    for (let k = 9; k > 0; k--) { const m = lerp(a, points[i], k / 10); if (pathCost([a, m], terrain, opts).cost <= left) { out.push(m); break; } }
    break;
  }
  return out;
}
/** Primer punto del camino que queda a d pulgadas (entre peanas) de otra. */
export function firstNear(points, r, target, d) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(dist(a, b) / 0.1));
    for (let k = 1; k <= n; k++) { const p = lerp(a, b, k / n); if (dist(p, target) - r - target.r <= d) return { index: i, point: p }; }
  }
  return null;
}
