/** Hechizos, poderes y objetos con reglas propias, que no caben en los automatismos generales. */
import { CAT, TREASURES, STAT, GAMES, POWER, icon, esc, sign, gearData, powerData, spellDoc } from "./config.mjs";
import * as R from "./rules.mjs";
import * as G from "./geometry.mjs";
import * as B from "./board.mjs";
import * as A from "./actions.mjs";
import * as M from "./match.mjs";
import { castPower, castParts, effectItem, giveEffect } from "./cast.mjs";
import { confirm, pick, number, say, d20, line, btn, warn, CHAT, settle } from "./ui.mjs";
import { up, delItems } from "./socket.mjs";

const nm = (t) => t.name || t.actor.name;
const alive = (m) => m.system.camp.fate !== "muerto";

/* ───────── Objetos que se usan en la mesa ───────── */
const GUNS = ["pistola", "carabina", "escopeta"];
/** clave → uso. Devuelven true si se gasta el objeto. */
export const ACTIVE = {
  /** Acción gratuita: el botín físico deja de pesar para cualquiera. */
  tParche: async (t) => {
    const a = t.actor, mine = a.system.state.loot, o = [
      ...mine.map((l, i) => ({ l, i })).filter(({ l }) => l.kind === "fisico" && !l.light).map(({ l, i }) => ({ value: { i }, label: `${l.name} (lo lleva)`, img: icon("wingfoot") })),
      ...B.loots().filter((l) => l.actor.system.kind === "fisico" && !B.flag(l).loot?.light && G.gap(B.posOf(t), B.posOf(l)) <= 1).map((l) => ({ value: { id: l.id }, label: l.name || l.actor.name, img: l.texture.src, hint: `${G.gap(B.posOf(t), B.posOf(l)).toFixed(1)}″` }))];
    const v = o.length ? await pick("¿A qué botín?", o, { g: "sg" }) : warn("No lleva botín físico ni lo tiene a 1″.");
    if (!v) return;
    if (v.id) await M.remote("markLoot", v.id, { light: true });
    else await up(a, { "system.state.loot": mine.map((l, i) => (i === v.i ? { ...l, light: true } : l)) });
    return true;
  },
  /** Dos disparos a dos blancos con una acción; después el arma queda inservible. */
  tHotshift: async (t, i) => {
    const a = t.actor, guns = a.guns.filter((w) => GUNS.includes(w.system.base) && !w.system.jammed);
    if (B.engaged(t).length || A.inWater(t) || a.fx("blind")) return warn("Ahora no puede disparar.");
    const w = guns.length ? await pick("¿Con qué arma?", guns.map((x) => ({ value: x, label: x.name, img: x.img })), { g: "sg" }) : warn("Necesita una pistola, carabina o escopeta lista para disparar.");
    if (!w) return;
    const range = w.system.weapon.range, x = await A.pickTarget(t, { range }, "Primer blanco");
    if (!x) return;
    const rest = A.targets(t, { range }).filter((y) => y.t.id !== x.t.id), y = rest.length ? await pick("Segundo blanco", rest.map((z) => ({ value: z, label: nm(z.t), img: z.t.texture.src, hint: `${z.s.dist.toFixed(1)}″` })), { g: "sg" }) : warn("Hacen falta dos blancos distintos.");
    if (!y || !(await M.may(t, "otra"))) return;
    await M.spend(t, "otra", { shot: true });
    const atk = A.attackOf(a, w);
    let one = false;
    for (const z of [x, y]) if (canvas.scene.tokens.get(z.t.id)) one = (await A.shot(t, await A.randomInMelee(z.t, "sg"), atk)).jam || one;
    const next = a.fx("shotNext");
    if (next) await delItems(a, [next.id]);
    await up(w, { "system.broken": true });
    if (one) await delItems(a, [i.id]);
    await say({ actor: a, title: `${w.name}: inservible`, img: i.img, body: `<p>No puede volver a disparar en toda la partida.${one ? " Con un 1 en la tirada, el cargador también se destruye." : ""}</p>` });
    return !one;
  },
  /** Junto a un muro: Disparo (NO 10) y sube hasta 8″. */
  tGrapple: async (t, i) => {
    const a = t.actor, p = B.posOf(t), wall = B.pieces().some((s) => (s.solid || s.block || s.height) && G.touches(p, s, 0.3)) || B.walls().some(([u, v]) => G.segDist(p, u, v) <= p.r + 0.3);
    if (!wall && !(await confirm(i.name, "No detecto ningún muro en contacto. ¿Está junto a uno?", { g: "sg" }))) return;
    if (!(await M.may(t, "otra"))) return;
    await M.spend(t, "otra");
    const r = await A.statRoll(a, "shoot", 10, { label: i.name });
    await say({ actor: a, title: r.ok ? "El garfio aguanta" : "El garfio resbala", img: i.img, body: r.html, rolls: r.rolls });
    if (!r.ok) return;
    const n = await number("¿Cuántas pulgadas sube?", { g: "sg", min: 1, max: 8, value: 8 });
    if (n) await M.remote("elevate", t.id, (t.elevation ?? 0) + n);
  },
  /** Un contador de datos cerrado pasa a NO 26. No exige verlo. */
  tVirus: async (t) => {
    const l = B.loots().filter((x) => x.actor.system.kind === "datos" && x.actor.system.locked && x.actor.system.lockTN < 26);
    const x = l.length ? await pick("¿Qué contador de datos?", l.map((q) => ({ value: q, label: q.name || q.actor.name, img: q.texture.src, hint: `A ${G.gap(B.posOf(t), B.posOf(q)).toFixed(1)}″ · ahora NO ${q.actor.system.lockTN}` })), { g: "sg" }) : warn("No queda ningún contador de datos cerrado.");
    if (!x) return;
    await up(x.actor, { "system.lockTN": 26 });
    return true;
  },
  /** Cancelar poder sin conocerlo: activación base más Voluntad y sin esfuerzo. */
  tNeutrones: async (t, i) => {
    const a = t.actor, P = powerData("sg", "cancelar", { cn: POWER("sg", "cancelar").cn });
    return castPower(t, P, { via: { name: "Voluntad", bonus: a.system.eff.will, noEffort: true, one: async () => { await delItems(a, [i.id]); await say({ actor: a, title: `${i.name}: destruido`, img: i.img, body: "<p>Un 1 natural lo ha quemado.</p>" }); } } });
  },
  /** Cancelar poder como acción gratuita, para quien ya lo conoce. */
  aDistorsion: async (t) => {
    const p = t.actor.powers.find((x) => x.system.slug === "cancelar");
    return p ? castPower(t, p, { freeAct: true }) : warn("Solo sirve a quien tenga el poder Cancelar poder.");
  },
};
export const isActive = (i) => i.system.slug in ACTIVE;
export async function useActive(t, i) {
  const a = t.actor;
  if (!i.usable) return warn("Ya está agotado.");
  if (!(await ACTIVE[i.system.slug](t, i)) || !a.items.has(i.id)) return;
  if (i.system.props.consumable && i.system.uses.value <= 1) await delItems(a, [i.id]); else if (i.system.uses.max) await A.useOne(i);
  if (["tParche", "tVirus"].includes(i.system.slug)) await say({ actor: a, title: i.name, img: i.img, body: `<p>${esc(i.system.desc)}</p>` });
}

