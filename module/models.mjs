import { GAMES, BASE } from "./config.mjs";
import { isWounded } from "./rules.mjs";
const f = foundry.data.fields;
const num = (initial = 0, o = {}) => new f.NumberField({ required: true, nullable: false, initial, ...o });
const str = (initial = "") => new f.StringField({ required: true, blank: true, initial });
const bool = (initial = false) => new f.BooleanField({ initial });
const obj = () => new f.ObjectField();
const bar = (v = 0) => new f.SchemaField({ value: num(v), max: num(v) });
const stats = (d) => new f.SchemaField(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, num(v)])));
const gameKey = () => new f.StringField({ required: true, initial: "fg2", choices: ["fg1", "fg2", "sg"] });
const TDM = foundry.abstract.TypeDataModel;

export class FigureData extends TDM {
  static defineSchema() {
    return {
      game: gameKey(), kind: str(), role: str(), school: str(), family: str(),
      base: stats({ move: 6, fight: 0, shoot: 0, armour: 10, will: 0, health: 10 }),
      health: bar(10),
      level: num(0), cost: num(0), slots: num(1), specialist: bool(), robot: bool(), illusion: bool(), temp: bool(),
      band: str(), control: str(),
      state: new f.SchemaField({ poisoned: bool(), stunned: bool(), hurt: bool(), out: bool(), left: bool(), banked: bool(), extraNext: num(0), fortune: bool(), rewired: bool(), oiled: bool(), puppet: bool(), loot: new f.ArrayField(obj()) }),
      act: new f.SchemaField({ turn: num(0), left: num(0), total: num(0), moves: num(0), inches: num(0), other: num(0), spells: num(0), moved: bool(), shot: bool(), cleared: bool(), charged: bool(), done: bool(), shotTurn: num(0), kills: num(0) }),
      camp: new f.SchemaField({ fate: str(), miss: num(0), half: bool(), improved: new f.ArrayField(str()), diedNow: bool(), preserved: num(0) }),
      notes: new f.HTMLField(),
    };
  }
  prepareDerivedData() {
    const a = this.parent, items = [...(a.items ?? [])], g = this.game, fg = g !== "sg", member = a.type !== "creature";
    const of = (t) => items.filter((i) => i.type === t), effects = of("effect"), gear = of("gear").filter((i) => i.system.equipped && !i.system.broken);
    this.traits = {};
    for (const t of of("trait")) this.traits[t.system.slug] = t.system.value || 1;
    if (this.robot) this.traits.robot = 1;
    for (const e of effects) if (e.system.data.trait) this.traits[e.system.data.trait] = 1;
    for (const i of gear) if (i.system.props.trait) this.traits[i.system.props.trait] = 1;
    const s = { ...this.base }, x = { cast: 0, rolls: 0, init: 0, shotFight: 0, gunFight: 0, voidFight: 0, meleeDmg: 0, dmg: 0, bowArmour: 0, fragArmour: 0, moveRoll: 0, lead: 0, shotAt: 0 };
    const add = (m) => { for (const [k, v] of Object.entries(m ?? {})) if (k in s) s[k] += Number(v) || 0; else if (k in x) x[k] += Number(v) || 0; };
    const body = gear.find((i) => i.system.props.body);
    this.body = body?.system.props.body ?? "";
    this.shield = gear.some((i) => i.system.base === "escudo" || i.system.props.shield);
    let shot = 0;
    for (const i of gear) {
      const q = i.system, wear = q.kind === "arma" || q.kind === "armadura", inBase = !member || (a.type === "soldier" && wear);
      if (!inBase) add(q.mods);
      const b = { ...q.bonus };
      if (q.weapon?.melee || q.weapon?.ranged) { delete b.fight; delete b.shoot; delete b.dmg; }
      if (b.shotFight) { shot = Math.max(shot, b.shotFight); delete b.shotFight; }
      add(b);
      if (!inBase && q.weapon?.heavy && !["pesada", "combate"].includes(this.body)) s.move -= 1;
    }
    x.shotFight += shot;
    for (const i of of("injury")) add(i.system.mods);
    // Arma cuerpo a cuerpo en uso: la elegida o la mejor disponible
    const melee = gear.filter((i) => i.system.weapon?.melee);
    this.integrated = gear.flatMap((i) => i.system.props.integrated ?? []);
    this.weapon = melee.find((i) => i.system.main) ?? melee.sort((p, q) => (q.system.weapon.dmg + (q.system.bonus.dmg ?? 0) + (q.system.bonus.fight ?? 0)) - (p.system.weapon.dmg + (p.system.bonus.dmg ?? 0) + (p.system.bonus.fight ?? 0)))[0] ?? null;
    if (fg && this.weapon) s.fight += this.weapon.system.bonus.fight ?? 0;
    if (g === "fg1" && a.type === "caster" && melee.some((i) => i.system.base === "daga") && melee.some((i) => i.system.base === "armaMano")) s.fight += 1;
    this.unarmed = member && !melee.length && !this.integrated.includes("armaMano") && !this.traits.animal && !effects.some((e) => e.system.data.claws);
    let min0 = false, set = {}, maxMove = 99, maxShoot = 99;
    for (const e of effects) { add(e.system.mods); x.rolls += e.system.data.rolls ?? 0; x.init += e.system.data.init ?? 0; x.shotAt += e.system.data.shotAt ?? 0; min0 ||= !!e.system.data.min0; Object.assign(set, e.system.data.set ?? {}); maxMove = Math.min(maxMove, e.system.data.maxMove ?? 99); maxShoot = Math.min(maxShoot, e.system.data.maxShoot ?? 99); }
    if (min0) { s.fight = Math.max(Math.min(0, this.base.fight), s.fight); s.shoot = Math.max(Math.min(0, this.base.shoot), s.shoot); }
    if (g === "sg" && member) { if (gear.some((i) => i.system.slug === "tSwift")) s.move = Math.min(Math.max(7, this.base.move), s.move); s.fight = Math.min(6, s.fight); }
    if (a.type === "soldier" && g === "fg2" && BASE("fg2", game?.actors?.get(this.band)?.system.base)?.fx.soldierWill) s.will += 1;
    const load = this.state.loot.filter((l) => l.kind !== "datos" && !l.light);
    this.loaded = load.length > 0 && !effects.some((e) => e.system.data.shrink);
    if (this.loaded) {
      s.move = s.move / 2;
      if (g === "sg") { s.fight -= 1; s.shoot -= 1; }
      else if (g === "fg1" || this.shield || gear.some((i) => i.system.weapon.two || i.system.weapon.bow || i.system.base === "baston")) s.fight -= 1;
    }
    s.move = Math.max(0, Math.min(maxMove, s.move));
    s.shoot = Math.min(maxShoot, s.shoot);
    if (member) s.armour = Math.min(GAMES[g].maxArmour, s.armour);
    for (const [k, v] of Object.entries(set)) s[k] = v;
    this.eff = s;
    this.extra = x;
    this.health.max = Math.max(1, s.health);
    const never = this.traits.noMuerto || this.traits.constructo || this.traits.robot || this.traits.nuncaHerido || (g === "fg1" && this.traits.demonio);
    this.wounded = !never && ((setting("wounds", g) && isWounded(this.health.value, this.health.max)) || this.state.hurt);
    this.slotsUsed = of("gear").filter((i) => i.system.equipped && !i.system.standard).reduce((n, i) => n + i.system.slots, 0) - (a.type === "caster" && melee.some((i) => ["daga", "cuchillo"].includes(i.system.base) && !i.system.magic) && g !== "fg1" ? 1 : 0);
  }
}
/** Las heridas son regla opcional en Frostgrave y básica en Stargrave. */
function setting(k, g) {
  if (g === "sg") return true;
  try { return game.settings.get("frostgrave", k); } catch { return true; }
}
export class BandData extends TDM {
  static defineSchema() {
    return {
      game: gameKey(), gold: num(0), xp: num(0), color: str("#7fd3ff"), home: str(), base: str(), upgrades: new f.ArrayField(str()),
      games: num(0), debt: num(0), tally: obj(), bonus: new f.ArrayField(obj()), secured: new f.ArrayField(obj()), bribe: bool(), rerolls: num(0), stage: num(0), last: obj(), improvedStat: bool(), improvedSpell: bool(), motto: str(), notes: new f.HTMLField(),
    };
  }
}
export class LootActorData extends TDM {
  static defineSchema() {
    return { kind: str("tesoro"), locked: bool(), lockTN: num(14), stuck: bool(), special: str(), notes: new f.HTMLField() };
  }
}
export class GearData extends TDM {
  static defineSchema() {
    return {
      game: gameKey(), slug: str(), base: str(), kind: str("equipo"), desc: str(), slots: num(1), buy: num(0), sell: num(0), magic: bool(), standard: bool(), equipped: bool(true), main: bool(), broken: bool(), jammed: bool(), loaded: bool(true), empDmg: bool(),
      weapon: obj(), mods: obj(), bonus: obj(), props: obj(), uses: bar(0),
    };
  }
}
export class PowerData extends TDM {
  static defineSchema() {
    return { game: gameKey(), slug: str(), school: str(), en: str(), baseCn: num(10), cn: num(10), strain: num(0), cats: str("L"), desc: str(), interference: bool(), forgotten: bool(), lastTurn: num(0), streak: num(0), improved: num(-1) };
  }
}
export class TraitData extends TDM {
  static defineSchema() { return { game: gameKey(), slug: str(), value: num(1), desc: str() }; }
}
export class InjuryData extends TDM {
  static defineSchema() { return { game: gameKey(), slug: str(), desc: str(), mods: obj() }; }
}
export class EffectData extends TDM {
  static defineSchema() {
    return { game: gameKey(), key: str(), desc: str(), mods: obj(), data: obj(), end: str(), until: str(), tn: num(0), source: str(), power: str(), cats: str(), charge: num(0) };
  }
}
