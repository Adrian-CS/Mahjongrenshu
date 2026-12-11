import { evaluateHand } from "./evaluator";
import { Problem, Rng, drawTiles } from "./generator";
import { representativeDiscard } from "./review";
import { calculateShanten } from "./shanten";
import { Tile, sortTiles, toCounts } from "./tiles";

/**
 * Scripted game ("Partida"): a fixed wall is dealt, and the player draws and
 * discards turn by turn as in a real game, until tsumo or the wall runs out.
 * Only the player's own hand is simulated (no opponents, calls or ron).
 *
 * The wall is chosen in advance and only accepted if pure-efficiency play
 * (the trainer's optimal discard every turn) reaches tsumo within the game,
 * so every game can be won by playing well.
 */

/** Draws per game: roughly one player's share of a real wall. */
export const GAME_DRAWS = 18;

export interface ScriptedGame {
  /** The dealt 13-tile hand, sorted. */
  start: Tile[];
  /** The tiles drawn on each turn, in order. */
  draws: Tile[];
  /** Turn (1-based) on which optimal play wins with tsumo. */
  parTurn: number;
  /** The discards of that optimal route, one per turn before the win. */
  parDiscards: Tile[];
}

export interface GameOptions {
  /** Shanten range of the dealt 13-tile hand. */
  minStartShanten?: number;
  maxStartShanten?: number;
  /** Earliest turn optimal play may win on: too early leaves nothing to decide. */
  minParTurn?: number;
  rng?: Rng;
  maxAttempts?: number;
}

/** The 13 tiles held at the start of `turn` (0-based), after the given discards. */
export function handAtTurn(game: ScriptedGame, discards: Tile[], turn: number): Tile[] {
  const hand = [...game.start];
  for (let t = 0; t < turn; t++) {
    hand.push(game.draws[t]);
    const i = hand.indexOf(discards[t]);
    if (i === -1) throw new Error(`Discard ${discards[t]} on turn ${t + 1} is not in the hand`);
    hand.splice(i, 1);
  }
  return sortTiles(hand);
}

/** The decision of `turn` (0-based): the held 13 tiles plus that turn's draw. */
export function turnProblem(game: ScriptedGame, discards: Tile[], turn: number): Problem {
  return { hand: handAtTurn(game, discards, turn), draw: game.draws[turn] };
}

export function isWinningHand(problem: Problem): boolean {
  return calculateShanten(toCounts([...problem.hand, problem.draw])) === -1;
}

/** Plays the optimal discard every turn; returns the winning turn (1-based) and the route, or null. */
export function playOptimally(start: Tile[], draws: Tile[]): { parTurn: number; parDiscards: Tile[] } | null {
  const game: ScriptedGame = { start, draws, parTurn: 0, parDiscards: [] };
  const discards: Tile[] = [];
  for (let turn = 0; turn < draws.length; turn++) {
    const problem = turnProblem(game, discards, turn);
    if (isWinningHand(problem)) return { parTurn: turn + 1, parDiscards: discards };
    const tiles = [...problem.hand, problem.draw];
    // Without the tiebreak: it's expensive and only reorders equally fast routes.
    discards.push(representativeDiscard(problem, evaluateHand(tiles, { tiebreak: false })));
  }
  return null;
}

/** Deals a wall that optimal play can win within GAME_DRAWS turns. */
export function generateGame(options: GameOptions = {}): ScriptedGame {
  const { minStartShanten = 2, maxStartShanten = 3, minParTurn = 6, rng = Math.random, maxAttempts = 5_000 } = options;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const tiles = drawTiles(13 + GAME_DRAWS, rng);
    const start = sortTiles(tiles.slice(0, 13));
    const shanten = calculateShanten(toCounts(start));
    if (shanten < minStartShanten || shanten > maxStartShanten) continue;
    const draws = tiles.slice(13);
    const par = playOptimally(start, draws);
    if (!par || par.parTurn < minParTurn) continue;
    return { start, draws, ...par };
  }
  throw new Error("Could not deal a winnable game");
}
