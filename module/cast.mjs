/** Hechizos, poderes, pociones y objetos con efecto. */
import { ID, GAMES, STAT, icon, esc, sign, POWER, CAT, CREATURE, SOLDIER, soldierData, creatureData, treasureData, TREASURES, spellDoc, traitItem, gearData, catText } from "./config.mjs";
import * as R from "./rules.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import * as A from "./actions.mjs";
import * as M from "./match.mjs";
import { ask, confirm, pick, number, say, d20, line, face, btn, warn, setting, CHAT, settle } from "./ui.mjs";
import { up, addItems, delItems, delToken, delDrawing, askOwner } from "./socket.mjs";
import { isActive, useActive } from "./special.mjs";
import { t as tr } from "./i18n.mjs";

const nm = (t) => t.name || t.actor.name;
const tk = (id) => canvas.scene.tokens.get(id) ?? null;

/* ───────── Efectos continuados ───────── */
export function effectItem(g, key, { name, img, mods = {}, data = {}, end = "", until = "", tn = 0, source = "", power = "", cats = "", desc = "" }) {
  return { name, type: "effect", img: img ?? icon("sparkles"), system: { game: g, key, mods, data, end, until, tn, source, power, cats, desc, charge: data.absorb ?? data.absorbShot ?? data.absorbElem ?? 0 } };
}
export async function giveEffect(a, item, stack = 1) {
  const same = a.effectsOf.filter((e) => e.system.key === item.system.key);
  if (same.length >= stack) { if (stack > 1) return false; await delItems(a, same.map((e) => e.id)); }
  await addItems(a, [item]);
  return true;
}
/** Tiradas de Voluntad pendientes y caducidad de efectos: when = inicioActivacion, finActivacion, inicioTurno, finTurno. */
export async function checkEffects(t, when) {
  const a = t.actor;
  if (!a) return;
  const gone = a.effectsOf.filter((e) => e.system.until === when || (when === "inicioActivacion" && e.system.until === "activacion"));
  if (gone.length) await delItems(a, gone.map((e) => e.id));
  for (const e of a.effectsOf.filter((x) => x.system.end === when && x.system.tn)) {
    const r = await A.statRoll(a, "will", e.system.tn, { label: e.name, quiet: !a.side });
    await say({ actor: a, title: r.ok ? tr("frostgrave.UI.SeLibraDeName", { name: e.name }) : tr("frostgrave.UI.NameContinua", { name: e.name }), img: e.img, body: r.html, rolls: r.rolls });
    if (r.ok) { await delItems(a, [e.id]); if (e.system.data.control) await up(a, { "system.control": "" }); }
  }
  const inv = when === "inicioActivacion" && a.fx("invuln");
  if (inv) { const r = await d20(a.system.game); await say({ actor: a, title: inv.name, img: inv.img, body: `${face(r.fgDie)}<p>${r.fgDie >= 17 ? tr("frostgrave.UI.ElEfectoTermina") : tr("frostgrave.UI.SigueSiendoInvulnerable")}</p>`, rolls: [r] }); if (r.fgDie >= 17) await delItems(a, [inv.id]); }
}

/* ───────── Coste y bonificaciones ───────── */
export function castParts(a, p, { out = false } = {}) {
  const s = a.system, q = p.system, g = s.game, parts = [], m = M.get(), t = B.tokenOf(a), band = a.band;
  if (g !== "sg" && s.role === "segundo") parts.push(["Aprendiz", -2]);
  if (g === "sg" && q.interference && s.body && !(a.prop("noInterf")?.system.props.noInterf === s.body)) parts.push([tr("frostgrave.UI.InterferenciaDeArmadura"), -{ ligera: 1, pesada: 2, combate: 4 }[s.body]]);
  parts.push([tr("frostgrave.UI.EfectosYLesiones"), s.extra.cast + (t && canvas.ready ? A.zoneMods(t).cast : 0)]);
  if (!out) parts.push(["Herido", s.wounded ? -2 : 0], [tr("frostgrave.UI.Maldicion"), s.extra.rolls]);
  for (const w of m.words ?? []) if (w.slug === q.slug && !out) parts.push([w.v > 0 ? tr("frostgrave.UI.PalabraDePoder") : tr("frostgrave.UI.PalabraDebilitadora"), w.v]);
  for (const i of a.gear((x) => x.system.props.castSpell)) if (i.system.props.spell === q.slug) parts.push([i.name, i.system.props.castSpell]);
  if (g === "sg") for (const i of a.gear((x) => x.system.props.power?.[q.slug])) parts.push([i.name, i.system.props.power[q.slug]]);
  const nx = a.fx("castNext");
  if (nx && !out) parts.push([nx.name, nx.system.data.castNext]);
  if (band) {
    const base = CAT[g].bases.find((b) => b.slug === band.system.base)?.fx.cast?.[q.slug];
    if (base) parts.push(["Base", base]);
    for (const u of band.system.upgrades) { const f = CAT[g].upgrades.find((x) => x.slug === u); const v = (f?.fx.cast?.[q.slug] ?? 0) + (out ? f?.fx.castOut?.[q.slug] ?? 0 : 0); if (v) parts.push([f.name, v]); }
  }
  if (q.slug === "paseoPlanar" && !out && q.lastTurn && q.lastTurn >= (m.turn ?? 0) - 1) parts.push([tr("frostgrave.UI.TurnosSeguidos"), -Math.min(15, 5 * q.streak)]);
  return parts.filter(([, v]) => v);
}
const total = (p) => p.reduce((n, [, v]) => n + v, 0);

/* ───────── Selección de blancos ───────── */
const WHO = {
  self: () => false, any: () => true,
  ally: (t, o) => o.actor.side === t.actor.side, enemy: (t, o) => B.hostile(t, o), troop: (t, o) => o.actor.side === t.actor.side && o.actor.type !== "caster" && !o.actor.has("demonio"), soldier: (t, o) => o.actor.type === "soldier", caster: (t, o) => o.actor.type === "caster",
  robot: (t, o) => o.actor.has("robot") && o.actor.side === t.actor.side,
};
function candidates(t, auto, cats, touch) {
  const a = t.actor, g = a.system.game, range = auto.r ?? auto.shoot?.r ?? auto.tk?.r ?? (touch ? (auto.fling ? 1 : 1) : 24);
  const eyes = [B.posOf(t), ...B.pieces().filter((p) => p.key === "ojo" && p.caster === a.id).map((p) => ({ ...G.lerp(p.poly[0], p.poly[Math.floor(p.poly.length / 2)], 0.5), r: 0 })), ...B.figures().filter((o) => g === "sg" && o.actor.system.kind === "dron" && B.flag(o).summonerActor === a.id).map(B.posOf)];
  const okWho = auto.ctrl ? (o) => (auto.ctrl === "mente" ? o.actor.type !== "caster" && !o.actor.has("cerrojo") : o.actor.has(auto.ctrl)) && !(auto.ctrl === "robot" && o.actor.has("inmuneControl")) && o.actor.side !== a.side : auto.purge ? (o) => o.actor.has(auto.purge.trait) : (WHO[auto.who ?? "any"] ?? WHO.any).bind(null, t);
  return B.figures().map((o) => {
    const self = o.id === t.id;
    if (self ? auto.shoot || auto.area || auto.ctrl || auto.push || auto.who === "ally" && false : false) return null;
    const v = eyes.map((e, i) => B.sight(e, o, { shooter: i ? null : t, game: g, limit: B.sightLimit() })).sort((x, y) => y.clear - x.clear || x.dist - y.dist)[0];
    const why = !self && !v.clear && !touch ? tr("frostgrave.UI.SinLineaDeVision2") : v.dist > range + 0.01 ? tr("frostgrave.UI.FueraDeAlcance2") : !self && A.blockedTarget(t, o) && B.hostile(t, o) ? A.blockedTarget(t, o) : auto.open && v.hid ? tr("frostgrave.UI.TapadoEnPartePorOtraFigura") : !okWho(o) && !(self && !auto.who) ? tr("frostgrave.UI.NoEsUnBlancoValido") : (auto.not ?? []).some((k) => o.actor.has(k)) ? "inmune" : (o.actor.fx("immune")?.system.data.immune ?? []).includes(auto.slug) || o.actor.gear((i) => (i.system.props.immune ?? []).includes(auto.slug)).length || (auto.slug === "sugestion" && o.actor.has("cerrojo")) ? "inmune" : null;
    return { t: o, s: v, why, self };
  }).filter(Boolean);
}
async function choose(t, auto, cats, title) {
  const touch = !/[LE]/.test(cats), list = candidates(t, auto, cats, touch), ok = list.filter((x) => !x.why).sort((x, y) => x.s.dist - y.s.dist);
  const set = [...game.user.targets].map((u) => list.find((x) => x.t.id === u.id)).filter(Boolean);
  if (set.length === 1) { if (!set[0].why) return set[0]; warn(`${nm(set[0].t)}: ${set[0].why}.`); }
  if (!ok.length) return warn("No hay ningún blanco válido.");
  return pick(title, ok.map((x) => ({ value: x, label: `${nm(x.t)}${x.self ? " (uno mismo)" : ""}`, img: x.t.texture.src, hint: tr("frostgrave.UI.PVoluntadWillSaludValueMax", { p: x.s.dist.toFixed(1), will: sign(x.t.actor.system.eff.will), value: x.t.actor.system.health.value, max: x.t.actor.system.health.max, p2: B.hostile(t, x.t) ? "" : x.self ? "" : " · aliado" }) })), { g: t.actor.system.game });
}

