import { registraDatos } from "../i18n.mjs";
/** Datos de Stargrave. Los resúmenes son propios; el texto completo está en el manual. */

/* ───────── Equipo general ───────── */
export const GEAR = [
  ["cuchillo", "Cuchillo", "arma", "bowie-knife", { melee: true, dmg: -1, slots: 1 }, "-1 al daño. El primero no ocupa hueco."],
  ["armaMano", "Arma de mano", "arma", "energy-sword", { melee: true, dmg: 0, slots: 1 }, "Hojas energizadas, electrobastones, martillos de choque… Sin modificador."],
  ["pistola", "Pistola", "arma", "ray-gun", { ranged: true, dmg: 0, range: 10, slots: 1, firearm: true, small: true }, "Alcance 10″."],
  ["carabina", "Carabina", "arma", "rifle", { ranged: true, dmg: 0, range: 24, slots: 2, firearm: true, small: true }, "Alcance 24″."],
  ["escopeta", "Escopeta", "arma", "sawed-off-shotgun", { ranged: true, dmg: 1, range: 12, slots: 2, firearm: true, small: true }, "+1 al daño, alcance 12″. Quien lleve carabina puede cambiarla por esta."],
  ["fuegoRapido", "Arma de fuego rápido", "arma", "minigun", { ranged: true, dmg: 0, range: 24, slots: 3, firearm: true, rapid: true, heavy: true }, "Alcance 24″. Dos ataques a blancos a 2″ entre sí o uno con +2 al daño; con dos acciones, dos ataques con +2. -1 Movimiento sin armadura pesada o de combate."],
  ["granadaFrag", "Granadas de fragmentación", "arma", "grenade", { ranged: true, range: 6, slots: 1, grenade: "frag" }, "Tirada de Disparo (NO 12) contra un punto a 6″. Ataque de +3 a toda figura a 1,5″."],
  ["granadaHumo", "Granadas de humo", "arma", "smoke-bomb", { ranged: true, range: 6, slots: 1, grenade: "humo" }, "Nube de 4″ de diámetro que corta la visión. Al final de cada turno posterior se disipa con 1-5."],
  ["lanzagranadas", "Lanzagranadas", "arma", "bolter-gun", { ranged: true, range: 16, slots: 3, grenade: "ambas", launcher: true, firearm: true }, "Ambos tipos de granada a 16″, con -1 a la tirada."],
  ["lanzallamas", "Lanzallamas", "arma", "flamethrower", { ranged: true, dmg: 2, range: 8, slots: 2, flame: true, heavy: true, firearm: true }, "Plantilla, +2 al daño. Anula la armadura ligera (-1) y pesada (-2). Solo vale la cobertura sólida. -1 Movimiento sin armadura pesada o de combate."],
  ["armaduraLigera", "Armadura ligera", "armadura", "kevlar-vest", { slots: 1, mods: { armour: 1 }, body: "ligera" }, "+1 Armadura."],
  ["armaduraPesada", "Armadura pesada", "armadura", "armor-vest", { slots: 1, mods: { armour: 2, move: -1 }, body: "pesada" }, "+2 Armadura, -1 Movimiento."],
  ["armaduraCombate", "Armadura de combate", "armadura", "abdominal-armor", { slots: 2, mods: { armour: 4 }, body: "combate", upkeep: 50, integrated: ["armaMano", "pistola"], mask: true }, "+4 Armadura. Incluye arma de mano, pistola y máscara. 50 cr de mantenimiento antes de cada partida."],
  ["deck", "Deck", "equipo", "circuitry", { slots: 1, unlock: { datos: 6 } }, "+6 para desbloquear botín de datos."],
  ["mascara", "Máscara con filtro", "equipo", "gas-mask", { slots: 1, mask: true }, "Inmune a gases y falta de oxígeno."],
  ["botiquin", "Botiquín", "equipo", "first-aid-kit", { slots: 1, auto: { medkit: true, r: 2 } }, "Acción (puede sustituir al movimiento): cura toxinas, aturdimiento y el estado herido de una figura a 2″. No sirve con robots."],
  ["ganzuas", "Ganzúas", "equipo", "lockpicks", { slots: 1, unlock: { fisico: 6 } }, "+6 para desbloquear botín físico."],
];

/* ───────── Soldados ───────── */
const G = ["granadaFrag", "granadaHumo"];
export const SOLDIERS = [
  ["recluta", "Recluta", [6, 2, 2, 10, 0, 12], 0, ["pistola", "armaduraLigera", "cuchillo"], "space-suit"],
  ["corredor", "Corredor", [7, 2, 1, 9, 1, 12], 0, ["pistola", "cuchillo"], "run"],
  ["hacker", "Hacker", [6, 1, 1, 10, 1, 12], 20, ["pistola", "deck", "armaduraLigera", "cuchillo"], "circuitry"],
  ["reventador", "Reventador", [6, 1, 1, 10, 1, 12], 20, ["pistola", "ganzuas", "armaduraLigera", "cuchillo"], "lockpicks"],
  ["perroGuardian", "Perro guardián", [8, 1, 0, 8, -2, 10], 10, [], "sniffing-dog", { traits: ["animal"], noSlot: true }],
  ["centinela", "Centinela", [5, 3, 2, 11, 0, 14], 50, ["carabina", "armaduraPesada", "armaMano"], "guards"],
  ["soldado", "Soldado", [5, 2, 3, 11, 0, 14], 50, ["carabina", "armaduraPesada", "cuchillo"], "rifle"],
  ["medico", "Médico", [7, 2, 2, 10, 3, 14], 100, ["pistola", "armaduraLigera", "botiquin"], "first-aid-kit"],
  ["descifrador", "Descifrador", [6, 3, 2, 10, 2, 14], 75, ["carabina", "deck", "armaduraLigera", "cuchillo"], "cyber-eye", { spec: true }],
  ["cajafuertes", "Abrecajas", [6, 3, 2, 10, 2, 14], 75, ["carabina", "ganzuas", "armaduraLigera", "cuchillo"], "strongbox", { spec: true }],
  ["comando", "Comando", [5, 3, 3, 11, 1, 14], 75, ["carabina", ...G, "armaduraPesada", "armaMano"], "grenade", { spec: true }],
  ["explorador", "Explorador", [7, 3, 3, 10, 2, 14], 100, ["carabina", ...G, "armaduraLigera", "armaMano"], "binoculars", { spec: true }],
  ["francotirador", "Francotirador", [6, 3, 4, 10, 3, 14], 100, ["carabina", "armaduraLigera", "armaMano"], "targeting", { spec: true }],
  ["granadero", "Granadero", [5, 3, 3, 11, 2, 14], 100, ["lanzagranadas", "pistola", "armaduraPesada", "cuchillo"], "bolter-gun", { spec: true }],
  ["incinerador", "Incinerador", [5, 3, 2, 11, 1, 14], 100, ["lanzallamas", "pistola", "armaduraPesada", "cuchillo"], "flamethrower", { spec: true }],
  ["artillero", "Artillero", [5, 3, 3, 11, 1, 14], 100, ["fuegoRapido", "pistola", "armaduraPesada", "cuchillo"], "minigun", { spec: true }],
  ["blindado", "Soldado acorazado", [6, 4, 4, 13, 3, 14], 150, ["carabina", "armaduraCombate"], "abdominal-armor", { spec: true }],
];

