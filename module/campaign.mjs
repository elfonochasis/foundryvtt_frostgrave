/** Campaña: preparación, supervivencia, hechizos fuera de la partida, experiencia, tesoros, mercado y banda. */
import { ID, GAMES, CAT, STAT, icon, esc, sign, SCHOOLS, BACKGROUNDS, POWER, SOLDIER, CREATURE, GEAR, TREASURES, penalty, randomSpell, soldierData, creatureData, casterData, powerData, gearData, treasureData, spellDoc, tradeDoc, injuryItem, potionByRoll, treasureRow, itemByRoll, spellPrices, improvement, apprenticeStats, traitItem, schoolName, KINDS } from "./config.mjs";
import * as R from "./rules.mjs";
import { ask, confirm, pick, say, d20, line, face, warn, setting } from "./ui.mjs";
import { up, addItems, delItems, asGM } from "./socket.mjs";
import { castParts, effectItem, giveEffect } from "./cast.mjs";
import { embedOptions, embed, offerLoot, locker, trance, preserve, cage, canTranscend, transcend } from "./special.mjs";
import { t as tr, registraDatos } from "./i18n.mjs";

const L = (b) => GAMES[b.system.game];
const has = (b, k) => b.system.upgrades.includes(k);
const alive = (m) => m.system.camp.fate !== "muerto";
export const recruit = async (data) => (game.user.isGM ? (await import("./match.mjs")).REMOTE.recruit(data) : asGM("call", { fn: "recruit", args: [data] }));
export const pay = async (b, n) => (b.system.gold < n ? (warn(`Faltan ${n - b.system.gold} ${L(b).cur}.`), false) : (await b.update({ "system.gold": b.system.gold - n }), true));
const vault = (b, docs) => b.createEmbeddedDocuments("Item", docs.map((d) => ({ ...d, system: { ...d.system, equipped: true, standard: false } })));
const medic = (b) => b.members.filter((m) => alive(m) && ["boticario", "medico"].includes(m.system.kind)).length;

/* ───────── Tamaño de la banda ───────── */
export function headcount(b) {
  const g = b.system.game, G = L(b), s = b.members.filter((m) => alive(m) && !m.system.temp && !m.system.role);
  const hounds = s.filter((m) => ["sabueso", "lobo"].includes(m.system.kind)).length;
  const max = G.soldiers + (g === "fg1" && b.system.base === "posada" ? 1 : 0) + (g === "fg2" && b.system.base === "posada" ? 1 : 0) + (g !== "sg" && has(b, "perrera") && hounds ? 1 : 0);
  return { n: s.length, max, spec: s.filter((m) => m.system.specialist).length, specMax: G.specialists + (has(b, "camarotes") ? 1 : 0) + (g === "fg2" && b.system.base === "posada" ? 1 : 0), field: G.soldiers };
}
export const hireCost = (b, base) => (base <= 0 ? base : Math.max(0, base + (b.system.game === "fg1" && b.system.base === "cerveceria" ? -5 : 0) + CAT[b.system.game].upgrades.filter((u) => has(b, u.slug)).reduce((n, u) => n + (u.fx.hire ?? 0), 0)));
export async function hire(b) {
  const g = b.system.game, h = headcount(b), l = CAT[g].soldiers;
  const extraDog = g !== "sg" && has(b, "perrera") && !b.members.some((m) => ["sabueso", "lobo"].includes(m.system.kind));
  const why = (s) => (h.n >= h.max && !(extraDog && s.slug === "sabueso") ? "banda completa" : s.spec && h.spec >= h.specMax ? tr("frostgrave.UI.MaximoDeEspecialistas") : hireCost(b, s.cost) > b.system.gold ? tr("frostgrave.UI.NoAlcanza") : "");
  const r = await ask(tr("frostgrave.UI.ReclutarGoldCur", { gold: b.system.gold, cur: L(b).cur }), `<p>${tr("frostgrave.UI.NDeMaxSoldadosP", { n: h.n, max: h.max, p: h.specMax < 90 ? tr("frostgrave.UI.SpecDeSpecmaxEspecialistas", { spec: h.spec, specMax: h.specMax }) : "" })}</p><div class="fg-opts">${l.map((s) => { const w = why(s); return `<label class="fg-opt${w ? " off" : ""}"><input type="radio" name="s" value="${s.slug}" ${w ? "disabled" : ""}><img src="${icon(s.img)}" alt=""><span><b>${esc(s.name)}${s.spec ? " ★" : ""}</b><small>${statLine(s.stats)}</small><small>${esc(s.gear.map((k) => GEAR(g, k).name).join(", ") || "Animal")}${w ? ` · ${w}` : ""}</small></span><i class="fg-price">${s.cost ? `${hireCost(b, s.cost)} ${L(b).cur}` : "gratis"}</i></label>`; }).join("")}</div><div class="fg-fields"><label>${tr("frostgrave.UI.Nombre")} <input type="text" name="n" placeholder="${tr("frostgrave.UI.Opcional")}"></label>${g === "sg" ? `<label class="chk"><input type="checkbox" name="robot"> ${tr("frostgrave.UI.EsUnRobot")}</label>` : ""}</div>`, { g, width: 560, buttons: [["ok", "Contratar"], ["no", "Cancelar"]] });
  if (r?.action !== "ok" || !r.s) return;
  const s = SOLDIER(g, r.s);
  if (b.system.debt > 0) return warn("Antes hay que saldar la deuda.");
  if (!(await pay(b, hireCost(b, s.cost)))) return;
  await recruit([soldierData(g, r.s, { band: b.id, name: r.n, robot: !!r.robot && !s.traits.includes("animal") })]);
}
export const statLine = (s) => Object.entries(STAT).map(([k, [l]]) => `${l} ${["fight", "shoot", "will"].includes(k) ? sign(s[k]) : s[k]}`).join(" · ");
export async function hireSecond(b) {
  const g = b.system.game, G = L(b), lead = b.leader;
  if (b.second) return warn(`Ya hay ${G.second.toLowerCase()}.`);
  if (b.members.some((m) => m.system.role === "segundo" && m.system.camp.preserved)) return warn("No puede contratar a otro mientras conserve al anterior.");
  if (!lead) return warn(`Falta el ${G.leader.toLowerCase()}.`);
  if (g === "sg") { const { CreatorApp } = await import("./creator.mjs"); return CreatorApp.second(b); }
  const cost = R.apprenticeCost(g, lead.system.level);
  if (!(await confirm(tr("frostgrave.UI.ContratarAprendiz"), `${tr("frostgrave.UI.Cuesta")} <b>${cost} CO</b>${tr("frostgrave.UI.Contratarlo")}`, { g })) || !(await pay(b, cost))) return;
  await recruit([casterData(g, "segundo", { name: tr("frostgrave.UI.Aprendiz"), school: lead.system.school, stats: apprenticeStats(g, lead.system.base), powers: lead.powers.map((p) => ({ name: p.name, type: "power", img: p.img, system: p.system.toObject?.() ?? { ...p.system } })), items: [gearData(g, "baston")], band: b.id })]);
}
/** El aprendiz sigue siempre el perfil real y los hechizos de su mago. */
export async function syncSecond(b) {
  const g = b.system.game, w = b.leader, a = b.second;
  if (g === "sg" || !w || !a) return;
  await a.update({ "system.base": apprenticeStats(g, w.system.base) });
  const mine = new Map(a.powers.map((p) => [p.system.slug, p])), upd = [], add = [];
  for (const p of w.powers) { const q = mine.get(p.system.slug); if (!q) add.push({ name: p.name, type: "power", img: p.img, system: p.system.toObject?.() ?? { ...p.system } }); else if (q.system.cn !== p.system.cn) upd.push({ _id: q.id, "system.cn": p.system.cn }); }
  if (upd.length) await a.updateEmbeddedDocuments("Item", upd);
  if (add.length) await a.createEmbeddedDocuments("Item", add);
}
export async function dismiss(b, m) {
  if (!(await confirm("Despedir", tr("frostgrave.UI.NameDejaLaPSusObjetos", { name: esc(m.name), p: L(b).band.toLowerCase(), p2: L(b).stash.toLowerCase() }), { g: b.system.game }))) return;
  const keep = m.items.filter((i) => i.type === "gear" && !i.system.standard && (i.system.magic || i.system.kind === "pocion")).map((i) => i.toObject());
  if (keep.length) await vault(b, keep);
  await m.delete();
}
/** Asciende al segundo cuando el líder ha muerto. */
export async function promote(b) {
  const g = b.system.game, G = L(b), old = b.members.find((m) => m.system.role === "lider"), s = b.second;
  if (!s) return warn(`No hay ${G.second.toLowerCase()} al que ascender.`);
  const lvl = old?.system.level ?? 0;
  if (g === "sg") {
    if (s.system.level < 10) return warn("Solo puede ascender un primer oficial de nivel 10 o más.");
    if (!(await confirm(tr("frostgrave.UI.NuevoCapitan"), tr("frostgrave.UI.NameTomaElMandoYGana", { name: esc(s.name) }), { g }))) return;
    if (old) await old.delete();
    await s.update({ "system.role": "lider", "system.slots": G.leaderSlots });
    for (let i = 0; i < 5; i++) await gainSG(b, s, true);
    return;
  }
  if (lvl < G.promote) return warn(`Hace falta que el mago fuera de nivel ${G.promote} o más. Crea un mago y una banda nuevos.`);
  if (!(await confirm(tr("frostgrave.UI.NuevoMago"), tr("frostgrave.UI.NameSeConvierteEnMagoDe", { name: esc(s.name), promoteDrop: lvl - G.promoteDrop }), { g }))) return;
  if (old) await old.delete();
  await s.update({ "system.role": "lider", "system.level": lvl - G.promoteDrop, "system.slots": G.leaderSlots });
}

