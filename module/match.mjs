/** Partida: iniciativa, fases, activaciones, sucesos de escenario y barra de turno. */
import { ID, GAMES, CAT, icon, esc, creatureData, lootData, SCENARIOS, CREATURE, UNWANTED, encounterTable } from "./config.mjs";
import * as R from "./rules.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import * as A from "./actions.mjs";
import { checkEffects, castPower, useItem, ownOngoing, releaseOwn } from "./cast.mjs";
import { ask, confirm, pick, say, d20, face, btn, warn, setting, CHAT, settle, theme } from "./ui.mjs";
import { isActive } from "./special.mjs";
import { ORDERS, orderOf, setOrder, runOrder, runOrders } from "./orders.mjs";
import { up, asGM, delItems, delDrawing, delToken } from "./socket.mjs";
import { t as tr } from "./i18n.mjs";

export const EMPTY = { active: false, game: "fg2", scene: "", turn: 0, phase: -1, bands: [], order: [], idx: 0, init: {}, eligible: [], used: 0, group: [], current: "", storm: 0, words: [], dark: 0, taken: 0, scenario: "", fired: [], unwanted: false, fast: [], timewalk: null, surprised: [], scope: [], bellOff: false, counts: {} };
export const get = () => { try { return { ...EMPTY, ...game.settings.get(ID, "match") }; } catch { return { ...EMPTY }; } };
/** ¿Hay partida en la escena visible? */
export const on = () => { const m = get(); return m.active && m.scene === canvas.scene?.id; };
export const scenario = () => SCENARIOS.find((s) => s.game === get().game && s.slug === get().scenario) ?? null;
export const setMatch = (d) => game.settings.set(ID, "match", { ...get(), ...d });
export const patch = (d) => (game.user.isGM ? setMatch(d) : asGM("match", { data: d }));
export const remote = (fn, ...args) => (game.user.isGM ? REMOTE[fn](...args) : asGM("call", { fn, args }));
const bandOf = (id) => game.actors.get(id);
const nm = (t) => t.name || t.actor.name;
const tk = (id) => canvas.scene?.tokens.get(id) ?? null;
const fresh = (t) => t.actor.system.act.turn !== get().turn;
const mine = (t) => t.actor.isOwner;

/* ───────── Lo que solo puede hacer el director ───────── */
export const REMOTE = {
  summon: async ({ g, slug, n = 1, p, control = "", summoner = "", summonerActor = "", hp = 0 }) => {
    const folder = game.folders.find((f) => f.type === "Actor" && f.getFlag(ID, "fauna")) ?? (await Folder.create({ name: tr("frostgrave.UI.CriaturasEnJuego"), type: "Actor", color: "#3a1f1f", flags: { [ID]: { fauna: true } } }));
    let a = game.actors.find((x) => x.type === "creature" && x.system.kind === slug && x.system.game === g && x.folder?.id === folder.id);
    a ??= await Actor.create({ ...creatureData(g, slug), folder: folder.id });
    const out = [], big = a.has("grande"), r = (B.base() / 2) * (big ? 1.5 : 1);
    for (let i = 0; i < n; i++) {
      const q = A.freeSpot(p, r, out), d = await a.getTokenDocument({ name: n > 1 ? `${a.name} ${i + 1}` : a.name, width: big ? 1.5 : 1, height: big ? 1.5 : 1, actorLink: false, flags: { [ID]: { summoner, summonerActor } } }), o = d.toObject();
      Object.assign(o, B.xyFor(o, q));
      const [t] = await canvas.scene.createEmbeddedDocuments("Token", [o]);
      const upd = {};
      if (control) upd["system.control"] = control;
      if (hp) upd["system.health.value"] = Math.max(1, t.actor.system.health.value - hp);
      if (Object.keys(upd).length) await t.actor.update(upd);
      out.push({ ...q, r });
    }
    await say({ g, title: tr("frostgrave.UI.AparecePNameP2", { p: n > 1 ? "n" : "", name: a.name, p2: n > 1 ? ` ×${n}` : "" }), img: a.img, body: control ? `<p>${tr("frostgrave.UI.ALasOrdenesDe")} <b>${esc(bandOf(control)?.name)}</b>.</p>` : "" });
    return out.length;
  },
  placeLoot: async (list) => {
    const ids = [];
    for (const x of list) {
      const d = lootData(x.kind);
      let a = game.actors.find((q) => q.type === "loot" && q.system.kind === x.kind && q.getFlag(ID, "proto"));
      a ??= await Actor.create({ ...d, flags: { [ID]: { proto: true } } });
      const td = (await a.getTokenDocument({ name: x.name ?? a.name, width: 0.8, height: 0.8, actorLink: false, flags: { [ID]: { taken: !!x.taken, ...(x.light ? { loot: { light: true } } : {}) } } })).toObject();
      Object.assign(td, B.xyFor(td, B.clampTable(x, 0.4)));
      const [t] = await canvas.scene.createEmbeddedDocuments("Token", [td]);
      await t.actor.update({ "system.locked": !!x.locked, "system.lockTN": x.lockTN ?? 14, "system.special": x.special ?? "" });
      ids.push(t.id);
    }
    return ids;
  },
  markLoot: async (id, d) => { const t = tk(id); if (t?.actor?.type !== "loot") return; const { light, fake } = d; await t.update({ ...(light ? { [`flags.${ID}.loot`]: { ...(B.flag(t).loot ?? {}), light: true } } : {}), ...(fake ? { [`flags.${ID}.fake`]: true } : {}) }); },
  removeLoot: async (id) => { const t = tk(id); if (t?.actor?.type === "loot") await t.delete(); },
  moveLoot: async (id, p) => { const t = tk(id); if (t?.actor?.type === "loot") await t.update(B.xyFor(t, p), { [ID]: true }); },
  putToken: async (actorId, p) => { const a = game.actors.get(actorId); if (!a?.isFigure || B.tokenOf(a)) return; const d = (await a.getTokenDocument({ hidden: false })).toObject(); Object.assign(d, B.xyFor(d, B.clampTable(p, d.width / 2))); await canvas.scene.createEmbeddedDocuments("Token", [d]); },
  recruit: async (data) => { const out = await Actor.createDocuments(data.map((d) => { const b = game.actors.get(d.system.band); return { ...d, ownership: b ? foundry.utils.deepClone(b.ownership) : { default: 0 }, folder: b?.folder?.id ?? null }; })); return out.map((a) => a.id); },
  breach: async (id) => { const d = canvas.scene.drawings.get(id), p = d && B.flag(d).piece; if (p) await d.update({ [`flags.${ID}.piece.block`]: false, [`flags.${ID}.piece.breached`]: true }); },
  kill: async (id) => { const t = tk(id); if (t) await t.update({ [`flags.${ID}.kills`]: (B.flag(t).kills ?? 0) + 1 }); },
  elevate: async (id, e) => { const t = tk(id); if (t) await t.update({ elevation: Number(e) || 0 }, { [ID]: true }); },
  score: async (id, tally) => { const b = bandOf(id); if (!b) return; const T = { ...b.system.tally }; for (const [k, v] of Object.entries(tally)) T[k] = (T[k] ?? 0) + v; await b.update({ "system.tally": T }); },
  event: (when, ctx) => runEvents(when, ctx),
  advance: (id) => advance(id),
  checkEnd: () => endCheck(),
};
export const placeLoot = (l) => remote("placeLoot", l);
export const score = (b, tally) => (b?.type === "band" ? remote("score", b.id, tally) : null);
export const event = (when, { at = null, who = null } = {}) => remote("event", when, { at, whoId: who?.uuid ?? null });
export const checkEnd = () => remote("checkEnd");

