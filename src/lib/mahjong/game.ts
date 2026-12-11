import { evaluateHand } from "./evaluator";
import { Problem, Rng, drawTiles } from "./generator";
import { representativeDiscard } from "./review";
import { calculateShanten } from "./shanten";
import { COPIES_PER_TILE, Counts, TILE_KINDS, Tile, sortTiles, toCounts } from "./tiles";
import { HandScore, scoreHand } from "./yaku";

/**
 * Scripted game ("Partida"): the player (seat 0, East, dealer) and three
 * rivals are dealt from a fixed wall in an East round and take turns drawing
 * and discarding until someone wins or the wall runs out. No calls.
 *
 * - A hand needs a yaku to win (see yaku.ts). A closed tsumo always has menzen
 *   tsumo; a ron needs riichi or a yaku in the hand itself.
 * - Rivals are bots that play pure tile efficiency, declare riichi as soon as
 *   they reach tenpai and then discard every tile they draw.
 * - The player may declare riichi when a discard leaves them tenpai; from then
 *   on their draws are discarded automatically.
 * - Ron is declared automatically when it's allowed. Furiten: a wait in your
 *   own discards forbids ron, and letting a winning tile pass (no yaku)
 *   forbids it until your next discard.
 *
 * Rivals never react to the player, so their whole game is precomputed from
 * the wall. A wall is only accepted if the player's efficiency route (the
 * optimal discard each turn, counting every visible tile, with riichi on
 * reaching tenpai) wins before any rival, so every game can be won.
 */

/** Turns per seat: 4 × 13 dealt + 4 × 17 drawn = 120 tiles, leaving a 16-tile dead wall. */
export const GAME_ROUNDS = 17;
export const RIVALS = 3;
export const SEAT_NAMES = ["Tú", "Shimocha", "Toimen", "Kamicha"];
const EAST = 27;
const ROUND_WIND = EAST;

export interface RivalScript {
  /** 13-tile hand at the start of each round, before drawing. */
  hands: Tile[][];
  /** Discard of each round played. */
  discards: Tile[];
  /** Round whose discard declared riichi, if any. */
  riichiAt: number | null;
}

/** How the hand ends among the rivals alone, if the player doesn't end it first. */
export interface RivalEnd {
  round: number;
  /** 1..3: the seat whose turn it is (who draws, or who discards the winning tile). */
  seat: number;
  kind: "tsumo" | "ron";
  winner: number;
  score: HandScore;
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
  /** The player's efficiency route on this wall, its riichi and how it wins. */
  parDiscards: Tile[];
  parRiichi: number | null;
  parOutcome: Outcome;
}

export type Outcome =
  | { kind: "tsumo"; round: number; score: HandScore }
  | { kind: "ron"; round: number; from: number; score: HandScore }
  | { kind: "dealt-in"; round: number; winner: number; score: HandScore }
  | { kind: "rival-tsumo"; round: number; winner: number; score: HandScore }
  | { kind: "rival-ron"; round: number; winner: number; from: number; score: HandScore }
  | { kind: "exhausted"; round: number };

export interface MissedRon {
  tile: Tile;
  from: number;
}

export interface Decision {
  round: number;
  problem: Problem;
  /** Tiles visible outside the player's hand: all discards so far and the dora indicator. */
  seen: Counts;
  /** Every seat's discards so far (index 0 = the player). */
  rivers: Tile[][];
  /** Per seat, the river index of its riichi declaration, if declared. */
  riichi: (number | null)[];
  /** A wait of the player's is in their own discards: no ron. */
  furiten: boolean;
  /** Discards that leave the player tenpai, when riichi can be declared with them. */
  riichiTiles: Tile[];
  /** Winning tiles the player had to let pass since their last discard, for lack of yaku. */
  missedRon: MissedRon[];
}

export type GameState =
  | { decision: Decision; outcome: null }
  | { decision: null; outcome: Outcome; rivers: Tile[][]; riichi: (number | null)[]; hand: Tile[] };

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