/* ───────── Lanzar ───────── */
const needsTarget = (u) => !!(u.shoot || u.resist || u.eff || u.heal || u.ctrl || u.enchant || u.breakWeapon || u.push || u.blink || (u.move && u.who !== "self") || u.fast || u.emp || u.fling || u.area?.at === "target" || (u.purge && !u.purge.all) || u.forget) && u.who !== "self";
/** Automatismo de un hechizo. Los que solo son personales no preguntan por el blanco. */
const autoOf = (P) => ({ ...P.auto, slug: P.slug, ...(P.auto.eff && !P.auto.who && !/[LTE]/.test(P.cats) ? { who: "self" } : {}) });
/** Lanza un hechizo o activa un poder conocido. via = objeto que lo permite: {name, bonus, noEffort, one}. Devuelve true si llega a intentarlo. */
export async function castPower(t, p, { freeAct = false, via = null } = {}) {
  const a = t.actor, s = a.system, g = s.game, q = p.system, P = POWER(g, q.slug), u = autoOf(P), L = GAMES[g];
  const inside = B.engaged(t).length > 0;
  if (!/[LTPE]/.test(q.cats)) return warn(`${p.name} se usa fuera de la partida: hazlo desde la hoja de ${L.band.toLowerCase()}.`);
  if (g !== "sg" && inside) return warn("No puede lanzar hechizos trabado en combate.");
  if (a.gear((i) => i.system.props.noCast).length) return warn("Quien lleva el estandarte no puede lanzar hechizos.");
  if (a.fx("blind") && q.cats.includes("L")) return warn("Cegado: no puede lanzar hechizos de línea de visión.");
  if (q.forgotten) return warn("Ha olvidado ese hechizo hasta el final de la partida.");
  if (u.leaderOnly && s.role !== "lider") return warn(`Solo puede usarlo el ${L.leader.toLowerCase()}.`);
  if (u.shoot?.melee && !inside) return warn("Arma oculta solo puede usarse en combate.");
  if (q.slug === "placas" && s.body === "combate") return warn("Incompatible con la armadura de combate.");
  if (q.slug === "hojaVacio" && !a.gear((i) => i.system.base === "armaMano").length && !s.integrated.includes("armaMano")) return warn("Necesita un arma de mano.");
  if (u.store && M.on() && s.act.left < 2) return warn("Exige tener dos acciones.");
  if (u.store && s.state.banked) return warn("Ya tiene una acción guardada.");
  if (u.timewalk && g === "fg1" && s.state.banked) return warn("No puede con Almacenar el Tiempo activo.");
  const strainItem = g === "sg" && a.gear((i) => (i.usable || i.system.props.always) && i.system.props.strain?.[q.slug] !== undefined && i.system.props.strain[q.slug] < q.strain)[0];
  if (g === "sg" && q.strain >= s.health.value && !strainItem) return warn("La tensión lo dejaría sin Salud.");
  if (!freeAct && !(await M.may(t, "otra", { power: true }))) return;

  const parts = [...castParts(a, p), ...(via ? [[via.name, via.bonus]] : [])], glove = a.prop("castPre"), wand = a.gear((i) => i.usable && i.system.props.castTwo)[0], auto = g === "sg" && a.gear((i) => i.usable && i.system.props.autoPower === q.slug)[0];
  const pre = await ask(`${L.cast}: ${p.name}`, `<p>${esc(q.desc)}</p><p class="fg-need">${L.cn} <b>${q.cn}</b>${total(parts) ? ` ${tr("frostgrave.UI.Modificador")} <b>${sign(total(parts))}</b>` : ""}${g === "sg" ? ` ${tr("frostgrave.UI.Tension")} <b>${q.strain}</b>` : ""} · ${catText(q.cats)}</p>
    ${parts.length ? `<p><small>${parts.map(([l, v]) => `${esc(l)} ${sign(v)}`).join(" · ")}</small></p>` : ""}
    <div class="fg-fields">${glove ? `<label class="chk"><input type="checkbox" name="glove"> ${esc(glove.name)}: +5</label>` : ""}${wand ? `<label class="chk"><input type="checkbox" name="wand"> ${tr("frostgrave.UI.NameDosDados", { name: esc(wand.name) })}</label>` : ""}${auto ? `<label class="chk"><input type="checkbox" name="auto"> ${tr("frostgrave.UI.NameActivacionAutomatica", { name: esc(auto.name) })}</label>` : ""}
    ${strainItem ? `<label class="chk"><input type="checkbox" name="strain" checked> ${tr("frostgrave.UI.NameTensionSlug", { name: esc(strainItem.name), slug: strainItem.system.props.strain[q.slug] })}</label>` : ""}
    ${g === "sg" && !u.noPowerMove && !inside && !a.fx("pinned") ? `<label>${tr("frostgrave.UI.MovimientoDePoder3")} <select name="pm"><option value="">${tr("frostgrave.UI.No")}</option><option value="antes">${tr("frostgrave.UI.Antes2")}</option><option value="despues">${tr("frostgrave.UI.Despues2")}</option></select></label>` : ""}</div>`, { g, buttons: [["ok", L.cast, "fa-wand-sparkles"], ["no", "Cancelar"]] });
  if (pre?.action !== "ok") return;
  const strain = pre.strain ? strainItem.system.props.strain[q.slug] : q.strain;
  if (g === "sg" && strain >= s.health.value) return warn("La tensión lo dejaría sin Salud.");
  if (pre.pm === "antes") await powerMove(t);
  if (!tk(t.id)) return;
  let target = null;
  if (needsTarget(u)) { target = u.shoot?.melee ? await pickIn(t) : await choose(t, u, q.cats, tr("frostgrave.UI.NameEligeElBlanco", { name: p.name })); if (!target) return; if (target.t.id !== t.id && B.hostile(t, target.t) && !(await A.passWard(t, target.t, "belleza"))) return; }
  const extra = await prepare(t, u, target);
  if (extra === false) return;
  if (!freeAct) await M.spend(t, "otra", { spells: s.act.spells + 1 });
  if (u.self) await A.hurt(t, u.self, { raw: true });
  const times = a.fx("doubleCast") ? 2 : 1;
  for (let k = 0; k < times && tk(t.id); k++) {
    if (k) { target = needsTarget(u) ? await choose(t, u, q.cats, `${p.name}: segundo intento`) : null; if (needsTarget(u) && !target) break; }
    await attempt(t, p, u, { parts, pre, target, extra, strain, glove, wand, autoItem: pre.auto ? auto : null, strainItem: pre.strain ? strainItem : null, via });
  }
  const once = a.effectsOf.filter((e) => e.system.data.doubleCast || e.system.data.castNext);
  if (once.length) await delItems(a, once.map((e) => e.id));
  if (pre.pm === "despues" && tk(t.id) && !B.engaged(t).length) await powerMove(t);
  return true;
}
const pickIn = async (t) => { const l = B.melee(t).filter((o) => o.id !== t.id); return pick(tr("frostgrave.UI.ArmaOcultaBlanco"), l.map((o) => ({ value: { t: o, s: B.sight(B.posOf(t), o, { shooter: t }) }, label: nm(o), img: o.texture.src })), { g: "sg" }); };
async function powerMove(t) {
  const ward = await B.pathTool(t, { budget: 3, title: tr("frostgrave.UI.MovimientoDePoder") });
  if (ward) await A.finishMove(t, ward);
}
/** Datos que el lanzador debe declarar antes de tirar. */
async function prepare(t, u, target) {
  const g = t.actor.system.game, own = t.actor;
  if (u.place) {
    const P = u.place;
    if (P.shape === "line") return (await B.lineTool(t, { l: P.l, w: P.w, range: P.r ?? 24, title: tr("frostgrave.UI.ColocaLaPieza") })) ?? false;
    const p = await B.pointTool(t, { range: P.r ?? 24, rad: P.rad, los: P.r !== 1, title: tr("frostgrave.UI.EligeElPunto") });
    return p ? { poly: B.circlePoly(p, P.rad), at: p } : false;
  }
  if (u.area?.at === "point" || u.tear) return (await B.pointTool(t, { range: u.area?.r ?? 24, rad: u.area?.rad ?? u.tear, los: g !== "fg2" || !!u.tear, title: tr("frostgrave.UI.EligeElPunto") })) ?? false;
  if (u.global?.word) {
    const own2 = own.powers.map((x) => x.system.slug), list = [...CAT[g].powers].filter((x) => /[LTPE]/.test(x.cats)).sort((a, b) => own2.includes(b.slug) - own2.includes(a.slug) || a.name.localeCompare(b.name));
    return (await pick(tr("frostgrave.UI.AQueHechizoAfecta"), list.map((x) => ({ value: x.slug, label: x.name, hint: own2.includes(x.slug) ? tr("frostgrave.UI.LoConoce") : "" })), { g })) ?? false;
  }
  if (u.forget) return (await pick(tr("frostgrave.UI.QueHechizoOlvida"), target.t.actor.powers.map((x) => ({ value: x.id, label: x.name })), { g })) ?? false;
  if (u.breakWeapon) { const l = target.t.actor.gear((i) => i.system.kind === "arma" && !(g === "sg" ? i.system.props.indestructible : i.system.weapon.magic || i.system.magic)); return l.length ? (await pick(tr("frostgrave.UI.QueArma"), l.map((i) => ({ value: i.uuid, label: i.name, img: i.img })), { g })) ?? false : (warn("No lleva armas que pueda destruir."), false); }
  if (u.enchant) { const a = target.t.actor, l = [...a.gear((i) => i.system.weapon.melee).map((i) => ({ value: "enchantMelee", label: i.name, img: i.img, hint: tr("frostgrave.UI.N1CombateArmaMagica") })), ...a.gear((i) => i.system.weapon.bow).flatMap((i) => [{ value: "enchantBow", label: i.name, img: i.img, hint: "+1 Disparo" }, { value: "enchantAmmo", label: tr("frostgrave.UI.ProyectilDeName", { name: i.name }), img: icon("arrow-flights"), hint: tr("frostgrave.UI.N1DisparoYMagicoEnEl") }])]; return l.length ? (await pick(tr("frostgrave.UI.QueArma"), l, { g })) ?? false : (warn("No lleva armas."), false); }
  if (u.choose === "trait") return (await pick(tr("frostgrave.UI.EligeUnRasgo"), u.list.map((k) => ({ value: k, label: CAT[g].traits[k][0], hint: CAT[g].traits[k][1] })), { g })) ?? false;
  if (u.choose === "stat") return (await pick(tr("frostgrave.UI.EligeUnaMejora"), u.list.map(([k, v]) => ({ value: [k, v], label: `${sign(v)} ${STAT[k][1]}` })), { g })) ?? false;
  if (u.swap) {
    const c = candidates(t, { who: "any" }, "L").filter((x) => !x.why), a = await pick(tr("frostgrave.UI.PrimeraFigura"), c.map((x) => ({ value: x.t, label: nm(x.t), img: x.t.texture.src })), { g });
    if (!a) return false;
    const b = await pick(tr("frostgrave.UI.SegundaFiguraASwap", { swap: u.swap }), c.filter((x) => x.t.id !== a.id && B.gapOf(x.t, a) <= u.swap).map((x) => ({ value: x.t, label: nm(x.t), img: x.t.texture.src, hint: `${B.gapOf(x.t, a).toFixed(1)}″` })), { g });
    return b ? [a, b] : false;
  }
  if (u.cancel) return (await pickOngoing(g, u.cancel === "L")) ?? false;
  if (u.unlock) { const l = B.loots().filter((x) => x.actor.system.kind === u.unlock && x.actor.system.locked && B.seesPoint(t, B.posOf(x)) && G.gap(B.posOf(t), B.posOf(x)) <= 24); return l.length ? (await pick(tr("frostgrave.UI.QueContador"), l.map((x) => ({ value: x.id, label: x.actor.name, img: x.texture.src, hint: `${G.gap(B.posOf(t), B.posOf(x)).toFixed(1)}″` })), { g })) ?? false : (warn("No hay ningún contador cerrado a la vista."), false); }
  if (u.tk) {
    const l = B.loots().filter((x) => G.gap(B.posOf(t), B.posOf(x)) <= u.tk.r && B.seesPoint(t, B.posOf(x)) && !x.actor.system.special && !x.actor.system.stuck && (u.tk.kind ? x.actor.system.kind === u.tk.kind && !x.actor.system.locked : g !== "fg2" || x.actor.system.kind !== "central" || B.flag(x).taken)).map((x) => ({ value: { loot: x.id }, label: x.actor.name, img: x.texture.src, hint: `${G.gap(B.posOf(t), B.posOf(x)).toFixed(1)}″` }));
    if (u.tk.kind) for (const o of B.figures().filter((x) => x.actor.system.state.loot.some((y) => y.kind === "datos") && B.gapOf(t, x) <= u.tk.r && B.sees(t, x))) l.push({ value: { holder: o.id }, label: `${nm(o)} (lo lleva)`, img: o.texture.src });
    return l.length ? (await pick(tr("frostgrave.UI.QueContador"), l, { g })) ?? false : (warn("No hay ningún contador válido."), false);
  }
  if (u.passData) { const F = B.figures().filter((o) => o.actor.side === own.side && (o.id === t.id || B.sees(t, o))), from = await pick(tr("frostgrave.UI.QuienLlevaLosDatos"), F.filter((o) => o.actor.system.state.loot.some((l) => l.kind === "datos")).map((o) => ({ value: o, label: nm(o), img: o.texture.src })), { g }); if (!from) return warn("Nadie lleva datos a la vista."), false; const to = await pick(tr("frostgrave.UI.AQuien"), F.filter((o) => o.id !== from.id && !o.actor.system.state.loot.length && !o.actor.has("animal") && B.gapOf(o, from) <= 8).map((o) => ({ value: o, label: nm(o), img: o.texture.src })), { g }); return to ? [from, to] : false; }
  if (u.remote) { const r = await pick(tr("frostgrave.UI.QueRobotDispara"), B.figures().filter((o) => o.actor.side === own.side && o.actor.has("robot") && B.sees(t, o)).map((o) => ({ value: o, label: nm(o), img: o.texture.src })), { g }); if (!r) return warn("No hay ningún robot propio a la vista."), false; const x = await A.pickTarget(r, { range: u.remote.r }); return x ? [r, x.t] : false; }
  if (u.puppet) { const l = own.band?.members.filter((m) => m.system.state.out && m.type === "soldier" && !m.has("robot") && !m.system.state.puppet && !m.system.temp) ?? []; return l.length ? (await pick(tr("frostgrave.UI.QuienVuelve"), l.map((m) => ({ value: m.id, label: m.name, img: m.img })), { g })) ?? false : (warn("No hay nadie a quien levantar."), false); }
  if (u.illusion) return (await pick(tr("frostgrave.UI.QueSoldadoIlusorio"), CAT[g].soldiers.filter((x) => g !== "fg2" || x.slug !== "boticario").map((x) => ({ value: x.slug, label: x.name, img: icon(x.img) })), { g })) ?? false;
  if (u.lock) { const ps = [t, ...(M.get().group?.length ? B.figures().filter((o) => o.id !== t.id && M.get().group.includes(o.id) && B.gapOf(o, t) <= 1) : [])].flatMap((o) => o.actor.guns.filter((i) => i.system.weapon.grenade).map((i) => ({ value: [o, i], label: `${nm(o)}: ${i.name}`, img: i.img }))); return ps.length ? (await pick(tr("frostgrave.UI.QuienLanza"), ps, { g })) ?? false : (warn("No hay granadas a mano."), false); }
  if (u.crumble) return (await pick(tr("frostgrave.UI.QueSeDerrumba"), [...B.pieces().filter((x) => (x.block || x.height || x.key === "ojo") && B.seesPoint(t, G.lerp(x.poly[0], x.poly[Math.floor(x.poly.length / 2)], 0.5))).slice(0, 14).map((x) => ({ value: { piece: x.doc.id }, label: { muro: tr("frostgrave.UI.MuroMagico"), ojo: tr("frostgrave.UI.OjoDeMago") }[x.key] ?? tr("frostgrave.UI.Estructura"), hint: `${G.shapeDist(B.posOf(t), x).toFixed(1)}″` })), ...B.figures().filter((o) => B.elev(o) > 0 && B.sees(t, o)).map((o) => ({ value: { fig: o.id }, label: tr("frostgrave.UI.ElSueloBajoO", { o: nm(o) }), img: o.texture.src, hint: tr("frostgrave.UI.ODeAltura", { o: B.elev(o) }) })), { value: { free: true }, label: tr("frostgrave.UI.OtraParteDeLaMesa"), hint: tr("frostgrave.UI.MarcaElHuecoAMano") }], { g })) ?? false;
  return true;
}
async function pickOngoing(g, onlyLos) {
  const l = [];
  for (const o of B.figures()) for (const e of o.actor.effectsOf) if (e.system.power && (!onlyLos || e.system.cats.includes("L"))) l.push({ value: { fig: o.id, id: e.id }, label: `${e.name} · ${nm(o)}`, img: e.img });
  for (const p of B.pieces()) if (p.power && (!onlyLos || p.cats?.includes("L"))) l.push({ value: { piece: p.doc.id }, label: POWER(g, p.power)?.name ?? p.key, hint: tr("frostgrave.UI.EnLaMesa") });
  (M.get().words ?? []).forEach((w, i) => { if (!onlyLos) l.push({ value: { word: i }, label: tr("frostgrave.UI.PalabraSobreName", { name: POWER(g, w.slug)?.name }), hint: sign(w.v) }); });
  if ((M.get().storm ?? 0) > 0 && !onlyLos) l.push({ value: { storm: true }, label: tr("frostgrave.UI.ConjurarTormentaUnLanzamiento"), hint: `−${M.get().storm}` });
  return l.length ? pick(tr("frostgrave.UI.QueEfectoCancelas"), l, { g }) : warn("No hay efectos que cancelar.");
}
/** Hechizos propios que su lanzador puede cancelar según su texto: cost = acción, gratis o entre turnos. */
const FREE = { fg1: { runaExplosiva: "turno" }, fg2: { controlarAnimal: "accion", controlarConstructo: "accion", atarDemonio: "accion", controlarNoMuerto: "accion", controlMental: "turno", ojoMago: "turno", circuloProteccion: "turno", runaExplosiva: "turno", puente: "gratis" }, sg: { controlAnimal: "gratis", controlRobot: "gratis" } };
export function ownOngoing(t) {
  const a = t.actor, g = a.system.game, F = FREE[g], l = [];
  if (a.type !== "caster") return l;
  for (const o of B.figures()) for (const e of o.actor.effectsOf) if (F[e.system.key] && e.system.data.control && e.system.source === a.id) l.push({ v: { fig: o.id, id: e.id }, label: `${e.name} · ${nm(o)}`, img: e.img, cost: F[e.system.key] });
  for (const p of B.pieces()) if (F[p.power] && p.caster === a.id) l.push({ v: { piece: p.doc.id }, label: POWER(g, p.power)?.name ?? p.key, cost: F[p.power] });
  return l;
}
export async function releaseOwn(t) {
  const m = M.get(), late = !M.on() || m.phase < 0, x = await pick(tr("frostgrave.UI.QueHechizoPropioCancelas"), ownOngoing(t).map((o) => ({ value: o, label: o.label, img: o.img, hint: { accion: tr("frostgrave.UI.GastaUnaAccion"), gratis: "Gratis", turno: late ? tr("frostgrave.UI.GratisEntreTurnos") : tr("frostgrave.UI.SoloAlFinalDelTurnoAntes") }[o.cost], disabled: o.cost === "turno" && !late })), { g: t.actor.system.game });
  if (!x || (x.cost === "accion" && !(await M.may(t, "otra")))) return;
  if (x.cost === "accion") await M.spend(t, "otra");
  await cancelOngoing(x.v);
  await say({ actor: t.actor, title: tr("frostgrave.UI.HechizoCancelado"), body: `<p>${esc(x.label)}</p>` });
}
async function cancelOngoing(v) {
  if (v.fig) { const o = tk(v.fig), e = o?.actor.items.get(v.id); if (!e) return; if (e.system.data.control) await up(o.actor, { "system.control": "" }); return delItems(o.actor, [e.id]); }
  if (v.piece) { const d = canvas.scene.drawings.get(v.piece); return d && delDrawing(d); }
  if (v.word !== undefined) return M.patch({ words: M.get().words.filter((_, i) => i !== v.word) });
  if (v.storm) return M.patch({ storm: M.get().storm - 1 });
}

