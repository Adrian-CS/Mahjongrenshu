# Imágenes de evaluación de «Desde foto» (de la revisión)

Imágenes **sintéticas** que con f8a8a82 se leen peor que con ee15263, o que fallan, con el recuadro automático
(`locate(model, img, handCandidates(img), n)`). Ninguna es una foto real ni contiene datos de nadie.

| Carpeta | Qué es | Imágenes |
|---|---|---|
| `c_app_clutter` | arte FluffyStuff, fondo con objetos y ondas | 4 |
| `c_red_persp` | cincos rojos, perspectiva | 11 |
| `c_uni_persp` | dibujo no visto (glifos Unicode de mahjong con FreeSerif), perspectiva | 15 |
| `app_desk` | capturas de la pantalla «Analizar» a 1280×800 (versión de la app de la primera revisión) | 14 |

`labels.json` de cada carpeta: por imagen, `codes` (de izquierda a derecha; `0p` = cinco rojo), `box`
(recuadro alineado con los ejes de la fila, `[x, y, ancho, alto]`, **no** las esquinas reales), `size`, y lo que
leyeron `read_ee15263` y `read_f8a8a82`.

Las originales eran RGBA sin comprimir; aquí van en JPEG calidad 90, así que alguna lectura puede variar un poco.

`tools/` son los scripts que las generaron (rutas absolutas de la sesión de revisión, hay que adaptarlas):
`gen.js` dibuja las filas y las capturas con Playwright; `distort.py` les aplica fondo, giro, perspectiva,
luz, desenfoque y JPEG.
