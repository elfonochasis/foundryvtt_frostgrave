/** Punto de entrada: ajustes, modelos, hojas y ganchos. Foundry 13 y 14. */
import { hook as dressHooks } from "./scenery.mjs";
import { ID, GAMES, icon } from "./config.mjs";
import * as D from "./models.mjs";
import { FGActor, FGItem } from "./documents.mjs";
import { FigureSheet, BandSheet, LootSheet, GearSheet, hookDrops } from "./sheets.mjs";
import { CreatorApp } from "./creator.mjs";
import { TableApp } from "./table.mjs";
import { createTable, syncCustom } from "./maps.mjs";
import { WorkshopApp } from "./workshop.mjs";
import { GuideApp } from "./guide.mjs";
import { ChronicleApp, hookChronicle } from "./chronicle.mjs";
import * as B from "./board.mjs";
import * as A from "./actions.mjs";
import * as M from "./match.mjs";
import * as C from "./campaign.mjs";
import { hookChat, hookDice, theme, setting } from "./ui.mjs";
import { hookSocket } from "./socket.mjs";
import { registrarSoporte } from "./soporte.mjs";
import { t as tr } from "./i18n.mjs";

const REPO = "https://github.com/elfonochasis/foundryvtt_frostgrave";
const paint = () => { for (const k of Object.keys(GAMES)) document.body.classList.toggle(`fg-body-${k}`, k === setting("game")); M.draw(); };
const refresh = () => { for (const k of ["fg-table", "fg-workshop", "fg-chronicle"]) foundry.applications.instances.get(k)?.render(); };
/** Lleva las figuras de la escena al diámetro elegido sin moverlas de su centro. */
const sized = (t) => { const w = B.widthOf(t.actor), d = ((t.width - w) * canvas.dimensions.size) / 2; return { width: w, height: w, x: Math.round(t.x + d), y: Math.round(t.y + d) }; };
const resize = () => { if (canvas?.scene && game.users.activeGM?.id === game.user.id) canvas.scene.updateEmbeddedDocuments("Token", canvas.scene.tokens.filter((t) => t.actor?.isFigure).map((t) => ({ _id: t.id, ...sized(t) })), { [ID]: true }); };
// Fuera de cualquier gancho: soporte.mjs registra sus ajustes en su propio «init» y dentro de este llegaría tarde.
registrarSoporte({ id: ID, tipo: "system", titulo: "Frostgrave · Stargrave", repo: REPO });
Hooks.once("init", () => {
  const S = (key, d) => game.settings.register(ID, key, { scope: "world", config: true, ...d });
  S("game", { name: tr("frostgrave.UI.Ambientacion"), hint: tr("frostgrave.UI.CambiaElAspectoDeLaInterfaz"), type: String, choices: Object.fromEntries(Object.values(GAMES).map((g) => [g.key, g.label])), default: "fg2", onChange: paint });
  S("creatures", { name: tr("frostgrave.UI.Criaturas"), hint: tr("frostgrave.UI.AutomaticasElSistemaLasMueveY"), type: String, choices: { auto: tr("frostgrave.UI.Automaticas"), asistido: tr("frostgrave.UI.Asistidas"), manual: tr("frostgrave.UI.Manuales") }, default: "auto" });
  S("encounters", { name: tr("frostgrave.UI.EncuentrosAleatorios"), hint: tr("frostgrave.UI.ReglaOpcionalCriaturasErrantesAlRecoger"), type: Boolean, default: true });
  S("crits", { name: tr("frostgrave.UI.Criticos"), hint: tr("frostgrave.UI.ReglaOpcionalUn20NaturalEn"), type: Boolean, default: true });
  S("wounds", { name: tr("frostgrave.UI.HeridasEnFrostgrave"), hint: tr("frostgrave.UI.ReglaOpcionalCon4DeSalud"), type: Boolean, default: true, onChange: () => { for (const a of game.actors) a.isFigure && a.reset(); } });
  S("blackMarket", { name: tr("frostgrave.UI.MercadoNegroEnFrostgrave"), hint: tr("frostgrave.UI.ReglaOpcionalLaOfertaDeObjetos"), type: Boolean, default: false });
  S("autoEnd", { scope: "client", name: tr("frostgrave.UI.TerminarSolo"), hint: tr("frostgrave.UI.AcabaLaActivacionCuandoNoQuedan"), type: Boolean, default: false });
  S("fastShots", { scope: "client", name: tr("frostgrave.UI.DisparoRapido"), hint: tr("frostgrave.UI.SiSoloHayUnBlancoPosible"), type: Boolean, default: false });
  S("fastAI", { name: tr("frostgrave.UI.CriaturasVeloces"), hint: tr("frostgrave.UI.ReduceLaPausaEntreLasCriaturas"), type: Boolean, default: false });
  S("badges", { scope: "client", name: tr("frostgrave.UI.AnillosEnLasFichas"), hint: tr("frostgrave.UI.ColorDeBandaSaludYEstados"), type: Boolean, default: true, onChange: () => B.refreshBadges() });
  S("base", { name: tr("frostgrave.UI.Peanas"), hint: tr("frostgrave.UI.LosManualesAdmitenPeanasDe25"), type: String, choices: { 32: "32 mm (1,25″)", 28: "28 mm (1,1″)", 25: "25 mm (1″)" }, default: "32", onChange: resize });
  S("squad", { scope: "client", config: false, type: Boolean, default: true, onChange: () => M.draw() });
  S("scenarios", { config: false, type: Array, default: [], onChange: () => { syncCustom(); refresh(); } });
  S("campaigns", { config: false, type: Array, default: [], onChange: refresh });
  S("match", { config: false, type: Object, default: {}, onChange: () => { M.draw(); refresh(); } });

  Object.assign(CONFIG.Actor, { documentClass: FGActor });
  Object.assign(CONFIG.Item, { documentClass: FGItem });
  Object.assign(CONFIG.Actor.dataModels, { caster: D.FigureData, soldier: D.FigureData, creature: D.FigureData, band: D.BandData, loot: D.LootActorData });
  Object.assign(CONFIG.Item.dataModels, { gear: D.GearData, power: D.PowerData, trait: D.TraitData, injury: D.InjuryData, effect: D.EffectData });
  const bars = { bar: ["health"], value: [] };
  CONFIG.Actor.trackableAttributes = { caster: bars, soldier: bars, creature: bars, band: { bar: [], value: ["gold"] }, loot: { bar: [], value: [] } };
  CONFIG.Actor.typeLabels = { caster: tr("frostgrave.UI.MagoAprendizUOficial"), soldier: tr("frostgrave.UI.Soldado"), creature: tr("frostgrave.UI.Criatura"), band: tr("frostgrave.UI.BandaOTripulacion"), loot: tr("frostgrave.UI.ContadorDeTesoroOBotin") };
  CONFIG.Item.typeLabels = { gear: tr("frostgrave.UI.EquipoUObjeto"), power: tr("frostgrave.UI.HechizoOPoder"), trait: tr("frostgrave.UI.Rasgo"), injury: tr("frostgrave.UI.LesionPermanente"), effect: tr("frostgrave.UI.Efecto") };
  const { Actors, Items } = foundry.documents.collections;
  if (game.release.generation < 14) { const { ActorSheet, ItemSheet } = foundry.appv1.sheets; Actors.unregisterSheet("core", ActorSheet); Items.unregisterSheet("core", ItemSheet); } // v13: solo ella registra hojas propias del núcleo
  Actors.registerSheet(ID, FigureSheet, { types: ["caster", "soldier", "creature"], makeDefault: true, label: tr("frostgrave.UI.Figura") });
  Actors.registerSheet(ID, BandSheet, { types: ["band"], makeDefault: true, label: tr("frostgrave.UI.Banda") });
  Actors.registerSheet(ID, LootSheet, { types: ["loot"], makeDefault: true, label: tr("frostgrave.UI.Contador") });
  Items.registerSheet(ID, GearSheet, { makeDefault: true, label: tr("frostgrave.UI.Objeto") });

  const font = (n, f, w = "400") => (CONFIG.fontDefinitions[n] ??= { editor: true, fonts: [] }).fonts.push({ urls: [`systems/${ID}/fonts/${f}.woff2`], weight: w });
  font("IM Fell English SC", "im-fell-english-sc-400"); font("Alegreya", "alegreya-400"); font("Alegreya", "alegreya-700", "700"); font("Aldrich", "aldrich-400");
  font(tr("frostgrave.UI.ArchivoNarrow"), "archivo-narrow-400"); font(tr("frostgrave.UI.ArchivoNarrow"), "archivo-narrow-700", "700"); font(tr("frostgrave.UI.BarlowCondensed"), "barlow-condensed-400"); font(tr("frostgrave.UI.BarlowCondensed"), "barlow-condensed-700", "700");

  const key = (k, name, code, run, shift = true) => game.keybindings.register(ID, k, { name, editable: [{ key: code, modifiers: shift ? ["Shift"] : [] }], onDown: () => { run(); return true; } });
  const doIt = (k) => () => { if (M.selected()) M.action(k, {}); };
  key("mover", tr("frostgrave.UI.MoverLaFiguraElegida"), "KeyM", doIt("move")); key("combatir", "Combatir", "KeyF", doIt("fight")); key("disparar", "Disparar", "KeyD", doIt("shoot")); key("lanzar", tr("frostgrave.UI.LanzarHechizoOActivarPoder"), "KeyH", doIt("power"));
  key("recoger", tr("frostgrave.UI.RecogerODesbloquear"), "KeyR", doIt("loot")); key("activar", tr("frostgrave.UI.ActivarOAcabarLaActivacion"), "KeyE", () => { const t = M.selected(); if (t) M.action(t.id === M.get().current ? "finish" : "activate", {}); });
  key("mesa", tr("frostgrave.UI.MesaDeGuerraDirector"), "KeyG", () => game.user.isGM && TableApp.open()); key("taller", tr("frostgrave.UI.TallerDeMapasYEscenariosDirector"), "KeyT", () => game.user.isGM && WorkshopApp.open()); key("campana", tr("frostgrave.UI.Campana"), "KeyP", () => ChronicleApp.open()); key("ordenes", tr("frostgrave.UI.CumplirLasOrdenes"), "KeyO", () => M.action("orders", {})); key("creador", tr("frostgrave.UI.CreadorDeBanda"), "KeyC", () => new CreatorApp().render({ force: true }));
  hookChat();
  hookDice();
  hookDrops();
  hookChronicle();
  game.frostgrave = { CreatorApp, TableApp, WorkshopApp, ChronicleApp, GuideApp, createTable, M, B, A, C };
});
Hooks.once("ready", () => {
  hookSocket();
  syncCustom();
  M.hookHud();
  paint();
  if (game.user.isGM && !game.actors.some((a) => a.type === "band")) { CreatorHint(); }
});
const CreatorHint = () => ui.notifications.info(tr("frostgrave.UI.CreaUnaBandaConMayusC"));

