import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../module/rules.mjs";
import * as G from "../module/geometry.mjs";
test("combate: daño, empate y crítico", () => {
  const s = (die, bonus, armour, dmg = 0) => ({ die, bonus, armour, dmg, member: true });
  assert.deepEqual([R.fight({ game: "fg2", a: s(15, 3, 10), b: s(5, 2, 12) })].map((r) => [r.winner, r.toB, r.toA])[0], ["a", 6, 0]);
  const e = R.fight({ game: "fg2", a: s(10, 3, 10), b: s(11, 2, 10) });
  assert.equal(e.winner, "empate"); assert.equal(e.toA, 3); assert.equal(e.toB, 3);
  assert.equal(R.fight({ game: "fg2", crits: true, a: s(20, 0, 10), b: s(19, 9, 10) }).toB, 15);
  assert.equal(R.fight({ game: "fg1", crits: true, a: s(20, 0, 10), b: s(19, 9, 10) }).toB, 20);
});
test("disparo: el blanco gana los empates y el 1 encasquilla solo en Stargrave", () => {
  const f = (game, d, b, e, t) => R.shoot({ game, crits: true, s: { die: d, bonus: b, dmg: 2 }, t: { die: e, bonus: t, armour: 10 } });
  assert.equal(f("fg2", 10, 2, 10, 2).hit, false); assert.equal(f("fg2", 15, 2, 5, 2).dmg, 9);
  assert.equal(f("sg", 1, 9, 1, 0).jam, true); assert.equal(f("fg2", 1, 9, 1, 0).jam, false);
});
test("lanzamiento", () => {
  assert.deepEqual([4, 5, 9, 10, 19, 20].map(R.castFailDamage), [0, 1, 1, 2, 2, 5]);
  assert.equal(R.cast({ game: "fg2", die: 9, cn: 10, empower: 1 }).ok, true);
  assert.equal(R.cast({ game: "fg2", die: 9, cn: 10, empower: 1 }).value, 14);
  assert.equal(R.cast({ game: "sg", die: 1, cn: 14 }).damage, 0);
});
test("tiradas de característica: 1 y 20 naturales", () => {
  assert.equal(R.statRoll({ game: "fg2", die: 20, bonus: -5, tn: 30 }).ok, true);
  assert.equal(R.statRoll({ game: "sg", die: 1, bonus: 9, tn: 5 }).ok, false);
  assert.equal(R.statRoll({ game: "fg1", die: 20, bonus: 0, tn: 24 }).ok, false);
});
test("aprendiz", () => { assert.deepEqual(R.apprenticeStats("fg2", { move: 6, fight: 2, shoot: 0, armour: 10, will: 4, health: 14 }), { move: 6, fight: 0, shoot: 0, armour: 10, will: 2, health: 12 }); });
test("acciones y movimiento", () => {
  assert.equal(R.actionsFor({ wounded: true }), 1); assert.equal(R.actionsFor({}), 2); assert.equal(R.moveAllowance(6, 1), 3);
  assert.equal(R.isWounded(4, 12), true); assert.equal(R.isWounded(4, 4), false);
});
test("caminos: terreno difícil al doble y rodeo de muros", () => {
  const rough = { poly: G.box({ x: 5, y: 0 }, 4, 4), rough: true };
  assert.ok(Math.abs(G.pathCost([{ x: 0, y: 0 }, { x: 10, y: 0 }], [rough]).cost - 14) < 0.35);
  const wall = { poly: G.box({ x: 5, y: 5 }, 0.5, 6), solid: true }, p = G.findPath({ x: 1, y: 5 }, { x: 9, y: 5 }, { terrain: [wall], bounds: { x0: 0, y0: 0, x1: 20, y1: 20 }, r: 0.5 });
  assert.ok(p.length > 2); for (let i = 1; i < p.length; i++) assert.equal(G.crossShape(p[i - 1], p[i], wall), false);
});
