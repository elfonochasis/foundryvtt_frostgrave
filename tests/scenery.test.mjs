import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

globalThis.foundry ??= { utils: {} };
const { art, artFor, packArt } = await import("../module/scenery.mjs");
const G = await import("../module/geometry.mjs");
const file = (a) => existsSync(new URL(`../assets/terreno/${a.n}.webp`, import.meta.url));
const ring = (r, n) => Array.from({ length: n }, (_, i) => G.polar({ x: 9, y: 7 }, (i / n) * 360, r));

test("toda pieza de reglas tiene imagen en las tres ambientaciones", () => {
  const p = { x: 9, y: 7 }, L = [["ruina", G.box(p, 4, 0.5, 30)], ["ruina", G.box(p, 0.5, 14)], ["ruina", ring(0.5, 14)], ["bajo", G.box(p, 3, 0.5)], ["bajo", G.box(p, 16, 0.25)], ["edificio", G.box(p, 4, 3)], ["edificio", G.box(p, 4, 1.8)], ["edificio", ring(1.6, 20)], ["puente", G.box(p, 1.4, 1)], ["puente", G.box(p, 2.4, 4.2)], ["agua", G.box(p, 8, 3.2)], ["agua", ring(2.4, 14)], ["escombro", ring(2, 14)], ["maleza", ring(1.4, 14)], ["lava", ring(1.8, 14)], ["humo", ring(2, 40)]];
  for (const g of ["fg1", "fg2", "sg"]) for (const [key, poly] of L) for (let i = 0; i < 4; i++) {
    const q = poly.map((v) => ({ x: v.x + i * 1.3, y: v.y + i * 0.7 })), a = artFor(q, key, {}, g);
    assert.ok(a.length, `${g} ${key}`);
    for (const x of a) assert.ok(file(x), `${x.n} no existe`);
  }
});
test("los adornos existen donde se ofrecen", () => {
  for (const [n, gs] of [["piso", 3], ["rincon", 3], ["plaza", 3], ["barriles", 3], ["rocas", 3], ["tronco", 2], ["tocon", 2], ["hoguera", 2], ["obelisco", 2]]) for (const g of ["fg2", "fg1", "sg"].slice(0, gs)) for (let v = 0; v < 3; v++) assert.ok(file(art(n, g, { x: 0, y: 0 }, { v: v + 1 })), `${n} ${g}`);
  for (const n of ["generador", "tuberias", "neumaticos", "carga"]) assert.ok(file(art(n, "sg", { x: 0, y: 0 })));
});
test("un tramo largo se reparte en módulos que cubren justo su longitud", () => {
  const a = artFor(G.box({ x: 10, y: 5 }, 12, 0.5), "ruina", {}, "fg2"), k = packArt(a, G.box({ x: 10, y: 5 }, 12, 0.5));
  assert.equal(k.w, 12); assert.ok(a.length > 2); assert.ok(Math.abs(a.reduce((n, x) => n + x.x, 0) / a.length - 10) < 1e-6);
});
