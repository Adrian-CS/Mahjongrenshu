import { describe, expect, it } from "vitest";
import { GAME_ROUNDS, ScriptedGame, generateGame, playGame, playOptimally, playerWon, waits } from "../game";
import { evaluateHand } from "../evaluator";
import { seededRng } from "../generator";
import { calculateShanten } from "../shanten";
import { parseHand, toCounts } from "../tiles";

const t = (s: string) => parseHand(s)[0];

describe("scripted game with rivals", () => {
  const rng = seededRng(3);
  const games = Array.from({ length: 6 }, () => generateGame({ rng, minStartShanten: 2, maxStartShanten: 3 }));

  it("deals a legal wall that the efficiency route wins", () => {
    for (const game of games) {
      const all = [...game.start, ...game.draws.flat(), ...game.rivals.map((r) => r.hands[0]).flat(), game.doraIndicator];
      expect(all).toHaveLength(4 * 13 + 4 * GAME_ROUNDS + 1);
      expect(Math.max(...toCounts(all))).toBeLessThanOrEqual(4);
      const shanten = calculateShanten(toCounts(game.start));
      expect(shanten).toBeGreaterThanOrEqual(2);
      expect(shanten).toBeLessThanOrEqual(3);
      expect(playerWon(game.parOutcome)).toBe(true);
      expect(game.parOutcome.round + 1).toBeGreaterThanOrEqual(5);
      // Replaying the stored route reproduces its outcome, before any rival wins.
      const end = playGame(game, game.parDiscards);
      expect(end.outcome).toEqual(game.parOutcome);
      if (game.rivalEnd) expect(game.rivalEnd.round).toBeGreaterThanOrEqual(game.parOutcome.round);
      expect(playOptimally(game).outcome).toEqual(game.parOutcome);
    }
  });

  it("counts every visible tile in the decision's ukeire", () => {
    const game = games[0];
    const state = playGame(game, game.parDiscards.slice(0, 3));
    expect(state.decision).not.toBeNull();
    const d = state.decision!;
    expect(d.rivers.map((r) => r.length)).toEqual([3, 3, 3, 3]);
    const seenTiles = [...d.rivers.flat(), game.doraIndicator];
    expect(d.seen).toEqual(toCounts(seenTiles));
    // Each ukeire tile's remaining copies exclude the hand and everything seen.
    const tiles = [...d.problem.hand, d.problem.draw];
    const visible = toCounts([...tiles, ...seenTiles]);
    for (const o of evaluateHand(tiles, { seen: d.seen }).options) {
      for (const u of o.ukeire.tiles) expect(u.remaining).toBe(4 - visible[u.tile]);
    }
  });

  it("ends when the player discards a rival's winning tile", () => {
    // Build a game where Shimocha is tenpai on 1s/4s from the start.
    const filler = (s: string) => parseHand(s);
    const draws = Array.from({ length: GAME_ROUNDS }, () => filler("1z2z3z4z"));
    const game: ScriptedGame = {
      start: filler("1m1m1m5m5m9p9p9p7s7s7s6z6z"),
      draws,
      doraIndicator: t("9m"),
      rivals: [
        { hands: [filler("234m567p789s11z23s"), filler("234m567p789s11z23s")], discards: [t("2z")] },
        { hands: [filler("1p3p5p7p2m4m6m8m1s3s5s7s9s"), filler("1p3p5p7p2m4m6m8m1s3s5s7s9s")], discards: [t("3z")] },
        { hands: [filler("2p4p6p8p3m5m7m9m2s4s6s8s9s"), filler("2p4p6p8p3m5m7m9m2s4s6s8s9s")], discards: [t("4z")] },
      ],
      rivalEnd: null,
      parDiscards: [],
      parOutcome: { kind: "exhausted", round: 0 },
    };
    expect(waits(game.rivals[0].hands[0])).toEqual([t("1s"), t("4s")]);
    // The player draws a 4s: cutting it deals into Shimocha.
    game.draws[0][0] = t("4s");
    expect(playGame(game, [t("4s")]).outcome).toEqual({ kind: "dealt-in", round: 0, winner: 1 });
    // Cutting a safe tile instead keeps the game going.
    expect(playGame(game, [t("6z")]).decision?.round).toBe(1);
  });
});
