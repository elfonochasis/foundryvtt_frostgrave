import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CAT, TREASURES, SCHOOLS, BACKGROUNDS, SCENARIOS, encounterTable, UNWANTED, soldierData, creatureData, powerData, lootData, treasureRow, itemByRoll, potionByRoll, randomSpell, POWER, CREATURE, SOLDIER } from "../module/config.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), has = (src) => fs.existsSync(path.join(root, src.replace("systems/frostgrave/", "")));
const GS = ["fg1", "fg2", "sg"];
test("cada documento tiene sus imágenes", () => {
  const lost = new Set(), see = (d) => { if (!has(d.img)) lost.add(d.img); (d.items ?? []).forEach(see); };
  for (const g of GS) { CAT[g].soldiers.forEach((s) => see(soldierData(g, s.slug))); CAT[g].creatures.forEach((s) => see(creatureData(g, s.slug))); CAT[g].powers.forEach((p) => see(powerData(g, p.slug))); Object.values(TREASURES[g]).forEach(see); }
  for (const g of ["fg1", "fg2"]) for (const k of Object.keys(SCHOOLS)) for (const a of ["", "-a"]) see({ img: `systems/frostgrave/assets/tokens/${g}-${k}${a}.svg` });
  for (const k of Object.keys(BACKGROUNDS)) see({ img: `systems/frostgrave/assets/tokens/sg-${k}.svg` });
  for (const k of ["central", "tesoro", "datos", "fisico"]) see(lootData(k));
  assert.deepEqual([...lost], []);
});
test("los iconos citados en el código existen", () => {
  const lost = new Set();
  for (const f of fs.readdirSync(path.join(root, "module")).filter((x) => x.endsWith(".mjs") && x !== "soporte.mjs")) for (const m of fs.readFileSync(path.join(root, "module", f), "utf8").matchAll(/(?:icon\(|\bic: |\bimg\()"([a-z0-9-]+)"/g)) if (!fs.existsSync(path.join(root, "icons", `${m[1]}.svg`))) lost.add(`${f}: ${m[1]}`);
  assert.deepEqual([...lost], []);
});
test("las tablas de tesoro cubren 1d20 y apuntan a objetos reales", () => {
  for (const g of GS) for (let d = 1; d <= 20; d++) {
    for (const k of g === "sg" ? ["datos", "fisico"] : ["fisico"]) assert.ok(Object.keys(treasureRow(g, d, k)).length, `${g} ${k} ${d}`);
    for (const t of g === "sg" ? ["arma", "tec1", "tec2", "artefacto"] : ["arma", "objeto"]) assert.ok(TREASURES[g][itemByRoll(g, t, d)], `${g} ${t} ${d}`);
    if (g !== "sg") { assert.ok(potionByRoll(g, d) || (g === "fg2" && d >= 19 && potionByRoll(g, 20 + d)), `poción ${g} ${d}`); for (let e = 1; e <= 20; e++) assert.ok(POWER(g, randomSpell(g, d, e)), `${g} hechizo ${d}/${e}`); }
  }
});
test("encuentros y escenarios apuntan a criaturas reales", () => {
  for (const g of GS) for (const t of encounterTable(g)) for (const r of g === "sg" ? [t] : t) for (const [k] of r) assert.ok(CREATURE(g, k), `${g} ${k}`);
  for (const r of Object.values(UNWANTED)) for (const [k] of r ?? []) assert.ok(CREATURE("sg", k), k);
  for (const g of GS) { const l = SCENARIOS.filter((s) => s.game === g).flatMap((s) => Array.from({ length: s.roll[1] - s.roll[0] + 1 }, (_, i) => s.roll[0] + i)).sort((a, b) => a - b); assert.deepEqual(l, [...Array(20).keys()].map((i) => i + 1), g); }
});
test("recuento de los manuales", () => {
  assert.equal(CAT.fg2.powers.filter((p) => p.school !== "todas").length, 80); assert.equal(CAT.fg1.powers.filter((p) => p.school !== "todas").length, 80);
  assert.equal(Object.keys(BACKGROUNDS).length, 8); assert.ok(SOLDIER("sg", "recluta"));
});