/** Tirada, potenciación o esfuerzo y resolución. */
async function attempt(t, p, u, c) {
  const a = t.actor, s = a.system, g = s.game, q = p.system, L = GAMES[g], parts = [...c.parts];
  if (c.pre.glove) { parts.push([c.glove.name, 5]); await A.useOne(c.glove); }
  if (c.autoItem) { await A.useOne(c.autoItem); await say({ actor: a, title: tr("frostgrave.UI.NameSeActivaSinTirar", { name: p.name }), img: p.img, body: `<p>${esc(c.autoItem.name)}</p>` }); return resolve(t, u, { ...c, name: p.name, img: p.img, value: 14, over: 0, cats: q.cats, power: q.slug, item: p }); }
  let r = await d20(g), rolls = [r], die = r.fgDie;
  if (c.pre.wand) { const r2 = await d20(g); rolls.push(r2); die = Math.max(r.fgDie, r2.fgDie); await A.useOne(c.wand); }
  let raw = R.cast({ game: g, die, bonus: total(parts), cn: q.cn }), emp = 0, scroll = null;
  const wild = u.demon && die === 1;
  const post = async () => {
    const pool = g === "sg" ? 0 : a.gear((i) => i.system.props.pool && i.system.uses.value > 0).reduce((n, i) => n + i.system.uses.value, 0);
    const hp = a.system.health.value, max = wild || c.via?.noEffort ? 0 : Math.min(R.maxEmpower({ game: g, raw: raw.raw, health: hp + pool, strain: c.strain, free: u.demon }), g === "sg" ? 99 : hp + pool);
    const fail = raw.raw < q.cn, scrolls = a.gear((i) => i.system.kind === "pergamino" && i.system.props.spell === q.slug), pp = a.gear((i) => i.usable && i.system.props.powerPost?.[q.slug])[0], stone = a.prop("reroll"), fort = s.state.fortune;
    const useful = u.resist === "cast" || u.demon || u.tear || u.purge;
    if (!(fail && (max >= q.cn - raw.raw || scrolls.length || pp || stone)) && !(useful && max > 0 && !fail)) return null;
    const need = Math.max(0, q.cn - raw.raw);
    return ask(fail ? tr("frostgrave.UI.NameNoLlega", { name: p.name }) : tr("frostgrave.UI.NamePotenciar", { name: p.name }), `${line(a.name, die, parts, raw.raw, fail ? "lose" : "win")}<p>${L.cn} <b>${q.cn}</b>. ${fail ? `${tr("frostgrave.UI.Faltan")} <b>${need}</b>.` : tr("frostgrave.UI.Exito2")} ${pool ? tr("frostgrave.UI.ReservaDeObjetosPool", { pool }) : ""}</p>
      ${max ? `<label class="fg-num">${g === "sg" ? "Esfuerzo" : "Potenciar"} <input type="range" name="n" min="0" max="${max}" value="${fail && need <= max ? need : 0}" oninput="this.nextElementSibling.value='+'+this.value"><output>+${fail && need <= max ? need : 0}</output></label>` : ""}`,
      { g, buttons: [["ok", max ? "Aplicar" : "Aceptar"], ...(scrolls.length && fail ? [["scroll", tr("frostgrave.UI.GastarElPergamino"), "fa-scroll"]] : []), ...(pp ? [["post", `${pp.name}: ${sign(pp.system.props.powerPost[q.slug])}`]] : []), ...(stone && fail ? [["stone", tr("frostgrave.UI.RepetirName", { name: stone.name })]] : [])] }).then((x) => ({ ...x, scrolls, pp, stone }));
  };
  for (let guard = 0; guard < 4; guard++) {
    const w = await post();
    if (!w?.action) break;
    if (w.action === "stone") { await A.useOne(w.stone); r = await d20(g); rolls.push(r); die = r.fgDie; raw = R.cast({ game: g, die, bonus: total(parts), cn: q.cn }); continue; }
    if (w.action === "post") { parts.push([w.pp.name, w.pp.system.props.powerPost[q.slug]]); await A.useOne(w.pp); raw = R.cast({ game: g, die, bonus: total(parts), cn: q.cn }); continue; }
    if (w.action === "scroll") { scroll = w.scrolls[0]; break; }
    emp = w.n ?? 0;
    break;
  }
  if (emp) { await A.payHealth(a, emp, { pool: g !== "sg" }); }
  if (c.via && die === 1) await c.via.one?.();
  const res = scroll ? { total: g === "fg1" ? q.cn : 14, value: g === "fg1" ? q.cn : 14, ok: true, damage: 0, miss: 0 } : R.cast({ game: g, die, bonus: total(parts), cn: q.cn, empower: emp });
  if (scroll) await delItems(a, [scroll.id]);
  let body = `${line(a.name, die, [...parts, [g === "sg" ? "Esfuerzo" : "Potenciar", emp]], raw.raw + emp, res.ok ? "win" : "lose")}<p class="fg-tn">${L.cn} ${q.cn}: <b>${res.ok ? tr("frostgrave.UI.Exito") : "fallo"}</b>${scroll ? tr("frostgrave.UI.GraciasAlPergamino") : ""}</p>`;
  const alive = () => !!tk(t.id);
  const hurtBy = (res.ok ? 0 : res.damage + (u.failDamage ?? 0)) + (a.fx("castHurt")?.system.data.castHurt ?? 0) + (g === "sg" && res.ok ? c.strain : 0);
  if (c.strainItem && c.strainItem.system.uses.max) await A.useOne(c.strainItem);
  await say({ actor: a, title: res.ok ? p.name : `${p.name} falla`, sub: `${L.power}${g === "sg" ? "" : ` · ${CAT[g] && (s.role === "segundo" ? L.second : L.leader)}`}`, img: p.img, tone: res.ok ? "spell" : "fizzle", body: `${body}${hurtBy ? `<p class="fg-dmg">${tr("frostgrave.UI.NamePierdeHurtbyDeSaludP", { name: esc(a.name), hurtBy, p: g === "sg" ? tr("frostgrave.UI.PorLaTension") : "" })}</p>` : ""}${res.ok ? `<p>${esc(q.desc)}</p>` : ""}`, rolls });
  const band = a.band;
  if (band && !scroll) {
    if (g === "sg") { if (res.ok && !u.unlock) await M.score(band, { poder: 1 }); }
    else if (res.ok && !(g === "fg2" && q.cn <= 6)) await M.score(band, { hechizo: 1 });
    else if (!res.ok && res.damage && g === "fg2") await M.score(band, { fallo: 1 });
  }
  if (a.effectsOf.some((e) => e.system.data.invisible) && g !== "sg") await delItems(a, a.effectsOf.filter((e) => e.system.data.invisible).map((e) => e.id));
  if (hurtBy && alive()) await A.hurt(t, hurtBy, { raw: true });
  const turn = M.get().turn ?? 0;
  if (["paseoPlanar", "paseoTemporal"].includes(q.slug)) await up(p, { "system.streak": q.lastTurn >= turn - 1 && turn ? q.streak + 1 : 1, "system.lastTurn": turn });
  if (wild) return summonDemon(t, g, true, q.cn - (raw.raw + emp));
  if (res.ok) await resolve(t, u, { ...c, name: p.name, img: p.img, value: res.value, over: res.total - q.cn, cats: q.cats, power: q.slug, item: p });
}
const placeOf = (t) => B.posOf(t);

