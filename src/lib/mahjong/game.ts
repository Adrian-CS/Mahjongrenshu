import { evaluateHand } from "./evaluator";
import { Problem, Rng, drawTiles } from "./generator";
import { representativeDiscard } from "./review";
import { calculateShanten } from "./shanten";
import { COPIES_PER_TILE, Counts, TILE_KINDS, Tile, sortTiles, toCounts } from "./tiles";

/**
 * Scripted game ("Partida"): the player (seat 0) and three rivals are dealt
 * from a fixed wall and take turns drawing and discarding until someone wins
 * or the wall runs out. Rivals are bots that play pure tile efficiency; they
 * win by tsumo, or by ron on the player's or another rival's discard. The
 * player wins by tsumo or by ron on a rival's discard. There are no calls,
 * riichi or yaku: any complete hand wins. Ron is declared automatically,
 * except in furiten (a wait already in your own discards).
 *
 * Rivals never react to the player, so their whole game is precomputed from
 * the wall. A wall is only accepted if the player's efficiency route (the
 * trainer's optimal discard each turn, counting every visible tile) wins
 * before any rival does, so every game can be won by playing well.
 */

/** Turns per seat: 4 × 13 dealt + 4 × 17 drawn = 120 tiles, leaving a 16-tile dead wall. */
export const GAME_ROUNDS = 17;
export const RIVALS = 3;
export const SEAT_NAMES = ["Tú", "Shimocha", "Toimen", "Kamicha"];

export interface RivalScript {
  /** 13-tile hand at the start of each round, before drawing (one entry more than rounds played). */
  hands: Tile[][];
  /** Discard of each round played. */
  discards: Tile[];
}

/** How the hand ends among the rivals alone, if the player doesn't end it first. */
export interface RivalEnd {
  round: number;
  /** 1..3: the seat whose turn it is (who draws, or who discards the winning tile). */
  seat: number;
  kind: "tsumo" | "ron";
  winner: number;
}

export interface ScriptedGame {
  /** The player's dealt 13-tile hand, sorted. */
  start: Tile[];
  /** draws[round][seat]: the tile each seat draws on each round. */
  draws: Tile[][];
  /** Dora indicator, face up from the start. */
  doraIndicator: Tile;
  /** Seats 1..3 at indices 0..2. */
  rivals: RivalScript[];
  rivalEnd: RivalEnd | null;
  /** The player's efficiency route on this wall and how it wins. */
  parDiscards: Tile[];
  parOutcome: Outcome;
}

export type Outcome =
  | { kind: "tsumo"; round: number }
  | { kind: "ron"; round: number; from: number }
  | { kind: "dealt-in"; round: number; winner: number }
  | { kind: "rival-tsumo"; round: number; winner: number }
  | { kind: "rival-ron"; round: number; winner: number; from: number }
  | { kind: "exhausted"; round: number };

export interface Decision {
  round: number;
  problem: Problem;
  /** Tiles visible outside the player's hand: all discards so far and the dora indicator. */
  seen: Counts;
  /** Every seat's discards so far (index 0 = the player). */
  rivers: Tile[][];
  /** The player's tenpai waits that are in their own discards (furiten), if any. */
  furiten: boolean;
}

export type GameState = { decision: Decision; outcome: null } | { decision: null; outcome: Outcome; rivers: Tile[][]; hand: Tile[] };

export interface GameOptions {
  minStartShanten?: number;
  maxStartShanten?: number;
  /** Earliest round (1-based) the player's route may win on. */
  minParRound?: number;
  rng?: Rng;
  maxAttempts?: number;
}

/** Tiles that complete a 13-tile hand. */
export function waits(hand13: Tile[]): Tile[] {
  const counts = toCounts(hand13);
  const out: Tile[] = [];
  for (let t = 0; t < TILE_KINDS; t++) {
    if (counts[t] >= COPIES_PER_TILE) continue;
    counts[t]++;
    if (calculateShanten(counts) === -1) out.push(t);
    counts[t]--;
  }
  return out;
}

function wins(hand13: Tile[], tile: Tile): boolean {
  return calculateShanten(toCounts([...hand13, tile])) === -1;
}

/** Ron is allowed if the tile completes the hand and none of its waits is in the seat's own river. */
function canRon(hand13: Tile[], river: Tile[], tile: Tile): boolean {
  if (!wins(hand13, tile)) return false;
  return !waits(hand13).some((w) => river.includes(w));
}

/** Bot discard: the most efficient tile, without the expensive tiebreak. */
function botDiscard(hand14: Tile[]): Tile {
  const problem = { hand: sortTiles(hand14.slice(0, 13)), draw: hand14[13] };
  return representativeDiscard(problem, evaluateHand(hand14, { tiebreak: false }));
}

function remove(hand: Tile[], tile: Tile): Tile[] {
  const i = hand.indexOf(tile);
  if (i === -1) throw new Error(`Tile ${tile} is not in the hand`);
  return [...hand.slice(0, i), ...hand.slice(i + 1)];
}

