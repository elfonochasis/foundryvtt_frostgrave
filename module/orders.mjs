/** Órdenes para los aliados: el jugador decide el plan y la figura gasta sus acciones con las mismas reglas que a mano. */
import { ID, GAMES } from "./config.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import * as A from "./actions.mjs";
import * as M from "./match.mjs";
import { warn } from "./ui.mjs";
import { registraDatos } from "./i18n.mjs";

export const ORDERS = {
  "": ["Sin orden", "position-marker", "La llevas tú."],
  seguir: ["Escoltar", "shaking-hands", "Se mantiene a 3″ de su líder y ataca a quien tenga a tiro."],
  tesoro: ["Tesoro", "open-treasure-chest", "Va al contador libre más cercano, lo coge y se lo lleva por el borde más próximo."],
  atacar: ["Atacar", "crossed-swords", "Carga contra el enemigo más cercano, o le dispara si lleva arma."],
  aguantar: ["Aguantar", "checked-shield", "No se mueve. Combate y dispara desde donde está."],
  salir: ["Retirarse", "exit-door", "Sale por el borde más cercano."],
};
export const orderOf = (a) => (a?.getFlag(ID, "order") in ORDERS ? a.getFlag(ID, "order") : "");
export const setOrder = (a, k) => a.setFlag(ID, "order", k);
const tk = (id) => canvas.scene?.tokens.get(id) ?? null;
const mineSide = (t) => B.figures().filter((o) => o.id !== t.id && o.actor.side === t.actor.side);
export const exitPoint = (p, T = B.table()) => [{ x: T.x0 - 1.5, y: p.y }, { x: T.x1 + 1.5, y: p.y }, { x: p.x, y: T.y0 - 1.5 }, { x: p.x, y: T.y1 + 1.5 }].sort((a, b) => G.dist(p, a) - G.dist(p, b))[0];
/** Destinos posibles, del mejor al peor. */
function goals(t, order) {
  const p = B.posOf(t), around = (q, d) => [0, 30, -30, 60, -60, 100, -100, 150, 180].map((a) => G.polar(q, (Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI + a, d));
  if (order === "salir" || (t.actor.system.state.loot.length && order !== "aguantar")) return [exitPoint(p)];
  if (order === "tesoro") { const taken = mineSide(t).filter((o) => orderOf(o.actor) === "tesoro" && !o.actor.system.state.loot.length), l = B.loots().map(B.posOf).sort((a, b) => G.dist(p, a) - G.dist(p, b)); const own = l.find((q) => !taken.some((o) => G.dist(B.posOf(o), q) < G.dist(p, q) - 0.1)) ?? l[0]; return own ? around(own, own.r + p.r + 0.05) : []; }
  if (order === "seguir") { const L = mineSide(t).find((o) => o.actor.system.role === "lider") ?? mineSide(t).find((o) => o.actor.system.role); return L && B.gapOf(t, L) > 2 ? around(B.posOf(L), B.posOf(L).r + p.r + 1.4) : []; }
  if (order === "atacar") { const near = B.figures().filter((o) => B.hostile(t, o)).sort((a, b) => B.gapOf(t, a) - B.gapOf(t, b)); return near.slice(0, 3).map(B.posOf); }
  return [];
}
const canShoot = async (t) => { const w = (await A.guns(t.actor)).find((i) => !i.system.jammed && i.system.loaded && !i.system.weapon.grenade && !i.system.weapon.flame); return !!w && !t.actor.system.act.shot && !B.engaged(t).length && !A.inWater(t) && A.targets(t, { range: w.system.weapon.range }).some((x) => !B.engaged(x.t).length); };
/** Activa una figura propia y cumple su orden. Devuelve si ha llegado a actuar. */
export async function runOrder(t) {
  const a = t.actor, given = orderOf(a), order = given === "tesoro" && a.has("animal") ? "atacar" : given; // los animales no cogen tesoros
  if (!order) return !!warn(`${t.name} no tiene ninguna orden.`);
  if (!M.on()) return !!warn("Las órdenes se cumplen durante una partida.");
  const fresh = () => a.system.act.turn !== M.get().turn;
  if (fresh() && !(await M.activate(t))) return false;
  for (let i = 0; i < 6 && tk(t.id) && a.system.act.left > 0 && !a.system.act.done; i++) {
    const s = a.system, left = s.act.left, spare = s.act.moves > 0 || s.act.total < 2 || s.act.other < s.act.total - 1, foes = B.engaged(t);
    if (foes.length) { if (spare) await A.fightAction(t, [...foes].sort((x, y) => x.actor.system.health.value - y.actor.system.health.value)[0]); }
    else if (order === "tesoro" && spare && !s.state.loot.length && A.lootNear(t).length) await A.lootAction(t);
    else if (!["tesoro", "salir"].includes(order) && spare && (await canShoot(t))) await A.shootAction(t, { auto: true });
    else if (!["tesoro", "salir"].includes(order) && spare && a.gear((x) => x.system.jammed || (x.system.weapon?.reload && !x.system.loaded)).length) await A.clearJam(t);
    if (!tk(t.id)) return true;
    if (a.system.act.left < left || a.system.act.done) continue;
    if (B.engaged(t).length) break; // ya ha gastado su acción libre y trabado no puede moverse
    const p = B.posOf(t);
    let moved = false;
    const budget = Math.max(0.1, (a.system.act.moves ? 0.5 : 1) * a.system.eff.move), plan = B.planner(t, { budget }).plan;
    for (const goal of goals(t, order)) {
      // Si el sitio está ocupado, se queda un poco antes en el mismo camino
      const full = plan(goal), to = !full.why ? goal : [0.75, 0.5, 0.25].map((f) => G.cutPath(full.points, budget * f, B.terrain(), B.moveOpts(a)).at(-1)).find((q) => G.dist(q, p) > 0.3 && !plan(q).why);
      if (!to) continue;
      await A.moveAction(t, { to, sure: true });
      moved = !tk(t.id) || a.system.act.left < left;
      if (moved) break;
    }
    if (!tk(t.id)) return true;
    if (!moved || G.dist(p, B.posOf(t)) < 0.05) break;
  }
  if (tk(t.id) && !a.system.act.done) await M.finish(t);
  return true;
}
/** Cumple de seguido las órdenes de todas las figuras que el jugador puede activar en esta fase. */
export async function runOrders() {
  const m = M.get(), side = M.nowBand();
  if (!M.on() || m.phase < 0 || m.phase > 2) return warn("Ahora no le toca a ninguna banda.");
  const list = () => M.eligibleFor(side, m.phase).filter((t) => t.actor.isOwner && orderOf(t.actor) && !t.actor.system.role && (m.phase === 2 || M.get().eligible.includes(t.id)));
  if (!list().length) return warn(`Nadie con órdenes puede activarse. Dalas en el panel de ${GAMES[m.game].band.toLowerCase()}.`);
  for (let i = 0, last = null; i < 20; i++) { const t = list()[0]; if (!t || t.id === last || M.nowBand() !== side || M.get().phase !== m.phase) break; last = t.id; if (m.phase < 2 && M.get().used >= M.quota(side, m.phase)) break; if (!(await runOrder(t))) break; }
}

registraDatos({ ORDERS });
