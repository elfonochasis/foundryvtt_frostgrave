/** Hojas de figuras, bandas, contadores y objetos. */
import { ID, GAMES, CAT, STAT, KINDS, icon, esc, sign, schoolName, traitName, catText, POWER, BASE, powerData } from "./config.mjs";
import { Paint, act, img, opt } from "./app.mjs";
import * as C from "./campaign.mjs";
import * as B from "./board.mjs";
import { castPower, useItem, describe } from "./cast.mjs";
import * as A from "./actions.mjs";
import * as M from "./match.mjs";
import { isActive, canTranscend } from "./special.mjs";
import { confirm, say, pick, warn, number, setting, ask } from "./ui.mjs";
import { CreatorApp } from "./creator.mjs";
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;

const itemOf = (s, t) => s.document.items.get(t.closest("[data-item-id]")?.dataset.itemId);
const tokenFor = (d) => (canvas.ready ? B.tokenOf(d) : null) ?? warn("Coloca la figura en la mesa.");
const pip = (v, n) => Array.from({ length: Math.min(12, n) }, (_, i) => `<i class="${i < v ? "on" : ""}"></i>`).join("");
class FGSheet extends Paint(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["fg-sheet"], window: { resizable: true }, form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      fgTab: function (e, t) { this.tab = t.dataset.tab; this.render(); },
      portrait: function () { const FP = foundry.applications.apps.FilePicker.implementation, d = this.document; new FP({ type: "image", current: d.img, callback: (p) => d.update({ img: p, "prototypeToken.texture.src": p }) }).render({ force: true }); },
      edit: function (e, t) { itemOf(this, t)?.sheet.render({ force: true }); },
      del: async function (e, t) { const i = itemOf(this, t); if (i && (await confirm("Quitar", `¿Quitar ${esc(i.name)}?`, { g: this.gameKey }))) await i.delete(); },
      tell: function (e, t) { const i = itemOf(this, t); if (i) say({ actor: this.document, title: i.name, img: i.img, body: `<p>${esc(i.system.desc)}</p>` }); },
      open: function (e, t) { game.actors.get(t.dataset.id)?.sheet.render({ force: true }); },
    },
  };
  get title() { return this.document.name; }
}

