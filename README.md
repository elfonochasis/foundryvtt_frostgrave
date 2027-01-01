[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/B0B83H7BQ)

# Frostgrave y Stargrave para Foundry VTT

> **No oficial.** Sistema hecho por un aficionado, sin relación con la editorial. *Frostgrave y Stargrave* y sus textos pertenecen a sus autores y editoriales; para jugar necesitas los manuales originales. El sistema lo recuerda al iniciar un mundo.

[![Última versión](https://img.shields.io/github/v/release/elfonochasis/foundryvtt_frostgrave?label=versi%C3%B3n)](https://github.com/elfonochasis/foundryvtt_frostgrave/releases/latest)
![Foundry v13–v14](https://img.shields.io/badge/Foundry-v13%20%E2%80%93%20v14-orange)
[![Descargas](https://img.shields.io/github/downloads/elfonochasis/foundryvtt_frostgrave/total?label=descargas)](https://github.com/elfonochasis/foundryvtt_frostgrave/releases)

Sistema **no oficial** para jugar a *Frostgrave* (1.ª y 2.ª edición) y *Stargrave* en Foundry VTT 14, compatible con la 13. Hacen falta los manuales: aquí solo hay valores de juego y resúmenes breves.

## Capturas

<p align="center"><img src="docs/capturas/figura-fg2.webp" alt="Frostgrave: hoja de mago y de soldado" width="720"></p>
<p align="center"><img src="docs/capturas/banda-sg.webp" alt="Stargrave: hoja de tripulación" width="440"> <img src="docs/capturas/figura-sg.webp" alt="Stargrave: capitana y especialista" width="440"></p>

## Instalar

En Foundry: **Sistemas de juego → Instalar sistema → URL del manifiesto**

```
https://github.com/elfonochasis/foundryvtt_frostgrave/releases/latest/download/system.json
```

## Primera partida

1. En los ajustes del sistema, elige la **ambientación**. Cambia la interfaz, el chat y los dados; cada hoja conserva el aspecto de su propio juego.
2. Cada jugador abre el **creador de banda** (`Mayús + C`). Lleva la cuenta del dinero, los huecos, las escuelas o trasfondos y los límites de especialistas. *Sorpréndeme* monta una banda válida al azar.
3. El director abre la **mesa de guerra** (`Mayús + G`), elige escenario y pulsa *Montar todo*: crea la mesa a escala, reparte escenografía, coloca los tesoros a las distancias del manual y despliega las bandas. También puede hacerse paso a paso.
4. **Empezar la partida**. La barra superior marca turno y fase; la inferior, lo que puede hacer la figura elegida; el panel de la izquierda, el estado de tu banda.
5. Al terminar, la pestaña **Después** de la hoja de banda lleva la secuencia completa.

| Atajo | Acción |
|---|---|
| `Mayús + E` | Activar la figura o acabar su activación |
| `Mayús + M` | Mover |
| `Mayús + F` | Combatir |
| `Mayús + D` | Disparar |
| `Mayús + H` | Lanzar un hechizo o activar un poder |
| `Mayús + R` | Recoger tesoro o desbloquear botín |
| `Mayús + C` | Creador de banda |
| `Mayús + O` | Cumplir las órdenes de los aliados |
| `Mayús + P` | Campaña |
| `Mayús + G` | Mesa de guerra (director) |
| `Mayús + T` | Taller de mapas y escenarios (director) |

## Guía y repaso de los datos

También se lee en la web: <https://elfonochasis.github.io/foundryvtt_frostgrave/>. GitHub Pages la sirve desde `main` y se actualiza con cada commit.

El botón **Guía** de la pestaña de actores la abre en una ventana de Foundry. Viaja con el sistema (`wiki/`) y funciona sin conexión:

- **Aprender**: quince capítulos, de instalar a crear tus mapas, con capturas de cada ambientación.
- **Datos**: todos los perfiles, hechizos, objetos, escenarios y tablas, con su página del manual. Cada uno se puede marcar como correcto o con error.
- **Revisión**: avance, dudas del manual, lo corregido, pruebas pendientes y un informe para copiar.

## Qué automatiza

- **Turno**: iniciativa, fases, activación en grupo a 3″, acciones restantes y figuras pendientes.
- **Movimiento**: plantilla con alcance, recorrido, coste de terreno difícil, escalada y rodeo de muros. `Mayús + clic` añade giros. Arrastrar una ficha durante la partida cuenta como mover, con las mismas reglas. Combate forzado a 1″, saltos, caídas y salida de la mesa.
- **Combate y disparo**: apoyos, cobertura y figuras interpuestas medidas sobre la mesa, disparos contra combates en curso, críticos, heridas, empujones, granadas, lanzallamas y armas encasquilladas.
- **Hechizos y poderes**: tirada, potenciación o esfuerzo, daño por fallo, tensión, resistencias, efectos, invocaciones y zonas. Los que se usan antes o después de la partida se lanzan desde la hoja de banda.
- **Criaturas**: el director elige entre automáticas, asistidas (de una en una) o manuales. Las automáticas siguen el orden de prioridades de cada manual, con manadas, puntos objetivo y encuentros aleatorios.
- **Escenarios**: 20 de la 2.ª edición, 10 de la 1.ª y 10 de Stargrave, con sus piezas, sucesos y experiencia.
- **Tesoros**: recoger, soltar, asegurar, desbloquear, tirar en las tablas, guardar en la bóveda, repartir, vender y comprar.
- **Campaña**: supervivencia, lesiones, experiencia, niveles, bases, recursos y mejoras de la nave, reclutamiento y sucesión del líder.

Con [Dice So Nice](https://foundryvtt.com/packages/dice-so-nice) cada ambientación tiene sus propios dados.

## Aliados y órdenes

El panel de la izquierda lista tu banda con su Salud, quién puede activarse ahora (punto de color) y quién ya ha actuado. A cada soldado se le puede dar una orden: *escoltar*, *tesoro*, *atacar*, *aguantar* o *retirarse*. **Cumplir órdenes** activa seguidas a las figuras listas que tengan una, con las mismas reglas y límites que a mano. Las órdenes son una ayuda del sistema, no una regla del manual.

Si varios jugadores comparten banda, el director reparte las figuras en la columna *La lleva* de la hoja de banda.

## Taller de mapas y escenarios

- **Mapa**: mesas de 2 a 6 pies, también rectangulares, con tres suelos renderizados por ambientación o tu propio mapa. Cinco planos para generar escenografía (ruinas dispersas, barrio, plaza, canal y recinto), con opción de simetría. Catorce piezas de reglas y varios adornos que no afectan al juego (barriles, hogueras, obeliscos, tuberías…) para colocar a mano: `R` gira, `+` y `−` cambian el tamaño, `Esc` termina.
- **Escenarios**: escribe preparación, reglas y experiencia, guarda la mesa abierta tal como está y añade sucesos (cuándo, con qué tirada, qué aparece y dónde). Los tuyos salen junto a los del manual y se exportan a un archivo.

Las piezas son dibujos con reglas dentro. Se mueven con la herramienta de dibujo. Los muros de Foundry también cortan el paso y la visión.

## Campañas

`Mayús + P` abre la campaña: aventuras formadas por misiones encadenadas, que se abren según el resultado de las anteriores y pueden mantenerse en secreto. *Jugar esta misión* prepara la mesa de guerra. Al terminar la partida se anota el resultado, se reparten las recompensas y se abre el camino siguiente. Los jugadores ven el mapa y la crónica, sin editar.

## Ficha de figura

Cada una sigue el lenguaje gráfico de su manual: hoja de mago impresa en Frostgrave 1, portada helada y página de piedra en Frostgrave 2, chapa y pantalla en Stargrave. Cada punto de Salud es una pieza: un clic deja la Salud en ese punto. Un clic en una característica la tira, y en el nombre de un objeto o hechizo lo cuenta en el chat. ▼ y ▲ indican que el valor actual difiere del base. El criterio visual está en `DESIGN.md` y la procedencia del arte, en `assets/ficha/CREDITOS.md`.

## Escala

Todo se mide en pulgadas a 100 píxeles por pulgada. Las peanas son de 32 mm (1,25″), el máximo que admiten los manuales, porque se ven mejor; en los ajustes se pueden bajar a 28 o 25 mm. Con un mapa propio a otra escala, el taller avisa y ofrece *Ajustar escala*.

## Qué resuelve la mesa

- Las alturas de los edificios: pon la elevación en la ficha. Se juega con cuatro bandas como mucho, una por borde.
- Las interacciones propias de cada escenario que no son una tirada (beber del pozo, tirar de una palanca): el texto está en la mesa de guerra y la tirada, en el botón *Tirada*.
- La experiencia del escenario, que se añade a mano desde la pestaña *Después*.

## Lecturas del manual

- **Resplandor (1.ª ed.)**: el texto da el +3 al blanco contra disparos. Se aplica tal cual.
- **Pies Ligeros, Reflejos Rápidos y Maldición (1.ª ed.)**: la dificultad cambia entre el capítulo de magia y las cartas. Se usa la del capítulo.
- **Lesiones permanentes (2.ª ed. y Stargrave)**: el 6 aparece en dos filas. Se lee como brazo aplastado.
- **Casas embrujadas (2.ª ed.)**: el 17 aparece en dos filas. El espectro sale con 18-20.
- **Anillo de transferencia (2.ª ed.)**: está en la tabla sin descripción, así que no tiene efecto. Todos los demás hechizos, poderes y objetos se resuelven solos.
- **Sentrabot y Warbot (Stargrave)**: el manual no da el alcance de sus armas. Se usan 12″ y 24″.
- **Escudo normal (Stargrave)**: está en la tabla de armaduras, pero el manual dice que no aporta nada. No se incluye.
- **Empates de iniciativa**: se resuelven al azar en lugar de repetir la tirada.

## Traducir

Todo el texto del sistema está en `lang/es.json`. Para traducirlo, copia ese archivo como `lang/xx.json` (con el código del idioma), traduce los textos sin tocar las claves ni lo que va entre llaves, como `{nombre}`, y añádelo a `languages` en `system.json`. Los pasos y detalles están en la [wiki](https://github.com/elfonochasis/foundryvtt_frostgrave/wiki/Traducir). Las traducciones son bienvenidas como *pull request*.

## Desarrollo

```
npm ci
npm test
npm run build:packs
npm run wiki
```

`npm run wiki` regenera `wiki/datos.js` a partir de `module/data`. Hazlo cada vez que cambies un dato: una prueba avisa si se te olvida.

Cada commit en `main` pasa las pruebas, compila los compendios y publica una versión nueva. `node tools/build_icons.mjs <carpeta>` regenera iconos y fichas a partir del [repositorio de game-icons](https://github.com/game-icons/icons); `python3 tools/scenery.py` y `python3 tools/grounds.py`, la escenografía y los suelos en 3D (necesitan `bpy` y los originales de `assets/terreno/CREDITOS.md`); `python3 tools/build_sheet_art.py <carpeta>`, el arte de fichas y ventanas a partir de los originales de `assets/ficha/CREDITOS.md`.

Las capturas de `docs/capturas` se generan sin Foundry, con las plantillas reales y los datos de los compendios: `npm install --no-save handlebars jsdom playwright` y `node tools/capturas/capturar.mjs` (Chrome o Chromium; ruta en `CHROME` si no se encuentra). Qué se captura está en `tools/capturas/capturas.config.mjs`.

## Créditos

Iconos de [game-icons.net](https://game-icons.net) (CC BY 3.0, autores en `icons/CREDITOS.md`). Tipografías con licencia SIL OFL en `fonts/`. *Frostgrave* y *Stargrave* son obras de Joseph A. McCullough publicadas por Osprey Games; este proyecto no está afiliado a ellos.
