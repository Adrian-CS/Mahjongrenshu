import { TILE_KINDS, type Tile } from "@/lib/mahjong";
import { classify, type TileModel } from "./classifier";
import { cropRgb, rectify, type Box, type Quad, type Rgb } from "./split";

export interface Guess {
  box: Box;
  tile: Tile;
  /** Probability of `tile`. */
  confidence: number;
  /** Another nearly as good way to cut the row reads a different tile here. */
  unstable: boolean;
  /** How much worse the best cut that reads something else here scores (Infinity: none does). */
  rivalGap: number;
  /** Its best reading was used up (already 4 copies) and it took a later one. */
  reassigned: boolean;
  /** Other likely tiles, most likely first (for the correction picker). */
  alternatives: Tile[];
}

/**
 * Whether to ask the user to check a tile. A confident classifier can still be wrong (a style it has
 * not seen, a cut through two tiles), so the signals besides confidence matter: cuts that disagree,
 * a reading pushed out by the 4-copy limit. Measured on synthetic hands turned and seen at an angle
 * (scripts/tile-model/README.md): catches ~88% of the wrong tiles and flags ~20% of the right ones;
 * confidence < 0.6 alone caught ~12%.
 */
export function isDoubtful(g: Guess): boolean {
  return g.unstable || g.reassigned || g.confidence < DOUBT_CONFIDENCE;
}
export const DOUBT_CONFIDENCE = 0.97;

/** "5m" → 4, "0m" (red five) → the plain five: the analysis does not tell red fives apart. */
export function codeToTile(code: string): Tile {
  const n = code[0] === "0" ? 5 : Number(code[0]);
  const suit = "mpsz".indexOf(code[1]);
  return suit * 9 + n - 1;
}

/** Per-tile probabilities (merged over red and plain fives) for each box. */
export function tileProbabilities(model: TileModel, img: Rgb, boxes: Box[]): Float32Array[] {
  const [h, w] = model.manifest.input;
  return boxes.map((box) => {
    const p = classify(model, cropRgb(img, box, w, h));
    const out = new Float32Array(TILE_KINDS);
    model.manifest.classes.forEach((code, i) => (out[codeToTile(code)] += p[i]));
    return out;
  });
}

/**
 * Most likely tile per position, never more than 4 copies: positions are settled from the most
 * confident down, and a position whose best tile is used up takes its next best.
 */
export function assign(probs: Float32Array[], boxes: Box[], rivalGaps: number[] = []): Guess[] {
  const ranked = probs.map((p) => Array.from({ length: TILE_KINDS }, (_, t) => t).sort((a, b) => p[b] - p[a]));
  const order = probs.map((_, i) => i).sort((a, b) => probs[b][ranked[b][0]] - probs[a][ranked[a][0]]);
  const used = new Array(TILE_KINDS).fill(0);
  const result: Guess[] = new Array(probs.length);
  for (const i of order) {
    const tile = ranked[i].find((t) => used[t] < 4) ?? ranked[i][0];
    used[tile]++;
    result[i] = {
      box: boxes[i],
      tile,
      confidence: probs[i][tile],
      unstable: (rivalGaps[i] ?? Infinity) < RIVAL_GAP,
      rivalGap: rivalGaps[i] ?? Infinity,
      reassigned: tile !== ranked[i][0],
      alternatives: ranked[i].filter((t) => t !== tile).slice(0, 4),
    };
  }
  return result;
}

/** How much worse (sum of log-probabilities) another cut may read and still count as a rival. */
export const RIVAL_GAP = 2;

/**
 * Reads the hand inside the outline `q`. The splitter proposes a few ways to cut the row; the one the
 * classifier reads with most confidence wins (a cut through the middle of tiles reads badly), and
 * positions where a close rival cut reads something else are marked unstable.
 */
export function recognize(model: TileModel, img: Rgb, q: Quad, n: number): Guess[] {
  const { img: upright, candidates } = rectify(img, q, n);
  const cache = new Map<string, Float32Array>();
  const probsOf = (tiles: Box[]) =>
    tiles.map((b) => {
      const key = `${Math.round(b.x)},${Math.round(b.w)}`;
      let p = cache.get(key);
      if (!p) cache.set(key, (p = tileProbabilities(model, upright, [b])[0]));
      return p;
    });
  const argmax = (p: Float32Array) => p.indexOf(Math.max(...p));
  const read = candidates.map((tiles) => {
    const probs = probsOf(tiles);
    return { tiles, probs, score: probs.reduce((acc, p) => acc + Math.log(Math.max(...p) + 1e-6), 0) };
  });
  read.sort((a, b) => b.score - a.score);
  const best = read[0];
  // A rival disagrees at a position when its tile at the same place (nearest centre, about the same
  // spot) reads differently. Matching by index would compare different tiles once a cut shifts.
  const centre = (b: Box) => b.x + b.w / 2;
  const gaps = best.tiles.map((b, i) => {
    const rival = read.slice(1).find((r) => {
      const j = r.tiles.reduce((k, t, m) => (Math.abs(centre(t) - centre(b)) < Math.abs(centre(r.tiles[k]) - centre(b)) ? m : k), 0);
      return Math.abs(centre(r.tiles[j]) - centre(b)) < b.w * 0.35 && argmax(r.probs[j]) !== argmax(best.probs[i]);
    });
    return rival ? best.score - rival.score : Infinity;
  });
  return assign(best.probs, best.tiles, gaps);
}
