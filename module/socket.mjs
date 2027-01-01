/** Los cambios sobre documentos ajenos los aplica el director conectado; también sirve para preguntar a otro jugador. */
import { ID } from "./config.mjs";
import { t as tr } from "./i18n.mjs";
const wait = new Map();
const own = (o) => Object.fromEntries(Object.entries(foundry.utils.flattenObject(o)).filter(([k]) => k.startsWith("system.") || k === "name"));
const GM = {
  actor: async ({ uuid, data }) => { const a = await fromUuid(uuid); if (a?.documentName === "Actor") await a.update(own(data)); },
  item: async ({ uuid, data }) => { const i = await fromUuid(uuid); if (i?.documentName === "Item") await i.update(own(data)); },
  addItems: async ({ uuid, items }) => { const a = await fromUuid(uuid); return a?.documentName === "Actor" ? (await a.createEmbeddedDocuments("Item", items)).map((i) => i.uuid) : null; },
  delItems: async ({ uuid, ids }) => { const a = await fromUuid(uuid), ok = ids.filter((i) => a?.items?.has(i)); if (ok.length) await a.deleteEmbeddedDocuments("Item", ok); },
  token: async ({ uuid, data, opts }) => { const t = await fromUuid(uuid); if (t?.documentName !== "Token") return; const { x, y, elevation, hidden } = data; await t.update(Object.fromEntries(Object.entries({ x, y, elevation, hidden }).filter(([, v]) => v !== undefined)), { [ID]: true, ...opts }); },
  delToken: async ({ uuid }) => { const t = await fromUuid(uuid); if (t?.documentName === "Token") await t.delete(); },
  spawn: async ({ sceneId, type, data }) => ([tr("frostgrave.UI.Token"), tr("frostgrave.UI.Drawing")].includes(type) ? (await game.scenes.get(sceneId)?.createEmbeddedDocuments(type, data))?.map((d) => d.uuid) : null),
  delDrawing: async ({ uuid }) => { const t = await fromUuid(uuid); if (t?.documentName === "Drawing" && t.flags?.[ID]) await t.delete(); },
  message: async ({ id, content }) => { const m = game.messages.get(id); if (m?.flags?.[ID]) await m.update({ content }); },
  match: async ({ data }) => { const { setMatch } = await import("./match.mjs"); await setMatch(data); },
  call: async ({ fn, args }) => { const m = await import("./match.mjs"); return m.REMOTE[fn]?.(...args); },
  createActors: async ({ data, userId }) => { const u = game.users.get(userId); const r = await Actor.createDocuments(data.map((d) => ({ ...d, ownership: { default: 0, [userId]: 3 } }))); return u ? r.map((a) => a.id) : null; },
  delActor: async ({ id }) => { const a = game.actors.get(id); if (a?.isFigure) await a.delete(); },
};
/** Preguntas que contesta el dueño de una figura: {fn: (args) => valor}. */
export const ANSWER = {};
export function hookSocket() {
  game.socket.on(`system.${ID}`, async (m) => {
    if (m.fx) { const { flash } = await import("./board.mjs"); if (canvas.ready) flash(m.fx.shape, m.fx.color, m.fx.ms, false); return; }
    if (m.reply) { if (m.to === game.user.id) { wait.get(m.reply)?.(m.result); wait.delete(m.reply); } return; }
    let result = null;
    if (m.ask) { if (m.target !== game.user.id) return; try { result = await ANSWER[m.ask]?.(...m.args); } catch (e) { console.error(e); } }
    else { if (game.users.activeGM?.id !== game.user.id) return; try { result = await GM[m.action]?.(m.payload); } catch (e) { console.error("Frostgrave |", e); } }
    game.socket.emit(`system.${ID}`, { reply: m.id, to: m.from, result: result ?? null });
  });
}
const send = (msg, ms) => new Promise((res) => { const id = foundry.utils.randomID(); wait.set(id, res); setTimeout(() => { if (wait.delete(id)) res(null); }, ms); game.socket.emit(`system.${ID}`, { id, from: game.user.id, ...msg }); });
export async function asGM(action, payload) {
  if (game.user.isGM) return GM[action](payload);
  if (!game.users.activeGM) { ui.notifications.warn(tr("frostgrave.UI.HaceFaltaUnDirectorConectadoPara")); return null; }
  return send({ action, payload }, 15000);
}
/** Pregunta al jugador que lleva la figura; si no está, decide este cliente. */
export async function askOwner(actor, fn, ...args) {
  const src = actor.side ? game.actors.get(actor.side) ?? actor : actor;
  const u = game.users.find((x) => x.active && !x.isGM && src.testUserPermission(x, "OWNER"));
  if (!u || u.id === game.user.id) return ANSWER[fn](...args);
  return send({ ask: fn, target: u.id, args }, 60000);
}
export const up = (d, data) => (d.isOwner ? d.update(data) : asGM(d.documentName === "Item" ? "item" : "actor", { uuid: d.uuid, data }));
export const addItems = (a, items) => (a.isOwner ? a.createEmbeddedDocuments("Item", items) : asGM("addItems", { uuid: a.uuid, items }));
export const delItems = (a, ids) => (a.isOwner ? a.deleteEmbeddedDocuments("Item", ids.filter((i) => a.items.has(i))) : asGM("delItems", { uuid: a.uuid, ids }));
export const upToken = (t, data, opts = {}) => (t.isOwner ? t.update(data, { [ID]: true, ...opts }) : asGM("token", { uuid: t.uuid, data, opts }));
export const spawn = (type, data) => asGM("spawn", { sceneId: canvas.scene.id, type, data });
export const delToken = (t) => (t.isOwner && game.user.isGM ? t.delete() : asGM("delToken", { uuid: t.uuid }));
export const delDrawing = (d) => (game.user.isGM ? d.delete() : asGM("delDrawing", { uuid: d.uuid }));
