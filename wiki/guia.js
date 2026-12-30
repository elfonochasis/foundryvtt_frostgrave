/* Texto de la guía. Cada capítulo recibe G (nombres de la ambientación) y f(nombre, pie, clase) para las capturas. */
const k = (...a) => a.map((x) => `<kbd>${x}</kbd>`).join(" + ");
const fila = (h, r) => `<div class="tabla"><table><thead><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${r.map((x) => `<tr>${x.map((y) => `<td>${y}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const GUIA = [
  { id: "empezar", t: "Instalar y empezar", c: "Empezar", q: "Todos", x: "La URL del manifiesto, los ajustes y quién hace qué.", h: (G, f, sg) => `
    <h2>Instalar</h2>
    <p>En la pantalla inicial de Foundry entra en <b>Sistemas de juego → Instalar sistema</b> y pega esta dirección en <b>URL del manifiesto</b>:</p>
    <p class="copiar"><code>https://github.com/elfonochasis/foundryvtt_frostgrave/releases/latest/download/system.json</code></p>
    <p>Funciona en Foundry 13 y 14. Las versiones nuevas aparecen en el botón de actualizar de siempre. Haz antes una copia del mundo.</p>
    <h2>Preparar el mundo</h2>
    <ol><li>Crea un mundo con este sistema y entra como director.</li><li>Abre <b>Ajustes → Configurar ajustes</b> y elige la <b>ambientación</b>. Cambia la interfaz, el chat y los dados. Cada hoja conserva el aspecto de su propio juego.</li><li>Crea un usuario por jugador y dales permiso para crear actores, si quieres que cada cual monte su ${G.band.toLowerCase()}.</li></ol>
    <h2>Quién hace qué</h2>
    ${fila(["", "Director", "Jugador"], [["Antes", "Monta la mesa y elige escenario", `Crea su ${G.band.toLowerCase()}`], ["Durante", "Tira la iniciativa y lleva las criaturas, o las deja en automático", "Mueve, combate y usa sus " + G.powers.toLowerCase()], ["Después", "Anota la misión, si hay campaña", `Resuelve heridas, experiencia y ${G.loot.toLowerCase()} de su ${G.band.toLowerCase()}`]])}
    <p>Podéis jugar sin director de juego: basta con que un jugador use esa cuenta y ponga las criaturas en automático.</p>
    <aside><b>Hacen falta los manuales.</b> El sistema trae valores de juego y resúmenes breves. Las reglas completas están en los libros.</aside>` },
  { id: "banda", t: "Crear una banda", ts: "Crear una tripulación", c: "Banda", cs: "Tripulación", q: "Jugador", x: "El creador lleva las cuentas y no deja pasarse.", h: (G, f, sg) => `
    <p>Pulsa ${k("Mayús", "C")} o usa el botón <b>Crear banda</b> de la pestaña de actores. El pie de la ventana dice cuánto queda por gastar y qué falta por elegir.</p>
    ${f("creador", "El creador. El botón Crear se activa cuando todo cumple las reglas.", "lado")}
    <ol><li>Elige juego, nombre y color. El color identifica a tus figuras en la mesa.</li>
    ${sg ? `<li>Elige el <b>trasfondo</b> del capitán y sus mejoras de características.</li><li>Escoge cinco <b>poderes</b>: tres o cuatro de los básicos del trasfondo y el resto, de cualquiera.</li><li>Haz lo mismo con el primer oficial.</li>` : `<li>Elige la <b>escuela</b> del mago. Se muestran las alineadas, las neutrales y la opuesta, con su penalización.</li><li>Escoge ocho <b>hechizos</b>: tres de tu escuela, uno de cada alineada y dos neutrales de escuelas distintas.</li><li>Contrata aprendiz si quieres. Cuesta ${G.secondStart} ${G.cur} de las ${G.start} iniciales.</li>`}
    <li>Recluta soldados. Hay sitio para ocho${G.key === "fg1" ? "" : ", con un máximo de cuatro especialistas (★)"}.</li><li>Reparte el equipo${sg ? "" : " del mago y del aprendiz"} y pulsa <b>Crear</b>.</li></ol>
    <p><b>Sorpréndeme</b> monta una ${G.band.toLowerCase()} válida al azar. Es lo más rápido para probar.</p>
    <h2>Varios jugadores en la misma ${G.band.toLowerCase()}</h2>
    <p>En la hoja de ${G.band.toLowerCase()}, la columna <b>La lleva</b> reparte las figuras. Quien da permiso sobre la ${G.band.toLowerCase()} lo da también sobre sus miembros.</p>` },
  { id: "ficha", t: "La ficha y la hoja de banda", ts: "La ficha y la hoja de tripulación", c: "Fichas", q: "Jugador", x: "Dónde está cada dato y qué se puede pulsar.", h: (G, f, sg) => `
    ${f("ficha", "Ficha del " + G.leader.toLowerCase() + ".", "ancha")}
    <h2>Lo que se pulsa</h2>
    ${fila(["Pulsa en", "Hace"], [["Una característica", "La tira y manda el resultado al chat"], ["Un punto de Salud", "Deja la Salud en ese punto. También están los botones − y +"], [`El nombre de un ${G.power.toLowerCase()} u objeto`, "Lo cuenta en el chat"], [`<b>${G.cast}</b>`, `Usa el ${G.power.toLowerCase()} con todas sus tiradas`], ["Un estado", "Lo pone o lo quita"], ["El retrato", "Cambia la imagen"]])}
    <p>Los signos <b>▼</b> y <b>▲</b> avisan de que un valor ha cambiado por una herida, un objeto o un efecto. Al lado queda el valor base.</p>
    <h2>La hoja de ${G.band.toLowerCase()}</h2>
    ${f("banda", "Reclutar, ascender, repartir figuras y abrir cada ficha.", "ancha")}
    ${fila(["Pestaña", "Para qué"], [[G.band, "Lista de miembros, reclutar y despedir"], ["Antes", `Preparar la partida: Salud, tratamientos y ${G.powers.toLowerCase()} previos`], ["Después", "La secuencia completa al terminar"], [G.stash.split(" ")[0], "Objetos sin repartir. Arrástralos a una ficha para darlos"], [G.home, sg ? "Mejoras de la nave" : "Edificio y recursos de la base"], ["Notas", "Crónica, color, deuda y ajustes a mano"]])}` },
  { id: "mesa", t: "Montar la mesa", c: "Mesa", q: "Director", x: "De un mapa vacío a dos bandas desplegadas con un botón.", h: (G, f, sg) => `
    <p>Pulsa ${k("Mayús", "G")} para abrir la <b>mesa de guerra</b>.</p>
    ${f("guerra", "La mesa de guerra se lee de arriba abajo.", "lado")}
    <ol><li><b>Escenario.</b> Partida estándar, uno del manual o <i>Al azar</i>. Aparecen su preparación, sus reglas y su experiencia.</li><li><b>Mesa.</b> Tamaño, suelo y tipo de escenografía.</li><li><b>${sg ? "Tripulaciones" : "Bandas"}.</b> Marca las que juegan y su borde.</li><li>Pulsa <b>Montar todo</b>. Crea la escena a escala, reparte escenografía, coloca los contadores a las distancias del manual y despliega.</li><li>Revisa la mesa, mueve lo que quieras y pulsa <b>Empezar la partida</b>.</li></ol>
    <p>En <b>Paso a paso</b> están los mismos pasos por separado, por si prefieres hacerlo a mano.</p>
    <h2>Escala</h2>
    <p>Todo se mide en pulgadas, a 100 píxeles por pulgada. La primera línea del apartado Mesa dice si la escena abierta está bien. Si usas un mapa propio con otra escala, aparece el botón <b>Ajustar escala</b>.</p>
    <aside><b>Solo Montar todo crea una escena nueva.</b> Si ya tienes una preparada, usa Paso a paso o el taller.</aside>` },
  { id: "turno", t: "El turno", c: "Turno", q: "Todos", x: "Iniciativa, cuatro fases y dos acciones por figura.", h: (G, f, sg) => `
    ${f("partida", "La partida en marcha: turno arriba, tu " + G.band.toLowerCase() + " a la izquierda y la figura elegida abajo.", "ancha")}
    <h2>Las tres barras</h2>
    ${fila(["Barra", "Qué muestra"], [["Arriba", "Turno, fase y a quién le toca. El botón amarillo o claro es siempre el paso siguiente"], ["Izquierda", `Tu ${G.band.toLowerCase()}: Salud, quién puede actuar (punto de color), quién ya ha actuado y la orden de cada soldado`], ["Abajo", "La figura elegida y lo que puede hacer ahora mismo"]])}
    <h2>Un turno, paso a paso</h2>
    <ol><li>El director pulsa <b>Tirar iniciativa</b>. El orden vale para todo el turno.</li><li><b>${G.phases[0]}.</b> Se activa el ${G.leader.toLowerCase()} y hasta tres soldados a 3″${G.key === "fg1" ? "" : " y a la vista"}.</li><li><b>${G.phases[1]}.</b> Lo mismo con el ${G.second.toLowerCase()}.</li><li><b>Soldados.</b> Los que queden.</li><li><b>Criaturas.</b> De más a menos Salud.</li></ol>
    <h2>Activar una figura</h2>
    <p>Elígela y pulsa <b>Activar</b> o ${k("Mayús", "E")}. Tiene dos acciones, y al menos una es de movimiento. El segundo movimiento recorre la mitad. Los puntos de la barra inferior son las acciones que quedan. Con <b>Acabar</b>, o el mismo atajo, terminas.</p>
    <p><b>En grupo</b> activa a la vez a varias figuras juntas, para que se muevan antes de que actúe ninguna.</p>` },
  { id: "mover", t: "Moverse", c: "Mover", q: "Todos", x: "La plantilla mide, rodea muros y cobra el terreno.", h: (G, f, sg) => `
    ${f("mover", "El círculo pequeño es lo que alcanzas con este movimiento. El grande, el alcance de dos.", "ancha")}
    <p>Pulsa <b>Mover</b> o ${k("Mayús", "M")} y lleva el ratón al destino. La etiqueta dice cuánto gastas y cuánto tienes.</p>
    ${fila(["Tecla", "Acción"], [["Clic", "Termina ahí el movimiento"], [k("Mayús") + " + clic", "Añade un giro"], ["Clic derecho", "Deshace el último giro"], [k("Esc"), "Cancela sin gastar nada"]])}
    <p>También puedes <b>arrastrar la ficha</b>. Durante la partida cuenta como mover y sigue las mismas reglas.</p>
    <h2>Lo que calcula solo</h2>
    <ul><li>El camino rodea muros y figuras.</li><li>El terreno difícil y trepar cuestan el doble.</li><li>Al pasar a 1″ de un enemigo, este puede forzar el combate.</li><li>Las caídas de 3″ o más causan 1,5 de daño por pulgada.</li><li>En agua profunda se tira natación.</li><li>Quien sale por el borde deja la partida y asegura lo que lleve.</li></ul>
    <p><b>¡Corre!</b> mueve 3″ sin penalizaciones y termina la activación.</p>
    <aside><b>Alturas.</b> Si una figura sube a un edificio, pon la elevación en su ficha de Foundry. La mesa no la deduce.</aside>` },
  { id: "combate", t: "Combate cuerpo a cuerpo", c: "Combate", q: "Todos", x: "Cada uno tira, gana el total más alto y se resta la Armadura.", h: (G, f, sg) => `
    <p>Con un enemigo en contacto, pulsa <b>Combatir</b> o ${k("Mayús", "F")}.</p>
    ${f("chat", "El chat enseña el dado, cada modificador y el resultado.", "lado")}
    <ol><li>Los dos tiran 1d20 y suman su Combate.</li><li>Cada aliado que apoya da +2. Los apoyos de un lado y otro se anulan.</li><li>Gana el total más alto. El daño es ese total, más el arma, menos la Armadura del rival.</li><li>El ganador elige: empujar 1″, retroceder o seguir trabado. Los botones salen en la propia tarjeta.</li></ol>
    <p>Si el resultado es un empate, los dos se hieren.</p>
    <h2>Críticos y heridas</h2>
    <p>Son reglas opcionales, activadas de serie. Un <b>20 natural</b> gana y ${G.key === "fg1" ? "dobla el daño" : "suma 5 de daño"}. ${sg ? "En Stargrave, con 4 de Salud o menos, la figura siempre queda herida:" : "Con 4 de Salud o menos, la figura queda herida:"} una sola acción y −2 a sus tiradas.</p>
    <p>¿Quieres comprobar un resultado? Repítelo en <a href="#${G.key}-calculo">Cómo hace las cuentas</a>.</p>` },
  { id: "disparo", t: "Disparar", c: "Disparo", q: "Todos", x: "Cobertura y figuras interpuestas, medidas sobre la mesa.", h: (G, f, sg) => `
    <p>Pulsa <b>Disparar</b> o ${k("Mayús", "D")}. La lista muestra solo los blancos posibles, con su distancia y su cobertura.</p>
    <p>El tirador hace 1d20 + Disparo. El blanco, 1d20 + Combate más lo que le proteja:</p>
    ${fila(["Al blanco", "Suma"], [["Cobertura ligera", "+2"], ["Cobertura pesada", "+4"], ["Cada obstáculo o figura en medio", "+1"], ["El tirador se ha movido", "+1"], ["Es un objetivo grande", "−2"], ...(sg ? [["Está aturdido", "+2"], ["El tirador acaba de desencasquillar", "+1"]] : [])])}
    <p>Disparar a un combate elige el blanco al azar entre los que están trabados.</p>
    ${sg ? `<h2>Armas que se encasquillan</h2><p>Con un 1 natural, el arma se encasquilla. Aparece el botón <b>Recargar</b>: gasta una acción, que puede sustituir al movimiento.</p><h2>Granadas y lanzallamas</h2><p>Las granadas piden un punto y una tirada de Disparo (NO 12). El lanzallamas usa la plantilla del manual y afecta a todo lo que toca.</p>` : `<h2>Ballestas</h2><p>Cargar y disparar son dos acciones. El botón <b>Recargar</b> aparece cuando hace falta y puede sustituir al movimiento.</p>`}
    <p>Con el ajuste <b>Disparo rápido</b>, si solo hay un blanco posible, dispara sin preguntar.</p>` },
  { id: "magia", t: "Hechizos", ts: "Poderes", c: "Hechizos", cs: "Poderes", q: "Jugador", x: "Tirada, coste en Salud y efecto en la mesa.", xs: "Tirada, tensión y efecto en la mesa.", h: (G, f, sg) => `
    <p>Usa el botón <b>${sg ? "Poder" : "Lanzar"}</b>, ${k("Mayús", "H")} o la propia ficha. Primero eliges ${G.power.toLowerCase()} y blanco. Después se tira 1d20 contra la ${G.cn.toLowerCase()}.</p>
    ${sg ? `<ul><li>Si falta poco, puedes <b>esforzarte</b>: un punto de Salud por cada +1.</li><li>Al activarse, el ${G.leader.toLowerCase()} pierde tanta Salud como la <b>tensión</b> del poder.</li><li>Algunos poderes empeoran con armadura. El sistema aplica esa <b>interferencia</b>.</li></ul>` : `<ul><li>Si falta poco, puedes <b>potenciar</b>: un punto de Salud por cada +1.</li><li>Fallar por mucho duele: 1 de daño si faltan 5 o más, 2 si faltan 10 y 5 si faltan 20.</li><li>Si el hechizo se resiste, la víctima tira Voluntad contra tu tirada de lanzamiento.</li></ul>`}
    <p>Los efectos que duran quedan en la ficha y en la mesa: muros, niebla, runas, criaturas invocadas. Se retiran solos cuando toca.</p>
    <h2>Fuera de la partida</h2>
    <p>Los ${G.powers.toLowerCase()} marcados <b>Antes de la partida</b> o <b>Tras la partida</b> se lanzan desde la hoja de ${G.band.toLowerCase()}, en las pestañas Antes y Después.</p>
    ${sg ? "" : "<p>Un pergamino de un hechizo de antes o de después se usa desde la bóveda. Si conoces el hechizo y fallas, el sistema te ofrece gastarlo.</p>"}
    <h2>Los que piden algo más</h2>
    ${sg ? fila(["Poder u objeto", "Cómo se usa"], [["Trance místico", "En Antes. Si sale bien, eliges otro poder y se tira en el momento"], ["Parche, virus, lanzagarfios, cargador, inversor y distorsionador", "Con el botón <b>Objeto</b> de la barra o <b>Usar</b> en la ficha"], ["Cable con garfio", "Cuando un enemigo pasa a 3″, el chat ofrece forzar el combate"], ["Jaula para arma", "Desde la bodega: eliges el arma"], ["Taquilla de armas", "Al pulsar <b>Preparar</b> eliges soldado y arma"]]) : fila(["Hechizo u objeto", "Cómo se usa"], [...(G.key === "fg1" ? [["Revelar Secreto y Oro de los Tontos", "Al lanzarlos, el chat ofrece <b>Colocar el tesoro</b>. Hazlo con la banda ya desplegada"], ["Cinto repelente", "Los animales tiran Voluntad solos al acercarse a 3″"]] : [["Revelar Secreto", "Al abrir un tesoro, el sistema ofrece tirar otra vez y elegir"], ["Poción de preservación", "Desde la bóveda. La ficha muestra las partidas que quedan"]]), ["Imbuir Encantamiento", "En Después. Eliges el arma o armadura y la pieza mágica va a la bóveda"], ["Trascendencia", "Con los ocho hechizos de tu escuela, usa desde la bóveda un grimorio encontrado de ella"]])}
    <p>El botón <b>Cancelar</b> de la barra retira los ${G.powers.toLowerCase()} propios que su texto permite cancelar.</p>` },
  { id: "tesoro", t: "Tesoros", ts: "Botín", c: "Tesoros", cs: "Botín", q: "Todos", x: "Cogerlo es fácil. Sacarlo de la mesa, no tanto.", h: (G, f, sg) => `
    <p>Junto a un contador y sin enemigos a 1″, pulsa <b>${sg ? "Desbloquear" : "Recoger"}</b> o ${k("Mayús", "R")}.</p>
    ${sg ? `<p>El botín está cerrado. Se abre con una tirada de Voluntad (NO 14). El deck suma +6 en el botín de datos y las ganzúas, +6 en el físico. Una vez abierto, otra acción lo recoge.</p>` : ""}
    <ul><li>Quien carga ${sg ? "botín físico" : "un tesoro"} se mueve a la mitad${sg ? " y sufre −1 a Combate y a Disparo" : ""}.</li><li>Los animales no pueden cogerlo.</li><li>Si la figura cae, lo suelta ahí mismo.</li><li>Al salir por el borde, queda <b>asegurado</b>: lo abrirás al acabar.</li></ul>
    ${sg ? "" : `<h2>Encuentros aleatorios</h2><p>Con ese ajuste activado, al coger un tesoro por primera vez se tira 1d20. Con ${G.key === "fg1" ? "16" : "10"} o más aparece una criatura por un borde.</p>`}` },
  { id: "criaturas", t: "Criaturas", c: "Criaturas", q: "Director", x: "Tres formas de llevarlas, siempre con las reglas del manual.", h: (G, f, sg) => `
    <p>Elige en los ajustes cómo se comportan:</p>
    ${fila(["Modo", "Qué pasa"], [["Automáticas", "Se mueven y atacan solas, una detrás de otra"], ["Asistidas", "El sistema se para antes de cada una hasta que confirmes"], ["Manuales", "Las llevas tú como a cualquier figura"]])}
    <h2>Cómo deciden</h2>
    <ol><li>Si están trabadas, combaten.</li><li>Si tienen arma y blanco, disparan.</li><li>Si ven a alguien${G.key === "fg1" ? " a 10″ o menos" : ""}, van a por el más cercano.</li><li>Si no, ${sg ? "avanzan hacia el punto objetivo del escenario o vagan al azar" : "vagan en una dirección al azar"}.</li></ol>
    <p>Las que tienen <b>Manada</b> se activan juntas. Los rasgos especiales se aplican solos: consulta la lista en <a href="#${G.key}-datos-rasgos">Rasgos</a>.</p>
    <h2>Añadir criaturas</h2>
    <p>En la mesa de guerra, <b>Colocar criatura</b> pone una donde pulses y <b>Encuentro aleatorio</b> tira en la tabla. También puedes arrastrarlas desde el compendio Criaturas.</p>
    <p>¿Van demasiado despacio? Activa <b>Criaturas veloces</b>. Y con <b>Automática</b>, en la barra inferior, haces que actúe una sola.</p>` },
  { id: "ordenes", t: "Aliados y órdenes", c: "Órdenes", q: "Jugador", x: "Deja que los soldados cumplan un plan mientras llevas al líder.", h: (G, f, sg) => `
    ${f("squad", "El punto de color indica quién puede actuar ahora.", "lado")}
    <p>En el panel de la izquierda, cada soldado puede tener una orden:</p>
    ${fila(["Orden", "Qué hace"], [["Escoltar", `Se queda a 3″ del ${G.leader.toLowerCase()} y ataca a quien tenga a tiro`], [sg ? "Tesoro" : "Tesoro", `Va al contador libre más cercano, lo coge y lo saca de la mesa`], ["Atacar", "Carga contra el enemigo más cercano o le dispara"], ["Aguantar", "No se mueve. Combate y dispara desde donde está"], ["Retirarse", "Sale por el borde más cercano"]])}
    <p><b>Cumplir órdenes</b>, o ${k("Mayús", "O")}, activa seguidas a todas las figuras listas que tengan una. <b>Orden general</b> da la misma a todos.</p>
    <p>Siguen los mismos límites que tú: acciones, alcance y máximo de tres soldados con cada líder. Si una orden no va bien, elige la figura y llévala a mano.</p>
    <aside><b>No es una regla del manual.</b> Es una ayuda para que los turnos con ocho soldados no se hagan largos.</aside>` },
  { id: "despues", t: "Después de la partida", c: "Después", q: "Jugador", x: "Heridas, experiencia, cofres y compras, en orden.", h: (G, f, sg) => `
    ${f("despues", "Un punto junto a Después avisa de que queda algo pendiente.", "ancha")}
    <p>Al terminar, la pestaña <b>Después</b> de la hoja de ${G.band.toLowerCase()} lleva la secuencia:</p>
    <ol><li><b>Heridas y muertes.</b> Una tirada por cada figura que quedó con Salud 0.</li><li><b>${G.powers} posteriores.</b></li><li><b>Experiencia.</b> Casi todo viene contado. Añade a mano lo propio del escenario con <i>Experiencia del escenario</i>, cobra y sube de nivel.</li><li><b>${G.loot}.</b> Abre cada contador asegurado.</li><li><b>Compras.</b> Vende, compra y recluta.</li><li><b>Cerrar la partida.</b> Se marchan los temporales y se entierra a los muertos.</li></ol>
    <h2>Subir de nivel</h2>
    <p>Cada 100 puntos dan un nivel. ${sg ? "Subes al capitán o al primer oficial, y la mejora la marca el nivel. El primer oficial debe quedar al menos cinco niveles por debajo." : `Puedes mejorar una característica, bajar la dificultad de un hechizo o aprender uno nuevo si tienes su grimorio.${G.key === "fg2" ? " El sistema lleva la cuenta de lo que ya has mejorado tras esta partida." : ""}`}</p>
    <h2>Antes de la siguiente</h2>
    <p>En la pestaña <b>Antes</b>, pulsa <b>Preparar</b>. Restablece la Salud y los usos, y cobra tratamientos${sg ? " y el mantenimiento de las armaduras de combate" : ""}.</p>` },
  { id: "campana", t: "Campañas y misiones", c: "Campaña", q: "Director", x: "Misiones encadenadas que se abren según el resultado.", h: (G, f, sg) => `
    ${f("campana", "Cada misión se abre según cómo acabó la anterior.", "ancha")}
    <p>${k("Mayús", "P")} abre la campaña. Los jugadores ven el mapa y la crónica, pero no las misiones secretas ni la edición.</p>
    <ol><li>Pulsa <b>Editar</b> y da nombre a la aventura.</li><li><b>Añadir misión</b> y escribe el encargo, el escenario y la recompensa.</li><li>En <b>Se abre después de</b>, marca de cuáles depende y con qué resultado.</li><li><b>Terminar edición</b> y, cuando toque, <b>Jugar esta misión</b>. La mesa de guerra se prepara sola.</li><li>Al terminar, anota el resultado y pulsa <b>Cerrar la misión</b>. Se reparten las recompensas y se abre el camino siguiente.</li></ol>` },
  { id: "taller", t: "Taller de mapas y escenarios", c: "Taller", q: "Director", x: "Tu propia mesa, con reglas en cada pieza.", h: (G, f, sg) => `
    ${f("taller", "Cada miniatura es la pieza tal como se verá.", "lado")}
    <p>${k("Mayús", "T")} abre el taller, con dos pestañas.</p>
    <h2>Mapa</h2>
    <p>Elige tamaño y suelo, o pon tu propia imagen. <b>Generar</b> reparte escenografía según el plano: ruinas dispersas, barrio, plaza, canal o recinto. <b>Simétrico</b> repite cada pieza enfrente.</p>
    <p>Para colocar a mano, elige una pieza y pulsa en la mesa:</p>
    ${fila(["Tecla", "Acción"], [[k("R"), "Gira"], [k("+") + " " + k("−"), "Cambia el tamaño"], [k("Esc"), "Termina"]])}
    <p>Las piezas son dibujos de Foundry con reglas dentro. Se mueven con la herramienta de dibujo. Los adornos (${sg ? "generadores, tuberías, neumáticos" : "barriles, hogueras, obeliscos"}) no afectan al juego.</p>
    <h2>Escenarios</h2>
    <p>Escribe la preparación, las reglas y la experiencia, y guarda la mesa abierta tal como está. Puedes añadir <b>sucesos</b>: cuándo ocurren, con qué tirada, qué aparece y dónde. Los tuyos salen junto a los del manual y se pueden exportar a un archivo.</p>` },
];
const ATAJOS = [["E", "Activar la figura o acabar su activación"], ["M", "Mover"], ["F", "Combatir"], ["D", "Disparar"], ["H", "Lanzar un hechizo o activar un poder"], ["R", "Recoger o desbloquear"], ["O", "Cumplir las órdenes de los aliados"], ["C", "Creador de banda"], ["P", "Campaña"], ["G", "Mesa de guerra (director)"], ["T", "Taller de mapas (director)"]];
const DUDAS = [
  ["No puedo activar a una figura", "Mira la barra superior: quizá no es su fase o su turno. En las dos primeras fases solo se activan el líder y los soldados que estaban a 3″ al empezar. Pasa el ratón por encima de Activar para leer el motivo."],
  ["La figura no llega aunque parece cerca", "El terreno difícil y trepar cuestan el doble, y el segundo movimiento es la mitad. La etiqueta de la plantilla muestra el coste real."],
  ["El muro se ve, pero no corta el paso", "Los adornos no tienen reglas. Usa piezas de Construcciones u Obstáculos, o muros de Foundry, que también cuentan."],
  ["Mi mapa tiene otra escala", "Abre la mesa de guerra y pulsa Ajustar escala. Una pulgada debe ocupar 100 píxeles."],
  ["Las criaturas no se mueven", "Revisa el ajuste Criaturas. En modo asistido esperan a que confirmes y en manual las llevas tú."],
  ["He gastado una acción por error", "El director puede recolocar la ficha a mano y corregir Salud y estados en la hoja. No hay un botón de deshacer."],
  ["Un jugador no puede mover a sus soldados", "Dale permiso de propietario sobre la hoja de banda. Pasa solo a sus miembros."],
  ["Ha salido un aviso rojo de error", "Pulsa F12, copia la primera línea que empieza por «Frostgrave» y envíala con Ajustes → Soporte."],
];
const HALLAZGOS = {
  corregidos: [["sg", "Hoja del vacío", "El manual prohíbe usar armas de más de un hueco mientras está activa. Faltaba en el texto y en las reglas. Ya se aplica."], ["fg1 fg2 sg", "Texto de las armas especiales", "La pistola de alcance 14″ decía 10″, y ninguna explicaba su mejora. Solo fallaba el texto: la partida usaba el valor bueno."],
    ["fg1 fg2", "Pergaminos de antes y después de la partida", "No se podían usar en ningún sitio. Ahora se usan desde la bóveda."],
    ["fg1 fg2 sg", "Hechizos y poderes personales", "Dejaban elegir a un aliado en contacto. Ahora solo afectan a quien los lanza."],
    ["fg1 fg2", "Plaga de Insectos", "En la primera edición afecta a todos, sin inmunes. En la segunda no baja de +0 a los que están cerca."],
    ["fg1 fg2", "Bola Elemental", "Solo admite enemigos y no apunta a quien esté tapado en parte por otra figura."],
    ["fg2", "Posesión", "Ya no se puede lanzar sobre mago, aprendiz ni demonios."],
    ["fg2", "Petrificar", "Impide de verdad lanzar Saltar sobre el blanco."],
    ["fg2", "Animar Constructo", "Uno grande cuenta para el máximo de especialistas."],
    ["fg1 fg2 sg", "Cancelar hechizos propios", "El texto lo permitía, pero faltaba el botón."],
    ["fg1 fg2 sg", "Posición de las figuras al moverse", "Contacto, combate forzado, empujones y altura se calculaban a mitad de la animación. Ahora usan la posición final."],
    ["fg1 fg2 sg", "Ventana de campaña", "No se abría en Foundry 14."],
    ["fg1 fg2 sg", "Mesa para los jugadores", "Al empezar la partida, la mesa se activa para todos."],
    ["fg1 fg2 sg", "Más de cuatro bandas en el mundo", "Montar todo fallaba. Ahora se marcan solo las dos primeras y se avisa si marcas más de cuatro."],
    ["fg2 sg", "Cuatro escenarios", "Los respiraderos, La mina celeste, La valla rota y El buque de guerra a la deriva tenían reglas menores sin citar."]],
  mano: [
    ["fg1 fg2 sg", "Interacciones propias de un escenario", "Beber del pozo, abrir una puerta o caer por un agujero. La regla está en la mesa de guerra y la tirada, en el botón Tirada."],
    ["fg1 fg2 sg", "Experiencia del escenario", "Se añade en la pestaña Después."],
    ["fg2", "Anillo de transferencia", "El manual no dice qué hace."],
  ],
  lecturas: [
    ["fg1", "Resplandor", "El texto da el +3 al blanco contra disparos. Se aplica tal cual, aunque parece al revés."],
    ["fg1", "Pies Ligeros, Reflejos Rápidos y Maldición", "La dificultad cambia entre el capítulo de magia y las cartas. Se usa la del capítulo."],
    ["fg2 sg", "Lesiones permanentes", "El 6 aparece en dos filas. Se lee como brazo aplastado."],
    ["fg2", "Casas embrujadas", "El 17 aparece en dos filas. El espectro sale con 18-20."],
    ["fg2", "Encuentro de nivel 2, fila 9", "Dice «Ice Spiders» sin cantidad. Sale una."],
    ["fg2", "Anillo de transferencia", "Está en la tabla, pero el manual no describe su efecto."],
    ["sg", "Sentrabot y Warbot", "El manual no da el alcance de sus armas. Se usan 12″ y 24″."],
    ["sg", "Escudo normal", "Está en la tabla de armaduras, pero el manual dice que no aporta nada. No se ha incluido."],
    ["fg1 fg2 sg", "Empates de iniciativa", "Se resuelven al azar en lugar de repetir la tirada."],
  ],
};
const PRUEBAS = [
  ["Instalación", ["Se instala desde el manifiesto en Foundry 14", "Se abre un mundo sin errores en la consola (F12)", "Los ocho compendios se abren y tienen contenido", "Al cambiar la ambientación cambian barras, chat y dados"]],
  ["Banda", ["Sorpréndeme crea una banda y sus fichas", "Las hojas bajan con la rueda del ratón", "Un clic en una característica tira y sale en el chat", "Arrastrar un objeto de la bóveda a una ficha lo entrega"]],
  ["Mesa", ["Montar todo crea la escena, los contadores y el despliegue", "La escenografía se ve con sombra y suelo de ruina", "Al mover y girar una pieza, su imagen la sigue", "Generar funciona con los cinco planos"]],
  ["Partida", ["Iniciativa y paso de fases", "La plantilla de movimiento mide y rodea muros", "Arrastrar una ficha gasta su movimiento", "Combate, empujón y daño", "Disparo con cobertura", "Un hechizo o poder con efecto en la mesa", "Recoger un contador y sacarlo por el borde", "Las criaturas automáticas actúan", "Cumplir órdenes mueve a los soldados"]],
  ["Con jugadores", ["Un jugador solo mueve lo suyo", "Las tarjetas del chat se ven igual para todos", "Las peticiones de resistencia llegan al dueño de la figura"]],
  ["Después", ["Heridas, experiencia y botín se resuelven sin errores", "Cerrar la partida deja la banda lista", "La campaña abre la misión siguiente"]],
];