/* ───────── Objetos entre la bóveda y las figuras ───────── */
const free = (m) => m.system.slots - m.system.slotsUsed;
export function canCarry(m, i) {
  const s = m.system, q = i.system, g = s.game, wear = q.kind === "arma" || q.kind === "armadura";
  if (q.game !== g) return tr("frostgrave.UI.EsDeOtraAmbientacion");
  if (q.kind === "grimorio" || ["mercancia", "secreto", "informacion"].includes(q.kind) || q.props.ship) return tr("frostgrave.UI.SeQuedaEnLaBase");
  if (m.type === "creature") return q.props.construct && m.has("constructo") && s.kind !== "constructoP" ? "" : tr("frostgrave.UI.LasCriaturasNoLlevanObjetos");
  if (!s.slots) return tr("frostgrave.UI.NoPuedeLlevarObjetos");
  if (q.kind === "artefacto" && !s.role) return tr("frostgrave.UI.SoloLoLlevanLosOficiales");
  if (q.props.leader && !s.role) return tr("frostgrave.UI.SoloLoLlevanLosOficiales");
  if (m.type === "soldier" && wear && !m.items.some((x) => x.system.standard && x.system.base === q.base) && !(q.base === "escopeta" && m.items.some((x) => x.system.base === "carabina"))) return tr("frostgrave.UI.NoUsaEseTipoDeEquipo");
  if (m.type === "soldier" && q.props.needs && !m.items.some((x) => x.system.base === q.props.needs)) return tr("frostgrave.UI.NoUsaEseTipoDeEquipo");
  if (m.type === "caster" && g !== "sg" && (q.props.noCaster || ["escudo", "armaduraLigera", "armaduraPesada"].includes(q.base))) return tr("frostgrave.UI.LosPracticantesArcanosNoLlevanArmadura");
  if (q.kind === "armadura" && q.props.body && m.type === "caster" && m.items.some((x) => x.system.props?.body)) return tr("frostgrave.UI.YaLlevaUnaArmadura");
  if (q.props.pool || q.kind === "pergamino") if (m.type !== "caster") return tr("frostgrave.UI.NoLeSirve");
  if (q.magic && m.items.some((x) => x.type === "gear" && x.system.magic && !x.system.standard && x.system.slug === q.slug && q.kind !== "pocion")) return "ya lleva uno igual";
  const cost = m.type === "soldier" ? Math.min(1, q.slots) : q.slots;
  const knife = m.type === "caster" && ["daga", "cuchillo"].includes(q.base) && !q.magic && !m.items.some((x) => ["daga", "cuchillo"].includes(x.system.base)) && g !== "fg1";
  if (cost > free(m) && !knife) return tr("frostgrave.UI.NoLeQuedanHuecos");
  return "";
}
export async function giveItem(b, i, m) {
  const why = canCarry(m, i);
  if (why) return warn(`${m.name}: ${why}.`);
  const o = i.toObject();
  delete o._id;
  o.system.equipped = true;
  if (m.type === "soldier") { o.system.slots = Math.min(1, o.system.slots); if (["arma", "armadura"].includes(o.system.kind)) { const old = m.items.find((x) => x.system.standard && x.system.equipped && (x.system.base === o.system.base || (o.system.base === "escopeta" && x.system.base === "carabina"))); if (old) await old.update({ "system.equipped": false }); } }
  await m.createEmbeddedDocuments("Item", [o]);
  await i.delete();
}
export async function stash(b, i) {
  const m = i.parent, o = i.toObject();
  delete o._id;
  if (i.system.standard) return warn("Es su equipo habitual.");
  if (o.system.magic || o.system.props.caged || ["pocion", "pergamino"].includes(o.system.kind)) { if (o.system.weapon.quiver !== undefined || CAT[o.system.game]) o.system.slots = TREASURES[o.system.game][o.system.slug]?.system.slots ?? o.system.slots; await vault(b, [o]); }
  const old = m.items.find((x) => x.system.standard && !x.system.equipped && x.system.base === o.system.base);
  if (old) await old.update({ "system.equipped": true });
  await i.delete();
}
export async function giveDialog(b, i) {
  const m = await pick(tr("frostgrave.UI.QuienLlevaName", { name: i.name }), b.members.filter(alive).map((x) => { const w = canCarry(x, i); return { value: x, label: x.name, img: x.img, hint: w || `${Math.max(0, free(x))} huecos libres`, disabled: !!w }; }), { g: b.system.game });
  if (m) await giveItem(b, i, m);
}
/** Equipo general gratuito para el líder y su segundo. */
export async function armory(m) {
  const g = m.system.game, l = CAT[g].gear.filter((x) => !x.data.noCaster), G = GAMES[g];
  const r = await pick(tr("frostgrave.UI.EquipoGeneralMHuecosLibres", { m: free(m) }), l.map((x) => { const d = { system: gearData(g, x.slug).system }, w = canCarry(m, d); return { value: x.slug, label: `${x.name}${x.data.slots > 1 ? ` (${x.data.slots} huecos)` : ""}`, img: icon(x.img), hint: w || x.desc, disabled: !!w }; }), { g, intro: g === "fg1" ? tr("frostgrave.UI.ElPrimerBastonOArmaDe") : tr("frostgrave.UI.SinCosteSoloOcupaHuecosPuede"), width: 520 });
  if (!r) return;
  if (g === "fg1" && m.items.some((i) => i.system.kind === "arma" && ["baston", "armaMano"].includes(i.system.base)) && m.band && !(await pay(m.band, 5))) return;
  await m.createEmbeddedDocuments("Item", [gearData(g, r)]);
  void G;
}

