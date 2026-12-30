import { ID, GAMES, icon } from "./config.mjs";
export class FGActor extends Actor {
  get isFigure() { return ["caster", "soldier", "creature"].includes(this.type); }
  get band() { return this.isFigure ? game.actors.get(this.system.band) ?? null : null; }
  get G() { return GAMES[this.system.game] ?? GAMES.fg2; }
  /** Bando actual: el control por hechizo o poder manda sobre la banda. */
  get side() { const c = this.system.control; return c === "salvaje" ? "" : c || this.system.band || ""; }
  has(t) { return !!this.system.traits?.[t]; }
  get effectsOf() { return this.items.filter((i) => i.type === "effect"); }
  fx(k) { return this.effectsOf.find((e) => e.system.data[k]); }
  effect(key) { return this.effectsOf.find((e) => e.system.key === key); }
  gear(fn = () => true) { return this.items.filter((i) => i.type === "gear" && i.system.equipped && !i.system.broken && fn(i)); }
  prop(k) { return this.gear((i) => i.system.props[k] !== undefined && !(i.system.uses.max > 0 && i.system.uses.value < 1))[0] ?? null; }
  get powers() { return this.items.filter((i) => i.type === "power").sort((a, b) => a.system.cn - b.system.cn || a.name.localeCompare(b.name)); }
  /** Miembros de una banda (incluye los temporales). */
  get members() {
    if (this.type !== "band") return [];
    const o = { lider: 0, segundo: 1 };
    return game.actors.filter((a) => a.isFigure && a.system.band === this.id).sort((a, b) => (o[a.system.role] ?? 2) - (o[b.system.role] ?? 2) || b.system.specialist - a.system.specialist || a.name.localeCompare(b.name));
  }
  get leader() { return this.members.find((m) => m.system.role === "lider" && m.system.camp.fate !== "muerto") ?? null; }
  get second() { return this.members.find((m) => m.system.role === "segundo" && m.system.camp.fate !== "muerto") ?? null; }
  /** Armas a distancia utilizables, con las integradas en la armadura. La Hoja del vacío no deja usar las de más de un hueco. */
  get guns() { return this.gear((i) => i.system.weapon?.ranged && !(this.system.extra?.voidFight && i.system.slots > 1)); }
  async _preCreate(data, options, user) {
    const r = await super._preCreate(data, options, user);
    if (r === false) return false;
    if (this.type === "band" && !data.img) this.updateSource({ img: icon("flying-flag") });
    return r;
  }
}
export class FGItem extends Item {
  get usable() { return !(this.system.uses?.max > 0 && this.system.uses.value < 1); }
}