/* ═════════ Figura ═════════ */
export class FigureSheet extends FGSheet {
  static DEFAULT_OPTIONS = {
    classes: ["fg-figure"], position: { width: 600, height: 780 },
    actions: {
      hp: function (e, t) { const h = this.document.system.health; return this.document.update({ "system.health.value": Math.max(0, Math.min(h.max, h.value + Number(t.dataset.v))) }); },
      hpset: function (e, t) { const v = Number(t.dataset.v), h = this.document.system.health; return this.document.update({ "system.health.value": h.value === v ? v - 1 : v }); },
      flag: function (e, t) { const k = t.dataset.k; return this.document.update({ [`system.state.${k}`]: !this.document.system.state[k] }); },
      stat: async function (e, t) {
        const a = this.document, k = t.dataset.k, r = await ask(`Tirada de ${STAT[k][1]}`, `<div class="fg-fields"><label>Número objetivo <input type="number" name="tn" value="14"></label><label>Modificador <input type="number" name="m" value="0"></label></div>`, { g: a.system.game, buttons: [["ok", "Tirar"], ["no", "Cancelar"]] });
        if (r?.action !== "ok") return;
        const x = await A.statRoll(a, k, r.tn, { parts: [["Modificador", r.m]] });
        await say({ actor: a, title: `${STAT[k][1]}: ${x.ok ? "superada" : "fallada"}`, img: icon("dice-twenty-faces-twenty"), body: x.html, rolls: x.rolls });
      },
      cast: async function (e, t) { const p = itemOf(this, t), k = tokenFor(this.document); if (!p || !k) return; await castPower(k, p); await M.autoFinish(k); },
      use: async function (e, t) { const i = itemOf(this, t), k = tokenFor(this.document); if (!i || !k) return; await useItem(k, i); await M.autoFinish(k); },
      main: async function (e, t) { const i = itemOf(this, t); await this.document.updateEmbeddedDocuments("Item", this.document.items.filter((x) => x.type === "gear" && x.system.weapon?.melee).map((x) => ({ _id: x.id, "system.main": x.id === i.id }))); },
      armory: function () { return C.armory(this.document); },
      stash: function (e, t) { const i = itemOf(this, t), b = this.document.band; return b ? C.stash(b, i) : warn("No pertenece a ninguna banda."); },
      focusToken: function () { const t = tokenFor(this.document); if (t) { t.object.control({ releaseOthers: true }); canvas.animatePan(t.object.center); } },
      uses: function (e, t) { const i = itemOf(this, t), v = i.system.uses.value + Number(t.dataset.v); return i.update({ "system.uses.value": Math.max(0, Math.min(i.system.uses.max, v)) }); },
    },
  };
  /** Quien lanza hechizos necesita dos columnas. */
  constructor(o = {}) { super(o.document?.type === "caster" ? { ...o, position: { width: 920, height: 820, ...o.position } } : o); }
  html() {
    const a = this.document, s = a.system, g = s.game, G = GAMES[g], own = this.isEditable, lead = !!s.role;
    const base = (k) => s.base[k], eff = (k) => (k === "health" ? s.health.max : s.eff[k]);
    const fmt = (k, v) => (["fight", "shoot", "will"].includes(k) ? sign(v) : v);
    const band = a.band, items = a.items.filter((i) => i.type === "gear").sort((x, y) => y.system.standard - x.system.standard || x.name.localeCompare(y.name)), traits = a.items.filter((i) => i.type === "trait"), inj = a.items.filter((i) => i.type === "injury"), fx = a.effectsOf;
    const sub = lead ? `${G[s.role === "lider" ? "leader" : "second"]} · ${schoolName(g, s.school)}${g === "sg" || s.role === "lider" ? ` · nivel ${s.level}` : ""}` : a.type === "creature" ? `${s.family || "Criatura"}${band ? ` · ${band.name}` : ""}` : `${CAT[g].soldiers.find((x) => x.slug === s.kind)?.name ?? "Soldado"}${s.specialist ? " · especialista" : ""}${s.robot ? " · robot" : ""}${s.illusion ? " · ilusorio" : ""}`;
    const chips = [["poisoned", g === "sg" ? "Intoxicado" : "Envenenado", "poison-bottle"], ...(g === "sg" ? [["stunned", "Aturdido", "knocked-out-stars"]] : []), ["hurt", "Herido", "bleeding-wound"], ...(lead && g !== "sg" ? [["banked", "Acción guardada", "hourglass"]] : []), ...(lead && g === "sg" ? [["fortune", "Fortuna", "clover"]] : []), ["out", "Fuera de combate", "death-skull"]];
    const melee = a.items.filter((x) => x.system.weapon?.melee).length;
    const flags = (i) => { const q = i.system; return [q.jammed && "encasquillada", !q.loaded && "descargada", q.broken && "inservible", !q.equipped && "sustituida"].filter(Boolean); };
    const pips = (q) => (q.uses.max ? `<span class="fg-pips" title="Usos: ${q.uses.value} de ${q.uses.max}">${pip(q.uses.value, q.uses.max)}</span>` : "");
    const tools = (i) => { const q = i.system, w = q.weapon ?? {}; return own ? `<span class="fg-tools">${w.melee && melee > 1 ? act("main", "", { ic: "crossed-swords", tip: s.weapon?.id === i.id ? "Es su arma principal" : "Usar como arma principal", cls: s.weapon?.id === i.id ? "on" : "" }) : ""}${!q.standard && band ? act("stash", "", { ic: "open-treasure-chest", tip: `Guardar en ${G.stash.toLowerCase()}` }) : ""}${act("edit", "", { ic: "quill-ink", tip: "Ver detalles" })}${!band && !q.standard ? act("del", "", { ic: "trash-can", tip: "Quitar" }) : ""}</span>` : ""; };
    const cell = (v, l) => `<span class="tm-num"><small>${l}</small><b>${v}</b></span>`;
    const row = (i, sub, cells, extra = "") => { const bad = flags(i); return `<li class="tm-row ${bad.length ? "off" : ""}" data-item-id="${i.id}"><img src="${esc(i.img)}" alt=""><div class="tm-what"><button type="button" class="tm-name" data-action="tell" title="Contar en el chat">${i.system.magic ? `<i title="${g === "sg" ? "Avanzada" : "Mágico"}">◆</i> ` : ""}${esc(i.name)}</button><small>${bad.length ? `<mark>${esc(bad.join(" · "))}</mark> ` : ""}${esc(sub)}</small></div>${cells ? `<span class="tm-nums">${cells}</span>` : ""}${pips(i.system)}${extra}${tools(i)}</li>`; };
    const weapon = (i) => { const q = i.system, w = q.weapon, used = s.weapon?.id === i.id; return row(i, w.ranged ? "A distancia" : used ? "Arma en uso" : "Cuerpo a cuerpo", cell(sign(w.ranged ? s.eff.shoot + (q.bonus.shoot ?? 0) : s.eff.fight + (used ? 0 : (q.bonus.fight ?? 0) - (s.weapon?.system.bonus.fight ?? 0))), w.ranged ? "disparo" : "combate") + cell(sign((w.dmg ?? 0) + (q.bonus.dmg ?? 0)), "daño") + (w.range ? cell(`${w.range}″`, "alcance") : "")); };
    const gear = (i) => { const q = i.system; return row(i, q.desc, "", own && ((Object.keys(q.props.auto ?? {}).length && !q.props.pre) || q.kind === "pergamino" || isActive(i)) ? act("use", "Usar") : ""); };
    const arms = items.filter((i) => i.system.weapon?.melee || i.system.weapon?.ranged), rest = items.filter((i) => !arms.includes(i));
    const power = (p) => { const q = p.system, live = /[LTPE]/.test(q.cats); return `<li data-item-id="${p.id}" class="tm-power ${q.forgotten ? "off" : ""}"><span class="tm-cn" title="${G.cn}"><b>${q.cn}</b></span><div class="tm-what"><button type="button" class="tm-name" data-action="tell" title="Contar en el chat">${esc(p.name)}</button><small>${esc([g === "sg" ? `tensión ${q.strain}` : schoolName(g, q.school), catText(q.cats)].join(" · "))}</small></div><p>${esc(q.desc)}</p><span class="tm-do">${live ? act("cast", G.cast, { off: !own || q.forgotten }) : ""}${own ? act("edit", "", { ic: "quill-ink", tip: "Ver detalles" }) : ""}</span></li>`; };
    const field = a.powers.filter((p) => /[LTPE]/.test(p.system.cats)), out = a.powers.filter((p) => !field.includes(p));
    const sec = (k, t, n, body) => `<section class="tm-sec tm-${k}"><h3><span>${t}</span>${n !== "" ? `<small>${n}</small>` : ""}</h3>${body}</section>`;
    const list = (l) => `<ul class="tm-list">${l.join("")}</ul>`, empty = (t) => `<p class="tm-empty">${t}</p>`, line = (id, n, d, tip) => `<li data-item-id="${id}" class="tm-line"><p><b>${esc(n)}</b> ${esc(d)}</p>${own && tip ? act("del", "", { ic: "trash-can", tip }) : ""}</li>`;
    const body = [
      a.type === "caster" ? sec("pow", G.powers, field.length, field.length ? list(field.map(power)) : empty(`Arrastra aquí ${G.powers.toLowerCase()} desde el compendio.`)) : "",
      sec("arms", "Armas", "", arms.length ? list(arms.map(weapon)) : empty(s.unarmed ? "Va desarmado." : "Lucha con lo que le dio la naturaleza.")),
      rest.length || s.slots ? sec("gear", "Equipo", s.slots ? `${s.slotsUsed} de ${s.slots} huecos` : "", `${rest.length ? list(rest.map(gear)) : empty("Nada más.")}${s.state.loot.length ? `<p class="tm-carry">Lleva ${s.state.loot.map((l) => esc(l.name)).join(" y ")}</p>` : ""}${a.type === "caster" && own ? act("armory", "Coger equipo general") : ""}`) : "",
      out.length ? sec("out", "Fuera de la partida", out.length, list(out.map(power))) : "",
      fx.length ? sec("fx", "Efectos", fx.length, list(fx.map((e) => line(e.id, e.name, e.system.desc || describe(e.system.mods, e.system.data), "Quitar el efecto")))) : "",
      traits.length || s.robot ? sec("traits", "Rasgos", "", list([...traits.map((t) => line(t.id, t.name, t.system.desc)), ...(s.robot && !traits.some((t) => t.system.slug === "robot") ? [line("", traitName("sg", "robot"), CAT.sg.traits.robot[1])] : [])])) : "",
      inj.length ? sec("inj", "Lesiones permanentes", inj.length, list(inj.map((i) => line(i.id, i.name, i.system.desc, "Quitar")))) : "",
      `<details class="tm-sec tm-notes" ${this.notesOpen ? "open" : ""}><summary>Notas y perfil base</summary><textarea name="system.notes" rows="6" aria-label="Notas" placeholder="Historia, manías, deudas pendientes">${esc(s.notes)}</textarea><div class="tm-base">${Object.entries(STAT).map(([k, [, n]]) => `<label>${n} <input type="number" name="system.base.${k}" value="${s.base[k]}" step="0.5"></label>`).join("")}${lead ? `<label>Nivel <input type="number" name="system.level" value="${s.level}"></label>` : ""}</div></details>`,
    ].join("");
    const hp = s.health.value, max = s.health.max, low = hp / max <= 0.3, bad = [s.wounded && "Herido: una acción y −2 a todas las tiradas", s.unarmed && "Desarmado: −2 a Combate y al daño", s.loaded && "Cargado: Movimiento a la mitad"].filter(Boolean);
    const point = (n) => `<button type="button" data-action="hpset" style="--i:${n - 1}" data-v="${n}" class="${n <= hp ? "on" : ""}" tabindex="-1" title="Dejar en ${n === hp ? n - 1 : n}" ${own ? "" : "disabled"}></button>`;
    const stat = ([k, [, n]]) => { const v = eff(k), b = base(k), d = Math.sign(v - b); return `<button type="button" data-action="stat" data-k="${k}" title="Tirada de ${n}"><span>${n}</span><b>${fmt(k, Math.round(v * 10) / 10)}</b>${d ? `<em class="${d < 0 ? "down" : ""}" title="Base ${fmt(k, b)}">${d < 0 ? "▼" : "▲"}${fmt(k, b)}</em>` : ""}</button>`; };
    const tint = { fg1: [0.1, 0.09, 0.12], fg2: [0.97, 0.99, 1], sg: [0.62, 0.95, 0.9] }[g]; // las figuras de serie se reducen a su silueta, como en los manuales
    return `<div class="tm tm-${g} ${a.type === "caster" ? "tm-wide" : ""}" style="--silueta:url(#fg-silueta-${a.id})"><svg class="tm-defs" width="0" height="0" aria-hidden="true"><filter id="fg-silueta-${a.id}" color-interpolation-filters="sRGB"><feColorMatrix values="0 0 0 0 ${tint[0]}  0 0 0 0 ${tint[1]}  0 0 0 0 ${tint[2]}  5 0 5 0 -8.7"/></filter></svg>
      <header class="tm-id"><input type="text" name="name" value="${esc(a.name)}" title="${esc(a.name)}" class="tm-title" aria-label="Nombre"><p>${esc(sub)}</p><div class="tm-where">${band ? `<button type="button" data-action="open" data-id="${band.id}" title="Abrir la hoja de ${G.band.toLowerCase()}" style="--band:${band.system.color}"><i></i>${esc(band.name)}</button>` : ""}<button type="button" data-action="focusToken" title="Ir a la figura en la mesa">Ver en la mesa</button></div></header>
      <div class="tm-side">
        <button type="button" class="tm-face" data-action="portrait" title="Cambiar imagen"><img src="${esc(a.img)}" alt=""></button>
        <div class="tm-hp ${low ? "low" : ""}"><div class="tm-count"><span>Salud</span><button type="button" data-action="hp" data-v="-1" aria-label="Quitar 1 de Salud">−</button><input type="number" name="system.health.value" value="${hp}" aria-label="Salud"><small>/ ${max}</small><button type="button" data-action="hp" data-v="1" aria-label="Sumar 1 de Salud">+</button></div><div class="tm-seg" style="--n:${max};--hp:${hp}" role="group" aria-label="Salud punto a punto">${Array.from({ length: Math.ceil(max / 5) }, (_, q) => `<span>${Array.from({ length: Math.min(5, max - q * 5) }, (_, n) => point(q * 5 + n + 1)).join("")}</span>`).join("")}</div></div>
        <div class="tm-stats">${Object.entries(STAT).filter(([k]) => k !== "health").map(stat).join("")}<button type="button" data-action="stat" data-k="health" title="Tirada de Salud"><span>Salud</span><b>${max}</b>${max !== base("health") ? `<em class="${max < base("health") ? "down" : ""}">${max < base("health") ? "▼" : "▲"}${base("health")}</em>` : ""}</button></div>
        <div class="tm-flags">${chips.map(([k, l]) => `<button type="button" data-action="flag" data-k="${k}" aria-pressed="${!!s.state[k]}" ${own ? "" : "disabled"}>${l}</button>`).join("")}</div>
      </div>
      ${bad.length ? `<p class="tm-alert" role="status">${bad.join(" · ")}</p>` : ""}
      <div class="tm-body fg-scroll" data-scroll="f">${body}</div>
    </div>`;
  }
  _onRender(c, o) {
    super._onRender(c, o);
    this.element.querySelector(".tm-notes")?.addEventListener("toggle", (e) => { this.notesOpen = e.target.open; });
  }
}