/* ───────── Trasfondos ───────── fixed: fijos · pick: cuántos a elegir de from (puede repetir con twice) */
export const BACKGROUNDS = {
  biomorfo: { name: "Biomorfo", en: "Biomorph", img: "dna1", fixed: { health: 1 }, pick: 2, from: ["move", "fight", "shoot"], core: ["adrenalina", "placas", "camuflaje", "lanzamiento", "regenerar", "reestructurar", "garrasToxicas", "secrecion"], desc: "Cuerpo alterado genéticamente, capaz de reconfigurarse. Casi todos huyen de quien los creó." },
  ciborg: { name: "Cíborg", en: "Cyborg", img: "cyborg-face", fixed: { health: 1 }, pick: 2, from: ["move", "fight", "shoot"], core: ["camuflaje", "controlRobot", "rompeDatos", "escudoEnergia", "sobrecarga", "pasoRapido", "fijarBlanco", "mejoraTemporal"], desc: "Hombre y máquina. Mercenarios que pagan caro mantener su cuerpo en marcha." },
  mistico: { name: "Místico", en: "Mystic", img: "meditation", fixed: { will: 2, health: 1 }, pick: 1, from: ["move", "fight", "shoot"], core: ["controlAnimal", "energiaOscura", "sanar", "sanguijuela", "trance", "titiritero", "sugestion", "hojaVacio"], desc: "Cultista, monje o caballero con poderes que se salen de la física." },
  robotica: { name: "Experto en robótica", en: "Robotics Expert", img: "robot-helmet", fixed: { will: 1 }, pick: 2, from: ["move", "fight", "shoot", "health"], core: ["controlRobot", "crearRobot", "dron", "pulsoEM", "fuegoRemoto", "guiaRemota", "repararRobot", "recablear"], desc: "Entiende a los robots mejor que a las personas." },
  rufian: { name: "Rufián", en: "Rogue", img: "card-ace-spades", fixed: { will: 1, health: 1 }, pick: 2, from: ["move", "fight", "shoot"], core: ["cebo", "soborno", "cancelar", "armaOculta", "saltoDatos", "fortuna", "regatear", "pasoRapido"], desc: "Contrabandistas, tahúres y comerciantes turbios. Su única ley es que no los pillen." },
  psionico: { name: "Psiónico", en: "Psionicist", img: "psychic-waves", fixed: { will: 2, health: 1 }, pick: 1, from: ["move", "fight", "shoot"], core: ["romperCerradura", "destruirArma", "elevar", "fuegoPsionico", "escudoPsiquico", "atraer", "sugestion", "muroFuerza"], desc: "Afecta a la realidad solo con la mente. Los piratas los reclutan a la fuerza." },
  tekker: { name: "Tekker", en: "Tekker", img: "tinker", fixed: { will: 2 }, pick: 2, from: ["move", "fight", "shoot", "health"], core: ["antigravedad", "saltoDatos", "rompeDatos", "brincoDatos", "dron", "pulsoEM", "muroHolo", "transporte"], desc: "Repara y exprime la tecnología que casi nadie recuerda." },
  veterano: { name: "Veterano", en: "Veteran", img: "medal-skull", fixed: { fight: 1, health: 1 }, pick: 1, from: ["move", "fight", "shoot"], core: ["armeria", "ordenar", "fuegoCoordinado", "escudoEnergia", "fortuna", "sobrecarga", "fuegoRemoto", "designar"], desc: "Superviviente de la Última Guerra. Siempre con las mejores armas y armadura." },
};

