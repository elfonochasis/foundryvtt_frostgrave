/** Catálogo unificado de las tres ambientaciones y fábricas de documentos. Sin dependencias de Foundry. */
import * as F from "./data/frostgrave.mjs";
import * as SG from "./data/stargrave.mjs";
import { SPELLS, SCHOOLS, penalty, randomSpell } from "./data/spells.mjs";
import { SCENARIOS, scenariosOf } from "./data/scenarios.mjs";
import { apprenticeStats } from "./rules.mjs";
import { registraDatos } from "./i18n.mjs";

export const ID = "frostgrave";
export const icon = (n) => `systems/${ID}/icons/${n}.svg`;
export const tokenArt = (game, slug) => `systems/${ID}/assets/tokens/${game}-${slug}.svg`;
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const sign = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
const LETTERS = { L: "Línea de visión", T: "Toque", P: "Personal", E: "Área de efecto", A: "Tras la partida", B: "Antes de la partida" };
export const catText = (cats) => [...(cats ?? "")].map((c) => LETTERS[c]).join(" · ");

const FGBASE = {
  second: "Aprendiz", leader: "Mago", caster: "Practicante arcano", band: "Banda", power: "Hechizo", powers: "Hechizos", cn: "Dificultad", cast: "Lanzar", loot: "Tesoro", cur: "CO", school: "Escuela",
  phases: ["Magos", "Aprendices", "Soldados", "Criaturas"], stash: "Bóveda del tesoro", home: "Base", leaderSlots: 5, secondSlots: 4, soldiers: 8,
};
export const GAMES = {
  fg2: { ...FGBASE, key: "fg2", label: "Frostgrave · 2.ª edición", short: "Frostgrave 2", start: 400, secondStart: 100, specialists: 4, maxArmour: 15, spells: 8, promote: 6, promoteDrop: 6 },
  fg1: { ...FGBASE, key: "fg1", label: "Frostgrave · 1.ª edición", short: "Frostgrave 1", start: 500, secondStart: 200, specialists: 99, maxArmour: 99, spells: 8, promote: 11, promoteDrop: 10 },
  sg: {
    key: "sg", label: "Stargrave", short: "Stargrave", second: "Primer oficial", leader: "Capitán", caster: "Oficial", band: "Tripulación", power: "Poder", powers: "Poderes", cn: "Activación", cast: "Activar", loot: "Botín", cur: "cr", school: "Trasfondo",
    phases: ["Capitanes", "Primeros oficiales", "Soldados", "Criaturas"], stash: "Bodega", home: "Nave", leaderSlots: 6, secondSlots: 5, soldiers: 8, start: 400, secondStart: 0, specialists: 4, maxArmour: 14, promote: 10,
  },
};
export const STAT = { move: ["M", "Movimiento"], fight: ["C", "Combate"], shoot: ["D", "Disparo"], armour: ["A", "Armadura"], will: ["V", "Voluntad"], health: ["S", "Salud"] };
export const ROLES = { lider: "leader", segundo: "second" };
export const KINDS = { arma: "Arma", armadura: "Armadura", equipo: "Equipo", pocion: "Poción", pergamino: "Pergamino", grimorio: "Grimorio", objeto: "Objeto mágico", tecnologia: "Tecnología avanzada", artefacto: "Artefacto alienígena", mercancia: "Mercancía", secreto: "Secreto", informacion: "Información" };