/* ───────── Permisos y gasto de acciones ───────── */
/** kind: mover · otra · sustituye (puede ocupar el lugar del movimiento). */
export async function may(t, kind, { power = false } = {}) {
  if (!on()) return true;
  const m = get(), s = t.actor.system, a = s.act, over = async (why) => (game.user.isGM && t.actor.side !== null && (await confirm(tr("frostgrave.UI.SaltarseLaRegla"), tr("frostgrave.UI.WhyPermitirloDeTodosModos", { why }), { g: m.game })) ? true : (game.user.isGM || warn(why), false));
  if (!mine(t)) return warn("No llevas esa figura.");
  if (a.turn !== m.turn || a.done || (m.current !== t.id && !m.group.includes(t.id))) return over(tr("frostgrave.UI.TNoEstaActiva", { t: nm(t) }));
  if (a.left < 1) return over(tr("frostgrave.UI.NoLeQuedanAcciones"));
  if (kind === "otra") {
    if (a.total > 1 && a.other >= a.total - 1) return over(tr("frostgrave.UI.UnaDeSusAccionesTieneQue"));
    if (power && (m.game === "sg" ? a.spells >= 1 : a.spells >= 2)) return over(m.game === "sg" ? tr("frostgrave.UI.SoloUnPoderPorActivacion") : tr("frostgrave.UI.NoMasDeDosHechizosPor"));
  }
  if (m.group.length && kind !== "mover") {
    const wait = m.group.map(tk).filter((x) => x && x.actor.system.act.moves < 1 && x.actor.system.act.left > 0 && !B.engaged(x).length && !x.actor.fx("pinned"));
    if (wait.length) return over(tr("frostgrave.UI.ActivacionEnGrupoAntesDebenMoverse", { p: wait.map(nm).join(", ") }));
  }
  return true;
}
export async function spend(t, kind, extra = {}) {
  if (!on()) { if (extra.moved) return; return; }
  const a = t.actor.system.act, u = { "system.act.left": Math.max(0, a.left - 1) };
  if (kind === "mover") { u["system.act.moves"] = a.moves + 1; u["system.act.inches"] = a.inches + (extra.inches ?? 0); }
  if (kind === "otra") u["system.act.other"] = a.other + 1;
  if (extra.moved) u["system.act.moved"] = true;
  if (extra.cleared) u["system.act.cleared"] = true;
  if (extra.shot) { u["system.act.shot"] = true; u["system.act.shotTurn"] = get().turn; }
  if (extra.spells !== undefined) u["system.act.spells"] = extra.spells;
  await up(t.actor, u);
}
export async function autoFinish(t) {
  if (!on() || !tk(t.id) || get().current !== t.id || get().group.length) return;
  const a = t.actor.system.act;
  if (a.turn === get().turn && !a.done && a.left < 1 && setting("autoEnd")) await finish(t);
}

