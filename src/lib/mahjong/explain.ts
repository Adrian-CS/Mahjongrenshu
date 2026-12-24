import { Block, BlockKind, readHand } from "./decomposition";
import { DiscardOption, HandEvaluation, findOption } from "./evaluator";
import { Problem } from "./generator";
import { problemTiles, representativeDiscard } from "./review";
import { Shape, classifyTile } from "./shapes";
import { chiitoitsuShanten, standardShanten } from "./shanten";
import { Tile, tileName, toCounts } from "./tiles";
import { getUiLang, msg, tr } from "@/lib/i18n/core";

/**
 * Automatic, structured explanation of a nanikiru answer: how the hand reads,
 * why the optimal discard wins, and the efficiency principle behind it.
 * Everything is derived from the engine, so it holds for any generated hand.
 */
export type HandForm = "standard" | "chiitoitsu" | "kokushi";

export interface Explanation {
  form: HandForm;
  /** Standard-form reading of the 13 tiles left after the optimal discard. */
  reading: Block[];
  optimal: DiscardOption;
  chosen: DiscardOption;
  correct: boolean;
  /** Accepted only after the optimal discard / only after the chosen one. */
  onlyOptimal: Tile[];
  onlyChosen: Tile[];
  /** Explanation paragraphs, most important first, in the language current when explain() ran (call it again on a language change). */
  points: string[];
}

const KANJI_NUMBERS = ["〇", "一", "二", "三", "四", "五", "六", "七", "八"];

/** "tenpai", "2-shanten"… in the current language (聴牌, 二向聴 in Japanese); React callers re-render through useT(). */
export function shantenLabel(shanten: number): string {
  if (shanten === -1) return tr("agari");
  if (shanten === 0) return tr("tenpai");
  return tr("{n}-shanten", { n: getUiLang() === "ja" ? (KANJI_NUMBERS[shanten] ?? shanten) : shanten });
}

const BLOCK_TEXT: Record<BlockKind, string> = {
  shuntsu: msg("una secuencia completa"),
  koutsu: msg("un trío completo"),
  toitsu: msg("una pareja"),
  ryanmen: msg("un ryanmen (espera a dos lados)"),
  penchan: msg("un penchan (espera de borde)"),
  kanchan: msg("un kanchan (espera del medio)"),
  floating: msg("un tile suelto"),
};

const PRINCIPLE: Record<Shape, string> = {
  "isolated-honor": msg(
    "Un honor aislado solo mejora la mano si robas otra copia igual (como mucho 3 tiles). No puede formar secuencias, así que es el tile suelto menos flexible.",
  ),
  "isolated-terminal": msg(
    "Un 1 o un 9 aislado solo conecta hacia un lado (el 1 con el 2 y el 3). Un tile central conecta hacia los dos, así que el terminal es el suelto menos útil después de los honores.",
  ),
  "isolated-simple": msg(
    "El {tile} no forma parte de ningún bloque en la mejor lectura de la mano: no aporta nada a los grupos que ya tienes, así que es el candidato natural a salir.",
  ),
  kanchan: msg(
    "Un kanchan (p. ej. 4-6) espera un solo tipo de tile: 4 copias como mucho. Un ryanmen (4-5) espera dos tipos: hasta 8. Cuando sobra un bloque, el kanchan suele ser de los primeros en salir.",
  ),
  penchan: msg(
    "Un penchan (1-2 u 8-9) espera un solo tipo de tile y, a diferencia del kanchan, solo puede mejorar a ryanmen robando un tile concreto. Es el bloque parcial más débil.",
  ),
  ryanmen: msg(
    "Romper un ryanmen casi nunca es lo mejor, pero aquí los tiles que pierdes se recuperan con otros bloques de la mano, y lo que conservas acepta más.",
  ),
  pair: msg("Solo necesitas una pareja como cabeza. Las parejas de más funcionan como esperas de un solo tipo (2 copias), peores que un ryanmen."),
  triplet: msg("El cuarto tile de un trío, o un trío que no necesitas, aporta poco: con tres copias ya está completo y la cuarta no mejora nada."),
  sequence: msg(
    "El {tile} está dentro de un grupo de tiles conectados, pero sobra: quitarlo no rompe ningún bloque necesario y conserva toda la aceptación.",
  ),
};

