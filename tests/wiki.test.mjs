import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { make } from "../tools/wiki.mjs";
const w = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../wiki");
test("la guía está al día con los datos (npm run wiki)", () => { assert.ok(fs.readFileSync(`${w}/datos.js`, "utf8") === make(), "wiki/datos.js no coincide con module/data"); });
test("las imágenes de la guía existen", () => {
  const src = make(), lost = new Set();
  for (const m of src.matchAll(/"(\.\.\/(?:icons|assets)\/[^"]+)"/g)) if (!fs.existsSync(path.join(w, m[1]))) lost.add(m[1]);
  for (const m of fs.readFileSync(`${w}/guia.js`, "utf8").matchAll(/f\("(\w+)"/g)) for (const g of ["fg1", "fg2", "sg"]) if (!fs.existsSync(`${w}/img/${g}-${m[1]}.webp`)) lost.add(`${g}-${m[1]}`);
  assert.deepEqual([...lost], []);
});
