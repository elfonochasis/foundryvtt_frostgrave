import { t, registraDatos } from "./i18n.mjs";
/** Datos de campaña sin dependencias de Foundry: campaña → aventuras → misiones encadenadas. */
export const OUTCOMES = { victoria: "Victoria", tablas: "Sin vencedor", derrota: "Derrota" };
export const CONDS = { siempre: "Acabe como acabe", victoria: "Solo tras una victoria", derrota: "Solo tras una derrota" };
let n = 0;
export const uid = (p) => `${p}${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const newMission = (arc, o = {}) => ({ id: uid("m"), arc, name: t("frostgrave.UI.MisionNueva"), scenario: "", brief: "", secret: false, after: [], cond: "siempre", reward: { gold: 0, xp: 0, text: "", who: "todas" }, status: "", result: null, ...o });
export const newArc = (name = t("frostgrave.UI.AventuraNueva")) => ({ id: uid("a"), name, text: "" });
export function newCampaign(game, name = t("frostgrave.UI.CampanaNueva")) { const a = newArc(t("frostgrave.UI.PrimeraAventura")); return { id: uid("c"), name, game, text: "", bands: [], arcs: [a], missions: [newMission(a.id, { name: t("frostgrave.UI.PrimeraMision") })] }; }
export const byId = (c, id) => c.missions.find((m) => m.id === id) ?? null;
/** Una misión se abre cuando ha acabado, con el resultado pedido, alguna de las que la preceden. */
export const unlocked = (c, m) => !m.after.length || m.after.some((id) => { const p = byId(c, id); return p?.status === "hecha" && (m.cond === "siempre" || p.result?.outcome === m.cond); });
/** Ya no puede abrirse: todas las anteriores han acabado con otro resultado. */
export const closed = (c, m) => m.after.length > 0 && m.status !== "hecha" && !unlocked(c, m) && m.after.every((id) => { const p = byId(c, id); return !p || p.status === "hecha" || closed(c, p); });
export const stateOf = (c, m) => (m.status === "hecha" ? "hecha" : closed(c, m) ? "cerrada" : unlocked(c, m) ? "abierta" : "bloqueada");
/** ¿Crearía un bucle poner a `before` antes que `id`? */
export function loops(c, id, before) { const seen = new Set(), go = (x) => x === id || (!seen.has(x) && (seen.add(x), (byId(c, x)?.after ?? []).some(go))); return go(before); }
/** Columnas del mapa de una aventura: cada misión va detrás de las que la preceden. */
export function columns(c, arc) {
  const l = c.missions.filter((m) => m.arc === arc), memo = {}, depth = (m) => (memo[m.id] ??= 1 + Math.max(0, ...m.after.map((i) => l.find((x) => x.id === i)).filter(Boolean).map(depth))), out = [];
  for (const m of l) (out[depth(m) - 1] ??= []).push(m);
  return out;
}
export function dropMission(c, id) { c.missions = c.missions.filter((m) => m.id !== id).map((m) => ({ ...m, after: m.after.filter((x) => x !== id) })); return c; }
/** Valida una campaña importada. */
export function cleanCampaign(o, games) {
  if (!o || !games.includes(o.game) || !Array.isArray(o.missions)) return null;
  const s = (v, k = 4000) => String(v ?? "").slice(0, k), num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0), arcs = (Array.isArray(o.arcs) ? o.arcs : []).filter((a) => a?.id).map((a) => ({ id: s(a.id, 40), name: s(a.name, 120) || t("frostgrave.UI.Aventura"), text: s(a.text) }));
  if (!arcs.length) arcs.push(newArc());
  const c = { id: uid("c"), name: s(o.name, 120) || t("frostgrave.UI.Campana"), game: o.game, text: s(o.text), bands: [], arcs, missions: o.missions.filter((m) => m?.id).map((m) => newMission(arcs.some((a) => a.id === m.arc) ? m.arc : arcs[0].id, { id: s(m.id, 40), name: s(m.name, 120) || t("frostgrave.UI.Mision"), scenario: s(m.scenario, 60), brief: s(m.brief), secret: !!m.secret, after: (Array.isArray(m.after) ? m.after : []).map((x) => s(x, 40)), cond: m.cond in CONDS ? m.cond : "siempre", reward: { gold: num(m.reward?.gold), xp: num(m.reward?.xp), text: s(m.reward?.text, 500), who: m.reward?.who === "ganadora" ? "ganadora" : "todas" } })) };
  for (const m of c.missions) { const want = m.after; m.after = []; for (const x of want) if (byId(c, x) && !loops(c, m.id, x)) m.after.push(x); }
  return c;
}

registraDatos({ OUTCOMES, CONDS });