/* ───────── Tablas por juego ───────── */
const S = (a) => Object.fromEntries(["move", "fight", "shoot", "armour", "will", "health"].map((k, i) => [k, a[i]]));
const gear = (r) => ({ slug: r[0], name: r[1], kind: r[2], img: r[3], data: r[4], desc: r[5] });
const soldier = (g) => (r) => ({ slug: r[0], name: r[1], stats: S(r[2]), cost: r[3], gear: r[4], img: r[5], spec: !!r[6]?.spec, traits: r[6]?.traits ?? [], noSlot: !!r[6]?.noSlot, potion: !!r[6]?.potion, game: g });
const creature = (g) => (r) => ({ slug: r[0], name: r[1], stats: S(r[2]), traits: r[3], img: r[4], family: r[5], gear: r[6] ?? [], game: g });
const TABLE = (g) => ({
  gear: (g === "sg" ? SG.GEAR : F.GEAR[g]).map(gear),
  soldiers: (g === "sg" ? SG.SOLDIERS : F.SOLDIERS[g]).map(soldier(g)),
  creatures: (g === "sg" ? SG.CREATURES : F.CREATURES[g]).map(creature(g)),
  powers: g === "sg" ? SG.POWERS : SPELLS[g],
  traits: g === "sg" ? SG.TRAITS : F.TRAITS,
  injuries: g === "sg" ? SG.INJURIES : F.INJURIES[g],
  survival: g === "sg" ? SG.SURVIVAL : F.SURVIVAL,
  xp: g === "sg" ? SG.XP : F.XP[g],
  levelup: g === "sg" ? SG.LEVELUP : F.LEVELUP[g],
  upgrades: (g === "sg" ? SG.SHIP : F.RESOURCES[g]).map(([slug, name, cost, desc, fx]) => ({ slug, name, cost, desc, fx: fx ?? {} })),
  bases: g === "sg" ? [] : F.BASES[g].map(([slug, name, img, desc, fx]) => ({ slug, name, img, desc, fx: fx ?? {} })),
  scenarios: scenariosOf(g),
});
export const CAT = { fg1: TABLE("fg1"), fg2: TABLE("fg2"), sg: TABLE("sg") };
const finder = (k) => (g, slug) => CAT[g]?.[k].find((x) => x.slug === slug);
export const GEAR = finder("gear"), SOLDIER = finder("soldiers"), CREATURE = finder("creatures"), POWER = finder("powers"), UPGRADE = finder("upgrades"), BASE = finder("bases");
export { SCHOOLS, SCENARIOS, penalty, randomSpell };
export const BACKGROUNDS = SG.BACKGROUNDS;
export const improvement = SG.improvement;
export const schoolName = (g, k) => (g === "sg" ? BACKGROUNDS[k]?.name : k === "todas" ? "Todas las escuelas" : SCHOOLS[k]?.name) ?? "";
export const traitName = (g, k, v) => { const t = CAT[g].traits[k]?.[0] ?? k; return Number(v) > 1 ? `${t} (${v})` : t; };
export const encounterTable = (g) => (g === "sg" ? SG.ENCOUNTERS.map((e) => [e]) : F.ENCOUNTERS[g]);
export const UNWANTED = SG.UNWANTED;

