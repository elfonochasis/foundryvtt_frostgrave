import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { cleanCampaign, columns, dropMission, loops, newCampaign, newMission, stateOf } from "../module/adventure.mjs";
import * as G from "../module/geometry.mjs";
const chain = () => { const c = newCampaign("fg2"), [a] = c.missions, b = newMission(a.arc, { after: [a.id], cond: "victoria" }), d = newMission(a.arc, { after: [a.id], cond: "derrota" }), e = newMission(a.arc, { after: [d.id] }); c.missions.push(b, d, e); return { c, a, b, d, e }; };
test("las misiones se abren o se cierran según el resultado", () => {
  const { c, a, b, d, e } = chain();
  assert.deepEqual([a, b, d, e].map((m) => stateOf(c, m)), ["abierta", "bloqueada", "bloqueada", "bloqueada"]);
  a.status = "hecha"; a.result = { outcome: "victoria" };
  assert.deepEqual([a, b, d, e].map((m) => stateOf(c, m)), ["hecha", "abierta", "cerrada", "cerrada"]);
});
test("mapa por columnas, sin círculos y sin cabos sueltos al borrar", () => {
  const { c, a, b, d, e } = chain();
  assert.deepEqual(columns(c, a.arc).map((x) => x.length), [1, 2, 1]);
  assert.equal(loops(c, a.id, e.id), true); assert.equal(loops(c, e.id, b.id), false);
  dropMission(c, d.id); assert.deepEqual(e.after.length ? c.missions.find((m) => m.id === e.id).after : [], []);
});
test("importar descarta lo inválido y rompe los círculos", () => {
  assert.equal(cleanCampaign({ game: "otro", missions: [] }, ["fg2"]), null);
  const c = cleanCampaign({ game: "fg2", name: "X", missions: [{ id: "1", after: ["2", "nadie"], reward: { gold: "x" } }, { id: "2", after: ["1"] }] }, ["fg2"]);
  assert.deepEqual(c.missions.map((m) => m.after), [[], ["1"]]); assert.equal(c.missions[0].reward.gold, 0); assert.equal(c.arcs.length, 1);
});
test("el camino sale tenso: en campo abierto es una sola recta", () => {
  assert.equal(G.findPath({ x: 1, y: 1 }, { x: 8, y: 4 }, { bounds: { x0: 0, y0: 0, x1: 12, y1: 12 }, near: 0.5 }).length, 2);
});
