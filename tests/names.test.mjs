import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
/** Miembros de ApplicationV2 que una ventana no puede pisar: Foundry 14 falla al abrirla. */
const TAKEN = ["form", "element", "window", "options", "position", "state", "rendered", "minimized", "hasFrame", "render", "submit", "tabGroups", "toggleControls", "changeTab", "parts", "isEditable", "document"];
test("ninguna ventana pisa un miembro de Foundry", () => {
  const bad = [];
  for (const f of ["app", "chronicle", "table", "workshop", "creator", "sheets"]) for (const m of fs.readFileSync(new URL(`../module/${f}.mjs`, import.meta.url), "utf8").matchAll(/^ {2}(?:async |get |set )?(\w+)(?:\(.*\) \{| = )/gm)) if (TAKEN.includes(m[1])) bad.push(`${f}: ${m[1]}`);
  assert.deepEqual(bad, []);
});
