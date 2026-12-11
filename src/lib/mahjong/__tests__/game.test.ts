import { describe, expect, it } from "vitest";
import { GAME_ROUNDS, ScriptedGame, generateGame, playGame, playOptimally, playerWon, tenpaiDiscards, waits } from "../game";
import { evaluateHand } from "../evaluator";
import { seededRng } from "../generator";
import { calculateShanten } from "../shanten";
import { parseHand, toCounts } from "../tiles";

const t = (s: string) => parseHand(s)[0];

/** A hand-built game: the player's draws and the rivals' discards are all honors that help nobody. */
function fixture(shimocha: string): ScriptedGame {
  const draws = Array.from({ length: GAME_ROUNDS }, () => parseHand("4z4z4z4z"));
  const idle = (hand: string) => ({ hands: [parseHand(hand), parseHand(hand)], discards: [t("7z")], riichiAt: null });
  return {
    start: parseHand("123m55m999p777s22z"),
    draws,
    doraIndicator: t("9m"),
    rivals: [idle(shimocha), idle("13579p2468m1357s"), idle("2468p1357m2468s9s")],
    rivalEnd: null,
    parDiscards: [],
    parRiichi: null,
    parOutcome: { kind: "exhausted", round: 0 },
  };
}

describe("scripted game with rivals", () => {
  const rng = seededRng(3);
  const games = Array.from({ length: 6 }, () => generateGame({ rng, minStartShanten: 2, maxStartShanten: 3 }));

  it("deals a legal wall that the efficiency route wins, with yaku", () => {
    for (const game of games) {
      const all = [...game.start, ...game.draws.flat(), ...game.rivals.map((r) => r.hands[0]).flat(), game.doraIndicator];
      expect(all).toHaveLength(4 * 13 + 4 * GAME_ROUNDS + 1);
      expect(Math.max(...toCounts(all))).toBeLessThanOrEqual(4);
      const shanten = calculateShanten(toCounts(game.start));
      expect(shanten).toBeGreaterThanOrEqual(2);
      expect(shanten).toBeLessThanOrEqual(3);
      expect(playerWon(game.parOutcome)).toBe(true);
      expect(game.parOutcome.round + 1).toBeGreaterThanOrEqual(5);
      if ("score" in game.parOutcome) expect(game.parOutcome.score.yaku.length).toBeGreaterThan(0);
      // Replaying the stored route reproduces its outcome, before any rival wins.
      expect(playGame(game, game.parDiscards, game.parRiichi).outcome).toEqual(game.parOutcome);
      if (game.rivalEnd) expect(game.rivalEnd.round).toBeGreaterThanOrEqual(game.parOutcome.round);
      expect(playOptimally(game).outcome).toEqual(game.parOutcome);
    }
  });

  it("counts every visible tile in the decision's ukeire", () => {
    const game = games[0];
    const state = playGame(game, game.parDiscards.slice(0, 3));
    const d = state.decision!;
    expect(d.rivers.map((r) => r.length)).toEqual([3, 3, 3, 3]);
    const seenTiles = [...d.rivers.flat(), game.doraIndicator];
    expect(d.seen).toEqual(toCounts(seenTiles));
    const tiles = [...d.problem.hand, d.problem.draw];
    const visible = toCounts([...tiles, ...seenTiles]);
    for (const o of evaluateHand(tiles, { seen: d.seen }).options) {
      for (const u of o.ukeire.tiles) expect(u.remaining).toBe(4 - visible[u.tile]);
    }
  });

  it("a rival rons the player's discard only with a yaku", () => {
    // Tanyao hand waiting on 1s-4s (a triplet rules out pinfu): only 4s gives a yaku.
    const game = fixture("234m555p345s66p23s");
    expect(waits(game.rivals[0].hands[0])).toEqual([t("1s"), t("4s")]);
    game.draws[0][0] = t("4s");
    const dealtIn = playGame(game, [t("4s")]).outcome;
    expect(dealtIn).toMatchObject({ kind: "dealt-in", round: 0, winner: 1 });
    expect(dealtIn && "score" in dealtIn && dealtIn.score.yaku.map((y) => y.name)).toContain("Tanyao");
    game.draws[0][0] = t("1s");
    expect(playGame(game, [t("1s")]).decision?.round).toBe(1);
  });

  it("the player can't ron without a yaku, and that tile leaves them in temporary furiten", () => {
    // Player: 123m 55m 999p 777s 22z, waiting on 5m/South: no yaku without riichi.
    const game = fixture("13579s2468m1357p");
    game.rivals[0].discards = [t("5m")];
    const state = playGame(game, [t("4z")]);
    expect(state.decision?.missedRon).toEqual([{ tile: t("5m"), from: 1 }]);
    // With riichi declared on that discard, the same tile wins.
    expect(playGame(game, [t("4z")], 0).outcome).toMatchObject({ kind: "ron", from: 1 });
  });

  it("offers riichi only with discards that leave tenpai", () => {
    expect(tenpaiDiscards(parseHand("123m456p789s1122z3z"))).toEqual([t("3z")]);
    const game = fixture("13579s2468m1357p");
    expect(playGame(game, []).decision?.riichiTiles).toContain(t("4z"));
  });
});
