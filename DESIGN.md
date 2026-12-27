# Diseño de la ficha de figura

Frostgrave es fantasía medieval y Stargrave es space opera. En las tres, **el retrato vive dentro de un objeto de su mundo**, y ese objeto es la única pieza protagonista. Los demás diálogos y ventanas siguen usando los temas de `styles/frostgrave.css`.

| | Frostgrave 1 | Frostgrave 2 | Stargrave |
|---|---|---|---|
| Objeto | Página de códice iluminado | Nicho gótico de la ciudad helada | Cartel de space opera |
| Pieza protagonista | Inicial miniada con el retrato dentro | Dosel de piedra con el retrato en el vano | Planeta (el retrato) con anillos sobre una nebulosa |
| Composición | Inicial a la izquierda, orla al margen | Simétrica alrededor del nicho | Cabecera panorámica con corte diagonal |
| Soporte | Vitela clara | Pizarra oscura, luz de velas | Azul noche liso |
| Títulos / datos | Grenze Gotisch / Alegreya | Pirata One / Alegreya Sans | Racing Sans One / Chakra Petch |
| Fondo / tinta / acción | `#ecdcbb` / `#2b190d` / `#96200f` | `#17212c` / `#dde8ee` / `#ffd079` | `#0c1230` / `#f5ead6` / `#ffa63d` |
| Segundo color | Azul `#1f3f94`, alternado como en los manuscritos | Piedra fría | Turquesa `#57d3cb` y crema, en franjas |
| Salud | Besantes de oro; vacíos, solo el contorno | Velas encendidas o apagadas | Celdas de energía inclinadas |
| Dificultad | Cifra de rúbrica roja o azul | Escudo de piedra | Círculo turquesa |
| Estado activo | Cinta roja | Placa rojiza | Píldora coral |

- **Arte fijo, datos vivos:** ninguna imagen lleva texto, cifras ni botones. Originales y licencias en `assets/ficha/CREDITOS.md`; recortes en `tools/build_sheet_art.py`.
- **Zona de lectura tranquila:** listas con separadores finos, sin tarjetas.
- **Los estados no dependen solo del color:** activo lleva ✕ y negrita; un valor modificado, ▼ o ▲ y el valor base.
- **Retrato:** las fichas de serie se ven enteras; una ilustración propia llena el hueco y se encuadra por arriba.
- **Iconos:** game-icons.net, en tinta sobre vitela y claros en las otras dos.
- **Prohibido:** fondos en mosaico, arte generado por IA, resplandores de adorno y texto de menos de 12 px.
- **Descartado:** la receta «terminal» de la 1.2. Un terminal no encaja en fantasía medieval, y en Stargrave resultaba más militar que aventurero.
