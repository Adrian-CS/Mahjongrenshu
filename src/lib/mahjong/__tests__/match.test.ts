import { describe, expect, it } from "vitest";
import { Action, optimalAgent, simulate } from "../game";
import { seededRng } from "../generator";
import { Match, advanceMatch, finalPoints, handResult, kyokuName, newMatch, nextHandCounters, playHand, roundOf } from "../match";

/** Plays the current hand to the end with the efficiency agent, recording the actions. */
function finishHand(match: Match): Match {
  const hand = match.hands[match.hands.length - 1];
  const agent = optimalAgent(false);
  const actions: Action[] = [];
  simulate(
    hand,
    (d) => {
      const a = agent(d)!;
      actions.push(a);
      return a;
    },
    roundOf(match.config, hand),
  );
  return { ...match, hands: [...match.hands.slice(0, -1), { ...hand, actions }] };
}

function playMatch(match: Match): { match: Match; hands: number } {
  for (let n = 1; n < 60; n++) {
    match = finishHand(match);
    const next = advanceMatch(match, seededRng(n));
    if (!next) return { match, hands: n };
    match = next;
  }
  throw new Error("Match did not end");
}

describe("offline match", () => {
  it("names the hands", () => {
    expect(kyokuName(0)).toBe("東一局");
    expect(kyokuName(6)).toBe("南三局");
  });

  for (const level of ["easy", "normal"] as const) {
    it(`plays a whole hanchan (${level} bots), zero-sum and in order`, () => {
      const { match, hands } = playMatch(newMatch("hanchan", level, seededRng(7)));
      expect(hands).toBeGreaterThanOrEqual(1);
      let prev = -1;
      for (const h of match.hands) {
        // Points plus riichi sticks on the table always add up to the start.
        expect(h.points.reduce((a, b) => a + b, 0) + h.sticks * 1000).toBe(100_000);
        expect(h.kyoku).toBeGreaterThanOrEqual(prev);
        prev = h.kyoku;
      }
      const last = match.hands[match.hands.length - 1];
      const result = handResult(playHand(match.config, last))!;
      expect(finalPoints(match.config, result).reduce((a, b) => a + b, 0)).toBe(100_000);
      expect(nextHandCounters(match.config, last, result)).toBeNull();
    });
  }

  it("keeps the dealer on a dealer win and passes it on otherwise", () => {
    let match = newMatch("east", "normal", seededRng(3));
    for (let n = 0; n < 12; n++) {
      match = finishHand(match);
      const hand = match.hands[match.hands.length - 1];
      const state = playHand(match.config, hand);
      const result = handResult(state)!;
      const next = advanceMatch(match, seededRng(100 + n));
      if (!next) break;
      const after = next.hands[next.hands.length - 1];
      const dealer = roundOf(match.config, hand).dealer;
      const stays = result.outcome.kind === "win" ? result.outcome.winner === dealer : result.outcome.tenpai[dealer];
      expect(after.kyoku).toBe(stays ? hand.kyoku : hand.kyoku + 1);
      expect(after.honba).toBe(result.outcome.kind === "win" && !stays ? 0 : hand.honba + 1);
      expect(after.sticks).toBe(result.sticks);
      match = next;
    }
  });
});
