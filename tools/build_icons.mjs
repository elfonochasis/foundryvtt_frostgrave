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
const need = new Set("conversation house barn save padlock trophy drowning run hourglass clover".split(" "));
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
/* La silueta dice qué es: disco, miembro de banda; borde dentado, criatura; rombo, tesoro. El aro de color de la banda lo pinta el sistema. */
const RIM = { fg2: "#e8f8ff", fg1: "#f1d9a0", sg: "#dfe9ea" };
const SHAPE = {
  disco: (g, c) => `<circle cx="256" cy="256" r="252" fill="#06090b"/><circle cx="256" cy="256" r="234" fill="${RIM[g]}"/><circle cx="256" cy="256" r="220" fill="${c[1]}"/><path d="M36 256a220 220 0 0 1 440 0 300 150 0 0 1-440 0z" fill="${c[0]}"/>`,
  dentado: (g, c) => `<polygon points="${poly(24, 254, 0, 222)}" fill="#06090b"/><polygon points="${poly(24, 236, 0, 208)}" fill="#ffb9a6"/><circle cx="256" cy="256" r="202" fill="${c[1]}"/><path d="M54 256a202 202 0 0 1 404 0 280 140 0 0 1-404 0z" fill="${c[0]}"/>`,
  rombo: (g, c) => `<rect x="76" y="76" width="360" height="360" rx="34" transform="rotate(45 256 256)" fill="#06090b"/><rect x="94" y="94" width="324" height="324" rx="22" transform="rotate(45 256 256)" fill="#fff3c4"/><rect x="108" y="108" width="296" height="296" rx="14" transform="rotate(45 256 256)" fill="${c[0]}"/>`,
};
const TONE = {
  fg2: { soldier: ["#4d86ad", "#2f6286"], spec: ["#2389c4", "#12608f"], creature: ["#b3273f", "#861a2e"] },
  fg1: { soldier: ["#8d7440", "#6a5428"], spec: ["#b0761f", "#875512"], creature: ["#a92c1d", "#7f1c10"] },
  sg: { soldier: ["#3f7d86", "#285a62"], spec: ["#bd721c", "#90530e"], creature: ["#a62b45", "#7a1c31"] },
};
const SCH = { brujo: "#6d8f3a", cronomante: "#b8963e", elementalista: "#d0562a", encantador: "#4b7fc4", ilusionista: "#a34fb5", invocador: "#a12f3d", necromante: "#3f7b5f", runico: "#c2a24a", taumaturgo: "#d8c98a", adivino: "#5a63b8" };
const dark = (h, k = 0.3) => `#${[1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("")}`;
let n = 0;
const tok = (g, slug, img, tone, { shape = "disco", mark = "", size = 0.68 } = {}) => { n++; const o = 256 * (1 - size); fs.writeFileSync(path.join(toks, `${g}-${slug}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 512 512">${SHAPE[shape](g === "loot" ? "fg2" : g, tone)}<g transform="translate(${o} ${o}) scale(${size})" fill="#fffaf0" stroke="#06090b" stroke-width="26" stroke-linejoin="round" paint-order="stroke">${inner(img)}</g>${mark}</svg>\n`); };
const star = (c) => `<polygon points="${poly(10, 46, -90, 20).split(" ").map((p) => { const [x, y] = p.split(",").map(Number); return `${x.toFixed(1)},${(y - 194).toFixed(1)}`; }).join(" ")}" fill="${c}" stroke="#0b1012" stroke-width="6"/>`;
for (const [g, c] of Object.entries(CAT)) {
  for (const s of c.soldiers) tok(g, s.slug, s.img, TONE[g][s.spec ? "spec" : "soldier"]);
  for (const s of c.creatures) tok(g, s.slug, s.img, TONE[g].creature, { shape: "dentado", size: 0.64 });
}
for (const g of ["fg1", "fg2"]) for (const [k, s] of Object.entries(SCHOOLS)) { const h = SCH[k] ?? "#6b7fb0"; tok(g, k, s.img, [h, dark(h, 0.7)], { mark: star("#ffd86b") }); tok(g, `${k}-a`, s.img, [dark(h, 0.8), dark(h, 0.55)], { mark: star("#cfd8dc") }); }
Object.entries(BACKGROUNDS).forEach(([k, s], i) => { const h = ["#2ec4b6", "#e07a2f", "#c94f7c", "#6a8f3c", "#4f86d9", "#8a63d2", "#d1a02a", "#b23a3a"][i % 8]; tok("sg", k, s.img, [h, dark(h, 0.7)], { mark: star("#ffd86b") }); });
const LOOT = { central: ["open-treasure-chest", ["#f0b429", "#6b3d05"]], tesoro: ["swap-bag", ["#c98f2b", "#4a2c08"]], datos: ["id-card", ["#2ec4b6", "#0b3b3a"]], fisico: ["cargo-crate", ["#e07a2f", "#4a1f08"]] };
for (const [k, [img, t]] of Object.entries(LOOT)) tok(["datos", "fisico"].includes(k) ? "sg" : "loot", k, img, t, { shape: "rombo", size: 0.56 });
for (const k of ["datos", "fisico"]) fs.renameSync(path.join(toks, `sg-${k}.svg`), path.join(toks, `loot-${k}.svg`));
console.log(Object.values(credits).flat().length, "iconos y", n, "fichas");
