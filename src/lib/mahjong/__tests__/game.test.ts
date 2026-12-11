import { describe, expect, it } from "vitest";
import { GAME_DRAWS, generateGame, handAtTurn, isWinningHand, playOptimally, turnProblem } from "../game";
import { seededRng } from "../generator";
import { calculateShanten } from "../shanten";
import { parseHand, toCounts } from "../tiles";

describe("scripted game", () => {
  it("deals walls that optimal play wins, within the start shanten range", () => {
    const rng = seededRng(3);
    for (let i = 0; i < 10; i++) {
      const game = generateGame({ rng, minStartShanten: 2, maxStartShanten: 3 });
      const all = [...game.start, ...game.draws];
      expect(game.start).toHaveLength(13);
      expect(game.draws).toHaveLength(GAME_DRAWS);
      expect(Math.max(...toCounts(all))).toBeLessThanOrEqual(4);
      expect(calculateShanten(toCounts(game.start))).toBeGreaterThanOrEqual(2);
      expect(calculateShanten(toCounts(game.start))).toBeLessThanOrEqual(3);
      expect(game.parTurn).toBeGreaterThanOrEqual(6);
      expect(game.parTurn).toBeLessThanOrEqual(GAME_DRAWS);
      expect(game.parDiscards).toHaveLength(game.parTurn - 1);
      // Replaying the optimal route ends in a winning hand on the par turn.
      expect(isWinningHand(turnProblem(game, game.parDiscards, game.parTurn - 1))).toBe(true);
    }
  });

  it("tracks the hand through draws and discards", () => {
    const game = { start: parseHand("1112345678999m"), draws: parseHand("1z2z"), parTurn: 0, parDiscards: [] };
    // 1112345678999m is 13 tiles; drawing East and cutting it leaves the same hand.
    const east = parseHand("1z")[0];
    expect(handAtTurn(game, [east], 1)).toEqual(game.start);
    expect(turnProblem(game, [east], 1).draw).toBe(parseHand("2z")[0]);
    expect(() => handAtTurn(game, [parseHand("5p")[0]], 1)).toThrow();
  });

  it("stops on tsumo", () => {
    // Tenpai on 1s-4s; drawing 1s completes the hand.
    const start = parseHand("234m567p789s11z23s");
    expect(playOptimally(start, parseHand("1s2z3z4z"))).toEqual({ parTurn: 1, parDiscards: [] });
    expect(playOptimally(start, parseHand("2z3z4z"))).toBeNull();
  });
});
