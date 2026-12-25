import { TILE_KINDS, type Tile } from "@/lib/mahjong";
import { classify, type TileModel } from "./classifier";
import { cropRgb, rectify, type Box, type Rgb } from "./split";

export interface Guess {
  box: Box;
  tile: Tile;
  confidence: number;
  /** Other likely tiles, most likely first (for the correction picker). */
  alternatives: Tile[];
}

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
export function assign(probs: Float32Array[], boxes: Box[]): Guess[] {
  const ranked = probs.map((p) => Array.from({ length: TILE_KINDS }, (_, t) => t).sort((a, b) => p[b] - p[a]));
  const order = probs.map((_, i) => i).sort((a, b) => probs[b][ranked[b][0]] - probs[a][ranked[a][0]]);
  const used = new Array(TILE_KINDS).fill(0);
  const result: Guess[] = new Array(probs.length);
  for (const i of order) {
    const tile = ranked[i].find((t) => used[t] < 4) ?? ranked[i][0];
    used[tile]++;
    result[i] = { box: boxes[i], tile, confidence: probs[i][tile], alternatives: ranked[i].filter((t) => t !== tile).slice(0, 4) };
  }
  return result;
}

/**
 * Reads the hand in `box`. The splitter proposes a few ways to cut the row; the one the classifier
 * reads with most confidence wins (a cut through the middle of tiles reads badly).
 */
export function recognize(model: TileModel, img: Rgb, box: Box, n: number): Guess[] {
  const { img: upright, candidates } = rectify(img, box, n);
  const cache = new Map<string, Float32Array>();
  const probsOf = (tiles: Box[]) =>
    tiles.map((b) => {
      const key = `${Math.round(b.x)},${Math.round(b.w)}`;
      let p = cache.get(key);
      if (!p) cache.set(key, (p = tileProbabilities(model, upright, [b])[0]));
      return p;
    });
  let best: { tiles: Box[]; probs: Float32Array[]; score: number } | null = null;
  for (const tiles of candidates) {
    const probs = probsOf(tiles);
    const score = probs.reduce((acc, p) => acc + Math.log(Math.max(...p) + 1e-6), 0);
    if (!best || score > best.score) best = { tiles, probs, score };
  }
  return assign(best!.probs, best!.tiles);
}