/* ───────── Movimiento ───────── */
/** Cinto repelente: un animal que falle su Voluntad se queda a 3″. Devuelve el recorrido permitido. */
export async function beltStop(t, pts) {
  if (!t.actor.has("animal")) return null;
  const p = B.posOf(t);
  for (const o of B.figures().filter((x) => x.id !== t.id && x.actor.gear((i) => i.system.slug === "oCinto").length)) {
    const q = B.posOf(o), n = G.gap(p, q) > 3 && G.firstNear(pts, p.r, q, 3);
    if (!n) continue;
    const r = await A.statRoll(t.actor, "will", 14, { label: "Cinto repelente", quiet: !t.actor.side });
    await say({ actor: t.actor, title: r.ok ? "Vence su miedo" : "No se atreve a acercarse", img: icon("belt-buckles"), body: r.html, rolls: r.rolls });
    if (!r.ok) return [...pts.slice(0, n.index), G.away(n.point, q, 0.1)];
  }
  return null;
}
/** Oro de los Tontos: el contador falso se desvanece al tocarlo. */
export async function touchFake(t, pts) {
  const p = B.posOf(t);
  for (const l of B.loots().filter((x) => B.flag(x).fake && G.firstNear(pts, p.r, B.posOf(x), 0.05))) {
    await M.remote("removeLoot", l.id);
    await say({ actor: t.actor, title: "¡Oro de los Tontos!", img: icon("two-coins"), body: `<p>El tesoro se desvanece en cuanto ${esc(nm(t))} lo toca.</p>` });
    await M.checkEnd();
  }
}
/** Cable con garfio de una figura: fuerza combate a 3″. */
export const reach = (o) => (o.actor.gear((i) => i.system.slug === "tGarfio" && i.usable).length ? 3 : 1);