/* ───────── Activación ───────── */
const LEAD = ["lider", "segundo"];
/** Figuras que un bando puede activar en la fase actual. */
export function eligibleFor(band, phase, { snapshot = false } = {}) {
  const F = B.figures(), own = F.filter((t) => t.actor.side === band && fresh(t));
  if (phase === 2) return own.filter((t) => t.actor.type !== "caster" || !LEAD.includes(t.actor.system.role));
  if (phase === 3) return F.filter((t) => !t.actor.side && fresh(t));
  const boss = own.find((t) => t.actor.system.role === LEAD[phase]);
  if (!boss) return [];
  const g = get().game;
  return [boss, ...own.filter((t) => t.id !== boss.id && !t.actor.system.role && (t.actor.fx("guided")?.system.source === boss.actor.id || (B.gapOf(t, boss) <= 3.01 && (g === "fg1" || B.sees(boss, t)))))];
}
const lead = (band, phase) => B.figures().find((t) => t.actor.side === band && t.actor.system.role === LEAD[phase]);
export const quota = (band, phase) => Math.max(0, 3 + (lead(band, phase)?.actor.system.extra.lead ?? 0));
export const nowBand = () => { const m = get(); return m.phase === 3 ? "" : m.order[m.idx] ?? ""; };
function canActivate(t) {
  const m = get(), a = t.actor;
  if (m.current && tk(m.current) && !tk(m.current).actor.system.act.done && m.current !== t.id) return tr("frostgrave.UI.PrimeroTerminaP", { p: nm(tk(m.current)) });
  if (m.phase < 0) return tr("frostgrave.UI.FaltaTirarLaIniciativa");
  const tw = m.timewalk;
  if (tw && tw.id === t.id && tw.phases.includes(m.phase) && a.side === nowBand()) return null;
  if (!fresh(t)) return tr("frostgrave.UI.TYaSeHaActivadoEste", { t: nm(t) });
  const quick = (m.fast ?? []).some((f) => f.id === t.id);
  if (quick) return null;
  if (m.phase === 3) return a.side ? tr("frostgrave.UI.EsLaFaseDeCriaturas") : null;
  if (a.side !== nowBand()) return tr("frostgrave.UI.LeTocaAName", { name: bandOf(nowBand())?.name });
  if (m.phase < 2) {
    if (!m.eligible.includes(t.id)) return tr("frostgrave.UI.TNoEmpezoLaFaseA", { t: nm(t), p: GAMES[m.game][m.phase ? "second" : "leader"].toLowerCase() });
    if (!a.system.role && m.used >= quota(a.side, m.phase)) return tr("frostgrave.UI.YaHaActivadoATodosLos");
  } else if (LEAD.includes(a.system.role)) return tr("frostgrave.UI.SeActivaEnSuPropiaFase");
  return null;
}
export async function activate(t, { group = false, silent = false } = {}) {
  if (!on()) return warn("No hay partida en esta escena.");
  if (!mine(t)) return warn("No llevas esa figura.");
  const why = group ? null : canActivate(t);
  if (why) { if (!game.user.isGM || silent) return warn(why); if (!(await confirm(tr("frostgrave.UI.FueraDeTurno"), tr("frostgrave.UI.WhyActivarlaIgualmente", { why }), { g: get().game }))) return; }
  const m = get(), a = t.actor, s = a.system, tw = m.timewalk?.id === t.id && m.timewalk.phases.includes(m.phase) && !fresh(t);
  const upd = { current: group ? m.current || t.id : t.id };
  if (m.phase < 2 && m.phase >= 0 && !s.role && a.side) upd.used = m.used + 1;
  if ((m.fast ?? []).some((f) => f.id === t.id)) upd.fast = m.fast.filter((f) => f.id !== t.id);
  if (tw) upd.timewalk = { ...m.timewalk, phases: m.timewalk.phases.filter((p) => p !== m.phase) };
  await patch(upd);
  await checkEffects(t, "inicioActivacion");
  if (!tk(t.id)) return;
  let drown = false;
  if (A.inWater(t)) drown = !(await A.swimCheck(t));
  if (!tk(t.id)) return finish(t);
  if (a.has("acuatico") && !A.inWater(t)) { const r = await A.statRoll(a, "will", 16, { label: tr("frostgrave.UI.FueraDelAgua"), quiet: true }); if (!r.ok) await A.hurt(t, 5, {}); }
  let burnt = false;
  if (A.inLava(t)) { await A.hurt(t, 5, {}); if (!tk(t.id)) return finish(t); const r = await A.statRoll(a, "will", 18, { label: tr("frostgrave.UI.Lava2") }); burnt = !r.ok; await say({ actor: a, title: tr("frostgrave.UI.EntreLaLava"), img: icon("small-fire"), body: r.html, rolls: r.rolls }); }
  const skip = a.effectsOf.filter((e) => e.system.data.skip), cap = a.fx("cap") || burnt ? 1 : 0;
  let extra = s.state.extraNext, bank = false;
  if (s.state.banked && !tw && (await confirm(tr("frostgrave.UI.AlmacenarElTiempo"), tr("frostgrave.UI.UsaPSuAccionGuardada", { p: esc(nm(t)) }), { g: m.game }))) { extra++; bank = true; }
  const total = tw ? m.timewalk.actions : drown ? 0 : R.actionsFor({ wounded: s.wounded, poisoned: s.state.poisoned, stunned: s.state.stunned, cap, skip: skip.length, extra });
  await up(a, { "system.act": { turn: m.turn, left: total, total, moves: tw ? s.act.moves : 0, inches: 0, other: 0, spells: 0, moved: false, shot: false, cleared: false, charged: false, done: false, kills: 0, shotTurn: s.act.shotTurn }, "system.state.stunned": false, "system.state.extraNext": 0, ...(bank ? { "system.state.banked": false } : {}) });
  const eaten = skip.filter((e) => !e.system.until).map((e) => e.id);
  if (eaten.length) await delItems(a, eaten);
  const why2 = [s.wounded && "herido", s.state.poisoned && "envenenado", s.state.stunned && "aturdido", skip.length && skip[0].name, drown && tr("frostgrave.UI.SeHunde2")].filter(Boolean);
  if (total < 2 && !tw && why2.length) await say({ actor: a, title: `${nm(t)}: ${total ? tr("frostgrave.UI.UnaSolaAccion") : tr("frostgrave.UI.SinAcciones")}`, body: `<p>${esc(why2.join(", "))}.</p>` });
  if (!group) t.object?.control({ releaseOthers: true });
  if (!total) await finish(t);
  return true;
}
/** Activación en grupo: primero se mueven todos, después actúan. */
export async function groupActivate() {
  const m = get(), b = nowBand(), list = m.eligible.map(tk).filter((t) => t && fresh(t) && mine(t));
  if (m.phase > 1 || m.phase < 0) return warn("Solo en la fase del líder o de su segundo.");
  const boss = list.find((t) => t.actor.system.role);
  if (!boss) return warn("Ya se ha activado.");
  const q = quota(b, m.phase), sold = list.filter((t) => t.id !== boss.id && t.actor.effect("posesion") === undefined);
  const r = await ask(tr("frostgrave.UI.ActivacionEnGrupo"), `<p>${tr("frostgrave.UI.PrimeroSeMuevenTodasLasFiguras")} <b>${q}</b> soldados.</p><div class="fg-opts">${sold.map((t) => `<label class="fg-opt"><input type="checkbox" data-list="1" name="ids" value="${t.id}"><img src="${esc(t.texture.src)}" alt=""><span><b>${esc(nm(t))}</b></span></label>`).join("") || `<p>${tr("frostgrave.UI.NoHaySoldadosA3")}</p>`}</div>`, { g: m.game, buttons: [["ok", tr("frostgrave.UI.ActivarElGrupo")], ["no", "Cancelar"]] });
  if (r?.action !== "ok") return;
  const ids = [boss.id, ...(r.ids ?? []).slice(0, q)];
  await patch({ group: ids, current: boss.id });
  for (const i of ids) if (tk(i)) await activate(tk(i), { group: true });
}
export async function finish(t) {
  if (!on()) return;
  if (tk(t.id)) {
    if (!mine(t)) return warn("No llevas esa figura.");
    const slowed = t.actor.effectsOf.filter((e) => e.system.until === "finActivacion").map((e) => e.id);
    await checkEffects(t, "finActivacion");
    if (slowed.length) await delItems(t.actor, slowed);
    await up(t.actor, { "system.act.done": true, "system.act.left": 0, "system.act.turn": get().turn });
  }
  const m = get(), group = m.group.filter((i) => i !== t.id && tk(i) && !tk(i).actor.system.act.done);
  await patch({ group, current: group[0] ?? "" });
  if (group.length) tk(group[0])?.object?.control({ releaseOthers: true });
}
/** Termina el turno de la banda en esta fase. */
export async function endBand() {
  const m = get(), b = nowBand();
  if (m.phase === 3) return remote("advance", "");
  const left = (m.phase < 2 ? m.eligible.map(tk).filter((t) => t && fresh(t) && t.actor.system.role) : eligibleFor(b, m.phase));
  if (left.length && !(await confirm("Terminar", `${tr("frostgrave.UI.QuedaSinActivar")} <b>${left.map((t) => esc(nm(t))).join(", ")}</b>${tr("frostgrave.UI.PasarIgualmente")}`, { g: m.game }))) return;
  for (const i of [m.current, ...m.group]) if (tk(i) && !tk(i).actor.system.act.done) await finish(tk(i));
  return remote("advance", b);
}
async function advance(from) {
  const m = get();
  if (from && from !== nowBand()) return;
  const waiting = (m.fast ?? []).map((f) => tk(f.id)).filter((t) => t && fresh(t));
  if (m.game !== "sg" && m.game !== "fg1" && waiting.length && !(await confirm(tr("frostgrave.UI.ReflejosRapidos"), tr("frostgrave.UI.FaltaActivarAPEnEsta", { p: waiting.map((t) => esc(nm(t))).join(", ") }), { g: m.game }))) return;
  let { idx, phase } = m;
  for (;;) {
    idx++;
    if (phase === 3 || idx >= m.order.length) { phase++; idx = 0; }
    if (phase > 3) return endTurn();
    if (phase === 3) break;
    if (eligibleFor(m.order[idx], phase).length || (m.timewalk?.phases.includes(phase) && tk(m.timewalk.id)?.actor.side === m.order[idx])) break;
  }
  await enter(phase, idx, (m.fast ?? []).filter((f) => f.next));
}
async function enter(phase, idx, fast = get().fast) {
  const m = get(), band = phase === 3 ? "" : m.order[idx];
  await setMatch({ phase, idx, used: 0, group: [], current: "", fast, eligible: phase < 2 ? eligibleFor(band, phase).map((t) => t.id) : [] });
  const G_ = GAMES[m.game];
  if (phase === 3) {
    await runEvents("criaturas");
    const wild = eligibleFor("", 3);
    await say({ g: m.game, title: tr("frostgrave.UI.FaseDeCriaturas"), sub: tr("frostgrave.UI.TurnoTurn", { turn: m.turn }), img: icon("paw-print"), body: wild.length ? `<p>${tr("frostgrave.UI.LengthSinControl", { length: wild.length })}</p>` : `<p>${tr("frostgrave.UI.NoHayCriaturasEnLaMesa")}</p>` });
    if (!wild.length) return endTurn();
    if (setting("creatures") === "auto") { const { runAll } = await import("./ai.mjs"); await runAll(); if (get().phase === 3) await endTurn(); }
  } else await say({ g: m.game, title: `${bandOf(band)?.name}`, sub: tr("frostgrave.UI.TurnoTurnPhase", { turn: m.turn, phase: G_.phases[phase] }), img: bandOf(band)?.img, tone: "turn" });
}

