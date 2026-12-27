# Diseño de la ficha de figura

La referencia es **el manual de cada juego**: su estructura, sus tablas, sus materiales y su paleta. Se toma el lenguaje, no el arte: aquí no hay imágenes, logotipos ni tipografías de Osprey. Los demás diálogos y ventanas siguen usando los temas de `styles/frostgrave.css`.

| | Frostgrave 1 | Frostgrave 2 | Stargrave |
|---|---|---|---|
| Objeto | La Hoja de Mago impresa | La portada helada con una página encima | Chapa de nave con pantalla encastrada |
| Qué se ve en el manual | Página blanca con cenefa de lacería plateada, tablas de cabecera azulada, antetítulo teja, figuras en tinta | Cubierta de hielo azul con círculo de luz, esquinas dibujadas, cintillo azul biselado, recuadro de pergamino, cartas de hechizo con línea de puntos | Metal arañado, remaches a los lados del título, agujeros de bala, tablas petróleo, recuadros de transmisión |
| Composición | Una columna, todo en tablas contiguas | Columna de portada a la izquierda y página a la derecha | Pantalla arriba, tablas atornilladas debajo |
| Salud | Casillas; las perdidas, tachadas a lápiz rojo | Destellos del círculo de luz que rodea el retrato | Remaches; los perdidos, impactos |
| Retrato de serie | Silueta en tinta | Silueta clara dentro del círculo | Silueta en la pantalla |
| Títulos / datos | IM Fell English SC / Archivo Narrow | IM Fell English (cursiva y SC) / Archivo Narrow | Aldrich / Barlow Condensed |
| Fondo / tinta / acción | `#f7f9fd` / `#17161b` / `#174f80` | `#f1f1f0` / `#1a1a1c` / `#14497a` | `#cfd1d4` / `#15191c` / `#0b5a66` |
| Cabecera de tabla | `#c6cfe5` | sin barra, cursiva centrada | `#456673` |

- **Cifras:** las antiguas de IM Fell confunden 0 y 1 con letras. `unicode-range` las excluye y salen de Alegreya; las que se consultan jugando, de la fuente de datos.
- **Estados:** casilla marcada con aspa, además del color. Un valor modificado lleva ▼ o ▲ y el valor base.
- **Retrato propio:** se difumina en la página (fg1), se recorta en círculo (fg2) o llena la pantalla (sg).
- **Silueta:** un filtro SVG en la plantilla deja solo la figura de las fichas de `assets/tokens`.
- **Arte fijo, datos vivos:** ninguna imagen lleva texto, cifras ni botones. Procedencia en `assets/ficha/CREDITOS.md`.
- **Prohibido:** fondos en mosaico, arte generado por IA y texto de menos de 12 px.
- **Descartado:** terminal (1.2) y códice, nicho gótico y cartel (1.3). Eran objetos de otros mundos: ni el pergamino miniado ni el cartel retro aparecen en los manuales.
