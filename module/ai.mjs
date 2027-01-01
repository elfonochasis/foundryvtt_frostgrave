/** Criaturas sin control: sigue paso a paso el procedimiento de cada manual. */
import { icon, esc } from "./config.mjs";
import * as R from "./rules.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import * as A from "./actions.mjs";
import * as M from "./match.mjs";
import { say, setting } from "./ui.mjs";
import { up, delToken } from "./socket.mjs";
import { t as tr } from "./i18n.mjs";

const nm = (t) => t.name || t.actor.name;
const tk = (id) => canvas.scene.tokens.get(id) ?? null;
const pause = (ms) => new Promise((r) => setTimeout(r, setting("fastAI") ? 0 : ms));
const REACH = 10; // la primera edición solo mira a 10″

/** Orden: de más a menos Salud. */
export const queue = () => M.eligibleFor("", 3).filter((t) => t.actor.type === "creature" || t.actor.system.control === "salvaje").sort((a, b) => b.actor.system.health.value - a.actor.system.health.value);
export async function runNext() { const t = queue()[0]; if (t) await runOne(t); return !!t; }
export async function runAll() { for (let i = 0; i < 80 && queue().length; i++) if (!(await runNext())) break; }

/** Punto objetivo del escenario (Stargrave). */
function targetPoint(t) {
  const s = M.scenario();
  if (t.actor.system.game !== "sg") return null;
  if (!s) return B.center();
  if (s.target === "centro") return B.center();
  if (s.target === "botin") { const l = [...B.loots(), ...B.figures().filter((o) => o.actor.system.state.loot.length && o.id !== t.id)].map(B.posOf), A0 = B.posOf(t); return l.sort((a, b) => G.dist(A0, a) - G.dist(A0, b))[0] ?? null; }
  return null;
}
/** Miembros de banda visibles, del más cercano al más lejano. */
function prey(t) {
  const g = t.actor.system.game, sees = (o) => !!o.s.clear;
  let l = A.targets(t, { range: g === "fg1" ? REACH : 99 }).filter(sees).filter((x) => x.t.actor.side);
  if (!["anfibio", "acuatico", "volador", "etereo", "levita"].some((k) => t.actor.has(k))) l = l.filter((x) => !A.inWater(x.t));
  if (t.actor.has("odioDisparos")) { const hot = l.filter((x) => x.t.actor.system.act.shotTurn === M.get().turn && M.get().turn > 0); if (hot.length) l = hot; }
  return l;
}
async function path(t, goal, budget, stopAt = 0) {
  const p = B.posOf(t), opts = B.moveOpts(t.actor), others = B.figures().filter((o) => o.id !== t.id).map(B.posOf), rep = B.pieces().filter((x) => (x.repel ?? []).some((k) => t.actor.has(k)) || (x.key === "agua" && x.deep && !["anfibio", "acuatico", "volador", "etereo", "levita"].some((k) => t.actor.has(k)))).map((x) => ({ poly: x.poly, solid: true }));
  const T = [...B.terrain(), ...rep], blockers = others.filter((o) => o.id !== goal.id);
  const full = G.findPath(p, goal, { terrain: B.passable(T, t.actor), walls: B.walls(), blockers, bounds: B.table(), r: p.r, near: stopAt, opts });
  if (full.length < 2) return null;
  const last = full.at(-1);
  if (stopAt && G.dist(last, goal) > stopAt + 0.02 && G.dist(last, goal) < stopAt + 0.6) full.push(G.toward(goal, last, stopAt));
  return G.cutPath(full, budget, T, opts);
}
async function moveBy(t, pts) { if (!pts || pts.length < 2) return false; const a = B.posOf(t); B.flash({ path: pts, r: a.r }, "#ff5a36", 1100); await pause(300); await A.finishMove(t, { points: pts, end: pts.at(-1), contact: false, quiet: true }, { noForce: true, exit: false }); return tk(t.id) ? G.dist(a, B.posOf(t)) > 0.05 : true; }
async function charge(t, foe, budget) {
  const q = B.posOf(foe), p = B.posOf(t);
  await moveBy(t, await path(t, q, budget, p.r + q.r + 0.03));
  if (tk(t.id) && tk(foe.id) && B.engaged(t).length) { await A.contact(t); return true; }
  return false;
}
async function wander(t, budget) {
  const tp = targetPoint(t), p = B.posOf(t);
  if (tp && G.dist(p, tp) > 0.6) { await say({ actor: t.actor, title: nm(t), body: `<p>${tr("frostgrave.UI.AvanzaHaciaElPuntoObjetivo")}</p>` }); return moveBy(t, await path(t, { ...tp, id: "" }, budget)); }
  const deg = Math.random() * 360, W = B.walls(), T = B.terrain().filter((x) => x.solid || x.height || x.block), others = B.figures().filter((o) => o.id !== t.id).map(B.posOf), fly = B.moveOpts(t.actor).fly;
  let end = p, left = budget;
  for (let d = 0.2; left > 0; d += 0.2) {
    const q = G.polar(p, deg, d);
    left -= G.pathCost([end, q], B.terrain().filter((x) => x.rough), B.moveOpts(t.actor)).cost;
    if (left < 0) break;
    const c = B.clampTable(q, p.r);
    if (G.dist(c, q) > 0.01 || W.some(([u, v]) => G.segHit(p, q, u, v)) || (!fly && T.some((s) => G.shapeDist(q, s) < p.r * 0.8 && G.shapeDist(p, s) >= p.r * 0.8)) || others.some((o) => G.dist(q, o) < p.r + o.r)) break;
    end = q;
  }
  await say({ actor: t.actor, title: nm(t), body: `<p>${tr("frostgrave.UI.VagaPSinRumbo", { p: G.dist(p, end).toFixed(1) })}</p>`, img: icon("paw-print") });
  await moveBy(t, [p, end]);
  const hit = B.engaged(t);
  if (hit.length) await A.contact(t);
}
/** Dispara a los blancos más cercanos: varios si tiene disparos múltiples. */
async function volley(t, list) {
  const a = t.actor, w = a.guns[0], n = Number(a.system.traits.multiDisparo ?? 1);
  await M.spend(t, "otra", { shot: true });
  for (const [i, x] of list.slice(0, Math.max(1, n)).entries()) {
    if (!tk(x.t.id) || !tk(t.id)) continue;
    const atk = A.attackOf(a, w);
    if (i) atk.parts.push([tr("frostgrave.UI.DisparosMultiples"), -2]);
    const tg = await A.randomInMelee(x.t, a.system.game), r = await A.shot(t, tg, atk);
    if (r.jam) { await up(w, { "system.jammed": true }); break; }
  }
}
/** Activa una criatura según las reglas, con la manada si la tiene. */
export async function runOne(t) {
  if (!t || !tk(t.id)) return;
  const pack = t.actor.has("manada") ? B.figures().filter((o) => !o.actor.side && o.actor.system.kind === t.actor.system.kind && o.id !== t.id && B.gapOf(o, t) <= 0.6 && (!M.on() || o.actor.system.act.turn !== M.get().turn)) : [];
  const head = pack.length ? [t, ...pack][Math.floor(Math.random() * (pack.length + 1))] : t;
  await solo(head);
  for (const o of [t, ...pack].filter((x) => x.id !== head.id)) if (tk(o.id)) await solo(o, tk(head.id));
}
async function solo(t, leader = null) {
  if (M.on()) { await M.patch({ current: "", group: [] }); if (!(await M.activate(t, { silent: true }))) return void (tk(t.id) && (await M.finish(t))); }
  B.look(t);
  await pause(350);
  const a = t.actor, g = a.system.game, total = M.on() ? a.system.act.left : 2;
  let moved = 0;
  const alive = () => !!tk(t.id), step = () => R.moveAllowance(a.system.eff.move, moved);
  // Huida tras cumplir su objetivo (genio)
  const flee = a.system.kind === "genio" && (B.flag(t).kills ?? 0) >= 3;
  // Pacífico: con la Salud intacta solo un movimiento al azar
  if (a.has("pacifico") && a.system.health.value >= a.system.health.max && !B.engaged(t).length) { await wander(t, a.system.eff.move); if (alive()) return M.on() ? M.finish(t) : null; return; }
  for (let i = 0; i < total && alive(); i++) {
    const foes = B.engaged(t);
    // 1. ¿Está en combate? Ataca al de menos Salud
    if (foes.length) { const f = [...foes].sort((x, y) => x.actor.system.health.value - y.actor.system.health.value)[0]; if (M.on()) await M.spend(t, "otra"); await A.fight(t, f, { charged: moved > 0 }); await pause(350); continue; }
    if (flee && i === 0) { const p = B.posOf(t), T = B.table(), e = [{ x: T.x0 + p.r, y: p.y }, { x: T.x1 - p.r, y: p.y }, { x: p.x, y: T.y0 + p.r }, { x: p.x, y: T.y1 - p.r }].sort((x, y) => G.dist(p, x) - G.dist(p, y))[0]; if (G.dist(p, e) < 0.3) { await delToken(t); return; } await moveBy(t, await path(t, { ...e, id: "" }, step())); moved++; if (M.on()) await M.spend(t, "mover"); continue; }
    // 2. ¿Hay alguien a la vista?
    const seen = prey(t), gun = a.guns.find((w) => !w.system.jammed);
    if (gun && !a.has("disparoSorpresa")) {
      const near = seen.filter((x) => x.s.dist <= gun.system.weapon.range);
      if (g === "fg1" ? moved && i > 0 && near.length : near.length) { await volley(t, near); break; }
    } else if (a.guns.length && a.guns[0].system.jammed) { await A.clearJam(t); continue; }
    if (a.fx("pinned")) { await A.fightHand(t); continue; }
    if (seen.length) { const goal = leader && seen.some((x) => x.t.id === leader.id) ? leader : seen[0].t; if (M.on()) await M.spend(t, "mover", { moved: true }); await charge(t, goal, step()); moved++; await pause(300); continue; }
    if (leader && tk(leader.id) && B.gapOf(t, leader) > 0.5) { if (M.on()) await M.spend(t, "mover"); await moveBy(t, await path(t, B.posOf(leader), step(), B.posOf(t).r + B.posOf(leader).r + 0.05)); moved++; continue; }
    // 3. Movimiento aleatorio o hacia el punto objetivo; solo sigue si aparece un blanco
    if (M.on()) await M.spend(t, "mover", { moved: true });
    await wander(t, step());
    moved++;
    if (!alive() || (!B.engaged(t).length && !prey(t).length)) break;
  }
  if (alive() && M.on()) await M.finish(t);
}
export { esc };