/* ───────── Antes de la partida ───────── */
/** Contador adicional de Revelar Secreto u Oro de los Tontos: se coloca en la mesa desde el chat. */
export const offerLoot = (b, a, p) => say({ actor: a, title: p.name, img: p.img, body: `<p>${p.system.slug === "oroTontos" ? "Con la mesa montada, coloca el contador adicional y elige en secreto cuál de los tuyos es falso." : "Con la banda desplegada, coloca el contador a 6″ o menos de tu borde."}</p>`, buttons: [btn("putLoot", "Colocar el tesoro", { b: b.id, k: p.system.slug }, "open-treasure-chest")] });
CHAT.putLoot = async (msg, { b: id, k }) => {
  const b = game.actors.get(id);
  if (!b?.isOwner) return warn("Lo coloca quien lleva la banda.");
  const own = canvas.ready ? B.figures().filter((t) => t.actor.side === id) : [];
  if (!own.length) return warn("Despliega antes la banda en la mesa.");
  let reject = null;
  if (k === "revelarSecreto") {
    const T = B.table(), away = { izq: (p) => p.x - T.x0, der: (p) => T.x1 - p.x, arr: (p) => p.y - T.y0, aba: (p) => T.y1 - p.y }, mean = own.map(B.posOf).reduce((s, p) => ({ x: s.x + p.x / own.length, y: s.y + p.y / own.length }), { x: 0, y: 0 });
    const edge = Object.values(away).sort((x, y) => x(mean) - y(mean))[0];
    reject = (p) => (edge(p) > 6 ? `A ${edge(p).toFixed(1)}″ de tu borde` : null);
  }
  const p = await B.pointTool(own[0], { range: 99, rad: 0.5, title: "Coloca el tesoro adicional", reject });
  if (!p) return;
  await M.placeLoot([{ kind: "tesoro", x: p.x, y: p.y }]);
  await settle(msg, "Tesoro colocado");
  if (k !== "oroTontos") return;
  const near = (q) => B.loots().filter((l) => l.actor.system.kind === "tesoro").sort((x, y) => G.dist(q, B.posOf(x)) - G.dist(q, B.posOf(y)))[0];
  const q = await B.pointTool(own[0], { range: 99, rad: 0.5, title: "Elige cuál de tus tesoros es falso", reject: (z) => { const l = near(z); return l && G.dist(z, B.posOf(l)) <= 1 ? null : "Haz clic sobre un tesoro"; } });
  await M.remote("markLoot", (q ? near(q) : near(p)).id, { fake: true });
  await say({ g: b.system.game, title: "Tu tesoro falso", img: icon("two-coins"), body: `<p>${q ? "Queda marcado en secreto." : "No has elegido ninguno: el falso es el que acabas de colocar."} Solo tú ves este mensaje.</p>`, whisper: [game.user.id] });
};
/** Taquilla de armas: un soldado recibe un arma con +1 al daño solo para esta partida. */
export async function locker(b) {
  for (const m of b.members) { const old = m.items.filter((i) => i.system.props?.oneGame).map((i) => i.id); if (old.length) await m.deleteEmbeddedDocuments("Item", old); }
  if (!b.system.upgrades.includes("taquilla")) return "";
  const l = b.members.filter((m) => m.type === "soldier" && alive(m) && !m.system.camp.miss && m.system.camp.fate !== "reserva" && m.system.slots > m.system.slotsUsed && !m.has("animal"));
  const m = await pick("Taquilla de armas: ¿quién la usa?", l.map((x) => ({ value: x, label: x.name, img: x.img })), { g: "sg", intro: "Pistola, carabina o escopeta con +1 al daño para esta partida. Ocupa su hueco." });
  const k = m && (await pick(m.name, GUNS.map((x) => { const d = gearData("sg", x); return { value: d, label: d.name, img: d.img, hint: d.system.desc }; }), { g: "sg" }));
  if (!k) return "";
  await m.createEmbeddedDocuments("Item", [{ ...k, name: `${k.name} de la taquilla`, system: { ...k.system, standard: false, slots: 1, bonus: { ...k.system.bonus, dmg: 1 }, props: { ...k.system.props, oneGame: true }, desc: `${k.system.desc} +1 al daño. Solo esta partida.` } }]);
  return `${m.name}: ${k.name.toLowerCase()} de la taquilla.`;
}
/** Poderes que admite el trance: sobre uno mismo o un aliado, sin puntos de la mesa ni enemigos. */
export const tranceOk = (p) => { const u = p.auto; return !p.cats.includes("B") && p.cats !== "A" && p.slug !== "designar" && !!(u.eff || u.extra || u.token === "fortuna" || u.choose); };
export async function trance(b, a) {
  const l = a.powers.map((p) => ({ p, P: POWER("sg", p.system.slug) })).filter((x) => x.P && tranceOk(x.P));
  if (!l.length) return warn(`${a.name} no tiene poderes que valgan para el trance.`);
  const x = await pick("Trance místico", l.map((v) => ({ value: v, label: `${v.p.name} (${v.p.system.cn}+)`, img: v.p.img, hint: `Tensión ${v.p.system.strain} · ${v.p.system.desc}` })), { g: "sg" });
  if (!x) return;
  const { p, P } = x, u = P.auto, q = p.system;
  if (q.strain >= a.system.health.value) return warn("La tensión lo dejaría sin Salud.");
  let to = a, stat = null;
  if (u.eff && /[LT]/.test(P.cats)) { const m = await pick("¿Sobre quién?", b.members.filter((m2) => alive(m2) && !m2.system.camp.miss && (u.who !== "ally" || m2.id !== a.id)).map((m2) => ({ value: m2, label: m2.name, img: m2.img })), { g: "sg" }); if (!m) return; to = m; }
  if (u.choose === "stat") { stat = await pick("Elige una mejora", u.list.map(([k, v]) => ({ value: [k, v], label: `${sign(v)} ${STAT[k][1]}` })), { g: "sg" }); if (!stat) return; }
  const parts = castParts(a, p, { out: true }), r = await d20("sg"), c = R.cast({ game: "sg", die: r.fgDie, bonus: parts.reduce((n, [, v]) => n + v, 0), cn: q.cn });
  await say({ actor: a, title: c.ok ? `En trance: ${p.name}` : `${p.name} falla`, img: p.img, tone: c.ok ? "spell" : "fizzle", rolls: [r], body: `${line(a.name, r.fgDie, parts, c.raw, c.ok ? "win" : "lose")}<p class="fg-tn">${GAMES.sg.cn} ${q.cn}: <b>${c.ok ? "éxito" : "fallo"}</b></p>${c.ok && q.strain ? `<p class="fg-dmg">${esc(a.name)} empieza con ${q.strain} menos de Salud por la tensión.</p>` : ""}` });
  if (!c.ok) return;
  if (q.strain) await a.update({ "system.health.value": a.system.health.value - q.strain });
  if (u.extra) return a.update({ "system.state.extraNext": 1 });
  if (u.token) return a.update({ "system.state.fortune": true });
  const { mods = {}, until = "", ...data } = u.eff ?? {};
  await giveEffect(to, effectItem("sg", p.system.slug, { name: p.name, img: p.img, mods: stat ? { [stat[0]]: stat[1] } : mods, until, data: { ...data, pre: true }, source: a.id, power: p.system.slug, cats: p.system.cats }));
}