/* ───────── Turnos ───────── */
async function endTurn() {
  const m = get();
  for (const t of B.figures()) { await checkEffects(t, "finTurno"); }
  await sweep("fin");
  if (m.game === "fg2") for (const p of B.pieces().filter((x) => x.mine && !B.figures().some((t) => t.actor.id === x.caster))) { const r = await d20(m.game); if (r.fgDie >= 11) await delDrawing(p.doc); }
  await runEvents("fin");
  if (m.unwanted) await unwanted(m.turn);
  if (!get().active) return;
  await setMatch({ phase: -1, idx: 0, current: "", group: [], eligible: [], timewalk: null, surprised: [], fast: (get().fast ?? []).filter((f) => f.next) });
}
async function sweep(when) {
  const m = get();
  for (const p of B.pieces().filter((x) => x.end?.when === when && !(x.end.skip && (x.turn ?? 0) >= m.turn))) {
    const r = await d20(m.game), off = R.vanishes(p.end, r.fgDie), n = { niebla: tr("frostgrave.UI.LaNiebla"), humo: tr("frostgrave.UI.ElHumo"), muro: tr("frostgrave.UI.ElMuro"), holo: tr("frostgrave.UI.ElHolograma"), puente: tr("frostgrave.UI.ElPuente"), circulo: tr("frostgrave.UI.ElCirculoDeProteccion"), vapor: tr("frostgrave.UI.LaNubeDeVapor") }[p.key] ?? tr("frostgrave.UI.ElEfecto");
    await say({ g: m.game, title: off ? `${n} desaparece` : tr("frostgrave.UI.NContinua", { n }), body: face(r.fgDie), rolls: [r] });
    if (off) await delDrawing(p.doc);
  }
}
export async function rollInitiative() {
  if (!game.user.isGM) return;
  const m = get(), g = m.game, turn = m.turn + 1, raw = {}, bonus = {}, rolls = [];
  for (const id of m.order.length ? m.order : m.bands) {
    if (!B.figures().some((t) => t.actor.side === id)) { if (turn > 1) continue; }
    const r = await d20(g);
    rolls.push(r);
    raw[id] = r.fgDie;
    const fx = B.figures().filter((t) => t.actor.side === id && t.actor.system.extra.init).map((t) => t.actor.system.extra.init), scope = m.scope.includes(id) ? CAT[g].upgrades.find((u) => u.slug === "telescopio")?.fx.init ?? 0 : 0;
    bonus[id] = { aware: g === "fg1" ? Math.max(0, ...fx) : Math.min(4, fx.reduce((a, b) => a + b, 0)), scope };
    if (scope) await bandOf(id).update({ "system.last": { ...bandOf(id).system.last, scope: true } });
  }
  const ids = Object.keys(raw), score = (id, top) => raw[id] + bonus[id].scope + (top || g === "fg1" ? bonus[id].aware : 0);
  const tie = {};
  for (const id of ids) tie[id] = Math.random();
  const first = [...ids].sort((a, b) => score(b, true) - score(a, true) || tie[b] - tie[a])[0];
  const order = [first, ...ids.filter((x) => x !== first).sort((a, b) => score(b) - score(a) || tie[b] - tie[a])];
  await say({ g, title: tr("frostgrave.UI.TurnoTurnIniciativa", { turn }), tone: "turn", img: icon("hourglass"), rolls, body: order.map((id, i) => `<div class="fg-roll ${i ? "" : "win"}" style="--band:${bandOf(id).system.color}">${face(raw[id])}<div class="fg-who"><b>${esc(bandOf(id).name)}</b><small>${i ? "" : tr("frostgrave.UI.JugadorPrincipal")}${bonus[id].aware || bonus[id].scope ? ` · +${bonus[id].aware + bonus[id].scope}` : ""}</small></div><span class="fg-total">${score(id, !i)}</span></div>`).join("") });
  await setMatch({ turn, order, idx: 0, init: raw, scope: [], phase: 0, used: 0, current: "", group: [] });
  for (const t of B.figures()) await checkEffects(t, "inicioTurno");
  await sweep("inicio");
  await runEvents("inicio");
  await runEvents("iniciativa");
  let i = 0, p = 0;
  while (p < 3 && !eligibleFor(order[i], p).length) { i++; if (i >= order.length) { i = 0; p++; } }
  await enter(p, p === 3 ? 0 : i);
}
/** Empieza la partida con las bandas indicadas sobre la escena actual. */
export async function start(bands, { scenario: sc = "", unwanted: un = false, mission = "" } = {}) {
  const g = bands[0].system.game;
  if (canvas.scene.active === false) await canvas.scene.activate(); // que todos los jugadores vean la mesa
  await setMatch({ ...EMPTY, active: true, game: g, scene: canvas.scene.id, bands: bands.map((b) => b.id), order: [], scenario: sc, unwanted: un, mission });
  for (const b of bands) await b.update({ "system.tally": Object.fromEntries(Object.keys(b.system.tally ?? {}).map((k) => [k, 0])), "system.secured": [], "system.bonus": [], "system.stage": 0 });
  const s = scenario();
  await say({ g, title: s?.name ?? tr("frostgrave.UI.PartidaEstandar"), sub: `${bands.map((b) => b.name).join(" contra ")}`, img: icon("crossed-swords"), tone: "turn", body: s ? `<p>${esc(s.setup)}</p><ul>${s.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : `<p>${tr("frostgrave.UI.RecuperadLosContadoresYSalidCon")}</p>` });
  if (s?.start?.encounters === "esquinas") { const T = B.table(); for (const p of [[T.x0 + 1, T.y0 + 1], [T.x1 - 1, T.y0 + 1], [T.x1 - 1, T.y1 - 1], [T.x0 + 1, T.y1 - 1]]) await A.encounter(g, { x: p[0], y: p[1] }); }
}
async function endCheck() {
  if (!on()) return;
  const m = get(), F = B.figures(), left = m.bands.filter((id) => F.some((t) => t.actor.side === id));
  const loose = B.loots().length + F.filter((t) => t.actor.system.state.loot.length).length;
  if (m.taken + (m.game === "sg" ? 1 : 0) > 0 && !loose) return offerEnd(tr("frostgrave.UI.ElUltimoContadorHaSalidoDe"));
  if (left.length <= 1 && m.bands.length > 1) return offerEnd(left.length ? tr("frostgrave.UI.SoloQuedaNameEnLaMesa", { name: bandOf(left[0]).name }) : tr("frostgrave.UI.NoQuedaNadieEnLaMesa"));
  if (!left.length) return offerEnd(tr("frostgrave.UI.NoQuedaNadieEnLaMesa"));
}
const offerEnd = (t) => say({ g: get().game, title: tr("frostgrave.UI.LaPartidaPuedeTerminar"), body: `<p>${esc(t)}</p>`, img: icon("checkered-flag"), buttons: [btn("endMatch", tr("frostgrave.UI.TerminarLaPartida"))] });
CHAT.endMatch = async (msg) => { if (!game.user.isGM) return warn("Lo confirma el director."); await settle(msg, tr("frostgrave.UI.PartidaTerminada")); return stop(); };
/** Reparte lo que queda y abre la secuencia posterior a la partida. */
export async function stop() {
  const m = get();
  if (!m.active) return;
  const g = m.game, F = B.figures(), left = m.bands.filter((id) => F.some((t) => t.actor.side === id));
  const give = async (id, l) => { const b = bandOf(id); await b.update({ "system.secured": [...b.system.secured, ...l.map(({ kind, special, name }) => ({ kind, special: special ?? "", name }))] }); if (g !== "sg") await REMOTE.score(id, { tesoro: l.length }); };
  if (left.length === 1) {
    for (const t of F.filter((x) => x.actor.side === left[0] && x.actor.system.state.loot.length)) await give(left[0], t.actor.system.state.loot);
    for (const l of B.loots()) {
      const x = { kind: l.actor.system.kind, name: l.actor.name, special: l.actor.system.special };
      if (g === "fg1") { await give(left[0], [x]); continue; }
      const r = await d20(g);
      await say({ g, title: r.fgDie >= 15 ? tr("frostgrave.UI.TambienSeLoLlevan") : tr("frostgrave.UI.SePierde"), sub: x.name, img: l.texture.src, body: `${face(r.fgDie)}<p>${tr("frostgrave.UI.HaceFalta15")}</p>`, rolls: [r] });
      if (r.fgDie >= 15) await give(left[0], [x]);
    }
  }
  for (const id of m.bands) {
    const b = bandOf(id);
    if (!b) continue;
    const lead = b.members.find((x) => x.system.role === "lider");
    if (g !== "fg1" && (g === "sg" || lead)) await REMOTE.score(id, { partida: 1 });
    await b.update({ "system.stage": 1, "system.games": b.system.games + 1, "system.bribe": false, "system.improvedStat": false, "system.improvedSpell": false });
  }
  const tokens = canvas.scene.tokens.filter((t) => ["creature", "loot"].includes(t.actor?.type) && !(t.actorLink && t.actor?.system.band));
  if (tokens.length) await canvas.scene.deleteEmbeddedDocuments("Token", tokens.map((t) => t.id));
  const mission = m.mission;
  await setMatch({ ...EMPTY });
  if (mission) Hooks.callAll("frostgraveMissionEnd", mission, m.bands);
  await say({ g, title: tr("frostgrave.UI.FinDeLaPartida"), img: icon("checkered-flag"), tone: "turn", body: `<table class="fg-table"><tr><th>${GAMES[g].band}</th><th>${GAMES[g].loot}</th></tr>${m.bands.map((id) => `<tr><td>${esc(bandOf(id)?.name)}</td><td>${bandOf(id)?.system.secured.length ?? 0}</td></tr>`).join("")}</table><p>${tr("frostgrave.UI.AbridLaHojaDeLaP", { p: GAMES[g].band.toLowerCase(), p2: GAMES[g].loot.toLowerCase() })}</p>` });
}

/* ───────── Sucesos de escenario ───────── */
const local = ([x, y]) => { const c = B.center(); return { x: c.x + x, y: c.y + y }; };
export async function unwanted(plus, extra = 0) {
  const r = await d20("sg"), n = r.fgDie + plus + extra, row = UNWANTED[Math.min(28, n)];
  await say({ g: "sg", title: tr("frostgrave.UI.AtencionIndeseada"), img: icon("pirate-skull"), rolls: [r], body: `${face(r.fgDie)}<p>${r.fgDie} + ${plus + extra} = <b>${n}</b>: ${row ? row.map(([k, c]) => `${esc(CREATURE("sg", k).name)}${c > 1 ? ` ×${c}` : ""}`).join(" / ") : "nadie acude"}.</p>` });
  for (const [k, c] of row ?? []) await REMOTE.summon({ g: "sg", slug: k, n: c, p: A.edgePoint("sg") });
}
async function spawnAt(e, ctx, g) {
  const [k, n] = e.spawn, T = B.table(), key = `${scenario()?.slug}-${e.when}-${e.text}`;
  let p;
  if (Array.isArray(e.at)) { const used = get().counts[key] ?? [], free = e.at.map((_, i) => i).filter((i) => !e.unique || !used.includes(i)); if (!free.length) return; const i = free[Math.floor(Math.random() * free.length)]; p = local(e.at[i]); if (e.unique) await setMatch({ counts: { ...get().counts, [key]: [...used, i] } }); }
  else if (typeof e.at === "number") { const o = ctx.at ?? B.center(); p = G.polar(o, Math.random() * 360, e.at + 0.5); }
  else if (e.at === "tesoro") { const l = [...B.loots().map(B.posOf), ...(g === "fg2" ? B.figures().filter((t) => t.actor.system.state.loot.length).map(B.posOf) : [])]; const q = l[Math.floor(Math.random() * l.length)] ?? B.center(); p = G.polar(q, Math.random() * 360, 1.3); }
  else if (e.at === "centro") p = A.freeSpot(B.center(), 0.7);
  else if (e.at === "esquina") p = [{ x: T.x0 + 1, y: T.y0 + 1 }, { x: T.x1 - 1, y: T.y0 + 1 }, { x: T.x1 - 1, y: T.y1 - 1 }, { x: T.x0 + 1, y: T.y1 - 1 }][Math.floor(Math.random() * 4)];
  else if (e.at === "lateral") p = Math.random() < 0.5 ? { x: T.x0 + 1, y: B.center().y } : { x: T.x1 - 1, y: B.center().y };
  else p = A.edgePoint("sg");
  await REMOTE.summon({ g, slug: k, n, p: B.clampTable(p) });
}
export async function runEvents(when, ctx = {}) {
  const s = scenario(), m = get(), g = m.game;
  if (!s || !m.active) return;
  for (const [i, e] of (s.events ?? []).entries()) {
    if (e.when !== when || (e.once && m.fired.includes(i)) || (e.after && m.turn <= e.after) || (e.turn && m.turn !== e.turn)) continue;
    const fire = async () => { if (e.once) await setMatch({ fired: [...get().fired, i] }); if (e.spawn) await spawnAt(e, ctx, g); };
    if (e.maxInit || e.multiple || e.lowOdd) {
      const I = Object.entries(m.init), low = Math.min(...I.map((x) => x[1])), who = e.lowOdd ? (low % 2 ? [I.find((x) => x[1] === low)] : []) : I.filter(([, v]) => (e.maxInit ? v <= e.maxInit : v % e.multiple === 0));
      for (const [id] of who) { const c = get().counts[`lim-${i}-${id}`] ?? 0; if (e.limit && c >= e.limit) continue; await say({ g, title: s.name, sub: bandOf(id)?.name, img: icon("dice-twenty-faces-twenty"), body: `<p>${esc(e.text)}</p>` }); await setMatch({ counts: { ...get().counts, [`lim-${i}-${id}`]: c + 1 } }); await spawnAt(e, ctx, g); }
      continue;
    }
    if (e.min) {
      const r = await d20(g), bonus = e.mod === "recogidos" ? m.taken : 0, force = e.last && m.taken >= e.last, ok = force || r.fgDie + bonus >= e.min;
      await say({ g, title: s.name, sub: e.text, img: icon("dice-twenty-faces-twenty"), rolls: [r], body: `${face(r.fgDie)}<p>${bonus ? `${r.fgDie} + ${bonus} = ${r.fgDie + bonus}. ` : ""}${ok ? `<b>${tr("frostgrave.UI.Si")}</b>` : tr("frostgrave.UI.HaceFaltaMin", { min: e.min })}</p>` });
      if (ok) await fire();
      continue;
    }
    if (e.roll) { for (const id of e.perPlayer ? m.bands.filter((x) => B.figures().some((t) => t.actor.side === x)) : [null]) { const r = await d20(g), row = R.tier(e.roll, r.fgDie); await say({ g, title: s.name, sub: id ? `${e.text}: elige ${bandOf(id)?.name}` : e.text, img: icon("dice-twenty-faces-twenty"), rolls: [r], body: `${face(r.fgDie)}<p>${esc(row[2])}</p>` }); if (row[3]) for (let k = 0; k < (row[3][0] === "shengrylla" ? row[3][1] : 1); k++) await REMOTE.summon({ g, slug: row[3][0], n: row[3][0] === "shengrylla" ? 1 : row[3][1], p: A.edgePoint("sg") }); if (s.slug === "pecio" && r.fgDie >= 3 && r.fgDie <= 4) await setMatch({ unwanted: true }); if (s.slug === "pecio" && r.fgDie >= 9 && r.fgDie <= 12) await setMatch({ dark: get().dark ? 0 : 12 }); } continue; }
    if (e.encounters) { const n = m.bellOff ? 1 : e.encounters; for (let k = 0; k < n; k++) await A.encounter(g); continue; }
    if (e.mines) { const left = B.pieces().filter((p) => p.label?.startsWith("Mina ")); if (!left.length) continue; const p = left[Math.floor(Math.random() * left.length)], c = G.lerp(p.poly[0], p.poly[Math.floor(p.poly.length / 2)], 0.5); await delDrawing(p.doc); await say({ g, title: tr("frostgrave.UI.LabelExplota", { label: p.label }), img: icon("bright-explosion") }); await A.blast(null, c, e.mines.rad, { name: tr("frostgrave.UI.Mina"), img: icon("bright-explosion"), parts: [["Ataque", e.mines.b]], dmg: 0, magic: true, elem: true }); continue; }
    if (e.steam) { const v = B.pieces().filter((p) => p.label?.startsWith("Respiradero")); const p = v[Math.floor(Math.random() * v.length)]; if (!p) continue; const c = G.lerp(p.poly[0], p.poly[Math.floor(p.poly.length / 2)], 0.5), dup = B.pieces().some((q) => q.key === "vapor" && q.vent === p.label); await say({ g, title: `${p.label} suelta vapor`, img: icon("steam-blast") }); if (!dup) await B.placeShape(B.circlePoly(c, e.steam.rad), "vapor", { block: true, vent: p.label, end: { when: "fin", min: 12 } }); if (m.turn > 1) { const near = B.figures().filter((t) => G.dist(B.posOf(t), c) - B.posOf(t).r <= 1).map((t) => t.id); const at = (b) => ({ name: tr("frostgrave.UI.Vapor"), img: icon("steam-blast"), parts: [["Ataque", b]], dmg: 0 }); await A.blast(null, c, 1, at(3)); await A.blast(null, c, e.steam.rad, at(0), { skip: near }); } continue; }
    if (e.nearest) { const c = B.center(), t = B.figures().filter((x) => x.actor.side && B.sight(c, x, { game: g }).far === false).sort((a, b) => G.dist(c, B.posOf(a)) - G.dist(c, B.posOf(b)))[0]; if (t && !m.counts.navefuera) await A.shot(null, t, { name: tr("frostgrave.UI.DefensasDeLaNave"), img: icon("sentry-gun"), parts: [["Ataque", e.nearest]], dmg: 0 }, { from: c, noHasty: true }); continue; }
    if (e.port) { const r = await d20(g); await say({ g, title: s.name, sub: e.text, rolls: [r], img: icon("rocket-flight"), body: `${face(r.fgDie)}<p>${r.fgDie <= 4 ? tr("frostgrave.UI.LaNaveFgdieEnciendeMotoresAtaque", { fgDie: r.fgDie }) : tr("frostgrave.UI.SumaElTurno2YConsulta")}</p>` }); if (r.fgDie > 4) { const n = r.fgDie + m.turn + 2, row = UNWANTED[Math.min(28, n)]; await say({ g, title: tr("frostgrave.UI.AtencionIndeseada"), body: `<p>${tr("frostgrave.UI.ResultadoNP", { n, p: row ? row.map(([k, c]) => `${esc(CREATURE("sg", k).name)} ×${c}`).join(" / ") : "nadie acude" })}</p>` }); for (const [k, c] of row ?? []) await REMOTE.summon({ g, slug: k, n: c, p: A.edgePoint("sg") }); } continue; }
    if (e.die) { const r = await d20(g); await say({ g, title: s.name, rolls: [r], img: icon("mine-wagon"), body: `${face(r.fgDie)}<p>${esc(e.text)}</p><p>${tr("frostgrave.UI.AvanceDeFgdieP", { fgDie: r.fgDie, p: r.fgDie % 2 ? tr("frostgrave.UI.ConstructoPequeno") : "tesoro" })}</p>` }); continue; }
    if (e.spawn) { await say({ g, title: s.name, img: icon("dice-twenty-faces-twenty"), body: `<p>${esc(e.text)}</p>` }); await fire(); continue; }
    await say({ g, title: s.name, sub: tr("frostgrave.UI.SucesoDelEscenario"), img: icon("scroll-unfurled"), body: `<p>${esc(e.text)}</p>` });
    if (e.once) await setMatch({ fired: [...get().fired, i] });
  }
}
/** Sucesos que se lanzan a mano (cabañas, cajas…). */
export async function manualEvent() {
  const s = scenario(), e = s?.events?.find((x) => x.when === "manual"), g = get().game;
  if (!e) return warn("Este escenario no tiene tablas manuales.");
  if (!e.table) return remote("event", "manual", {});
  const t = canvas.tokens.controlled[0]?.document, r = await d20(g), row = R.tier(e.table, r.fgDie), v = row?.[2];
  await say({ g, title: s.name, img: icon("dice-twenty-faces-twenty"), rolls: [r], body: `${face(r.fgDie)}<p>${esc(e.text)}</p><p><b>${v ? esc(CREATURE(g, v)?.name ?? v) : "Nada"}</b></p>` });
  if (!v) return;
  const p = t ? B.posOf(t) : B.center();
  if (CREATURE(g, v)) await remote("summon", { g, slug: v, n: 1, p: G.polar(p, Math.random() * 360, 1.8) });
  else if (v === "Explota") await A.blast(null, p, 2, { name: tr("frostgrave.UI.CajaExplosiva"), img: icon("bright-explosion"), parts: [["Ataque", 5]], dmg: 0, magic: true });
  else if (t?.actor.band) { const b = t.actor.band; await up(b, { "system.bonus": [...b.system.bonus, { label: tr("frostgrave.UI.CajaConHallazgos"), xp: 15 }] }); }
}
B.setSightLimit(() => { const m = get(); if (!m.active) return 99; return Math.min(24 + (m.game === "fg1" ? 75 : 0), m.dark || 99, scenario()?.sight ?? 99); });

/* ───────── Barra de turno y acciones ───────── */
const el = (id) => document.getElementById(id) ?? Object.assign(document.body.appendChild(document.createElement("div")), { id });
export const selected = () => canvas.tokens?.controlled.map((t) => t.document).find((d) => d.actor?.isFigure) ?? null;
export const DO = {
  init: rollInitiative, end: endBand, group: groupActivate, manual: manualEvent,
  table: async () => (await import("./table.mjs")).TableApp.open(),
  creatures: async () => { const { runAll } = await import("./ai.mjs"); await runAll(); if (get().phase === 3 && !eligibleFor("", 3).length) await endTurn(); },
  creature: async () => { const { runNext } = await import("./ai.mjs"); await runNext(); },
  scope: async (t, d) => { const m = get(); await patch({ scope: m.scope.includes(d.id) ? m.scope.filter((x) => x !== d.id) : [...m.scope, d.id] }); },
  bell: async () => { if (game.user.isGM) await setMatch({ bellOff: !get().bellOff }); },
  focus: async (t, d) => { const x = tk(d.id); if (!x) return; canvas.animatePan({ x: x.object.center.x, y: x.object.center.y, duration: 250 }); if (x.isOwner) x.object.control({ releaseOthers: true }); },
  orders: () => runOrders(), order1: (t) => runOrder(t),
  allOrder: async (t, d) => { const l = squad(d.id).filter((x) => x.actor.isOwner && !x.actor.system.role), k = await pick(tr("frostgrave.UI.MismaOrdenParaTodosLosSoldados"), Object.entries(ORDERS).map(([value, [label, ic, hint]]) => ({ value: value || "-", label, img: icon(ic), hint })), { g: get().game }); if (k) for (const x of l) await setOrder(x.actor, k === "-" ? "" : k); },
  fold: () => game.settings.set(ID, "squad", !setting("squad")),
  activate: (t) => activate(t), finish: (t) => finish(t),
  ai: async (t) => { const { runOne } = await import("./ai.mjs"); await runOne(t); },
  move: (t) => A.moveAction(t), run: (t) => A.moveAction(t, { kind: "correr" }), jump: (t) => A.moveAction(t, { kind: "salto" }),
  fight: (t) => A.fightAction(t), hand: (t) => A.fightHand(t), shoot: (t) => A.shootAction(t), reload: (t) => A.clearJam(t), loot: (t) => A.lootAction(t), drop: (t) => A.dropAction(t), fall: (t) => A.fallAction(t),
  sheet: (t) => t.actor.sheet.render({ force: true }),
  power: async (t) => { const g = t.actor.system.game, l = t.actor.powers.filter((p) => /[LTPE]/.test(p.system.cats)); const p = await pick(GAMES[g].cast, l.map((x) => ({ value: x, label: `${x.name} (${x.system.cn}+)`, img: x.img, hint: x.system.desc, disabled: x.system.forgotten })), { g, width: 520 }); if (p) await castPower(t, p); },
  item: async (t) => { const g = t.actor.system.game, l = t.actor.gear((i) => i.usable && (i.system.kind === "pergamino" ? t.actor.type === "caster" : isActive(i) || (Object.keys(i.system.props.auto ?? {}).length && !i.system.props.pre))); if (!l.length) return warn("No lleva nada que pueda usar."); const i = await pick(tr("frostgrave.UI.UsarObjeto"), l.map((x) => ({ value: x, label: x.name, img: x.img, hint: x.system.desc })), { g }); if (i) await useItem(t, i); },
  release: (t) => releaseOwn(t),
  stat: async (t) => { const g = t.actor.system.game, r = await ask(tr("frostgrave.UI.TiradaDeCaracteristica"), `<div class="fg-fields"><label>${tr("frostgrave.UI.Caracteristica")} <select name="s">${[["move", "Movimiento"], ["fight", "Combate"], ["shoot", "Disparo"], ["armour", "Armadura"], ["will", "Voluntad"], ["health", "Salud"]].map(([k, l]) => `<option value="${k}" ${k === "will" ? "selected" : ""}>${l}</option>`).join("")}</select></label><label>${tr("frostgrave.UI.NumeroObjetivo")} <input type="number" name="tn" value="14" min="1" max="40"></label><label>${tr("frostgrave.UI.Modificador2")} <input type="number" name="m" value="0"></label><label class="chk"><input type="checkbox" name="a"> ${tr("frostgrave.UI.GastaUnaAccion")}</label></div>`, { g, buttons: [["ok", "Tirar"], ["no", "Cancelar"]] }); if (r?.action !== "ok") return; if (r.a) { if (!(await may(t, "otra"))) return; await spend(t, "otra"); } const x = await A.statRoll(t.actor, r.s, r.tn, { parts: [["Modificador", r.m]] }); await say({ actor: t.actor, title: x.ok ? tr("frostgrave.UI.Superada") : tr("frostgrave.UI.Fallada"), img: icon("dice-twenty-faces-twenty"), body: x.html, rolls: x.rolls }); },
};
let running = false;
async function run(key, data) {
  if (running) return;
  running = true;
  const t = selected();
  try { await DO[key]?.(t, data); if (t && !["activate", "finish", "group", "focus", "sheet", "orders", "order1", "allOrder", "fold"].includes(key)) await autoFinish(t); } catch (e) { console.error("Frostgrave |", e); ui.notifications.error(tr("frostgrave.UI.AlgoHaFalladoRevisaLaConsola")); } finally { running = false; draw(); }
}
export const action = run;
const B_ = (k, label, ic, o = {}) => `<button type="button" data-do="${k}" ${o.id ? `data-id="${o.id}"` : ""} class="${o.cls ?? ""}" ${o.off ? "disabled" : ""} title="${esc(o.tip ?? label)}"><img src="${icon(ic)}" alt=""><span>${esc(label)}</span></button>`;
const set = (e, html) => { if (e._html !== html) { e._html = html; e.innerHTML = html; } };
const squad = (side) => B.figures().filter((t) => t.actor.side === side).sort((a, b) => (LEAD.indexOf(a.actor.system.role) + 1 || 9) - (LEAD.indexOf(b.actor.system.role) + 1 || 9) || nm(a).localeCompare(nm(b)));
/** Panel de la banda: quién queda por actuar, cómo está y qué orden tiene. */
function drawSquad(m, here, g) {
  const box = el("fg-squad"), now = nowBand(), mineIds = m.bands.filter((id) => squad(id).some((t) => t.actor.isOwner)), side = !here ? "" : game.user.isGM && now ? now : mineIds.includes(now) ? now : mineIds[0], b = bandOf(side);
  box.className = `${theme(g)} ${b ? "" : "off"}`;
  if (!b) return set(box, "");
  box.style.setProperty("--band", b.system.color);
  const open = setting("squad"), list = squad(side), ok = new Set(m.phase >= 0 && m.phase < 3 && side === now ? (m.phase < 2 ? m.eligible.map(tk).filter((t) => t && fresh(t)) : eligibleFor(side, m.phase)).map((t) => t.id) : []), left = list.filter((t) => fresh(t)).length, any = list.some((t) => ok.has(t.id) && orderOf(t.actor));
  set(box, `<header><button type="button" data-do="fold" aria-expanded="${open}" title="${open ? "Plegar" : "Desplegar"}"><b>${esc(b.name)}</b><span>${m.turn && m.phase >= 0 ? tr("frostgrave.UI.LeftDeLengthPorActuar", { left, length: list.length }) : tr("frostgrave.UI.LengthEnMesa", { length: list.length })}</span></button></header>${open ? `<ul>${list.map((t) => { const s = t.actor.system, hp = Math.max(0, s.health.value / s.health.max), o = orderOf(t.actor), st = m.current === t.id ? "Activa" : s.act.turn === m.turn && s.act.done ? "Hecho" : ok.has(t.id) ? "Lista" : ""; return `<li class="${m.current === t.id ? "cur" : ""} ${st === "Hecho" ? "done" : ""} ${ok.has(t.id) ? "ok" : ""}"><button type="button" data-do="focus" data-id="${t.id}" title="${tr("frostgrave.UI.IrAP", { p: esc(nm(t)) })}"><img src="${esc(t.texture.src)}" alt=""><span><b>${esc(nm(t))}</b><i class="hp" style="--v:${Math.round(hp * 100)}%" data-l="${hp > 0.6 ? 3 : hp > 0.3 ? 2 : 1}"></i></span><em>${s.health.value}</em></button>${s.role ? `<small>${st || (s.state.loot.length ? tr("frostgrave.UI.ConTesoro") : "")}</small>` : `<select data-order="${t.id}" aria-label="${tr("frostgrave.UI.OrdenDeP", { p: esc(nm(t)) })}" title="${esc(ORDERS[o][2])}" ${t.actor.isOwner ? "" : "disabled"}>${Object.entries(ORDERS).map(([k, [l]]) => `<option value="${k}" ${k === o ? "selected" : ""}>${l}</option>`).join("")}</select>`}</li>`; }).join("")}</ul><footer>${B_("allOrder", tr("frostgrave.UI.OrdenGeneral"), "conversation", { id: side })}${B_("orders", tr("frostgrave.UI.CumplirOrdenes"), "run", { cls: any ? "go" : "", off: !any, tip: any ? tr("frostgrave.UI.ActivaSeguidasALasFigurasListas") : tr("frostgrave.UI.NadieConOrdenPuedeActivarseAhora") })}</footer>` : ""}`);
}
export const draw = foundry.utils.debounce(() => {
  if (!canvas?.ready || !game.ready) return;
  const m = get(), here = on(), top = el("fg-turn"), bar = el("fg-bar"), g = here ? m.game : setting("game"), L = GAMES[g];
  top.className = `${theme(g)} ${here ? "" : "off"}`;
  if (here) {
    const b = bandOf(nowBand()), cur = tk(m.current), own = game.user.isGM || squad(nowBand()).some((t) => t.actor.isOwner);
    const list = m.phase < 0 ? [] : m.phase === 3 ? eligibleFor("", 3) : m.phase < 2 ? m.eligible.map(tk).filter((t) => t && t.actor.isFigure) : B.figures().filter((t) => t.actor.side === nowBand() && !LEAD.includes(t.actor.system.role));
    const fast = (m.fast ?? []).map((f) => tk(f.id)).filter((t) => t && fresh(t));
    top.style.setProperty("--band", b?.system.color ?? "#b3261e");
    set(top, `<div class="ft-head"><span class="ft-turn">${m.turn || "–"}</span><div class="ft-phases">${L.phases.map((p, i) => `<i class="${i === m.phase ? "on" : i < m.phase ? "done" : ""}">${p}</i>`).join("")}</div><b class="ft-band">${m.phase < 0 ? "Iniciativa" : m.phase === 3 ? "Criaturas" : esc(b?.name ?? "")}</b></div>
      <div class="ft-list">${[...new Set([...list, ...fast])].map((t) => `<button type="button" data-do="focus" data-id="${t.id}" class="${t.id === m.current ? "cur" : ""} ${fresh(t) ? "" : t.actor.system.act.done ? "done" : ""}" title="${esc(nm(t))}"><img src="${esc(t.texture.src)}" alt="${esc(nm(t))}"><small>${t.actor.system.health.value}</small></button>`).join("")}</div>
      <div class="ft-acts">${m.phase < 0 ? (game.user.isGM ? B_("init", tr("frostgrave.UI.TirarIniciativa"), "rolling-dices", { cls: "go" }) : `<em>${tr("frostgrave.UI.EsperandoLaIniciativa")}</em>`) + m.bands.map(bandOf).filter((x) => x?.isOwner && x.system.upgrades.includes("telescopio") && !x.system.last.scope).map((x) => B_("scope", `Telescopio${m.scope.includes(x.id) ? " ✓" : ""}`, "spyglass", { id: x.id, tip: tr("frostgrave.UI.TelescopioCelestialDeName", { name: x.name }) })).join("") : m.phase === 3 ? (game.user.isGM ? B_("creatures", tr("frostgrave.UI.MoverTodas"), "paw-print", { cls: "go" }) + B_("creature", "Siguiente", "paw-front") + B_("end", "Terminar", "checkered-flag") : `<em>${tr("frostgrave.UI.ActuanLasCriaturas")}</em>`) : own ? (m.phase < 2 && !m.group.length && !cur ? B_("group", tr("frostgrave.UI.EnGrupo"), "three-friends", { tip: tr("frostgrave.UI.ActivacionEnGrupo") }) : "") + B_("end", "Pasar", "checkered-flag", { cls: "go", tip: tr("frostgrave.UI.TerminaElTurnoDeTuBanda") }) : `<em>${tr("frostgrave.UI.JuegaP", { p: esc(b?.name ?? "") })}</em>`}
      ${scenario()?.events?.some((e) => e.when === "manual") ? B_("manual", scenario().custom ? "Suceso" : "Tabla", "rolling-dices", { tip: scenario().custom ? tr("frostgrave.UI.LanzarElSucesoManualDelEscenario") : tr("frostgrave.UI.TablaDelEscenarioJuntoALa") }) : ""}${m.scenario === "campana" && game.user.isGM ? B_("bell", m.bellOff ? tr("frostgrave.UI.CampanaCallada") : tr("frostgrave.UI.CallarCampana"), "ringing-bell") : ""}${game.user.isGM ? B_("table", "Mesa", "treasure-map") : ""}</div>`);
    B.setReady(m.phase < 3 ? [...list, ...fast].filter((t) => fresh(t) && t.actor.isOwner).map((t) => t.id) : [], m.phase >= 0 && m.phase < 2 ? lead(nowBand(), m.phase) : null);
  } else { set(top, game.user.isGM ? `<div class="ft-acts">${B_("table", tr("frostgrave.UI.PrepararMesa"), "treasure-map")}</div>` : ""); B.setReady([]); }
  drawSquad(m, here, g);
  const t = selected();
  bar.className = `${theme(t?.actor.system.game ?? g)} ${t ? "" : "off"}`;
  B.setActive(here ? m.current : null);
  if (!t) return void set(bar, "");
  const a = t.actor, s = a.system, act = !here || (s.act.turn === m.turn && !s.act.done && (m.current === t.id || m.group.includes(t.id))), eng = B.engaged(t).length > 0, own = t.isOwner, near = A.lootNear(t).length > 0;
  bar.style.setProperty("--band", bandOf(a.side)?.system.color ?? "#b3261e");
  const st = [["M", s.eff.move], ["C", s.eff.fight], ["D", s.eff.shoot], ["A", s.eff.armour], ["V", s.eff.will]].map(([k, v], i) => `<i><small>${k}</small>${i === 0 || i === 3 ? v : v >= 0 ? `+${v}` : v}</i>`).join("");
  const can = here && !act && fresh(t) && own, btns = [];
  if (own && here && !s.role && a.side && orderOf(a) && (can || act) && !canActivate(t)) btns.push(B_("order1", ORDERS[orderOf(a)][0], ORDERS[orderOf(a)][1], { tip: tr("frostgrave.UI.CumplirLaOrdenP", { p: ORDERS[orderOf(a)][2] }) }));
  if (can) btns.push(B_("activate", "Activar", "power-button", { cls: "go", off: !!canActivate(t) && !game.user.isGM, tip: canActivate(t) ?? tr("frostgrave.UI.ActivarEstaFigura") }));
  if (own && ownOngoing(t).length) btns.push(B_("release", "Cancelar", "cross-mark", { tip: tr("frostgrave.UI.CancelarUnHechizoOPoderPropio") }));
  if (own && act) {
    if (!eng) { btns.push(B_("move", "Mover", "walking-boot", { tip: tr("frostgrave.UI.MoverP", { p: R.moveAllowance(s.eff.move, here ? s.act.moves : 0) }) })); if (!here || s.act.left === s.act.total) btns.push(B_("run", tr("frostgrave.UI.Corre"), "run", { tip: tr("frostgrave.UI.N3SinPenalizacionesTerminaLaActivacion") })); }
    if (eng) btns.push(B_("fight", "Combatir", "crossed-swords", { cls: "hot" }));
    if (a.fx("hand")) btns.push(B_("hand", tr("frostgrave.UI.RomperMano"), "skeletal-hand"));
    if (a.guns.length || s.integrated.length > 1) { btns.push(B_("shoot", "Disparar", "targeting", { off: eng })); if (a.gear((i) => i.system.jammed || (i.system.weapon.reload && !i.system.loaded)).length) btns.push(B_("reload", "Recargar", "clockwise-rotation", { cls: "hot", tip: tr("frostgrave.UI.RecargarODespejarElArmaPuede") })); }
    if (a.type === "caster") btns.push(B_("power", L.cast === "Activar" && s.game === "sg" ? "Poder" : GAMES[s.game].cast, s.game === "sg" ? "power-lightning" : "spell-book", { off: s.game !== "sg" && eng }));
    btns.push(B_("item", "Objeto", "swap-bag", { off: eng }));
    if (near) btns.push(B_("loot", B.loots().find((l) => l.id === A.lootNear(t)[0].id)?.actor.system.locked ? "Desbloquear" : "Recoger", "open-treasure-chest", { cls: "hot" }));
    if (s.state.loot.length) btns.push(B_("drop", "Soltar", "drop-weapon"));
    if (a.gear((i) => i.usable && i.system.props.jump).length) btns.push(B_("jump", "Salto", "jetpack", { off: eng }));
    btns.push(B_("stat", "Tirada", "dice-twenty-faces-twenty"));
    if (B.elev(t) > 0) btns.push(B_("fall", tr("frostgrave.UI.Caida"), "falling"));
    if (!a.side && game.user.isGM) btns.push(B_("ai", tr("frostgrave.UI.Automatica"), "brain", { tip: tr("frostgrave.UI.QueActueSegunLasReglasDe") }));
    if (here) btns.push(B_("finish", "Acabar", "checked-shield", { cls: s.act.left < 1 ? "go" : "" }));
  } else if (own && !a.side && here && game.user.isGM && fresh(t)) btns.push(B_("ai", tr("frostgrave.UI.Automatica"), "brain"));
  set(bar, `<button type="button" class="fb-face" data-do="sheet" title="Abrir la hoja de ${esc(nm(t))}"><img src="${esc(a.img)}" alt=""><b>${s.health.value}<small>/${s.health.max}</small></b></button><div class="fb-main"><div class="fb-top"><strong>${esc(nm(t))}</strong><span class="fb-stats">${st}</span>${here && act ? `<span class="fb-pips" title="${tr("frostgrave.UI.Acciones")}">${Array.from({ length: Math.min(200, Math.max(s.act.total, 1)) }, (_, i) => `<i class="${i < s.act.left ? "on" : ""}"></i>`).join("")}</span>` : ""}<span class="fb-tags">${[eng && tr("frostgrave.UI.EnCombate2"), s.wounded && "herido", s.state.poisoned && "envenenado", s.state.stunned && "aturdido", s.state.loot.length && (s.game === "sg" ? tr("frostgrave.UI.ConBotin") : tr("frostgrave.UI.ConTesoro2")), s.state.banked && tr("frostgrave.UI.AccionGuardada"), s.state.fortune && "fortuna", ...a.effectsOf.map((e) => e.name)].filter(Boolean).map((x) => `<em>${esc(x)}</em>`).join("")}</span></div><div class="fb-btns">${btns.join("")}</div></div>`);
}, 70);
export function hookHud() {
  document.addEventListener("click", (e) => { const b = e.target.closest?.("#fg-turn [data-do], #fg-bar [data-do], #fg-squad [data-do]"); if (b) { e.preventDefault(); run(b.dataset.do, b.dataset); } });
  document.addEventListener("change", (e) => { const t = tk(e.target.dataset?.order); if (t) setOrder(t.actor, e.target.value); });
  Hooks.on("canvasReady", () => { B.setReady.key = null; });
  for (const h of ["canvasReady", "controlToken", "updateToken", "createToken", "deleteToken", "updateActor", "createItem", "updateItem", "deleteItem", "createDrawing", "deleteDrawing", "updateDrawing"]) Hooks.on(h, () => draw());
}
export { encounterTable, delToken };
