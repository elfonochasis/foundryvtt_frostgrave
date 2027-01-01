/** Acciones de una figura: combate, disparo, granadas, daño, tesoro y movimiento. */
import { ID, GAMES, STAT, icon, sign, esc, lootData, creatureData, encounterTable, CREATURE, traitName, tokenArt } from "./config.mjs";
import * as R from "./rules.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import { ask, confirm, pick, say, d20, line, face, btn, warn, info, setting, CHAT, settle } from "./ui.mjs";
import { up, addItems, delItems, delToken, spawn, askOwner, ANSWER, delDrawing, asGM } from "./socket.mjs";
import * as M from "./match.mjs";
import { beltStop, touchFake, reach } from "./special.mjs";
import { t as tr } from "./i18n.mjs";

const crits = (g) => g === "sg" || setting("crits");
const member = (a) => a.type !== "creature";
const nm = (t) => t.name || t.actor.name;
export const tokenIn = (id) => canvas.scene.tokens.get(id) ?? null;
/** Modificadores de zona: plaga de insectos ajena y agua profunda. */
export function zoneMods(t) {
  const m = { fight: 0, shoot: 0, cast: 0 }, a = t.actor;
  const two = a.system.game === "fg2", bite = (v) => (two ? Math.min(4, Math.max(0, v)) : 4); // la segunda edición no baja de +0 y deja inmunes a tres tipos
  if (!a.fx("aura") && !(two && ["grande", "noMuerto", "constructo"].some((k) => a.has(k))))
    for (const o of B.figures()) { const e = o.id !== t.id && o.actor.fx("aura"); if (e && B.gapOf(t, o) <= 1) { m.fight -= bite(a.system.eff.fight); m.shoot -= bite(a.system.eff.shoot); if (two) m.cast -= 2; break; } }
  if (!["anfibio", "acuatico", "volador", "etereo", "levita"].some((k) => a.has(k)) && inWater(t)) m.fight -= 2;
  return m;
}
export const inWater = (t) => B.pieces().some((p) => p.key === "agua" && p.deep && G.inShape(B.posOf(t), p));
export const inLava = (t) => t.actor.system.kind !== "magmita" && !["volador", "levita"].some((k) => t.actor.has(k)) && B.pieces().some((p) => p.lava && G.inShape(B.posOf(t), p));
const rolls = (a) => [["Herido", a.system.wounded ? -2 : 0], [tr("frostgrave.UI.Maldicion"), a.system.extra.rolls]];
const sum = (p) => p.reduce((n, [, v]) => n + (v || 0), 0);

/* ───────── Daño ───────── */
/** Aplica daño con absorciones, inmunidades, veneno y aturdimiento. Devuelve lo que ha perdido y las notas. */
export async function hurt(t, dmg, { magic = false, elem = false, shot = false, combat = false, poison = false, by = null, stun = false, raw = false } = {}) {
  const a = t.actor, s = a.system, notes = [], g = s.game;
  let d = dmg;
  if (!raw && d > 0) {
    if (a.fx("nodamage")) { d = 0; notes.push(tr("frostgrave.UI.InmuneAlDano")); }
    if (!magic && (a.has("inmuneNormal") || a.fx("invuln"))) { d = 0; notes.push("inmune a armas normales"); }
    if (elem && d && a.gear((i) => i.system.props.elemAbsorb).length) { d = Math.ceil(d / 2); notes.push(tr("frostgrave.UI.AbsorcionElementalLaMitad")); }
    const soak = async (k, ok) => {
      const e = ok && d > 0 && a.fx(k);
      if (!e) return;
      const left = e.system.charge || e.system.data[k], use = Math.min(left, d);
      d -= use; notes.push(`${e.name} absorbe ${use}`);
      if (left - use <= 0) await delItems(a, [e.id]); else await up(e, { "system.charge": left - use });
    };
    await soak("absorbElem", elem); await soak("absorb", g === "fg1" || shot || combat); await soak("absorbShot", shot);
    const half = shot && d > 0 && a.fx("halfShot");
    if (half) { d = Math.floor(d / 2); notes.push(tr("frostgrave.UI.EscudoPsiquicoLaMitad")); await delItems(a, [half.id]); }
    const plate = d > 0 && a.gear((i) => i.system.props.ablative)[0];
    if (plate) { const left = plate.system.uses.max ? plate.system.uses.value : plate.system.props.ablative, use = Math.min(left, d); d -= use; notes.push(`placas ablativas absorben ${use}`); if (left - use <= 0) await delItems(a, [plate.id]); else await up(plate, { "system.uses": { value: left - use, max: 2 } }); }
  }
  if (d <= 0) return { lost: 0, notes, dead: false };
  if (s.illusion) { await say({ actor: a, title: nm(t), body: `<p>${tr("frostgrave.UI.LaIlusionSeDesvanece")}</p>` }); await remove(t); return { lost: d, notes, dead: true }; }
  const hp = Math.max(0, s.health.value - d), upd = { "system.health.value": hp };
  const immune = ["inmuneVeneno", "noMuerto", "constructo", "demonio", "robot", "veneno"].some((k) => a.has(k));
  if (poison && !immune && hp > 0) { upd["system.state.poisoned"] = true; notes.push("envenenado"); }
  if (shot && g === "sg" && hp > 0 && !a.has("nuncaAturdido") && (stun || d >= (a.prop("stunAt")?.system.props.stunAt ?? 4))) { upd["system.state.stunned"] = true; notes.push("aturdido"); }
  await up(a, upd);
  if (upd["system.state.stunned"]) await delItems(a, a.effectsOf.filter((e) => e.system.data.breakStun).map((e) => e.id));
  const kit = a.effect("botiquin");
  if (kit) await delItems(a, [kit.id]);
  const fam = a.effect("familiar");
  if (fam && (g === "fg2" ? hp <= 1 : hp <= 0)) { await delItems(a, [fam.id]); notes.push(tr("frostgrave.UI.ElFamiliarMuere")); }
  if (hp <= 0) await fall(t, by);
  return { lost: d, notes, dead: hp <= 0 };
}
/** La figura queda fuera: suelta el tesoro, sale de la mesa y se apuntan experiencia y recompensas. */
export async function fall(t, by = null) {
  const a = t.actor, s = a.system, p = B.posOf(t), g = s.game, killer = by?.actor ?? null, kb = killer?.side ? game.actors.get(killer.side) : null;
  await dropAll(t, p);
  const tally = {}, wasWild = a.type === "creature" && !s.band && B.flag(t).summoner !== kb?.id;
  if (kb && kb.id !== s.band) {
    if (wasWild) tally.criatura = 1;
    else if (g === "sg" && s.band) tally.rival = 1;
    else if (g === "fg1" && s.band && killer.system.role === "lider") tally[s.role === "lider" ? "bajaLider" : s.role === "segundo" ? "bajaSegundo" : "bajaSoldado"] = 1;
    const prize = Number(s.traits?.botin ?? 0);
    if (prize > 1) { await up(kb, { "system.gold": kb.system.gold + prize }); await say({ actor: kb, g, title: tr("frostgrave.UI.Recompensa"), body: `<p>${tr("frostgrave.UI.NameCobraPrizeCurPorName2", { name: esc(kb.name), prize, cur: GAMES[g].cur, name2: esc(a.name) })}</p>` }); }
  }
  if (Object.keys(tally).length) await M.score(kb, tally);
  if (g === "sg" && s.band) await M.score(game.actors.get(s.band), { caido: 1 });
  await up(a, { "system.state.out": true, "system.health.value": 0 });
  await say({ actor: a, tone: "death", title: `${nm(t)} ${a.type === "creature" ? "ha muerto" : tr("frostgrave.UI.QuedaFueraDeCombate")}`, sub: killer ? tr("frostgrave.UI.ObraDeName", { name: killer.name }) : "", img: icon("death-skull") });
  await delToken(t);
  if (killer?.type === "creature" && s.band && killer.system.kind === "genio") { const kt = B.tokenOf(killer); if (kt) await M.remote("kill", kt.id); }
  if (killer?.has("trofeo") && s.band) { const kt = B.tokenOf(killer); if (kt) { await say({ actor: killer, title: nm(kt), body: `<p>${tr("frostgrave.UI.HaCobradoSuPiezaYSe")}</p>` }); await delToken(kt); } }
}
export async function remove(t) { await dropAll(t, B.posOf(t)); if (t.actor.isToken || t.actor.type === "creature") return delToken(t); await up(t.actor, { "system.state.out": true }); return delToken(t); }
export async function heal(t, n) {
  const a = t.actor, h = a.system.health, v = Math.min(h.max, h.value + n), got = Math.max(0, v - h.value);
  const cure = got > 0 && a.system.state.poisoned && (a.system.game !== "sg" || v >= h.max);
  await up(a, { "system.health.value": Math.max(h.value, v), ...(cure ? { "system.state.poisoned": false } : {}), ...(a.system.state.hurt && got ? { "system.state.hurt": false } : {}) });
  return tr("frostgrave.UI.PRecuperaGotDeSaludP2", { p: esc(nm(t)), got, p2: cure ? tr("frostgrave.UI.YSeCuraDelVeneno") : "" });
}