/* ───────── Resolución ───────── */
/** Resuelve un automatismo ya lanzado con éxito. c = {name, img, value, over, target, extra, power, cats} */
export async function resolve(t, u, c) {
  const a = t.actor, g = a.system.game, alive = () => !!tk(t.id);
  let tg = c.target?.t ?? (u.who === "self" || (u.eff && !needsTarget(u)) ? t : null);
  const note = (body, rolls = [], title = c.name) => say({ actor: a, title, img: c.img, body, rolls });
  // Tiradas de resistencia
  if (u.resist && tg && !u.tk) {
    if (!(tg.id === t.id) && !(u.swap)) {
      const tnItem = g === "sg" ? a.gear((i) => (i.usable || !i.system.uses.max) && i.system.props.tn?.[c.power])[0] : null;
      const tn = u.resist === "cast" ? c.value : tnItem?.system.props.tn[c.power] ?? u.resist;
      if (tnItem?.system.uses.max) await A.useOne(tnItem);
      const r = await A.statRoll(tg.actor, "will", tn, { label: c.name, vsMagic: true, empower: u.anyEmpower, parts: u.largeBonus && tg.actor.has("grande") ? [["Grande", u.largeBonus]] : [], quiet: !tg.actor.side });
      await say({ actor: tg.actor, title: r.ok ? tr("frostgrave.UI.TgSeResiste", { tg: nm(tg) }) : tr("frostgrave.UI.TgNoSeResiste", { tg: nm(tg) }), img: c.img, body: r.html, rolls: r.rolls });
      if (r.ok) return;
      c.tn = tn;
    }
  }
  if (u.shoot) {
    const S = u.shoot, base = S.robot && tg.actor.has("robot") ? S.robot : S.b;
    let dm = base;
    const der = u.slug === "armaOculta" && a.gear((i) => i.usable && i.system.props.derringer)[0];
    if (der && (await confirm(der.name, tr("frostgrave.UI.ConvertirElAtaqueEn6"), { g }))) { dm = 6; await A.useOne(der); }
    const real = S.exact || S.melee ? tg : await A.randomInMelee(tg, g);
    await A.shot(t, real, { name: c.name, img: c.img, parts: [["Ataque", dm]], dmg: 0, magic: !!S.magic, elem: !!S.elem, poison: !!S.poison, noDamage: !!S.noDamage, ignoreArmour: !!S.ignoreArmour, stun: !!S.stun, push: S.push, power: true });
  }
  if (u.area) {
    const K = u.area, p = K.at === "self" ? B.posOf(t) : K.at === "target" ? B.posOf(tg) : c.extra, atk = { name: c.name, img: c.img, parts: [["Ataque", K.b]], dmg: 0, magic: !!K.magic, elem: !!K.elem, power: true };
    if (K.at === "target") { await A.shot(t, tg, atk); if (canvas.scene) await A.blast(t, p, K.rad, atk, { skip: [tg.id], noHasty: false, only: (o) => B.sight(p, o, { game: g }).clear }); }
    else await A.blast(t, p, K.rad, atk, { skip: K.at === "self" ? [t.id] : [], noHasty: false, only: K.enemies ? (o) => B.hostile(t, o) && (!K.los || B.sees(t, o)) : null });
  }
  if (u.eff) await applyEff(t, u, c, tg ?? t);
  if (u.clears) for (const k of u.clears) { const e = tg.actor.effect(k); if (e) { await delItems(tg.actor, [e.id]); await up(tg.actor, { "system.control": "" }); } }
  if (u.heal) { const h7 = u.slug === "sanar" && a.gear((i) => i.usable && i.system.props.heal7)[0]; let n = u.heal; if (h7 && (await confirm(h7.name, tr("frostgrave.UI.RecuperarHasta7EnVezDe"), { g }))) { n = 7; await A.useOne(h7); } if (u.slug === "repararRobot" && a.gear((i) => i.system.slug === "tRobotKit").length) n = 6; await note(`<p>${await A.heal(tg ?? t, n)}</p>`); }
  if (u.cleanse) { const x = tg ?? t; await up(x.actor, { "system.state.poisoned": false, "system.state.hurt": false }); if (u.heal) await delItems(x.actor, x.actor.effectsOf.filter((e) => Object.values(e.system.mods).some((v) => v < 0)).map((e) => e.id)); await note(`<p>${tr("frostgrave.UI.PQuedaLibreDeToxinas", { p: esc(nm(x)) })}</p>`); }
  if (u.medkit) { const x = tg ?? t; await up(x.actor, { "system.state.poisoned": false, "system.state.stunned": false, "system.state.hurt": false }); await giveEffect(x.actor, effectItem(g, "botiquin", { name: tr("frostgrave.UI.Atendido"), img: icon("first-aid-kit"), data: { trait: "nuncaHerido" }, desc: tr("frostgrave.UI.DejaDeContarComoHeridoHasta") })); await note(`<p>${tr("frostgrave.UI.PQuedaLibreDeToxinasAturdimiento", { p: esc(nm(x)) })}</p>`); if (u.heal === 0) return; }
  if (u.drain) {
    const hp = tg.actor.system.health.value, mine = tg.actor.side === a.side;
    await A.hurt(tg, u.drain, { raw: true, by: t });
    await note(`<p>${await A.heal(t, u.drain)}</p>`);
    if (mine && tk(tg.id) && hp > u.drain) { await up(tg.actor, { "system.control": "salvaje", "system.band": "" }); await note(`<p>${tr("frostgrave.UI.PAbandonaLaBandaParaSiempre", { p: esc(nm(tg)) })}</p>`); }
  }
  if (u.kill) await A.hurt(tg, 999, { raw: true, by: t });
  if (u.drop && tg) { const kind = tg.actor.system.state.loot.map((l) => l.kind), ids = await A.dropAll(tg); if (u.tkDrop && kind.length) await slideLoot(t, ids, u.tkDrop); }
  if (u.ctrl) await control(t, tg, u, c);
  if (u.move && alive()) {
    const K = u.move, m = tg ?? t, d = K.loot && m.actor.system.loaded ? K.loot : K.d, near = (q, o) => (o.off ? tr("frostgrave.UI.NoPuedeSalirDeLaMesa") : o.contact && !(g === "fg1" && u.slug === "oTeleport") ? tr("frostgrave.UI.NoPuedeAcabarEnCombate") : K.los && !B.seesPoint(m.id === t.id ? t : t, q) ? tr("frostgrave.UI.SinLineaDeVision") : K.gap && B.figures().some((o2) => B.hostile(m, o2) && G.dist(q, B.posOf(o2)) - B.posOf(o2).r - B.posOf(m).r < K.gap) ? tr("frostgrave.UI.DemasiadoCercaDeUnEnemigo") : null);
    const path = await B.pathTool(m, { budget: d > 60 ? 60 : d, free: true, title: `${c.name}: mueve a ${nm(m)}`, reject: near, straight: true });
    if (path) { await B.moveTo(m, path.end, { animate: d < 20 }); if (["hand"].some((k) => m.actor.fx(k)) && u.slug !== "saltar") await delItems(m.actor, [m.actor.fx("hand").id]); await A.finishMove(m, { points: [path.end, path.end], end: path.end, quiet: true }, { noForce: true, exit: false }); }
    if (K.endAct) await up(m.actor, { "system.act.left": 0, ...(m.id === t.id ? {} : { "system.act.turn": M.get().turn ?? 0, "system.act.done": true }) });
  }
  if (u.blink) { const p = G.polar(B.posOf(tg), Math.random() * 360, u.blink), w = B.posOf(tg); await B.moveTo(tg, B.clampTable(p, w.r)); await note(`<p>${tr("frostgrave.UI.PParpadeaBlinkEnUnaDireccion", { p: esc(nm(tg)), blink: u.blink })}</p>`); }
  if (u.push) {
    const s = tg.actor.system, ra = await d20(g), rb = await d20(g), z = A.zoneMods(tg), r = R.fight({ game: g, crits: false, a: { die: ra.fgDie, bonus: u.push, dmg: 0, armour: 99 }, b: { die: rb.fgDie, bonus: s.eff.fight + z.fight, dmg: 0, armour: s.eff.armour } });
    const d = r.winner === "b" ? 0 : r.toB || Math.max(0, r.a - s.eff.armour), m = d ? await A.pushFrom(tg, B.posOf(t), d, { stopTall: 0.5 }) : 0;
    await note(`${line(c.name, ra.fgDie, [["Ataque", u.push]], r.a, d ? "win" : "lose")}${line(nm(tg), rb.fgDie, [["Combate", s.eff.fight]], r.b, d ? "lose" : "win")}<p>${d ? tr("frostgrave.UI.PSaleDespedidoP2DeD", { p: esc(nm(tg)), p2: m.toFixed(1), d }) : tr("frostgrave.UI.NoLoMueve")}</p>`, [ra, rb]);
  }
  if (u.place) {
    const K = u.place, mine = B.pieces().filter((p) => p.power === c.power && p.caster === a.id);
    const max = K.max ?? (["ojo", "circulo", "puente"].includes(K.key) ? 1 : 99);
    for (const old of mine.slice(0, Math.max(0, mine.length - max + 1))) await delDrawing(old.doc);
    const members = K.mine ? B.figures().filter((o) => o.actor.side === a.side).map((o) => o.actor.id) : undefined;
    await B.placeShape(c.extra.poly, K.key, { block: !!K.block && !(K.key === "fuerza"), rough: !!K.rough, height: K.height ?? 0, solid: !!K.solid, mine: K.mine, members, repel: K.repel, end: K.end, power: c.power, cats: c.cats, caster: a.id, band: a.side, turn: M.get().turn ?? 0 });
  }
  if (u.global) {
    const m = M.get();
    if (u.global.storm) await M.patch({ storm: Math.min(u.global.storm, (m.storm ?? 0) + 1) });
    if (u.global.dark) await M.patch({ dark: u.global.dark });
    if (u.global.word) await M.patch({ words: [...(m.words ?? []).filter((w) => !(w.caster === a.id && Math.sign(w.v) === Math.sign(u.global.word)) && !(g === "fg2" && w.slug === c.extra && Math.sign(w.v) === Math.sign(u.global.word))), { slug: c.extra, v: u.global.word, caster: a.id }] });
  }
  if (u.summon) await summonFor(t, u, c);
  if (u.demon) await summonDemon(t, g, false, c.over);
  if (u.reveal) for (const o of B.figures()) if (B.gapOf(o, t) <= u.reveal) { const inv = o.actor.effectsOf.filter((e) => e.system.data.invisible); if (inv.length) await delItems(o.actor, inv.map((e) => e.id)); if (u.reveal === 6 && o.actor.system.illusion) await A.remove(o); }
  if (u.tear) { B.flash({ circle: { ...c.extra, r: u.tear } }, "#b05cff"); for (const o of B.figures().filter((x) => G.dist(B.posOf(x), c.extra) <= u.tear + B.posOf(x).r)) { const r = await A.statRoll(o.actor, "will", c.value, { label: c.name, vsMagic: true, quiet: !o.actor.side }); const h = r.ok ? null : await A.hurt(o, o.actor.has("demonio") ? c.value : 2, { magic: true, by: t }); await say({ actor: o.actor, title: r.ok ? `${nm(o)} resiste` : tr("frostgrave.UI.OSufreLaGrieta", { o: nm(o) }), img: c.img, body: `${r.html}${h ? `<p class="fg-dmg">${tr("frostgrave.UI.PierdeLostDeSalud", { lost: h.lost })}</p>` : ""}`, rolls: r.rolls }); } }
  if (u.purge) for (const o of u.purge.all ? B.figures().filter((x) => x.actor.has(u.purge.trait) && B.sees(t, x)) : [tg]) {
    const r = await A.statRoll(o.actor, "will", c.value, { label: c.name, vsMagic: true, quiet: !o.actor.side }), soft = o.actor.system.eff.will <= u.purge.max;
    await say({ actor: o.actor, title: r.ok ? `${nm(o)} resiste` : soft ? `${nm(o)} es destruido` : tr("frostgrave.UI.OSeTambalea", { o: nm(o) }), img: c.img, body: r.html, rolls: r.rolls });
    if (!r.ok) await A.hurt(o, soft ? 999 : r.miss * 3, { raw: soft, magic: true, by: t });
  }
  if (u.vacuum) for (const o of B.figures().filter((x) => x.actor.has("etereo") && B.gapOf(x, t) <= u.vacuum)) { const r = await A.statRoll(o.actor, "will", 20, { label: c.name, quiet: true }); await say({ actor: o.actor, title: r.ok ? tr("frostgrave.UI.EscapaDelVacio") : tr("frostgrave.UI.AtrapadoEnLaBotella"), img: c.img, body: r.html, rolls: r.rolls }); if (!r.ok) await A.hurt(o, 999, { raw: true, by: t }); }
  if (u.nullify) { for (const o of B.figures()) { const e = o.actor.effectsOf.filter((x) => x.system.power); if (e.some((x) => x.system.data.control)) await up(o.actor, { "system.control": "" }); if (e.length) await delItems(o.actor, e.map((x) => x.id)); } for (const p of B.pieces().filter((x) => x.power)) await delDrawing(p.doc); await M.patch({ words: [], storm: 0 }); for (const o of B.figures().filter((x) => x.actor.type === "caster")) { const r = await A.statRoll(o.actor, "will", 14, { label: c.name }); await say({ actor: o.actor, title: c.name, img: c.img, body: r.html, rolls: r.rolls }); if (!r.ok) await A.hurt(o, 1, { raw: true }); } }
  if (u.cancel) await cancelOngoing(c.extra);
  if (u.breakWeapon) { const i = await fromUuid(c.extra); await up(i, { "system.broken": true }); await note(`<p>${tr("frostgrave.UI.NameDePQuedaInservibleEl", { name: esc(i.name), p: esc(nm(tg)) })}</p>`); }
  if (u.enchant) await giveEffect(tg.actor, effectItem(g, c.extra, { name: { enchantMelee: tr("frostgrave.UI.ArmaEncantada"), enchantBow: tr("frostgrave.UI.ArcoEncantado"), enchantAmmo: tr("frostgrave.UI.ProyectilEncantado") }[c.extra], img: c.img, mods: c.extra === "enchantMelee" ? { fight: 1 } : {}, data: { [c.extra]: 1 }, power: c.power, cats: c.cats, source: a.id }));
  if (u.forget) await up(tg.actor.items.get(c.extra), { "system.forgotten": true });
  if (u.store) await up(a, { "system.state.banked": true, "system.act.left": 0 });
  if (u.extra) await up(a, { "system.act.left": a.system.act.left + 1, "system.act.total": a.system.act.total + 1, "system.state.extraNext": 1 });
  if (u.timewalk) { const m = M.get(), it = c.item?.system; await M.patch({ timewalk: { id: t.id, phases: g === "fg2" ? [1, 2] : [2], actions: g === "fg2" ? 1 : 2 } }); if (g === "fg2" && it && it.streak > 0 && it.lastTurn === (m.turn ?? 0) - 1) { await A.hurt(t, 8, { raw: true }); await note(`<p>${tr("frostgrave.UI.LanzarloEnTurnosSeguidosLeCuesta")}</p>`); } }
  if (u.fast) { await M.patch({ fast: [...(M.get().fast ?? []), { id: tg.id, side: tg.actor.side, next: g === "fg1" }] }); await note(`<p>${esc(nm(tg))} ${g === "fg1" ? tr("frostgrave.UI.ActuaraElPrimeroEnElProximo") : tr("frostgrave.UI.PodraActivarseEnEstaMismaFase")}.</p>`); }
  if (u.swap) { const [x, y] = c.extra; for (const o of [x, y]) if (B.hostile(t, o) && (o.actor.side || g === "fg1")) { const r = await A.statRoll(o.actor, "will", c.value, { label: c.name, vsMagic: true, quiet: !o.actor.side }); await say({ actor: o.actor, title: r.ok ? tr("frostgrave.UI.OSeResiste", { o: nm(o) }) : `${nm(o)} cede`, img: c.img, body: r.html, rolls: r.rolls }); if (r.ok) return; } const p = B.posOf(x), z = B.posOf(y); await B.moveTo(x, z, { animate: false }); await B.moveTo(y, p, { animate: false }); }
  if (u.crumble) await crumble(t, c, g);
  if (u.unlock) { const l = tk(c.extra); if (l) { await A.unlocked(l, a); await note(`<p>${tr("frostgrave.UI.NameQuedaDesbloqueado", { name: esc(l.actor.name) })}</p>`); } }
  if (u.tk) await slide(t, u, c);
  if (u.passData) { const [x, y] = c.extra, l = x.actor.system.state.loot, d = l.find((q) => q.kind === "datos"); await up(x.actor, { "system.state.loot": l.filter((q) => q !== d) }); await up(y.actor, { "system.state.loot": [...y.actor.system.state.loot, d] }); }
  if (u.token) { if (u.token === "fortuna") await up(a, { "system.state.fortune": true }); else await up(a.band, { "system.bribe": true }); }
  if (u.emp) await emp(t, tg, c);
  if (u.fling) await fling(t, tg, u, c);
  if (u.flames) await A.flamer(t, { name: c.name }, { count: u.flames, b: u.b, spend: false });
  if (u.remote) { const [x, y] = c.extra; await A.shot(x, await A.randomInMelee(y, g), { name: c.name, img: c.img, parts: [["Ataque", u.remote.b]], dmg: 0, power: true }, { noHasty: true }); }
  if (u.puppet) { const m = game.actors.get(c.extra); await up(m, { "system.state.out": false, "system.state.puppet": true, "system.state.hurt": true, "system.health.value": 1, "system.act.done": true, "system.act.turn": M.get().turn ?? 0 }); await M.remote("putToken", m.id, A.freeSpot(B.posOf(t), 0.5)); }
  if (u.illusion) { const [id] = (await M.remote("recruit", [soldierData(g, c.extra, { band: a.side, illusion: true, temp: true, name: `${SOLDIER(g, c.extra).name} ilusorio` })])) ?? []; if (id) await M.remote("putToken", id, A.freeSpot(B.posOf(t), 0.5)); }
  if (u.lock) { const [o, i] = c.extra; await A.grenade(o, i, { auto: true, free: true }); }
  if (u.choose) { const x = c.extra; await giveEffect(a, effectItem(g, c.power, { name: `${c.name}: ${u.choose === "trait" ? CAT[g].traits[x][0] : `${sign(x[1])} ${STAT[x[0]][1]}`}`, img: c.img, mods: u.choose === "stat" ? { [x[0]]: capUp(a, x) } : {}, data: u.choose === "trait" ? { trait: x } : {}, power: c.power, cats: c.cats, source: a.id })); }
  if (u.spell) { const P = POWER(g, u.spell), v = { ...P.auto, slug: u.spell }; let target = null; if (needsTarget(v)) { target = await choose(t, v, "T", P.name); if (!target) return; } const extra = await prepare(t, v, target); if (extra !== false) await resolve(t, v, { ...c, target: target ?? { t }, extra, name: c.name, value: 14, over: 0, power: u.spell, cats: P.cats }); }
}
/** Las mejoras temporales de Stargrave no superan los máximos del manual. */
const capUp = (a, [k, v]) => Math.max(0, Math.min(v, { move: 7, fight: 6, shoot: 6, will: 8, armour: 14 }[k] - a.system.eff[k]));
async function applyEff(t, u, c, tg) {
  const a = t.actor, g = a.system.game, { mods = {}, until = "", stack = 1, ...data } = u.eff;
  if (u.slug === "encantarArmadura" && !tg.actor.system.body && !tg.actor.system.shield) return warn("El blanco no lleva armadura.");
  if (data.absorbShot && a.gear((i) => i.usable && i.system.props.shield4).length) { data.absorbShot = 4; await A.useOne(a.gear((i) => i.usable && i.system.props.shield4)[0]); }
  if (data.ward) for (const k of ["belleza", "formaMonstruosa"]) { const e = tg.actor.effect(k); if (e && k !== u.slug) await delItems(tg.actor, [e.id]); }
  if (data.pinned || data.trait === "demonio" || u.slug === "posesion") for (const o of B.figures()) { const e = u.slug === "posesion" && o.actor.effectsOf.find((x) => x.system.key === "posesion" && x.system.source === a.id); if (e) await delItems(o.actor, [e.id]); }
  const ok = await giveEffect(tg.actor, effectItem(g, u.slug ?? c.name, { name: c.name, img: c.img, mods, data, end: u.end ?? "", until, tn: u.end || data.ward ? (c.tn ?? (u.resist === "cast" || g !== "sg" ? c.value : u.resist)) : 0, source: a.id, power: c.power ?? "", cats: c.cats ?? "" }), stack);
  await say({ actor: tg.actor, title: ok ? `${nm(tg)}: ${c.name}` : tr("frostgrave.UI.SinEfectoAdicional"), img: c.img, body: ok ? `<p>${esc(describe(mods, data))}</p>` : `<p>${tr("frostgrave.UI.YaEstaAlMaximo")}</p>` });
}
export const describe = (mods, d = {}) => [...Object.entries(mods).filter(([, v]) => v).map(([k, v]) => `${sign(v)} ${STAT[k]?.[1] ?? { cast: "a lanzar", shotFight: tr("frostgrave.UI.CombateContraDisparos"), meleeDmg: tr("frostgrave.UI.AlDanoCuerpoACuerpo"), dmg: tr("frostgrave.UI.AlDano"), gunFight: tr("frostgrave.UI.CombateContraArmasDeFuego"), voidFight: tr("frostgrave.UI.CombateContraArmasDeFuego") }[k] ?? k}`), d.cap && tr("frostgrave.UI.UnaAccionPorActivacion"), d.skip && tr("frostgrave.UI.PierdeLaProximaActivacion"), d.absorb && tr("frostgrave.UI.AbsorbeAbsorbDeDano", { absorb: d.absorb }), d.absorbShot && tr("frostgrave.UI.AbsorbeAbsorbshotDeDanoDeDisparos", { absorbShot: d.absorbShot }), d.pinned && tr("frostgrave.UI.NoPuedeMoverse"), d.invisible && "invisible", d.plane && "entre planos", d.rolls && tr("frostgrave.UI.RollsATodasLasTiradas", { rolls: sign(d.rolls) }), d.init && tr("frostgrave.UI.InitALaIniciativa", { init: sign(d.init) }), d.trait && `gana ${d.trait}`, d.hammer && tr("frostgrave.UI.HammerDeDanoEnElProximo", { hammer: d.hammer }), d.blind && "cegado", d.shotNext && tr("frostgrave.UI.ShotnextDeDanoEnElProximo", { shotNext: d.shotNext }), d.camo && tr("frostgrave.UI.InvisibleAMasDeCamo", { camo: d.camo })].filter(Boolean).join(" · ") || tr("frostgrave.UI.EfectoActivo");
async function control(t, tg, u, c) {
  const a = t.actor, g = a.system.game;
  for (const o of B.figures()) { const e = o.actor.effectsOf.find((x) => x.system.data.control && x.system.source === a.id && x.system.key === u.slug); if (e) { await up(o.actor, { "system.control": "" }); await delItems(o.actor, [e.id]); } }
  await up(tg.actor, { "system.control": a.side });
  await giveEffect(tg.actor, effectItem(g, u.slug, { name: c.name, img: c.img, data: { control: true }, end: u.end ?? "", tn: u.end ? (u.slug === "controlRobot" ? 15 : c.tn ?? c.value) : 0, source: a.id, power: c.power, cats: c.cats }));
  await say({ actor: tg.actor, title: tr("frostgrave.UI.TgCambiaDeBando", { tg: nm(tg) }), img: c.img, body: `<p>${tr("frostgrave.UI.ObedeceA")} <b>${esc(a.band?.name ?? a.name)}</b>.</p>` });
}
async function summonFor(t, u, c) {
  const K = u.summon, a = t.actor, g = a.system.game;
  for (const o of B.figures().filter((x) => B.flag(x).summonerActor === a.id && x.actor.system.kind === K.who)) { if (K.who === "calavera") return warn("La calavera anterior sigue en la mesa."); await delToken(o); }
  let p = A.freeSpot(B.posOf(t), B.base() / 2);
  if (!K.touch) { p = await B.pointTool(t, { range: K.r ?? 24, rad: B.base() / 2, los: true, title: tr("frostgrave.UI.ColocaName", { name: CREATURE(g, K.who).name }), reject: (q) => (K.gap && B.figures().some((o) => G.dist(q, B.posOf(o)) - B.posOf(o).r - B.base() / 2 < K.gap) ? tr("frostgrave.UI.DebeEstarAGapDeCualquiera", { gap: K.gap }) : null) }); if (!p) return; }
  await M.remote("summon", { g, slug: K.who, n: 1, p, control: K.ctrl ? a.side : "", summoner: a.side, summonerActor: a.id });
}
async function summonDemon(t, g, wild, over) {
  const a = t.actor;
  let k = R.demonType(over);
  if (wild) { if (g === "fg1") k = R.demonType(over); else { const r = await d20(g); k = R.wildDemon(r.fgDie); await say({ actor: a, title: tr("frostgrave.UI.ElDemonioEscapaASuControl"), img: icon("pentacle"), body: `${face(r.fgDie)}<p>${tr("frostgrave.UI.ApareceUnP", { p: esc(CREATURE(g, k).name.toLowerCase()) })}</p>`, rolls: [r] }); } }
  const p = B.posOf(t), z = CREATURE(g, k).traits.grande ? 0.75 : 0.5;
  await M.remote("summon", { g, slug: k, n: 1, p: wild ? A.freeSpot(G.polar(p, Math.random() * 360, p.r + z + 0.02), z) : A.freeSpot(G.polar(p, Math.random() * 360, p.r + z + 0.6), z), control: wild ? "" : a.side, summoner: a.side, summonerActor: a.id });
}
async function crumble(t, c, g) {
  const v = c.extra;
  if (!v || v.free) return;
  if (v.piece) { const d = canvas.scene.drawings.get(v.piece), pc = d && B.flag(d).piece; if (!d) return; if (pc.power) return delDrawing(d); const P = B.shapeOf(d), at = G.lerp(P.poly[0], P.poly[Math.floor(P.poly.length / 2)], 0.5); await B.placeShape(B.circlePoly(at, 0.8), "escombro", { gap: true, rough: false }, { text: tr("frostgrave.UI.Hueco") }); return M.remote("breach", v.piece); }
  const o = tk(v.fig), r = g === "fg2" ? await A.statRoll(o.actor, "move", 22, { label: c.name }) : await A.statRoll(o.actor, "will", c.value, { label: c.name, vsMagic: true });
  let ex = "";
  if (!r.ok) { const h = B.elev(o), d = R.fallDamage(h, !!o.actor.gear((i) => i.system.props.nofall).length); await M.remote("elevate", o.id, 0); if (d) { const q = await A.hurt(o, d, { by: t }); ex = `<p class="fg-dmg">${tr("frostgrave.UI.CaeHYPierdeLostDe", { h, lost: q.lost })}</p>`; } }
  await say({ actor: o.actor, title: r.ok ? tr("frostgrave.UI.SeApartaATiempo") : tr("frostgrave.UI.ElSueloCede"), img: c.img, body: r.html + ex, rolls: r.rolls });
}
async function slideLoot(t, ids, d) {
  const l = tk((ids ?? [])[0]);
  if (!l) return;
  const at = B.posOf(l), p = await B.pointTool({ ...proxy(l, t) }, { range: d, rad: 0.4, title: tr("frostgrave.UI.MueveElContadorHastaD", { d }), reject: (q) => (!B.seesPoint(t, q) ? tr("frostgrave.UI.FueraDeTuLineaDeVision") : null) });
  if (p) await M.remote("moveLoot", l.id, B.clampTable(p, 0.4), at);
}
const proxy = (l, t) => ({ x: l.x, y: l.y, width: 0, height: 0, id: l.id, actor: t.actor });
async function slide(t, u, c) {
  let id = c.extra.loot;
  if (c.extra.holder) {
    const o = tk(c.extra.holder), r = await A.statRoll(o.actor, "will", u.resist ?? 16, { label: c.name, vsMagic: true });
    await say({ actor: o.actor, title: r.ok ? tr("frostgrave.UI.RetieneLosDatos") : tr("frostgrave.UI.PierdeLosDatos"), img: c.img, body: r.html, rolls: r.rolls });
    if (r.ok) return;
    [id] = (await A.dropAll(o)) ?? [];
  }
  if (id) await slideLoot(t, [id], u.tk.d);
}
async function emp(t, tg, c) {
  if (tg.actor.has("robot")) {
    const r = await A.statRoll(tg.actor, "will", 18, { label: c.name });
    await say({ actor: tg.actor, title: r.ok ? tr("frostgrave.UI.ResisteElPulso") : tr("frostgrave.UI.SistemasCaidos"), img: c.img, body: r.html, rolls: r.rolls });
    if (!r.ok) await giveEffect(tg.actor, effectItem("sg", "pulsoEM", { name: c.name, img: c.img, data: { skip: 1 }, power: c.power, cats: c.cats }));
    return;
  }
  for (const i of tg.actor.gear((x) => x.system.weapon.firearm)) await up(i, { "system.jammed": true, "system.empDmg": true });
  await say({ actor: tg.actor, title: tr("frostgrave.UI.ArmasEncasquilladas"), img: c.img, body: `<p>${tr("frostgrave.UI.LasArmasDeFuegoDeP", { p: esc(nm(tg)) })}</p>` });
}
async function fling(t, tg, u, c) {
  if (B.hostile(t, tg)) {
    if (!B.engaged(t).some((o) => o.id === tg.id)) return warn("Contra enemigos solo sirve en combate.");
    const r = await A.statRoll(tg.actor, "fight", 16, { label: c.name });
    await say({ actor: tg.actor, title: r.ok ? tr("frostgrave.UI.AguantaElAgarre") : tr("frostgrave.UI.SaleVolando"), img: c.img, body: r.html, rolls: r.rolls });
    if (r.ok) return;
  }
  const p = await B.pathTool(tg, { budget: u.fling, free: true, title: tr("frostgrave.UI.LanzaATg", { tg: nm(tg) }), reject: (q, o) => (o.off ? tr("frostgrave.UI.NoPuedeSalirDeLaMesa") : null) });
  if (p) { await B.moveTo(tg, p.end); await up(tg.actor, { "system.state.stunned": !tg.actor.has("nuncaAturdido") }); }
}

