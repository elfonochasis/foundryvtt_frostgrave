const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const llano = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/* Lo que marca cada lector se queda en su navegador. Si no deja guardar, dura lo que la página. */
const guarda = { lee(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, pon(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } } };
let rev = guarda.lee("fg-wiki-rev", {}), visto = guarda.lee("fg-wiki-visto", {}), g = "fg2", filtro = "todos";
const NOMBRE = { fg1: "Frostgrave 1", fg2: "Frostgrave 2", sg: "Stargrave" }, STAT = ["M", "C", "D", "A", "V", "S"], STATN = ["Movimiento", "Combate", "Disparo", "Armadura", "Voluntad", "Salud"];
const J = () => DATOS[g], sg = () => g === "sg", tit = (c) => (sg() && c.ts) || c.t, corto = (c) => (sg() && c.cs) || c.c, frase = (c) => (sg() && c.xs) || c.x;
const ruta = (r) => `#${g}${r.replaceAll("/", "-")}`;
/* Pide un segundo clic en el propio botón: sirve también donde el navegador no deja abrir avisos. */
const seguro = (b, t) => { if (b.classList.contains("seguro")) return true; const o = b.textContent; b.classList.add("seguro"); b.textContent = t; setTimeout(() => { b.classList.remove("seguro"); b.textContent = o; }, 4000); return false; };
const cuenta = (rows) => rows.reduce((a, r) => { const s = rev[r.id]?.s; if (s) a[s]++; return a; }, { ok: 0, mal: 0, n: rows.length });
const todas = (j = J()) => j.cats.flatMap((c) => c.rows);

/* ── Portada: la mesa, con los capítulos como puntos de una ruta ── */
const RUTA = [[8, 87], [22, 79], [36, 87], [50, 78], [64, 87], [78, 78], [92, 68], [79, 57], [65, 64], [51, 55], [63, 38], [77, 33], [91, 44], [89, 17], [76, 11]];
function portada() {
  const n = RUTA.length, i0 = Math.max(0, GUIA.findIndex((c) => c.id === visto[g])), c0 = cuenta(todas()), hechas = c0.ok + c0.mal, P = GUIA.map((_, i) => RUTA[Math.min(i, n - 1)]);
  return `<section class="mesa" style="background-image:url(img/${g}-mesa.webp)">
    <div class="titulo"><h1>${NOMBRE[g].replace(" ", " <span>")}</span></h1><p>Quince paradas para aprender a jugar en Foundry, de instalar el sistema a crear tus propios mapas.</p></div>
    <svg viewBox="0 0 100 66" preserveAspectRatio="none" aria-hidden="true"><polyline points="${P.map(([x, y]) => `${x},${y * 0.66}`).join(" ")}"/><polyline class="hecho" points="${P.slice(0, i0 + 1).map(([x, y]) => `${x},${y * 0.66}`).join(" ")}"/></svg>
    <ol class="ruta">${GUIA.map((c, i) => `<li class="${i === i0 ? "aqui" : i < i0 ? "hecho" : ""}" style="--x:${P[i][0]}%;--y:${P[i][1]}%"><a href="${ruta(`/guia/${c.id}`)}" title="${esc(frase(c))}"><i>${i === i0 ? `<img src="../assets/tokens/${{ fg1: "fg1-cronomante", fg2: "fg2-elementalista", sg: "sg-rufian" }[g]}.svg" alt="">` : i + 1}</i><b>${corto(c)}</b><small>${frase(c)}</small></a></li>`).join("")}</ol>
  </section>
  <section class="puertas">
    <a href="${ruta(`/guia/${GUIA[i0].id}`)}"><b>${i0 ? "Seguir la guía" : "Empezar la guía"}</b><span>${i0 ? `Ibas por «${tit(GUIA[i0])}».` : "Para jugadores y directores. Sin leer el código ni el manual del sistema."}</span></a>
    <a href="${ruta("/revision")}"><b>Repasar el sistema</b><span>${hechas ? `${hechas} de ${c0.n} datos de ${NOMBRE[g]} revisados${c0.mal ? `, ${c0.mal} con error` : ""}.` : `${c0.n} datos de ${NOMBRE[g]}, con su página del manual, para comprobarlos uno a uno.`}</span></a>
    <div><b>Atajos</b><ul>${ATAJOS.slice(0, 7).map(([t, d]) => `<li><kbd>Mayús + ${t}</kbd> ${d}</li>`).join("")}</ul><a href="${ruta("/guia/atajos")}">Todos los atajos y las dudas frecuentes</a></div>
  </section>`;
}