/* ───────── Tiradas de característica ───────── */
/** Tirada con número objetivo. Pregunta al dueño si quiere potenciar, repetir o gastar un objeto cuando falla. */
export async function statRoll(a, stat, tn, { label = "", parts = [], vsMagic = false, empower = false, quiet = false } = {}) {
  const s = a.system, g = s.game, name = STAT[stat][1];
  const base = [[name, stat === "health" ? s.health.value : s.eff[stat]], ...rolls(a), ...parts];
  if (stat === "move") base.push([tr("frostgrave.UI.Lesion"), s.extra.moveRoll]);
  if (stat === "will") for (const o of B.figures()) if (o.actor.side && o.actor.side === a.side) { const e = o.actor.gear((i) => i.system.props.aura)[0]?.system.props.aura; const me = B.tokenOf(a); if (e && me && B.gapOf(o, me) <= e.r) { base.push(["Estandarte", e.will]); break; } }
  let r = await d20(g), all = [r], out = R.statRoll({ game: g, die: r.fgDie, bonus: sum(base), tn, member: member(a) });
  const extra = [];
  if (!out.ok && !quiet) {
    const o = [];
    if (s.state.fortune) o.push(["fortuna", tr("frostgrave.UI.GastarLaFichaDeFortunaY")]);
    if (a.prop("reroll")) o.push(["piedra", tr("frostgrave.UI.UsarNameYRepetir", { name: a.prop("reroll").name })]);
    const post = a.gear((i) => i.usable && i.system.props.statPost?.[stat])[0];
    if (post) o.push(["post", `${post.name}: +${post.system.props.statPost[stat]}`, post.system.props.statPost[stat]]);
    const jet = stat === "move" && a.gear((i) => i.usable && i.system.props.jet)[0];
    if (jet) o.push(["jet", `${jet.name}: +10`, 10]);
    const am = vsMagic && a.prop("resist");
    if (am) o.push(["amuleto", `${am.name}: +4`, 4]);
    const can = vsMagic && g !== "sg" && (s.role || empower) && !out.natural;
    const pool = a.gear((i) => i.system.props.pool && i.system.uses.value > 0).reduce((n, i) => n + i.system.uses.value, 0);
    const max = can ? s.health.value - 1 + pool : 0;
    if (o.length || (can && out.miss <= max)) {
      const w = await askOwner(a, "willHelp", { name: a.name, g, label: label || name, total: out.total, tn, miss: out.miss, options: o, max, natural: out.natural });
      if (w?.how === "fortuna" || w?.how === "piedra") {
        if (w.how === "fortuna") await up(a, { "system.state.fortune": false }); else await useOne(a.prop("reroll"));
        r = await d20(g); all.push(r);
        out = R.statRoll({ game: g, die: r.fgDie, bonus: sum(base), tn, member: member(a) });
      } else if (w?.how === "potenciar") { await payHealth(a, w.n); extra.push(["Potenciar", w.n]); out = { ...out, total: out.total + w.n, ok: out.total + w.n >= tn }; }
      else if (w?.how) { const q = o.find((x) => x[0] === w.how); await useOne(w.how === "amuleto" ? am : w.how === "jet" ? jet : post); extra.push([q[1], q[2]]); out = { ...out, total: out.total + q[2], ok: !out.natural && out.total + q[2] >= tn }; }
    }
  }
  const html = `${line(`${a.name}${label ? ` · ${label}` : ""}`, out.die, [...base, ...extra], out.total, out.ok ? "win" : "lose")}<p class="fg-tn">${tr("frostgrave.UI.NameContraTn", { name, tn })} <b>${out.ok ? "superada" : "fallada"}</b>${out.natural ? ` (${out.natural > 0 ? "20" : "1"} natural)` : ""}</p>`;
  return { ...out, html, rolls: all };
}
export const useOne = (i) => (i ? up(i, { "system.uses.value": Math.max(0, i.system.uses.value - 1) }) : null);
/** Paga puntos de potenciación: primero las reservas de los objetos de poder, después la Salud. */
export async function payHealth(a, n, { pool = true } = {}) {
  let left = n;
  if (pool) for (const i of a.gear((x) => x.system.props.pool && x.system.uses.value > 0)) { const u = Math.min(left, i.system.uses.value); if (!u) break; left -= u; await up(i, { "system.uses.value": i.system.uses.value - u }); if (i.system.props.once && i.system.uses.value - u <= 0) await delItems(a, [i.id]); }
  if (left > 0) { const t = B.tokenOf(a); if (t) await hurt(t, left, { raw: true }); else await up(a, { "system.health.value": Math.max(0, a.system.health.value - left) }); }
  return left;
}
ANSWER.willHelp = async ({ name, g, label, total, tn, miss, options, max, natural }) => {
  const rows = options.map(([k, l]) => ({ value: { how: k }, label: l }));
  if (max >= miss && miss > 0 && !natural) rows.unshift({ value: { how: "potenciar", n: miss }, label: tr("frostgrave.UI.PotenciarConMissDeSaludO", { miss }), hint: tr("frostgrave.UI.SuficienteParaSuperarLaTirada") });
  rows.push({ value: null, label: tr("frostgrave.UI.AceptarElResultado") });
  return pick(`${name}: ${label}`, rows, { g, intro: `${tr("frostgrave.UI.HaSacado")} <b>${total}</b> ${tr("frostgrave.UI.ContraTn", { tn })}` });
};