/** Plays the rivals out on their own, stopping at the first rival win. */
function scriptRivals(hands: Tile[][], draws: Tile[][]): { rivals: RivalScript[]; rivalEnd: RivalEnd | null } {
  const rivals: RivalScript[] = hands.map((h) => ({ hands: [sortTiles(h)], discards: [] }));
  for (let round = 0; round < GAME_ROUNDS; round++) {
    for (let seat = 1; seat <= RIVALS; seat++) {
      const r = rivals[seat - 1];
      const hand = r.hands[round];
      const draw = draws[round][seat];
      if (wins(hand, draw)) return { rivals, rivalEnd: { round, seat, kind: "tsumo", winner: seat } };
      const discard = botDiscard([...hand, draw]);
      r.discards.push(discard);
      r.hands.push(sortTiles(remove([...hand, draw], discard)));
      // Ron by the other rivals, in turn order after the discarder.
      for (let k = 1; k < RIVALS; k++) {
        const other = ((seat - 1 + k) % RIVALS) + 1;
        const o = rivals[other - 1];
        const otherHand = o.hands[o.hands.length - 1];
        if (canRon(otherHand, o.discards, discard)) return { rivals, rivalEnd: { round, seat, kind: "ron", winner: other } };
      }
    }
  }
  return { rivals, rivalEnd: null };
}

/**
 * Replays the game with the player's discards so far and returns either the
 * next decision or how the hand ended.
 */
export function playGame(game: ScriptedGame, discards: Tile[]): GameState {
  let hand = [...game.start];
  const rivers: Tile[][] = [[], [], [], []];
  const end = (outcome: Outcome): GameState => ({ decision: null, outcome, rivers, hand: sortTiles(hand) });
  for (let round = 0; round < GAME_ROUNDS; round++) {
    const draw = game.draws[round][0];
    if (wins(hand, draw)) {
      hand = [...hand, draw];
      return end({ kind: "tsumo", round });
    }
    if (round >= discards.length) {
      const seen = toCounts([...rivers.flat(), game.doraIndicator]);
      const furiten = waits(hand).some((w) => rivers[0].includes(w));
      return { decision: { round, problem: { hand: sortTiles(hand), draw }, seen, rivers, furiten }, outcome: null };
    }
    const discard = discards[round];
    hand = remove([...hand, draw], discard);
    rivers[0].push(discard);
    for (let seat = 1; seat <= RIVALS; seat++) {
      const r = game.rivals[seat - 1];
      if (r.hands[round] && canRon(r.hands[round], r.discards.slice(0, round), discard)) return end({ kind: "dealt-in", round, winner: seat });
    }
    for (let seat = 1; seat <= RIVALS; seat++) {
      const re = game.rivalEnd;
      if (re && re.round === round && re.seat === seat && re.kind === "tsumo") return end({ kind: "rival-tsumo", round, winner: seat });
      const rivalDiscard = game.rivals[seat - 1].discards[round];
      rivers[seat].push(rivalDiscard);
      if (canRon(hand, rivers[0], rivalDiscard)) return end({ kind: "ron", round, from: seat });
      if (re && re.round === round && re.seat === seat) return end({ kind: "rival-ron", round, winner: re.winner, from: seat });
    }
  }
  return end({ kind: "exhausted", round: GAME_ROUNDS - 1 });
}

export function playerWon(outcome: Outcome): boolean {
  return outcome.kind === "tsumo" || outcome.kind === "ron";
}

/** The optimal discard at a decision, counting every visible tile. */
export function optimalDiscard(decision: Decision, tiebreak = false): Tile {
  const tiles = [...decision.problem.hand, decision.problem.draw];
  return representativeDiscard(decision.problem, evaluateHand(tiles, { tiebreak, seen: decision.seen }));
}

/** Plays the player's efficiency route to the end. */
export function playOptimally(game: ScriptedGame): { discards: Tile[]; outcome: Outcome } {
  const discards: Tile[] = [];
  for (;;) {
    const state = playGame(game, discards);
    if (state.outcome) return { discards, outcome: state.outcome };
    discards.push(optimalDiscard(state.decision));
  }
}

/** Deals a wall on which the player's efficiency route wins before any rival. */
export function generateGame(options: GameOptions = {}): ScriptedGame {
  const { minStartShanten = 2, maxStartShanten = 3, minParRound = 5, rng = Math.random, maxAttempts = 5_000 } = options;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const tiles = drawTiles(4 * 13 + 4 * GAME_ROUNDS + 1, rng);
    const start = sortTiles(tiles.slice(0, 13));
    const shanten = calculateShanten(toCounts(start));
    if (shanten < minStartShanten || shanten > maxStartShanten) continue;
    const rivalHands = [1, 2, 3].map((s) => tiles.slice(s * 13, s * 13 + 13));
    const draws = Array.from({ length: GAME_ROUNDS }, (_, r) => tiles.slice(52 + r * 4, 56 + r * 4));
    const doraIndicator = tiles[tiles.length - 1];
    const { rivals, rivalEnd } = scriptRivals(rivalHands, draws);
    // Cheap reject: the rivals finish before the player could have won.
    if (rivalEnd && rivalEnd.round + 1 < minParRound) continue;
    const game: ScriptedGame = { start, draws, doraIndicator, rivals, rivalEnd, parDiscards: [], parOutcome: { kind: "exhausted", round: 0 } };
    const par = playOptimally(game);
    if (!playerWon(par.outcome) || par.outcome.round + 1 < minParRound) continue;
    return { ...game, parDiscards: par.discards, parOutcome: par.outcome };
  }
  throw new Error("Could not deal a winnable game");
}