function list(tiles: Tile[]): string {
  return tiles.map(tileName).join(getUiLang() === "ja" ? "、" : ", ");
}

/** Joins a sentence and its optional follow-up (Japanese needs no space). */
function sentences(...parts: (string | false)[]): string {
  return parts.filter(Boolean).join(getUiLang() === "ja" ? "" : " ");
}

function copies(option: DiscardOption, tiles: Tile[]): number {
  return option.ukeire.tiles.filter((u) => tiles.includes(u.tile)).reduce((s, u) => s + u.remaining, 0);
}

function blockOf(tile: Tile, blocks: Block[]): Block | undefined {
  // Prefer the most "complete" block containing the tile: that is what you break.
  const order: BlockKind[] = ["shuntsu", "koutsu", "toitsu", "ryanmen", "kanchan", "penchan", "floating"];
  return blocks.filter((b) => b.tiles.includes(tile)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0];
}

function pairsReading(counts: number[]): Block[] {
  const blocks: Block[] = [];
  counts.forEach((c, tile) => {
    if (c >= 2) blocks.push({ kind: "toitsu", tiles: [tile, tile] });
    for (let k = c >= 2 ? 2 : 0; k < c; k++) blocks.push({ kind: "floating", tiles: [tile] });
  });
  return blocks;
}