/* ───────── Objetos ───────── */
const ALL = { melee: false, ranged: false, dmg: 0, range: 0, slots: 1 };
/** Datos de Item a partir de una pieza del equipo general. */
export function gearData(g, slug, extra = {}) {
  const w = typeof slug === "string" ? GEAR(g, slug) : { slug: "natural", name: slug.name, kind: "arma", img: slug.img, data: { ...slug, slots: 0 }, desc: "" };
  if (!w) throw new Error(`Equipo desconocido: ${g}/${slug}`);
  const d = { ...ALL, ...w.data };
  return { name: w.name, type: "gear", img: icon(w.img), system: { game: g, slug: w.slug, base: w.slug, kind: w.kind, desc: w.desc, slots: d.slots, weapon: weaponData(d), mods: { ...(w.data.mods ?? {}) }, props: propsOf(d), equipped: true, uses: { value: 0, max: 0 }, ...extra } };
}
const WKEYS = ["melee", "ranged", "dmg", "range", "two", "parry", "bow", "reload", "firearm", "small", "rapid", "heavy", "grenade", "launcher", "flame", "magic", "elem", "robot", "ignoreArmour"];
const weaponData = (d) => Object.fromEntries(WKEYS.filter((k) => d[k] !== undefined && d[k] !== false).map((k) => [k, d[k]]));
const PKEYS = ["name", "img", "slots", "mods", "bonus", "uses", ...WKEYS];
const propsOf = (d) => Object.fromEntries(Object.entries(d).filter(([k]) => !PKEYS.includes(k)));
export function powerData(g, slug, { cn, own = null } = {}) {
  const p = POWER(g, slug);
  if (!p) throw new Error(`Poder desconocido: ${g}/${slug}`);
  const school = g === "sg" ? "sg" : p.school;
  return { name: p.name, type: "power", img: icon(g === "sg" ? "power-lightning" : (SCHOOLS[p.school]?.img ?? "spell-book")), system: { game: g, slug, school: g === "sg" ? "" : school, en: p.en, baseCn: p.cn, cn: cn ?? (own && g !== "sg" ? p.cn + penalty(own, p.school) : p.cn), strain: p.strain ?? 0, cats: p.cats, desc: p.desc, interference: !!p.interference } };
}
const priced = (o, buy, sell) => ({ ...o, system: { ...o.system, buy, sell } });
/** Pociones, armas mágicas, objetos, tecnología y artefactos por clave única. */
export const TREASURES = { fg1: {}, fg2: {}, sg: {} };
/** Mejoras de un arma o armadura especial, en palabras. */
const boons = (s) => Object.entries(s).map(([k, v]) => ({ dmg: `${sign(v)} al daño`, fight: `${sign(v)} Combate`, shoot: `${sign(v)} Disparo`, will: `${sign(v)} Voluntad`, armour: `${sign(v)} Armadura`, elem: "absorción elemental", range: `alcance ${v}″`, slots: `${v} hueco${v > 1 ? "s" : ""}` })[k]).join(", ");
const magicName = (b, s) => `${b}, ${boons(s)}`;
/** El texto del arma normal, con su alcance real y lo que añade. */
const magicDesc = (d, { range, ...s }) => (range ? d.replace(/(lcance )\d+″/, `$1${range}″`) : d) + (Object.keys(s).length ? ` Además: ${boons(s)}.` : "");
for (const g of ["fg2", "fg1"]) {
  const T = TREASURES[g];
  for (const [slug, name, roll, buy, sell, ing, desc, auto, img] of F.POTIONS[g])
    T[slug] = priced({ name, type: "gear", img: icon(img ?? "round-potion"), system: { game: g, slug, base: "", kind: "pocion", desc, slots: 1, props: { auto, roll, ingredients: ing, consumable: true, greater: roll[0] > 20, ...(auto.noRep ? { noRep: true } : {}) }, uses: { value: 1, max: 1 }, equipped: true } }, buy, sell);
  F.MAGIC[g].forEach(([base, bonus, buy, sell, img], i) => {
    const b = GEAR(g, base), slug = `m${i + 1}`;
    if (b) {
      const o = gearData(g, base), { elem, ...rest } = bonus;
      T[slug] = priced({ ...o, name: magicName(b.name, bonus), system: { ...o.system, desc: magicDesc(o.system.desc, bonus), slug, magic: true, bonus: rest, props: { ...o.system.props, ...(elem ? { elemAbsorb: true } : {}) }, weapon: b.kind === "arma" && !b.data.bow ? { ...o.system.weapon, magic: true } : o.system.weapon } }, buy, sell);
    } else T[slug] = priced({ name: base, type: "gear", img: icon(img), system: { game: g, slug, base: "", kind: "objeto", desc: bonus.elem ? "Reduce a la mitad (hacia arriba) todo el daño elemental." : "+1 a Armadura.", slots: 1, magic: true, bonus: bonus.elem ? {} : bonus, props: bonus.elem ? { elemAbsorb: true } : {}, uses: { value: 0, max: 0 }, equipped: true } }, buy, sell);
  });
  for (const [slug, name, buy, sell, desc, d, img] of F.ITEMS[g]) {
    const st = d.staff ? GEAR(g, "baston").data : null, { bonus, uses, pool, ...props } = d;
    T[slug] = priced({ name, type: "gear", img: icon(img), system: { game: g, slug, base: d.staff ? "baston" : "", kind: "objeto", desc, slots: 1, magic: true, bonus: bonus ?? {}, props: { ...props, ...(pool ? { pool: true } : {}) }, weapon: st ? weaponData({ ...ALL, ...st, magic: d.magic }) : {}, uses: { value: pool ?? uses ?? 0, max: pool ?? uses ?? 0 }, equipped: true } }, buy, sell);
  }
}
{
  const T = TREASURES.sg, g = "sg";
  SG.WEAPONS.forEach(([base, bonus, buy, sell], i) => {
    const o = gearData(g, base), slug = `w${i + 1}`, { slots, range, ...rest } = bonus, name = magicName(o.name, bonus);
    T[slug] = priced({ ...o, name, system: { ...o.system, desc: `${magicDesc(o.system.desc, bonus)} Indestructible.`, slug, magic: true, slots: slots ?? o.system.slots, bonus: rest, props: { ...o.system.props, indestructible: true }, weapon: { ...o.system.weapon, ...(range ? { range } : {}) } } }, buy, sell);
  });
  for (const [list, kind] of [[SG.TECH1, "tecnologia"], [SG.TECH2, "tecnologia"], [SG.ARTEFACTS, "artefacto"]])
    for (const [slug, name, buy, sell, desc, d, img] of list) {
      const { bonus, uses, slots, mods, base, kind: k2, ...props } = d;
      T[slug] = priced({ name, type: "gear", img: icon(img), system: { game: g, slug, base: base ?? "", kind: k2 ?? kind, desc, slots: slots ?? 1, magic: true, bonus: bonus ?? {}, mods: mods ?? {}, props: { ...props, ...(base === "deck" || base === "ganzuas" || base === "botiquin" ? { needs: base } : {}) }, weapon: {}, uses: { value: uses ?? 0, max: uses ?? 0 }, equipped: true } }, buy, sell);
    }
}
export const treasureData = (g, slug) => structuredClone(TREASURES[g][slug]);
export function spellDoc(g, kind, slug) {
  const p = POWER(g, slug), [buy, sell] = F.PRICES[g][kind];
  return { name: `${KINDS[kind]}: ${p.name}`, type: "gear", img: icon(kind === "grimorio" ? "spell-book" : "scroll-unfurled"), system: { game: g, slug: `${kind}-${slug}`, base: "", kind, desc: kind === "grimorio" ? `Permite aprender ${p.name}. Se guarda en la bóveda.` : `Lanza ${p.name} una vez con éxito.`, slots: 1, magic: true, props: { spell: slug, ...(kind === "pergamino" ? { consumable: true } : {}) }, buy, sell, uses: { value: 1, max: 1 }, equipped: true } };
}
export const tradeDoc = (kind, v) => ({ name: `${KINDS[kind]} (${v} cr)`, type: "gear", img: icon({ mercancia: "cargo-crate", secreto: "top-hat", informacion: "id-card" }[kind]), system: { game: "sg", slug: `${kind}-${v}`, base: "", kind, desc: { mercancia: "Valor en venta.", secreto: "Úsalo antes de una partida: si recuperas el botín central, cámbialo por el arma avanzada, tecnología o artefacto que quieras.", informacion: "Cámbiala por 20 de experiencia o véndela." }[kind], slots: 0, props: {}, buy: 0, sell: v, uses: { value: 0, max: 0 }, equipped: false } });
export const potionByRoll = (g, d) => F.POTIONS[g].find(([, , r]) => d >= r[0] && d <= r[1])?.[0];
export const treasureRow = (g, d, kind = "fisico") => (g === "sg" ? SG.LOOT[kind][d - 1] : F.TREASURE[g][d - 1]);
export const itemByRoll = (g, table, d) => ({ arma: g === "sg" ? `w${d}` : `m${d}`, objeto: F.ITEMS[g]?.[d - 1]?.[0], tec1: SG.TECH1[d - 1]?.[0], tec2: SG.TECH2[d - 1]?.[0], artefacto: SG.ARTEFACTS[d - 1]?.[0] })[table];
export const spellPrices = (g) => F.PRICES[g];
export const traitItem = (g, k, v = 1) => ({ name: traitName(g, k, v), type: "trait", img: icon("bleeding-eye"), system: { game: g, slug: k, value: Number(v), desc: CAT[g].traits[k]?.[1] ?? "" } });
export const injuryItem = (g, slug) => { const r = CAT[g].injuries.find((x) => x[0] === slug); return { name: r[1], type: "injury", img: icon("arm-bandage"), system: { game: g, slug, desc: r[4], mods: r[5] } }; };

