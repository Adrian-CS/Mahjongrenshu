import { TILE_KINDS, type Tile } from "@/lib/mahjong";
import { classify, type TileModel } from "./classifier";
import { cropRgb, outlineFit, rectify, type Box, type Quad, type Rgb } from "./split";

export interface Guess {
  box: Box;
  tile: Tile;
  /** Probability of `tile`, over the likely ways to cut the row (see `read`). */
  confidence: number;
  /** Its best reading was used up (already 4 copies) and it took a later one. */
  reassigned: boolean;
  /** Other likely tiles, most likely first (for the correction picker). */
  alternatives: Tile[];
}

/**
 * Whether to ask the user to check a tile: its probability, mixed over the likely ways to cut the row,
 * is below DOUBT_CONFIDENCE, or the 4-copy limit pushed it off its best reading. Measured on synthetic
 * hands (scripts/tile-model/README.md): catches about half the wrong tiles and flags 10–13 % of the
 * right ones (about one or two of 14). A confident classifier can still be wrong, so the screen says
 * that unflagged tiles can be wrong too.
 */
export function isDoubtful(g: Guess): boolean {
  return g.reassigned || g.confidence < DOUBT_CONFIDENCE;
}
export const DOUBT_CONFIDENCE = 0.8;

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
 * Most likely tile per position (by `probs`; `confidence` from `confidences`), never more than 4 copies: positions are settled from the most
 * confident down, and a position whose best tile is used up takes its next best.
 */
export function assign(probs: Float32Array[], boxes: Box[], confidences: Float32Array[] = probs): Guess[] {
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
      confidence: confidences[i][tile],
      reassigned: tile !== ranked[i][0],
      alternatives: ranked[i].filter((t) => t !== tile).slice(0, 4),
    };
  }
  return result;
}

/** Softens the cut weights: higher lets worse cuts count more. */
const MIX_TEMPERATURE = 1;

/**
 * Reads the hand inside the outline `q`. The splitter proposes a few ways to cut the row; the one the
 * classifier reads with most confidence wins (a cut through the middle of tiles reads badly), and
 * each position's probabilities are mixed over the likely cuts (`confidence`).
 */
export function recognize(model: TileModel, img: Rgb, q: Quad, n: number): Guess[] {
  return readOutline(model, img, q, n).guesses;
}

/**
 * Of several outlines (handCandidates), the one whose best cut reads with most confidence, with its
 * reading.
 */
export function locate(model: TileModel, img: Rgb, quads: Quad[], n: number): { quad: Quad; guesses: Guess[] } {
  let best: { quad: Quad; guesses: Guess[]; score: number } | null = null;
  for (const quad of quads) {
    const r = readOutline(model, img, quad, n);
    // Ruled out, however confidently it reads (kept only if nothing else is left): a cut whose tiles
    // are not about 3:4 (taller with their side showing), or an outline with tile texture right
    // above or below it, i.e. a strip across the tiles rather than the whole row.
    const fit = outlineFit(img, quad);
    const plausible = r.aspect >= MIN_ASPECT && r.aspect <= MAX_ASPECT && Math.max(fit.above, fit.below) <= STRIP * fit.inside;
    const score = plausible ? r.score : r.score - 1e6;
    if (!best || score > best.score) best = { quad, guesses: r.guesses, score };
  }
  return { quad: best!.quad, guesses: best!.guesses };
}

/** Height over width of the tiles a cut makes, for a plausible outline. */
const MIN_ASPECT = 0.9, MAX_ASPECT = 2.2;
/** Texture just outside, above or below, as a share of the texture inside, for a strip. */
const STRIP = 0.7;

export function readOutline(model: TileModel, img: Rgb, q: Quad, n: number): { guesses: Guess[]; score: number; aspect: number } {
  const { img: upright, candidates } = rectify(img, q, n);
  const cache = new Map<string, Float32Array>();
  const probsOf = (tiles: Box[]) =>
    tiles.map((b) => {
      const key = `${Math.round(b.x)},${Math.round(b.w)}`;
      let p = cache.get(key);
      if (!p) cache.set(key, (p = tileProbabilities(model, upright, [b])[0]));
      return p;
    });
  const read = candidates.map((tiles) => {
    const probs = probsOf(tiles);
    return { tiles, probs, score: probs.reduce((acc, p) => acc + Math.log(Math.max(...p) + 1e-6), 0) };
  });
  read.sort((a, b) => b.score - a.score);
  const best = read[0];
  // Each position's probabilities mixed over all the cuts, weighted by how well each cut reads
  // (its score is a log-likelihood): a tile that only one cut reads this way is not sure. A cut's
  // tile at the same place is the one with the nearest centre, if close (cuts shift tiles).
  const centre = (b: Box) => b.x + b.w / 2;
  const weights = read.map((r) => Math.exp((r.score - best.score) / MIX_TEMPERATURE));
  const mixed = best.tiles.map((b) => {
    const mix = new Float32Array(TILE_KINDS);
    let total = 0;
    read.forEach((r, c) => {
      const j = r.tiles.reduce((k, t, m) => (Math.abs(centre(t) - centre(b)) < Math.abs(centre(r.tiles[k]) - centre(b)) ? m : k), 0);
      if (Math.abs(centre(r.tiles[j]) - centre(b)) >= b.w * 0.35) return;
      for (let t = 0; t < TILE_KINDS; t++) mix[t] += weights[c] * r.probs[j][t];
      total += weights[c];
    });
    for (let t = 0; t < TILE_KINDS; t++) mix[t] /= total;
    return mix;
  });
  const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const aspect = median(best.tiles.map((t) => t.h)) / Math.max(1, median(best.tiles.map((t) => t.w)));
  return { guesses: assign(best.probs, best.tiles, mixed), score: best.score, aspect };
}