/* ── Guía ── */
const foto = (n, pie, cl = "") => `<figure class="${cl}"><a href="img/${g}-${n}.webp" data-lupa><img src="img/${g}-${n}.webp" alt="${esc(pie)}" loading="lazy"></a><figcaption>${pie}</figcaption></figure>`;
const EXTRA = { id: "atajos", t: "Atajos y dudas", c: "Atajos y dudas", q: "Todos", x: "Todas las teclas y qué hacer cuando algo no sale.", h: () => `<h2>Atajos</h2><div class="tabla"><table><thead><tr><th>Teclas</th><th>Acción</th></tr></thead><tbody>${ATAJOS.map(([t, d]) => `<tr><td><kbd>Mayús</kbd> + <kbd>${t}</kbd></td><td>${d}</td></tr>`).join("")}</tbody></table></div><p>Se cambian en <b>Ajustes → Configurar controles</b>.</p><h2>Dudas frecuentes</h2>${DUDAS.map(([p, r]) => `<details><summary>${p}</summary><p>${r}</p></details>`).join("")}` };
const CAPS = () => [...GUIA, EXTRA];
function capitulo(id) {
  const L = CAPS(), i = Math.max(0, L.findIndex((c) => c.id === id)), c = L[i], a = L[i - 1], b = L[i + 1];
  if (i < GUIA.length) { visto[g] = c.id; guarda.pon("fg-wiki-visto", visto); }
  return `${cabeza(tit(c), frase(c), c.q === "Todos" ? "Para todos" : `Para el ${c.q.toLowerCase()}`)}
  <div class="hoja con-indice"><nav class="indice" aria-label="Capítulos"><ol>${L.map((x) => `<li><a href="${ruta(`/guia/${x.id}`)}" ${x === c ? 'aria-current="page"' : ""}>${tit(x)}</a></li>`).join("")}</ol></nav>
  <article>${c.h(J(), foto, sg())}
  <nav class="sigue" aria-label="Anterior y siguiente">${a ? `<a href="${ruta(`/guia/${a.id}`)}"><small>Anterior</small>${tit(a)}</a>` : "<span></span>"}${b ? `<a href="${ruta(`/guia/${b.id}`)}"><small>Siguiente</small>${tit(b)}</a>` : ""}</nav></article></div>`;
}
const cabeza = (t, sub, ant = "") => `<header class="cabeza"><div>${ant ? `<small>${ant}</small>` : ""}<h1>${t}</h1><p>${sub}</p></div></header>`;