/* ───────── Figuras ───────── */
const proto = (name, art, linked, disposition) => ({ name, actorLink: linked, width: 1, height: 1, disposition, displayName: 30, displayBars: 0, bar1: { attribute: "health" }, texture: { src: art }, sight: { enabled: false } });
export function soldierData(g, slug, { band = "", name, robot = false, illusion = false, temp = false } = {}) {
  const s = SOLDIER(g, slug), art = tokenArt(g, slug), items = s.gear.map((k) => gearData(g, k, { standard: true }));
  for (const t of s.traits) items.push(traitItem(g, t));
  if (s.potion) items.push({ ...treasureData(g, "pCuracion"), system: { ...treasureData(g, "pCuracion").system, standard: true, slots: 0 } });
  const n = name || s.name;
  return { name: n, type: "soldier", img: art, items, prototypeToken: proto(n, art, true, 1), system: { game: g, kind: slug, base: { ...s.stats }, health: { value: s.stats.health, max: s.stats.health }, cost: s.cost, specialist: s.spec, slots: s.noSlot ? 0 : 1, band, robot, illusion, temp } };
}
export function creatureData(g, slug, { band = "", temp = false, control = "" } = {}) {
  const c = CREATURE(g, slug), art = tokenArt(g, slug);
  const items = [...Object.entries(c.traits).map(([k, v]) => traitItem(g, k, v)), ...c.gear.map((k) => gearData(g, k, { standard: true }))];
  return { name: c.name, type: "creature", img: art, items, prototypeToken: { ...proto(c.name, art, !!band && !temp, band ? 1 : -1), width: c.traits.grande ? 1.5 : 1, height: c.traits.grande ? 1.5 : 1 }, system: { game: g, kind: slug, family: c.family, base: { ...c.stats }, health: { value: c.stats.health, max: c.stats.health }, slots: 0, band, temp, control, robot: !!c.traits.robot, specialist: ["constructoG", "demonioMayor", "hombreLobo"].includes(slug) } };
}
export const LEADER_BASE = { fg1: S([6, 2, 0, 10, 4, 14]), fg2: S([6, 2, 0, 10, 4, 14]), sg: S([6, 3, 2, 9, 3, 16]) };
export const SECOND_BASE = S([6, 2, 2, 9, 2, 14]);
/** Capitán o primer oficial: perfil inicial más las mejoras del trasfondo. */
export function officerStats(role, bg, picks) {
  const s = { ...(role === "lider" ? LEADER_BASE.sg : SECOND_BASE) }, B = BACKGROUNDS[bg];
  for (const [k, v] of Object.entries(B.fixed)) s[k] += v;
  for (const k of picks) s[k] += 1;
  return s;
}
export function casterData(g, role, { name, school, stats, powers = [], items = [], band = "", level = 0 }) {
  const G = GAMES[g], art = tokenArt(g, g === "sg" ? school : `${school}${role === "segundo" ? "-a" : ""}`), n = name || G[ROLES[role]];
  return { name: n, type: "caster", img: art, prototypeToken: proto(n, art, true, 1), items: [...powers, ...items], system: { game: g, role, school, base: { ...stats }, health: { value: stats.health, max: stats.health }, slots: role === "lider" ? G.leaderSlots : G.secondSlots, band, level } };
}
export const lootData = (kind) => ({ name: { central: "Tesoro central", tesoro: "Tesoro", datos: "Botín de datos", fisico: "Botín físico" }[kind], type: "loot", img: tokenArt("loot", kind), prototypeToken: { name: "", actorLink: false, width: 0.8, height: 0.8, disposition: 0, displayName: 0, displayBars: 0, texture: { src: tokenArt("loot", kind) }, sight: { enabled: false } }, system: { kind } });
export { apprenticeStats };

registraDatos({ LETTERS, FGBASE, GAMES, KINDS });