/* ───────── Después de la partida ───────── */
const ENCH = { enchantMelee: ["fight", "Combate"], enchantBow: ["shoot", "Disparo"], encantarArmadura: ["armour", "Armadura"] };
const wornOf = (m) => m.gear((i) => i.system.props.body)[0] ?? m.gear((i) => i.system.base === "escudo")[0] ?? null;
const targetOf = (m, k) => (k === "enchantMelee" ? m.system.weapon : k === "enchantBow" ? m.gear((i) => i.system.weapon.bow)[0] : wornOf(m)) ?? null;
/** Encantamientos que Imbuir puede fijar: los activos y, en la primera edición, los que se lancen ahora. */
export function embedOptions(b, a) {
  const g = b.system.game, out = [];
  for (const m of b.members.filter(alive)) {
    for (const e of m.effectsOf) { const i = ENCH[e.system.key] && targetOf(m, e.system.key); if (i) out.push({ value: { m, i, k: e.system.key, e }, label: `${i.name} de ${m.name}`, img: i.img, hint: `Activo: +1 ${ENCH[e.system.key][1]}` }); }
    if (g !== "fg1") continue;
    for (const [slug, keys] of [["encantarArma", ["enchantMelee", "enchantBow"]], ["encantarArmadura", ["encantarArmadura"]]]) {
      const p = a.powers.find((x) => x.system.slug === slug);
      for (const k of p ? keys : []) { const i = targetOf(m, k); if (i && !m.effect(k)) out.push({ value: { m, i, k, cast: p }, label: `${i.name} de ${m.name}`, img: i.img, hint: `Lanzar antes ${p.name} (${p.system.cn}+): +1 ${ENCH[k][1]}` }); }
    }
  }
  return out;
}
/** El objeto encantado pasa a ser mágico para siempre. El equipo habitual se repone, así que la pieza mágica va a la bóveda. */
export async function embed(b, { m, i, k, e }) {
  const g = b.system.game, [stat, label] = ENCH[k], q = i.system;
  if (e) await m.deleteEmbeddedDocuments("Item", [e.id]);
  if (q.magic && !q.standard) { await i.update({ name: `${i.name}, +1 ${label}`, "system.bonus": { ...q.bonus, [stat]: (q.bonus[stat] ?? 0) + 1 }, "system.desc": `${q.desc} Imbuido: +1 ${label}.` }); return i.name; }
  const same = Object.values(TREASURES[g]).find((d) => d.system.base === q.base && ["arma", "armadura"].includes(d.system.kind) && JSON.stringify(d.system.bonus) === JSON.stringify({ [stat]: 1 })), base = gearData(g, q.base);
  const d = same ? structuredClone(same) : { ...base, name: `${base.name}, +1 ${label}`, system: { ...base.system, slug: `imbuido-${q.base}`, magic: true, buy: 0, sell: 0, bonus: { [stat]: 1 }, weapon: { ...base.system.weapon, ...(k === "enchantMelee" ? { magic: true } : {}) }, desc: `${base.system.desc} Además: +1 ${label}.` } };
  await b.createEmbeddedDocuments("Item", [{ ...d, system: { ...d.system, equipped: true, standard: false } }]);
  if (!q.standard) await i.delete();
  return d.name;
}
/** Poción de preservación: conserva a un muerto durante las cinco partidas siguientes. */
export async function preserve(b, i) {
  const l = b.members.filter((x) => x.system.camp.fate === "muerto" && x.system.camp.diedNow && !x.system.camp.preserved && x.system.role !== "lider");
  const m = l.length ? await pick(i.name, l.map((x) => ({ value: x, label: x.name, img: x.img })), { g: b.system.game }) : warn("Nadie, aparte del mago, ha muerto en la última partida.");
  if (!m) return false;
  await m.update({ "system.camp.preserved": 6 }); // una por esta partida, que aún hay que cerrar, y las cinco siguientes
  await say({ actor: m, title: `${m.name} queda preservado`, img: i.img, body: "<p>Hay cinco partidas para devolverle la vida con un elixir de vida o una Cura Milagrosa.</p>" });
  return true;
}
/** Jaula para arma: vuelve indestructible el arma elegida. */
export async function cage(b) {
  const l = b.members.filter(alive).flatMap((m) => m.items.filter((i) => i.type === "gear" && i.system.kind === "arma" && i.system.equipped && !i.system.props.indestructible && !i.system.props.oneGame).map((i) => ({ value: i, label: `${m.name}: ${i.name}`, img: i.img })));
  const i = l.length ? await pick("¿A qué arma?", l, { g: "sg" }) : warn("Todas las armas son ya indestructibles.");
  if (!i) return false;
  await i.update({ name: `${i.name} (enjaulada)`, "system.props.indestructible": true, "system.props.caged": true, "system.desc": `${i.system.desc} Indestructible.` });
  return true;
}
/** Trascendencia: un grimorio encontrado de la propia escuela, con sus ocho hechizos ya aprendidos, se cambia por este. */
export const canTranscend = (b, i) => { const w = b.leader; return i.system.kind === "grimorio" && !!i.system.props.found && !!w && POWER(b.system.game, i.system.props.spell)?.school === w.system.school && CAT[b.system.game].powers.filter((p) => p.school === w.system.school).every((p) => w.powers.some((x) => x.system.slug === p.slug)); };
export async function transcend(b, i) {
  if (!(await confirm("Trascendencia", `${esc(b.leader.name)} domina los ocho hechizos de su escuela. ¿Cambiar este grimorio por uno de Trascendencia?`, { g: b.system.game }))) return;
  await i.delete();
  await b.createEmbeddedDocuments("Item", [spellDoc(b.system.game, "grimorio", "trascendencia")]);
}