/** `called`: melds the player has called (pon, chi, kan), which are outside `problem`. */
export function explain(problem: Problem, evaluation: HandEvaluation, chosenTile: Tile, called = 0): Explanation {
  const tiles = problemTiles(problem);
  const counts = toCounts(tiles);
  const correct = evaluation.bestDiscards.includes(chosenTile);
  // When the player picked one of several tied best discards, explain theirs.
  const optimalTile = correct ? chosenTile : representativeDiscard(problem, evaluation);
  const optimal = findOption(evaluation, optimalTile);
  const chosen = findOption(evaluation, chosenTile);

  const after = [...counts];
  after[optimalTile]--;
  const std = standardShanten(after, called);
  const form: HandForm =
    std <= optimal.shanten ? "standard" : chiitoitsuShanten(after) === optimal.shanten ? "chiitoitsu" : "kokushi";
  const reading = form === "chiitoitsu" ? pairsReading(after) : readHand(after).blocks;

  const optTiles = optimal.ukeire.tiles.map((u) => u.tile);
  const choTiles = chosen.ukeire.tiles.map((u) => u.tile);
  const onlyOptimal = optTiles.filter((t) => !choTiles.includes(t));
  const onlyChosen = choTiles.filter((t) => !optTiles.includes(t));

  const points: string[] = [];
  const opt = tileName(optimalTile);
  const cho = tileName(chosenTile);

  if (correct) {
    points.push(
      sentences(
        tr("Cortar {tile} deja la mano en {shanten} con {total} tiles que la mejoran ({kinds} tipos).", {
          tile: cho,
          shanten: shantenLabel(chosen.shanten),
          total: chosen.ukeire.total,
          kinds: chosen.ukeire.tiles.length,
        }),
        evaluation.bestDiscards.length > 1 &&
          tr("También valían: {tiles}, con la misma aceptación.", { tiles: list(evaluation.bestDiscards.filter((t) => t !== chosenTile)) }),
      ),
    );
  } else if (chosen.shanten > optimal.shanten) {
    const reading14 = readHand(counts).blocks;
    const block = blockOf(chosenTile, reading14);
    points.push(
      sentences(
        tr("Cortar {tile} empeora la mano: pasas de {from} a {to}.", {
          tile: cho,
          from: shantenLabel(optimal.shanten),
          to: shantenLabel(chosen.shanten),
        }),
        !!block && block.kind !== "floating" && tr("El {tile} forma parte de {block} que la mano necesita.", { tile: cho, block: tr(BLOCK_TEXT[block.kind]) }),
      ),
    );
  } else if (chosen.ukeire.total === optimal.ukeire.total) {
    // Same acceptance: the improvement tie-break decided.
    const optImp = optimal.improvement?.tiles.map((u) => u.tile) ?? [];
    points.push(
      tr(
        "Los dos descartes aceptan {total} tiles, así que decide la calidad de la forma: cortando {best} quedan {bestImp} tiles que, sin avanzar la mano, la mejoran a una forma que acepta más ({tiles}). Cortando {tile}, solo {imp}.",
        {
          total: optimal.ukeire.total,
          best: opt,
          bestImp: optimal.improvement?.total ?? 0,
          tiles: list(optImp) || tr("ninguno"),
          tile: cho,
          imp: chosen.improvement?.total ?? 0,
        },
      ),
    );
  } else {
    points.push(
      tr("Los dos descartes dejan la mano en {shanten}, pero cortando {best} aceptas {bestTotal} tiles y cortando {tile} solo {total}.", {
        shanten: shantenLabel(optimal.shanten),
        best: opt,
        bestTotal: optimal.ukeire.total,
        tile: cho,
        total: chosen.ukeire.total,
      }),
    );
  }

  if (correct) {
    // Mention when other discards accepted the same and improvement tiles decided.
    const beaten = evaluation.options.filter(
      (o) => o.improvement && !evaluation.bestDiscards.includes(o.discard) && o.ukeire.total === chosen.ukeire.total,
    );
    if (beaten.length > 0 && chosen.improvement) {
      const vars = {
        tiles: list(beaten.map((o) => o.discard)),
        total: chosen.ukeire.total,
        tile: cho,
        imp: chosen.improvement.total,
        otherImp: Math.max(...beaten.map((o) => o.improvement!.total)),
      };
      points.push(
        beaten.length > 1
          ? tr("{tiles} también aceptaban {total} tiles, pero cortando {tile} quedan más tiles de mejora ({imp} frente a {otherImp}): robándolos, la mano pasa a una forma que acepta más.", vars)
          : tr("{tiles} también aceptaba {total} tiles, pero cortando {tile} quedan más tiles de mejora ({imp} frente a {otherImp}): robándolos, la mano pasa a una forma que acepta más.", vars),
      );
    }
  }

  if (!correct && onlyOptimal.length > 0 && optimal.ukeire.total > chosen.ukeire.total) {
    points.push(
      sentences(
        tr("Lo que pierdes con tu descarte: con {tile} fuera, también mejoras robando {tiles} ({n} tiles).", {
          tile: opt,
          tiles: list(onlyOptimal),
          n: copies(optimal, onlyOptimal),
        }),
        onlyChosen.length > 0 &&
          tr("A cambio, tu descarte acepta {tiles} ({n} tiles), que compensa menos.", { tiles: list(onlyChosen), n: copies(chosen, onlyChosen) }),
      ),
    );
  }

  if (form === "chiitoitsu") {
    points.push(
      tr(
        "La mano está más cerca de chiitoitsu (siete parejas) que de la forma normal: se conservan las parejas y se cortan los tiles que no pueden emparejarse con facilidad.",
      ),
    );
  } else if (form === "kokushi") {
    points.push(tr("La mano va a kokushi (trece huérfanos): se conservan terminales y honores distintos y se cortan los tiles centrales."));
  } else {
    const shape = classifyTile(optimalTile, counts);
    const reading14 = readHand(counts);
    const partials = reading14.blocks.filter((b) => ["toitsu", "ryanmen", "penchan", "kanchan"].includes(b.kind)).length;
    const blocks = reading14.melds + partials;
    const optBlock = blockOf(optimalTile, reading14.blocks);
    const room = 5 - called;
    if (blocks > room && optBlock && optBlock.kind !== "floating") {
      const block = tr(BLOCK_TEXT[optBlock.kind]);
      points.push(
        called === 0
          ? tr("Tienes {blocks} bloques (grupos, parejas y esperas) y una mano solo usa 5: cuatro grupos y la pareja. Sobra uno, y se corta el más débil: {block}.", {
              blocks,
              block,
            })
          : called === 1
            ? tr("Tienes {blocks} bloques en la mano y, con {called} grupo cantado, solo te faltan {room} (grupos y la pareja). Sobra uno, y se corta el más débil: {block}.", {
                blocks,
                called,
                room,
                block,
              })
            : tr("Tienes {blocks} bloques en la mano y, con {called} grupos cantados, solo te faltan {room} (grupos y la pareja). Sobra uno, y se corta el más débil: {block}.", {
                blocks,
                called,
                room,
                block,
              }),
      );
    }
    points.push(tr(PRINCIPLE[shape], { tile: tileName(optimalTile) }));
  }

  return { form, reading, optimal, chosen, correct, onlyOptimal, onlyChosen, points };
}
