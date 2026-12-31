/** Creador de bandas y tripulaciones paso a paso, con todas las restricciones del manual. */
import { ID, GAMES, CAT, STAT, SCHOOLS, BACKGROUNDS, POWER, SOLDIER, GEAR, icon, esc, sign, penalty, casterData, soldierData, powerData, gearData, officerStats, apprenticeStats, LEADER_BASE, tokenArt } from "./config.mjs";
import { Panel, act, opt } from "./app.mjs";
import { warn, setting, say } from "./ui.mjs";
import { asGM } from "./socket.mjs";
import { statLine, gainSG, hireCost } from "./campaign.mjs";

const COLORS = ["#4fc3f7", "#e5482d", "#f0b429", "#59c36a", "#b07cff", "#ff7eb6", "#d9dee2", "#ff8a1f"];
const rnd = (l) => l[Math.floor(Math.random() * l.length)];
const shuffle = (l) => [...l].sort(() => Math.random() - 0.5);
export class CreatorApp extends Panel {
  static DEFAULT_OPTIONS = {
    id: "fg-creator", classes: ["fg-creator"], window: { title: "Creador de banda", icon: "fa-solid fa-hat-wizard" }, position: { width: 780, height: 820 },
    actions: {
      school: function (e, t) { const w = t.dataset.who; this.p[w].school = t.dataset.k; this.p[w].powers = []; this.p[w].picks = []; this.p[w].low = []; this.render(); },
      power: function (e, t) { this.toggle(t.dataset.who, t.dataset.k); },
      low: function (e, t) { const P = this.p.lider, k = t.dataset.k, i = P.low.indexOf(k); i >= 0 ? P.low.splice(i, 1) : P.low.length < 2 ? P.low.push(k) : warn("Solo dos poderes distintos."); this.render(); },
      pick: function (e, t) { const P = this.p[t.dataset.who], k = t.dataset.k, i = P.picks.indexOf(k), n = BACKGROUNDS[P.school].pick; i >= 0 ? P.picks.splice(i, 1) : P.picks.length < n ? P.picks.push(k) : warn(`Solo ${n}.`); this.render(); },
      gear: function (e, t) { this.addGear(t.dataset.who, t.dataset.k); },
      ungear: function (e, t) { this.p[t.dataset.who].gear.splice(Number(t.dataset.n), 1); this.render(); },
      more: function (e, t) { this.count(t.dataset.k, 1); },
      less: function (e, t) { this.count(t.dataset.k, -1); },
      random: function () { this.surprise(); },
      make: async function () { await this.make(); },
      color: function (e, t) { this.fgs.color = t.dataset.k; this.render(); },
    },
  };
  constructor(o = {}) {
    super(o);
    this.fgs = { game: o.gameKey ?? setting("game"), name: "", leader: "", second: "", color: rnd(COLORS), hasSecond: true };
    this.reset();
  }
  static second(band) { const a = new this({ gameKey: "sg" }); a.only = band; a.fgs.game = "sg"; return a.render({ force: true }); }
  reset() { this.p = { lider: { school: "", powers: [], picks: [], low: [], gear: [] }, segundo: { school: "", powers: [], picks: [], low: [], gear: [] } }; this.troops = {}; }
  get g() { return this.fgs.game; }
  get gameKey() { return this.g; }
  changed(k) { if (k === "game") this.reset(); if (["game", "hasSecond"].includes(k) || k.startsWith("robot-")) this.render(); }
  /* ── reglas ── */
  core(who, k) { return this.g === "sg" ? !!BACKGROUNDS[this.p[who].school]?.core.includes(k) : false; }
  cn(who, k) { const p = POWER(this.g, k), P = this.p[who]; if (this.g !== "sg") return p.cn + penalty(P.school, p.school); const c = this.core(who, k); return p.cn + (who === "lider" ? (c ? 0 : 2) : c ? 2 : 4) - (P.low.includes(k) ? 1 : 0); }
  /** Motivo por el que no se puede añadir un hechizo o poder, o "" si vale. */
  whyNot(who, k) {
    const P = this.p[who], g = this.g, n = P.powers.length;
    if (P.powers.includes(k)) return "";
    if (g === "sg") {
      const max = who === "lider" ? 5 : 4, coreMax = who === "lider" ? 4 : 3, otherMax = 2, c = P.powers.filter((x) => this.core(who, x)).length;
      if (n >= max) return `Ya tiene ${max} poderes`;
      return this.core(who, k) ? (c >= coreMax ? `Máximo ${coreMax} básicos` : "") : n - c >= otherMax ? `Máximo ${otherMax} de fuera del trasfondo` : "";
    }
    const s = POWER(g, k).school, S = SCHOOLS[P.school], by = (x) => P.powers.filter((q) => POWER(g, q).school === x).length;
    if (s === P.school) return by(s) >= 3 ? "Ya hay tres de su escuela" : "";
    if (s === S.op) return "Escuela opuesta: solo podrá aprenderlo más adelante";
    if (S.al.includes(s)) return by(s) >= 1 ? "Uno por escuela alineada" : "";
    const neutral = P.powers.filter((q) => { const x = POWER(g, q).school; return x !== P.school && !S.al.includes(x); }).length;
    return by(s) >= 1 ? "Uno por escuela" : neutral >= 2 ? "Solo dos de escuelas neutrales" : "";
  }
  full(who) { const P = this.p[who], n = P.powers.length, c = P.powers.filter((k) => this.core(who, k)).length; return this.g === "sg" ? (who === "lider" ? n === 5 && c >= 3 : n === 4 && c >= 2) : n === 8; }
  toggle(who, k) { const P = this.p[who], i = P.powers.indexOf(k); if (i >= 0) { P.powers.splice(i, 1); P.low = P.low.filter((x) => x !== k); } else { const w = this.whyNot(who, k); if (w) return warn(w); P.powers.push(k); } this.render(); }
  slots(who) { const G = GAMES[this.g], max = who === "lider" ? G.leaderSlots : G.secondSlots, L = this.p[who].gear; let used = 0, knife = false; for (const k of L) { const x = GEAR(this.g, k); if (["daga", "cuchillo"].includes(k) && !knife && this.g !== "fg1") { knife = true; continue; } used += x.data.slots; } return { max, used }; }
  addGear(who, k) {
    const x = GEAR(this.g, k), L = this.p[who].gear, s = this.slots(who), freeKnife = ["daga", "cuchillo"].includes(k) && !L.includes(k) && this.g !== "fg1";
    if (!freeKnife && s.used + x.data.slots > s.max) return warn("No quedan huecos.");
    if (x.data.body && L.some((y) => GEAR(this.g, y).data.body)) return warn("Solo una armadura.");
    if (this.g === "fg1" && this.g !== "sg" && L.length && this.gold < 5) return warn("No alcanza.");
    L.push(k);
    this.render();
  }
  /** 1.ª edición: gratis un bastón o un arma de mano; cada arma más, 5 CO. */
  gearCost(who) { if (this.g !== "fg1") return 0; const L = this.p[who].gear, freeOne = L.some((k) => ["baston", "armaMano"].includes(k)) ? 1 : 0; return Math.max(0, L.length - freeOne) * 5; }
  get spent() { const G = GAMES[this.g]; return (this.g !== "sg" && this.fgs.hasSecond ? G.secondStart + this.gearCost("segundo") : 0) + this.gearCost("lider") + Object.entries(this.troops).reduce((n, [k, v]) => n + SOLDIER(this.g, k).cost * v, 0); }
  get gold() { return GAMES[this.g].start - this.spent; }
  get nTroops() { return Object.values(this.troops).reduce((a, b) => a + b, 0); }
  get nSpec() { return Object.entries(this.troops).reduce((n, [k, v]) => n + (SOLDIER(this.g, k).spec ? v : 0), 0); }
  count(k, d) {
    const s = SOLDIER(this.g, k), G = GAMES[this.g];
    if (d > 0) { if (this.nTroops >= G.soldiers) return warn(`Máximo ${G.soldiers} soldados.`); if (s.spec && this.nSpec >= G.specialists) return warn(`Máximo ${G.specialists} especialistas.`); if (s.cost > this.gold) return warn("No alcanza."); }
    this.troops[k] = Math.max(0, (this.troops[k] ?? 0) + d);
    this.render();
  }
  stats(who) {
    const P = this.p[who];
    if (this.g === "sg") return P.school ? officerStats(who, P.school, P.picks) : null;
    return who === "lider" ? LEADER_BASE[this.g] : apprenticeStats(this.g, LEADER_BASE[this.g]);
  }
  surprise() {
    const g = this.g, G = GAMES[g];
    this.reset();
    for (const who of g === "sg" ? ["lider", "segundo"] : ["lider"]) {
      const P = this.p[who];
      P.school = rnd(Object.keys(g === "sg" ? BACKGROUNDS : SCHOOLS));
      const all = shuffle(CAT[g].powers.filter((p) => p.school !== "todas").map((p) => p.slug));
      if (g === "sg") { const core = shuffle(BACKGROUNDS[P.school].core), n = who === "lider" ? 4 : 3; P.powers = core.slice(0, n); P.powers.push(all.find((k) => !BACKGROUNDS[P.school].core.includes(k))); P.picks = shuffle(BACKGROUNDS[P.school].from).slice(0, BACKGROUNDS[P.school].pick); if (who === "lider") P.low = P.powers.slice(0, 2); P.gear = who === "lider" ? ["carabina", "armaduraLigera", "armaMano", "cuchillo"] : ["pistola", "armaduraLigera", "armaMano", "cuchillo"]; }
      else { for (const k of all) if (P.powers.length < 8 && !this.whyNot(who, k)) P.powers.push(k); P.gear = ["baston"]; this.p.segundo.gear = ["baston"]; }
    }
    for (let i = 0; i < 60 && this.nTroops < G.soldiers; i++) { const s = rnd(CAT[g].soldiers); if (s.cost <= this.gold && !(s.spec && this.nSpec >= G.specialists)) this.troops[s.slug] = (this.troops[s.slug] ?? 0) + 1; }
    this.render();
  }
  problems() {
    const g = this.g, G = GAMES[g], out = [], P = this.p;
    const check = (who, n) => { if (!P[who].school) out.push(`Elige ${G.school.toLowerCase()} para ${n}.`); else if (!this.full(who)) out.push(`Faltan ${G.powers.toLowerCase()} por elegir para ${n}.`); if (g === "sg" && P[who].school && P[who].picks.length !== BACKGROUNDS[P[who].school].pick) out.push(`Faltan mejoras de característica para ${n}.`); };
    if (!this.only) check("lider", `el ${G.leader.toLowerCase()}`);
    if (g === "sg") check("segundo", "el primer oficial");
    if (g === "sg" && !this.only && P.lider.low.length !== 2) out.push("Elige dos poderes del capitán a los que bajar la activación.");
    if (!this.only && this.gold < 0) out.push("Has gastado de más.");
    return out;
  }
  officer(who, band, name) {
    const g = this.g, P = this.p[who];
    return casterData(g, who, { name, school: g === "sg" ? P.school : this.p.lider.school, stats: this.stats(who), level: g === "sg" ? (who === "lider" ? 15 : 0) : 0, band, powers: (g === "sg" ? P : this.p.lider).powers.map((k) => powerData(g, k, { cn: this.cn(g === "sg" ? who : "lider", k) })), items: P.gear.map((k) => gearData(g, k)) });
  }
  async make() {
    const bad = this.problems(), g = this.g, G = GAMES[g], S = this.fgs;
    if (bad.length) return warn(bad[0]);
    const create = async (data) => (game.user.can("ACTOR_CREATE") ? (await Actor.createDocuments(data)).map((a) => a.id) : asGM("createActors", { data, userId: game.user.id }));
    if (this.only) {
      const [id] = (await create([this.officer("segundo", this.only.id, S.second)])) ?? [], m = game.actors.get(id), lv = Math.max(0, (this.only.leader?.system.level ?? 15) - 20);
      await this.close();
      for (let i = 0; i < lv; i++) await gainSG(this.only, m, true);
      return;
    }
    let folder = null;
    if (game.user.isGM || game.user.can("FOLDER_CREATE")) folder = (await Folder.create({ name: S.name || `${G.band} de ${S.leader || G.leader}`, type: "Actor", color: S.color }).catch(() => null))?.id ?? null;
    const [id] = (await create([{ name: S.name || `${G.band} de ${S.leader || G.leader}`, type: "band", img: tokenArt(g, g === "sg" ? this.p.lider.school : this.p.lider.school), folder, prototypeToken: { actorLink: true }, system: { game: g, gold: this.gold, color: S.color } }])) ?? [];
    if (!id) return warn("No se ha podido crear la banda.");
    const docs = [this.officer("lider", id, S.leader)];
    if (g === "sg" || S.hasSecond) docs.push(this.officer("segundo", id, S.second));
    for (const [k, n] of Object.entries(this.troops)) for (let i = 0; i < n; i++) docs.push(soldierData(g, k, { band: id, name: n > 1 ? `${SOLDIER(g, k).name} ${i + 1}` : "", robot: !!S[`robot-${k}`] }));
    await create(docs.map((d) => ({ ...d, folder })));
    const b = game.actors.get(id);
    await say({ actor: b, title: b.name, sub: `${G.band} lista para la aventura`, img: b.img, tone: "turn", body: `<p>${docs.length} figuras y ${b.system.gold} ${G.cur} en caja.</p>` });
    await this.close();
    b.sheet.render({ force: true });
  }
  /* ── vista ── */
  html() {
    const g = this.g, G = GAMES[g], S = this.fgs, bad = this.problems();
    return `<div class="fg-scroll" data-scroll="creator">
    ${this.only ? `<section><h2>Nuevo primer oficial</h2><p>Para ${esc(this.only.name)}. Sin coste.</p></section>` : `<section class="fg-games">${Object.values(GAMES).map((x) => `<label class="gm-${x.key} ${x.key === g ? "on" : ""}"><input type="radio" name="game" value="${x.key}" ${x.key === g ? "checked" : ""}><b>${esc(x.short)}</b></label>`).join("")}</section>
    <section><h2>La ${G.band.toLowerCase()}</h2><div class="fg-fields"><label>Nombre <input type="text" name="name" value="${esc(S.name)}" placeholder="Los Carroñeros del Deshielo"></label></div><div class="fg-swatches">${COLORS.map((c) => `<button type="button" data-action="color" data-k="${c}" class="${c === S.color ? "on" : ""}" style="background:${c}" title="Color"></button>`).join("")}${act("random", "Sorpréndeme", { ic: "rolling-dices" })}</div></section>
    ${this.officerHtml("lider")}`}
    ${g === "sg" ? this.officerHtml("segundo") : `<section><h2>Aprendiz</h2><label class="chk"><input type="checkbox" name="hasSecond" ${S.hasSecond ? "checked" : ""}> Contratar aprendiz (${G.secondStart} ${G.cur})</label>${S.hasSecond ? `<div class="fg-fields"><label>Nombre <input type="text" name="second" value="${esc(S.second)}" placeholder="Aprendiz"></label></div><p class="fg-stats">${statLine(this.stats("segundo"))}</p><p><small>Conoce los mismos hechizos que su mago, con −2 a las tiradas.</small></p>${this.gearHtml("segundo")}` : ""}</section>`}
    ${this.only ? "" : `<section><h2>Soldados <small>${this.nTroops} de ${G.soldiers}${G.specialists < 90 ? ` · especialistas ${this.nSpec} de ${G.specialists}` : ""}</small></h2><div class="fg-troops">${CAT[g].soldiers.map((s) => `<div class="fg-troop${this.troops[s.slug] ? " on" : ""}"><img src="${icon(s.img)}" alt=""><div><b>${esc(s.name)}${s.spec ? " ★" : ""}</b><small>${statLine(s.stats)}</small><small>${esc(s.gear.map((k) => GEAR(g, k).name).join(", ") || "Animal: sin equipo ni tesoros")}</small>${g === "sg" && this.troops[s.slug] && !s.noSlot ? `<label class="chk"><input type="checkbox" name="robot-${s.slug}" ${S[`robot-${s.slug}`] ? "checked" : ""}> Robots</label>` : ""}</div><i class="fg-price">${s.cost ? `${s.cost} ${G.cur}` : "gratis"}</i><span class="fg-step"><button type="button" data-action="less" data-k="${s.slug}" title="Quitar">−</button><b>${this.troops[s.slug] ?? 0}</b><button type="button" data-action="more" data-k="${s.slug}" title="Añadir">+</button></span></div>`).join("")}</div></section>`}
    </div><footer class="fg-foot">${this.only ? "" : `<b class="fg-gold ${this.gold < 0 ? "bad" : ""}">${this.gold} ${G.cur}</b>`}<span>${esc(bad[0] ?? "Todo listo.")}</span>${act("make", this.only ? "Incorporar" : "Crear", { cls: "go", ic: "checked-shield", off: !!bad.length })}</footer>`;
  }
  gearHtml(who) {
    const g = this.g, P = this.p[who], s = this.slots(who);
    return `<h3>Equipo <small>${s.used} de ${s.max} huecos${g === "fg1" ? " · bastón o arma de mano gratis, el resto a 5 CO" : ""}</small></h3><div class="fg-row wrap">${P.gear.map((k, i) => `<button type="button" class="on" data-action="ungear" data-who="${who}" data-n="${i}" title="Quitar"><img src="${icon(GEAR(g, k).img)}" alt=""><span>${esc(GEAR(g, k).name)} ✕</span></button>`).join("")}</div><div class="fg-row wrap dim">${CAT[g].gear.filter((x) => !x.data.noCaster && !P.gear.includes(x.slug)).map((x) => `<button type="button" data-action="gear" data-who="${who}" data-k="${x.slug}" title="${esc(x.desc)}"><img src="${icon(x.img)}" alt=""><span>${esc(x.name)}</span></button>`).join("")}</div>`;
  }
  officerHtml(who) {
    const g = this.g, G = GAMES[g], P = this.p[who], S = this.fgs, L = g === "sg" ? BACKGROUNDS : SCHOOLS, st = this.stats(who), n = who === "lider" ? "leader" : "second";
    const groups = !P.school ? [] : g === "sg" ? [["Poderes básicos", CAT.sg.powers.filter((p) => this.core(who, p.slug))], ["Fuera del trasfondo", CAT.sg.powers.filter((p) => !this.core(who, p.slug))]] : [[`Su escuela: ${SCHOOLS[P.school].name} (elige 3)`, CAT[g].powers.filter((p) => p.school === P.school)], ...SCHOOLS[P.school].al.map((k) => [`Alineada: ${SCHOOLS[k].name} (elige 1)`, CAT[g].powers.filter((p) => p.school === k)]), ...Object.keys(SCHOOLS).filter((k) => k !== P.school && !SCHOOLS[P.school].al.includes(k) && SCHOOLS[P.school].op !== k).map((k) => [`Neutral: ${SCHOOLS[k].name} (2 en total)`, CAT[g].powers.filter((p) => p.school === k)])];
    return `<section><h2>${who === "lider" ? G.leader : G.second}</h2><div class="fg-fields"><label>Nombre <input type="text" name="${n}" value="${esc(S[n])}" placeholder="${who === "lider" ? G.leader : G.second}"></label></div>
    <h3>${G.school}</h3><div class="fg-cards">${Object.entries(L).map(([k, x]) => `<button type="button" data-action="school" data-who="${who}" data-k="${k}" class="fg-pick ${P.school === k ? "on" : ""}"><img src="${icon(x.img)}" alt=""><b>${esc(x.name)}</b><small>${esc(x.desc)}</small></button>`).join("")}</div>
    ${P.school && g !== "sg" ? `<p class="fg-rel"><b>+2</b> ${SCHOOLS[P.school].al.map((k) => SCHOOLS[k].name).join(", ")} · <b>+6</b> ${SCHOOLS[SCHOOLS[P.school].op].name} · <b>+4</b> las demás</p>` : ""}
    ${P.school && g === "sg" ? `<h3>Características <small>${Object.entries(BACKGROUNDS[P.school].fixed).map(([k, v]) => `${sign(v)} ${STAT[k][1]}`).join(", ")} fijo; elige ${BACKGROUNDS[P.school].pick} más</small></h3><div class="fg-row">${BACKGROUNDS[P.school].from.map((k) => `<button type="button" data-action="pick" data-who="${who}" data-k="${k}" class="${P.picks.includes(k) ? "on" : ""}">+1 ${STAT[k][1]}</button>`).join("")}</div>` : ""}
    ${st ? `<p class="fg-stats">${statLine(st)}</p>` : ""}
    ${P.school ? `<h3>${G.powers} <small>${P.powers.length} de ${g === "sg" ? (who === "lider" ? 5 : 4) : 8}</small></h3>${groups.map(([t, l]) => `<details ${l.some((p) => P.powers.includes(p.slug)) || groups[0][0] === t ? "open" : ""}><summary>${esc(t)}</summary><div class="fg-spells">${l.map((p) => { const on = P.powers.includes(p.slug), w = this.whyNot(who, p.slug); return `<button type="button" data-action="power" data-who="${who}" data-k="${p.slug}" class="${on ? "on" : w ? "off" : ""}" title="${esc(w || p.desc)}"><b>${esc(p.name)}</b><i>${this.cn(who, p.slug)}</i><small>${esc(p.desc)}</small></button>`; }).join("")}</div></details>`).join("")}` : ""}
    ${g === "sg" && who === "lider" && P.powers.length ? `<h3>Baja en 1 la activación de dos poderes</h3><div class="fg-row wrap">${P.powers.map((k) => `<button type="button" data-action="low" data-k="${k}" class="${P.low.includes(k) ? "on" : ""}">${esc(POWER("sg", k).name)} (${this.cn(who, k)})</button>`).join("")}</div>` : ""}
    ${P.school ? this.gearHtml(who) : ""}</section>`;
  }
}
export { ID, opt, hireCost };