/* ───────── Poderes ───────── [clave, nombre, inglés, activación, tensión, categorías, resumen, automatismo, interfiere la armadura] */
const P = [
  ["adrenalina", "Subidón de adrenalina", "Adrenaline Surge", 12, 2, "P", "Gana una acción adicional en esta activación y otra en la siguiente.", { extra: true }],
  ["antigravedad", "Proyección antigravitatoria", "Antigravity Projection", 10, 0, "L", "El blanco levita el resto de la partida: sin penalización por trepar o terreno difícil.", { eff: { trait: "levita" } }],
  ["placas", "Placas de armadura", "Armour Plates", 10, 2, "PB", "+2 a Armadura. Incompatible con armadura de combate. Antes de la partida, empieza con -2 de Salud.", { eff: { mods: { armour: 2 } }, who: "self" }],
  ["armeria", "Armería", "Armoury", 10, 0, "B", "Una armadura de combate sin pagar mantenimiento, o una pistola, carabina o escopeta normal con +1 al daño durante la partida.", { note: true }],
  ["cebo", "Dar el cambiazo", "Bait and Switch", 12, 2, "L", "Un soldado con botín tira Voluntad (NO 14). Si falla, lo suelta y mueves el contador hasta 4″.", { resist: 14, drop: true, tkDrop: 4, who: "soldier" }],
  ["romperCerradura", "Romper cerradura", "Break Lock", 12, 1, "L", "Desbloquea un contador de botín físico.", { unlock: "fisico" }],
  ["soborno", "Soborno", "Bribe", 14, 0, "B", "Una ficha de soborno: anúlala para que el disparo de un soldado rival falle sin tirar. Una por partida.", { token: "soborno" }],
  ["camuflaje", "Camuflaje", "Camouflage", 10, 2, "P", "Nadie a más de 12″ le traza línea de visión y suma +2 a Combate contra pistola, carabina, escopeta y fuego rápido. Se cancela si queda aturdido.", { eff: { camo: 12, mods: { gunFight: 2 }, breakStun: true } }],
  ["cancelar", "Cancelar poder", "Cancel Power", 12, 1, "L", "Cancela un poder de línea de visión activo.", { cancel: "L" }],
  ["ordenar", "Mando", "Command", 10, 0, "L", "Un miembro visible de la tripulación que no haya actuado se activa en la fase actual.", { fast: true, who: "ally" }],
  ["armaOculta", "Arma oculta", "Concealed Firearm", 10, 1, "P", "Solo en combate: ataque a distancia de +5 contra otra figura del combate. Si la daña, la empuja 1″ y la aturde.", { shoot: { b: 5, melee: true, push: 1, stun: true } }],
  ["controlAnimal", "Controlar animal", "Control Animal", 10, 1, "L", "Un animal sin control tira Voluntad (NO 16) o se une a la tripulación. Uno a la vez.", { ctrl: "animal", resist: 16 }],
  ["controlRobot", "Controlar robot", "Control Robot", 10, 1, "L", "Un robot tira Voluntad (NO 15) o se une a la tripulación. Repite la tirada tras cada activación. Uno a la vez.", { ctrl: "robot", resist: 15, end: "finActivacion" }],
  ["fuegoCoordinado", "Fuego coordinado", "Coordinated Fire", 10, 0, "L", "Un tripulante gana +1 a Disparo el resto de la partida, hasta +5. No se acumula.", { eff: { mods: { shoot: 1 }, maxShoot: 5 }, who: "ally" }],
  ["crearRobot", "Crear robot", "Create Robot", 14, 0, "A", "Añade gratis un soldado robot de cualquier tipo, salvo soldado acorazado.", { robot: true }],
  ["energiaOscura", "Energía oscura", "Dark Energy", 10, 1, "L", "Ataque a distancia de +5 (+7 contra robots) a 12″ que ignora la armadura vestida. En un combate no se elige el blanco al azar.", { shoot: { b: 5, robot: 7, r: 12, ignoreArmour: true, exact: true } }, true],
  ["saltoDatos", "Salto de datos", "Data Jump", 10, 1, "L", "Pasa un botín de datos de un tripulante a otro a 8″, ambos a la vista.", { passData: 8 }],
  ["rompeDatos", "Romper datos", "Data Knock", 12, 1, "L", "Desbloquea un contador de botín de datos.", { unlock: "datos" }],
  ["brincoDatos", "Desviar datos", "Data Skip", 12, 2, "L", "Mueve 4″ un botín de datos desbloqueado a 12″. Si alguien lo lleva, tira Voluntad (NO 16) para evitarlo.", { tk: { d: 4, r: 12, kind: "datos" }, resist: 16 }],
  ["destruirArma", "Destruir arma", "Destroy Weapon", 12, 2, "L", "Destruye un arma no indestructible de una figura a 12″. Se repone gratis tras la partida.", { breakWeapon: true, r: 12 }, true],
  ["dron", "Dron", "Drone", 10, 1, "T", "Coloca un dron junto al activador como miembro temporal. Puede usar poderes con la línea de visión del dron. Uno a la vez.", { summon: { who: "dron", ctrl: true, touch: true } }],
  ["pulsoEM", "Pulso electromagnético", "Electromagnetic Pulse", 10, 1, "L", "Un robot tira Voluntad (NO 18) o pierde su próxima activación. A los demás se les encasquillan las armas de fuego, con -1 al daño el resto de la partida.", { emp: true }],
  ["escudoEnergia", "Escudo de energía", "Energy Shield", 10, 0, "P", "Absorbe los próximos 3 puntos de daño de disparos.", { eff: { absorbShot: 3 } }],
  ["lanzamiento", "Lanzamiento", "Fling", 8, 1, "PT", "Lanza 6″ a un tripulante a 1″, o en combate a un enemigo que falle Combate (NO 16). Queda aturdido. No sirve con grandes.", { fling: 6, not: ["grande"] }],
  ["fortuna", "Fortuna", "Fortune", 12, 0, "P", "Ficha de fortuna: repite una tirada de combate, disparo o característica del activador y quédate con la segunda. Máximo una.", { token: "fortuna" }],
  ["regatear", "Regatear", "Haggle", 10, 0, "A", "+20 % en la venta de un objeto tras la partida.", { haggle: true }],
  ["sanar", "Sanar", "Heal", 10, 0, "L", "Recupera hasta 5 de Salud a una figura a 6″. No afecta a robots.", { heal: 5, r: 6, not: ["robot"] }, true],
  ["muroHolo", "Muro holográfico", "Holographic Wall", 10, 1, "L", "Holograma de 6″ × 3″ que corta la visión pero se atraviesa. Desde el turno siguiente, al final de cada turno desaparece con 1-4.", { place: { key: "holo", shape: "line", l: 6, w: 0.3, block: true, end: { when: "fin", max: 4, skip: 1 } } }],
  ["sanguijuela", "Sanguijuela vital", "Life Leach", 10, 0, "L", "El blanco tira Voluntad (NO 15) o pierde 3 de Salud, que recupera el activador. No afecta a robots. Un tripulante propio abandona la hoja.", { resist: 15, drain: 3, not: ["robot"] }, true],
  ["elevar", "Elevar", "Lift", 10, 0, "L", "Mueve 6″ a un tripulante visible en cualquier dirección. Cae sin daño y no actúa más este turno.", { move: { d: 6, endAct: true }, who: "ally" }, true],
  ["trance", "Trance místico", "Mystic Trance", 8, 0, "B", "Usa otro de sus poderes antes de la primera iniciativa, si no apunta a un enemigo ni a un punto de la mesa.", { trance: true }],
  ["sobrecarga", "Sobrecarga", "Power Spike", 8, 1, "P", "Su próximo disparo con carabina, pistola o escopeta causa +3 de daño.", { eff: { shotNext: 3 } }],
  ["fuegoPsionico", "Fuego psiónico", "Psionic Fire", 10, 1, "P", "Dos plantillas de lanzallamas que no se solapen: ataque de lanzallamas de +3 a toda figura tocada, una vez.", { flames: 2, b: 3 }, true],
  ["atraer", "Atraer", "Pull", 12, 1, "L", "El blanco tira Voluntad (NO 16) o lo mueves hasta 6″ en horizontal, sin pasar obstáculos de más de ½″.", { resist: 16, move: { d: 6 }, who: "any" }, true],
  ["titiritero", "Titiritero", "Puppet Master", 12, 2, "T", "Devuelve a la mesa a un tripulante no robot caído, con 1 de Salud y herido. Una vez por soldado y partida.", { puppet: true }, true],
  ["escudoPsiquico", "Escudo psíquico", "Psychic Shield", 10, 2, "L", "Reduce a la mitad el próximo daño de disparo que reciba el blanco. Se cancela si entra en combate.", { eff: { halfShot: true } }, true],
  ["regenerar", "Regenerar", "Regenerate", 8, 0, "P", "Recupera hasta 3 de Salud.", { heal: 3, who: "self" }],
  ["guiaRemota", "Guía remota", "Remote Guidance", 10, 0, "BT", "Un robot puede activarse siempre en la fase del activador aunque esté lejos. Uno a la vez.", { eff: { guided: true }, who: "robot" }],
  ["fuegoRemoto", "Fuego remoto", "Remote Firing", 10, 0, "L", "Un robot propio visible hace un ataque a distancia de +3 a 12″ sin gastar su activación.", { remote: { b: 3, r: 12 } }],
  ["repararRobot", "Reparar robot", "Repair Robot", 10, 0, "L", "Recupera hasta 5 de Salud a un robot a 6″.", { heal: 5, r: 6, who: "robot" }],
  ["reestructurar", "Reestructurar cuerpo", "Restructure Body", 10, 0, "PB", "Elige un rasgo: anfibio, excavador, trepador experto, inmune a críticos, inmune a toxinas o nunca herido. Uno a la vez.", { choose: "trait", list: ["anfibio", "excavador", "trepador", "inmuneCritico", "inmuneVeneno", "nuncaHerido"] }],
  ["pasoRapido", "Paso rápido", "Quick-Step", 10, 1, "P", "Sin movimiento de poder: se mueve 4″ en cualquier dirección, incluso fuera de un combate, sin que nadie fuerce combate. No puede acabar a 1″ de un enemigo.", { move: { d: 4, noMove: true, gap: 1 }, who: "self", noPowerMove: true }],
  ["recablear", "Recablear robot", "Re-wire Robot", 14, 0, "B", "Un robot gana para siempre +1 a Movimiento, Combate o Armadura y sufre -1 a Voluntad. Una vez por robot.", { rewire: true }],
  ["sugestion", "Sugestión", "Suggestion", 12, 1, "L", "El blanco tira Voluntad (NO 16) o suelta el botín y lo mueves hasta 3″ sin meterlo en combate ni causarle daño.", { resist: 16, drop: true, move: { d: 3 } }, true],
  ["designar", "Designar objetivo", "Target Designation", 8, 0, "L", "El blanco sufre -2 a Combate al defenderse de disparos el resto de la partida.", { eff: { mods: { shotFight: -2 } } }],
  ["fijarBlanco", "Fijar blanco", "Target Lock", 10, 1, "T", "Ataque de granada o lanzagranadas gratis contra cualquier punto a su alcance, sin necesidad de verlo, que acierta automáticamente.", { lock: true }],
  ["mejoraTemporal", "Mejora temporal", "Temporary Upgrade", 12, 0, "P", "Elige +1 a Movimiento, Combate, Disparo o Armadura, o +3 a Voluntad, dentro de los máximos. Una a la vez.", { choose: "stat", list: [["move", 1], ["fight", 1], ["shoot", 1], ["will", 3], ["armour", 1]] }],
  ["garrasToxicas", "Garras tóxicas", "Toxic Claws", 10, 1, "P", "Garras indestructibles: arma de mano con +2 al daño y tóxica.", { eff: { claws: true } }],
  ["secrecion", "Secreción tóxica", "Toxic Secretion", 12, 0, "B", "Hasta dos miembros de la tripulación tienen ataques tóxicos durante la partida.", { eff: { toxic: true }, who: "ally", many: 2 }],
  ["transporte", "Transporte", "Transport", 10, 1, "L", "Mueve hasta 6″ a un tripulante visible a 12″. Si llevaba botín, lo suelta.", { r: 12, move: { d: 6, los: true }, drop: true, who: "ally" }],
  ["hojaVacio", "Hoja del vacío", "Void Blade", 10, 0, "P", "Exige arma de mano: indestructible y +2 al daño. +3 a Combate contra pistola, carabina, escopeta y fuego rápido, sin acumular con cobertura. Impide usar armas de más de un hueco. Se cancela si queda aturdido.", { eff: { mods: { meleeDmg: 2, voidFight: 3 }, breakStun: true } }],
  ["muroFuerza", "Muro de fuerza", "Wall of Force", 12, 1, "P", "Muro transparente e impenetrable de hasta 6″ × 3″ a la vista. No se escala. Al dispararle desaparece con 19-20.", { place: { key: "fuerza", shape: "line", l: 6, w: 0.3, solid: true, height: 99 } }],
];
export const POWERS = P.map(([slug, name, en, cn, strain, cats, desc, auto, ai]) => ({ slug, name, en, cn, strain, cats, desc: ai ? `${desc} Interferencia de armadura.` : desc, auto, interference: !!ai, game: "sg", school: "" }));