/* ───────── Combate cuerpo a cuerpo ───────── */
function meleeSide(t, foe, { charged = false } = {}) {
  const a = t.actor, s = a.system, w = s.weapon, g = s.game, parts = [["Combate", s.eff.fight]], z = zoneMods(t);
  let dmg = s.extra.meleeDmg + s.extra.dmg, mult = 1;
  if (g === "sg" && w) parts.push([w.name, w.system.bonus.fight ?? 0]);
  if (s.unarmed) { parts.push(["Desarmado", -2]); dmg -= 2; }
  if (w) dmg += (w.system.weapon.dmg ?? 0) + (w.system.bonus.dmg ?? 0);
  if (a.fx("claws")) dmg += 2 - (w ? Math.min(0, w.system.weapon.dmg ?? 0) : 0);
  if (charged && a.has("cuernos")) parts.push(["Cuernos", 2]);
  if (s.act.charged && a.system.state.stunned) parts.push(["Aturdido", -2]);
  parts.push(["Zona", z.fight], ...rolls(a));
  dmg += (a.has("fuerte") ? 2 : 0) + (a.has("armaEnorme") ? 2 : 0) + (a.has("dientes") ? 1 : 0) - (a.has("primitivas") ? 1 : 0);
  const fw = foe.actor.system.weapon;
  if (fw?.system.weapon.parry) dmg += fw.system.weapon.parry;
  if (a.has("poderoso")) mult = 2;
  if (a.has("triple")) mult = 3;
  if (a.has("drenar") && !["noMuerto", "constructo", "robot"].some((k) => foe.actor.has(k))) mult = 2;
  const magic = !!(w?.system.weapon.magic || a.has("demonio") || a.has("ataqueMagico") || a.fx("magicWeapon") || a.fx("enchantMelee"));
  return { parts, dmg, mult, magic, armour: s.eff.armour, immuneCrit: a.has("inmuneCritico"), member: member(a), poison: a.has("veneno") || !!a.fx("poisonNext") || !!a.fx("claws") || !!a.fx("toxic") };
}
export async function fightAction(t, foe = null) {
  const list = B.engaged(t);
  if (!list.length) return warn(`${nm(t)} no está en combate.`);
  if (t.actor.fx("blind")) return warn("La luz cegadora le impide combatir.");
  foe ??= list.length === 1 ? list[0] : await pick(tr("frostgrave.UI.ContraQuien"), list.map((o) => ({ value: o, label: nm(o), img: o.texture.src, hint: tr("frostgrave.UI.CombateFightSaludValue", { fight: sign(o.actor.system.eff.fight), value: o.actor.system.health.value }) })), { g: t.actor.system.game });
  if (!foe || !(await M.may(t, "otra"))) return;
  await M.spend(t, "otra");
  return fight(t, foe, { charged: t.actor.system.act.charged });
}
export async function fight(t, foe, { charged = false, free = false } = {}) {
  const g = t.actor.system.game, A = meleeSide(t, foe, { charged }), F = meleeSide(foe, t);
  const sp = R.support(B.supporters(t, foe).length, B.supporters(foe, t).length);
  A.parts.push(["Apoyo", sp.a]); F.parts.push(["Apoyo", sp.b]);
  const [ra, rb] = [await d20(g), await d20(g)];
  const res = R.fight({ game: g, crits: crits(g), a: { ...A, die: ra.fgDie, bonus: sum(A.parts) }, b: { ...F, die: rb.fgDie, bonus: sum(F.parts) } });
  const win = { a: res.winner !== "b", b: res.winner !== "a" };
  let body = line(nm(t), ra.fgDie, A.parts, res.a, win.a ? "win" : "lose") + line(nm(foe), rb.fgDie, F.parts, res.b, win.b ? "win" : "lose");
  if (res.critA || res.critB) body += `<p class="fg-crit">${tr("frostgrave.UI.ImpactoCritico")}</p>`;
  const rolls_ = [ra, rb], out = { toB: 0, toA: 0 };
  const hit = async (from, to, S, d, k) => {
    if (from.actor.system.illusion) return `<p>${tr("frostgrave.UI.PEsUnaIlusionYNo", { p: esc(nm(from)) })}</p>`;
    const ham = from.actor.fx("hammer"), extra = d > 0 && ham ? ham.system.data.hammer : 0;
    if (S.magic === false && extra && (to.actor.has("inmuneNormal"))) d = 0;
    if (from.actor.prop("scrambler") && to.actor.has("robot") && (await confirm(tr("frostgrave.UI.InterferidorDeRobots"), tr("frostgrave.UI.ApagarAPEnVezDe", { p: esc(nm(to)) }), { g }))) {
      const w = await statRoll(to.actor, "will", 20, { label: tr("frostgrave.UI.Interferidor") });
      if (!w.ok) { await remove(to); return `${w.html}<p>${tr("frostgrave.UI.PSeApaga", { p: esc(nm(to)) })}</p>`; }
      return w.html;
    }
    const r = await hurt(to, d + extra, { magic: S.magic || !!extra, elem: !!extra, combat: true, poison: S.poison, by: from });
    out[k] = r.lost;
    if (extra) await delItems(from.actor, [ham.id]);
    const pn = r.lost && from.actor.fx("poisonNext");
    if (pn) await delItems(from.actor, [pn.id]);
    if (r.lost && from.actor.has("hiere") && to.actor.type !== "creature" && !r.dead) await up(to.actor, { "system.state.hurt": true });
    if (r.lost && from.actor.has("poseer") && member(to.actor) && !r.dead) { await up(to.actor, { "system.control": "salvaje" }); r.notes.push(tr("frostgrave.UI.Poseido")); }
    if (r.lost && to.actor.has("poseer")) for (const o of B.figures()) if (o.actor.system.control === "salvaje" && B.gapOf(o, to) < 0.3) await up(o.actor, { "system.control": "" });
    return `<p class="fg-dmg">${esc(nm(to))} ${r.lost ? `pierde <b>${r.lost}</b> ${tr("frostgrave.UI.DeSalud")}` : tr("frostgrave.UI.NoSufreDano")}${r.dead ? tr("frostgrave.UI.YCae") : ""}${r.notes.length ? ` <small>(${esc(r.notes.join(", "))})</small>` : ""}</p>`;
  };
  if (win.a) body += await hit(t, foe, A, res.toB, "toB");
  if (win.b && tokenIn(t.id)) body += await hit(foe, t, F, res.toA, "toA");
  for (const [x, die, o] of [[t, ra.fgDie, foe], [foe, rb.fgDie, t]]) if (o.actor?.has("lava") && die <= 5 && tokenIn(x.id)) { const r = await hurt(x, 2, {}); body += `<p>${tr("frostgrave.UI.LaLavaSalpicaAPLost", { p: esc(nm(x)), lost: r.lost })}</p>`; }
  for (const [x, o] of [[t, foe], [foe, t]]) if (x.actor?.has("visionVerdadera") && o.actor?.system.illusion && tokenIn(o.id)) await remove(o);
  const alive = tokenIn(t.id) && tokenIn(foe.id), buttons = [];
  if (alive && res.winner !== "empate") {
    const w = res.winner === "a" ? t : foe, l = w === t ? foe : t, did = w === t ? out.toB : out.toA;
    if (w.actor.side && !(l.actor.has("atrapar") && !did)) {
      buttons.push(btn("push", tr("frostgrave.UI.EmpujarAL", { l: nm(l) }), { t: l.id, from: w.id }, "shield-bash"));
      if (B.engaged(w).length < 2) buttons.push(btn("push", tr("frostgrave.UI.Retroceder1"), { t: w.id, from: l.id }, "run"));
      buttons.push(btn("stay", tr("frostgrave.UI.SeguirTrabados"), { t: w.id }));
    }
  }
  if (alive && (res.winner !== "a") && t.actor.prop("reroll") && t.actor.isOwner) buttons.push(btn("fate", tr("frostgrave.UI.RepetirName", { name: t.actor.prop("reroll").name }), { t: t.id, foe: foe.id, hp: `${out.toB},${out.toA}` }));
  await say({ actor: t.actor, title: res.winner === "empate" ? tr("frostgrave.UI.GolpesSimultaneos") : tr("frostgrave.UI.FoeVenceElCombate", { foe: nm(res.winner === "a" ? t : foe) }), sub: `${nm(t)} contra ${nm(foe)}`, img: icon("crossed-swords"), body, rolls: rolls_, buttons, tone: "melee" });
  return { ...res, ...out, alive };
}
/** Desplaza en línea recta alejándose de un punto; se detiene ante muros, terreno sólido y el borde. */
export async function pushFrom(t, from, d, { stopTall = 0 } = {}) {
  const p = B.posOf(t), W = B.walls(), T = B.pieces().filter((q) => q.solid || q.block || (stopTall && (q.height ?? 0) > stopTall));
  let q = p;
  for (let i = 0.1; i <= d + 1e-6; i += 0.1) {
    const n = G.away(p, from, i);
    const c = B.clampTable(n, p.r);
    if (G.dist(c, n) > 0.01 || W.some(([u, v]) => G.segHit(p, n, u, v)) || T.some((s) => !G.touches({ ...p }, s, -0.1) && G.shapeDist(n, s) < p.r * 0.6)) break;
    q = n;
  }
  await B.moveTo(t, q, { animate: true });
  return G.dist(p, q);
}
CHAT.push = async (msg, { t, from }) => {
  const a = tokenIn(t), b = tokenIn(from);
  if (!a || !b) return settle(msg);
  const w = msg.speaker?.actor, mover = a.actor.isOwner || b.actor.isOwner;
  if (!mover) return warn("Decide quien ha vencido el combate.");
  await pushFrom(a, B.posOf(b), 1);
  await settle(msg, tr("frostgrave.UI.ASeSepara1", { a: nm(a) }));
};
CHAT.stay = async (msg, { t }) => { const a = tokenIn(t); if (a && !a.actor.isOwner) return warn("Decide quien ha vencido el combate."); await settle(msg, tr("frostgrave.UI.SiguenTrabadosEnCombate")); };
CHAT.fate = async (msg, { t, foe, hp }) => {
  const a = tokenIn(t), b = tokenIn(foe);
  if (!a || !b || !a.actor.isOwner) return;
  const [toB, toA] = hp.split(",").map(Number);
  await useOne(a.actor.prop("reroll"));
  if (toB) await up(b.actor, { "system.health.value": Math.min(b.actor.system.health.max, b.actor.system.health.value + toB) });
  if (toA) await up(a.actor, { "system.health.value": Math.min(a.actor.system.health.max, a.actor.system.health.value + toA) });
  await settle(msg, tr("frostgrave.UI.SeRepiteElCombate"));
  return fight(a, b);
};

/* ───────── Disparo ───────── */
export const blockedTarget = (t, a) => (a.actor.fx("plane") ? tr("frostgrave.UI.EstaEntrePlanos") : a.actor.fx("invisible") && !(t?.actor.fx("immune")?.system.data.immune ?? []).includes("invisibilidad") && !t?.actor.has("visionVerdadera") ? "es invisible" : null);
/** Blancos posibles ordenados por distancia. */
export function targets(t, { range = 24, from = null, foes = true, los = true } = {}) {
  const A = from ?? B.posOf(t), g = t.actor.system.game;
  return B.figures().filter((o) => o.id !== t.id && (!foes || B.hostile(t, o)) && !blockedTarget(t, o)).map((o) => ({ t: o, s: B.sight(A, o, { shooter: from ? null : t, game: g, limit: B.sightLimit() }) })).filter((x) => (!los || x.s.clear) && x.s.dist <= range + 0.01).sort((a, b) => a.s.dist - b.s.dist);
}
export async function pickTarget(t, o = {}, title = tr("frostgrave.UI.EligeUnBlanco")) {
  const list = targets(t, o), set = [...game.user.targets].map((x) => list.find((y) => y.t.id === x.id)).filter(Boolean);
  if (set.length === 1) return set[0];
  if (!list.length) return warn("No hay ningún blanco a la vista y al alcance.");
  return pick(title, list.map((x) => ({ value: x, label: nm(x.t), img: x.t.texture.src, hint: tr("frostgrave.UI.PCombateFightArmaduraArmourP2", { p: x.s.dist.toFixed(1), fight: sign(x.t.actor.system.eff.fight), armour: x.t.actor.system.eff.armour, p2: x.s.cover ? ` · cobertura +${x.s.cover}` : "", p3: x.s.inter ? ` · interpuesto +${x.s.inter}` : "", p4: B.engaged(x.t).length ? tr("frostgrave.UI.EnCombate") : "" }) })), { g: t.actor.system.game });
}
const armourMod = { ligera: 1, pesada: 2, combate: 4 };
/**
 * Resuelve un ataque a distancia. atk: {name, parts, dmg, magic, elem, poison, small, bow, frag, flame, ignoreArmour, noDamage, stun, hasty}
 */
