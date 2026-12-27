[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/B0B83H7BQ)

# Frostgrave y Stargrave para Foundry VTT

[![Última versión](https://img.shields.io/github/v/release/elfonochasis/foundryvtt_frostgrave?label=versi%C3%B3n)](https://github.com/elfonochasis/foundryvtt_frostgrave/releases/latest)
![Foundry v13–v14](https://img.shields.io/badge/Foundry-v13%20%E2%80%93%20v14-orange)
[![Descargas](https://img.shields.io/github/downloads/elfonochasis/foundryvtt_frostgrave/total?label=descargas)](https://github.com/elfonochasis/foundryvtt_frostgrave/releases)

Sistema **no oficial** para jugar a *Frostgrave* (1.ª y 2.ª edición) y *Stargrave* en Foundry VTT 14, compatible con la 13. Hacen falta los manuales: aquí solo hay valores de juego y resúmenes breves.

## Instalar

En Foundry: **Sistemas de juego → Instalar sistema → URL del manifiesto**

```
https://github.com/elfonochasis/foundryvtt_frostgrave/releases/latest/download/system.json
```

## Primera partida

1. En los ajustes del sistema, elige la **ambientación**. Cambia la interfaz, el chat y los dados; cada hoja conserva el aspecto de su propio juego.
2. Cada jugador abre el **creador de banda** (`Mayús + C`). Lleva la cuenta del dinero, los huecos, las escuelas o trasfondos y los límites de especialistas. *Sorpréndeme* monta una banda válida al azar.
3. El director abre la **mesa de guerra** (`Mayús + G`): crea la escena a escala (100 píxeles = 1″), reparte escenografía, elige o sortea el escenario, coloca los tesoros a las distancias del manual y despliega las bandas.
4. **Empezar la partida**. La barra superior marca turno y fase; la inferior, lo que puede hacer la figura elegida.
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
| `Mayús + G` | Mesa de guerra (director) |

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

## Escenografía

Las piezas son dibujos con reglas dentro: muro alto, edificio, muro bajo, terreno difícil, maleza, agua y lava. Se mueven con la herramienta de dibujo. Los muros de Foundry también cortan el paso y la visión, así que sirve cualquier mapa propio.

## Qué resuelve la mesa

- El reparto de bordes con más de cuatro bandas y las alturas de los edificios: pon la elevación en la ficha.
- Las interacciones propias de cada escenario que no son una tirada (beber del pozo, tirar de una palanca): el texto está en la mesa de guerra y la tirada, en el botón *Tirada*.
- La experiencia del escenario, que se añade a mano desde la pestaña *Después*.

## Lecturas del manual

- **Resplandor (1.ª ed.)**: el texto da el +3 al blanco contra disparos. Se aplica tal cual.
- **Pies Ligeros, Reflejos Rápidos y Maldición (1.ª ed.)**: la dificultad cambia entre el capítulo de magia y las cartas. Se usa la del capítulo.
- **Lesiones permanentes (2.ª ed. y Stargrave)**: el 6 aparece en dos filas. Se lee como brazo aplastado.
- **Casas embrujadas (2.ª ed.)**: el 17 aparece en dos filas. El espectro sale con 18-20.
- **Anillo de transferencia (2.ª ed.)**: está en la tabla sin descripción, así que no tiene efecto automático.
- **Sentrabot y Warbot (Stargrave)**: el manual no da el alcance de sus armas. Se usan 12″ y 24″.
- **Empates de iniciativa**: se resuelven al azar en lugar de repetir la tirada.

## Desarrollo

```
npm ci
npm test
npm run build:packs
```

Cada commit en `main` pasa las pruebas, compila los compendios y publica una versión nueva. `node tools/build_icons.mjs <carpeta>` regenera iconos y fichas a partir del [repositorio de game-icons](https://github.com/game-icons/icons); `python3 tools/build_maps.py`, los tres tapetes.

## Créditos

Iconos de [game-icons.net](https://game-icons.net) (CC BY 3.0, autores en `icons/CREDITOS.md`). Tipografías con licencia SIL OFL en `fonts/`. *Frostgrave* y *Stargrave* son obras de Joseph A. McCullough publicadas por Osprey Games; este proyecto no está afiliado a ellos.
