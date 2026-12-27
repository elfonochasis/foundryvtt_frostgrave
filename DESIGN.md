# Diseño de la ficha de figura

Receta **terminal** en las tres ambientaciones, con objeto, fuente y composición propios. Los demás diálogos y ventanas siguen usando los temas de `styles/frostgrave.css`.

| | Stargrave | Frostgrave 2 | Frostgrave 1 |
|---|---|---|---|
| Objeto | Consola de tripulación | Espejo de hielo con runas | Registro de bajas a la luz de las brasas |
| Composición | Lateral fijo con las constantes | Simétrica, retrato en el centro | Renglones, características al pie |
| Fuente única | Share Tech Mono | Xanh Mono | Courier Prime |
| Viva / fondo | `#5ff5cb` / `#030d0b` | `#b4ebff` / `#050b13` | `#ffb347` / `#110904` |
| Alarma | `#ffb52e` | `#ff8672` | `#ff6a4d` |
| Salud | Bloques | Esquirlas | Palotes de cinco en cinco |
| Dificultad | `[10]` | Rombo en vídeo inverso | Cifra al margen |
| Título de sección | Vídeo inverso | Centrado entre líneas | Subrayado |

- **Tres intensidades** de un tono: `--raya` para líneas, `--tenue` y `--texto` para leer, `--viva` para nombres, cifras y lo activo. `--alarma` solo da malas noticias y nunca va sola: la acompañan ▼, vídeo inverso, `[x]` o texto.
- **Borde:** recto, 1 px, compartido entre celdas. En Frostgrave 1, doble en las divisiones principales.
- **Resplandor:** solo en el nombre.
- **Arte:** `assets/cabecera-*.svg` pasado a una tinta con `background-blend-mode`; `assets/terminal/anillo.svg`, dibujado para esta ficha. El retrato admite cualquier imagen: el CSS la pasa a la tinta del terminal.
- **Iconos:** game-icons.net, teñidos con `--tinte`.
- **Prohibido:** fondos en mosaico (también las líneas de barrido), tarjetas sueltas, textos de sistema inventados y texto de menos de 12 px.