/* ───────── Rasgos ───────── */
export const TRAITS = {
  animal: ["Animal", "No interactúa con el botín ni lleva equipo."],
  anfibio: ["Anfibio", "Pasa toda tirada de natación, el agua es terreno normal y no resta Combate."],
  acuatico: ["Acuático", "Solo vive en el agua. En tierra, todo es terreno difícil y tira Voluntad (NO 16) al activarse o sufre 5 de daño."],
  botin: ["Recompensa", "La tripulación que lo mate la cobra automáticamente."],
  excavador: ["Excavador", "Atraviesa la escenografía si llega al otro lado. Ignora el terreno difícil."],
  camaleon: ["Camaleón", "Nadie a más de 12″ le traza línea de visión. +3 a Combate contra pistola, carabina, escopeta y fuego rápido."],
  trofeo: ["Cazar y marcharse", "Si deja a un tripulante con Salud 0, se retira de la mesa."],
  atrapar: ["Atrapar", "Solo puede empujarlo o alejarse quien le cause daño, no basta con vencer."],
  trepador: ["Trepador experto", "Trepa sin penalización."],
  volador: ["Volador", "Ignora escenografía y penalizaciones al moverse. No sufre caídas ni tira natación."],
  odioDisparos: ["Odio a los disparos", "Va antes a por tripulantes visibles que hayan disparado este turno, aunque haya otros más cerca."],
  cuernos: ["Cuernos", "+2 a Combate si entra en combate y ataca en la misma activación."],
  inmuneCritico: ["Inmune a críticos", "No sufre el daño adicional de los impactos críticos."],
  inmuneControl: ["Inmune a Controlar robot", "Ese poder no le afecta."],
  inmuneVeneno: ["Inmune a toxinas", "Nunca queda envenenado."],
  grande: ["Grande", "-2 a su defensa contra disparos."],
  lava: ["Salpicadura de lava", "Quien combata con él y saque 5 o menos en el dado sufre 2 de daño."],
  levita: ["Levita", "Sin penalización por trepar o terreno difícil."],
  multiDisparo: ["Disparos múltiples", "Dispara a ese número de blancos con una acción; desde el segundo, a -2."],
  nuncaAturdido: ["Nunca aturdido", "No queda aturdido por mucho daño que reciba."],
  nuncaHerido: ["Nunca herido", "No sufre las penalizaciones por estar herido."],
  manada: ["Manada", "Se colocan en contacto y se activan y mueven como una sola."],
  poseer: ["Poseer", "Si vence y daña a un tripulante, lo controla y se mueve con él hasta que lo dañen."],
  poderoso: ["Poderoso", "Su daño se multiplica por dos."],
  primitivas: ["Armas primitivas", "-1 al daño."],
  ataqueDistancia: ["Ataque a distancia", "Tiene un ataque a distancia natural."],
  robot: ["Robot", "Nunca herido. Le afectan las reglas de robots."],
  dientes: ["Dientes afilados", "+1 al daño."],
  disparoSorpresa: ["Disparo sorpresa", "No dispara en su activación: lo hace contra quien se mueva a 12″ a la vista, una vez por figura y turno."],
  fuerte: ["Fuerte", "+2 al daño."],
  veneno: ["Tóxico", "Sus ataques envenenan. Es inmune a toxinas."],
  pacifico: ["Pacífico", "Con la Salud intacta solo hace un movimiento aleatorio y nunca entra en combate."],
};

