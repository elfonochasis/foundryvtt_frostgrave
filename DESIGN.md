# Diseño

La referencia es **el manual de cada juego**: su estructura, sus tablas, sus materiales y su paleta. Se toma el lenguaje, no el arte: aquí no hay imágenes, logotipos ni tipografías de Osprey. El criterio es el mismo en todo el sistema: `styles/frostgrave.css` guarda los temas y la base, `styles/ventanas.css` la estructura de ventanas, diálogos, chat y barras, y `styles/ficha.css` la ficha de figura.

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

## Ventanas, chat y barras

| | Frostgrave 1 | Frostgrave 2 | Stargrave |
|---|---|---|---|
| Ventana | Hielo blanco, cenefa en la cabecera | Marco de hielo y página de piedra encima | Chapa con cuatro remaches y cabecera en pantalla |
| Pestañas | Casillas de tabla | Lengüetas unidas a la página | Placas petróleo |
| Sección | Barra azulada | Cursiva | Mayúsculas con remache |
| Panel lateral | Blanco | Recuadro de pergamino | Chapa clara |
| Chat | Tabla con cabecera azulada | Página con cintillo biselado | Transmisión en pantalla oscura |
| Barras sobre el mapa | Hoja clara con doble filete | Hielo azul y oro | Pantalla oscura |
| Dado en el chat | Cuadrado a tinta | Hexágono de hielo | Placa petróleo |

Sobre el mapa, Frostgrave 2 y Stargrave invierten el tema: los mismos nombres de variable con valores oscuros. En listas y en el mapa las fichas conservan su color, porque ayuda a distinguirlas.

## Reglas

- **Cifras:** las antiguas de IM Fell confunden 0 y 1 con letras. `unicode-range` las excluye y salen de Alegreya; las que se consultan jugando, de la fuente de datos.
- **Estados:** casilla marcada con aspa, además del color. Un valor modificado lleva ▼ o ▲ y el valor base.
- **Retrato propio:** se difumina en la página (fg1), se recorta en círculo (fg2) o llena la pantalla (sg).
- **Silueta:** un filtro SVG en la plantilla deja solo la figura de las fichas de `assets/tokens`.
- **Arte fijo, datos vivos:** ninguna imagen lleva texto, cifras ni botones. Procedencia en `assets/ficha/CREDITOS.md`.
- **Prohibido:** fondos en mosaico, arte generado por IA y texto de menos de 12 px.
- **Descartado:** terminal (1.2) y códice, nicho gótico y cartel (1.3). Eran objetos de otros mundos: ni el pergamino miniado ni el cartel retro aparecen en los manuales.

## Guía (`wiki/`)

- **Portada:** la mesa de juego vista desde arriba. Los capítulos son los puntos de una ruta de movimiento, y tu ficha está en el último que leíste, con su círculo de alcance.
- **Páginas:** cabecera de cada manual (lacería, castillo de hielo, pantalla) y hoja tranquila debajo. Los datos van en filas, no en tarjetas.
- **Datos vivos:** nada se copia a mano. `datos.js` sale de `module/data` y la calculadora ejecuta `module/rules.mjs`.

## Mesa y escenografía

- **Todo es 3D renderizado desde arriba**, con materiales fotográficos: piedra, pizarra, teja, chapa, nieve, barro. Nada de rellenos planos ni contornos negros.
- **Escala:** 1 pulgada = 128 px en las piezas y 80 px en los suelos. El detalle se exagera (sillares de media pulgada) para que se lea con la mesa entera a la vista.
- **Luz:** casi cenital en la imagen, para que la pieza pueda girar; la sombra arrojada la calcula `module/scenery.mjs` siempre hacia abajo a la derecha y según la altura de reglas.
- **La imagen no manda:** movimiento, visión y cobertura usan el polígono. Los contornos irregulares son los mismos en `maps.mjs` y en `tools/scenery.py`.
- **Paleta:** Frostgrave 2, piedra fría y nieve; Frostgrave 1, deshielo, barro, hiedra y teja; Stargrave, chapa gris, óxido, azul y naranja con luces cian.
- **Suelos apagados y piezas con contraste**, para que las fichas y sus aros destaquen.
- **Composición:** las ruinas llevan interior, y los cascotes, muros bajos y adornos se agrupan alrededor de ellas. El centro y las franjas de despliegue quedan libres.