/* ───────── Antes de la partida ───────── */
export async function prepare(b) {
  const g = b.system.game, G = L(b);
  if (b.system.stage) return warn("Antes hay que cerrar la partida anterior.");
  let gold = b.system.gold;
  const notes = [];
  for (const m of b.members.filter(alive)) {
    const s = m.system, u = { "system.state": { poisoned: false, stunned: false, hurt: false, out: false, left: false, banked: false, extraNext: 0, fortune: false, puppet: false, loot: [] }, "system.act": { turn: 0, left: 0, total: 0, moves: 0, other: 0, spells: 0, moved: false, shot: false, cleared: false, charged: false, done: false, shotTurn: 0, kills: 0, inches: 0 }, "system.control": "" };
    const old = m.effectsOf.filter((e) => !(e.system.data.keep || e.system.data.pre)).map((e) => e.id);
    if (old.length) await m.deleteEmbeddedDocuments("Item", old);
    for (const i of m.items.filter((x) => x.type === "gear")) { const q = {}; if (i.system.uses.max && !i.system.props.consumable && !i.system.props.once && i.system.uses.value < i.system.uses.max && !i.system.props.ablative) q["system.uses.value"] = i.system.uses.max; if (i.system.broken || i.system.jammed || !i.system.loaded || i.system.empDmg) Object.assign(q, { "system.broken": false, "system.jammed": false, "system.loaded": true, "system.empDmg": false }); if (Object.keys(q).length) await i.update(q); }
    for (const p of m.powers) if (p.system.forgotten || p.system.lastTurn) await p.update({ "system.forgotten": false, "system.lastTurn": 0, "system.streak": 0 });
    let hp = m.system.health.max;
    const nag = m.items.filter((i) => i.type === "injury" && i.system.slug === "molesta").length;
    if (nag && !s.camp.miss) {
      const cost = Math.max(0, (nag > 1 ? 40 : 30) - 10 * (g === "fg2" ? medic(b) : Math.min(1, medic(b))) - (s.role === "lider" && has(b, "sarcofago") ? 10 : 0)), pen = nag > 1 ? 4 : 3;
      if (gold >= cost && (await confirm(tr("frostgrave.UI.LesionMolesta"), `${tr("frostgrave.UI.NameNecesitaTratamiento", { name: esc(m.name) })} <b>${cost} ${G.cur}</b>${tr("frostgrave.UI.OEmpiezaConPenDeSalud", { pen })}`, { g }))) { gold -= cost; notes.push(`${m.name}: tratamiento, ${cost} ${G.cur}.`); } else { hp -= pen; notes.push(tr("frostgrave.UI.NameEmpiezaConPenDeSalud", { name: m.name, pen })); }
    }
    if (s.camp.half) { hp = Math.floor(hp / 2); u["system.camp.half"] = false; notes.push(`${m.name} empieza a media Salud.`); }
    const suit = m.items.find((i) => i.type === "gear" && i.system.props?.upkeep && i.system.equipped);
    if (suit && !s.camp.miss) { const c = suit.system.props.upkeep, freeSuit = (b.system.last.freeSuits ?? 0) > 0; if (freeSuit) { await b.update({ "system.last": { ...b.system.last, freeSuits: b.system.last.freeSuits - 1 } }); notes.push(tr("frostgrave.UI.NameMantenimientoCubiertoPorLaArmeria", { name: m.name })); } else if (gold >= c && (await confirm("Mantenimiento", `${tr("frostgrave.UI.ArmaduraDeCombateDeName", { name: esc(m.name) })} <b>${c} cr</b>${tr("frostgrave.UI.Pagar")}`, { g }))) { gold -= c; notes.push(`${m.name}: mantenimiento, ${c} cr.`); } else { u["system.camp.fate"] = m.type === "soldier" ? "reserva" : s.camp.fate; if (m.type !== "soldier") await suit.update({ "system.equipped": false }); notes.push(tr("frostgrave.UI.NameSinMantenimientoP", { name: m.name, p: m.type === "soldier" ? tr("frostgrave.UI.SeQuedaEnLaNave") : tr("frostgrave.UI.DejaLaArmadura") })); } }
    u["system.health.value"] = Math.max(1, hp);
    await m.update(u);
  }
  const armed = await locker(b);
  if (armed) notes.push(armed);
  await b.update({ "system.gold": gold, "system.last": { ...b.system.last, prep: true, cast: [], scope: false, reveal: 0, secret: false } });
  await say({ actor: b, title: tr("frostgrave.UI.NameSePrepara", { name: b.name }), img: b.img, body: notes.length ? `<ul>${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : `<p>${tr("frostgrave.UI.TodosAPunto")}</p>` });
}
/** Hechizos y poderes fuera de la partida: una vez por figura y hechizo, sin potenciar ni sufrir daño. */
export async function outCast(b, a, p, when, scroll = null) {
  const g = b.system.game, q = p.system, P = POWER(g, q.slug), u = P.auto, key = `${a.id}-${q.slug}-${when}`, G = L(b);
  if (!scroll && (b.system.last.cast ?? []).includes(key)) return warn(`${a.name} ya lo ha intentado.`);
  if (u.leaderOnly && a.system.role !== "lider") return warn(`Solo puede usarlo el ${G.leader.toLowerCase()}.`);
  if (["absorber"].includes(q.slug) && a.system.state.out) return warn("No puede si quedó con Salud 0.");
  if (when === "A" && !alive(a)) return warn("Ha muerto.");
  const parts = castParts(a, p, { out: true });
  if (u.reveal1 && b.system.last.secret) return warn("Solo un tesoro adicional por banda y partida.");
  let choice = null, extra = 0;
  if (u.embed) { const l = embedOptions(b, a); if (!l.length) return warn("No queda ningún arma ni armadura encantada que fijar."); choice = await pick(p.name, l, { g, width: 520 }); if (!choice) return; }
  const members = b.members.filter(alive);
  if (u.recruit) { choice = await pick(p.name, u.recruit.map((k, i) => ({ value: k, label: CREATURE(g, k).name, img: icon(CREATURE(g, k).img), hint: `${statLine(CREATURE(g, k).stats)}${u.pen?.[i] ? tr("frostgrave.UI.IALaTirada", { i: u.pen[i] }) : ""}` })), { g }); if (!choice) return; extra = u.pen?.[u.recruit.indexOf(choice)] ?? 0; const h = headcount(b); if (h.n >= h.max && !(choice === "lobo" && has(b, "perrera"))) return warn("No queda sitio en la banda.");
    if (g === "fg2" && choice === "constructoG" && h.spec >= h.specMax) return warn("Los constructos grandes son especialistas y ya hay el máximo."); if (q.slug === "companeroAnimal" && members.some((m) => m.getFlag(ID, "companion") === a.id)) return warn("Ya tiene un compañero animal."); }
  if (u.brew) { const l = Object.values(TREASURES[g]).filter((x) => x.system.kind === "pocion" && x.system.slug !== (g === "fg1" ? "pVida" : "") && (!x.system.props.greater || a.system.role === "lider")); choice = await pick(p.name, l.map((x) => ({ value: x, label: x.name, img: x.img, hint: `${x.system.desc}${x.system.props.greater ? tr("frostgrave.UI.Mayor4YIngredientsCoEn", { ingredients: x.system.props.ingredients }) : ""}`, disabled: x.system.props.greater && x.system.props.ingredients > b.system.gold })), { g, width: 540 }); if (!choice) return; if (choice.system.props.greater) { extra = -4; if (!(await pay(b, choice.system.props.ingredients))) return; } }
  if (u.scroll) { const known = a.powers.map((x) => x.system.slug), gr = g === "fg2" ? b.items.filter((i) => i.system.kind === "grimorio").map((i) => i.system.props.spell) : []; choice = await pick(p.name, [...new Set([...known, ...gr])].map((k) => ({ value: k, label: POWER(g, k).name })), { g }); if (!choice) return; }
  if (u.grimoire) { choice = await pick(p.name, a.powers.filter((x) => x.system.slug !== "crearGrimorio").map((x) => ({ value: x, label: `${x.name} (${x.system.cn}+)` })), { g }); if (!choice) return; }
  if (u.cure) {
    const inj = members.filter((m) => m.items.some((i) => i.type === "injury")), dead = b.members.filter((m) => m.system.camp.fate === "muerto" && (m.system.camp.diedNow || m.system.camp.preserved)), hurt = members.filter((m) => m.system.camp.miss || m.system.camp.half);
    const o = u.cure === "life" ? dead.map((m) => ({ value: { m, k: "vida" }, label: m.name, img: m.img, hint: tr("frostgrave.UI.DevolverALaVida") })) : u.cure === "one" ? inj.flatMap((m) => [...new Set(m.items.filter((i) => i.type === "injury").map((i) => i.system.slug))].map((k) => ({ value: { m, k: "una", s: k }, label: `${m.name}: ${m.items.find((i) => i.system.slug === k).name}`, img: m.img }))) : [...inj.map((m) => ({ value: { m, k: "todas" }, label: m.name, img: m.img, hint: tr("frostgrave.UI.CurarTodasSusLesiones") })), ...hurt.map((m) => ({ value: { m, k: "grave" }, label: m.name, img: m.img, hint: tr("frostgrave.UI.CurarSuHeridaGrave") })), ...(scroll ? [] : dead.map((m) => ({ value: { m, k: "vida" }, label: m.name, img: m.img, hint: tr("frostgrave.UI.Resucitar4") })))];
    if (!o.length) return warn("No hay nadie a quien curar.");
    choice = await pick(p.name, o, { g });
    if (!choice) return;
    if (u.cure === "all" && choice.k === "vida") extra = -4;
  }
  if (u.illusion || u.robot) { choice = await pick(p.name, CAT[g].soldiers.filter((x) => (u.robot ? x.slug !== "blindado" && !x.noSlot : g !== "fg2" || x.slug !== "boticario")).map((x) => ({ value: x.slug, label: x.name, img: icon(x.img), hint: statLine(x.stats) })), { g }); if (!choice) return; if (u.robot) { const h = headcount(b); if (h.n >= h.max || (SOLDIER(g, choice).spec && h.spec >= h.specMax)) return warn("No queda sitio."); } }
  if (u.rewire) { const l = members.filter((m) => m.has("robot") && !m.system.state.rewired && !m.system.role); if (!l.length) return warn("No hay robots que recablear."); const m = await pick(p.name, l.map((x) => ({ value: x, label: x.name, img: x.img })), { g }), k = m && (await pick("Mejora", ["move", "fight", "armour"].map((x) => ({ value: x, label: `+1 ${STAT[x][1]}` })), { g })); if (!k) return; choice = { m, k }; }
  if (u.many) { const r = await ask(p.name, `<p>${tr("frostgrave.UI.EligeHastaMany", { many: u.many })}</p><div class="fg-opts">${members.map((m) => `<label class="fg-opt"><input type="checkbox" data-list="1" name="ids" value="${m.id}"><img src="${esc(m.img)}" alt=""><span><b>${esc(m.name)}</b></span></label>`).join("")}</div>`, { g }); if (r?.action !== "ok") return; choice = (r.ids ?? []).slice(0, u.many); }
  if (u.eff?.guided) { const l = members.filter((m) => m.has("robot")); choice = await pick(p.name, l.map((m) => ({ value: m.id, label: m.name, img: m.img })), { g }); if (!choice) return; }
  if (u.choose) { choice = await pick(p.name, u.choose === "trait" ? u.list.map((k) => ({ value: k, label: CAT[g].traits[k][0], hint: CAT[g].traits[k][1] })) : [], { g }); if (!choice) return; }
  if (u.haggle) { choice = true; }
  if (extra) parts.push([tr("frostgrave.UI.DificultadAdicional"), extra]);
  const roll = async (cn, ps) => { const r = await d20(g); return { r, ...R.cast({ game: g, die: r.fgDie, bonus: ps.reduce((n, [, v]) => n + v, 0), cn }) }; };
  const x = scroll ? null : await roll(q.cn, parts), rolls = x ? [x.r] : [];
  let ok = x?.ok ?? true, body = x ? `${line(a.name, x.r.fgDie, parts, x.raw, ok ? "win" : "lose")}<p class="fg-tn">${G.cn} ${q.cn}: <b>${ok ? tr("frostgrave.UI.Exito") : "fallo"}</b></p>` : `<p class="fg-tn">${tr("frostgrave.UI.LanzamientoAutomaticoConElPergamino")}</p>`;
  const spare = !ok && choice?.k !== "vida" && [...a.items, ...b.items].find((i) => i.type === "gear" && i.system.kind === "pergamino" && i.system.props.spell === q.slug);
  if (spare && (await confirm(`${p.name} falla`, tr("frostgrave.UI.GastarSuPergaminoParaQueTenga"), { g }))) { await spare.delete(); ok = true; body += `<p>${tr("frostgrave.UI.ElPergaminoLoSalva")}</p>`; }
  if (ok && (u.grimoire || choice?.cast)) { const E = u.grimoire ? choice : choice.cast, y = await roll(E.system.cn, castParts(a, E, { out: true })); rolls.push(y.r); ok = y.ok; body += `${line(E.name, y.r.fgDie, castParts(a, E, { out: true }), y.raw, ok ? "win" : "lose")}<p class="fg-tn">${G.cn} ${E.system.cn}: <b>${ok ? tr("frostgrave.UI.Exito") : "fallo"}</b></p>`; }
  if (scroll) await scroll.delete(); else await b.update({ "system.last": { ...b.system.last, cast: [...(b.system.last.cast ?? []), key] } });
  await say({ actor: a, title: ok ? p.name : `${p.name} falla`, img: p.img, tone: ok ? "spell" : "fizzle", body: `${body}${ok ? `<p>${esc(q.desc)}</p>` : ""}`, rolls });
  if (!ok) return;
  if (u.embed) return say({ actor: a, title: `${await embed(b, choice)}: encantamiento permanente`, img: p.img, body: `<p>${choice.i.system?.standard ? tr("frostgrave.UI.LaPiezaQuedaEnLaP", { p: G.stash.toLowerCase(), name: esc(choice.m.name) }) : tr("frostgrave.UI.YaEsUnObjetoMagico")}</p>` });
  if (u.reveal1 || u.fools) { if (u.reveal1) await b.update({ "system.last": { ...b.system.last, secret: true } }); return offerLoot(b, a, p); }
  if (u.reveal2) return b.update({ "system.last": { ...b.system.last, reveal: (b.system.last.reveal ?? 0) + 1 } });
  if (u.trance) return trance(b, a);
  if (u.win) return say({ actor: a, title: tr("frostgrave.UI.NameTrasciendeYGanaLaCampana", { name: a.name }), img: p.img, tone: "loot", body: `<p>${tr("frostgrave.UI.DecididEntreTodosSiLaCampana")}</p>` });
  if (u.recruit) { const [id] = await recruit([{ ...withWill(creatureData(g, choice, { band: b.id }), u.will ?? 0), flags: { [ID]: { companion: q.slug === "companeroAnimal" ? a.id : "" } } }]); return id; }
  if (u.brew) return vault(b, [structuredClone(choice)]);
  if (u.scroll) return vault(b, [spellDoc(g, "pergamino", choice)]);
  if (u.grimoire) return vault(b, [spellDoc(g, "grimorio", choice.system.slug)]);
  if (u.xp) return b.update({ "system.xp": b.system.xp + u.xp });
  if (u.cure) return cure(choice);
  if (u.illusion) return recruit([soldierData(g, choice, { band: b.id, illusion: true, temp: true, name: `${SOLDIER(g, choice).name} ilusorio` })]);
  if (u.robot) return recruit([soldierData(g, choice, { band: b.id, robot: true })]);
  if (u.summon) return recruit([{ ...creatureData(g, u.summon.who, { band: b.id, temp: true }), prototypeToken: { ...creatureData(g, u.summon.who).prototypeToken, actorLink: true, disposition: 1 } }]);
  if (u.rewire) return choice.m.update({ [`system.base.${choice.k}`]: choice.m.system.base[choice.k] + 1, "system.base.will": choice.m.system.base.will - 1, "system.state.rewired": true });
  if (u.haggle) return b.update({ "system.last": { ...b.system.last, haggle: true } });
  if (u.token === "soborno") return b.update({ "system.bribe": true });
  if (q.slug === "armeria") { const two = has(b, "armamento"); const k = await pick(tr("frostgrave.UI.Armeria"), [{ value: "suit", label: tr("frostgrave.UI.ArmaduraDeCombateSinMantenimientoP", { p: two ? " (hasta dos)" : "" }) }, { value: "gun", label: tr("frostgrave.UI.ArmaNormalCon1AlDano", { p: two ? " (dos)" : "" }) }], { g }); if (k === "suit") return b.update({ "system.last": { ...b.system.last, freeSuits: two ? 2 : 1 } }); if (k) for (let i = 0; i < (two ? 2 : 1); i++) await tuneGun(b); return; }
  if (u.eff || u.choose) {
    const { mods = {}, ...data } = u.eff ?? {}, to = u.many ? choice.map((i) => game.actors.get(i)) : u.eff?.guided ? [game.actors.get(choice)] : [a];
    for (const m of to) await giveEffect(m, effectItem(g, q.slug, { name: p.name, img: p.img, mods, data: { ...data, pre: true, ...(u.choose ? { trait: choice } : {}) }, source: a.id, power: q.slug, cats: q.cats }));
    if (q.slug === "placas") await a.update({ "system.health.value": Math.max(1, a.system.health.value - 2) });
    if (q.slug === "familiar") await a.update({ "system.health.value": a.system.health.value + 2 });
  }
}
/** Arma normal con +1 al daño solo para la próxima partida. */
export async function tuneGun(b) {
  const l = b.members.filter((m) => alive(m)).flatMap((m) => m.items.filter((i) => i.type === "gear" && !i.system.magic && ["pistola", "carabina", "escopeta"].includes(i.system.base)).map((i) => ({ value: m, label: `${m.name}: ${i.name}`, img: m.img })));
  const m = await pick(tr("frostgrave.UI.QueArmaSeMejora"), l, { g: "sg" });
  if (m) await giveEffect(m, effectItem("sg", "arma-ajustada", { name: tr("frostgrave.UI.ArmaAjustada"), img: icon("bullets"), data: { pre: true }, mods: { dmg: 1 }, desc: tr("frostgrave.UI.N1AlDanoDuranteLaProxima") }));
}
const withWill = (d, n) => { d.system.base.will += n; return d; };
async function cure({ m, k, s }) {
  if (k === "vida") return m.update({ "system.camp": { fate: "", miss: 0, half: false, diedNow: false, preserved: 0 } });
  if (k === "grave") return m.update({ "system.camp.miss": 0, "system.camp.half": false, "system.camp.fate": "" });
  const ids = m.items.filter((i) => i.type === "injury" && (k === "todas" || i.system.slug === s)).map((i) => i.id);
  return m.deleteEmbeddedDocuments("Item", ids);
}

/* ───────── Tras la partida ───────── */
export async function survival(b, m) {
  const g = b.system.game, G = L(b), lead = !!m.system.role, r = await d20(g), rolls = [r];
  let die = r.fgDie, res = R.tier(CAT[g].survival[lead ? "lider" : "soldado"], die)[2];
  if (g !== "fg1" && m.system.role === "lider" && res !== "ok" && R.tier(CAT[g].survival.lider, die + 1)[2] !== res && (await confirm("Supervivencia", `${tr("frostgrave.UI.HaSacadoUn")} <b>${die}</b> ${tr("frostgrave.UI.PSumar1YQuedarseCon", { p: esc(FATE[res]), p2: esc(FATE[R.tier(CAT[g].survival.lider, die + 1)[2]]) })}`, { g }))) { die++; res = R.tier(CAT[g].survival.lider, die)[2]; }
  if (g === "sg" && !lead && res !== "ok" && has(b, "medica") && medic(b) && !b.system.last.suite && (await confirm(tr("frostgrave.UI.SuiteMedica"), tr("frostgrave.UI.NameHaSacadoDiePRepetir", { name: esc(m.name), die, p: esc(FATE[res]) }), { g }))) { const q = await d20(g); rolls.push(q); die = q.fgDie; res = R.tier(CAT[g].survival.soldado, die)[2]; await b.update({ "system.last": { ...b.system.last, suite: true } }); }
  let extra = "", u = { "system.state.out": false, "system.camp.fate": "", "system.health.value": m.system.health.max };
  if (res === "muerto") { u["system.camp"] = { fate: "muerto", diedNow: true }; u["system.state.out"] = true; const lost = m.items.filter((i) => i.type === "gear" && !i.system.standard).map((i) => i.id); if (lost.length) await m.deleteEmbeddedDocuments("Item", lost); }
  if (res === "grave") {
    if (!lead) { if (g === "sg") { u["system.camp.half"] = true; extra = tr("frostgrave.UI.EmpezaraLaProximaPartidaAMedia"); } else { u["system.camp.miss"] = 1; extra = tr("frostgrave.UI.SePerderaLaProximaPartida"); } }
    else if (m.system.role === "lider" && has(b, "sarcofago")) extra = tr("frostgrave.UI.ElSarcofagoCurativoLoDejaComo");
    else {
      const med = medic(b) > 0, cost = { fg2: med ? 50 : 150, fg1: med ? 75 : 100, sg: med ? 50 : 100 }[g];
      if (await confirm(tr("frostgrave.UI.HeridaGrave"), `${tr("frostgrave.UI.TratarANameCuesta", { name: esc(m.name) })} <b>${cost} ${G.cur}</b>${tr("frostgrave.UI.PSiNoP2Pagar", { p: b.system.gold < cost ? tr("frostgrave.UI.ContraeriasUnaDeudaDeGold", { gold: cost - b.system.gold }) : "", p2: g === "sg" ? tr("frostgrave.UI.EmpiezaLaProximaPartidaAMedia") : tr("frostgrave.UI.SePierdeLaProximaPartida") })}`, { g })) { const pays = Math.min(cost, b.system.gold); await b.update({ "system.gold": b.system.gold - pays, "system.debt": b.system.debt + cost - pays }); extra = tr("frostgrave.UI.TratamientoCostCur", { cost, cur: G.cur }); }
      else if (g === "sg") { u["system.camp.half"] = true; extra = tr("frostgrave.UI.EmpezaraAMediaSalud"); } else { u["system.camp.miss"] = 1; extra = tr("frostgrave.UI.SePerderaLaProximaPartida"); }
    }
  }
  if (res === "pelos") { const lost = m.items.filter((i) => i.type === "gear" && (g === "fg1" || i.system.magic || i.system.kind === "pocion")).map((i) => i.id); if (lost.length) await m.deleteEmbeddedDocuments("Item", lost); extra = tr("frostgrave.UI.PierdeLoQueLlevabaP", { p: g === "fg1" ? "" : tr("frostgrave.UI.ElEquipoGeneralSeReponeGratis") }); }
  if (res === "lesion") {
    let row = null;
    for (let i = 0; i < 30 && !row; i++) { const q = await d20(g); rolls.push(q); const c = CAT[g].injuries.find((x) => q.fgDie >= x[2] && q.fgDie <= x[3]); if (m.items.filter((z) => z.type === "injury" && z.system.slug === c[0]).length < 2) row = c; }
    await m.createEmbeddedDocuments("Item", [injuryItem(g, row[0])]);
    extra = `${row[1]}: ${row[4]}`;
    if (row[0] === "ojo" && m.items.filter((z) => z.system.slug === "ojo").length >= 2) { if (g === "sg") { u["system.camp"] = { fate: "muerto", diedNow: true }; u["system.state.out"] = true; extra += tr("frostgrave.UI.HaQuedadoCiegoCuentaComoMuerto"); } else extra += tr("frostgrave.UI.HaQuedadoCiegoSoloCuraMilagrosa"); }
  }
  await m.update(u);
  await say({ actor: m, title: `${m.name}: ${FATE[res]}`, sub: "Supervivencia", img: icon(res === "muerto" ? "death-skull" : res === "ok" ? "heart-shield" : "arm-bandage"), tone: res === "muerto" ? "death" : "", rolls, body: `${face(die)}${extra ? `<p>${esc(extra)}</p>` : ""}` });
}
export const FATE = { muerto: "Muerto", grave: "Herido grave", ok: "Recuperación completa", lesion: "Lesión permanente", pelos: "Por los pelos" };
export function xpTotal(b) {
  const g = b.system.game, D = CAT[g].xp, t = b.system.tally ?? {};
  return { rows: D.rows.map(([k, v, l, max]) => ({ k, v, l, n: t[k] ?? 0, sum: Math.min(max ?? Infinity, v * (t[k] ?? 0)) })), extras: b.system.bonus, total: R.sumXP(D, t, b.system.bonus.map((x) => [x.xp, 1])), cap: D.cap };
}
export async function claimXP(b) {
  const x = xpTotal(b), lab = b.system.base === "laboratorio" ? 20 : 0;
  await b.update({ "system.xp": b.system.xp + x.total + lab, "system.last": { ...b.system.last, xp: true } });
  await say({ actor: b, title: tr("frostgrave.UI.LabDeExperiencia", { lab: x.total + lab }), sub: b.name, img: icon("laurel-crown"), body: `<table class="fg-table">${x.rows.filter((r) => r.n).map((r) => `<tr><td>${esc(r.l)} ×${r.n}</td><td>${r.sum}</td></tr>`).join("")}${x.extras.map((e) => `<tr><td>${esc(e.label)}</td><td>${e.xp}</td></tr>`).join("")}${lab ? `<tr><td>${tr("frostgrave.UI.Laboratorio")}</td><td>20</td></tr>` : ""}</table>${x.cap && x.total >= x.cap ? `<p>${tr("frostgrave.UI.MaximoDeCapPorPartida", { cap: x.cap })}</p>` : ""}` });
}
const STATS_UP = (g, s) => Object.entries(CAT[g].levelup).filter(([k]) => k in s).map(([k, max]) => ({ k, max, ok: s[k] < max }));
/** Sube un nivel al mago gastando 100 puntos de experiencia. */
export async function levelUp(b) {
  const g = b.system.game;
  if (b.system.xp < 100) return warn("Hacen falta 100 puntos de experiencia.");
  if (g === "sg") {
    const c = b.leader, s = b.second, o = [];
    if (c) o.push({ value: c, label: tr("frostgrave.UI.NameCapitanNivelLevel", { name: c.name, level: c.system.level }), img: c.img, disabled: !!s && c.system.level + 1 - s.system.level > 20, hint: s && c.system.level + 1 - s.system.level > 20 ? tr("frostgrave.UI.NoPuedeSuperarEnMasDe") : tr("frostgrave.UI.MejoraP", { p: IMP[improvement(c.system.level + 1)] }) });
    if (s) o.push({ value: s, label: `${s.name} (primer oficial, nivel ${s.system.level})`, img: s.img, disabled: !!c && c.system.level - (s.system.level + 1) < 5, hint: c && c.system.level - (s.system.level + 1) < 5 ? tr("frostgrave.UI.DebeQuedarAlMenos5Niveles") : tr("frostgrave.UI.MejoraP", { p: IMP[improvement(s.system.level + 1)] }) });
    const w = await pick(tr("frostgrave.UI.QuienSubeDeNivel"), o, { g });
    return w && gainSG(b, w);
  }
  const w = b.leader, s = w?.system;
  if (!w) return warn("No hay mago.");
  const statLock = (k) => (g === "fg2" ? b.system.improvedStat : s.camp.improved.includes(`s:${k}`)), spellLock = (p) => (g === "fg2" ? b.system.improvedSpell : s.camp.improved.includes(`p:${p.system.slug}`)) || s.camp.improved.includes(`n:${p.system.slug}`);
  const books = b.items.filter((i) => i.system.kind === "grimorio" && !w.powers.some((p) => p.system.slug === i.system.props.spell));
  const o = [
    ...STATS_UP(g, s.base).map(({ k, max, ok }) => ({ value: { t: "s", k }, label: `+1 ${STAT[k][1]}`, img: icon("upgrade"), hint: !ok ? tr("frostgrave.UI.MaximoAlcanzadoMax", { max }) : statLock(k) ? tr("frostgrave.UI.YaMejoradoTrasEstaPartida") : tr("frostgrave.UI.KPMaximoMax", { k: s.base[k], p: s.base[k] + 1, max }), disabled: !ok || statLock(k) })),
    ...books.map((i) => ({ value: { t: "b", i }, label: tr("frostgrave.UI.AprenderName", { name: POWER(g, i.system.props.spell).name }), img: i.img, hint: tr("frostgrave.UI.DificultadSchool", { school: POWER(g, i.system.props.spell).cn + penalty(s.school, POWER(g, i.system.props.spell).school) }) })),
    ...w.powers.map((p) => ({ value: { t: "p", p }, label: tr("frostgrave.UI.MejorarName", { name: p.name }), img: p.img, hint: p.system.cn <= 5 ? tr("frostgrave.UI.DificultadMinima") : spellLock(p) ? tr("frostgrave.UI.NoDisponibleHastaLaProximaPartida") : tr("frostgrave.UI.DificultadCnP", { cn: p.system.cn, p: p.system.cn - 1 }), disabled: p.system.cn <= 5 || spellLock(p) })),
  ];
  const v = await pick(tr("frostgrave.UI.NivelP", { p: s.level + 1 }), o, { g, width: 520 });
  if (!v) return;
  const upd = { "system.level": s.level + 1 }, bu = { "system.xp": b.system.xp - 100 };
  if (v.t === "s") { upd[`system.base.${v.k}`] = s.base[v.k] + 1; upd["system.camp.improved"] = [...s.camp.improved, `s:${v.k}`]; if (g === "fg2") bu["system.improvedStat"] = true; if (v.k === "health") upd["system.health.value"] = s.health.value + 1; }
  if (v.t === "p") { await v.p.update({ "system.cn": v.p.system.cn - 1 }); upd["system.camp.improved"] = [...s.camp.improved, `p:${v.p.system.slug}`]; if (g === "fg2") bu["system.improvedSpell"] = true; }
  if (v.t === "b") { const k = v.i.system.props.spell; await w.createEmbeddedDocuments("Item", [powerData(g, k, { own: s.school })]); await v.i.delete(); upd["system.camp.improved"] = [...s.camp.improved, `n:${k}`]; }
  await w.update(upd);
  await b.update(bu);
  await syncSecond(b);
  await say({ actor: w, title: tr("frostgrave.UI.NameAlcanzaElNivelLevel", { name: w.name, level: s.level }), img: icon("laurel-crown"), body: `<p>${esc(o.find((x) => x.value === v)?.label)}</p>` });
}
const IMP = { stat: "una característica", poder: "un poder nuevo", activacion: "bajar una activación", ambas: "un poder nuevo o una característica" };
async function gainSG(b, w, free_ = false) {
  const s = w.system, lvl = s.level + 1, kind = improvement(lvl), o = [];
  if (kind === "stat" || kind === "ambas") o.push(...STATS_UP("sg", s.base).map(({ k, max, ok }) => ({ value: { t: "s", k }, label: `+1 ${STAT[k][1]}`, img: icon("upgrade"), hint: ok ? tr("frostgrave.UI.KPMaximoMax", { k: s.base[k], p: s.base[k] + 1, max }) : tr("frostgrave.UI.MaximoAlcanzado"), disabled: !ok })));
  if (kind === "poder" || kind === "ambas") o.push(...CAT.sg.powers.filter((p) => !w.powers.some((x) => x.system.slug === p.slug)).map((p) => { const core = BACKGROUNDS[s.school]?.core.includes(p.slug); return { value: { t: "n", p, cn: p.cn + (core ? 0 : 2) }, label: `${p.name}${core ? " ★" : ""}`, img: icon("power-lightning"), hint: tr("frostgrave.UI.ActivacionPDesc", { p: p.cn + (core ? 0 : 2), desc: p.desc }) }; }));
  if (kind === "activacion") o.push(...w.powers.map((p) => { const lock = !free_ && s.camp.improved.includes(`p:${p.system.slug}`); return { value: { t: "p", p }, label: p.name, img: p.img, hint: p.system.cn <= 4 ? tr("frostgrave.UI.MinimoAlcanzado") : lock ? tr("frostgrave.UI.YaMejoradoTrasEstaPartida") : tr("frostgrave.UI.ActivacionCnP", { cn: p.system.cn, p: p.system.cn - 1 }), disabled: p.system.cn <= 4 || lock }; }));
  const v = await pick(`${w.name}, nivel ${lvl}: ${IMP[kind]}`, o, { g: "sg", width: 540 });
  if (!v) return false;
  const u = { "system.level": lvl };
  if (v.t === "s") { u[`system.base.${v.k}`] = s.base[v.k] + 1; if (v.k === "health") u["system.health.value"] = s.health.value + 1; }
  if (v.t === "p") { await v.p.update({ "system.cn": v.p.system.cn - 1 }); u["system.camp.improved"] = [...s.camp.improved, `p:${v.p.system.slug}`]; }
  if (v.t === "n") await w.createEmbeddedDocuments("Item", [powerData("sg", v.p.slug, { cn: v.cn })]);
  await w.update(u);
  if (!free_) await b.update({ "system.xp": b.system.xp - 100 });
  await say({ actor: w, title: tr("frostgrave.UI.NameAlcanzaElNivelLvl", { name: w.name, lvl }), img: icon("laurel-crown"), body: `<p>${esc(o.find((x) => x.value === v)?.label)}</p>` });
  return true;
}
export { gainSG };

/* ───────── Tesoro ───────── */
/** Convierte un resultado de tabla en coronas y objetos. */
async function open(g, row, kind, rolls, notes) {
  let gold = row.gc ?? 0;
  const docs = [], die = async () => { const r = await d20(g); rolls.push(r); return r.fgDie; };
  if (row.x) { const v = await die(); gold += v * row.x; notes.push(`${v} × ${row.x} = ${v * row.x} ${GAMES[g].cur}`); }
  for (let i = 0; i < (row.pocion ?? 0); i++) { let v = await die(); if (g === "fg2" && v >= 19) v = 20 + (await die()); docs.push(treasureData(g, potionByRoll(g, v))); }
  for (const k of ["pergamino", "grimorio"]) for (let i = 0; i < (row[k] ?? 0); i++) docs.push(spellDoc(g, k, randomSpell(g, await die(), await die())));
  for (const k of ["arma", "objeto", "tec1", "tec2", "artefacto"]) for (let i = 0; i < (row[k] ?? 0); i++) docs.push(await identify(g, treasureData(g, itemByRoll(g, k, await die())), die));
  if (row.info) docs.push(tradeDoc("informacion", row.info));
  if (row.secreto) docs.push(tradeDoc("secreto", row.secreto));
  if (row.comercio) docs.push(tradeDoc("mercancia", row.comercio));
  void kind;
  return { gold, docs };
}
/** Las varas y bastones de hechicería se atan a un hechizo al azar. */
export async function identify(g, d, die = async () => (await d20(g)).fgDie) {
  if (d.system.props?.castSpell && !d.system.props.spell) { const k = randomSpell(g, await die(), await die()); d.system.props.spell = k; d.name = `${d.name}: ${POWER(g, k).name}`; }
  if (d.system.slug === "tFrag" && (await pick(tr("frostgrave.UI.ArmaduraAntifragmentacion"), [{ value: "ligera", label: tr("frostgrave.UI.Ligera") }, { value: "pesada", label: tr("frostgrave.UI.Pesada") }], { g })) === "pesada") { d.system.mods = { armour: 2, move: -1 }; d.system.props.body = "pesada"; d.system.base = "armaduraPesada"; d.name += " (pesada)"; } else if (d.system.slug === "tFrag") { d.system.base = "armaduraLigera"; d.name += " (ligera)"; }
  return d;
}
export async function rollTreasure(b, n) {
  const g = b.system.game, x = b.system.secured[n], G = L(b);
  if (!x || x.done) return;
  const rolls = [], notes = [], kind = x.kind === "datos" ? "datos" : "fisico", first = async () => { const r = await d20(g); rolls.push(r); return r.fgDie; };
  let d = await first(), row = treasureRow(g, d, kind);
  const twice = g === "fg2" && x.kind === "central";
  if (!twice && b.system.last.reveal > 0 && (await confirm(tr("frostgrave.UI.RevelarSecreto"), `${tr("frostgrave.UI.HaSalidoUn")} <b>${d}</b>${tr("frostgrave.UI.PGastarUnRevelarSecretoPara", { p: esc(rowText(g, row)) })}`, { g }))) {
    await b.update({ "system.last": { ...b.system.last, reveal: b.system.last.reveal - 1 } });
    const e = await first(), other = treasureRow(g, e, kind);
    if (await pick(tr("frostgrave.UI.ConCualTeQuedas"), [{ value: 0, label: `${d}: ${rowText(g, row)}` }, { value: 1, label: `${e}: ${rowText(g, other)}` }], { g })) { d = e; row = other; }
  }
  if (twice && (await confirm(x.name, `${tr("frostgrave.UI.HaSalidoUn")} <b>${d}</b>${tr("frostgrave.UI.PRepetirLaTiradaYQuedarte", { p: esc(rowText(g, row)) })}`, { g }))) { d = await first(); row = treasureRow(g, d, kind); }
  const o = await open(g, row, kind, rolls, notes);
  for (const q of o.docs) if (q.system.kind === "grimorio") q.system.props.found = true;
  if (o.gold) await b.update({ "system.gold": b.system.gold + o.gold });
  if (o.docs.length) await vault(b, o.docs);
  const got = [o.gold ? `${o.gold} ${G.cur}` : "", ...o.docs.map((q) => q.name)].filter(Boolean);
  await b.update({ "system.secured": b.system.secured.map((y, i) => (i === n ? { ...y, done: true, got } : y)) });
  await say({ actor: b, title: x.name, sub: rowText(g, row), img: icon("open-treasure-chest"), rolls, tone: "loot", body: `${face(d)}${notes.map((t) => `<p>${esc(t)}</p>`).join("")}<ul class="fg-got">${o.gold ? `<li><img src="${icon("two-coins")}" alt="">${o.gold} ${G.cur}</li>` : ""}${o.docs.map((q) => `<li><img src="${esc(q.img)}" alt="">${esc(q.name)}</li>`).join("")}</ul>` });
}
export const rowText = (g, r) => [r.gc && `${r.gc} ${GAMES[g].cur}`, r.x && `1d20 × ${r.x} ${GAMES[g].cur}`, r.pocion && `${r.pocion} pociones`, r.pergamino && `${r.pergamino} pergamino${r.pergamino > 1 ? "s" : ""}`, r.arma && (g === "sg" ? "arma avanzada" : tr("frostgrave.UI.ArmaOArmaduraMagica")), r.objeto && tr("frostgrave.UI.ObjetoMagico"), r.grimorio && "grimorio", r.info && tr("frostgrave.UI.InformacionInfoCr", { info: r.info }), r.secreto && `secreto (${r.secreto} cr)`, r.comercio && tr("frostgrave.UI.MercanciasComercioCr", { comercio: r.comercio }), r.tec1 && tr("frostgrave.UI.TecnologiaAvanzadaTabla1"), r.tec2 && tr("frostgrave.UI.TecnologiaAvanzadaTabla2"), r.artefacto && tr("frostgrave.UI.ArtefactoAlienigena")].filter(Boolean).join(" y ");
export async function baseRoll(b) {
  const g = b.system.game, k = CAT[g].bases.find((x) => x.slug === b.system.base)?.fx.after;
  if (!k || k === "laboratorio" || b.system.last.base) return;
  const mark = () => b.update({ "system.last": { ...b.system.last, base: true } });
  if (k === "cerveza") { const v = g === "fg2" ? 20 : 10; await b.update({ "system.gold": b.system.gold + v }); await mark(); return say({ actor: b, title: tr("frostgrave.UI.ExcedentesVendidos"), img: icon("beer-stein"), body: `<p>${tr("frostgrave.UI.VCo", { v })}</p>` }); }
  const r = await d20(g), d = r.fgDie, rolls = [r];
  let txt = tr("frostgrave.UI.NadaEstaVez"), row = null;
  if (k === "templo" && d >= 16) { txt = tr("frostgrave.UI.UnaPocionDeCuracion"); await vault(b, [treasureData(g, "pCuracion")]); }
  if (k === "biblioteca") { const s = g === "fg2" ? [15, 18] : [17, 19]; if (d >= s[0]) row = d <= s[1] ? { pergamino: 1 } : { grimorio: 1 }; }
  if (k === "tesoreria") {
    const t = g === "fg2" ? (d >= 19 ? null : d >= 17 ? d + 100 : d >= 2 ? d : 0) : d === 20 ? null : d === 19 ? 100 : d >= 2 ? d : 0;
    if (t === null) { const q = await d20(g); rolls.push(q); row = treasureRow(g, q.fgDie); } else if (t) { txt = `+${t} CO.`; await b.update({ "system.gold": b.system.gold + t }); }
    if (d === 1 && g === "fg1") { const m = await pick(tr("frostgrave.UI.TrampaMagicaQuienResultaHerido"), b.members.filter(alive).map((x) => ({ value: x, label: x.name, img: x.img })), { g }); if (m) await m.update({ "system.camp.miss": 1 }); txt = tr("frostgrave.UI.UnaTrampaHiereAPSe", { p: m?.name ?? "alguien" }); }
  }
  if (row) { const o = await open(g, row, "", rolls, []); for (const q of o.docs) if (q.system.kind === "grimorio") q.system.props.found = true; if (o.gold) await b.update({ "system.gold": b.system.gold + o.gold }); if (o.docs.length) await vault(b, o.docs); txt = [o.gold && `${o.gold} CO`, ...o.docs.map((x) => x.name)].filter(Boolean).join(", "); }
  await mark();
  await say({ actor: b, title: CAT[g].bases.find((x) => x.slug === b.system.base).name, sub: tr("frostgrave.UI.TiradaDeLaBase"), rolls, img: icon("tavern-sign"), body: `${face(d)}<p>${esc(txt)}</p>` });
}
/** Cierra la partida: entierra a los muertos, despide a los temporales y descuenta las ausencias. */
export async function closeGame(b) {
  const pend = b.members.filter((m) => m.system.state.out && !m.system.camp.fate && !m.system.temp), left = b.system.secured.filter((x) => !x.done).length;
  if ((pend.length || left || !b.system.last.xp) && !(await confirm(tr("frostgrave.UI.CerrarLaPartida"), tr("frostgrave.UI.PCerrarIgualmente", { p: [pend.length && tr("frostgrave.UI.LengthSinTirarSupervivencia", { length: pend.length }), left && tr("frostgrave.UI.LeftPPorAbrir", { left, p: L(b).loot.toLowerCase() }), !b.system.last.xp && tr("frostgrave.UI.LaExperienciaSinCobrar")].filter(Boolean).join(", ") }), { g: b.system.game }))) return;
  for (const m of b.members) {
    const left_ = m.system.camp.preserved, one = m.items.filter((i) => i.system.props?.oneGame).map((i) => i.id);
    if (one.length) await m.deleteEmbeddedDocuments("Item", one);
    if (m.system.camp.fate === "muerto" && left_ > 1) { await m.update({ "system.camp.preserved": left_ - 1, "system.camp.diedNow": false }); continue; }
    if (m.system.camp.fate === "muerto" && left_ === 1) { await say({ actor: b, title: tr("frostgrave.UI.NameSePierdeParaSiempre", { name: m.name }), img: icon("death-skull"), body: `<p>${tr("frostgrave.UI.HanPasadoLasCincoPartidasDe")}</p>` }); await m.delete(); continue; }
    if (m.system.temp || (m.system.camp.fate === "muerto" && !m.system.role) || m.system.control === "salvaje") { await m.delete(); continue; }
    if (m.system.camp.fate === "muerto") continue;
    const missed = m.system.camp.miss && !m.system.camp.diedNow && (m.system.camp.improved ?? []).includes("ausente");
    await m.update({ "system.camp": { fate: m.system.camp.fate === "reserva" ? "reserva" : "", half: m.system.camp.half, miss: missed ? 0 : m.system.camp.miss, diedNow: false, improved: !missed && m.system.camp.miss ? ["ausente"] : [], preserved: 0 }, "system.state.out": false, "system.state.left": false, "system.health.value": m.system.health.max, "system.control": "" });
    const e = m.effectsOf.filter((x) => !x.system.data.keep || x.system.key !== "familiar").map((x) => x.id);
    if (e.length) await m.deleteEmbeddedDocuments("Item", e);
  }
  await b.update({ "system.stage": 0, "system.secured": [], "system.bonus": [], "system.tally": Object.fromEntries(Object.keys(b.system.tally).map((k) => [k, 0])), "system.last": { prep: false, cast: [], xp: false, base: false, suite: false, haggle: false, scope: false, market: [], freeSuits: 0 } });
}

/* ───────── Mercado ───────── */
export const sellPrice = (b, i) => { const g = b.system.game, v = i.system.sell; return g === "sg" && i.system.kind === "mercancia" && has(b, "carga") ? Math.floor(v * 1.2) : v; };
export function canSell(b, i) {
  if (i.system.kind === "grimorio" && b.leader && !b.leader.powers.some((p) => p.system.slug === i.system.props.spell)) return tr("frostgrave.UI.NingunMagoVendeUnGrimorioCon");
  if (i.system.props.once && i.system.props.pool && i.system.uses.value < 1) return tr("frostgrave.UI.EstaVacio");
  return i.system.sell > 0 ? "" : tr("frostgrave.UI.SinValorDeVenta");
}
export async function sell(b, i) {
  const why = canSell(b, i), g = b.system.game;
  if (why) return warn(`${why}.`);
  let v = sellPrice(b, i);
  const h = g === "sg" && b.system.last.haggle;
  if (h && (await confirm("Regatear", tr("frostgrave.UI.UsarRegatearEnNameVP", { name: esc(i.name), v, p: Math.floor(v * 1.2) }), { g }))) { v = Math.floor(v * 1.2); await b.update({ "system.last": { ...b.system.last, haggle: false } }); }
  else if (!(await confirm("Vender", `${tr("frostgrave.UI.VenderNamePor", { name: esc(i.name) })} <b>${v} ${L(b).cur}</b>?`, { g }))) return;
  const debt = Math.min(b.system.debt, v);
  await i.delete();
  await b.update({ "system.gold": b.system.gold + v - debt, "system.debt": b.system.debt - debt });
}
export async function buy(b) {
  const g = b.system.game;
  if (b.system.debt > 0) return warn("Antes hay que saldar la deuda.");
  if (g === "sg" || setting("blackMarket")) return market(b);
  const kind = await pick(tr("frostgrave.UI.MercadoGoldCo", { gold: b.system.gold }), [{ value: "grimorio", label: tr("frostgrave.UI.Grimorio"), img: icon("spell-book"), hint: `${spellPrices(g).grimorio[0]} CO, a elegir` }, { value: "pergamino", label: tr("frostgrave.UI.Pergamino"), img: icon("scroll-unfurled"), hint: `${spellPrices(g).pergamino[0]} CO, a elegir` }, { value: "pocion", label: tr("frostgrave.UI.Pociones"), img: icon("round-potion") }, { value: "arma", label: tr("frostgrave.UI.ArmasYArmadurasMagicas"), img: icon("broadsword") }, { value: "objeto", label: tr("frostgrave.UI.ObjetosMagicos"), img: icon("crystal-ball") }], { g });
  if (!kind) return;
  if (kind === "grimorio" || kind === "pergamino") {
    const price = spellPrices(g)[kind][0], k = await pick(`${KINDS[kind]} · ${price} CO`, CAT[g].powers.filter((p) => p.school !== "todas").sort((x, y) => x.school.localeCompare(y.school) || x.name.localeCompare(y.name)).map((p) => ({ value: p.slug, label: p.name, img: icon(SCHOOLS[p.school].img), hint: `${schoolName(g, p.school)} · ${p.desc}` })), { g, width: 540 });
    if (k && (await pay(b, price))) await vault(b, [spellDoc(g, kind, k)]);
    return;
  }
  const isArm = (x) => /^m\d/.test(x.system.slug), l = Object.values(TREASURES[g]).filter((x) => x.system.buy > 0 && (kind === "pocion" ? x.system.kind === "pocion" : kind === "arma" ? isArm(x) : x.system.kind === "objeto" && !isArm(x)));
  const d = await pick(`${b.system.gold} CO`, l.map((x) => ({ value: x, label: `${x.name} · ${x.system.buy} CO`, img: x.img, hint: x.system.desc, disabled: x.system.buy > b.system.gold })), { g, width: 540 });
  if (d && (await pay(b, d.system.buy))) await vault(b, [await identify(g, structuredClone(d))]);
}
/** Oferta limitada: cuatro tiradas tras cada partida. */
async function market(b) {
  const g = b.system.game;
  let offer = b.system.last.market ?? [];
  if (!offer.length) {
    const rolls = [], die = async () => { const r = await d20(g); rolls.push(r); return r.fgDie; };
    const docs = [];
    if (g === "sg") for (const k of ["arma", "tec1", "tec2", "artefacto"]) docs.push(treasureData(g, itemByRoll(g, k, await die())));
    else for (let i = 0; i < 4; i++) { const row = { ...treasureRow(g, await die()) }; delete row.gc; delete row.x; docs.push(...(await open(g, row, "", rolls, [])).docs); }
    offer = docs.map((d) => ({ ...d, sold: false }));
    await b.update({ "system.last": { ...b.system.last, market: offer } });
    await say({ actor: b, title: g === "sg" ? tr("frostgrave.UI.GeneroDisponible") : tr("frostgrave.UI.ContactosEnElMercadoNegro"), rolls, img: icon("two-coins"), body: `<ul class="fg-got">${offer.map((d) => `<li><img src="${esc(d.img)}" alt="">${esc(d.name)} · ${d.system.buy} ${L(b).cur}</li>`).join("") || `<li>${tr("frostgrave.UI.NadaInteresante")}</li>`}</ul>` });
  }
  const n = await pick(tr("frostgrave.UI.ALaVentaGoldCur", { gold: b.system.gold, cur: L(b).cur }), offer.map((d, i) => ({ value: i + 1, label: `${d.name} · ${d.system.buy} ${L(b).cur}`, img: d.img, hint: d.sold ? tr("frostgrave.UI.Vendido") : d.system.desc, disabled: d.sold || !d.system.buy || d.system.buy > b.system.gold })), { g, width: 540, intro: tr("frostgrave.UI.LaOfertaCambiaDespuesDeCada") });
  if (!n) return;
  const d = offer[n - 1];
  if (!(await pay(b, d.system.buy))) return;
  const { sold: _s, ...doc } = d;
  await vault(b, [await identify(g, structuredClone(doc))]);
  await b.update({ "system.last": { ...b.system.last, market: offer.map((x, i) => (i === n - 1 ? { ...x, sold: true } : x)) } });
}
export async function buyUpgrade(b, slug) {
  const u = CAT[b.system.game].upgrades.find((x) => x.slug === slug), twice = slug === "meditacion";
  if (!u || b.system.upgrades.filter((x) => x === slug).length >= (twice ? 2 : 1)) return;
  if ((await confirm("Mejora", `${esc(u.name)}: <b>${u.cost} ${L(b).cur}</b>${tr("frostgrave.UI.DescComprar", { desc: esc(u.desc) })}`, { g: b.system.game })) && (await pay(b, u.cost))) await b.update({ "system.upgrades": [...b.system.upgrades, slug] });
}
export async function setBase(b, slug) {
  if (b.system.base === slug) return;
  if (!b.system.games && !(await confirm("Base", tr("frostgrave.UI.ElManualPermiteEstablecerlaTrasLa"), { g: b.system.game }))) return;
  if (b.system.base && b.system.upgrades.length && !(await confirm(tr("frostgrave.UI.CambiarDeBase"), tr("frostgrave.UI.SePierdenTodosLosRecursosComprados"), { g: b.system.game }))) return;
  await b.update({ "system.base": slug, "system.upgrades": b.system.base ? [] : b.system.upgrades });
}
/** Uso de objetos fuera de la partida desde la bóveda. */
export async function useVault(b, i) {
  const g = b.system.game, k = i.system.slug, members = b.members.filter(alive), spend = async () => (i.system.uses.value > 1 ? i.update({ "system.uses.value": i.system.uses.value - 1 }) : i.delete());
  if (i.system.kind === "informacion") { if (await confirm(tr("frostgrave.UI.Informacion"), tr("frostgrave.UI.CambiarlaPor20PuntosDeExperiencia"), { g })) { await i.delete(); await b.update({ "system.xp": b.system.xp + 20 }); } return; }
  if (k === "pSuenos") { const w = b.leader, r = await d20(g), out = R.statRoll({ game: g, die: r.fgDie, bonus: w.system.eff.will, tn: 12 }); await i.delete(); await b.update({ "system.bonus": out.ok ? b.system.bonus : [...b.system.bonus, { label: tr("frostgrave.UI.Pesadillas"), xp: -30 }], ...(out.ok ? { "system.xp": b.system.xp + 50 } : {}) }); return say({ actor: w, title: out.ok ? tr("frostgrave.UI.SuenosReveladores50") : tr("frostgrave.UI.Pesadillas30"), img: i.img, rolls: [r], body: line(w.name, r.fgDie, [["Voluntad", w.system.eff.will]], out.total, out.ok ? "win" : "lose") }); }
  if (k === "pAceite") { const m = await pick(i.name, members.filter((x) => x.has("constructo") && !x.system.state.oiled).map((x) => ({ value: x, label: x.name, img: x.img })), { g }); if (!m) return warn("No hay constructos a los que aplicarlo."); await m.update({ "system.base.move": m.system.base.move + 1, "system.state.oiled": true }); return spend(); }
  if (i.system.kind === "pergamino") {
    const P = POWER(g, i.system.props.spell), when = b.system.stage ? "A" : "B";
    if (!P.cats.includes(when)) return warn(`${P.name} ${/[AB]/.test(P.cats) ? tr("frostgrave.UI.SoloSeLanzaPDeLa", { p: when === "A" ? tr("frostgrave.UI.Antes") : tr("frostgrave.UI.Despues") }) : tr("frostgrave.UI.SeLanzaEnLaMesaDaselo")}.`);
    const w = await pick(i.name, [b.leader, b.second].filter((m) => m && !(P.auto.leaderOnly && m.system.role !== "lider")).map((m) => ({ value: m, label: m.name, img: m.img })), { g });
    return w && outCast(b, w, powerData(g, P.slug, { own: w.system.school }), when, i);
  }
  if (k === "pPreservacion") return (await preserve(b, i)) && spend();
  if (k === "tJaula") return (await cage(b)) && spend();
  if (canTranscend(b, i)) return transcend(b, i);
  if (k === "pVida") { const m = await pick(i.name, b.members.filter((x) => x.system.camp.fate === "muerto" && (x.system.camp.diedNow || x.system.camp.preserved)).map((x) => ({ value: x, label: x.name, img: x.img })), { g }); if (!m) return warn("No hay nadie a quien devolver la vida."); await cure({ m, k: "vida" }); return spend(); }
  if (k === "pRestauracion") { const m = await pick(i.name, members.filter((x) => x.items.some((y) => y.type === "injury")).map((x) => ({ value: x, label: x.name, img: x.img })), { g }); if (!m) return warn("Nadie tiene lesiones permanentes."); await cure({ m, k: "todas" }); return spend(); }
  if (k === "tDrogas") { const m = await pick(i.name, members.filter((x) => !x.has("robot") && !x.has("animal")).map((x) => ({ value: x, label: x.name, img: x.img })), { g }); if (!m) return; await giveEffect(m, effectItem(g, "tDrogas", { name: i.name, img: i.img, mods: { fight: 1, will: -1 }, data: { pre: true } })); return spend(); }
  return warn(`${i.name}: ${i.system.desc}`);
}
export { addItems, delItems, traitItem, up };

registraDatos({ FATE, IMP });