/* ───────── Bestiario ───────── */
const SPIT = [{ name: "Escupitajo", ranged: true, range: 8, img: "acid-blob" }];
export const CREATURES = [
  ["gusanoBilis", "Gusano de bilis", [4, 2, 2, 10, 3, 12], { animal: 1, excavador: 1, inmuneCritico: 1, ataqueDistancia: 1, veneno: 1 }, "worm-mouth", "Fauna", SPIT],
  ["cazarrecompensas", "Cazarrecompensas", [6, 3, 3, 11, 2, 14], { trofeo: 1 }, "crossed-pistols", "Humanoides", ["carabina", "armaduraPesada", "armaMano"]],
  ["dedfurd", "Dedfurd", [4, 2, 4, 12, 2, 16], { animal: 1, anfibio: 1, botin: 20, ataqueDistancia: 1, veneno: 1, grande: 1 }, "frog", "Fauna", SPIT],
  ["dron", "Dron", [6, 0, 0, 10, 2, 8], { volador: 1, robot: 1 }, "delivery-drone", "Robots", ["pistola"]],
  ["ferrox", "Ferrox", [8, 2, 0, 8, 4, 12], { animal: 1, manada: 1 }, "fox-head", "Fauna"],
  ["gaunch", "Gaunch", [6, 2, 0, 8, 2, 10], { camaleon: 1 }, "alien-stare", "Humanoides"],
  ["horat", "Horat", [6, 4, 0, 14, 1, 14], { animal: 1, odioDisparos: 1, cuernos: 1, grande: 1, fuerte: 1 }, "rhinoceros-horn", "Fauna"],
  ["magmita", "Magmita", [5, 3, 0, 13, 4, 10], { animal: 1, lava: 1, fuerte: 1 }, "crab", "Fauna"],
  ["mindgripper", "Mindgripper", [6, 2, 0, 18, 3, 1], { atrapar: 1, poseer: 1 }, "brain-tentacle", "Fauna"],
  ["pirataElite", "Tropa de choque pirata", [6, 4, 4, 13, 3, 14], {}, "abdominal-armor", "Piratas", ["carabina", "armaduraCombate"]],
  ["pirata", "Soldado pirata", [5, 2, 2, 11, 0, 12], {}, "pirate-skull", "Piratas", ["carabina", "armaduraPesada", "cuchillo"]],
  ["primitivo", "Primitivo", [6, 1, 0, 9, 0, 10], { manada: 1, primitivas: 1 }, "caveman", "Humanoides"],
  ["porigota", "Porigota", [5, 4, 0, 12, 0, 14], { animal: 1, botin: 30, grande: 1, nuncaHerido: 1, fuerte: 1 }, "beetle-shell", "Fauna"],
  ["repairbot", "Repairbot", [5, 0, 0, 8, 0, 8], { robot: 1, pacifico: 1 }, "vintage-robot", "Robots", ["cuchillo"]],
  ["rufian", "Matón", [6, 2, 1, 9, 0, 10], {}, "ray-gun", "Humanoides", ["pistola"]],
  ["ryakan", "Ryakan", [8, 2, 0, 10, 2, 10], { animal: 1, volador: 1 }, "bat-wing", "Fauna"],
  ["sentrabot", "Sentrabot", [5, 0, 2, 12, 2, 12], { robot: 1, inmuneControl: 1, disparoSorpresa: 1 }, "sentry-gun", "Robots", [{ name: "Arma integrada", ranged: true, range: 12, img: "sentry-gun" }]],
  ["dragonCloaca", "Dragón de las cloacas", [5, 4, 0, 12, 4, 16], { animal: 1, anfibio: 1, inmuneVeneno: 1, nuncaAturdido: 1, fuerte: 1 }, "lizardman", "Fauna"],
  ["shengrylla", "Shengrylla", [6, 2, 0, 10, 3, 12], { animal: 1, trepador: 1, dientes: 1 }, "monkey", "Fauna"],
  ["tangler", "Tangler", [6, 1, 0, 12, 1, 12], { animal: 1, trepador: 1, atrapar: 1 }, "octopus", "Fauna"],
  ["warbot", "Warbot", [6, 4, 4, 15, 6, 20], { robot: 1, grande: 1, inmuneControl: 1, multiDisparo: 3 }, "battle-mech", "Robots", [{ name: "Armamento múltiple", ranged: true, range: 24, img: "minigun" }]],
  ["sabuesoWarp", "Sabueso warp", [8, 4, 0, 13, 15, 15], { odioDisparos: 1, inmuneCritico: 1, inmuneVeneno: 1, nuncaAturdido: 1, nuncaHerido: 1, poderoso: 1 }, "wolf-howl", "Fauna"],
];
export const ENCOUNTERS = [["ryakan", 1], ["ferrox", 1], ["gusanoBilis", 1], ["rufian", 1], ["shengrylla", 1], ["primitivo", 1], ["primitivo", 3], ["magmita", 1], ["cazarrecompensas", 1], ["tangler", 1], ["dedfurd", 1], ["gaunch", 1], ["porigota", 1], ["mindgripper", 1], ["horat", 1], ["tangler", 2], ["sentrabot", 1], ["sabuesoWarp", 1], ["warbot", 1], ["dragonCloaca", 1]];
/** Atención indeseada: 1d20 + turno. Cada grupo entra por un punto distinto. */
export const UNWANTED = { 15: [["rufian", 1]], 16: [["rufian", 1]], 17: [["rufian", 2]], 18: [["pirata", 1]], 19: [["pirata", 1]], 20: [["cazarrecompensas", 1]], 21: [["pirata", 2]], 22: [["pirata", 2], ["rufian", 1]], 23: [["pirata", 2], ["rufian", 2]], 24: [["pirataElite", 1]], 25: [["pirataElite", 1], ["pirata", 1]], 26: [["pirataElite", 1], ["pirata", 2]], 27: [["pirataElite", 1], ["pirata", 2]], 28: [["pirataElite", 1], ["pirataElite", 1]] };