/* ───────── Pergaminos, pociones y objetos ───────── */
export async function useItem(t, i) {
  const a = t.actor, g = a.system.game, q = i.system, auto = q.props.auto ?? {};
  if (isActive(i)) return useActive(t, i);
  if (!i.usable) return warn("Ya está agotado.");
  if (q.kind === "pergamino") {
    if (a.type !== "caster") return warn("Solo los practicantes arcanos pueden usar pergaminos.");
    if (B.engaged(t).length) return warn("No puede hacerlo trabado en combate.");
    const P = POWER(g, q.props.spell);
    if (!/[LTPE]/.test(P.cats)) return warn("Ese hechizo solo se lanza fuera de la partida.");
    const u = autoOf(P);
    if (!(await M.may(t, "otra", { power: true }))) return;
    const target = needsTarget(u) ? await choose(t, u, P.cats, P.name) : null;
    if (needsTarget(u) && !target) return;
    const extra = await prepare(t, u, target);
    if (extra === false) return;
    await M.spend(t, "otra", { spells: a.system.act.spells + 1 });
    await delItems(a, [i.id]);
    const v = g === "fg1" ? P.cn : 14;
    await say({ actor: a, title: tr("frostgrave.UI.PergaminoDeName", { name: P.name }), img: i.img, tone: "spell", body: `<p>${esc(P.desc)}</p><p class="fg-tn">${tr("frostgrave.UI.LanzamientoAutomaticoDeV", { v })}</p>` });
    return resolve(t, u, { target, extra, name: P.name, img: icon("scroll-unfurled"), value: v, over: v - P.cn, power: P.slug, cats: P.cats });
  }
  if (q.props.dreams || !Object.keys(auto).length || q.props.pre) return warn(q.props.pre || q.props.dreams ? "Se usa antes de la partida, desde la hoja de la banda." : `${i.name}: ${q.desc}`);
  if (B.engaged(t).length) return warn("No puede usarlo trabado en combate.");
  const potion = q.kind === "pocion", kind = (potion && !auto.noRep) || auto.medkit ? "sustituye" : "otra", free = i.system.slug === "tAntitoxina";
  if (auto.noRep) delete auto.noRep;
  const u = { ...auto, slug: q.slug };
  let target = { t };
  const near = auto.medkit || auto.cleanse && q.slug === "tAntitoxina" || (auto.heal && auto.r);
  if (near) { target = await choose(t, { r: auto.r, who: auto.who === "robot" ? "robot" : "any", not: auto.medkit || auto.heal === 4 ? ["robot"] : [] }, "T", i.name); if (!target) return; if (target.t.id !== t.id && B.engaged(target.t).length) return warn("El blanco está en combate."); }
  else if (potion && a.system.kind === "boticario") {
    const l = B.figures().filter((o) => o.id === t.id || (o.actor.side === a.side && B.gapOf(o, t) <= 1 && !B.engaged(o).length));
    if (l.length > 1) { const x = await pick(tr("frostgrave.UI.QuienLaBebe"), l.map((o) => ({ value: o, label: nm(o), img: o.texture.src, hint: tr("frostgrave.UI.SaludValueMax", { value: o.actor.system.health.value, max: o.actor.system.health.max }) })), { g }); if (!x) return; target = { t: x }; }
  }
  if (auto.shoot) { target = await A.pickTarget(t, { range: auto.shoot.r }); if (!target) return; }
  const act = free && target.t.id === t.id ? null : kind;
  if (act && !(await M.may(t, act))) return;
  const extra = await prepare(target.t && potion && !auto.shoot && !auto.area ? target.t : t, u, target);
  if (extra === false) return;
  if (act) await M.spend(t, act);
  if (q.props.consumable) { if (q.uses.value <= 1) await delItems(a, [i.id]); else await A.useOne(i); } else if (q.uses.max) await A.useOne(i);
  await say({ actor: a, title: i.name, sub: target.t && target.t.id !== t.id ? nm(target.t) : "", img: i.img, tone: "spell", body: `<p>${esc(q.desc)}</p>` });
  const who = potion && !auto.shoot && !auto.area && !auto.summon ? target.t : t;
  return resolve(who, { ...u, who: auto.shoot ? undefined : auto.who ?? (near ? "any" : "self") }, { target: auto.shoot || near ? target : null, extra, name: i.name, img: i.img, value: 14, over: 0, power: potion ? q.slug : "", cats: "" });
}
/** Antes de la partida: drogas, sueños… devuelve el texto de lo ocurrido. */
export { needsTarget, treasureData, TREASURES, spellDoc, traitItem, gearData, creatureData, number, btn, CHAT, settle, askOwner, setting, placeOf };