/* ───────── Fichas ───────── */
Hooks.on("preCreateToken", (t) => { if (!t.actor || !(t.actor.isFigure || t.actor.type === "loot") || t.parent?.grid?.units !== "in") return; const w = B.widthOf(t.actor), d = ((t.width - w) * t.parent.grid.size) / 2; t.updateSource({ width: w, height: w, x: Math.round(t.x + d), y: Math.round(t.y + d) }); });
Hooks.on("drawToken", (t) => B.badge(t));
dressHooks();
Hooks.on("canvasReady", () => { if (game.users.activeGM?.isSelf) B.upgradePieces(); });
Hooks.on("refreshToken", (t, f) => { if (f?.refreshSize && t._fg) B.badge(t); });
for (const h of ["updateActor", "createItem", "updateItem", "deleteItem"]) Hooks.on(h, (d) => {
  if (canvas?.ready) B.refreshBadges();
  const a = d.documentName === "Item" ? d.actor : d, b = a?.type === "band" ? a : a?.band;
  if (a && b?.sheet?.rendered && b !== a) b.sheet.render();
  if (a?.type === "band") for (const m of a.members) if (m.sheet?.rendered) m.sheet.render();
});
for (const h of ["createActor", "deleteActor"]) Hooks.on(h, (a) => { for (const w of foundry.applications.instances.values()) if (w instanceof BandSheet && (a.system?.band === w.document.id)) w.render(); foundry.applications.instances.get("fg-table")?.render(); });
/** Durante la partida, arrastrar una ficha es declarar una acción de movimiento: se mide y se cobra. */
Hooks.on("preUpdateToken", (t, c, o) => {
  if ((!("x" in c) && !("y" in c)) || o?.[ID] || !M.on() || t.parent !== canvas.scene || !t.actor?.isFigure) return;
  if (game.user.isGM && (!t.actor.side || M.get().current !== t.id)) return; // el director recoloca a mano
  const k = B.ppi(), to = { x: ((c.x ?? t.x) + t.object.w / 2) / k, y: ((c.y ?? t.y) + t.object.h / 2) / k };
  setTimeout(() => A.moveAction(t, { to }).then(() => M.autoFinish(t)), 0);
  return false;
});
/** Quien recibe la propiedad de una banda recibe también a sus miembros. */
Hooks.on("updateActor", async (a, c, o, uid) => {
  if (a.type !== "band" || !c.ownership || uid !== game.user.id) return;
  for (const m of a.members) await m.update({ ownership: foundry.utils.deepClone(a.ownership) });
});
/** Borrar una banda ofrece llevarse a sus miembros. */
Hooks.on("preDeleteActor", (a) => {
  if (a.type !== "band" || a._fgSure || !game.user.isGM) return;
  const n = a.members.length;
  if (!n) return;
  (async () => { const { ask } = await import("./ui.mjs"); const r = await ask(tr("frostgrave.UI.BorrarBanda"), `<p>${tr("frostgrave.UI.NFigurasPertenecenAEstaBanda", { n })}</p>`, { g: a.system.game, buttons: [["todo", tr("frostgrave.UI.BorrarTodo")], ["solo", tr("frostgrave.UI.SoloLaBanda")], ["no", "Cancelar"]] }); if (!r || r.action === "no") return; const m = a.members.map((x) => x.id); a._fgSure = true; if (r.action === "todo") await Actor.deleteDocuments(m); await a.delete(); })();
  return false;
});
/* ───────── Barra lateral y controles ───────── */
Hooks.on("getSceneControlButtons", (c) => {
  const t = c.tokens?.tools;
  if (!t) return;
  let i = Object.keys(t).length;
  const add = (name, title, ic, fn, vis = true) => { if (vis) t[name] = { name, title, icon: ic, order: i++, button: true, visible: true, onChange: () => fn() }; };
  add("fgTable", "Mesa de guerra (Mayús + G)", "fa-solid fa-dice-d20", () => TableApp.open(), game.user.isGM);
  add("fgWorkshop", "Taller de mapas y escenarios (Mayús + T)", "fa-solid fa-compass-drafting", () => WorkshopApp.open(), game.user.isGM);
  add("fgCampaign", "Campaña (Mayús + P)", "fa-solid fa-map-location-dot", () => ChronicleApp.open());
  add("fgCreator", "Creador de banda (Mayús + C)", "fa-solid fa-hat-wizard", () => new CreatorApp().render({ force: true }));
});
Hooks.on("renderActorDirectory", (app, html) => {
  const el = html instanceof HTMLElement ? html : html[0];
  if (el.querySelector(".fg-side")) return;
  const d = document.createElement("div");
  d.className = `fg-side ${theme()}`;
  d.innerHTML = `<button type="button" data-k="c"><img src="${icon("three-friends")}" alt="">${tr("frostgrave.UI.CrearBanda")}</button>${game.user.isGM ? `<button type="button" data-k="t"><img src="${icon("treasure-map")}" alt="">${tr("frostgrave.UI.MesaDeGuerra")}</button>` : ""}<button type="button" data-k="p"><img src="${icon("open-book")}" alt="">${tr("frostgrave.UI.Campana")}</button><button type="button" data-k="g"><img src="${icon("scroll-unfurled")}" alt="">${tr("frostgrave.UI.Guia")}</button>`;
  d.addEventListener("click", (e) => { const k = e.target.closest("button")?.dataset.k; if (k === "c") new CreatorApp().render({ force: true }); if (k === "t") TableApp.open(); if (k === "p") ChronicleApp.open(); if (k === "g") GuideApp.open(); });
  el.querySelector(".directory-header")?.append(d);
});