/* ═════════ Banda ═════════ */
export class BandSheet extends FGSheet {
  static DEFAULT_OPTIONS = {
    classes: ["fg-bandsheet"], position: { width: 860, height: 800 },
    actions: {
      hire: function () { return C.hire(this.document); },
      second: function () { return C.hireSecond(this.document); },
      promote: function () { return C.promote(this.document); },
      dismiss: function (e, t) { return C.dismiss(this.document, game.actors.get(t.dataset.id)); },
      reserve: function (e, t) { const m = game.actors.get(t.dataset.id); return m.update({ "system.camp.fate": m.system.camp.fate === "reserva" ? "" : "reserva" }); },
      prepare: function () { return C.prepare(this.document); },
      outcast: function (e, t) { const a = game.actors.get(t.dataset.id); return C.outCast(this.document, a, a.items.get(t.dataset.p), t.dataset.w); },
      survive: function (e, t) { return C.survival(this.document, game.actors.get(t.dataset.id)); },
      claim: function () { return C.claimXP(this.document); },
      level: function () { return C.levelUp(this.document); },
      treasure: function (e, t) { return C.rollTreasure(this.document, Number(t.dataset.n)); },
      baseroll: function () { return C.baseRoll(this.document); },
      closegame: function () { return C.closeGame(this.document); },
      opengame: function () { return this.document.update({ "system.stage": 1 }); },
      addloot: async function () { const b = this.document, g = b.system.game, k = await pick("Contador asegurado", g === "sg" ? [{ value: ["fisico", "Botín físico"], label: "Botín físico" }, { value: ["datos", "Botín de datos"], label: "Botín de datos" }] : [{ value: ["tesoro", "Tesoro"], label: "Tesoro" }, ...(g === "fg2" ? [{ value: ["central", "Tesoro central"], label: "Tesoro central" }] : [])], { g }); if (k) await b.update({ "system.secured": [...b.system.secured, { kind: k[0], name: k[1], special: "" }] }); },
      tally: function (e, t) { const b = this.document, k = t.dataset.k; return b.update({ [`system.tally.${k}`]: Math.max(0, (b.system.tally[k] ?? 0) + Number(t.dataset.v)) }); },
      bonus: async function () {
        const b = this.document, g = b.system.game, s = await pick("Escenario jugado", CAT[g].scenarios.filter((x) => x.xp.length).map((x) => ({ value: x, label: x.name })), { g });
        const r = s && (await pick(s.name, s.xp.map((x) => ({ value: x, label: `+${x[0]} · ${x[1]}` })), { g }));
        if (!r) return;
        const n = r[2] ? await number("¿Cuántas veces?", { g, min: 1, max: Math.min(12, r[2]), value: 1 }) : 1;
        if (n) await b.update({ "system.bonus": [...b.system.bonus, { label: `${r[1]}${n > 1 ? ` ×${n}` : ""}`, xp: r[0] * n }] });
      },
      unbonus: function (e, t) { return this.document.update({ "system.bonus": this.document.system.bonus.filter((_, i) => i !== Number(t.dataset.n)) }); },
      buy: function () { return C.buy(this.document); },
      sell: function (e, t) { return C.sell(this.document, itemOf(this, t)); },
      give: function (e, t) { return C.giveDialog(this.document, itemOf(this, t)); },
      usevault: function (e, t) { return C.useVault(this.document, itemOf(this, t)); },
      upgrade: function (e, t) { return C.buyUpgrade(this.document, t.dataset.k); },
      base: function (e, t) { return C.setBase(this.document, t.dataset.k); },
      gold: async function () { const b = this.document, r = await ask("Ajustar la caja", `<div class="fg-fields"><label>Sumar o restar <input type="number" name="n" value="0" step="5"></label><label>Motivo <input type="text" name="w" placeholder="Venta de la lámpara, soborno…"></label></div>`, { g: b.system.game, buttons: [["ok", "Aplicar"], ["no", "Cancelar"]] }); if (r?.action === "ok" && r.n) { await b.update({ "system.gold": Math.max(0, b.system.gold + r.n) }); await say({ actor: b, title: `${sign(r.n)} ${GAMES[b.system.game].cur}`, body: `<p>${esc(r.w || "Ajuste de caja")}</p>`, img: icon("two-coins") }); } },
      all: async function () { for (const m of this.document.members.filter((x) => x.system.state.out && !x.system.camp.fate && !x.system.temp)) await C.survival(this.document, m); },
    },
  };
  html() {
    const b = this.document, s = b.system, g = s.game, G = GAMES[g], own = this.isEditable, tab = this.tab ?? (s.stage ? "tras" : "banda"), mem = b.members, h = C.headcount(b), players = game.users.filter((u) => !u.isGM);
    const tabs = [["banda", G.band], ["antes", "Antes"], ["tras", "Después"], ["boveda", G.stash.split(" ")[0]], ["base", G.home], ["notas", "Notas"]], lead = b.leader;
    const outs = (w) => mem.filter((m) => m.system.role && m.system.camp.fate !== "muerto").flatMap((m) => m.powers.filter((p) => p.system.cats.includes(w) && !(POWER(g, p.system.slug)?.auto?.leaderOnly && m.system.role !== "lider")).map((p) => ({ m, p, done: (s.last.cast ?? []).includes(`${m.id}-${p.system.slug}-${w}`) })));
    const castRow = (w) => outs(w).map(({ m, p, done }) => `<li><img src="${esc(m.img)}" alt=""><div><b>${esc(p.name)}</b><small>${esc(m.name)} · ${G.cn.toLowerCase()} ${p.system.cn}</small><small>${esc(p.system.desc)}</small></div>${act("outcast", done ? "Intentado" : G.cast, { data: { id: m.id, p: p.id, w }, off: done || !own })}</li>`).join("") || `<li class="empty">Nadie conoce ${G.powers.toLowerCase()} para este momento.</li>`;
    const body = { banda: () => `<div class="fg-row"><p>${h.n} de ${h.max} soldados${h.specMax < 90 ? ` · ${h.spec} de ${h.specMax} especialistas` : ""}</p>${own ? act("hire", "Reclutar", { ic: "three-friends" }) : ""}${own && !b.second ? act("second", `Contratar ${G.second.toLowerCase()}`, { ic: "hooded-figure" }) : ""}${own && !lead && b.second ? act("promote", `Ascender ${G.second.toLowerCase()}`, { ic: "laurel-crown", cls: "go" }) : ""}</div>
      <table class="fg-table fg-roster"><thead><tr><th colspan="2">Figura</th>${Object.entries(STAT).slice(0, 5).map(([, [l, n]]) => `<th class="n"><abbr title="${n}">${l}</abbr></th>`).join("")}<th class="n">Salud</th>${players.length ? "<th>La lleva</th>" : ""}<th></th></tr></thead><tbody>${mem.map((m) => { const q = m.system, st = q.camp.fate === "muerto" ? (q.camp.preserved ? `Preservado: ${Math.min(5, q.camp.preserved)} partida${q.camp.preserved === 1 ? "" : "s"} para revivirlo` : "Muerto") : q.camp.miss ? "Convaleciente: se pierde la próxima" : q.camp.half ? "Empezará a media Salud" : q.camp.fate === "reserva" ? "En reserva" : q.state.out ? "Fuera de combate" : q.temp ? "Temporal" : "", who = players.find((u) => (m.ownership?.[u.id] ?? 0) >= 3); return `<tr class="${q.role ? "lead" : ""} ${st && !q.temp ? "off" : ""}"><td class="pic"><button type="button" data-action="open" data-id="${m.id}" title="Abrir la hoja"><img src="${esc(m.img)}" alt=""></button></td><td><button type="button" class="fg-link" data-action="open" data-id="${m.id}">${esc(m.name)}</button>${q.specialist ? ` <abbr title="Especialista">esp.</abbr>` : ""}<small>${esc(m.items.filter((i) => i.type === "gear" && i.system.equipped).map((i) => i.name).join(", ") || "Sin equipo")}</small>${st ? `<em>${st}</em>` : ""}</td>${["move", "fight", "shoot", "armour", "will"].map((k) => `<td class="n">${["fight", "shoot", "will"].includes(k) ? sign(q.eff[k]) : q.eff[k]}</td>`).join("")}<td class="n"><b>${q.health.value}</b>/${q.health.max}</td>${players.length ? `<td><select data-owner="${m.id}" aria-label="Quién lleva a ${esc(m.name)}" ${game.user.isGM ? "" : "disabled"}><option value="">Quien lleve la banda</option>${players.map((u) => `<option value="${u.id}" ${who?.id === u.id && m.getFlag(ID, "driver") === u.id ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</select></td>` : ""}<td><span class="fg-tools">${own && !q.role ? act("reserve", "", { ic: "camping-tent", tip: q.camp.fate === "reserva" ? "Recuperar de la reserva" : "Dejar en reserva", data: { id: m.id }, cls: q.camp.fate === "reserva" ? "on" : "" }) : ""}${own && q.role !== "lider" ? act("dismiss", "", { ic: "exit-door", tip: "Despedir", data: { id: m.id } }) : ""}</span></td></tr>`; }).join("")}</tbody></table>${mem.length ? "" : `<p>Sin miembros. Usa el creador de banda o recluta soldados.</p>`}`,
      antes: () => `<ol class="fg-steps"><li><h3>Preparar</h3><p>Restablece Salud, usos y efectos, y cobra tratamientos${g === "sg" ? " y mantenimiento de armaduras" : ""}.</p>${act("prepare", s.last.prep ? "Preparar de nuevo" : "Preparar", { ic: "checked-shield", cls: s.last.prep ? "" : "go", off: !own || !!s.stage })}</li><li><h3>${G.powers} previos</h3><ul class="fg-casts">${castRow("B")}</ul></li><li><h3>Objetos previos</h3><p>Desde ${G.stash.toLowerCase()}, con el botón de usar.</p></li></ol>`,
      tras: () => { const x = C.xpTotal(b), fallen = mem.filter((m) => m.system.state.out && !m.system.camp.fate && !m.system.temp), lvl = Math.floor(s.xp / 100); return s.stage ? `<ol class="fg-steps">
        <li><h3>Heridas y muertes</h3>${fallen.length ? `<ul class="fg-casts">${fallen.map((m) => `<li><img src="${esc(m.img)}" alt=""><div><b>${esc(m.name)}</b><small>Fuera de combate</small></div>${act("survive", "Tirar", { data: { id: m.id }, ic: "dice-twenty-faces-twenty", off: !own })}</li>`).join("")}</ul>${fallen.length > 1 ? act("all", "Tirar por todos", { off: !own }) : ""}` : "<p>Nadie pendiente.</p>"}</li>
        <li><h3>${G.powers} posteriores</h3><ul class="fg-casts">${castRow("A")}</ul></li>
        <li><h3>Experiencia</h3><table class="fg-table">${x.rows.map((r) => `<tr><td>${esc(r.l)}</td><td class="n"><button type="button" data-action="tally" data-k="${r.k}" data-v="-1" title="Restar" ${s.last.xp ? "disabled" : ""}>−</button> ${r.n} <button type="button" data-action="tally" data-k="${r.k}" data-v="1" title="Sumar" ${s.last.xp ? "disabled" : ""}>+</button></td><td class="n">${r.sum}</td></tr>`).join("")}${x.extras.map((e, i) => `<tr><td>${esc(e.label)}</td><td class="n"><button type="button" data-action="unbonus" data-n="${i}" title="Quitar">✕</button></td><td class="n">${e.xp}</td></tr>`).join("")}<tr class="sum"><td>Total${x.cap ? ` (máximo ${x.cap})` : ""}</td><td></td><td class="n">${x.total}</td></tr></table><div class="fg-row">${act("bonus", "Experiencia del escenario", { ic: "treasure-map", off: !own || !!s.last.xp })}${act("claim", s.last.xp ? "Cobrada" : "Cobrar", { cls: s.last.xp ? "" : "go", off: !own || !!s.last.xp })}</div>
        <p>Experiencia: <b>${s.xp}</b>${lvl ? ` · ${lvl} nivel${lvl > 1 ? "es" : ""} por gastar` : ""}</p>${act("level", "Subir de nivel", { ic: "laurel-crown", off: !own || lvl < 1 })}</li>
        <li><h3>${G.loot}</h3><ul class="fg-casts">${s.secured.map((l, i) => `<li class="${l.done ? "off" : ""}"><img src="${`systems/${ID}/assets/tokens/loot-${l.kind}.svg`}" alt=""><div><b>${esc(l.name)}</b><small>${l.done ? esc((l.got ?? []).join(", ")) : "Sin abrir"}</small></div>${l.done ? "" : act("treasure", "Abrir", { data: { n: i }, ic: "open-treasure-chest", cls: "go", off: !own })}</li>`).join("") || "<li class='empty'>No se aseguró nada.</li>"}</ul>${own ? act("addloot", "Añadir contador", { ic: "swap-bag" }) : ""}${BASE(g, s.base)?.fx.after && s.base !== "laboratorio" ? act("baseroll", s.last.base ? "Base resuelta" : `Tirada: ${BASE(g, s.base).name}`, { ic: "tavern-sign", off: !own || !!s.last.base }) : ""}</li>
        <li><h3>Cerrar</h3><p>Compra, vende y recluta cuanto quieras. Al cerrar se marchan los temporales y se entierra a los muertos.</p>${act("closegame", "Cerrar la partida", { cls: "go", ic: "checkered-flag", off: !own })}</li></ol>` : `<p>No hay ninguna partida pendiente de resolver.</p>${own ? act("opengame", "Abrir la secuencia a mano", { ic: "scroll-unfurled" }) : ""}`; },
      boveda: () => { const it = b.items.filter((i) => i.type === "gear").sort((x, y) => x.system.kind.localeCompare(y.system.kind) || x.name.localeCompare(y.name)); return `<div class="fg-row">${own ? act("buy", g === "sg" || setting("blackMarket") ? "Ver género" : "Comprar", { ic: "two-coins" }) : ""}<p><small>Arrastra un objeto a la hoja de una figura para dárselo.</small></p></div><ul class="fg-items">${it.map((i) => `<li class="fg-item magic" draggable="true" data-item-id="${i.id}"><img src="${esc(i.img)}" alt=""><div><b data-action="tell">${esc(i.name)}</b><small>${KINDS[i.system.kind] ?? ""} · ${esc(i.system.desc)}</small></div><i class="fg-price">${C.sellPrice(b, i)} ${G.cur}</i>${own ? `<span class="fg-tools">${["grimorio", "mercancia", "secreto", "informacion"].includes(i.system.kind) || i.system.props.ship ? "" : act("give", "", { ic: "three-friends", tip: "Dar a una figura" })}${i.system.kind === "informacion" || i.system.props.pre || ["pSuenos", "pAceite", "pVida", "pRestauracion", "pPreservacion", "tJaula"].includes(i.system.slug) || canTranscend(b, i) || (i.system.kind === "pergamino" && /[AB]/.test(POWER(g, i.system.props.spell)?.cats)) ? act("usevault", "", { ic: "swap-bag", tip: "Usar" }) : ""}${act("sell", "", { ic: "two-coins", tip: "Vender" })}${act("edit", "", { ic: "quill-ink", tip: "Ver detalles" })}</span>` : ""}</li>`).join("") || `<li class="empty">Vacía. Por ahora.</li>`}</ul>`; },
      base: () => `${CAT[g].bases.length ? `<h3>Edificio</h3><div class="fg-cards">${CAT[g].bases.map((x) => `<button type="button" class="fg-pick ${s.base === x.slug ? "on" : ""}" data-action="base" data-k="${x.slug}" ${own ? "" : "disabled"}><img src="${icon(x.img)}" alt=""><b>${esc(x.name)}</b><small>${esc(x.desc)}</small></button>`).join("")}</div>` : `<div class="fg-fields"><label>Nombre de la nave <input type="text" name="system.home" value="${esc(s.home)}" placeholder="La Última Moneda"></label></div>`}<h3>${g === "sg" ? "Mejoras de la nave" : "Recursos"}</h3><ul class="fg-casts">${CAT[g].upgrades.map((u) => { const n = s.upgrades.filter((x) => x === u.slug).length, full = n >= (u.slug === "meditacion" ? 2 : 1); return `<li class="${n ? "on" : ""}"><div><b>${esc(u.name)}${n > 1 ? ` ×${n}` : ""}</b><small>${esc(u.desc)}</small></div>${full ? "<em>Instalado</em>" : act("upgrade", `${u.cost} ${G.cur}`, { data: { k: u.slug }, off: !own || u.cost > s.gold })}</li>`; }).join("")}</ul>`,
      notas: () => `<textarea name="system.notes" class="fg-notes" placeholder="Crónica de la campaña…">${esc(s.notes)}</textarea><div class="fg-fields"><label>Color <input type="color" name="system.color" value="${esc(s.color)}"></label><label>Deuda <input type="number" name="system.debt" value="${s.debt}"></label><label>Experiencia <input type="number" name="system.xp" value="${s.xp}"></label><label>Partidas <input type="number" name="system.games" value="${s.games}"></label></div>`,
    }[tab]();
    return `<header class="fg-head" style="--band:${s.color}"><button type="button" class="fg-portrait" data-action="portrait" title="Cambiar imagen"><img src="${esc(b.img)}" alt=""></button><div class="fg-id"><input type="text" name="name" value="${esc(b.name)}" class="fg-name"><input type="text" name="system.motto" value="${esc(s.motto)}" class="fg-motto" placeholder="Lema, grito de guerra o amenaza"></div>
      <div class="fg-purse"><button type="button" data-action="gold" title="Ajustar la caja" ${own ? "" : "disabled"}>${img("two-coins")}<b>${s.gold}</b><small>${G.cur}</small></button><span>${img("laurel-crown")}<b>${s.xp}</b><small>PX</small></span>${s.debt ? `<em>Deuda: ${s.debt}</em>` : ""}</div></header>
    <nav class="fg-tabs">${tabs.map(([k, l]) => `<button type="button" data-action="fgTab" data-tab="${k}" class="${k === tab ? "on" : ""}${k === "tras" && s.stage ? " alert" : ""}">${esc(l)}</button>`).join("")}</nav><div class="fg-scroll" data-scroll="${tab}">${body}</div>`;
  }
  _onRender(c, o) {
    super._onRender(c, o);
    // Reparto de figuras entre jugadores de una misma banda
    for (const sel of this.element.querySelectorAll("[data-owner]")) sel.addEventListener("change", (e) => { e.stopPropagation(); const m = game.actors.get(sel.dataset.owner), b = this.document; m.update({ ownership: Object.fromEntries(game.users.filter((u) => !u.isGM).map((u) => [u.id, sel.value ? (u.id === sel.value ? 3 : 2) : (b.ownership[u.id] ?? 0)])), [`flags.${ID}.driver`]: sel.value }); });
    for (const li of this.element.querySelectorAll("li[draggable]")) li.addEventListener("dragstart", (e) => { const i = this.document.items.get(li.dataset.itemId); e.dataTransfer.setData("text/plain", JSON.stringify(i.toDragData())); });
  }
}
/** Al soltar un objeto de la bóveda sobre una figura, se comprueba si puede llevarlo. */
export function hookDrops() {
  Hooks.on("dropActorSheetData", (actor, sheet, data) => {
    if (data.type !== "Item" || !data.uuid) return;
    if (data.uuid.startsWith("Compendium.") && actor.type === "caster" && actor.system.game !== "sg" && fromUuidSync(data.uuid)?.type === "power") {
      fromUuid(data.uuid).then((p) => { const q = p.system; if (q.game !== actor.system.game) return warn("Ese hechizo es de otra ambientación."); if (actor.powers.some((x) => x.system.slug === q.slug)) return warn("Ya lo conoce."); return actor.createEmbeddedDocuments("Item", [powerData(q.game, q.slug, { own: actor.system.school })]); });
      return false;
    }
    const i = fromUuidSync(data.uuid), from = i?.parent;
    if (from?.type !== "band" || !actor.isFigure) return;
    if (actor.system.band !== from.id) { warn("No pertenece a esa banda."); return false; }
    C.giveItem(from, i, actor);
    return false;
  });
}

/* ═════════ Contador y objeto ═════════ */
export class LootSheet extends FGSheet {
  static DEFAULT_OPTIONS = { classes: ["fg-loot"], position: { width: 400, height: 470 } };
  html() { const s = this.document.system; return `<header class="fg-head"><button type="button" class="fg-portrait" data-action="portrait"><img src="${esc(this.document.img)}" alt=""></button><div class="fg-id"><input type="text" name="name" value="${esc(this.document.name)}" class="fg-name"></div></header><div class="fg-scroll" data-scroll="l"><div class="fg-fields"><label>Tipo <select name="system.kind">${opt([["tesoro", "Tesoro"], ["central", "Tesoro central"], ["fisico", "Botín físico"], ["datos", "Botín de datos"]], s.kind)}</select></label><label class="chk"><input type="checkbox" name="system.locked" ${s.locked ? "checked" : ""}> Cerrado</label><label>Voluntad para abrirlo <input type="number" name="system.lockTN" value="${s.lockTN}"></label><label class="chk"><input type="checkbox" name="system.stuck" ${s.stuck ? "checked" : ""}> No se puede mover con magia</label></div></div>`; }
}
export class GearSheet extends Paint(ItemSheetV2) {
  static DEFAULT_OPTIONS = { classes: ["fg-sheet", "fg-itemsheet"], position: { width: 460, height: 520 }, window: { resizable: true }, form: { submitOnChange: true, closeOnSubmit: false }, actions: { portrait: function () { const FP = foundry.applications.apps.FilePicker.implementation; new FP({ type: "image", current: this.document.img, callback: (p) => this.document.update({ img: p }) }).render({ force: true }); } } };
  get title() { return this.document.name; }
  html() {
    const i = this.document, s = i.system, g = s.game, G = GAMES[g], P = i.type === "power" ? POWER(g, s.slug) : null;
    const num = (n, l, v) => `<label>${l} <input type="number" name="system.${n}" value="${v}"></label>`;
    return `<header class="fg-head"><button type="button" class="fg-portrait" data-action="portrait"><img src="${esc(i.img)}" alt=""></button><div class="fg-id"><input type="text" name="name" value="${esc(i.name)}" class="fg-name"><p>${i.type === "power" ? esc([schoolName(g, s.school) || G.power, P?.en].filter(Boolean).join(" · ")) : esc(KINDS[s.kind] ?? { trait: "Rasgo", injury: "Lesión", effect: "Efecto" }[i.type] ?? "")}</p></div></header>
    <div class="fg-scroll" data-scroll="i"><textarea name="system.desc" class="fg-notes short">${esc(s.desc)}</textarea><div class="fg-fields">
    ${i.type === "power" ? `${num("cn", G.cn, s.cn)}${num("baseCn", `${G.cn} base`, s.baseCn)}${g === "sg" ? num("strain", "Tensión", s.strain) : ""}<p>${esc(catText(s.cats))}</p>` : ""}
    ${i.type === "gear" ? `${num("slots", "Huecos", s.slots)}${num("buy", `Compra (${G.cur})`, s.buy)}${num("sell", `Venta (${G.cur})`, s.sell)}${s.uses.max ? num("uses.value", `Usos (de ${s.uses.max})`, s.uses.value) : ""}${s.weapon.melee || s.weapon.ranged ? `${num("weapon.dmg", "Daño", s.weapon.dmg ?? 0)}${s.weapon.ranged ? num("weapon.range", "Alcance (″)", s.weapon.range ?? 24) : ""}` : ""}<label class="chk"><input type="checkbox" name="system.broken" ${s.broken ? "checked" : ""}> Inservible</label>${s.weapon.ranged ? `<label class="chk"><input type="checkbox" name="system.jammed" ${s.jammed ? "checked" : ""}> Encasquillada</label><label class="chk"><input type="checkbox" name="system.loaded" ${s.loaded ? "checked" : ""}> Cargada</label>` : ""}` : ""}
    ${i.type === "trait" ? num("value", "Valor", s.value) : ""}${i.type === "effect" ? `<p>${esc(describe(s.mods, s.data))}</p>` : ""}</div></div>`;
  }
}
export { CreatorApp };