/* ───────── Botín ───────── */
export const LOOT = {
  datos: [{ gc: 75 }, { x: 10 }, { gc: 150 }, { x: 15 }, { gc: 250 }, { x: 20 }, { info: 75 }, { info: 100 }, { info: 125 }, { info: 150 }, { info: 200 }, { arma: 1 }, { arma: 1 }, { arma: 1 }, { tec1: 1 }, { tec1: 1 }, { tec2: 1 }, { tec2: 1 }, { secreto: 200 }, { secreto: 200 }],
  fisico: [{ comercio: 75 }, { comercio: 150 }, { comercio: 200 }, { comercio: 250 }, { comercio: 300 }, { comercio: 400 }, { arma: 1 }, { arma: 1 }, { arma: 1 }, { arma: 1 }, { arma: 1 }, { tec1: 1 }, { tec1: 1 }, { tec1: 1 }, { tec2: 1 }, { tec2: 1 }, { tec2: 1 }, { artefacto: 1 }, { artefacto: 1 }, { artefacto: 1 }],
};
export const WEAPONS = [
  ["pistola", { range: 14 }, 200, 80], ["pistola", { dmg: 1 }, 250, 100], ["pistola", { shoot: 1 }, 400, 200], ["pistola", { range: 14, dmg: 1 }, 400, 200],
  ["carabina", { slots: 1 }, 300, 120], ["carabina", { dmg: 1 }, 400, 160], ["carabina", { shoot: 1 }, 500, 250], ["carabina", { slots: 1, dmg: 1 }, 500, 250],
  ["escopeta", { range: 16 }, 250, 120], ["escopeta", { dmg: 1 }, 300, 150], ["escopeta", { slots: 1 }, 300, 120], ["escopeta", { shoot: 1 }, 500, 250],
  ["armaMano", { dmg: 1 }, 300, 120], ["armaMano", { fight: 1 }, 400, 200], ["fuegoRapido", { slots: 2 }, 400, 160], ["fuegoRapido", { dmg: 1 }, 600, 300],
  ["lanzagranadas", { shoot: 1 }, 400, 160], ["granadaFrag", { dmg: 1 }, 400, 160], ["lanzallamas", { dmg: 1 }, 500, 200], ["carabina", { shoot: 1, dmg: 1, slots: 1 }, 1000, 400],
];
/* Tecnología y artefactos: [clave, nombre, coste, venta, resumen, datos, icono] */
export const TECH1 = [
  ["tDeck", "Deck avanzado", 160, 100, "+8 a la Voluntad para desbloquear datos. Solo para quien ya use deck.", { unlock: { datos: 8 }, base: "deck" }, "circuitry"],
  ["tGanzuas", "Ganzúas avanzadas", 160, 100, "+8 a la Voluntad para desbloquear botín físico. Solo para quien ya use ganzúas.", { unlock: { fisico: 8 }, base: "ganzuas" }, "lockpicks"],
  ["tMascara", "Máscara integrada", 160, 100, "Inmune a gases y falta de oxígeno. Solo capitán o primer oficial. No ocupa hueco.", { slots: 0, mask: true, leader: true }, "gas-mask"],
  ["tNano", "Kit de nanocirugía", 300, 120, "Botiquín que además recupera 1 de Salud (máximo 1 por figura y turno).", { base: "botiquin", auto: { medkit: true, r: 2, heal: 1 } }, "first-aid-kit"],
  ["tCombate", "Armadura de combate con sistemas avanzados", 800, 300, "Armadura de combate con escopeta integrada en vez de pistola. Mantenimiento de 75 cr.", { slots: 2, mods: { armour: 4 }, body: "combate", upkeep: 75, integrated: ["armaMano", "escopeta"], mask: true, base: "armaduraCombate", kind: "armadura" }, "abdominal-armor"],
  ["tLigeraE", "Armadura ligera con escudo de energía", 300, 120, "Armadura ligera con +1 a Combate contra disparos.", { mods: { armour: 1 }, body: "ligera", bonus: { shotFight: 1 }, base: "armaduraLigera", kind: "armadura" }, "kevlar-vest"],
  ["tPesadaE", "Armadura pesada con escudo de energía", 400, 160, "Armadura pesada con +1 a Combate contra disparos.", { mods: { armour: 2, move: -1 }, body: "pesada", bonus: { shotFight: 1 }, base: "armaduraPesada", kind: "armadura" }, "armor-vest"],
  ["tEscudo", "Escudo de energía", 400, 160, "+1 Armadura y +1 a Combate contra disparos (esto último no se acumula con otra armadura con escudo). Impide armas de más de un hueco.", { bonus: { armour: 1, shotFight: 1 }, shield: true, kind: "armadura" }, "energy-shield"],
  ["tDrogas", "Drogas de combate (2)", 100, 50, "Antes de una partida: +1 a Combate (máximo +6) y -1 a Voluntad. No sirven con robots.", { uses: 2, consumable: true, pre: true, auto: { eff: { mods: { fight: 1, will: -1 } }, who: "self" } }, "syringe"],
  ["tDolor", "Enmascarador de dolor", 150, 75, "Acción: recupera hasta 4 de Salud a una figura a 1″.", { uses: 1, consumable: true, auto: { heal: 4, r: 1 } }, "syringe"],
  ["tGravedad", "Supresor de gravedad", 500, 200, "Nunca sufre daño por caídas.", { nofall: true }, "wingfoot"],
  ["tJump", "Mochila de salto", 500, 200, "Una vez por partida, un movimiento en cualquier dirección que ignora terreno difícil, escalada y botín.", { uses: 1, jump: true }, "jetpack"],
  ["tDron", "Dron mejorado", 500, 250, "En la nave. Una vez por partida, el dron invocado gana +1 a Movimiento y Combate. Si cae, se pierde con 1-4.", { uses: 1, ship: true }, "delivery-drone"],
  ["tHolo", "Proyector holográfico", 400, 100, "+1 al activar Muro holográfico.", { power: { muroHolo: 1 } }, "holosphere"],
  ["tBateria", "Batería de sobretensión", 400, 100, "Una vez por partida, Sobrecarga con tensión 0.", { uses: 1, strain: { sobrecarga: 0 } }, "battery-pack"],
  ["tRobotKit", "Kit de reparación de robots", 300, 100, "Acción: recupera hasta 2 de Salud a un robot a 1″. Con el poder Reparar robot, recupera 6.", { auto: { heal: 2, r: 1, who: "robot" } }, "auto-repair"],
  ["tFrag", "Armadura antifragmentación", 500, 250, "Armadura ligera o pesada, a elegir al conseguirla, con +1 contra granadas de fragmentación.", { mods: { armour: 1 }, body: "ligera", bonus: { fragArmour: 1 }, kind: "armadura" }, "armor-vest"],
  ["tGarfio", "Cable con garfio", 300, 150, "Una vez por partida, fuerza combate a 3″ en vez de a 1″.", { uses: 1 }, "hook"],
  ["tAntitoxina", "Antitoxina (2)", 200, 100, "Acción gratuita para uno mismo, o una acción para otra figura a 1″: cura toxinas.", { uses: 2, consumable: true, auto: { cleanse: true, r: 1 } }, "syringe"],
  ["tPsiquico", "Escudo psíquico", 400, 150, "Inmune al poder Sugestión.", { immune: ["sugestion"] }, "psychic-waves"],
];
export const TECH2 = [
  ["tPlasma", "Plasmablaster", 300, 150, "Una vez por partida, un ataque de lanzallamas.", { uses: 1, auto: { flames: 1, b: null } }, "flamethrower"],
  ["tParche", "Parche antigravedad (3)", 200, 100, "Acción gratuita sobre un botín físico propio o a 1″: deja de penalizar el movimiento.", { uses: 3, consumable: true, patch: true }, "wingfoot"],
  ["tJaula", "Jaula para arma", 200, 150, "Vuelve indestructible un arma. No ocupa hueco.", { slots: 0, cage: true }, "locked-chest"],
  ["tCargador", "Cargador ampliado", 300, 200, "La primera vez de cada partida que saque 1 al disparar, el arma no se encasquilla.", { uses: 1, nojam: true }, "machine-gun-magazine"],
  ["tAntena", "Antena de robot", 400, 150, "Una vez por partida, +1 a Guía remota o Fuego remoto, tras la tirada.", { uses: 1, powerPost: { guiaRemota: 1, fuegoRemoto: 1 } }, "radar-dish"],
  ["tBotas", "Botas propulsoras", 300, 120, "Una vez por partida, +3 a Movimiento en una activación o +10 a una tirada de Movimiento.", { uses: 1, jet: true, auto: { eff: { mods: { move: 3 }, until: "finActivacion" }, who: "self" } }, "rocket-flight"],
  ["tBranquias", "Traje branquial", 300, 120, "Su portador es anfibio.", { trait: "anfibio" }, "diving-helmet"],
  ["tGuantes", "Guantes elevadores", 300, 120, "Una vez por partida, +8 a una tirada de Combate con número objetivo.", { uses: 1, statPost: { fight: 8 } }, "gauntlet"],
  ["tHardsuit", "Hardsuit", 400, 200, "Solo queda aturdido con 6 o más de daño de disparo.", { stunAt: 6 }, "armor-vest"],
  ["tDispersor", "Dispersor de pulsos", 500, 200, "Una vez por partida, Pulso electromagnético con tensión 0.", { uses: 1, strain: { pulsoEM: 0 } }, "power-lightning"],
  ["tNeutrones", "Inversor de polaridad", 1000, 250, "Capitán o primer oficial. Una vez por partida, intenta Cancelar poder sumando su Voluntad, sin esfuerzo. Con un 1 se destruye.", { uses: 1, leader: true, neutron: true }, "atom"],
  ["tHotshift", "Cargador en caliente", 400, 200, "Una vez por partida, dos disparos a dos blancos con una acción; después el arma queda inservible.", { uses: 1, hotshift: true }, "bullets"],
  ["tGrapple", "Lanzagarfios", 500, 250, "Junto a un muro, acción y Disparo (NO 10): trepa hasta 8″ gratis.", {}, "hook"],
  ["tScrambler", "Interferidor de robots", 300, 150, "Al vencer a un robot cuerpo a cuerpo, en vez de dañarlo puede obligarlo a tirar Voluntad (NO 20) o apagarse.", { scrambler: true }, "power-lightning"],
  ["tNeural", "Chip neuronal", 350, 150, "+1 a Voluntad.", { bonus: { will: 1 } }, "processor"],
  ["tSwift", "Swiftsuit", 500, 250, "+1 a Movimiento, hasta un máximo de 7.", { bonus: { move: 1 } }, "run"],
  ["tAblativa", "Placas ablativas", 200, 150, "Absorben los dos primeros puntos de daño y se destruyen.", { ablative: 2 }, "armor-vest"],
  ["tVirus", "Virus de datos", 300, 100, "Un contador de datos pasa a requerir Voluntad (NO 26). Un solo uso.", { uses: 1, consumable: true, virus: 26 }, "computing"],
  ["tSelector", "Selector de potencia", 300, 125, "Al disparar pistola, carabina o escopeta: -1 a Disparo a cambio de +2 al daño, declarado antes. Con un 1 se destruye.", { selector: true }, "bullseye"],
  ["tCinturon", "Cinturón de pistolas", 300, 125, "Dos pistolas en un hueco. La primera vez de cada partida que saque 1 con pistola, no se encasquilla.", { uses: 1, nojam: "pistola" }, "crossed-pistols"],
];
export const ARTEFACTS = [
  ["aMicro", "Microtransportador", 1000, 300, "Dar el cambiazo se resiste con Voluntad (NO 16).", { tn: { cebo: 16 } }, "teleport"],
  ["aPickcaster", "Pickcaster", 600, 200, "Una vez por partida, +2 a Romper cerradura tras tirar.", { uses: 1, powerPost: { romperCerradura: 2 } }, "lockpicks"],
  ["aGrilletes", "Grilletes mentales", 600, 200, "Una vez por partida, Controlar animal se resiste con Voluntad (NO 22).", { uses: 1, tn: { controlAnimal: 22 } }, "manacles"],
  ["aCristal", "Cristal de energía oscura", 800, 250, "Energía oscura con tensión 0.", { strain: { energiaOscura: 0 }, always: true }, "crystal-shine"],
  ["aGusano", "Gusano de datos", 1000, 400, "Una vez por partida, Salto, Romper o Desviar datos sin tensión.", { uses: 1, strain: { saltoDatos: 0, rompeDatos: 0, brincoDatos: 0 } }, "worm-mouth"],
  ["aEscudo", "Escudo de energía mejorado", 800, 250, "El primer Escudo de energía de cada partida absorbe 4 en vez de 3.", { uses: 1, shield4: true }, "energy-shield"],
  ["aRobolock", "Robolock", 600, 200, "Una vez por partida, la primera Voluntad contra Controlar robot pasa a NO 22.", { uses: 1, tn: { controlRobot: 22 } }, "robot-helmet"],
  ["aZarcillos", "Zarcillos sensoriales", 500, 200, "Una vez por partida, +2 a Fijar blanco o tensión 0.", { uses: 1, powerPost: { fijarBlanco: 2 }, strain: { fijarBlanco: 0 } }, "octopus"],
  ["aTalisman", "Talismán de unión", 600, 300, "Una vez por partida, +2 a Sanar o recupera hasta 7 en vez de 5.", { uses: 1, powerPost: { sanar: 2 }, heal7: true }, "gem-pendant"],
  ["aResonador", "Resonador psíquico", 800, 300, "Una vez por partida, +2 a Escudo psíquico o tensión 1.", { uses: 1, powerPost: { escudoPsiquico: 2 }, strain: { escudoPsiquico: 1 } }, "psychic-waves"],
  ["aParpadeo", "Luz titilante", 600, 300, "Una vez por partida, +2 a Paso rápido o tensión 0.", { uses: 1, powerPost: { pasoRapido: 2 }, strain: { pasoRapido: 0 } }, "candle-flame"],
  ["aMindspike", "Punzón mental", 800, 300, "Una vez por partida, Sugestión se resiste con Voluntad (NO 18).", { uses: 1, tn: { sugestion: 18 } }, "brain-tentacle"],
  ["aFase", "Manipulador de fase", 600, 250, "Una vez por partida, +2 a Transporte o tensión 0.", { uses: 1, powerPost: { transporte: 2 }, strain: { transporte: 0 } }, "teleport"],
  ["aFocal", "Cristal focalizador", 750, 200, "Una vez por partida, activa Hoja del vacío sin tirar (sin experiencia).", { uses: 1, autoPower: "hojaVacio" }, "crystal-shine"],
  ["aGarkon", "Garrapata garkon", 600, 200, "Una vez por partida, +2 a Subidón de adrenalina o Placas de armadura, o tensión 1.", { uses: 1, powerPost: { adrenalina: 2, placas: 2 }, strain: { adrenalina: 1, placas: 1 } }, "beetle-shell"],
  ["aDistorsion", "Distorsionador de realidad", 650, 250, "Una vez por partida, intenta Cancelar poder como acción gratuita.", { uses: 1, freePower: "cancelar" }, "vortex"],
  ["aDerringer", "Derringer navaja", 800, 350, "Una vez por partida, +2 a Arma oculta o su ataque pasa a +6.", { uses: 1, powerPost: { armaOculta: 2 }, derringer: true }, "ray-gun"],
  ["aHearthrike", "Hearthrike", 1000, 300, "Sin interferencia de armadura con armadura ligera.", { noInterf: "ligera" }, "heart-shield"],
  ["aHorthath", "Horthath bendito", 600, 350, "Una vez por partida, +2 a Fortuna tras tirar.", { uses: 1, powerPost: { fortuna: 2 } }, "rune-stone"],
  ["aIdress", "Idress maldito", 800, 200, "Una vez por partida, +2 a Titiritero o tensión 1.", { uses: 1, powerPost: { titiritero: 2 }, strain: { titiritero: 1 } }, "crowned-skull"],
];

