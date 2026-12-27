/** Reglas puras: sin Foundry, para poder probarlas con node --test. */

export const STATS = ["move", "fight", "shoot", "armour", "will", "health"];
export const isFG = (g) => g !== "sg";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Ningún miembro de una banda suma más de +10 a una tirada (2.ª edición y Stargrave). */
export const capBonus = (game, bonus, member = true) => (game === "fg1" || !member ? bonus : Math.min(10, bonus));

/** Tirada con número objetivo: 20 natural siempre supera, 1 natural siempre falla (2.ª edición y Stargrave). */
export function statRoll({ game, die, bonus = 0, tn, member = true }) {
  const b = capBonus(game, bonus, member), total = die + b;
  const natural = game === "fg1" ? 0 : die === 20 ? 1 : die === 1 ? -1 : 0;
  return { die, bonus: b, total, natural, ok: natural ? natural > 0 : total >= tn, miss: Math.max(0, tn - total) };
}

/** Daño de un golpe: total + modificador - armadura, después multiplicadores y crítico. */
export function damageOf({ game, total, dmg = 0, armour, mult = 1, crit = false, critExtra = true }) {
  let d = Math.max(0, total + dmg - armour) * mult;
  if (crit && critExtra) d = game === "fg1" ? d * 2 : Math.max(0, total + dmg - armour) * mult + 5;
  return Math.floor(d);
}

/**
 * Combate cuerpo a cuerpo. Cada lado: {die, bonus, dmg, armour, mult, immuneCrit, member}.
 * dmg ya incluye el efecto del bastón rival. Devuelve quién gana y el daño de cada uno.
 */
export function fight({ game, crits, a, b }) {
  const side = (s) => ({ ...s, b: capBonus(game, s.bonus, s.member), crit: !!crits && s.die === 20 });
  const A = side(a), B = side(b);
  A.total = A.die + A.b;
  B.total = B.die + B.b;
  const winA = A.crit || (!B.crit && A.total >= B.total), winB = B.crit || (!A.crit && B.total >= A.total);
  const hit = (w, l) => damageOf({ game, total: w.total, dmg: w.dmg, armour: l.armour, mult: w.mult ?? 1, crit: w.crit, critExtra: !l.immuneCrit });
  return { a: A.total, b: B.total, critA: A.crit, critB: B.crit, bonusA: A.b, bonusB: B.b, winner: winA && winB ? "empate" : winA ? "a" : "b", toB: winA ? hit(A, B) : 0, toA: winB ? hit(B, A) : 0 };
}

/** Ataque a distancia. El blanco gana los empates. */
export function shoot({ game, crits, s, t }) {
  const sb = capBonus(game, s.bonus, s.member), tb = capBonus(game, t.bonus, t.member);
  const total = s.die + sb, def = t.die + tb;
  const crit = !!crits && s.die === 20, dodge = !!crits && t.die === 20;
  const hit = game === "fg1" ? crit || total > def : dodge ? false : crit || total > def;
  return { total, def, sb, tb, crit, dodge, hit, dmg: hit ? damageOf({ game, total, dmg: s.dmg, armour: t.armour, mult: s.mult ?? 1, crit, critExtra: !t.immuneCrit }) : 0, jam: game === "sg" && s.die === 1 };
}

/** Modificadores por apoyo: solo uno de los dos puede acabar con bonificación, máximo +6. */
export function support(nA, nB) {
  const d = (Math.min(3, nA) - Math.min(3, nB)) * 2;
  return { a: Math.max(0, d), b: Math.max(0, -d) };
}