export async function shot(t, target, atk, { from = null, adjust = null, noHasty = false, quiet = false } = {}) {
  const a = t?.actor ?? null, g = a?.system.game ?? target.actor.system.game, b = target.actor, s = b.system;
  const v = B.sight(from ?? B.posOf(t), target, { shooter: from ? null : t, game: g });
  let cover = adjust?.cover ?? v.cover;
  const inter = adjust?.inter ?? v.inter, parts = [["Combate", s.eff.fight]], gun = atk.small || atk.rapid;
  if (g === "sg" && gun && s.extra.voidFight) { const best = Math.max(cover, s.extra.voidFight); if (best !== cover) { parts.push([tr("frostgrave.UI.HojaDelVacio"), best]); cover = 0; } }
  parts.push(["Cobertura", cover], [tr("frostgrave.UI.TerrenoInterpuesto"), inter], [tr("frostgrave.UI.DisparoApresurado"), !noHasty && a?.system.act.moved ? 1 : 0], [tr("frostgrave.UI.ArmaDesencasquillada"), !noHasty && a?.system.act.cleared ? 1 : 0]);
  if (b.has("grande")) parts.push([tr("frostgrave.UI.ObjetivoGrande"), -2]);
  if (g === "sg" && s.state.stunned) parts.push(["Aturdido", 2]);
  parts.push([tr("frostgrave.UI.ContraDisparos"), s.extra.shotFight]);
  if (gun) parts.push(["Camuflaje", s.extra.gunFight], [tr("frostgrave.UI.Camaleon"), b.has("camaleon") ? 3 : 0]);
  parts.push(["Zona", zoneMods(target).fight], ...rolls(b));
  const sp = [...atk.parts, ["Resplandor", s.extra.shotAt], ...(a ? rolls(a) : [])];
  let armour = s.eff.armour + (atk.bow ? s.extra.bowArmour : 0) + (atk.frag ? s.extra.fragArmour : 0) + (atk.elem ? Number(s.traits.resElemental ?? 0) : 0);
  if (atk.flame && s.body !== "combate") armour -= armourMod[s.body] ?? 0;
  if (atk.ignoreArmour) armour -= armourMod[s.body] ?? 0;
  const ra = await d20(g), rb = await d20(g);
  const mult = a?.has("poderoso") && !atk.power ? 2 : 1;
  const r = R.shoot({ game: g, crits: crits(g), s: { die: ra.fgDie, bonus: sum(sp), dmg: atk.dmg ?? 0, mult, member: !a || member(a) }, t: { die: rb.fgDie, bonus: sum(parts), armour, immuneCrit: b.has("inmuneCritico"), member: member(b) } });
  let body = line(a ? nm(t) : atk.name, ra.fgDie, sp, r.total, r.hit ? "win" : "lose") + line(nm(target), rb.fgDie, parts, r.def, r.hit ? "lose" : "win"), res = { lost: 0, notes: [] };
  if (r.crit && r.hit) body += `<p class="fg-crit">${tr("frostgrave.UI.ImpactoCritico")}</p>`;
  if (r.hit) {
    if (atk.noDamage) { if (r.dmg > 0 && !["noMuerto", "constructo", "demonio"].some((k) => b.has(k))) { await up(b, { "system.state.poisoned": true }); body += `<p class="fg-dmg">${tr("frostgrave.UI.PQuedaEnvenenadoUnaSolaAccion", { p: esc(nm(target)) })}</p>`; } else body += `<p>${tr("frostgrave.UI.NoAtraviesaLaArmadura")}</p>`; }
    else {
      const ham = a && !atk.power && a.fx("hammer"), ex = ham && r.dmg > 0 ? ham.system.data.hammer : 0;
      res = await hurt(target, r.dmg + ex, { magic: atk.magic || !!ex, elem: atk.elem || !!ex, shot: true, poison: atk.poison, by: t, stun: atk.stun });
      if (ham) await delItems(a, [ham.id]);
      body += `<p class="fg-dmg">${esc(nm(target))} ${res.lost ? `pierde <b>${res.lost}</b> ${tr("frostgrave.UI.DeSalud")}` : tr("frostgrave.UI.NoSufreDano")}${res.dead ? tr("frostgrave.UI.YCae") : ""}${res.notes.length ? ` <small>(${esc(res.notes.join(", "))})</small>` : ""}</p>`;
      if (atk.push && res.lost && tokenIn(target.id)) await pushFrom(target, B.posOf(t), atk.push);
    }
  } else body += `<p>${tr("frostgrave.UI.ElAtaqueFallaP", { p: r.dodge ? tr("frostgrave.UI.N20NaturalEnDefensa") : "" })}</p>`;
  if (!quiet) B.flash({ line: [from ?? B.posOf(t), B.posOf(target)] }, r.hit ? "#ff5a36" : "#9fb4bf", 600);
  await say({ actor: a ?? b, title: r.hit ? tr("frostgrave.UI.Impacto") : tr("frostgrave.UI.Fallo"), sub: `${atk.name} · ${a ? `${nm(t)} → ` : ""}${nm(target)}`, img: atk.img ?? icon("targeting"), body, rolls: [ra, rb], tone: "shot" });
  return { ...r, ...res };
}
/** Si el blanco está en combate, el tiro va a una figura del combate al azar. */
export async function randomInMelee(target, g) {
  const m = B.melee(target);
  if (m.length < 2) return target;
  const r = m[Math.floor(Math.random() * m.length)];
  await say({ g, title: tr("frostgrave.UI.DisparoAUnCombate"), body: `<p>${tr("frostgrave.UI.ElBlancoSeDecideAlAzar", { length: m.length })} <b>${esc(nm(r))}</b>.</p>`, img: icon("targeting") });
  return r;
}
const integrated = (a) => (a.system.integrated ?? []).filter((k) => k !== "armaMano");
/** Armas a distancia, contando las integradas. */
export async function guns(a) {
  const { gearData } = await import("./config.mjs");
  return [...a.guns, ...integrated(a).map((k) => { const d = gearData("sg", k); return { id: `int-${k}`, name: `${d.name} integrada`, img: d.img, system: { ...d.system, jammed: false, loaded: true }, integrated: true }; })];
}
export async function shootAction(t, { free = false, double = null, auto = false } = {}) {
  const a = t.actor, g = a.system.game, list = await guns(a);
  if (a.fx("blind")) return warn("La luz cegadora le impide disparar.");
  if (!list.length) return warn(`${nm(t)} no lleva armas a distancia.`);
  if (B.engaged(t).length) return warn("No puede disparar trabado en combate.");
  if (inWater(t)) return warn("No puede disparar en agua profunda.");
  if (g !== "sg" && a.system.act.shot && M.on()) return warn("Solo un disparo por activación.");
  const ready = (i) => !i.system.jammed && i.system.loaded;
  const w = auto ? list.find((i) => ready(i) && !i.system.weapon.grenade && !i.system.weapon.flame) ?? list[0] : list.length === 1 ? list[0] : await pick(tr("frostgrave.UI.ConQueArma"), list.map((i) => ({ value: i, label: i.name, img: i.img, hint: i.system.jammed ? tr("frostgrave.UI.Encasquillada") : !i.system.loaded ? tr("frostgrave.UI.SinCargar") : tr("frostgrave.UI.AlcanceRangeDanoP", { range: i.system.weapon.range, p: sign((i.system.weapon.dmg ?? 0) + (i.system.bonus.dmg ?? 0)) }), disabled: !ready(i) })), { g });
  if (!w) return;
  if (!ready(w)) return warn(w.system.jammed ? "El arma está encasquillada: gasta una acción en despejarla." : "La ballesta está descargada: gasta una acción en recargar.");
  if (w.system.weapon.quiver && !a.gear((i) => i.system.base === "carcaj").length && member(a)) return warn("Necesita un carcaj.");
  if (!(await M.may(t, "otra"))) return;
  const W = w.system.weapon;
  if (W.grenade) return grenade(t, w);
  if (W.flame) return flamer(t, w);
  const x = auto ? targets(t, { range: W.range }).find((y) => !B.engaged(y.t).length) : await pickTarget(t, { range: W.range });
  if (!x) return;
  const opts = auto ? {} : await shotDialog(t, x, w);
  if (!opts) return;
  const two = W.rapid && opts.mode === "dos", both = W.rapid && opts.mode === "ambas";
  let second = null;
  if (two || both) { const o = targets(t, { range: W.range }).filter((y) => y.t.id !== x.t.id && G.gap(B.posOf(y.t), B.posOf(x.t)) <= 2); second = await pick(tr("frostgrave.UI.SegundoBlancoA2DelPrimero"), o.map((y) => ({ value: y, label: nm(y.t), img: y.t.texture.src, hint: `${y.s.dist.toFixed(1)}″` })), { g }); if (!second) return; }
  if (!free) { await M.spend(t, "otra", { shot: true }); if (both) await M.spend(t, "sustituye"); }
  if (await bribed(t)) return;
  const atk = attackOf(a, w, opts);
  if (W.rapid) atk.dmg += two ? 0 : 2;
  const one = async (y, adj) => {
    const tg = await randomInMelee(y.t, g), r = await shot(t, tg, atk, { adjust: tg.id === y.t.id ? adj : null });
    if (r.jam) await jam(t, w, opts);
    return r;
  };
  const r = await one(x, opts);
  if (second && !r.jam) await one(second, null);
  const used = ["shotNext", "enchantAmmo"].map((k) => a.fx(k)).filter(Boolean);
  if (used.length) await delItems(a, used.map((e) => e.id));
  if (W.reload && w.id) await up(w, { "system.loaded": false });
}
async function bribed(t) {
  const a = t.actor;
  if (a.system.game !== "sg" || a.type !== "soldier") return false;
  for (const b of game.actors.filter((x) => x.type === "band" && x.id !== a.side && x.system.bribe)) if (await askOwner(b, "bribe", b.id, nm(t))) { await up(b, { "system.bribe": false }); await say({ g: "sg", title: tr("frostgrave.UI.Soborno"), img: icon("cash"), body: `<p>${tr("frostgrave.UI.PMiraHaciaOtroLadoEl", { p: esc(nm(t)) })}</p>` }); return true; }
  return false;
}
ANSWER.bribe = (id, who) => confirm("Soborno", tr("frostgrave.UI.WhoVaADispararGastarLa", { who: esc(who), name: esc(game.actors.get(id)?.name) }), { g: "sg" });
async function jam(t, w, opts) {
  const a = t.actor, save = a.gear((i) => i.usable && i.system.props.nojam && (i.system.props.nojam === true || i.system.props.nojam === w.system.base))[0];
  const sel = opts?.selector && a.gear((i) => i.system.props.selector)[0];
  if (sel) await delItems(a, [sel.id]);
  if (save) { await useOne(save); return say({ actor: a, title: tr("frostgrave.UI.CasiSeEncasquilla"), body: `<p>${tr("frostgrave.UI.NameEvitaElEncasquillamiento", { name: esc(save.name) })}</p>` }); }
  if (w.integrated) return;
  await up(w, { "system.jammed": true });
  await say({ actor: a, title: tr("frostgrave.UI.Encasquillada2"), img: w.img, body: `<p>${tr("frostgrave.UI.NameNecesitaUnaAccionPuedeSustituir", { name: esc(w.name) })}</p>` });
}
export function attackOf(a, w, o = {}) {
  const s = a.system, W = w.system.weapon, b = w.system.bonus, z = zoneMods(B.tokenOf(a) ?? { actor: a, x: 0, y: 0, width: 1, height: 1 }), ammo = a.fx("enchantAmmo"), ench = a.fx("enchantBow");
  const parts = [["Disparo", s.eff.shoot], [w.name, Math.max(b.shoot ?? 0, s.game === "fg2" ? ench?.system.data.enchantBow ?? 0 : 0) + (s.game === "fg1" ? ench?.system.data.enchantBow ?? 0 : 0)], [tr("frostgrave.UI.ProyectilEncantado"), ammo ? 1 : 0], ["Tormenta", W.bow ? -(M.get().storm ?? 0) : 0], ["Zona", z.shoot], ["Selector", o.selector ? -1 : 0]];
  if (s.game === "fg2" && ammo && parts[1][1]) parts[1][1] = 0;
  return { name: w.name, img: w.img, parts, dmg: (W.dmg ?? 0) + (b.dmg ?? 0) + (w.system.empDmg ? -1 : 0) + (W.small ? s.eff && a.fx("shotNext")?.system.data.shotNext || 0 : 0) + (o.selector ? 2 : 0), magic: !!W.magic || !!ammo || a.has("demonio"), elem: !!W.elem, bow: !!W.bow, small: !!W.small, rapid: !!W.rapid, poison: a.has("veneno") || !!a.fx("toxic") || !!a.fx("poisonNext") };
}
/** Resumen del disparo con los modificadores detectados, que se pueden corregir. */
async function shotDialog(t, x, w) {
  const a = t.actor, g = a.system.game, W = w.system.weapon, atk = attackOf(a, w), sel = W.small && a.gear((i) => i.system.props.selector)[0];
  const p = (n) => sign(n);
  const html = `<div class="fg-vs"><img src="${esc(t.texture.src)}" alt=""><b>${esc(nm(t))}</b><span>${x.s.dist.toFixed(1)}″</span><b>${esc(nm(x.t))}</b><img src="${esc(x.t.texture.src)}" alt=""></div>
  <p>${tr("frostgrave.UI.NameDisparo", { name: esc(w.name) })} <b>${p(sum(atk.parts))}</b>${tr("frostgrave.UI.Dano")} <b>${p(atk.dmg)}</b>${tr("frostgrave.UI.BlancoCombate")} <b>${p(x.t.actor.system.eff.fight)}</b>${tr("frostgrave.UI.Armadura")} <b>${x.t.actor.system.eff.armour}</b>.</p>
  <div class="fg-fields"><label>${tr("frostgrave.UI.Cobertura")} <select name="cover">${[[0, "Ninguna"], [2, tr("frostgrave.UI.Ligera2")], [4, tr("frostgrave.UI.Pesada4")]].map(([v, l]) => `<option value="${v}" ${x.s.cover === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
  <label>${tr("frostgrave.UI.TerrenoInterpuesto")} <input type="number" name="inter" min="0" max="9" value="${x.s.inter}"></label>
  ${W.rapid ? `<label>${tr("frostgrave.UI.Rafaga")} <select name="mode"><option value="uno">${tr("frostgrave.UI.UnBlanco2AlDano")}</option><option value="dos">${tr("frostgrave.UI.DosBlancosA2")}</option><option value="ambas">${tr("frostgrave.UI.DosAccionesDosBlancosCon2")}</option></select></label>` : ""}
  ${sel ? `<label class="chk"><input type="checkbox" name="selector"> ${tr("frostgrave.UI.SelectorDePotencia1Disparo2")}</label>` : ""}</div>
  ${a.system.act.moved ? `<p><small>${tr("frostgrave.UI.DisparoApresurado1AlBlanco")}</small></p>` : ""}${B.engaged(x.t).length ? `<p><small>${tr("frostgrave.UI.ElBlancoEstaEnCombateSe")}</small></p>` : ""}`;
  if (setting("fastShots")) return { cover: x.s.cover, inter: x.s.inter, mode: "uno" };
  const r = await ask("Disparo", html, { g, buttons: [["tirar", "Disparar", "fa-crosshairs"], ["no", "Cancelar"]] });
  return r?.action === "tirar" ? { ...r, cover: Number(r.cover) } : null;
}
export async function clearJam(t) {
  const a = t.actor, j = a.gear((i) => i.system.jammed), l = a.gear((i) => !i.system.loaded);
  if (!j.length && !l.length) return warn("No hay nada que recargar ni despejar.");
  if (B.engaged(t).length) return warn("No puede hacerlo trabado en combate.");
  if (!(await M.may(t, "sustituye"))) return;
  await M.spend(t, "sustituye", j.length ? { cleared: true } : {});
  const i = j[0] ?? l[0];
  await up(i, { "system.jammed": false, "system.loaded": true });
  await say({ actor: a, title: j.length ? tr("frostgrave.UI.ArmaDespejada") : tr("frostgrave.UI.BallestaRecargada"), img: i.img, body: `<p>${tr("frostgrave.UI.NameVuelveAEstarLista", { name: esc(i.name) })}</p>` });
}
/* ───────── Ataques de área ───────── */
export async function blast(t, p, rad, atk, { skip = [], origin = p, only = null, noHasty = true } = {}) {
  B.flash({ circle: { ...p, r: rad } }, atk.elem ? "#4fc3ff" : "#ff8a1f");
  const list = B.figures().filter((o) => !skip.includes(o.id) && G.dist(B.posOf(o), p) <= rad + B.posOf(o).r && (!only || only(o)));
  if (!list.length) await say({ actor: t?.actor, g: t?.actor.system.game, title: atk.name, body: `<p>${tr("frostgrave.UI.NoHayNadieEnLaZona")}</p>` });
  for (const o of list) if (tokenIn(o.id)) await shot(t, o, atk, { from: origin, noHasty, quiet: true });
  return list.length;
}
export async function grenade(t, w, { auto = false, kind = null, free = false } = {}) {
  const a = t.actor, W = w.system.weapon, b = w.system.bonus;
  kind ??= W.grenade === "ambas" ? await pick(tr("frostgrave.UI.QueGranada"), [{ value: "frag", label: tr("frostgrave.UI.Fragmentacion"), img: icon("grenade") }, { value: "humo", label: tr("frostgrave.UI.Humo"), img: icon("smoke-bomb") }], { g: "sg" }) : W.grenade;
  if (!kind) return;
  let p = await B.pointTool(t, { range: W.range, rad: kind === "frag" ? 1.5 : 2, title: w.name });
  if (!p) return;
  if (!free) await M.spend(t, "otra", { shot: true });
  if (!auto) {
    const see = B.seesPoint(t, p), parts = [[tr("frostgrave.UI.ObjetivoALaVista"), see ? 2 : 0], ["Apresurado", a.system.act.moved ? -1 : 0], ["Lanzagranadas", W.launcher ? -1 : 0], [w.name, b.shoot ?? 0]];
    const r = await statRoll(a, "shoot", 12, { label: w.name, parts, quiet: false });
    let extra = "", at = p;
    if (W.launcher && r.die === 1) await jam(t, w);
    if (!r.ok) { if (r.miss > 6) at = null; else { const deg = Math.random() * 360; at = G.polar(p, deg, Math.max(1, r.miss)); extra = `<p>${tr("frostgrave.UI.SeDesviaMiss", { miss: Math.max(1, r.miss) })}</p>`; } }
    await say({ actor: a, title: at ? (r.ok ? tr("frostgrave.UI.EnElBlanco") : tr("frostgrave.UI.GranadaDesviada")) : tr("frostgrave.UI.GranadaPerdida"), sub: w.name, img: w.img, body: r.html + extra, rolls: r.rolls });
    if (!at) return;
    p = at;
  }
  if (kind === "humo") return B.placeShape(B.circlePoly(p, 2), "humo", { block: true, band: a.side, end: { when: "fin", max: 5, skip: 1 }, turn: M.get().turn ?? 0 }, {});
  return blast(t, p, 1.5, { name: tr("frostgrave.UI.GranadaDeFragmentacion"), img: icon("grenade"), parts: [["Ataque", 3]], dmg: b.dmg ?? 0, frag: true });
}
export async function flamer(t, w, { count = 1, b = null, spend = true } = {}) {
  const a = t.actor, hits = new Map();
  let prev = null;
  for (let i = 0; i < count; i++) {
    const f = await B.flameTool(t, { title: w?.name ?? tr("frostgrave.UI.Lanzallamas"), avoid: prev });
    if (!f) { if (!i) return false; break; }
    prev = f;
    B.flash({ poly: f.poly }, "#ff7a1a", 1200);
    for (const o of B.flameHits(t, f.poly)) hits.set(o.id, o);
  }
  if (spend) await M.spend(t, "otra", { shot: true });
  if (!hits.size) await say({ actor: a, title: tr("frostgrave.UI.Lanzallamas"), body: `<p>${tr("frostgrave.UI.LasLlamasNoAlcanzanANadie")}</p>` });
  let first = true;
  for (const o of hits.values()) if (tokenIn(o.id)) {
    const r = await shot(t, o, { name: w?.name ?? tr("frostgrave.UI.Lanzallamas"), img: icon("flamethrower"), parts: [["Ataque", b ?? a.system.eff.shoot]], dmg: 2 + (w?.system?.bonus?.dmg ?? 0), flame: true, power: b != null }, { quiet: true });
    if (first && r.jam && w?.id) await jam(t, w);
    first = false;
  }
  return true;
}

/* ───────── Movimiento ───────── */
export async function moveAction(t, { kind = "mover", to = null, sure = false } = {}) {
  const a = t.actor, s = a.system;
  if (B.engaged(t).length) return warn("Trabado en combate: no puede moverse.");
  if (a.fx("pinned")) return warn(`${a.fx("pinned").name}: no puede moverse. Vence a la mano para liberarte.`);
  if (kind === "correr") {
    if (M.on() && (s.act.left < s.act.total || !s.act.total)) return warn("¡Corre! solo se declara antes de cualquier acción.");
    if (inWater(t)) return warn("No puede usarse en agua profunda.");
    if (!(await M.may(t, "mover"))) return;
    const p = await B.pathTool(t, { budget: 3, free: true, title: tr("frostgrave.UI.Corre"), reject: (q) => (B.figures().some((o) => B.hostile(t, o) && G.dist(q, B.posOf(o)) - B.posOf(o).r - B.posOf(t).r < 1) ? tr("frostgrave.UI.DemasiadoCercaDeUnEnemigo") : null) });
    if (!p) return;
    await finishMove(t, p, { noForce: true });
    return M.finish(t);
  }
  if (!(await M.may(t, "mover"))) return;
  const jump = kind === "salto" && a.gear((i) => i.usable && i.system.props.jump)[0];
  const budget = R.moveAllowance(jump ? s.base.move : s.eff.move, M.on() ? s.act.moves : 0);
  if (budget <= 0) return warn("No le queda movimiento.");
  const ward = (q, o) => (o.contact ? warded(t, q) : null);
  let path;
  if (to) { path = B.planner(t, { budget, reject: ward }).plan(to); if (path.why) return warn(path.why); if (G.dist(path.end, to) > 0.75 && !path.contact) info(`Solo llega a ${budget}″.`); }
  else path = await B.pathTool(t, { budget, title: `${nm(t)}: hasta ${budget}″`, free: !!jump, reject: ward });
  if (!path) return;
  if (path.contact) { const f = nearestFoe(t, path.end); if (f && !(await passWard(t, f, "forma"))) return; if (f && !(await passWard(t, f, "belleza"))) return; }
  if (path.off && !sure && !(await confirm(tr("frostgrave.UI.SalirDeLaMesa"), tr("frostgrave.UI.PAbandonaLaMesaNoPodra", { p: esc(nm(t)), p2: s.state.loot.length ? tr("frostgrave.UI.PondraASalvoLoQueLleva") : "" }), { g: s.game }))) return;
  if (jump) await useOne(jump);
  await M.spend(t, "mover", { inches: path.cost, moved: true });
  await finishMove(t, path);
}
const nearestFoe = (t, q) => B.figures().filter((o) => B.hostile(t, o)).sort((x, y) => G.dist(q, B.posOf(x)) - G.dist(q, B.posOf(y)))[0];
const warded = (t, q) => { const f = nearestFoe(t, q); const w = f && blockedTarget(t, f); return w ? `${nm(f)} ${w}` : null; };
/** Belleza y Forma Monstruosa: Voluntad contra la tirada de lanzamiento. */
export async function passWard(t, foe, kind = "belleza") {
  const e = foe.actor.effectsOf.find((x) => x.system.data.ward === kind), a = t.actor;
  if (!e || a.side === foe.actor.side) return true;
  if (a.type === "creature" || a.has("animal") || a.has("visionVerdadera")) return kind === "forma" ? ["constructo", "noMuerto", "demonio"].some((k) => a.has(k)) || (await ward1(a, e)) : true;
  if ((a.fx("immune")?.system.data.immune ?? []).includes(kind)) return true;
  return ward1(a, e);
}
async function ward1(a, e) {
  const r = await statRoll(a, "will", e.system.tn || 14, { label: e.name, vsMagic: true });
  await say({ actor: a, title: r.ok ? tr("frostgrave.UI.ResisteElEncanto") : tr("frostgrave.UI.NoSeAtreveAAtacar"), img: e.img, body: r.html, rolls: r.rolls });
  return r.ok;
}
/** Recorre el camino resolviendo combates forzados, disparos sorpresa, runas y salida de la mesa. */
export async function finishMove(t, path, { noForce = false, exit = true } = {}) {
  const a = t.actor, A = B.posOf(t);
  let pts = path.points ?? [A, path.end], stop = null;
  const held = await beltStop(t, pts);
  if (held) { pts = held; path = { ...path, points: held, end: held.at(-1), contact: false, off: false }; }
  if (!noForce && !path.contact) {
    for (const o of B.figures()) {
      if (o.id === t.id || !B.hostile(t, o) || !B.canForce(o) || (o.actor.has("pacifico") && o.actor.system.health.value >= o.actor.system.health.max) || blockedTarget(o, t)) continue;
      const wild = !o.actor.side, q = B.posOf(o);
      if (!wild || G.gap(A, q) <= 1) continue;
      const n = G.firstNear(pts, A.r, q, 1);
      if (n && (!stop || n.index < stop.n.index || (n.index === stop.n.index && G.dist(pts[n.index - 1], n.point) < G.dist(pts[stop.n.index - 1], stop.n.point)))) stop = { o, n };
    }
  }
  const surprise = !path.quiet && a.side ? B.figures().filter((o) => o.actor.has("disparoSorpresa") && B.hostile(t, o) && !(M.get().surprised ?? []).includes(`${M.get().turn}-${o.id}-${t.id}`)) : [];
  const real = stop ? [...pts.slice(0, stop.n.index), stop.n.point] : pts;
  await B.walk(t, real);
  await delItems(a, a.effectsOf.filter((e) => e.system.until === "mover").map((e) => e.id));
  if (path.off && exit) return leave(t);
  if (stop) {
    const q = B.posOf(stop.o), p = B.posOf(t);
    await B.moveTo(stop.o, G.toward(p, q, p.r + q.r + 0.02), { animate: true });
    await say({ actor: stop.o.actor, title: tr("frostgrave.UI.CombateForzado"), img: icon("crossed-swords"), body: `<p>${tr("frostgrave.UI.PSeAbalanzaSobreP2", { p: esc(nm(stop.o)), p2: esc(nm(t)) })}</p>` });
  }
  if (path.contact || stop) await contact(t);
  for (const o of surprise) {
    if (!tokenIn(t.id) || !tokenIn(o.id)) continue;
    const v = B.sight(B.posOf(o), t, { shooter: o, game: "sg" });
    if (!v.clear || v.dist > 12) continue;
    await M.patch({ surprised: [...(M.get().surprised ?? []), `${M.get().turn}-${o.id}-${t.id}`] });
    await say({ actor: o.actor, title: tr("frostgrave.UI.DisparoSorpresa"), body: `<p>${tr("frostgrave.UI.PDetectaMovimiento", { p: esc(nm(o)) })}</p>` });
    await shot(o, t, attackOf(o.actor, o.actor.guns[0]));
  }
  if (!tokenIn(t.id)) return;
  await touchFake(t, real);
  if (inLava(t)) { const r = await hurt(t, 5, {}); await say({ actor: a, title: tr("frostgrave.UI.Lava"), img: icon("small-fire"), body: `<p class="fg-dmg">${tr("frostgrave.UI.PPierdeLostDeSaludY", { p: esc(nm(t)), lost: r.lost })}</p>` }); if (!tokenIn(t.id)) return; }
  await mines(t, real);
  if (!noForce && !path.contact && !stop && a.side) {
    const near = B.figures().filter((o) => o.actor.side && B.hostile(t, o) && B.canForce(o) && G.gap(A, B.posOf(o)) > reach(o) && G.firstNear(real, A.r, B.posOf(o), reach(o))).map((o) => ({ o, wire: !G.firstNear(real, A.r, B.posOf(o), 1) }));
    if (near.length) await say({ g: a.system.game, title: tr("frostgrave.UI.ForzarCombate"), body: `<p>${tr("frostgrave.UI.PHaPasadoAP2", { p: esc(nm(t)), p2: near.some((x) => !x.wire) ? 1 : 3 })}</p>`, buttons: near.map(({ o, wire }) => btn("force", tr("frostgrave.UI.OFuerzaElCombateP", { o: nm(o), p: wire ? tr("frostgrave.UI.ConElCable") : "" }), { t: o.id, foe: t.id, wire: wire ? 1 : "" }, "crossed-swords")) });
  }
}
/** Efectos de entrar en combate: invisibilidad, aturdimiento, escudo psíquico, ilusiones. */
export async function contact(t) {
  const foes = B.engaged(t);
  if (!foes.length) return;
  await up(t.actor, { "system.act.charged": true });
  for (const x of [t, ...foes]) {
    const drop = x.actor.effectsOf.filter((e) => (e.system.data.invisible && x.id === t.id) || e.system.data.halfShot).map((e) => e.id);
    if (drop.length) await delItems(x.actor, drop);
    if (x.id !== t.id && x.actor.system.state.stunned) await up(x.actor, { "system.state.stunned": false });
    if (x.actor.system.illusion && [t, ...foes].some((o) => o.id !== x.id && (o.actor.has("visionVerdadera") || (o.actor.fx("immune")?.system.data.immune ?? []).includes("belleza") && o.actor.effect("pClarividencia")))) await remove(x);
  }
}
CHAT.force = async (msg, { t, foe, wire }) => {
  const a = tokenIn(t), b = tokenIn(foe);
  if (!a || !b) return settle(msg);
  if (!a.actor.isOwner) return warn("Solo puede decidirlo quien lleva esa figura.");
  const p = B.posOf(b), q = B.posOf(a), cable = wire && a.actor.gear((i) => i.system.slug === "tGarfio" && i.usable)[0];
  if (wire && !cable) return warn("Ya ha usado el cable con garfio.");
  if (cable) await useOne(cable);
  await B.moveTo(a, G.toward(p, q, p.r + q.r + 0.02), { animate: true });
  await contact(a);
  await settle(msg, tr("frostgrave.UI.AFuerzaElCombate", { a: nm(a) }));
};
async function mines(t, pts) {
  for (const m of B.pieces().filter((p) => p.mine)) {
    if (m.members?.includes(t.actor.id)) continue;
    const c = G.lerp(m.poly[0], m.poly[Math.floor(m.poly.length / 2)], 0.5), A = B.posOf(t);
    if (!G.firstNear(pts, A.r, { ...c, r: 0 }, m.mine.near)) continue;
    await delDrawing(m.doc);
    await say({ g: t.actor.system.game, title: tr("frostgrave.UI.LaRunaExplota"), img: icon("bright-explosion"), body: `<p>${tr("frostgrave.UI.PLaHaHechoEstallar", { p: esc(nm(t)) })}</p>` });
    await blast(null, c, m.mine.rad, { name: tr("frostgrave.UI.RunaExplosiva"), img: icon("bright-explosion"), parts: [["Ataque", m.mine.b]], dmg: 0, magic: true });
    if (!tokenIn(t.id)) return;
  }
}
export async function leave(t) {
  const a = t.actor, band = game.actors.get(a.side), l = a.system.state.loot, g = a.system.game;
  if (l.length && band) {
    await up(band, { "system.secured": [...band.system.secured, ...l.map(({ kind, special, name }) => ({ kind, special: special ?? "", name }))] });
    if (g !== "sg") await M.score(band, { tesoro: l.length });
  }
  await up(a, { "system.state.left": true, "system.state.loot": [] });
  await say({ actor: a, title: tr("frostgrave.UI.TAbandonaLaMesa", { t: nm(t) }), img: icon("exit-door"), body: l.length && band ? `<p><b>${esc(band.name)}</b> ${tr("frostgrave.UI.AseguraP", { p: l.map((x) => esc(x.name)).join(" y ") })}</p>` : "" });
  await delToken(t);
  await M.checkEnd();
}
export async function fallAction(t) {
  const r = await ask(tr("frostgrave.UI.Caida"), `<label class="fg-num">${tr("frostgrave.UI.AlturaEnPulgadas")} <input type="number" name="h" min="0" max="40" step="0.5" value="${Math.max(0, B.elev(t)) || 3}"></label>`, { g: t.actor.system.game, buttons: [["ok", "Resolver"], ["no", "Cancelar"]] });
  if (r?.action !== "ok") return;
  const d = R.fallDamage(r.h, t.actor.has("volador") || !!t.actor.gear((i) => i.system.props.nofall).length), h = d ? await hurt(t, d, {}) : { lost: 0 };
  await say({ actor: t.actor, title: tr("frostgrave.UI.CaeH", { h: r.h }), img: icon("falling"), body: `<p class="fg-dmg">${d ? `${tr("frostgrave.UI.Pierde")} <b>${h.lost}</b> ${tr("frostgrave.UI.DeSalud2")}` : tr("frostgrave.UI.SinDano")}</p>` });
}
export async function swimCheck(t) {
  const a = t.actor, s = a.system;
  if (["anfibio", "acuatico", "volador", "etereo", "levita"].some((k) => a.has(k)) && !(s.game !== "sg" && a.has("levita") && a.type !== "creature")) return true;
  const mod = R.swimMod(s.game, { body: s.body, shield: s.shield, loot: s.loaded, robot: a.has("robot") });
  const r = await statRoll(a, "will", 5, { label: tr("frostgrave.UI.Nadar"), parts: [["Carga", mod]] });
  let h = null;
  if (!r.ok && !(s.game === "sg" && (a.has("robot") || a.prop("mask")))) h = await hurt(t, r.miss, {});
  await say({ actor: a, title: r.ok ? tr("frostgrave.UI.SigueAFlote") : tr("frostgrave.UI.SeHunde"), img: icon("drowning"), body: r.html + (r.ok ? "" : `<p class="fg-dmg">${tr("frostgrave.UI.SinAccionesEsteTurnoP", { p: h ? tr("frostgrave.UI.YPierdeLostDeSalud", { lost: h.lost }) : "" })}</p>`), rolls: r.rolls });
  return r.ok;
}
export async function fightHand(t) {
  const e = t.actor.fx("hand");
  if (!e || !(await M.may(t, "otra"))) return;
  await M.spend(t, "otra");
  const a = t.actor, g = a.system.game, fake = { actor: { system: { weapon: null }, has: () => false } }, A = meleeSide(t, fake), ra = await d20(g), rb = await d20(g);
  const r = R.fight({ game: g, crits: crits(g), a: { ...A, die: ra.fgDie, bonus: sum(A.parts) }, b: { die: rb.fgDie, bonus: 0, dmg: 0, armour: 10, member: false } });
  let body = line(nm(t), ra.fgDie, A.parts, r.a, r.winner !== "b" ? "win" : "lose") + line(tr("frostgrave.UI.ManoEsqueletica"), rb.fgDie, [], r.b, r.winner === "b" ? "win" : "lose");
  if (r.toB > 0) { await delItems(a, [e.id]); body += `<p>${tr("frostgrave.UI.LaManoSeDeshaceQuedaLibre")}</p>`; }
  if (r.toA > 0) { const h = await hurt(t, r.toA, { combat: true }); body += `<p class="fg-dmg">${tr("frostgrave.UI.PierdeLostDeSalud", { lost: h.lost })}</p>`; }
  await say({ actor: a, title: tr("frostgrave.UI.HuesosDeLaTierra"), img: e.img, body, rolls: [ra, rb] });
}

/* ───────── Tesoro y botín ───────── */
export const lootNear = (t) => B.loots().filter((l) => G.gap(B.posOf(t), B.posOf(l)) <= 0.25).sort((a, b) => B.gapOf(t, a) - B.gapOf(t, b));
const guarded = (t, l) => B.figures().some((o) => o.id !== t.id && B.hostile(t, o) && (G.gap(B.posOf(o), B.posOf(l)) <= 1 || B.gapOf(o, t) <= 1));
export async function lootAction(t) {
  const a = t.actor, s = a.system, l = lootNear(t)[0], g = s.game;
  if (!l) return warn("No hay ningún contador en contacto.");
  if (a.has("animal")) return warn("Los animales no pueden recoger tesoro.");
  if (s.illusion) return warn("Una ilusión no puede recoger tesoro.");
  if (guarded(t, l)) return warn("Hay un enemigo a 1″: no puede hacerlo.");
  const q = l.actor.system, max = a.fx("shrink") ? 2 : 1;
  if (!q.locked && s.state.loot.length >= max) return warn("Ya lleva un contador.");
  if (!(await M.may(t, "otra"))) return;
  if (q.locked) {
    const best = Math.max(0, ...a.gear((i) => i.system.props.unlock?.[q.kind]).map((i) => i.system.props.unlock[q.kind]));
    await M.spend(t, "otra");
    const r = await statRoll(a, "will", q.lockTN, { label: tr("frostgrave.UI.Desbloquear"), parts: [["Herramienta", best]] });
    await say({ actor: a, title: r.ok ? tr("frostgrave.UI.Desbloqueado") : tr("frostgrave.UI.SigueCerrado"), sub: l.name || l.actor.name, img: l.texture.src, body: r.html, rolls: r.rolls });
    if (!r.ok) return;
    await unlocked(l, a);
    if (q.kind === "fisico" && !s.state.loot.length) await take(t, l);
    return;
  }
  await M.spend(t, "otra");
  await take(t, l);
}
export async function unlocked(l, a, power = false) {
  await up(l.actor, { "system.locked": false });
  await M.score(game.actors.get(a.side), { desbloqueo: 1 });
  await M.event("recoger", { at: B.posOf(l), who: a });
  await encounterCheck(a.system.game);
}
export async function take(t, l) {
  const a = t.actor, q = l.actor.system, first = !B.flag(l).taken, g = a.system.game, at = B.posOf(l);
  await up(a, { "system.state.loot": [...a.system.state.loot, { kind: q.kind, name: l.actor.name, special: q.special, ...(B.flag(l).loot?.light ? { light: true } : {}) }] });
  await delToken(l);
  await delItems(a, a.effectsOf.filter((e) => e.system.data.invisible).map((e) => e.id));
  await say({ actor: a, title: `${nm(t)} recoge ${q.kind === "central" ? tr("frostgrave.UI.ElTesoroCentral") : q.kind === "datos" ? tr("frostgrave.UI.LosDatos") : tr("frostgrave.UI.ElTesoro")}`, img: tokenArt("loot", q.kind) });
  if (first && g !== "sg") { await M.patch({ taken: (M.get().taken ?? 0) + 1 }); await M.event("recoger", { at, who: a, token: t }); await encounterCheck(g); }
}
export const dropToken = (p, x) => { const d = lootData(x.kind), k = B.ppi(), s = canvas.dimensions.size; return { ...d.prototypeToken, name: x.name, x: Math.round(p.x * k - 0.4 * s), y: Math.round(p.y * k - 0.4 * s), delta: {}, flags: { [ID]: { taken: true, loot: x } } }; };
export async function dropAll(t, p = null) {
  const a = t.actor, l = a.system.state.loot ?? [];
  if (!l.length) return [];
  p ??= B.posOf(t);
  await up(a, { "system.state.loot": [] });
  return M.placeLoot(l.map((x, i) => ({ ...x, taken: true, x: p.x + i * 0.5, y: p.y })));
}
export async function dropAction(t) {
  if (!t.actor.system.state.loot.length) return;
  if (!(await M.may(t, "sustituye"))) return;
  await M.spend(t, "sustituye");
  const p = B.posOf(t);
  await dropAll(t, G.polar(p, Math.random() * 360, p.r + 0.6));
}
/** Encuentros aleatorios al recoger (Frostgrave) o desbloquear (Stargrave) por primera vez. */
export async function encounterCheck(g) {
  if (!setting("encounters") || !M.on() || M.scenario()?.noEncounters) return;
  const r = await d20(g), min = g === "fg1" ? 16 : 10;
  await say({ g, title: tr("frostgrave.UI.EncuentroAleatorio"), img: icon("paw-print"), body: `${face(r.fgDie)}<p>${r.fgDie >= min ? tr("frostgrave.UI.AlgoSeAcerca") : tr("frostgrave.UI.TodoTranquiloHaceFaltaMin", { min })}</p>`, rolls: [r] });
  if (r.fgDie >= min) await encounter(g);
}
export async function encounter(g, at = null) {
  const T = encounterTable(g), r1 = await d20(g), r2 = g === "sg" ? null : await d20(g);
  const lvl = r1.fgDie >= 19 ? 2 : r1.fgDie >= 13 ? 1 : 0, row = g === "sg" ? T[r1.fgDie - 1] : T[lvl][r2.fgDie - 1];
  await say({ g, title: tr("frostgrave.UI.EncuentroAleatorio2"), sub: g === "sg" ? "" : tr("frostgrave.UI.NivelP", { p: lvl + 1 }), img: icon("paw-print"), body: `${face(r1.fgDie)}${r2 ? face(r2.fgDie) : ""}<p><b>${row.map(([k, n]) => `${esc(CREATURE(g, k).name)}${n > 1 ? ` ×${n}` : ""}`).join(", ")}</b></p>`, rolls: [r1, r2].filter(Boolean) });
  for (const [k, n] of row) await summon(g, k, n, at ?? edgePoint(g));
}
/** Punto de entrada: centro de un borde al azar (Frostgrave) o punto al azar del borde (Stargrave). */
export function edgePoint(g) {
  const T = B.table(), c = B.center(), side = Math.floor(Math.random() * 4), f = g === "sg" ? Math.random() : 0.5;
  const x = T.x0 + 1 + (T.x1 - T.x0 - 2) * f, y = T.y0 + 1 + (T.y1 - T.y0 - 2) * f;
  return [{ x, y: T.y0 + 0.6 }, { x: T.x1 - 0.6, y }, { x, y: T.y1 - 0.6 }, { x: T.x0 + 0.6, y }][side];
}
/** Coloca criaturas junto a un punto, sin solaparse. */
export async function summon(g, slug, n, p, { control = "", summoner = "", hp = 0 } = {}) {
  return M.remote("summon", { g, slug, n, p, control, summoner, hp });
}
export const freeSpot = (p, r, taken = []) => {
  const others = [...B.figures().map(B.posOf), ...taken];
  for (let d = 0; d < 8; d += 0.35) for (let i = 0; i < Math.max(1, d * 8); i++) { const q = B.clampTable(G.polar(p, (i / Math.max(1, d * 8)) * 360, d), r); if (!others.some((o) => G.dist(q, o) < r + o.r + 0.02) && !B.pieces().some((s) => s.solid && G.inShape(q, s))) return q; }
  return B.clampTable(p, r);
};
export { traitName, creatureData };