/* ───────── Nave ───────── */
export const SHIP = [
  ["medica", "Suite médica avanzada", 500, "Con médico en la tripulación, repite la supervivencia de un soldado tras cada partida."],
  ["armamento", "Taller de armamento", 500, "Con Armería: dos armaduras de combate sin mantenimiento, dos armas con +1 al daño o una de cada."],
  ["comunicaciones", "Matriz de comunicaciones", 300, "+2 al activar Soborno para un miembro.", { cast: { soborno: 2 } }],
  ["carga", "Cápsulas de carga externas", 300, "+20 % al vender mercancías.", { trade: 0.2 }],
  ["camarotes", "Camarotes extra", 1000, "Cinco especialistas en lugar de cuatro, sin pasar de ocho soldados.", { spec: 1 }],
  ["meditacion", "Cámara de meditación", 400, "+2 al activar Trance místico para un miembro. Se puede comprar dos veces.", { cast: { trance: 2 } }],
  ["robotica", "Taller de robótica", 650, "+1 a Crear robot, Guía remota o Recablear robot fuera de la partida, una tirada entre partidas.", { castOut: { crearRobot: 1, guiaRemota: 1, recablear: 1 } }],
  ["taquilla", "Taquilla de armas", 600, "Antes de cada partida, un soldado lleva pistola, carabina o escopeta con +1 al daño. Ocupa su hueco."],
];
export const SURVIVAL = {
  soldado: [[1, 4, "muerto"], [5, 8, "grave"], [9, 20, "ok"]],
  lider: [[1, 2, "muerto"], [3, 4, "lesion"], [5, 6, "grave"], [7, 8, "pelos"], [9, 20, "ok"]],
};
export const INJURIES = [
  ["dedosPies", "Dedos de los pies perdidos", 1, 2, "-2 a las tiradas de Movimiento (no al valor).", { moveRoll: -2 }],
  ["pierna", "Pierna destrozada", 3, 5, "-1 a Movimiento.", { move: -1 }],
  ["brazo", "Brazo aplastado", 6, 10, "-1 a Combate.", { fight: -1 }],
  ["dedosManos", "Dedos perdidos", 11, 12, "-1 a Disparo.", { shoot: -1 }],
  ["debil", "Nunca tan fuerte como antes", 13, 14, "Empieza cada partida con -1 de Salud.", { health: -1 }],
  ["cicatriz", "Cicatrices psicológicas", 15, 16, "-1 a Voluntad.", { will: -1 }],
  ["molesta", "Lesión persistente", 17, 18, "Paga 30 cr antes de cada partida o empieza con -3 de Salud (40 cr y -4 si se repite). -10 cr con médico.", {}],
  ["menton", "Mandíbula destrozada", 19, 19, "Activa como mucho a dos soldados en su fase (uno si se repite).", { lead: -1 }],
  ["ojo", "Ojo perdido", 20, 20, "-1 a Combate al defenderse de disparos. Con dos, cuenta como muerto.", { shotFight: -1 }],
];
export const XP = { cap: 300, rows: [["partida", 30, "Partida jugada con la tripulación"], ["caido", 30, "Al menos una figura propia quedó con Salud 0", 30], ["desbloqueo", 20, "Contador de botín desbloqueado"], ["poder", 10, "Poder activado con éxito", 100], ["rival", 10, "Rival dejado con Salud 0", 40], ["criatura", 5, "Criatura sin control dejada con Salud 0", 20]] };
export const LEVELUP = { move: 7, fight: 6, shoot: 6, will: 8, health: 25, min: 4 };
/** Mejora según la última cifra del nivel. */
export const improvement = (level) => ({ 2: "stat", 7: "stat", 5: "poder", 0: "ambas" })[level % 10] ?? "activacion";

registraDatos({ GEAR, SOLDIERS, BACKGROUNDS, P, TRAITS, SPIT, CREATURES, TECH1, TECH2, ARTEFACTS, SHIP, INJURIES, XP });
