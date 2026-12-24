import type { Messages } from "./types";

/** The page frame: header, mode tabs, difficulty, the nanikiru problem screen, footer. */
export const core: Messages = {
  "Idioma": { en: "Language", ja: "言語" },
  "Modo": { en: "Mode", ja: "モード" },
  "Problemas": { en: "Problems", ja: "問題" },
  "Repaso": { en: "Review", ja: "苦手な形" },
  "Mis fallos": { en: "My mistakes", ja: "間違えた問題" },
  "Lecciones": { en: "Lessons", ja: "レッスン" },
  "Contrarreloj": { en: "Time attack", ja: "タイムアタック" },
  "Partida guiada": { en: "Guided game", ja: "ガイド付き対局" },
  "Contra la máquina": { en: "Vs. the computer", ja: "CPU 戦" },
  "Analizar": { en: "Analyse", ja: "手牌を分析" },
  "Nanikiru · ¿qué tile descartas?": { en: "Nanikiru · which tile do you discard?", ja: "何切る・どの牌を切る？" },
  "Eficiencia pura (máximo ukeire).": { en: "Pure efficiency (most ukeire).", ja: "純粋な牌効率（受け入れ最大）。" },
  "Aciertos / intentos · racha": { en: "Correct / attempts · streak", ja: "正解 / 回答数・連続正解" },
  "racha": { en: "streak", ja: "連続" },
  "Lección": { en: "Lesson", ja: "講座" },
  "Dificultad": { en: "Difficulty", ja: "難易度" },
  "Fácil": { en: "Easy", ja: "易しい" },
  "Normal": { en: "Normal", ja: "普通" },
  "Difícil": { en: "Hard", ja: "難しい" },
  "tenpai–1 shanten": { en: "tenpai–1 shanten", ja: "聴牌〜一向聴" },
  "1–2 shanten": { en: "1–2 shanten", ja: "一〜二向聴" },
  "2–3 shanten": { en: "2–3 shanten", ja: "二〜三向聴" },
  "Reparto {range} shanten": { en: "Deal at {range} shanten", ja: "配牌 {range} 向聴" },
  "Reparto {range} shanten · no cuenta para estadísticas": {
    en: "Deal at {range} shanten · not counted in the stats",
    ja: "配牌 {range} 向聴・成績には含まれません",
  },
  "Tiempo por mano": { en: "Time per hand", ja: "1 問あたりの時間" },
  "No se pudieron cargar tus fallos: {error}. Este modo necesita conexión con el servidor.": {
    en: "Your mistakes could not be loaded: {error}. This mode needs a connection to the server.",
    ja: "間違えた問題を読み込めませんでした：{error}。このモードはサーバーへの接続が必要です。",
  },
  "No tienes fallos pendientes. Cada mano que falles en los otros modos aparecerá aquí hasta que la aciertes.": {
    en: "No mistakes pending. Every hand you get wrong in the other modes shows up here until you get it right.",
    ja: "復習待ちの問題はありません。ほかのモードで間違えた手牌は、正解するまでここに出てきます。",
  },
  "Lección {n}/{total}: {title} · problema {step}/{steps}": {
    en: "Lesson {n}/{total}: {title} · problem {step}/{steps}",
    ja: "講座 {n}/{total}：{title}・問題 {step}/{steps}",
  },
  "Fallo repetido · fallada {n} vez · quedan {left}": {
    en: "Repeated mistake · missed {n} time · {left} left",
    ja: "復習問題・{n} 回間違い・残り {left}",
  },
  "Fallo repetido · fallada {n} veces · quedan {left}": {
    en: "Repeated mistake · missed {n} times · {left} left",
    ja: "復習問題・{n} 回間違い・残り {left}",
  },
  "Repaso: {shape}": { en: "Review: {shape}", ja: "復習：{shape}" },
  "Sin fallos que repasar ·": { en: "No mistakes to review ·", ja: "復習する問題なし・" },
  "Mano: {shanten} tras el mejor descarte · último tile a la derecha (tsumo)": {
    en: "Hand: {shanten} after the best discard · last tile on the right (tsumo)",
    ja: "手牌：最善の打牌で {shanten}・右端がツモ牌",
  },
  "Siguiente problema →": { en: "Next problem →", ja: "次の問題 →" },
  "Siguiente problema de la lección →": { en: "Next problem in the lesson →", ja: "講座の次の問題 →" },
  "Siguiente lección →": { en: "Next lesson →", ja: "次の講座 →" },
  "Pulsa el tile que quieres descartar.": { en: "Tap the tile you want to discard.", ja: "切りたい牌をタップしてください。" },
  "Gira el móvil para ver los tiles más grandes.": { en: "Turn your phone sideways for bigger tiles.", ja: "スマホを横にすると牌が大きく表示されます。" },
  "Generando mano…": { en: "Dealing a hand…", ja: "手牌を作成中…" },
  "Tiles: FluffyStuff/riichi-mahjong-tiles (CC0). Ukeire contado sobre las copias no visibles en tu mano.": {
    en: "Tiles: FluffyStuff/riichi-mahjong-tiles (CC0). Ukeire counts the copies not visible in your hand.",
    ja: "牌画像：FluffyStuff/riichi-mahjong-tiles (CC0)。受け入れは手牌から見えない枚数で数えています。",
  },
};
