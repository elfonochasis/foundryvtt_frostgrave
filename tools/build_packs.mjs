/** Genera los compendios LevelDB de packs/ a partir de module/data. Uso: npm run build:packs */
import { compilePack } from "@foundryvtt/foundryvtt-cli";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { GAMES, CAT, STAT, SCHOOLS, BACKGROUNDS, TREASURES, CREATURE, KINDS, icon, sign, catText, schoolName, traitName, gearData, powerData, soldierData, creatureData, encounterTable, UNWANTED, injuryItem, treasureRow, treasureData, itemByRoll, tradeDoc } from "../module/config.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "frostgrave-"));
const AB = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const id = (s) => [...crypto.createHash("sha256").update(s).digest()].slice(0, 16).map((b) => AB[b % 62]).join("");
const stats = { systemId: "frostgrave", systemVersion: "1.0.0", coreVersion: "13.346" }, P = {}, LS = ["fg2", "fg1", "sg"], COLOR = { fg2: "#1b5474", fg1: "#7a2013", sg: "#a86f12" };
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
const put = (pack, coll, key, d, sort = 0) => { const _id = id(`${pack}/${key}`); (P[pack] ??= []).push({ _id, _key: `!${coll}!${_id}`, folder: null, sort: sort * 1000, ownership: { default: 0 }, flags: {}, _stats: stats, ...d }); return _id; };
const folder = (pack, type, key, name, color, sort, parent = null) => { const _id = id(`${pack}/folder/${key}`); (P[pack] ??= []).push({ _id, _key: `!folders!${_id}`, type, name, color, sorting: "m", sort: sort * 1000, folder: parent, flags: {}, _stats: stats }); return _id; };
const actor = (pack, key, d, sort, f) => { const aid = id(`${pack}/${key}`); put(pack, "actors", key, { effects: [], ...d, folder: f, items: d.items.map((i, n) => { const _id = id(`${pack}/${key}/${n}`); return { _id, _key: `!actors.items!${aid}.${_id}`, effects: [], folder: null, sort: n * 1000, ownership: { default: 0 }, flags: {}, _stats: stats, ...i }; }) }, sort); };
const item = (pack, key, d, sort, f) => put(pack, "items", key, { effects: [], ...d, folder: f }, sort);
LS.forEach((g, gi) => {
  const c = CAT[g], G = GAMES[g], F = (p, t) => folder(p, t, g, G.label, COLOR[g], gi);
  const fs_ = F("soldados", "Actor"), fc = F("criaturas", "Actor"), fe = F("equipo", "Item"), fp = F("poderes", "Item"), ft = F("tesoros", "Item");
  c.soldiers.forEach((s, n) => actor("soldados", `${g}/${s.slug}`, soldierData(g, s.slug), n, fs_));
  const fam = [...new Set(c.creatures.map((x) => x.family))].map((k, n) => [k, folder("criaturas", "Actor", `${g}/${k}`, k, COLOR[g], n, fc)]);
  c.creatures.forEach((s, n) => actor("criaturas", `${g}/${s.slug}`, creatureData(g, s.slug), n, Object.fromEntries(fam)[s.family]));
  c.gear.forEach((x, n) => item("equipo", `${g}/${x.slug}`, gearData(g, x.slug), n, fe));
  c.injuries.forEach((x, n) => item("equipo", `${g}/les-${x[0]}`, injuryItem(g, x[0]), 100 + n, fe));
  if (g === "sg") c.powers.forEach((p, n) => item("poderes", `${g}/${p.slug}`, powerData(g, p.slug), n, fp));
  else { const fd = Object.fromEntries(Object.entries({ ...SCHOOLS, todas: { name: "Todas las escuelas" } }).map(([k, s], n) => [k, folder("poderes", "Item", `${g}/${k}`, s.name, COLOR[g], n, fp)])); c.powers.forEach((p, n) => item("poderes", `${g}/${p.slug}`, powerData(g, p.slug), n, fd[p.school])); }
  const fk = {}, name = (d) => (d.system.kind === "pocion" ? "Pociones" : ["arma", "armadura"].includes(d.system.kind) ? (g === "sg" ? "Armas avanzadas" : "Armas y armaduras mágicas") : { objeto: "Objetos mágicos", tecnologia: "Tecnología avanzada", artefacto: "Artefactos alienígenas" }[d.system.kind] ?? "Otros");
  Object.entries(TREASURES[g]).forEach(([k, d], n) => { const t = name(d); fk[t] ??= folder("tesoros", "Item", `${g}/${t}`, t, COLOR[g], Object.keys(fk).length, ft); item("tesoros", `${g}/${k}`, treasureData(g, k), n, fk[t]); });
});
/* ───────── Diarios: resúmenes propios; el texto completo está en los manuales ───────── */
const ul = (a) => `<ul>${a.map((x) => `<li>${x}</li>`).join("")}</ul>`, table = (h, rows) => `<table><thead><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const journal = (key, name, pages, sort, f) => { const jid = id(`reglas/${key}`); put("reglas", "journal", key, { name, folder: f, pages: pages.map(([t, html], n) => { const _id = id(`reglas/${key}/${n}`); return { _id, _key: `!journal.pages!${jid}.${_id}`, name: t, type: "text", title: { show: true, level: 1 }, text: { format: 1, content: html }, sort: n * 1000, ownership: { default: -1 }, flags: {}, _stats: stats }; }) }, sort); };
const FATE = { muerto: "Muerto", grave: "Herido grave", ok: "Recuperación completa", lesion: "Lesión permanente", pelos: "Por los pelos" };
const line = (s) => Object.values(STAT).map(([l], i) => { const k = Object.keys(STAT)[i], v = s[k]; return ["fight", "shoot", "will"].includes(k) ? sign(v) : v; });
LS.forEach((g, gi) => {
  const c = CAT[g], G = GAMES[g], f = folder("reglas", "JournalEntry", g, G.label, COLOR[g], gi), fg = g !== "sg";
  journal(`${g}/consulta`, `Consulta rápida: ${G.short}`, [
    ["El turno", `<p>1d20 de iniciativa; el orden vale para todo el turno.</p><ol>${G.phases.map((p, i) => `<li><b>${p}</b>. ${[`Se activa el ${G.leader.toLowerCase()} y hasta tres soldados a 3″${g === "fg1" ? "" : " y a la vista"}.`, `Lo mismo con el ${G.second.toLowerCase()}.`, "Los soldados que queden.", "Las criaturas sin control, de más a menos Salud."][i]}</li>`).join("")}</ol><p>Dos acciones por figura; una de ellas, de movimiento. El segundo movimiento recorre la mitad.</p>`],
    ["Combate y disparo", `${ul(["Combate: 1d20 + Combate cada uno. Gana el total más alto; daño = total + modificador del arma − Armadura.", "Cada aliado que apoya da +2, y los apoyos rivales se anulan entre sí.", `Disparo: 1d20 + Disparo contra 1d20 + Combate del blanco${g === "fg1" ? "" : ", hasta +10 a cada lado"}.`, ...(fg ? [] : ["Un 1 natural al disparar encasquilla el arma."])])}${table(["Al blanco del disparo", "Mod."], [["Cobertura ligera", "+2"], ["Cobertura pesada", "+4"], ["Terreno o figura interpuesta", "+1 cada uno"], ["Disparo apresurado (el tirador se ha movido)", "+1"], ["Objetivo grande", "−2"]])}`],
    [fg ? "Hechizos" : "Poderes", fg ? `<p>1d20 contra la dificultad. Se puede potenciar gastando Salud, un punto por +1.</p>${table(["Falla por", "Daño"], [["1-4", "0"], ["5-9", "1"], ["10-19", "2"], ["20 o más", "5"]])}<p>Dificultad añadida: +2 escuelas alineadas, +4 neutrales, +6 la opuesta.</p>` : "<p>1d20 contra la activación. Si se activa, se pierde Salud igual a la tensión. También se puede gastar Salud para subir la tirada, un punto por +1.</p>"],
    ["Rasgos", `<dl>${Object.values(c.traits).map(([n, d]) => `<dt><b>${esc(n)}</b></dt><dd>${esc(d)}</dd>`).join("")}</dl>`],
    ["Tras la partida", `<h2>Supervivencia</h2>${table(["1d20", "Soldado", G.leader], c.survival.lider.map(([a, b, k]) => [`${a}-${b}`, FATE[c.survival.soldado.find((x) => a >= x[0] && a <= x[1])[2]], FATE[k]]))}<h2>Lesiones permanentes</h2>${table(["1d20", "Lesión", "Efecto"], c.injuries.map((x) => [x[2] === x[3] ? x[2] : `${x[2]}-${x[3]}`, esc(x[1]), esc(x[4])]))}<h2>Experiencia</h2>${table(["PX", "Por"], c.xp.rows.map(([, v, t, m]) => [v, `${esc(t)}${m ? ` (máx. ${m})` : ""}`]))}<p>100 puntos dan un nivel.${c.xp.cap ? ` Máximo de ${c.xp.cap} por partida.` : ""}</p>`],
    [fg ? "Bases y recursos" : "Mejoras de la nave", `${c.bases.length ? `<h2>Bases</h2>${table(["Base", "Ventaja"], c.bases.map((x) => [esc(x.name), esc(x.desc)]))}` : ""}<h2>${fg ? "Recursos" : "Mejoras"}</h2>${table(["Nombre", G.cur, "Efecto"], c.upgrades.map((x) => [esc(x.name), x.cost, esc(x.desc)]))}`],
  ], 0, f);
  journal(`${g}/perfiles`, `Perfiles: ${G.short}`, [["Soldados", table(["Soldado", ...Object.values(STAT).map((x) => x[0]), G.cur], c.soldiers.map((s) => [`${esc(s.name)}${s.spec ? " ★" : ""}`, ...line(s.stats), s.cost || "gratis"]))], ["Criaturas", table(["Criatura", ...Object.values(STAT).map((x) => x[0]), "Rasgos"], c.creatures.map((s) => [esc(s.name), ...line(s.stats), Object.entries(s.traits).map(([k, v]) => esc(traitName(g, k, v))).join(", ")]))], [G.powers, table([G.power, fg ? "Escuela" : "Tensión", G.cn, "Tipo", "Efecto"], c.powers.map((p) => [esc(p.name), fg ? schoolName(g, p.school) : p.strain, p.cn, catText(p.cats), esc(p.desc)]))], ...(fg ? [] : [["Trasfondos", Object.values(BACKGROUNDS).map((b) => `<h3>${esc(b.name)}</h3><p>${esc(b.desc)}</p>`).join("")]])], 1, f);
  journal(`${g}/escenarios`, `Escenarios: ${G.short}`, c.scenarios.map((s) => [s.name, `<p><em>Manual, p. ${s.page}. Tirada: ${s.roll[0] === s.roll[1] ? s.roll[0] : s.roll.join("-")}.</em></p><h3>Preparación</h3><p>${esc(s.setup)}</p><h3>Reglas</h3>${ul(s.rules.map(esc))}${s.xp.length ? `<h3>Experiencia</h3>${ul(s.xp.map(([v, t, m]) => `+${v}: ${esc(t)}${m && m < 90 ? ` (máx. ${m})` : ""}`))}` : ""}${s.loot ? `<h3>${G.loot}</h3><p>${esc(s.loot)}</p>` : ""}`]), 2, f);
});
/* ───────── Tablas ───────── */
const rolltable = (key, name, rows, f, sort, img = "rolling-dices") => { const tid = id(`tablas/${key}`); put("tablas", "tables", key, { name, img: icon(img), description: "", formula: `1d${rows.at(-1)[1]}`, replacement: true, displayRoll: true, folder: f, results: rows.map(([a, b, t], n) => { const _id = id(`tablas/${key}/${n}`); return { _id, _key: `!tables.results!${tid}.${_id}`, type: "text", name: "", description: esc(t), img: icon(img), weight: b - a + 1, range: [a, b], drawn: false, flags: {}, _stats: stats }; }) }, sort); };
const rowTxt = (g, r) => [r.gc && `${r.gc} ${GAMES[g].cur}`, r.x && `1d20 × ${r.x} ${GAMES[g].cur}`, r.pocion && `Pociones: ${r.pocion}`, r.pergamino && `Pergaminos: ${r.pergamino}`, r.arma && (g === "sg" ? "Arma avanzada" : "Arma o armadura mágica"), r.objeto && "Objeto mágico", r.grimorio && "Grimorio", r.info && tradeDoc("informacion", r.info).name, r.secreto && tradeDoc("secreto", r.secreto).name, r.comercio && tradeDoc("mercancia", r.comercio).name, r.tec1 && "Tecnología avanzada (tabla 1)", r.tec2 && "Tecnología avanzada (tabla 2)", r.artefacto && "Artefacto alienígena"].filter(Boolean).join(" y ");
const mob = (g, row) => row.map(([k, n]) => `${CREATURE(g, k).name}${n > 1 ? ` ×${n}` : ""}`).join(", "), d20 = [...Array(20).keys()].map((i) => i + 1);
LS.forEach((g, gi) => {
  const c = CAT[g], G = GAMES[g], f = folder("tablas", "RollTable", g, G.label, COLOR[g], gi); let n = 0;
  const T = (k, t, rows, img) => rolltable(`${g}/${k}`, `${t} (${G.short})`, rows, f, n++, img);
  if (g === "sg") { T("fisico", "Botín físico", d20.map((d) => [d, d, rowTxt(g, treasureRow(g, d, "fisico"))]), "cargo-crate"); T("datos", "Botín de datos", d20.map((d) => [d, d, rowTxt(g, treasureRow(g, d, "datos"))]), "id-card"); T("encuentros", "Encuentros aleatorios", encounterTable(g).map((r, i) => [i + 1, i + 1, mob(g, r)]), "paw-print"); for (const [k, t] of [["arma", "Armas avanzadas"], ["tec1", "Tecnología avanzada 1"], ["tec2", "Tecnología avanzada 2"], ["artefacto", "Artefactos alienígenas"]]) T(k, t, d20.map((d) => [d, d, TREASURES.sg[itemByRoll(g, k, d)].name])); }
  else { T("tesoro", "Tesoro", d20.map((d) => [d, d, rowTxt(g, treasureRow(g, d))]), "open-treasure-chest"); encounterTable(g).forEach((t, i) => T(`enc${i}`, `Encuentros, nivel ${i + 1}`, t.map((r, j) => [j + 1, j + 1, mob(g, r)]), "paw-print")); for (const [k, t] of [["arma", "Armas y armaduras mágicas"], ["objeto", "Objetos mágicos"]]) T(k, t, d20.filter((d) => TREASURES[g][itemByRoll(g, k, d)]).map((d) => [d, d, TREASURES[g][itemByRoll(g, k, d)].name])); }
  T("lesiones", "Lesiones permanentes", c.injuries.map((x) => [x[2], x[3], `${x[1]}: ${x[4]}`]).map((r, i, a) => [i && r[0] <= a[i - 1][1] ? a[i - 1][1] + 1 : r[0], r[1], r[2]]), "arm-bandage");
  T("escenarios", "Escenarios", c.scenarios.map((s) => [s.roll[0], s.roll[1], s.name]).sort((a, b) => a[0] - b[0]), "treasure-map");
});
/* ───────── Macros ───────── */
[["Mover", "move", "walking-boot"], ["Combatir", "fight", "crossed-swords"], ["Disparar", "shoot", "targeting"], ["Hechizo o poder", "power", "spell-book"], ["Recoger o desbloquear", "loot", "open-treasure-chest"], ["Usar objeto", "item", "swap-bag"], ["Automática (criatura)", "ai", "brain"]].forEach(([n, k, i], s) => put("macros", "macros", k, { name: n, type: "script", scope: "global", img: icon(i), command: `game.frostgrave.M.action("${k}", {});` }, s));
put("macros", "macros", "mesa", { name: "Mesa de guerra", type: "script", scope: "global", img: icon("treasure-map"), command: "game.user.isGM && game.frostgrave.TableApp.open();" }, 20);
put("macros", "macros", "creador", { name: "Creador de banda", type: "script", scope: "global", img: icon("three-friends"), command: "new game.frostgrave.CreatorApp().render(true);" }, 21);
put("macros", "macros", "ordenes", { name: "Cumplir órdenes", type: "script", scope: "global", img: icon("run"), command: `game.frostgrave.M.action("orders", {});` }, 22);
put("macros", "macros", "taller", { name: "Taller de mapas", type: "script", scope: "global", img: icon("position-marker"), command: "game.user.isGM && game.frostgrave.WorkshopApp.open();" }, 23);
put("macros", "macros", "campana", { name: "Campaña", type: "script", scope: "global", img: icon("open-book"), command: "game.frostgrave.ChronicleApp.open();" }, 24);
void [KINDS, UNWANTED];
fs.rmSync(`${root}/packs`, { recursive: true, force: true });
fs.mkdirSync(`${root}/packs`, { recursive: true });
for (const [pack, docs] of Object.entries(P)) {
  if (new Set(docs.map((d) => d._id)).size !== docs.length) throw new Error(`Identificadores repetidos en ${pack}`);
  const dir = path.join(tmp, pack);
  fs.mkdirSync(dir);
  docs.forEach((d) => fs.writeFileSync(path.join(dir, `${d._id}.json`), JSON.stringify(d)));
  await compilePack(dir, `${root}/packs/${pack}`, { log: false });
  console.log(pack, docs.length);
}
fs.rmSync(tmp, { recursive: true, force: true });