/** Score of a winning hand for a seat; null if the tile doesn't complete it. */
export function winScore(game: Pick<ScriptedGame, "doraIndicator">, seat: number, hand13: Tile[], tile: Tile, tsumo: boolean, riichi: boolean) {
  if (!wins(hand13, tile)) return null;
  return scoreHand([...hand13, tile], { winTile: tile, tsumo, riichi, seatWind: EAST + seat, roundWind: ROUND_WIND, doraIndicator: game.doraIndicator });
}

function isFuriten(hand13: Tile[], river: Tile[]): boolean {
  return waits(hand13).some((w) => river.includes(w));
}

/** Tiles left to draw after `drawn` draws. */
const wallLeft = (drawn: number) => 4 * GAME_ROUNDS - drawn;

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

/** Discards that leave a 14-tile hand tenpai. */
export function tenpaiDiscards(hand14: Tile[]): Tile[] {
  return [...new Set(hand14)].filter((t) => calculateShanten(toCounts(remove(hand14, t))) === 0);
}

/** Plays the rivals out on their own, stopping at the first rival win. */
function scriptRivals(
  game: Pick<ScriptedGame, "doraIndicator">,
  hands: Tile[][],
  draws: Tile[][],
): { rivals: RivalScript[]; rivalEnd: RivalEnd | null } {
  const rivals: RivalScript[] = hands.map((h) => ({ hands: [sortTiles(h)], discards: [], riichiAt: null }));
  for (let round = 0; round < GAME_ROUNDS; round++) {
    for (let seat = 1; seat <= RIVALS; seat++) {
      const r = rivals[seat - 1];
      const hand = r.hands[round];
      const draw = draws[round][seat];
      const tsumo = winScore(game, seat, hand, draw, true, r.riichiAt !== null);
      if (tsumo) return { rivals, rivalEnd: { round, seat, kind: "tsumo", winner: seat, score: tsumo } };
      const discard = r.riichiAt !== null ? draw : botDiscard([...hand, draw]);
      const after = sortTiles(remove([...hand, draw], discard));
      r.discards.push(discard);
      r.hands.push(after);
      if (r.riichiAt === null && calculateShanten(toCounts(after)) === 0 && wallLeft(round * 4 + seat + 1) >= 4) r.riichiAt = round;
      // Ron by the other rivals, in turn order after the discarder.
      for (let k = 1; k < RIVALS; k++) {
        const other = ((seat - 1 + k) % RIVALS) + 1;
        const o = rivals[other - 1];
        const otherHand = o.hands[o.hands.length - 1];
        if (isFuriten(otherHand, o.discards)) continue;
        const ron = winScore(game, other, otherHand, discard, false, o.riichiAt !== null);
        if (ron && ron.yaku.length > 0) return { rivals, rivalEnd: { round, seat, kind: "ron", winner: other, score: ron } };
      }
    }
  }
  return { rivals, rivalEnd: null };
}

/**
 * Replays the game with the player's discards so far (and the round of their
 * riichi, if declared) and returns either the next decision or how it ended.
 */
