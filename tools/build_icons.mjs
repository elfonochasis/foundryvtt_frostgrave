/**
 * Copia los iconos necesarios de https://github.com/game-icons/icons (CC BY 3.0) sin fondo
 * y dibuja las fichas redondas de cada ambientación. Uso: node tools/build_icons.mjs <carpeta-del-repo>
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CAT, SCHOOLS, BACKGROUNDS, TREASURES } from "../module/config.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), src = process.argv[2];
if (!src) throw new Error("Indica la carpeta del repositorio de iconos");
const need = new Set(["jammed", "cross-mark"]);
need.delete("jammed");
/* Nombres usados en el código */
for (const f of fs.readdirSync(path.join(root, "module")).filter((x) => x.endsWith(".mjs") && x !== "soporte.mjs")) {
  const s = fs.readFileSync(path.join(root, "module", f), "utf8");
  for (const re of [/icon\("([a-z0-9-]+)"\)/g, /\bic: "([a-z0-9-]+)"/g, /\bimg\("([a-z0-9-]+)"/g, /tex\("([a-z0-9-]+)"/g, /B_\([^;]*?, "([a-z]+(?:-[a-z]+)+|run|brain|falling|jetpack|spyglass)"[,)]/g, /marks\.push\(\["([a-z0-9-]+)"/g, /icon\([^)]*?\? "([a-z0-9-]+)" : "([a-z0-9-]+)"/g, /"([a-z]+(?:-[a-z0-9]+)+)"/g])
    for (const m of s.matchAll(re)) for (const n of m.slice(1)) if (n && n !== "jammed") need.add(n);
}
/* Nombres usados en los datos: estos tienen que existir */
const must = new Set();
for (const c of Object.values(CAT)) for (const k of ["gear", "soldiers", "creatures", "bases"]) for (const x of c[k]) { must.add(x.img); if (k === "creatures") for (const q of x.gear) if (q.img) must.add(q.img); }
for (const t of [SCHOOLS, BACKGROUNDS]) for (const x of Object.values(t)) must.add(x.img);
for (const t of Object.values(TREASURES)) for (const x of Object.values(t)) must.add(path.basename(x.img, ".svg"));
const byName = {};
for (const a of fs.readdirSync(src, { withFileTypes: true }))
  if (a.isDirectory() && !a.name.startsWith(".") && a.name !== "badges")
    for (const f of fs.readdirSync(path.join(src, a.name), { recursive: true }))
      if (String(f).endsWith(".svg")) byName[path.basename(String(f), ".svg")] ??= [a.name, path.join(src, a.name, String(f))];
const lost = [...must].filter((n) => !byName[n]);
if (lost.length) throw new Error(`Iconos inexistentes: ${lost.join(", ")}`);
const inner = (n) => fs.readFileSync(byName[n][1], "utf8").replace(/<\?xml[^>]*>/, "").replace(/<svg[^>]*>|<\/svg>/g, "").replace(/<path d="M0 0h512v512H0z"[^>]*\/?>(<\/path>)?/, "").replace(/\sfill="#[0-9a-f]{3,6}"/gi, "").replace(/\sfill-opacity="[^"]*"/g, "");
const credits = {}, icons = path.join(root, "icons"), toks = path.join(root, "assets/tokens");
for (const d of [icons, toks]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
for (const n of [...new Set([...need, ...must])].sort()) {
  if (!byName[n]) continue;
  (credits[byName[n][0]] ??= []).push(n);
  fs.writeFileSync(path.join(icons, `${n}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><g fill="#f4ead2">${inner(n)}</g></svg>\n`);
}
fs.writeFileSync(path.join(icons, "CREDITOS.md"), `# Iconos\n\nIconos de https://game-icons.net, licencia CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Modificados: sin fondo, recoloreados y, en \`assets/tokens\`, montados sobre un marco propio.\n\n${Object.entries(credits).map(([a, l]) => `- **${a}**: ${l.join(", ")}`).join("\n")}\n`);

/* ───────── Fichas ───────── */
const poly = (n, r, off = 0, r2 = r) => Array.from({ length: n }, (_, i) => { const a = ((i / n) * 360 + off) * (Math.PI / 180), q = i % 2 ? r2 : r; return `${(256 + Math.cos(a) * q).toFixed(1)},${(256 + Math.sin(a) * q).toFixed(1)}`; }).join(" ");
const FRAME = {
  // Hielo: disco facetado con esquirlas
  fg2: (c) => `<defs><radialGradient id="g" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></radialGradient></defs><circle cx="256" cy="256" r="250" fill="#081420"/><polygon points="${poly(28, 246, 0, 226)}" fill="#cdeeff"/><circle cx="256" cy="256" r="222" fill="url(#g)"/><path d="M60 170 190 118 250 40M452 330 340 402 300 470M96 366l70 20 24 74" fill="none" stroke="#dff6ff" stroke-opacity=".35" stroke-width="6"/><circle cx="256" cy="256" r="222" fill="none" stroke="#081420" stroke-width="8"/>`,
  // Cuero claveteado
  fg1: (c) => `<defs><radialGradient id="g" cx=".45" cy=".35" r=".8"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></radialGradient></defs><circle cx="256" cy="256" r="250" fill="#1a0f08"/><circle cx="256" cy="256" r="238" fill="#7b5327"/><circle cx="256" cy="256" r="238" fill="none" stroke="#c79a4b" stroke-width="5"/>${Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return `<circle cx="${(256 + Math.cos(a) * 221).toFixed(1)}" cy="${(256 + Math.sin(a) * 221).toFixed(1)}" r="9" fill="#e2c07a" stroke="#1a0f08" stroke-width="3"/>`; }).join("")}<circle cx="256" cy="256" r="203" fill="url(#g)" stroke="#1a0f08" stroke-width="8"/>`,
  // Escotilla con franjas de peligro
  sg: (c) => `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient><pattern id="h" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="44" height="44" fill="#ffb52e"/><rect width="22" height="44" fill="#14191b"/></pattern></defs><circle cx="256" cy="256" r="250" fill="#0b1012"/><circle cx="256" cy="256" r="230" fill="none" stroke="#5d6f74" stroke-width="28"/><path d="M93 93A230 230 0 0 1 419 93M93 419A230 230 0 0 0 419 419" fill="none" stroke="url(#h)" stroke-width="28"/><polygon points="${poly(12, 214, 15)}" fill="url(#g)" stroke="#0b1012" stroke-width="8"/>`,
};
const TONE = {
  fg2: { soldier: ["#5d7f97", "#1d3448"], spec: ["#3f8fb8", "#123a58"], creature: ["#8e3550", "#2c0f1f"] },
  fg1: { soldier: ["#8a7650", "#3b2c17"], spec: ["#a2742a", "#452a0c"], creature: ["#8f2a1f", "#330d08"] },
  sg: { soldier: ["#4a6c72", "#17282c"], spec: ["#b0742a", "#3f2509"], creature: ["#7c2f3e", "#260c13"] },
};
const SCH = { brujo: "#6d8f3a", cronomante: "#b8963e", elementalista: "#d0562a", encantador: "#4b7fc4", ilusionista: "#a34fb5", invocador: "#a12f3d", necromante: "#3f7b5f", runico: "#c2a24a", taumaturgo: "#d8c98a", adivino: "#5a63b8" };
const dark = (h, k = 0.3) => `#${[1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("")}`;
let n = 0;
const tok = (g, slug, img, tone, mark = "") => { n++; fs.writeFileSync(path.join(toks, `${g}-${slug}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 512 512">${FRAME[g === "loot" ? "fg2" : g](tone)}<g transform="translate(116 116) scale(.547)" fill="#06090b" opacity=".55"><g transform="translate(10 14)">${inner(img)}</g></g><g transform="translate(116 116) scale(.547)" fill="#fbf3df">${inner(img)}</g>${mark}</svg>\n`); };
const star = (c) => `<polygon points="${poly(10, 46, -90, 20).split(" ").map((p) => { const [x, y] = p.split(",").map(Number); return `${x.toFixed(1)},${(y - 194).toFixed(1)}`; }).join(" ")}" fill="${c}" stroke="#0b1012" stroke-width="6"/>`;
for (const [g, c] of Object.entries(CAT)) {
  for (const s of c.soldiers) tok(g, s.slug, s.img, TONE[g][s.spec ? "spec" : "soldier"]);
  for (const s of c.creatures) tok(g, s.slug, s.img, TONE[g].creature);
}
for (const g of ["fg1", "fg2"]) for (const [k, s] of Object.entries(SCHOOLS)) { const h = SCH[k] ?? "#6b7fb0"; tok(g, k, s.img, [h, dark(h)], star("#ffd86b")); tok(g, `${k}-a`, s.img, [dark(h, 0.75), dark(h, 0.22)], star("#cfd8dc")); }
Object.entries(BACKGROUNDS).forEach(([k, s], i) => { const h = ["#2ec4b6", "#e07a2f", "#c94f7c", "#6a8f3c", "#4f86d9", "#8a63d2", "#d1a02a", "#b23a3a"][i % 8]; tok("sg", k, s.img, [h, dark(h)], star("#ffd86b")); });
const LOOT = { central: ["open-treasure-chest", ["#f0b429", "#6b3d05"]], tesoro: ["swap-bag", ["#c98f2b", "#4a2c08"]], datos: ["id-card", ["#2ec4b6", "#0b3b3a"]], fisico: ["cargo-crate", ["#e07a2f", "#4a1f08"]] };
for (const [k, [img, t]] of Object.entries(LOOT)) tok(["datos", "fisico"].includes(k) ? "sg" : "loot", k, img, t);
for (const k of ["datos", "fisico"]) fs.renameSync(path.join(toks, `sg-${k}.svg`), path.join(toks, `loot-${k}.svg`));
console.log(Object.values(credits).flat().length, "iconos y", n, "fichas");
