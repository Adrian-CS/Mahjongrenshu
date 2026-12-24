import type { Messages } from "./types";

/** Lessons (講座): titles, explanations and practice rules (lib/lessons.ts, lib/lessonPractice.ts). */
export const lecciones: Messages = {
  "Fuera lo que no conecta": {
    en: "Cut what doesn't connect",
    ja: "繋がらない牌から切る",
  },
  "Tienes dos secuencias (234m y 789p), el trío de Este y dos esperas: 4-5s y 7-9s. Solo te falta la pareja.": {
    en: "You have two sequences (234m and 789p), a triplet of East and two partial sets: 4-5s and 7-9s. All you are missing is the pair.",
    ja: "順子が2つ（234m と 789p）、東の刻子、そして搭子が2つ（4-5s と 7-9s）あります。足りないのは雀頭だけです。",
  },
  "El Haku no forma parte de nada: solo te serviría si robas otro Haku. Al cortarlo conservas todas las esperas: 3s, 6s y 8s completan un grupo, y 4s, 5s, 7s o 9s te dan la pareja. En total, 24 tiles.": {
    en: "The Haku is not part of anything: it would only help if you drew another Haku. Cutting it keeps every wait: 3s, 6s and 8s complete a set, and 4s, 5s, 7s or 9s give you the pair. 24 tiles in total.",
    ja: "白はどこにも属していません。役に立つのはもう1枚白を引いたときだけです。白を切れば受け入れはすべて残ります。3s・6s・8s で面子が完成し、4s・5s・7s・9s で雀頭ができます。合計24枚です。",
  },
  "Regla práctica: corta primero los honores aislados, después los terminales aislados y luego los tiles sueltos del centro.": {
    en: "Rule of thumb: cut isolated honours first, then isolated terminals, and only then loose middle tiles.",
    ja: "目安：まず孤立した字牌、次に孤立した老頭牌（1・9）、最後に中張牌の浮き牌を切ります。",
  },
  "Faltan bloques: el penchan se queda": {
    en: "Short of blocks: keep the penchan",
    ja: "ブロック不足なら辺張は残す",
  },
  "Cuenta bloques: dos grupos (123m y 789p), la pareja de Este y el penchan 1-2s. Son cuatro y una mano usa cinco, así que te falta uno, y saldrá de un tile suelto: 6m, 4p, 6s o 9s.": {
    en: "Count your blocks: two sets (123m and 789p), the pair of East and the 1-2s penchan. That is four, and a hand uses five, so you are one short, and it will come from a loose tile: 6m, 4p, 6s or 9s.",
    ja: "ブロックを数えましょう。面子が2つ（123m と 789p）、東の対子、1-2s の辺張で4つです。手牌には5ブロック必要なので1つ足りず、それは浮き牌（6m・4p・6s・9s）から作ることになります。",
  },
  "Aunque el penchan es la espera más débil, aquí es un bloque que necesitas: romperlo te lleva a 3-shanten.": {
    en: "The penchan may be the weakest shape, but here it is a block you need: breaking it takes you to 3-shanten.",
    ja: "辺張は最も弱い搭子ですが、ここでは必要なブロックです。崩すと三向聴に戻ってしまいます。",
  },
  "Corta el suelto que menos conecta: el 9s, que solo forma bloque con 7s y 8s. Los tiles centrales (6m, 4p, 6s) conectan hacia los dos lados.": {
    en: "Cut the loose tile that connects least: the 9s, which only forms a block with 7s and 8s. The middle tiles (6m, 4p, 6s) connect in both directions.",
    ja: "最も繋がりにくい浮き牌、9s を切ります。9s がブロックになるのは 7s か 8s を引いたときだけです。中張牌（6m・4p・6s）は両側に繋がります。",
  },
  "Kanchan contra penchan": {
    en: "Kanchan vs penchan",
    ja: "嵌張と辺張",
  },
  "Una mano completa son cuatro grupos y una pareja. Tienes dos grupos hechos (234m y 567p) y la pareja de Este, así que necesitas dos esperas más. Tienes tres: 4-5s, 7-9p y 1-2s. Una sobra.": {
    en: "A complete hand is four sets and a pair. You have two finished sets (234m and 567p) and the pair of East, so you need two more partial sets. You have three: 4-5s, 7-9p and 1-2s. One is surplus.",
    ja: "和了形は4面子1雀頭です。完成した面子が2つ（234m と 567p）と東の雀頭があるので、必要な搭子はあと2つ。手元には 4-5s・7-9p・1-2s の3つがあり、1つ余っています。",
  },
  "El penchan 1-2s es la más débil: solo espera el 3s, y ese 3s ya lo espera el 4-5s. Cortándolo no pierdes ningún tipo de tile: sigues aceptando 3s, 6s y 8p (12 tiles).": {
    en: "The 1-2s penchan is the weakest: it only waits on the 3s, and the 4-5s already waits on that 3s. Cutting it loses no tile type: you still accept 3s, 6s and 8p (12 tiles).",
    ja: "1-2s の辺張が最も弱い搭子です。受けは 3s だけで、その 3s は 4-5s でも受けています。辺張を払っても受け入れの種類は減らず、3s・6s・8p の12枚のままです。",
  },
  "Si cortas del kanchan 7-9p, pierdes el 8p y te quedas con 8 tiles.": {
    en: "If you cut from the 7-9p kanchan, you lose the 8p and drop to 8 tiles.",
    ja: "7-9p の嵌張から切ると 8p の受けがなくなり、8枚に減ります。",
  },
  "Ryanmen contra kanchan": {
    en: "Ryanmen vs kanchan",
    ja: "両面と嵌張",
  },
  "Otra vez sobra una espera: tienes 4-5s, 6-7m y 7-9p, y solo necesitas dos.": {
    en: "Once again there is one partial set too many: you have 4-5s, 6-7m and 7-9p, and you only need two.",
    ja: "今回も搭子が1つ余っています。4-5s・6-7m・7-9p の3つがあり、必要なのは2つだけです。",
  },
  "El 4-5s y el 6-7m son ryanmen: cada uno espera dos tipos de tile (hasta 8 copias). El 7-9p es un kanchan: solo espera el 8p (4 copias).": {
    en: "The 4-5s and 6-7m are ryanmen: each waits on two tile types (up to 8 copies). The 7-9p is a kanchan: it only waits on the 8p (4 copies).",
    ja: "4-5s と 6-7m は両面で、それぞれ2種類（最大8枚）を受けます。7-9p は嵌張で、受けは 8p の1種類（4枚）だけです。",
  },
  "Rompe el kanchan. Te quedas con 3s, 6s, 5m y 8m: 16 tiles, frente a los 12 que tendrías rompiendo un ryanmen.": {
    en: "Break the kanchan. You keep 3s, 6s, 5m and 8m: 16 tiles, against the 12 you would have by breaking a ryanmen.",
    ja: "嵌張を払いましょう。3s・6s・5m・8m の16枚が残ります。両面を崩すと12枚です。",
  },
  "Ryankan: 1-3-5-7": {
    en: "Ryankan: 1-3-5-7",
    ja: "両嵌（リャンカン）：1-3-5-7",
  },
  "1-3-5-7m es una cadena de kanchan solapados (1-3, 3-5 y 5-7). No necesitas los cuatro tiles para formar un grupo.": {
    en: "1-3-5-7m is a chain of overlapping kanchan (1-3, 3-5 and 5-7). You do not need all four tiles to make a set.",
    ja: "1-3-5-7m は嵌張が重なった形（1-3・3-5・5-7）です。面子を作るのに4枚すべては必要ありません。",
  },
  "Cortando un extremo te quedas con 3-5-7m, que espera el 4m y el 6m: dos tipos, tan bueno como un ryanmen. Con el 3s y el 6s del 4-5s suman 16 tiles.": {
    en: "Cutting one end leaves 3-5-7m, which waits on 4m and 6m: two types, as good as a ryanmen. With the 3s and 6s from the 4-5s, that makes 16 tiles.",
    ja: "端を1枚切ると 3-5-7m が残り、4m と 6m の2種類を受けます。両面と同じ強さです。4-5s の 3s・6s と合わせて16枚になります。",
  },
  "Si cortas el 3m o el 5m, te queda un solo kanchan útil y bajas a 12 tiles.": {
    en: "If you cut the 3m or the 5m, you are left with a single useful kanchan and drop to 12 tiles.",
    ja: "3m か 5m を切ると、使える嵌張が1つだけになり、12枚に減ります。",
  },
  "Ryankan contra tile suelto": {
    en: "Ryankan vs a loose tile",
    ja: "両嵌と浮き牌",
  },
  "2-4-6m es un ryankan: espera el 3m (2-3-4) o el 5m (4-5-6). Dos tipos de tile, igual que un ryanmen.": {
    en: "2-4-6m is a ryankan: it waits on the 3m (2-3-4) or the 5m (4-5-6). Two tile types, just like a ryanmen.",
    ja: "2-4-6m は両嵌です。3m（2-3-4）か 5m（4-5-6）を受け、両面と同じく2種類の受け入れがあります。",
  },
  "La mano ya tiene sus cinco bloques: 567p, 789s, el ryankan, el 4-5s y la pareja. El 9p, pegado al 567p, no forma ninguno nuevo.": {
    en: "The hand already has its five blocks: 567p, 789s, the ryankan, the 4-5s and the pair. The 9p, next to the 567p, does not form a new one.",
    ja: "手牌にはすでに5ブロック（567p・789s・両嵌・4-5s・雀頭）が揃っています。567p にくっついた 9p は新しいブロックを作りません。",
  },
  "Corta el 9p y aceptas 3m, 5m, 3s y 6s: 16 tiles. Si rompes el ryankan cortando el 2m o el 6m, te queda un kanchan y bajas a 12.": {
    en: "Cut the 9p and you accept 3m, 5m, 3s and 6s: 16 tiles. If you break the ryankan by cutting the 2m or the 6m, you are left with a kanchan and drop to 12.",
    ja: "9p を切れば 3m・5m・3s・6s の16枚を受けられます。2m か 6m を切って両嵌を崩すと嵌張が残るだけで、12枚に減ります。",
  },
  "Tiles sueltos: quédate con los centrales": {
    en: "Loose tiles: keep the middle ones",
    ja: "浮き牌は中張牌を残す",
  },
  "Tienes tres grupos y la pareja: solo te falta el cuarto grupo, y saldrá de un tile suelto (4m, 6p o 9p).": {
    en: "You have three sets and the pair: you only need the fourth set, and it will come from a loose tile (4m, 6p or 9p).",
    ja: "3面子と雀頭があり、足りないのは4つ目の面子だけです。それは浮き牌（4m・6p・9p）から作ることになります。",
  },
  "Cada tile suelto mejora la mano sobre todo con los tiles que forman bloque con él. El 6p conecta directamente con 4p, 5p, 6p, 7p y 8p; el 9p, solo con 7p, 8p y 9p. El 4m, pegado al 234m, es el más valioso de los tres.": {
    en: "Each loose tile improves the hand mainly through the tiles that form a block with it. The 6p connects directly with 4p, 5p, 6p, 7p and 8p; the 9p only with 7p, 8p and 9p. The 4m, next to the 234m, is the most valuable of the three.",
    ja: "浮き牌が手を進めるのは、主にその牌とブロックを作れる牌を引いたときです。6p は 4p・5p・6p・7p・8p と直接繋がりますが、9p は 7p・8p・9p だけです。234m にくっついた 4m が3枚の中で最も価値があります。",
  },
  "Corta el más pobre: el 9p. Los terminales sueltos se cortan antes que los tiles del centro.": {
    en: "Cut the weakest: the 9p. Loose terminals go before middle tiles.",
    ja: "最も弱い 9p を切ります。浮いた老頭牌は中張牌より先に切りましょう。",
  },
  "Un tile pegado a un grupo vale más": {
    en: "A tile attached to a set is worth more",
    ja: "面子にくっついた牌は価値が高い",
  },
  "Tienes 234m, 567p, la pareja de Este y 2-3-4-5s, que funciona como grupo más tile extra o como dos esperas. Sobran dos tiles sueltos: el 9m y el 8p.": {
    en: "You have 234m, 567p, the pair of East and 2-3-4-5s, which works as a set plus an extra tile or as two partial sets. Two loose tiles are left over: the 9m and the 8p.",
    ja: "234m・567p・東の雀頭、そして 2-3-4-5s があります。2-3-4-5s は面子＋1枚とも、搭子2つとも見られます。余っている浮き牌は 9m と 8p の2枚です。",
  },
  "El 8p está pegado a tu 567p: juntos forman 5678p, que puede convertirse en grupo más espera robando muchos tiles distintos (del 3p al 9p).": {
    en: "The 8p is attached to your 567p: together they make 5678p, which can turn into a set plus a partial set by drawing many different tiles (3p to 9p).",
    ja: "8p は 567p にくっついていて、合わせて 5678p になります。この形は様々な牌（3p〜9p）を引いて面子＋搭子に変化できます。",
  },
  "El 9m está solo y en el borde. Córtalo: aceptas 50 tiles. Cortando el 8p te quedarías en 37.": {
    en: "The 9m is isolated and on the edge. Cut it: you accept 50 tiles. Cutting the 8p would leave you with 37.",
    ja: "9m は孤立した端の牌です。これを切れば受け入れは50枚。8p を切ると37枚にとどまります。",
  },
  "Tenpai: elige la espera más amplia": {
    en: "Tenpai: choose the widest wait",
    ja: "聴牌：広い待ちを選ぶ",
  },
  "Ya puedes estar en tenpai de dos formas.": {
    en: "You can already reach tenpai in two ways.",
    ja: "聴牌の取り方は2通りあります。",
  },
  "Cortando el 7s esperas 3s o 6s (ryanmen): 8 tiles. Cortando el 4s esperas solo el 6s (kanchan 5-7s): 4 tiles.": {
    en: "Cutting the 7s, you wait on 3s or 6s (ryanmen): 8 tiles. Cutting the 4s, you wait only on the 6s (5-7s kanchan): 4 tiles.",
    ja: "7s を切れば 3s・6s の両面待ちで8枚。4s を切ると 5-7s の嵌張で 6s 待ちとなり、4枚だけです。",
  },
  "Mismo shanten y el doble de tiles: quédate con el ryanmen.": {
    en: "Same shanten and twice the tiles: keep the ryanmen.",
    ja: "向聴数は同じで枚数は倍。両面を残しましょう。",
  },
  "Ryanmen mejor que shanpon": {
    en: "Ryanmen beats shanpon",
    ja: "双碰より両面",
  },
  "Puedes quedarte con dos parejas (1s y 5s) o con una pareja y el 5-6s.": {
    en: "You can keep two pairs (1s and 5s) or one pair and the 5-6s.",
    ja: "対子2つ（1s と 5s）を残すか、対子1つと 5-6s を残すかを選べます。",
  },
  "Dos parejas son un shanpon: esperas el 1s o el 5s, pero solo quedan 2 copias de cada uno, 4 tiles en total.": {
    en: "Two pairs make a shanpon: you wait on the 1s or the 5s, but only 2 copies of each are left, 4 tiles in total.",
    ja: "対子2つは双碰待ちです。1s か 5s を待ちますが、残りは各2枚、合計4枚しかありません。",
  },
  "Con 11s + 56s esperas 4s o 7s. Ya ves un 7s en tu 789s, así que quedan 4 + 3 = 7 tiles. El ryanmen gana.": {
    en: "With 11s + 56s you wait on 4s or 7s. You can already see one 7s in your 789s, so 4 + 3 = 7 tiles remain. The ryanmen wins.",
    ja: "11s + 56s なら 4s・7s 待ち。789s に 7s が1枚見えているので、残りは 4 + 3 = 7枚。両面の勝ちです。",
  },
  "Formas de cuatro tiles: el nobetan": {
    en: "Four-tile shapes: the nobetan",
    ja: "4枚の形：延べ単",
  },
  "Corta el Chun y quédate con 3-4-5-6s: estás en tenpai.": {
    en: "Cut the Chun and keep 3-4-5-6s: you are in tenpai.",
    ja: "中を切って 3-4-5-6s を残せば聴牌です。",
  },
  "3456s espera el 3s (3 + 456) o el 6s (345 + 6): es un nobetan. Además, junto a tu 789s, el 9s también completa la mano (345 + 678 + 99).": {
    en: "3456s waits on the 3s (3 + 456) or the 6s (345 + 6): it is a nobetan. On top of that, together with your 789s, the 9s also completes the hand (345 + 678 + 99).",
    ja: "3456s は 3s（3 + 456）か 6s（345 + 6）を待つ延べ単です。さらに 789s と合わせると、9s でも和了形になります（345 + 678 + 99）。",
  },
  "Tres tipos de espera, 9 tiles. Las formas de cuatro tiles conectados suelen esperar más de lo que parece.": {
    en: "Three wait types, 9 tiles. Four connected tiles often wait on more than it seems.",
    ja: "待ちは3種9枚。4枚連続した形は、見た目以上に待ちが広いことがよくあります。",
  },
  "Sanmenchan: espera a tres tiles": {
    en: "Sanmenchan: a three-sided wait",
    ja: "三面張：3種類の待ち",
  },
  "Corta el 9m y quedas en tenpai con 2-3-4-5-6s.": {
    en: "Cut the 9m and you are in tenpai with 2-3-4-5-6s.",
    ja: "9m を切れば 2-3-4-5-6s で聴牌です。",
  },
  "Esa forma se lee como 234 + 56 (espera 4s o 7s) o como 23 + 456 (espera 1s o 4s). Juntas esperan 1s, 4s y 7s: es un sanmenchan.": {
    en: "That shape reads as 234 + 56 (waiting on 4s or 7s) or as 23 + 456 (waiting on 1s or 4s). Together they wait on 1s, 4s and 7s: a sanmenchan.",
    ja: "この形は 234 + 56（4s・7s 待ち）とも 23 + 456（1s・4s 待ち）とも読めます。合わせて 1s・4s・7s 待ちの三面張です。",
  },
  "Ya tienes un 4s en la mano, así que quedan 4 + 3 + 4 = 11 tiles. Es la mejor espera habitual del juego.": {
    en: "You already hold one 4s, so 4 + 3 + 4 = 11 tiles remain. It is the best common wait in the game.",
    ja: "4s は手の内に1枚あるので、残りは 4 + 3 + 4 = 11枚。よく現れる待ちの中では最良の形です。",
  },
  "La forma 3-3-3-4": {
    en: "The 3-3-3-4 shape",
    ja: "3-3-3-4 の形",
  },
  "Corta el Este y quedas en tenpai con 3-3-3-4s.": {
    en: "Cut the East and you are in tenpai with 3-3-3-4s.",
    ja: "東を切れば 3-3-3-4s で聴牌です。",
  },
  "Se puede leer como 333 + 4 (esperas otro 4s para la pareja) o como 33 + 34 (esperas 2s o 5s para la secuencia).": {
    en: "It can be read as 333 + 4 (waiting on another 4s for the pair) or as 33 + 34 (waiting on 2s or 5s for the sequence).",
    ja: "333 + 4（雀頭になる 4s の単騎待ち）とも、33 + 34（順子になる 2s・5s 待ち）とも読めます。",
  },
  "Esperas 2s, 4s y 5s: 4 + 3 + 4 = 11 tiles. Las formas con tres tiles iguales y uno al lado esperan más de lo que parece.": {
    en: "You wait on 2s, 4s and 5s: 4 + 3 + 4 = 11 tiles. Three of a kind with a tile next to it waits on more than it seems.",
    ja: "待ちは 2s・4s・5s で 4 + 3 + 4 = 11枚。同じ牌3枚と隣の牌1枚の形は、見た目以上に待ちが広いのです。",
  },
  "La forma 1-1-1-3": {
    en: "The 1-1-1-3 shape",
    ja: "1-1-1-3 の形",
  },
  "Corta el Norte y quedas en tenpai con 1-1-1-3s.": {
    en: "Cut the North and you are in tenpai with 1-1-1-3s.",
    ja: "北を切れば 1-1-1-3s で聴牌です。",
  },
  "Se lee como 111 + 3 (esperas otro 3s para la pareja) o como 11 + 13 (esperas el 2s en kanchan).": {
    en: "It reads as 111 + 3 (waiting on another 3s for the pair) or as 11 + 13 (waiting on the 2s as a kanchan).",
    ja: "111 + 3（雀頭になる 3s の単騎待ち）とも、11 + 13（2s の嵌張待ち）とも読めます。",
  },
  "Esperas 2s y 3s: 4 + 3 = 7 tiles. Si cortaras el 3s te quedarías esperando solo el Norte: 3 tiles.": {
    en: "You wait on 2s and 3s: 4 + 3 = 7 tiles. If you cut the 3s you would be left waiting only on the North: 3 tiles.",
    ja: "待ちは 2s・3s で 4 + 3 = 7枚。3s を切ると北の単騎待ちだけになり、3枚です。",
  },
  "Siete parejas (chiitoitsu)": {
    en: "Seven pairs (chiitoitsu)",
    ja: "七対子（チートイツ）",
  },
  "Cinco parejas y cuatro honores sueltos. Por la forma normal la mano está lejos, pero para siete parejas solo te faltan dos: estás a 1-shanten de chiitoitsu.": {
    en: "Five pairs and four loose honours. As a standard hand it is far off, but for seven pairs you only need two more: you are 1-shanten for chiitoitsu.",
    ja: "対子が5つと孤立した字牌が4枚。通常の形では遠い手ですが、七対子ならあと2組で、一向聴です。",
  },
  "Corta cualquier honor: los cuatro valen lo mismo. Te quedan tres honores, y cada uno puede emparejarse con 3 copias: 9 tiles.": {
    en: "Cut any honour: all four are worth the same. Three honours remain, and each can be paired with 3 copies: 9 tiles.",
    ja: "どの字牌を切っても価値は同じです。残る3枚の字牌はそれぞれ残り3枚のどれかで対子になるので、受け入れは9枚です。",
  },
  "Con cinco o más parejas, piensa en chiitoitsu.": {
    en: "With five or more pairs, think chiitoitsu.",
    ja: "対子が5つ以上あれば七対子を考えましょう。",
  },
  "Entre tiles sueltos, el honor aislado es el menos útil: solo mejora si robas otra copia igual. Córtalo antes que un terminal o un tile central.": {
    en: "Among loose tiles, an isolated honour is the least useful: it only improves if you draw another copy of it. Cut it before a terminal or a middle tile.",
    ja: "浮き牌の中では孤立した字牌が最も役に立ちません。同じ牌をもう1枚引かない限り手が進まないからです。老頭牌や中張牌より先に切りましょう。",
  },
  "Si te faltan bloques, no rompas un penchan: es un bloque que necesitas. Corta el tile suelto que menos conecta, normalmente el terminal.": {
    en: "If you are short of blocks, do not break a penchan: it is a block you need. Cut the loose tile that connects least, usually the terminal.",
    ja: "ブロックが足りないときは辺張を崩さないこと。必要なブロックです。最も繋がりにくい浮き牌、たいていは老頭牌を切りましょう。",
  },
  "Kanchan y penchan esperan un solo tipo de tile, pero el kanchan puede mejorar a ryanmen (3-5 robando un 2 o un 6) y el penchan no. Si sobra una espera, sale el penchan. Y si su tile ya lo espera otro bloque (1-2 y 4-5 piden el 3), cortarlo no cuesta nada.": {
    en: "Kanchan and penchan both wait on a single tile type, but a kanchan can improve to a ryanmen (3-5 by drawing a 2 or a 6) and a penchan cannot. If you have one partial set too many, the penchan goes. And if another block already waits on its tile (1-2 and 4-5 both want the 3), cutting it costs nothing.",
    ja: "嵌張も辺張も受けは1種類ですが、嵌張は両面に変化できる（3-5 なら 2 か 6 を引く）のに対し、辺張はできません。搭子が余ったら辺張を払いましょう。しかも辺張の受けを別のブロックでも受けているなら（1-2 と 4-5 はどちらも 3 待ち）、払っても何も失いません。",
  },
  "Cuando sobra un bloque y tienes ryanmen y kanchan, rompe el kanchan: espera un solo tipo de tile frente a los dos del ryanmen.": {
    en: "When you have one block too many and hold both a ryanmen and a kanchan, break the kanchan: it waits on one tile type against the ryanmen's two.",
    ja: "ブロックが余っていて両面と嵌張があるなら、嵌張を払いましょう。両面の2種類に対し、嵌張の受けは1種類だけです。",
  },
  "En una cadena de cuatro tiles separados de dos en dos (1-3-5-7), corta un extremo: los tres que quedan esperan dos tipos de tile.": {
    en: "In a chain of four tiles spaced two apart (1-3-5-7), cut one end: the remaining three wait on two tile types.",
    ja: "1つ飛ばしで4枚並んだ形（1-3-5-7）は端を切りましょう。残った3枚で2種類を受けられます。",
  },
  "Un ryankan (tres tiles de dos en dos, como 2-4-6) espera dos tipos de tile, igual que un ryanmen. No lo rompas por un tile suelto.": {
    en: "A ryankan (three tiles spaced two apart, like 2-4-6) waits on two tile types, just like a ryanmen. Do not break it to keep a loose tile.",
    ja: "両嵌（2-4-6 のように1つ飛ばしの3枚）は両面と同じく2種類を受けます。浮き牌のために崩してはいけません。",
  },
  "Con tres grupos y la pareja, el último grupo saldrá de un tile suelto. Quédate con los más centrales y corta el que menos conecta.": {
    en: "With three sets and the pair, the last set will come from a loose tile. Keep the most central ones and cut the one that connects least.",
    ja: "3面子と雀頭があれば、最後の面子は浮き牌から作ります。中央寄りの牌を残し、最も繋がりにくい牌を切りましょう。",
  },
  "Un tile pegado a un grupo (8 junto a 567) amplía las formas que acepta la mano. Un tile aislado en el borde no: córtalo primero.": {
    en: "A tile attached to a set (an 8 next to 567) widens the shapes the hand accepts. An isolated edge tile does not: cut it first.",
    ja: "面子にくっついた牌（567 の隣の 8 など）は手牌の受け入れを広げます。孤立した端の牌は広げないので、先に切りましょう。",
  },
  "En tenpai, con el mismo shanten, elige la espera con más tiles: un ryanmen (8) antes que un kanchan o un penchan (4).": {
    en: "In tenpai, at equal shanten, choose the wait with more tiles: a ryanmen (8) over a kanchan or a penchan (4).",
    ja: "聴牌で向聴数が同じなら、枚数の多い待ちを選びましょう。嵌張・辺張（4枚）より両面（8枚）です。",
  },
  "Dos parejas en tenpai (shanpon) esperan como mucho 4 tiles. Si puedes convertir una en ryanmen, normalmente esperas más.": {
    en: "Two pairs in tenpai (shanpon) wait on 4 tiles at most. If you can turn one into a ryanmen, you usually wait on more.",
    ja: "対子2つの聴牌（双碰）は最大でも4枚待ちです。片方を両面にできるなら、たいていそのほうが広く待てます。",
  },
  "Cuatro tiles seguidos (3-4-5-6) son una espera nobetan: esperan los dos extremos. Quédate con ellos y corta el tile suelto.": {
    en: "Four tiles in a row (3-4-5-6) make a nobetan wait: they wait on both ends. Keep them and cut the loose tile.",
    ja: "4枚連続（3-4-5-6）は延べ単待ちで、両端の牌を待ちます。この4枚を残して浮き牌を切りましょう。",
  },
  "Cinco tiles seguidos con pareja aparte (2-3-4-5-6) esperan tres tipos: el sanmenchan. Es la mejor espera habitual.": {
    en: "Five tiles in a row with a separate pair (2-3-4-5-6) wait on three types: the sanmenchan. It is the best common wait.",
    ja: "雀頭が別にある5枚連続形（2-3-4-5-6）は3種類を待つ三面張です。よく現れる待ちの中で最良です。",
  },
  "Tres iguales más uno al lado (3-3-3-4) esperan tres tipos: el de al lado para la pareja y los dos que completan la secuencia.": {
    en: "Three of a kind plus the next tile (3-3-3-4) wait on three types: the neighbour for the pair and the two that complete the sequence.",
    ja: "同じ牌3枚＋隣の牌1枚（3-3-3-4）は3種類待ちです。雀頭になる隣の牌と、順子を完成させる2種類です。",
  },
  "Tres iguales más uno a dos de distancia (1-1-1-3) esperan dos tipos: el de en medio (kanchan) y el suelto para la pareja.": {
    en: "Three of a kind plus a tile two steps away (1-1-1-3) wait on two types: the one in between (kanchan) and the single tile for the pair.",
    ja: "同じ牌3枚＋1つ飛ばしの牌1枚（1-1-1-3）は2種類待ちです。間の牌（嵌張）と、雀頭になる単騎の牌です。",
  },
  "Con cinco o más parejas, piensa en chiitoitsu: conserva las parejas y corta los tiles sueltos que menos copias tienen disponibles.": {
    en: "With five or more pairs, think chiitoitsu: keep the pairs and cut the loose tiles with the fewest copies still available.",
    ja: "対子が5つ以上なら七対子を考えましょう。対子は残し、残り枚数の少ない浮き牌から切ります。",
  },
};