export function playGame(game: ScriptedGame, discards: Tile[], riichiAt: number | null = null): GameState {
  let hand = [...game.start];
  const rivers: Tile[][] = [[], [], [], []];
  const riichiMarks = (round: number) => [
    riichiAt !== null && riichiAt < round ? riichiAt : null,
    ...game.rivals.map((r) => (r.riichiAt !== null && r.riichiAt < round ? r.riichiAt : null)),
  ];
  const end = (outcome: Outcome): GameState => ({ decision: null, outcome, rivers, riichi: riichiMarks(outcome.round + 1), hand: sortTiles(hand) });
  let missedRon: MissedRon[] = [];
  let tempFuriten = false;

  for (let round = 0; round < GAME_ROUNDS; round++) {
    const inRiichi = riichiAt !== null && riichiAt < round;
    const draw = game.draws[round][0];
    const tsumo = winScore(game, 0, hand, draw, true, inRiichi);
    if (tsumo) {
      hand = [...hand, draw];
      return end({ kind: "tsumo", round, score: tsumo });
    }

    let discard: Tile;
    if (inRiichi) {
      discard = draw;
    } else if (round >= discards.length) {
      const hand14 = [...hand, draw];
      const canRiichi = riichiAt === null && wallLeft(round * 4 + 1) >= 4;
      return {
        decision: {
          round,
          problem: { hand: sortTiles(hand), draw },
          seen: toCounts([...rivers.flat(), game.doraIndicator]),
          rivers,
          riichi: riichiMarks(round),
          furiten: isFuriten(hand, rivers[0]),
          riichiTiles: canRiichi ? tenpaiDiscards(hand14) : [],
          missedRon,
        },
        outcome: null,
      };
    } else {
      discard = discards[round];
    }
    hand = remove([...hand, draw], discard);
    rivers[0].push(discard);
    missedRon = [];
    tempFuriten = false;
    const playerRiichi = riichiAt !== null && riichiAt <= round;

    for (let seat = 1; seat <= RIVALS; seat++) {
      const r = game.rivals[seat - 1];
      const rivalHand = r.hands[round];
      if (!rivalHand || isFuriten(rivalHand, r.discards.slice(0, round))) continue;
      const ron = winScore(game, seat, rivalHand, discard, false, r.riichiAt !== null && r.riichiAt < round);
      if (ron && ron.yaku.length > 0) return end({ kind: "dealt-in", round, winner: seat, score: ron });
    }
    for (let seat = 1; seat <= RIVALS; seat++) {
      const re = game.rivalEnd;
      if (re && re.round === round && re.seat === seat && re.kind === "tsumo") return end({ kind: "rival-tsumo", round, winner: seat, score: re.score });
      const rivalDiscard = game.rivals[seat - 1].discards[round];
      rivers[seat].push(rivalDiscard);
      const ron = winScore(game, 0, hand, rivalDiscard, false, playerRiichi);
      if (ron && !tempFuriten && !isFuriten(hand, rivers[0])) {
        if (ron.yaku.length > 0) return end({ kind: "ron", round, from: seat, score: ron });
        // No yaku: the tile has to pass, and passing a winning tile means no ron until your next discard.
        missedRon.push({ tile: rivalDiscard, from: seat });
        tempFuriten = true;
      }
      if (re && re.round === round && re.seat === seat) return end({ kind: "rival-ron", round, winner: re.winner, from: seat, score: re.score });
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

/**
 * Plays the player's efficiency route to the end, declaring riichi on reaching
 * tenpai. With the tiebreak (as the player's discards are graded) the route is
 * a right answer every turn; without it, it's much cheaper.
 */
export function playOptimally(game: ScriptedGame, tiebreak = true): { discards: Tile[]; riichiAt: number | null; outcome: Outcome } {
  const discards: Tile[] = [];
  let riichiAt: number | null = null;
  for (;;) {
    const state = playGame(game, discards, riichiAt);
    if (state.outcome) return { discards, riichiAt, outcome: state.outcome };
    const discard = optimalDiscard(state.decision, tiebreak);
    if (state.decision.riichiTiles.includes(discard)) riichiAt = state.decision.round;
    discards.push(discard);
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
    const { rivals, rivalEnd } = scriptRivals({ doraIndicator }, rivalHands, draws);
    // Cheap reject: the rivals finish before the player could have won.
    if (rivalEnd && rivalEnd.round + 1 < minParRound) continue;
    const game: ScriptedGame = {
      start,
      draws,
      doraIndicator,
      rivals,
      rivalEnd,
      parDiscards: [],
      parRiichi: null,
      parOutcome: { kind: "exhausted", round: 0 },
    };
    // Filter with the cheap route first; only walls it wins get the exact one.
    const wins = (o: Outcome) => playerWon(o) && o.round + 1 >= minParRound;
    if (!wins(playOptimally(game, false).outcome)) continue;
    const par = playOptimally(game);
    if (!wins(par.outcome)) continue;
    return { ...game, parDiscards: par.discards, parRiichi: par.riichiAt, parOutcome: par.outcome };
  }
  throw new Error("Could not deal a winnable game");
}
