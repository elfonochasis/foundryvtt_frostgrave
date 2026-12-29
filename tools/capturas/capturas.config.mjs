// Qué capturas hace tools/capturas/capturar.mjs para el README (una pasada por juego).
// Los compendios se generan desde código (tools/build_packs.mjs): se leen con fuentesDeScript.
const captura = ({ juego, banda, lider, escuela, base, poderes, soldados }) => async ({ crear, pintar, fuentesDeScript }) => {
  const P = fuentesDeScript("tools/build_packs.mjs");
  const poder = slug => P.poderes.find(d => d.type === "power" && d.system.slug === slug && (d.system.game === juego || (juego !== "sg" && d.system.game !== "sg")));
  const grupo = await crear("Actor", { name: banda, type: "band", system: { game: juego } });
  const mago = await crear("Actor", { name: lider, type: "caster", system: { game: juego, school: escuela, level: 4, band: grupo.id, role: "leader", base }, items: poderes.map(poder).filter(Boolean) });
  const tropa = [];
  for (const n of soldados) tropa.push(await crear("Actor", { ...P.soldados.find(d => d.type === "soldier" && d.name === n && d.system.game === juego) ?? P.soldados.find(d => d.name === n), system: { ...(P.soldados.find(d => d.name === n)?.system ?? {}), band: grupo.id } }));
  return [
    { nombre: `figura-${juego}`, html: (await pintar(mago)) + (await pintar(tropa[0])) },
    { nombre: `banda-${juego}`, html: await pintar(grupo) }
  ];
};
export default {
  carpeta: "docs/capturas",
  formato: "webp",
  pasadas: [
    { id: "fg2", ajustes: { game: "fg2" }, capturas: captura({ juego: "fg2", banda: "Banda del Ojo Helado", lider: "Ysolde, elementalista", escuela: "elementalista",
      base: { move: 6, fight: 2, shoot: 0, armour: 10, will: 4, health: 14 }, poderes: ["bolaFuego", "muroElemental", "escudoElemental", "rayoElemental", "explosionElemental"],
      soldados: ["Hombre de armas", "Rastreador", "Abrecajas"] }) },
    { id: "sg", ajustes: { game: "sg" }, capturas: captura({ juego: "sg", banda: "Tripulación de la Nova", lider: "Capitana Nova", escuela: "ciborg",
      base: { move: 6, fight: 2, shoot: 2, armour: 10, will: 4, health: 16 }, poderes: ["camuflaje", "controlRobot", "rompeDatos", "escudoEnergia"],
      soldados: ["Abrecajas", "Rastreador"] }) }
  ]
};
