import { Action, BotLevel, GameState, Outcome, RoundContext, simulate } from "./game";
import { Rng, drawTiles } from "./generator";
import { Tile } from "./tiles";

/**
 * A full match against three bots (offline, no scripting): East only
 * (tonpuusen) or East + South (hanchan), with a rotating dealer, renchan,
 * honba and riichi sticks carried between hands. Seat 0 is always the player;
 * the player's starting wind is random.
 *
 * Every hand is a random wall plus the player's actions, so a match is fully
 * described by its config and hands and can be saved and replayed offline.
 */

export type MatchLength = "east" | "hanchan";

export interface MatchConfig {
  length: MatchLength;
  botLevel: BotLevel;
  /** Seat of the first dealer (East 1). */
  firstDealer: number;
}

export interface MatchHand {
  wall: Tile[];
  actions: Action[];
  /** 0-based hand index in the match: 0 = East 1, 4 = South 1… */
  kyoku: number;
  honba: number;
  sticks: number;
  points: number[];
}

export interface Match {
  config: MatchConfig;
  /** Every hand played or in play; the last one is the current hand. */
  hands: MatchHand[];
}

export const START_POINTS = 25_000;
const EAST = 27;
const KANJI_NUMBERS = ["一", "二", "三", "四"];

export function newMatch(length: MatchLength, botLevel: BotLevel, rng: Rng = Math.random): Match {
  const config: MatchConfig = { length, botLevel, firstDealer: Math.floor(rng() * 4) };
  return { config, hands: [dealHand(0, 0, 0, [START_POINTS, START_POINTS, START_POINTS, START_POINTS], rng)] };
}

function dealHand(kyoku: number, honba: number, sticks: number, points: number[], rng: Rng): MatchHand {
  return { wall: drawTiles(136, rng), actions: [], kyoku, honba, sticks, points };
}

export function roundOf(config: MatchConfig, hand: MatchHand): RoundContext {
  return {
    dealer: (config.firstDealer + hand.kyoku) % 4,
    roundWind: EAST + Math.floor(hand.kyoku / 4),
    honba: hand.honba,
    sticks: hand.sticks,
    points: hand.points,
    botLevel: config.botLevel,
  };
}

/** "東一局", "南三局"… */
export function kyokuName(kyoku: number): string {
  return `${"東南西北"[Math.floor(kyoku / 4)]}${KANJI_NUMBERS[kyoku % 4]}局`;
}

/** Replays a hand: the player's next decision, or how it ended. */
export function playHand(config: MatchConfig, hand: MatchHand): GameState {
  let i = 0;
  return simulate(hand, () => (i < hand.actions.length ? hand.actions[i++] : null), roundOf(config, hand));
}

export interface HandResult {
  outcome: Outcome;
  /** Points after the hand (riichi sticks paid, result applied). */
  points: number[];
  /** Riichi sticks still on the table (after an exhaustive draw). */
  sticks: number;
}

export function handResult(state: GameState): HandResult | null {
  if (!state.outcome) return null;
  const points = state.table.points.map((p, i) => p + state.outcome!.payments[i]);
  return { outcome: state.outcome, points, sticks: state.outcome.kind === "exhausted" ? state.table.sticks : 0 };
}

/**
 * What comes after a finished hand: the next hand's counters, or null when
 * the match is over (someone below zero, or the last hand passed without the
 * dealer staying).
 */
export function nextHandCounters(config: MatchConfig, hand: MatchHand, result: HandResult): { kyoku: number; honba: number } | null {
  const dealer = (config.firstDealer + hand.kyoku) % 4;
  const o = result.outcome;
  const dealerStays = o.kind === "win" ? o.winner === dealer : o.tenpai[dealer];
  const honba = o.kind === "win" && !dealerStays ? 0 : hand.honba + 1;
  const kyoku = dealerStays ? hand.kyoku : hand.kyoku + 1;
  const last = config.length === "east" ? 3 : 7;
  if (result.points.some((p) => p < 0)) return null;
  if (kyoku > last) return null;
  // The last dealer stops winning ("agari-yame") when already first.
  if (hand.kyoku === last && dealerStays && placements(result.points, config)[dealer] === 1) return null;
  return { kyoku, honba };
}

/** Plays on to the next hand, or returns null when the match is over. */
export function advanceMatch(match: Match, rng: Rng = Math.random): Match | null {
  const hand = match.hands[match.hands.length - 1];
  const result = handResult(playHand(match.config, hand));
  if (!result) throw new Error("The current hand isn't finished");
  const next = nextHandCounters(match.config, hand, result);
  if (!next) return null;
  return { ...match, hands: [...match.hands, dealHand(next.kyoku, next.honba, result.sticks, result.points, rng)] };
}

/** Places 1–4 by points; ties go to the seat closer to the first dealer. */
export function placements(points: number[], config: MatchConfig): number[] {
  const order = [0, 1, 2, 3].sort((a, b) => points[b] - points[a] || (a - config.firstDealer + 4) % 4 - (b - config.firstDealer + 4) % 4);
  const place = [0, 0, 0, 0];
  order.forEach((seat, i) => (place[seat] = i + 1));
  return place;
}

/** Final points: sticks left on the table go to the first place. */
export function finalPoints(config: MatchConfig, result: HandResult): number[] {
  const points = [...result.points];
  const place = placements(points, config);
  points[place.indexOf(1)] += result.sticks * 1000;
  return points;
}