/* ── Datos ── */
const marca = (id) => { const r = rev[id]?.s; return `<div class="marca-rev" data-id="${id}"><button type="button" data-s="ok" aria-pressed="${r === "ok"}" title="Correcto">✓<span>Correcto</span></button><button type="button" data-s="mal" aria-pressed="${r === "mal"}" title="Hay un error">✕<span>Error</span></button></div>`; };
const nota = (id) => (rev[id]?.s === "mal" ? `<label class="nota">Qué está mal <textarea data-nota="${id}" rows="2" placeholder="Pone 6 y en el manual es 5…">${esc(rev[id].n)}</textarea></label>` : "");
function fila1(r, c) {
  const cu = r.t ? `<div class="tabla"><table><thead><tr>${r.t.h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${r.t.rows.map((x) => `<tr>${x.map((y) => `<td>${esc(y)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : "";
  return `<li id="${r.id}" class="dato ${rev[r.id]?.s ?? ""} ${r.t ? "ancho" : ""}">
    ${r.cn ? `<strong class="cn" title="${J().cn}">${r.cn}</strong>` : r.i ? `<img class="${r.i.includes("/icons/") ? "ico" : "ficha"}" src="${r.i}" alt="" loading="lazy">` : ""}
    <div class="cuerpo"><h3>${esc(r.n)}${r.s ? ` <small>${esc(r.s)}</small>` : ""}${r.m ? ` <em title="El sistema muestra el texto, pero el efecto lo aplicáis vosotros">A mano</em>` : ""}</h3>
      ${r.st ? `<dl class="perfil">${r.st.map((v, i) => `<div><dt title="${STATN[i]}">${STAT[i]}</dt><dd>${v}</dd></div>`).join("")}</dl>` : ""}
      ${r.d ? `<p>${esc(r.d)}</p>` : ""}${r.l?.length ? `<ul>${r.l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${r.f?.length ? `<p class="mas">${r.f.map(([a, b]) => `<span><b>${esc(a)}:</b> ${esc(b)}</span>`).join("")}</p>` : ""}${cu}${nota(r.id)}</div>
    <div class="lado-rev">${r.p ? `<span class="pag">pág. ${r.p}</span>` : ""}${marca(r.id)}</div></li>`;
}
const pasa = (r) => filtro === "todos" || (filtro === "mano" ? r.m : filtro === "pend" ? !rev[r.id]?.s : rev[r.id]?.s === "mal");
function datos(k) {
  const j = J(), c = j.cats.find((x) => x.k === k) ?? j.cats[0], q = cuenta(c.rows), l = c.rows.filter(pasa);
  return `${cabeza(c.n, c.chk, `Datos de ${NOMBRE[g]}`)}
  <div class="hoja con-indice"><nav class="indice" aria-label="Categorías"><ol class="libre">${j.cats.map((x) => { const y = cuenta(x.rows); return `<li><a href="${ruta(`/datos/${x.k}`)}" ${x === c ? 'aria-current="page"' : ""}>${x.n}<span>${y.ok + y.mal ? `${y.ok + y.mal}/` : ""}${y.n}</span></a></li>`; }).join("")}</ol></nav>
  <section><div class="filtros"><div role="group" aria-label="Filtrar">${[["todos", "Todos"], ["pend", "Sin revisar"], ["mal", "Con error"], ...(c.rows.some((r) => r.m) ? [["mano", "A mano"]] : [])].map(([v, n]) => `<button type="button" data-filtro="${v}" aria-pressed="${filtro === v}">${n}</button>`).join("")}</div><p id="cuenta">${q.ok + q.mal} de ${q.n} revisados</p><button type="button" data-todo="${c.k}">Marcar visibles como correctos</button></div>
  <ul class="datos">${l.map((r) => fila1(r, c)).join("") || `<li class="vacio">${filtro === "mal" ? "No has marcado ningún error aquí." : filtro === "pend" ? "Todo revisado en esta categoría." : "Nada que mostrar."}</li>`}</ul></section></div>`;
}

/* ── Revisión ── */
const juegos = (s) => s.split(" ").map((x) => NOMBRE[x]).join(", ");
const lista = (a) => `<ul class="hallazgos">${a.map(([q, n, t]) => `<li><b>${n}</b><small>${juegos(q)}</small><p>${t}</p></li>`).join("")}</ul>`;
function informe() {
  const L = ["Revisión del sistema de Frostgrave y Stargrave"];
  for (const j of Object.values(DATOS)) { const c = cuenta(todas(j)); L.push(`${j.short}: ${c.ok + c.mal} de ${c.n} revisados, ${c.mal} con error`); }
  const mal = Object.values(DATOS).flatMap((j) => j.cats.flatMap((c) => c.rows.filter((r) => rev[r.id]?.s === "mal").map((r) => `- ${j.short} · ${c.n} · ${r.n}${r.p ? ` (pág. ${r.p})` : ""}: ${rev[r.id].n || "sin detalle"}`)));
  if (mal.length) L.push("", "Datos con error:", ...mal);
  const pr = PRUEBAS.flatMap(([a, l]) => l.map((t) => [a, t, rev[`prueba/${a}/${t}`]])), f = pr.filter((x) => x[2]?.s === "mal");
  L.push("", `Pruebas en Foundry: ${pr.filter((x) => x[2]?.s).length} de ${pr.length} hechas`, ...f.map(([a, t, r]) => `- ${a} · ${t}: ${r.n || "falla"}`));
  return L.join("\n");
}
function revision() {
  const nums = Object.values(DATOS).reduce((n, j) => n + todas(j).length, 0);
  return `${cabeza("Revisión del sistema", `Los ${nums} datos salen del mismo código que usa Foundry: lo que lees aquí es lo que habrá en la partida.`, "Para quien quiera comprobarlo")}
  <div class="hoja"><section class="tramo"><h2>Cómo repasarlo</h2><ol><li>Abre el manual y elige una categoría en la tabla.</li><li>Compara cada fila con la página que indica. Pulsa <b>✓</b> si coincide o <b>✕</b> si no, y escribe qué falla.</li><li>Vuelve aquí y copia el informe.</li></ol>
  <div class="tabla"><table class="avance"><thead><tr><th>Categoría</th>${Object.values(DATOS).map((j) => `<th>${j.short}</th>`).join("")}</tr></thead><tbody>${[["soldados", "Soldados"], ["criaturas", "Criaturas"], ["poderes", "Hechizos y poderes"], ["escuelas", "Escuelas y trasfondos"], ["equipo", "Equipo"], ["tesoros", "Objetos y tecnología"], ["rasgos", "Rasgos"], ["base", "Bases y nave"], ["escenarios", "Escenarios"], ["tablas", "Tablas"]].map(([k, n]) => `<tr><th scope="row">${n}</th>${Object.values(DATOS).map((j) => { const c = j.cats.find((x) => x.k === k), q = cuenta(c.rows); return `<td><a href="#${j.key}-datos-${k}"><progress max="${q.n}" value="${q.ok + q.mal}"></progress><span>${q.ok + q.mal}/${q.n}${q.mal ? ` <b class="err">${q.mal} ✕</b>` : ""}</span></a></td>`; }).join("")}</tr>`).join("")}</tbody></table></div></section>
  <section class="tramo"><h2>Lo que ya se ha comparado</h2><p>Antes de publicar esta guía se compararon los datos con los tres manuales. Los perfiles, costes, dificultades, escuelas y tensiones, por programa. Las tablas y los textos, leyéndolos junto al original. Cada categoría dice arriba hasta dónde se llegó.</p>
  <h3>Corregido</h3>${lista(HALLAZGOS.corregidos)}
  <h3>Se resuelve a mano</h3><p>El sistema enseña el texto, pero el efecto lo aplicáis vosotros.</p>${lista(HALLAZGOS.mano)}
  <h3>Dudas del propio manual y cómo se han resuelto</h3>${lista(HALLAZGOS.lecturas)}</section>
  <section class="tramo"><h2>Pruebas en Foundry</h2><p>El 30 de diciembre de 2026 se probó en Foundry 14.371: una partida completa de cada ambientación, las reglas especiales una a una y un jugador conectado. No se ha probado en Foundry 13. Usa esta lista para repetirlo en tu equipo.</p><div class="pruebas">${PRUEBAS.map(([a, l]) => `<div><h3>${a}</h3><ul>${l.map((t) => { const id = `prueba/${a}/${t}`; return `<li class="${rev[id]?.s ?? ""}"><span>${t}</span>${marca(id)}${nota(id)}</li>`; }).join("")}</ul></div>`).join("")}</div></section>
  <section class="tramo"><h2>Informe</h2><p>Incluye solo lo que has marcado en este navegador.</p><textarea id="informe" rows="10" readonly aria-label="Informe">${esc(informe())}</textarea><div class="botones"><button type="button" class="si" data-copiar>Copiar informe</button><button type="button" data-borrar>Borrar todas las marcas</button></div></section>
  <section class="tramo"><h2>Cómo hace las cuentas</h2><p>Los cálculos de combate, disparo y ${sg() ? "poderes" : "hechizos"} se pueden repetir con cualquier dado.</p><p><a class="boton" href="${ruta("/calculo")}">Abrir la calculadora</a></p></section></div>`;
}

/* ── Calculadora: ejecuta las mismas funciones que el sistema ── */
const num = (n, l, v, mn = -10, mx = 40) => `<label>${l}<input type="number" name="${n}" value="${v}" min="${mn}" max="${mx}"></label>`;
function calculo() {
  const p = J().power, res = (id) => `<output id="${id}" aria-live="polite"></output>`;
  return `${cabeza("Cómo hace las cuentas", "Escribe los dados que quieras. El resultado sale de las mismas funciones que usa la partida.", NOMBRE[g])}
  <div class="hoja calculos">
  <form data-calc="combate"><h2>Combate</h2><div class="dos"><fieldset><legend>Atacante</legend>${num("ad", "Dado", 14, 1, 20)}${num("ab", "Combate y apoyos", 3)}${num("aw", "Daño del arma", 0)}${num("aa", "Armadura", 11)}</fieldset><fieldset><legend>Defensor</legend>${num("bd", "Dado", 9, 1, 20)}${num("bb", "Combate y apoyos", 2)}${num("bw", "Daño del arma", 0)}${num("ba", "Armadura", 10)}</fieldset></div><label class="chk"><input type="checkbox" name="crit" checked> Críticos activados</label>${res("r-combate")}</form>
  <form data-calc="disparo"><h2>Disparo</h2><div class="dos"><fieldset><legend>Tirador</legend>${num("ad", "Dado", 15, 1, 20)}${num("ab", "Disparo", 2)}${num("aw", "Daño del arma", 0)}</fieldset><fieldset><legend>Blanco</legend>${num("bd", "Dado", 8, 1, 20)}${num("bb", "Combate", 2)}${num("cb", "Cobertura y otros", 2)}${num("ba", "Armadura", 11)}</fieldset></div><label class="chk"><input type="checkbox" name="crit" checked> Críticos activados</label>${res("r-disparo")}</form>
  <form data-calc="lanzar"><h2>${p}</h2><fieldset><legend>Tirada</legend>${num("ad", "Dado", 7, 1, 20)}${num("ab", "Modificadores", 0)}${num("cn", J().cn, 12, 1, 40)}${num("em", sg() ? "Esfuerzo" : "Potenciar", 0, 0, 20)}${sg() ? num("st", "Tensión", 1, 0, 5) : ""}</fieldset>${res("r-lanzar")}</form></div>`;
}
function calcula(f) {
  const v = (n) => Number(f.elements[n]?.value) || 0, cr = f.elements.crit?.checked, s = (n) => (n >= 0 ? `+${n}` : `−${-n}`), o = $("output", f);
  if (f.dataset.calc === "combate") { const r = R.fight({ game: g, crits: cr, a: { die: v("ad"), bonus: v("ab"), dmg: v("aw"), armour: v("aa"), member: true }, b: { die: v("bd"), bonus: v("bb"), dmg: v("bw"), armour: v("ba"), member: true } }); o.innerHTML = `<b>${r.winner === "empate" ? "Empate: se hieren los dos" : r.winner === "a" ? "Gana el atacante" : "Gana el defensor"}</b><span>Atacante ${v("ad")} ${s(r.bonusA)} = ${r.a}${r.critA ? " (crítico)" : ""} · Defensor ${v("bd")} ${s(r.bonusB)} = ${r.b}${r.critB ? " (crítico)" : ""}</span><span>${r.winner !== "b" ? `El defensor pierde <b>${r.toB}</b> de Salud. ` : ""}${r.winner !== "a" ? `El atacante pierde <b>${r.toA}</b> de Salud.` : ""}</span>`; }
  if (f.dataset.calc === "disparo") { const r = R.shoot({ game: g, crits: cr, s: { die: v("ad"), bonus: v("ab"), dmg: v("aw"), member: true }, t: { die: v("bd"), bonus: v("bb") + v("cb"), armour: v("ba"), member: true } }); o.innerHTML = `<b>${r.hit ? `Impacta: ${r.dmg} de daño` : "Falla"}</b><span>Tirador ${v("ad")} ${s(r.sb)} = ${r.total}${r.crit ? " (crítico)" : ""} · Blanco ${v("bd")} ${s(r.tb)} = ${r.def}</span>${r.jam ? "<span>El arma se encasquilla.</span>" : ""}`; }
  if (f.dataset.calc === "lanzar") { const r = R.cast({ game: g, die: v("ad"), bonus: v("ab"), cn: v("cn"), empower: v("em") }), pierde = v("em") + (sg() ? (r.ok ? v("st") : 0) : r.damage); o.innerHTML = `<b>${r.ok ? "Lo consigue" : `Falla por ${r.miss}`}</b><span>Total ${r.total} contra ${v("cn")}</span><span>Pierde <b>${pierde}</b> de Salud.</span>`; }
}

/* ── Búsqueda ── */
let indice = {};
const construye = () => (indice[g] ??= [...CAPS().map((c) => ({ r: `/guia/${c.id}`, n: tit(c), s: "Guía", x: llano(`${tit(c)} ${frase(c)} ${c.h(J(), () => "", sg()).replace(/<[^>]+>/g, " ")}`), k: llano(tit(c)) })), ...J().cats.flatMap((c) => c.rows.map((r) => ({ r: `/datos/${c.k}`, id: r.id, n: r.n, s: c.n, x: llano([r.n, r.s, r.d, ...(r.l ?? [])].join(" ")), k: llano(r.n) })))]);
function busca(q) {
  const box = $("#hallados"), t = llano(q.trim());
  if (t.length < 2) { box.hidden = true; return; }
  const l = construye().map((e) => ({ e, p: e.k.startsWith(t) ? 0 : e.k.includes(t) ? 1 : e.x.includes(t) ? 2 : 9 })).filter((x) => x.p < 9).sort((a, b) => a.p - b.p).slice(0, 9);
  box.innerHTML = l.map(({ e }) => `<a href="${ruta(e.r)}" ${e.id ? `data-ir="${e.id}"` : ""}>${esc(e.n)}<small>${e.s}</small></a>`).join("") || `<p>Nada con «${esc(q)}» en ${NOMBRE[g]}.</p>`;
  box.hidden = false;
}

/* ── Rutas ── */
let ir = null;
function pinta(subir = true) {
  const [a, sec = "", x = ""] = decodeURIComponent(location.hash.slice(1)).split("-");
  if (a in DATOS) g = a;
  document.body.dataset.g = g;
  const P = $("#pagina");
  P.innerHTML = sec === "guia" ? capitulo(x) : sec === "datos" ? datos(x) : sec === "revision" ? revision() : sec === "calculo" ? calculo() : portada();
  document.title = `${$("h1", P).textContent} · Guía de Frostgrave y Stargrave`;
  for (const e of $$("[data-ruta]")) e.href = ruta(e.dataset.ruta);
  for (const e of $$("[data-sec]")) e.toggleAttribute("aria-current", e.dataset.sec === (sec === "calculo" ? "revision" : sec));
  for (const e of $$("[data-juego]")) e.setAttribute("aria-pressed", e.dataset.juego === g);
  $$("form[data-calc]").forEach(calcula);
  $("#hallados").hidden = true;
  const act = $(".indice [aria-current]"); if (act) act.parentElement.parentElement.scrollLeft = act.offsetLeft - 20;
  if (ir) { const e = document.getElementById(ir); ir = null; if (e) { e.scrollIntoView({ block: "center" }); e.classList.add("brilla"); return; } }
  if (subir) scrollTo(0, 0);
}
addEventListener("hashchange", () => { $("#buscar").value = ""; if (!ir) filtro = "todos"; pinta(); });
const anota = (id, s) => { if (rev[id]?.s === s) delete rev[id]; else rev[id] = { s, n: rev[id]?.n ?? "" }; guarda.pon("fg-wiki-rev", rev); };
document.addEventListener("click", async (e) => {
  const t = (s) => e.target.closest(s);
  let b;
  if ((b = t("[data-juego]"))) { const r = location.hash.replace(/^#\w*/, ""); location.hash = `${b.dataset.juego}${r}`; return; }
  if ((b = t("[data-ir]"))) { ir = b.dataset.ir; filtro = "todos"; if (location.hash === b.getAttribute("href")) { e.preventDefault(); pinta(); } return; }
  if ((b = t(".marca-rev button"))) {
    const box = b.parentElement, id = box.dataset.id, li = box.closest("li"); anota(id, b.dataset.s);
    const s = rev[id]?.s ?? ""; li.classList.remove("ok", "mal"); if (s) li.classList.add(s);
    $$("button", box).forEach((x) => x.setAttribute("aria-pressed", x.dataset.s === s));
    $(".nota", li)?.remove(); if (s === "mal") { ($(".cuerpo", li) ?? li).insertAdjacentHTML("beforeend", nota(id)); $(".nota textarea", li).focus(); }
    const k = id.split("/"), c = J().cats.find((x) => x.k === k[1]); if (c && $("#cuenta")) { const q = cuenta(c.rows); $("#cuenta").textContent = `${q.ok + q.mal} de ${q.n} revisados`; $(".indice [aria-current] span").textContent = `${q.ok + q.mal ? `${q.ok + q.mal}/` : ""}${q.n}`; }
    if ($("#informe")) $("#informe").value = informe();
    return;
  }
  if ((b = t("[data-filtro]"))) { filtro = b.dataset.filtro; return pinta(false); }
  if ((b = t("[data-todo]"))) { const l = J().cats.find((x) => x.k === b.dataset.todo).rows.filter((r) => pasa(r) && !rev[r.id]?.s); if (l.length && seguro(b, `Pulsa otra vez: ${l.length} correctos`)) { for (const r of l) rev[r.id] = { s: "ok", n: "" }; guarda.pon("fg-wiki-rev", rev); pinta(false); } return; }
  if ((b = t("[data-copiar]"))) { const x = $("#informe"); try { await navigator.clipboard.writeText(x.value); b.textContent = "Copiado"; } catch { x.focus(); x.select(); b.textContent = "Selecciónalo y copia"; } setTimeout(() => (b.textContent = "Copiar informe"), 2000); return; }
  if ((b = t("[data-borrar]"))) { if (seguro(b, "Pulsa otra vez para borrarlo todo")) { rev = {}; guarda.pon("fg-wiki-rev", rev); pinta(false); } return; }
  if ((b = t("[data-lupa]"))) { e.preventDefault(); const d = $("#lupa"); $("img", d).src = b.href; $("img", d).alt = $("img", b).alt; d.showModal(); return; }
  if (t("#lupa")) $("#lupa").close();
  if (!t(".buscar")) $("#hallados").hidden = true;
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "buscar") busca(t.value);
  if (t.dataset.nota) { rev[t.dataset.nota] = { s: "mal", n: t.value }; guarda.pon("fg-wiki-rev", rev); if ($("#informe")) $("#informe").value = informe(); }
  const f = t.closest("form[data-calc]"); if (f) calcula(f);
});
document.addEventListener("submit", (e) => e.preventDefault());
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $("#buscar").focus(); }
  if (e.key === "Escape") { $("#hallados").hidden = true; }
  if (["ArrowDown", "ArrowUp"].includes(e.key) && e.target.closest(".buscar")) { const l = $$("#hallados a"); if (!l.length) return; e.preventDefault(); const i = l.indexOf(document.activeElement); (l[i + (e.key === "ArrowDown" ? 1 : -1)] ?? (e.key === "ArrowDown" ? l[0] : $("#buscar"))).focus(); }
  if (e.key === "Enter" && e.target.id === "buscar") $("#hallados a")?.click();
});
pinta();
/* Dentro de Foundry la página vive en memoria y los enlaces internos no saben volver a ella. */
if (location.protocol === "blob:") addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]"), h = a?.getAttribute("href");
  if (!a || e.defaultPrevented) return;
  if (!h.startsWith("#")) return void (a.target = "_blank");
  e.preventDefault();
  if (h === "#pagina") $("#pagina").focus(); else location.hash = h;
});
