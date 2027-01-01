/** Campañas: mapa de aventuras y misiones, encargo, resultado, recompensas y clasificación. */
import { ID, GAMES, CAT, SCENARIOS, icon, esc } from "./config.mjs";
import { CONDS, OUTCOMES, byId, cleanCampaign, columns, dropMission, loops, newArc, newCampaign, newMission, stateOf } from "./adventure.mjs";
import * as M from "./match.mjs";
import { Panel, act, img, opt } from "./app.mjs";
import { confirm, info, say, setting, warn } from "./ui.mjs";
import { clean, customs, saveScenario } from "./maps.mjs";
import { t as tr, registraDatos } from "./i18n.mjs";

export const campaigns = () => foundry.utils.deepClone(setting("campaigns") ?? []);
const STATE = { hecha: ["Jugada", "checked-shield"], abierta: ["Disponible", "crossed-swords"], bloqueada: ["Bloqueada", "padlock"], cerrada: ["Camino perdido", "cross-mark"] };
const store = (l) => game.settings.set(ID, "campaigns", l);
export class ChronicleApp extends Panel {
  static DEFAULT_OPTIONS = {
    id: "fg-chronicle", classes: ["fg-chronicle"], window: { title: "frostgrave.UI.Campana", icon: "fa-solid fa-map-location-dot" }, position: { width: 940, height: 780 },
    actions: {
      choose: function (e, t) { this.sel = t.dataset.k; this.render(); },
      edit: function () { this.editing = !this.editing; this.render(); },
      fresh: async function () { const c = newCampaign(setting("game")); await store([...campaigns(), c]); this.cur = c.id; this.sel = c.missions[0].id; this.editing = true; this.render(); },
      kill: async function () { if (await confirm(tr("frostgrave.UI.BorrarCampana"), tr("frostgrave.UI.BorrarNameConSusLengthMisiones", { name: esc(this.c.name), length: this.c.missions.length }), { g: this.c.game })) { await store(campaigns().filter((c) => c.id !== this.c.id)); this.cur = this.sel = ""; this.render(); } },
      arc: function () { return this.patch((c) => { c.arcs.push(newArc()); }); },
      unarc: async function (e, t) { const k = t.dataset.k, n = this.c.missions.filter((m) => m.arc === k).length; if (n && !(await confirm(tr("frostgrave.UI.BorrarAventura"), tr("frostgrave.UI.SeBorranTambienSusNMisiones", { n }), { g: this.c.game }))) return; return this.patch((c) => { for (const m of c.missions.filter((x) => x.arc === k)) dropMission(c, m.id); c.arcs = c.arcs.filter((a) => a.id !== k); }); },
      mission: async function (e, t) { const m = newMission(t.dataset.k, { after: t.dataset.after ? [t.dataset.after] : [] }); this.sel = m.id; await this.patch((c) => { c.missions.push(m); }); },
      unmission: async function () { const m = this.m; if (m && (await confirm(tr("frostgrave.UI.BorrarMision"), tr("frostgrave.UI.BorrarName", { name: esc(m.name) }), { g: this.c.game }))) { this.sel = ""; await this.patch((c) => dropMission(c, m.id)); } },
      tell: function () { const m = this.m, s = this.sc(m); return say({ g: this.c.game, title: m.name, sub: this.c.name, img: icon("treasure-map"), tone: "turn", body: `${m.brief ? m.brief.split("\n").filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("") : ""}${s ? `<p><b>${esc(s.name)}.</b> ${esc(s.setup)}</p>` : ""}${this.reward(m)}` }); },
      play: async function () { const m = this.m, { TableApp } = await import("./table.mjs"); if (setting("game") !== this.c.game) await game.settings.set(ID, "game", this.c.game); foundry.applications.instances.get("fg-table")?.close(); const w = new TableApp(); w.fgs.scenario = this.sc(m)?.slug ?? ""; w.fgs.mission = `${this.c.id}/${m.id}`; w.fgs.mname = m.name; if (this.c.bands.length) for (const b of w.all) w.fgs[`in-${b.id}`] = this.c.bands.includes(b.id); await w.render({ force: true }); },
      finish: function () { return this.finish(); },
      reopen: async function () { if (await confirm(tr("frostgrave.UI.ReabrirMision"), tr("frostgrave.UI.VuelveAEstarPendienteLasRecompensas"), { g: this.c.game })) await this.patch((c) => { const m = byId(c, this.sel); m.status = ""; }); },
      send: async function () { const c = this.c, used = new Set(c.missions.map((m) => m.scenario)), { download } = await import("./workshop.mjs"); download({ ...c, scenarios: customs().filter((s) => used.has(s.slug)) }, c.name); },
      bring: async function () { const { upload } = await import("./workshop.mjs"), o = await upload(), c = cleanCampaign(o, Object.keys(GAMES)); if (!c) return void (o && warn("El archivo no contiene una campaña válida.")); for (const s of (o.scenarios ?? []).map(clean).filter(Boolean)) if (!customs().some((x) => x.slug === s.slug)) await saveScenario(s); await store([...campaigns(), c]); this.cur = c.id; this.sel = c.missions[0]?.id ?? ""; info(`Campaña «${c.name}» importada.`); this.render(); },
      band: function (e, t) { game.actors.get(t.dataset.k)?.sheet.render({ force: true }); },
      workshop: async function () { const w = (await import("./workshop.mjs")).WorkshopApp; w.open(); },
    },
  };
  cur = "";
  sel = "";
  editing = false;
  get c() { const l = campaigns(); return l.find((c) => c.id === this.cur) ?? l.find((c) => c.game === setting("game")) ?? l[0] ?? null; }
  get m() { const c = this.c; return c && (byId(c, this.sel) ?? c.missions.find((m) => stateOf(c, m) === "abierta") ?? c.missions[0] ?? null); }
  get gameKey() { return this.c?.game ?? setting("game"); }
  get gm() { return game.user.isGM; }
  sc(m) { return SCENARIOS.find((s) => s.game === this.c.game && s.slug === m?.scenario) ?? null; }
  /** Cambia la campaña abierta y la guarda. */
  async patch(fn) { const id = this.c.id, l = campaigns(), c = l.find((x) => x.id === id); fn(c); this.cur = id; await store(l); }
  reward(m) { const r = m.reward, G = GAMES[this.c.game], l = [r.gold && `${r.gold} ${G.cur}`, r.xp && tr("frostgrave.UI.XpDeExperiencia", { xp: r.xp }), r.text].filter(Boolean); return l.length ? `<p><b>${tr("frostgrave.UI.RecompensaP", { p: r.who === "ganadora" ? tr("frostgrave.UI.ParaQuienGane") : "" })}</b> ${esc(l.join(", "))}</p>` : ""; }
  onField(t) {
    const n = t.name;
    if (!n) return;
    if (n === "cur") { this.cur = t.value; this.sel = ""; return void this.render(); }
    if (n.startsWith("r.")) return void ((this.res ??= {})[n.slice(2)] = t.value);
    if (!this.gm) return;
    const v = t.type === "checkbox" ? t.checked : t.type === "number" ? Number(t.value) || 0 : t.value, [a, k, x] = n.split("|"), sel = this.m?.id;
    this.patch((c) => {
      if (a === "c") c[k] = v;
      if (a === "band") c.bands = v ? [...new Set([...c.bands, k])] : c.bands.filter((b) => b !== k);
      if (a === "arc") c.arcs.find((y) => y.id === k)[x] = v;
      const m = byId(c, sel);
      if (a === "m") m[k] = v;
      if (a === "rw") m.reward[k] = v;
      if (a === "after") { if (v && loops(c, sel, k)) return void warn("Eso crearía un círculo entre misiones."); m.after = v ? [...m.after, k] : m.after.filter((i) => i !== k); }
    });
  }
  async finish() {
    const c = this.c, m = this.m, r = this.res ?? {}, G = GAMES[c.game], bands = c.bands.map((b) => game.actors.get(b)).filter(Boolean), outcome = r.outcome ?? "victoria", winner = game.actors.get(r.winner ?? "") ?? null, first = !m.result?.paid, to = m.reward.who === "ganadora" ? [winner].filter(Boolean) : bands;
    if (first && (m.reward.gold || m.reward.xp)) for (const b of to) await b.update({ "system.gold": b.system.gold + m.reward.gold, "system.xp": b.system.xp + m.reward.xp });
    await this.patch((x) => { const y = byId(x, m.id); y.status = "hecha"; y.result = { outcome, winner: winner?.name ?? "", text: r.text ?? "", paid: true }; });
    this.res = null;
    const next = this.c.missions.filter((x) => stateOf(this.c, x) === "abierta" && x.after.includes(m.id));
    await say({ g: c.game, title: m.name, sub: OUTCOMES[outcome], img: icon("trophy"), tone: "turn", body: `${winner ? `<p>${tr("frostgrave.UI.Vence")} <b>${esc(winner.name)}</b>.</p>` : ""}${r.text ? `<p>${esc(r.text)}</p>` : ""}${first && to.length && (m.reward.gold || m.reward.xp) ? `<p>${esc(to.map((b) => b.name).join(", "))}: ${[m.reward.gold && `+${m.reward.gold} ${G.cur}`, m.reward.xp && tr("frostgrave.UI.XpDeExperiencia2", { xp: m.reward.xp })].filter(Boolean).join(" y ")}.</p>` : ""}${next.length ? `<p><b>${tr("frostgrave.UI.SeAbre")}</b> ${esc(next.map((x) => (x.secret ? tr("frostgrave.UI.UnaMisionNueva") : x.name)).join(", "))}.</p>` : ""}` });
    if (next[0]) this.sel = next[0].id;
    this.render();
  }
  html() {
    const l = campaigns(), c = this.c, gm = this.gm;
    if (!c) return `<div class="fg-scroll fg-empty"><h2>${tr("frostgrave.UI.NingunaCampanaTodavia")}</h2><p>${tr("frostgrave.UI.UnaCampanaReuneAventurasYCada")}</p>${gm ? `<div class="fg-row">${act("fresh", tr("frostgrave.UI.CrearCampana"), { ic: "treasure-map", cls: "go" })}${act("bring", "Importar", { ic: "cargo-crate" })}</div>` : `<p>${tr("frostgrave.UI.ElDirectorPuedeCrearUnaDesde")}</p>`}</div>`;
    const ed = gm && this.editing, m = this.m, done = c.missions.filter((x) => x.status === "hecha").length;
    return `<header class="fg-camp"><div>${ed ? `<input type="text" class="fg-name" name="c|name" value="${esc(c.name)}" aria-label="${tr("frostgrave.UI.NombreDeLaCampana")}">` : `<h2>${esc(c.name)}</h2>`}<p>${tr("frostgrave.UI.LabelDoneDeLengthMisionesJugadas", { label: GAMES[c.game].label, done, length: c.missions.length })}</p></div>${l.length > 1 ? `<select name="cur" aria-label="${tr("frostgrave.UI.Campana")}">${opt(l.map((x) => [x.id, x.name]), c.id)}</select>` : ""}${gm ? `<div class="fg-tools">${act("edit", ed ? tr("frostgrave.UI.TerminarEdicion") : "Editar", { ic: "quill-ink", cls: ed ? "on" : "" })}${act("fresh", "", { ic: "scroll-unfurled", tip: tr("frostgrave.UI.CampanaNueva") })}${act("bring", "", { ic: "cargo-crate", tip: tr("frostgrave.UI.ImportarCampana") })}${act("send", "", { ic: "save", tip: tr("frostgrave.UI.ExportarCampana") })}${ed ? act("kill", "", { ic: "trash-can", tip: tr("frostgrave.UI.BorrarCampana") }) : ""}</div>` : ""}</header>
    <div class="fg-split"><div class="fg-scroll" data-scroll="map">${ed ? `<label class="fg-block">${tr("frostgrave.UI.Presentacion")} <textarea name="c|text" rows="3">${esc(c.text)}</textarea></label>` : c.text ? `<p class="fg-lead">${esc(c.text)}</p>` : ""}
      ${c.arcs.map((a) => this.arc(c, a, ed, m)).join("")}${ed ? act("arc", tr("frostgrave.UI.AnadirAventura"), { ic: "open-book" }) : ""}${this.table(c, ed)}</div>
    <aside class="fg-scroll" data-scroll="mission">${m ? (ed ? this.editor(c, m) : this.brief(c, m)) : `<p>${tr("frostgrave.UI.EligeUnaMision")}</p>`}</aside></div>`;
  }
  /** Mapa de una aventura: columnas por profundidad y líneas entre misiones. */
  arc(c, a, ed, sel) {
    const cols = columns(c, a.id), W = 176, H = 74, GX = 44, GY = 14, rows = Math.max(1, ...cols.map((x) => x.length)), h = rows * (H + GY), pos = {};
    cols.forEach((col, i) => col.forEach((m, j) => { pos[m.id] = { x: i * (W + GX), y: (h - col.length * (H + GY)) / 2 + j * (H + GY) }; }));
    const lines = cols.flat().flatMap((m) => m.after.filter((i) => pos[i]).map((i) => { const p = pos[i], q = pos[m.id], x1 = p.x + W, y1 = p.y + H / 2, y2 = q.y + H / 2, st = byId(c, i).status === "hecha" && stateOf(c, m) !== "cerrada"; return `<path class="${st ? "on" : ""} ${m.cond}" d="M${x1} ${y1}C${x1 + GX / 2} ${y1} ${q.x - GX / 2} ${y2} ${q.x} ${y2}"/>`; }));
    return `<section class="fg-arc">${ed ? `<div class="fg-row"><input type="text" name="arc|${a.id}|name" value="${esc(a.name)}" aria-label="${tr("frostgrave.UI.NombreDeLaAventura")}">${act("unarc", "", { ic: "trash-can", tip: tr("frostgrave.UI.BorrarAventura"), data: { k: a.id } })}</div><textarea name="arc|${a.id}|text" rows="2" placeholder="${tr("frostgrave.UI.DeQueTrataEstaAventura")}" aria-label="${tr("frostgrave.UI.DescripcionDeLaAventura")}">${esc(a.text)}</textarea>` : `<h3>${esc(a.name)}</h3>${a.text ? `<p>${esc(a.text)}</p>` : ""}`}
    <div class="fg-graph"><div style="width:${cols.length * (W + GX)}px;height:${h}px"><svg width="${cols.length * (W + GX)}" height="${h}" aria-hidden="true">${lines.join("")}</svg>${cols.flat().map((m) => { const st = stateOf(c, m), hid = m.secret && !this.gm && ["bloqueada", "cerrada"].includes(st); return `<button type="button" data-action="choose" data-k="${m.id}" class="fg-node ${st} ${sel?.id === m.id ? "sel" : ""}" style="left:${pos[m.id].x}px;top:${pos[m.id].y}px;width:${W}px;height:${H}px" ${hid ? "disabled" : ""}>${img(hid ? "padlock" : STATE[st][1])}<span><b>${hid ? tr("frostgrave.UI.PorDescubrir") : esc(m.name)}</b><small>${m.result?.outcome && st === "hecha" ? OUTCOMES[m.result.outcome] : STATE[st][0]}${m.secret && this.gm ? " · secreta" : ""}</small></span></button>`; }).join("")}</div></div>${ed ? act("mission", tr("frostgrave.UI.AnadirMision"), { ic: "crossed-swords", data: { k: a.id, after: sel?.arc === a.id ? sel.id : "" }, tip: tr("frostgrave.UI.SeEncadenaDetrasDeLaMision") }) : ""}</section>`;
  }
  brief(c, m) {
    const st = stateOf(c, m), s = this.sc(m), gm = this.gm, live = M.get().active && M.get().mission === `${c.id}/${m.id}`;
    if (m.secret && !gm && ["bloqueada", "cerrada"].includes(st)) return `<p>${tr("frostgrave.UI.TodaviaNoSabeisNadaDeEsta")}</p>`;
    return `<h2>${esc(m.name)}</h2><p class="fg-state ${st}">${img(STATE[st][1])}${STATE[st][0]}</p>${m.brief.split("\n").filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("")}${s ? `<h3>${esc(s.name)}</h3><p>${esc(s.setup)}</p>${s.rules.length ? `<ul class="fg-bullets">${s.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}` : ""}${this.reward(m)}
    ${st === "hecha" ? `<h3>${OUTCOMES[m.result?.outcome] ?? "Resultado"}</h3>${m.result?.winner ? `<p>${tr("frostgrave.UI.VenceWinner", { winner: esc(m.result.winner) })}</p>` : ""}${m.result?.text ? `<p>${esc(m.result.text)}</p>` : ""}${gm ? act("reopen", "Reabrir", { ic: "anticlockwise-rotation" }) : ""}` : ""}
    ${gm && st === "abierta" ? `<div class="fg-row wrap">${live ? `<p>${tr("frostgrave.UI.SeEstaJugandoAhora")}</p>` : act("play", tr("frostgrave.UI.JugarEstaMision"), { ic: "crossed-swords", cls: "go" })}${act("tell", tr("frostgrave.UI.ContarlaEnElChat"), { ic: "conversation" })}</div>
    <h3>${tr("frostgrave.UI.AnotarElResultado")}</h3><div class="fg-fields two"><label>${tr("frostgrave.UI.ComoAcabo")} <select name="r.outcome">${opt(Object.entries(OUTCOMES), this.res?.outcome ?? "victoria")}</select></label><label>${tr("frostgrave.UI.QuienVence")} <select name="r.winner">${opt([["", tr("frostgrave.UI.NadieEnConcreto")], ...c.bands.map((b) => game.actors.get(b)).filter(Boolean).map((b) => [b.id, b.name])], this.res?.winner ?? "")}</select></label></div><label class="fg-block">${tr("frostgrave.UI.Cronica")} <textarea name="r.text" rows="3" placeholder="${tr("frostgrave.UI.QuePasoYQueQuedoPendiente")}">${esc(this.res?.text ?? "")}</textarea></label>${act("finish", tr("frostgrave.UI.CerrarLaMision"), { ic: "checkered-flag" })}` : ""}`;
  }
  editor(c, m) {
    const others = c.missions.filter((x) => x.id !== m.id), r = m.reward, G = GAMES[c.game];
    return `<div class="fg-fields"><label>${tr("frostgrave.UI.Nombre")} <input type="text" name="m|name" value="${esc(m.name)}"></label></div><label class="fg-block">${tr("frostgrave.UI.EncargoLoQueLeenLosJugadores")} <textarea name="m|brief" rows="5">${esc(m.brief)}</textarea></label>
    <label class="fg-block">${tr("frostgrave.UI.Escenario")} <select name="m|scenario">${opt([["", tr("frostgrave.UI.PartidaEstandar")], ...CAT[c.game].scenarios.map((s) => [s.slug, s.custom ? `${s.name} (propio)` : s.name])], m.scenario)}</select></label>${act("workshop", tr("frostgrave.UI.AbrirElTaller"), { ic: "position-marker" })}
    <h3>${tr("frostgrave.UI.SeAbreDespuesDe")}</h3>${others.length ? `<div class="fg-checks">${others.map((x) => `<label class="chk"><input type="checkbox" name="after|${x.id}" ${m.after.includes(x.id) ? "checked" : ""}> ${esc(x.name)}</label>`).join("")}</div>` : `<p>${tr("frostgrave.UI.EsLaUnicaEstaDisponibleDesde")}</p>`}${m.after.length ? `<label class="fg-block">${tr("frostgrave.UI.Condicion")} <select name="m|cond">${opt(Object.entries(CONDS), m.cond)}</select></label>` : ""}<label class="chk"><input type="checkbox" name="m|secret" ${m.secret ? "checked" : ""}> ${tr("frostgrave.UI.SecretaHastaQueSeAbra")}</label>
    <div class="fg-fields two"><label>${tr("frostgrave.UI.Aventura")} <select name="m|arc">${opt(c.arcs.map((a) => [a.id, a.name]), m.arc)}</select></label></div>
    <h3>${tr("frostgrave.UI.Recompensa")}</h3><div class="fg-fields three"><label>${G.cur} <input type="number" name="rw|gold" value="${r.gold}" step="5"></label><label>${tr("frostgrave.UI.Experiencia")} <input type="number" name="rw|xp" value="${r.xp}" step="5"></label><label>${tr("frostgrave.UI.Para")} <select name="rw|who">${opt([["todas", "Todas"], ["ganadora", tr("frostgrave.UI.QuienGane")]], r.who)}</select></label></div><label class="fg-block">${tr("frostgrave.UI.OtrasRecompensas")} <input type="text" name="rw|text" value="${esc(r.text)}"></label>${act("unmission", tr("frostgrave.UI.BorrarMision"), { ic: "trash-can" })}`;
  }
  table(c, ed) {
    const G = GAMES[c.game], all = game.actors.filter((a) => a.type === "band" && a.system.game === c.game), l = c.bands.map((b) => game.actors.get(b)).filter(Boolean).sort((a, b) => (b.leader?.system.level ?? 0) - (a.leader?.system.level ?? 0));
    return `<section><h3>${c.game === "sg" ? "Tripulaciones" : "Bandas"}</h3>${ed ? `<div class="fg-checks">${all.map((b) => `<label class="chk"><input type="checkbox" name="band|${b.id}" ${c.bands.includes(b.id) ? "checked" : ""}> ${esc(b.name)}</label>`).join("") || `<p>${tr("frostgrave.UI.CreaAntesAlgunaConMayusC")}</p>`}</div>` : l.length ? `<table class="fg-table"><thead><tr><th>${tr("frostgrave.UI.Nombre")}</th><th class="n">${tr("frostgrave.UI.Nivel")}</th><th class="n">${tr("frostgrave.UI.Partidas")}</th><th class="n">${G.cur}</th><th class="n">${tr("frostgrave.UI.Victorias")}</th></tr></thead><tbody>${l.map((b) => `<tr><td><button type="button" class="fg-link" data-action="band" data-k="${b.id}">${esc(b.name)}</button></td><td class="n">${b.leader?.system.level ?? "–"}</td><td class="n">${b.system.games}</td><td class="n">${b.system.gold}</td><td class="n">${c.missions.filter((m) => m.result?.winner === b.name).length}</td></tr>`).join("")}</tbody></table>` : `<p>${this.gm ? tr("frostgrave.UI.EntraEnEditarParaElegirQuien") : tr("frostgrave.UI.AunNoParticipaNadie")}</p>`}</section>`;
  }
}
/** Al acabar la partida de una misión, abre su ficha para anotar el resultado. */
export function hookChronicle() {
  Hooks.on("frostgraveMissionEnd", (key) => { const [c, m] = key.split("/"), w = foundry.applications.instances.get("fg-chronicle") ?? new ChronicleApp(); w.cur = c; w.sel = m; w.editing = false; w.render({ force: true }); });
}

registraDatos({ STATE });
