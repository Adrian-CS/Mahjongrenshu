import type { Messages } from "./types";

/** The nanikiru problem screens: result, explanation, ukeire table, stats, timer and the hand analyser. */
export const practica: Messages = {
  // Result panel and mascot
  " o ": { en: " or ", ja: "か" },
  "¡Uy, se acabó el tiempo! Lo mejor era cortar {tiles}: {n} tiles útiles.": {
    en: "Oops, time's up! The best was to cut {tiles}: {n} useful tiles.",
    ja: "あっ、時間切れ！ {tiles}切りが最善で、有効牌は {n} 枚でした。",
  },
  "¡Bien visto! {tile} deja {n} tiles útiles; {others} daba lo mismo ✨": {
    en: "Well spotted! {tile} leaves {n} useful tiles; {others} was just as good ✨",
    ja: "お見事！ {tile}切りで有効牌 {n} 枚。{others}切りでも同じでした ✨",
  },
  "¡Bien visto! Con {tile} te quedan {n} tiles útiles ✨": {
    en: "Well spotted! Cutting {tile} leaves you {n} useful tiles ✨",
    ja: "お見事！ {tile}切りで有効牌が {n} 枚残ります ✨",
  },
  "Ay… cortar {tile} te hace retroceder. Con {tiles} sigues avanzando.": {
    en: "Ouch… cutting {tile} sets you back. With {tiles} you keep moving forward.",
    ja: "あらら… {tile}切りでは後退してしまいます。{tiles}切りなら前進できます。",
  },
  "Casi. Con {tiles} entran {more} tiles más ({best} frente a {mine}).": {
    en: "Close. With {tiles}, {more} more tiles come in ({best} vs {mine}).",
    ja: "惜しい！ {tiles}切りなら受け入れが {more} 枚多くなります（{best} 枚対 {mine} 枚）。",
  },
  "¡Se acabó el tiempo!": { en: "Time's up!", ja: "時間切れ！" },
  "¡Correcto!": { en: "Correct!", ja: "正解！" },
  "Incorrecto": { en: "Wrong", ja: "不正解" },
  "Tu descarte: {tiles} → {shanten}, ukeire {n}": { en: "Your discard: {tiles} → {shanten}, ukeire {n}", ja: "あなたの打牌：{tiles} → {shanten}、受け入れ {n}" },
  "Óptimo: {tiles} → {shanten}, ukeire {n}": { en: "Best: {tiles} → {shanten}, ukeire {n}", ja: "最善：{tiles} → {shanten}、受け入れ {n}" },
  "Tipo de problema: {shape}": { en: "Problem type: {shape}", ja: "問題の種類：{shape}" },
  "Generando…": { en: "Dealing…", ja: "作成中…" },

  // Shapes and blocks
  "Honor aislado": { en: "Isolated honour", ja: "孤立した字牌" },
  "Terminal aislado (1/9)": { en: "Isolated terminal (1/9)", ja: "孤立した老頭牌（1・9）" },
  "Tile aislado (2–8)": { en: "Isolated tile (2–8)", ja: "孤立した中張牌（2〜8）" },
  "Kanchan": { en: "Kanchan", ja: "嵌張" },
  "Penchan": { en: "Penchan", ja: "辺張" },
  "Ryanmen": { en: "Ryanmen", ja: "両面" },
  "Pareja": { en: "Pair", ja: "対子" },
  "Trío": { en: "Triplet", ja: "刻子" },
  "Secuencia": { en: "Sequence", ja: "順子" },
  "Suelto": { en: "Isolated", ja: "浮き牌" },

  // Explanation panel
  "¿Por qué?": { en: "Why?", ja: "解説" },
  "Lección: {title}": { en: "Lesson: {title}", ja: "講座：{title}" },
  "Regla de la lección: {title}": { en: "Lesson rule: {title}", ja: "講座のルール：{title}" },
  "Parejas tras cortar {tile}:": { en: "Pairs after cutting {tile}:", ja: "{tile}切り後の対子：" },
  "Así se lee la mano tras cortar {tile}:": { en: "How the hand reads after cutting {tile}:", ja: "{tile}切り後の手牌の読み方：" },

  // Ukeire table
  "Descarte": { en: "Discard", ja: "打牌" },
  "Resultado": { en: "Result", ja: "結果" },
  "Tiles que mejoran": { en: "Tiles that improve", ja: "有効牌" },
  "tú": { en: "you", ja: "あなた" },
  "mejor": { en: "best", ja: "最善" },
  "({n} tipos)": { en: "({n} kinds)", ja: "（{n} 種）" },
  "Tiles que mejoran la forma sin avanzar la mano": { en: "Tiles that improve the shape without advancing the hand", ja: "向聴数は進まないが形を良くする牌" },
  "+{n} de mejora": { en: "+{n} improving", ja: "改良 +{n}" },

  // Stats
  "Estadísticas": { en: "Statistics", ja: "成績" },
  "(sin datos del servidor: solo esta sesión · {error})": {
    en: "(no server data: this session only · {error})",
    ja: "（サーバーのデータなし：このセッションのみ・{error}）",
  },
  "(sin datos del servidor: solo esta sesión)": { en: "(no server data: this session only)", ja: "（サーバーのデータなし：このセッションのみ）" },
  "Aún no hay intentos.": { en: "No attempts yet.", ja: "まだ回答がありません。" },
  "Tipo de problema (descarte óptimo)": { en: "Problem type (best discard)", ja: "問題の種類（最善の打牌）" },
  "Aciertos": { en: "Correct", ja: "正解" },
  "El modo repaso genera más problemas de los tipos con más fallos (últimos 300 intentos).": {
    en: "Review mode deals more problems of the types you miss most (last 300 attempts).",
    ja: "復習モードでは、間違いの多い種類の問題が多く出題されます（直近 300 回）。",
  },
  "Tiempo restante": { en: "Time left", ja: "残り時間" },

  // API errors (shown inside other messages)
  "sin conexión": { en: "no connection", ja: "オフライン" },
  "la API no está desplegada (404 en /api/stats)": { en: "the API is not deployed (404 on /api/stats)", ja: "API がデプロイされていません（/api/stats で 404）" },
  "la API no respondió JSON (¿login de Cloudflare Access?)": {
    en: "the API did not answer JSON (Cloudflare Access login?)",
    ja: "API が JSON を返しませんでした（Cloudflare Access のログイン？）",
  },

  // Hand analyser
  "No entiendo esa notación. Ejemplo: {example}": { en: "I don't understand that notation. Example: {example}", ja: "その表記は読み取れません。例：{example}" },
  "La mano tiene {n} tiles: usa 13 o 14.": { en: "The hand has {n} tiles: use 13 or 14.", ja: "手牌が {n} 枚です。13 枚か 14 枚にしてください。" },
  "Hay más de 4 copias de algún tile.": { en: "There are more than 4 copies of a tile.", ja: "5 枚以上ある牌があります。" },
  "Pega la mano: {example}": { en: "Paste the hand: {example}", ja: "手牌を貼り付け：{example}" },
  "Mano en notación": { en: "Hand in notation", ja: "手牌の表記" },
  "Cargar": { en: "Load", ja: "読み込む" },
  "Tu mano ({n}/14) · toca un tile para quitarlo": { en: "Your hand ({n}/14) · tap a tile to remove it", ja: "手牌（{n}/14）・牌をタップで削除" },
  "Tu mano ({n}/14)": { en: "Your hand ({n}/14)", ja: "手牌（{n}/14）" },
  "Toca para añadir (el último que añadas hace de tsumo):": {
    en: "Tap to add (the last one you add is the tsumo):",
    ja: "タップで追加（最後に追加した牌がツモ牌になります）：",
  },
  "Borrar todo": { en: "Clear all", ja: "すべて消去" },
  "{hand} · {shanten} tras el mejor descarte · toca un tile para ver qué pasa si lo cortas": {
    en: "{hand} · {shanten} after the best discard · tap a tile to see what happens if you cut it",
    ja: "{hand}・最善の打牌で {shanten}・牌をタップすると、その牌を切った場合を表示",
  },
  "Mejor descarte: {tiles}": { en: "Best discard: {tiles}", ja: "最善の打牌：{tiles}" },
  "Cortando {tile}: no es lo mejor": { en: "Cutting {tile}: not the best", ja: "{tile}切り：最善ではありません" },
  "Editar mano": { en: "Edit hand", ja: "手牌を編集" },
  "Otra mano": { en: "Another hand", ja: "別の手牌" },
  "Con 13 tiles: {shanten}, {n} tiles la mejoran ({kinds} tipos). Añade el tile que robas para ver qué cortar.": {
    en: "With 13 tiles: {shanten}, {n} tiles improve it ({kinds} kinds). Add the tile you draw to see what to cut.",
    ja: "13 枚で {shanten}、有効牌は {n} 枚（{kinds} 種）。ツモ牌を追加すると何を切るかがわかります。",
  },

  // Shanten
  "agari": { en: "agari", ja: "和了" },
  "tenpai": { en: "tenpai", ja: "聴牌" },
  "{n}-shanten": { en: "{n}-shanten", ja: "{n}向聴" },

  // Explanations (src/lib/mahjong/explain.ts)
  "una secuencia completa": { en: "a complete sequence", ja: "完成した順子" },
  "un trío completo": { en: "a complete triplet", ja: "完成した刻子" },
  "una pareja": { en: "a pair", ja: "対子" },
  "un ryanmen (espera a dos lados)": { en: "a ryanmen (two-sided wait)", ja: "両面（両側待ち）" },
  "un penchan (espera de borde)": { en: "a penchan (edge wait)", ja: "辺張（端の待ち）" },
  "un kanchan (espera del medio)": { en: "a kanchan (middle wait)", ja: "嵌張（真ん中の待ち）" },
  "un tile suelto": { en: "an isolated tile", ja: "浮き牌" },
  "Un honor aislado solo mejora la mano si robas otra copia igual (como mucho 3 tiles). No puede formar secuencias, así que es el tile suelto menos flexible.": {
    en: "An isolated honour only improves the hand if you draw another copy (3 tiles at most). It cannot form sequences, so it is the least flexible isolated tile.",
    ja: "孤立した字牌は、同じ牌を引いたときしか手牌が良くなりません（最大 3 枚）。順子を作れないので、最も融通の利かない浮き牌です。",
  },
  "Un 1 o un 9 aislado solo conecta hacia un lado (el 1 con el 2 y el 3). Un tile central conecta hacia los dos, así que el terminal es el suelto menos útil después de los honores.": {
    en: "An isolated 1 or 9 only connects in one direction (the 1 with the 2 and 3). A middle tile connects both ways, so the terminal is the least useful isolated tile after honours.",
    ja: "孤立した 1・9 は片側にしかつながりません（1 は 2 と 3 だけ）。中張牌は両側につながるので、字牌の次に役に立たない浮き牌は老頭牌です。",
  },
  "El {tile} no forma parte de ningún bloque en la mejor lectura de la mano: no aporta nada a los grupos que ya tienes, así que es el candidato natural a salir.": {
    en: "The {tile} is not part of any block in the best reading of the hand: it adds nothing to the groups you already have, so it is the natural one to let go.",
    ja: "{tile}は手牌の最善の読み方ではどのブロックにも属していません。今あるメンツに何も加えないので、切るのが自然です。",
  },
  "Un kanchan (p. ej. 4-6) espera un solo tipo de tile: 4 copias como mucho. Un ryanmen (4-5) espera dos tipos: hasta 8. Cuando sobra un bloque, el kanchan suele ser de los primeros en salir.": {
    en: "A kanchan (e.g. 4-6) waits on a single kind of tile: 4 copies at most. A ryanmen (4-5) waits on two kinds: up to 8. When there is a block too many, the kanchan is usually among the first to go.",
    ja: "嵌張（例：4-6）は 1 種類の牌しか待てず、最大 4 枚です。両面（4-5）は 2 種類で最大 8 枚。ブロックが余ったら、嵌張は先に切られやすい形です。",
  },
  "Un penchan (1-2 u 8-9) espera un solo tipo de tile y, a diferencia del kanchan, solo puede mejorar a ryanmen robando un tile concreto. Es el bloque parcial más débil.": {
    en: "A penchan (1-2 or 8-9) waits on a single kind of tile and, unlike a kanchan, can only improve to a ryanmen by drawing one specific tile. It is the weakest partial block.",
    ja: "辺張（1-2 や 8-9）は 1 種類の牌しか待てず、嵌張と違って特定の 1 種類を引かないと両面になりません。最も弱いターツです。",
  },
  "Romper un ryanmen casi nunca es lo mejor, pero aquí los tiles que pierdes se recuperan con otros bloques de la mano, y lo que conservas acepta más.": {
    en: "Breaking a ryanmen is almost never best, but here the tiles you lose are covered by other blocks in the hand, and what you keep accepts more.",
    ja: "両面を崩すのはほとんどの場合悪手ですが、ここでは失う牌をほかのブロックが補い、残した形のほうが受け入れが広くなります。",
  },
  "Solo necesitas una pareja como cabeza. Las parejas de más funcionan como esperas de un solo tipo (2 copias), peores que un ryanmen.": {
    en: "You only need one pair as the head. Extra pairs work as single-kind waits (2 copies), worse than a ryanmen.",
    ja: "雀頭は 1 つあれば足ります。余分な対子は 1 種類（2 枚）しか待てず、両面より劣ります。",
  },
  "El cuarto tile de un trío, o un trío que no necesitas, aporta poco: con tres copias ya está completo y la cuarta no mejora nada.": {
    en: "The fourth tile of a triplet, or a triplet you don't need, adds little: with three copies it is already complete and the fourth improves nothing.",
    ja: "刻子の 4 枚目や不要な刻子はほとんど役に立ちません。3 枚で完成しているので、4 枚目は何も良くしません。",
  },
  "El {tile} está dentro de un grupo de tiles conectados, pero sobra: quitarlo no rompe ningún bloque necesario y conserva toda la aceptación.": {
    en: "The {tile} sits inside a group of connected tiles, but it is spare: removing it breaks no block you need and keeps all the acceptance.",
    ja: "{tile}はつながった牌の中にありますが余っています。切っても必要なブロックは崩れず、受け入れもすべて残ります。",
  },
  "Cortar {tile} deja la mano en {shanten} con {total} tiles que la mejoran ({kinds} tipos).": {
    en: "Cutting {tile} leaves the hand at {shanten} with {total} tiles that improve it ({kinds} kinds).",
    ja: "{tile}切りで {shanten}、有効牌は {total} 枚（{kinds} 種）です。",
  },
  "También valían: {tiles}, con la misma aceptación.": { en: "Also fine: {tiles}, with the same acceptance.", ja: "{tiles}切りも受け入れが同じで正解です。" },
  "Cortar {tile} empeora la mano: pasas de {from} a {to}.": {
    en: "Cutting {tile} makes the hand worse: you go from {from} to {to}.",
    ja: "{tile}切りは手牌を悪くします：{from}から{to}に後退します。",
  },
  "El {tile} forma parte de {block} que la mano necesita.": {
    en: "The {tile} is part of {block} that the hand needs.",
    ja: "{tile}は手牌に必要な{block}の一部です。",
  },
  "Los dos descartes aceptan {total} tiles, así que decide la calidad de la forma: cortando {best} quedan {bestImp} tiles que, sin avanzar la mano, la mejoran a una forma que acepta más ({tiles}). Cortando {tile}, solo {imp}.": {
    en: "Both discards accept {total} tiles, so shape quality decides: cutting {best} leaves {bestImp} tiles that, without advancing the hand, improve it to a shape that accepts more ({tiles}). Cutting {tile}, only {imp}.",
    ja: "どちらの打牌も受け入れは {total} 枚なので、形の良さで決まります。{best}切りなら、向聴数は進まなくても受け入れの広い形に変わる牌が {bestImp} 枚あります（{tiles}）。{tile}切りでは {imp} 枚だけです。",
  },
  "ninguno": { en: "none", ja: "なし" },
  "Los dos descartes dejan la mano en {shanten}, pero cortando {best} aceptas {bestTotal} tiles y cortando {tile} solo {total}.": {
    en: "Both discards leave the hand at {shanten}, but cutting {best} you accept {bestTotal} tiles and cutting {tile} only {total}.",
    ja: "どちらの打牌も {shanten}ですが、{best}切りの受け入れは {bestTotal} 枚、{tile}切りでは {total} 枚だけです。",
  },
  "{tiles} también aceptaban {total} tiles, pero cortando {tile} quedan más tiles de mejora ({imp} frente a {otherImp}): robándolos, la mano pasa a una forma que acepta más.": {
    en: "{tiles} also accepted {total} tiles, but cutting {tile} leaves more improving tiles ({imp} vs {otherImp}): drawing them turns the hand into a shape that accepts more.",
    ja: "{tiles}切りも受け入れは {total} 枚でしたが、{tile}切りのほうが形を良くする牌が多く残ります（{imp} 枚対 {otherImp} 枚）。それを引けば、より受け入れの広い形になります。",
  },
  "{tiles} también aceptaba {total} tiles, pero cortando {tile} quedan más tiles de mejora ({imp} frente a {otherImp}): robándolos, la mano pasa a una forma que acepta más.": {
    en: "{tiles} also accepted {total} tiles, but cutting {tile} leaves more improving tiles ({imp} vs {otherImp}): drawing them turns the hand into a shape that accepts more.",
    ja: "{tiles}切りも受け入れは {total} 枚でしたが、{tile}切りのほうが形を良くする牌が多く残ります（{imp} 枚対 {otherImp} 枚）。それを引けば、より受け入れの広い形になります。",
  },
  "Lo que pierdes con tu descarte: con {tile} fuera, también mejoras robando {tiles} ({n} tiles).": {
    en: "What your discard loses: with {tile} gone, you would also improve by drawing {tiles} ({n} tiles).",
    ja: "あなたの打牌で失うもの：{tile}を切っていれば、{tiles}を引いても前進できました（{n} 枚）。",
  },
  "A cambio, tu descarte acepta {tiles} ({n} tiles), que compensa menos.": {
    en: "In exchange, your discard accepts {tiles} ({n} tiles), which makes up for less.",
    ja: "代わりにあなたの打牌では{tiles}を受け入れますが（{n} 枚）、そのぶんは小さいです。",
  },
  "La mano está más cerca de chiitoitsu (siete parejas) que de la forma normal: se conservan las parejas y se cortan los tiles que no pueden emparejarse con facilidad.": {
    en: "The hand is closer to chiitoitsu (seven pairs) than to the normal form: keep the pairs and cut the tiles that are hard to pair up.",
    ja: "この手牌は一般形より七対子に近い形です。対子を残し、対子になりにくい牌を切ります。",
  },
  "La mano va a kokushi (trece huérfanos): se conservan terminales y honores distintos y se cortan los tiles centrales.": {
    en: "The hand is going for kokushi (thirteen orphans): keep different terminals and honours and cut the middle tiles.",
    ja: "この手牌は国士無双を目指します。種類の違う么九牌を残し、中張牌を切ります。",
  },
  "Tienes {blocks} bloques (grupos, parejas y esperas) y una mano solo usa 5: cuatro grupos y la pareja. Sobra uno, y se corta el más débil: {block}.": {
    en: "You have {blocks} blocks (groups, pairs and waits) and a hand only uses 5: four groups and the pair. One is spare, so the weakest goes: {block}.",
    ja: "ブロック（メンツ・対子・ターツ）が {blocks} つありますが、手牌で使うのは 5 つ（4 メンツと雀頭）だけです。1 つ余るので、一番弱い{block}を切ります。",
  },
  "Tienes {blocks} bloques en la mano y, con {called} grupo cantado, solo te faltan {room} (grupos y la pareja). Sobra uno, y se corta el más débil: {block}.": {
    en: "You have {blocks} blocks in your hand and, with {called} called group, you only need {room} more (groups and the pair). One is spare, so the weakest goes: {block}.",
    ja: "手の中にブロックが {blocks} つありますが、{called} つ副露しているので必要なのはあと {room} つ（メンツと雀頭）です。1 つ余るので、一番弱い{block}を切ります。",
  },
  "Tienes {blocks} bloques en la mano y, con {called} grupos cantados, solo te faltan {room} (grupos y la pareja). Sobra uno, y se corta el más débil: {block}.": {
    en: "You have {blocks} blocks in your hand and, with {called} called groups, you only need {room} more (groups and the pair). One is spare, so the weakest goes: {block}.",
    ja: "手の中にブロックが {blocks} つありますが、{called} つ副露しているので必要なのはあと {room} つ（メンツと雀頭）です。1 つ余るので、一番弱い{block}を切ります。",
  },
  // Photo input (Analizar)
  "Desde foto": { en: "From a photo", ja: "写真から" },
  "Mano desde una foto": { en: "Hand from a photo", ja: "写真から手牌を読み取る" },
  "Cancelar": { en: "Cancel", ja: "キャンセル" },
  "Haz una foto de frente a tu mano, con todos los tiles en fila y bien iluminados, o elige una captura de pantalla.": {
    en: "Take a photo of your hand from the front, with all the tiles in a row and well lit, or pick a screenshot.",
    ja: "手牌を正面から、すべての牌が一列に並び明るく写るように撮影するか、スクリーンショットを選んでください。",
  },
  "Hacer o elegir foto": { en: "Take or choose a photo", ja: "写真を撮る・選ぶ" },
  "Lleva cada esquina a una esquina de la mano (si la foto está en ángulo, sigue la forma de la fila) y comprueba que las líneas separan los tiles.": {
    en: "Move each corner onto a corner of the hand (if the photo is at an angle, follow the shape of the row) and check that the lines separate the tiles.",
    ja: "各角を手牌の角に合わせてください（斜めから撮った写真なら列の形に沿わせます）。線が牌を正しく区切っているか確認してください。",
  },
  "Buscando la mano…": { en: "Looking for the hand…", ja: "手牌を探しています…" },
  "Esquina superior izquierda": { en: "Top-left corner", ja: "左上の角" },
  "Esquina superior derecha": { en: "Top-right corner", ja: "右上の角" },
  "Esquina inferior derecha": { en: "Bottom-right corner", ja: "右下の角" },
  "Esquina inferior izquierda": { en: "Bottom-left corner", ja: "左下の角" },
  "flechas para mover": { en: "arrow keys to move", ja: "矢印キーで移動" },
  "Solo se lee la fila de la mano: las combinaciones abiertas (pon, chi, kan) no se reconocen.": {
    en: "Only the row of the hand is read: open melds (pon, chi, kan) are not recognised.",
    ja: "読み取るのは手牌の列だけです。副露（ポン・チー・カン）は認識しません。",
  },
  "El reconocimiento tarda demasiado en este dispositivo. Prueba con otra foto.": {
    en: "Recognition is taking too long on this device. Try another photo.",
    ja: "この端末では認識に時間がかかりすぎています。別の写真で試してください。",
  },
  "Tiles en la foto:": { en: "Tiles in the photo:", ja: "写っている牌の数：" },
  "Otra foto": { en: "Another photo", ja: "別の写真" },
  "Reconocer": { en: "Recognise", ja: "読み取る" },
  "Reconociendo…": { en: "Recognising…", ja: "読み取り中…" },
  "No se pudo abrir la imagen.": { en: "Couldn't open the image.", ja: "画像を開けませんでした。" },
  "No se pudo cargar el reconocedor. Abre la app con conexión una vez para guardarlo.": {
    en: "Couldn't load the recogniser. Open the app once with a connection so it gets saved.",
    ja: "認識モデルを読み込めませんでした。一度オンラインでアプリを開いて保存してください。",
  },
  "Esto es lo que veo. Toca un tile para corregirlo.": {
    en: "This is what I see. Tap a tile to fix it.",
    ja: "読み取り結果です。牌をタップすると修正できます。",
  },
  "1 tile dudoso: revísalo. Los demás también pueden estar mal.": {
    en: "1 doubtful tile: check it. The others may be wrong too.",
    ja: "自信のない牌が 1 枚あります。確認してください。ほかの牌も間違っている可能性があります。",
  },
  "{n} tiles dudosos: revísalos. Los demás también pueden estar mal.": {
    en: "{n} doubtful tiles: check them. The others may be wrong too.",
    ja: "自信のない牌が {n} 枚あります。確認してください。ほかの牌も間違っている可能性があります。",
  },
  Dudoso: { en: "Doubtful", ja: "自信なし" },
  "Los tiles apagados ya tienen 4 copias en la mano.": {
    en: "Greyed-out tiles already have 4 copies in the hand.",
    ja: "グレーの牌はすでに手牌に 4 枚あります。",
  },
  "¿Cuál es? Opciones probables:": { en: "Which is it? Likely options:", ja: "どの牌ですか？候補：" },
  "Todos los tiles": { en: "All tiles", ja: "すべての牌" },
  "Menos": { en: "Less", ja: "閉じる" },
  "Usar esta mano": { en: "Use this hand", ja: "この手牌を使う" },
};