/** Daño por fallo de lanzamiento. */
export const castFailDamage = (miss) => (miss >= 20 ? 5 : miss >= 10 ? 2 : miss >= 5 ? 1 : 0);
/** Lanzamiento de hechizo o activación de poder. */
export function cast({ game, die, bonus = 0, cn, empower = 0, member = true }) {
  const b = capBonus(game, bonus, member), raw = die + b, total = raw + empower, ok = total >= cn;
  return { raw, total, ok, miss: ok ? 0 : cn - total, damage: !ok && game !== "sg" ? castFailDamage(cn - total) : 0, value: ok && game === "fg2" ? Math.max(14, total) : total };
}
/** Cuánto se puede potenciar: en la 2.ª edición nunca por encima de 18 salvo Invocar Demonio. */
export function maxEmpower({ game, raw, health, strain = 0, free = false }) {
  const hp = game === "sg" ? Math.max(0, health - strain - 1) : health;
  return game === "fg2" && !free ? clamp(18 - raw, 0, hp) : Math.max(0, hp);
}
export const demonType = (over) => (over >= 13 ? "demonioMayor" : over >= 6 ? "demonioMenor" : "diablillo");
export const wildDemon = (d) => (d >= 18 ? "demonioMayor" : d >= 11 ? "demonioMenor" : "diablillo");

export const fallDamage = (h, immune = false) => (immune || h < 3 ? 0 : Math.floor(h * 1.5));
export const swimMod = (game, o) =>
  isFG(game) ? (o.body === "ligera" ? -2 : o.body === "pesada" ? -5 : 0) + (o.shield ? -1 : 0) + (o.loot ? -2 : 0) : (o.body === "ligera" ? -2 : o.body ? -3 : 0) + (o.loot ? -2 : 0) + (o.robot ? -3 : 0);

/** Herido: 4 de Salud o menos sin estar a su valor inicial. */
export const isWounded = (hp, max) => hp > 0 && hp <= 4 && hp < max;
/** Acciones disponibles al activarse. */
export function actionsFor({ wounded, poisoned, stunned, cap, skip, extra = 0 }) {
  if (skip) return 0;
  const one = wounded || poisoned || stunned || cap === 1;
  return (one ? 1 : 2) + extra;
}
/** Distancia de cada acción de movimiento: entera la primera, la mitad las siguientes. */
export const moveAllowance = (move, made) => (made > 0 ? move / 2 : move);

/* ───────── Campaña ───────── */
export const tier = (rows, d) => rows.find(([a, b]) => d >= a && d <= b);
export const apprenticeCost = (game, level) => (game === "fg1" ? (level - 10) * 10 + 300 : (level - 6) * 10 + 160);
/** Perfil del aprendiz a partir del perfil real del mago. */
export function apprenticeStats(game, w) {
  return game === "fg1"
    ? { move: 6, fight: w.fight - 2, shoot: w.shoot - 2, armour: 10, will: w.will - 2, health: w.health - 4 }
    : { move: w.move, fight: w.fight - 2, shoot: w.shoot, armour: 10, will: w.will - 2, health: w.health - 2 };
}
/** Suma de experiencia con topes por logro y por partida. */
export function sumXP(def, counts, extras = []) {
  let base = 0;
  for (const [k, v, , max] of def.rows) base += Math.min(max ?? Infinity, v * (counts[k] ?? 0));
  for (const [v, n] of extras) base += v * n;
  return def.cap ? Math.min(def.cap, base) : base;
}
export const rerolls = (diff) => (diff >= 17 ? 3 : diff >= 13 ? 2 : diff >= 9 ? 1 : 0);
export const balanceLevel = (diff) => (diff >= 15 ? 3 : diff >= 11 ? 2 : diff >= 8 ? 1 : 0);

/* ───────── Turno ───────── */
export const PHASES = ["lider", "segundo", "soldados", "criaturas"];
/** Orden de jugadores por iniciativa; devuelve los grupos empatados que deben repetir. */
export function initiativeOrder(rolls) {
  const s = Object.entries(rolls).sort((a, b) => b[1] - a[1]);
  const ties = [];
  for (let i = 0; i < s.length; i++) { const g = s.filter((x) => x[1] === s[i][1]).map((x) => x[0]); if (g.length > 1 && !ties.some((t) => t.includes(s[i][0]))) ties.push(g); }
  return { order: s.map((x) => x[0]), ties };
}
export const vanishes = (end, d) => (end.max != null && d <= end.max) || (end.min != null && d >= end.min);
