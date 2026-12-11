import { describe, expect, it } from "vitest";
import { Action, Decision, LIVE_END, ScriptedGame, generateGame, kuikaeTiles, playGame, playOptimally, playerWon, simulate, tenpaiDiscards } from "../game";
import { evaluateHand } from "../evaluator";
import { buildWall, seededRng } from "../generator";
import { calculateShanten } from "../shanten";
import { Tile, parseHand, toCounts } from "../tiles";
import { meldTiles } from "../yaku";

const t = (s: string) => parseHand(s)[0];

/** A wall with the given hands, the first live draws and the first dead-wall tiles; the rest filled from what's left. */
function wallOf(hands: string[], live: string, dead = ""): Pick<ScriptedGame, "wall"> {
  const fixed = [...hands.map(parseHand), parseHand(live), parseHand(dead)];
  const pool = buildWall();
  for (const tile of fixed.flat()) pool.splice(pool.indexOf(tile), 1);
  const liveTiles = [...parseHand(live), ...pool.splice(0, LIVE_END - 52 - parseHand(live).length)];
  const deadTiles = [...parseHand(dead), ...pool];
  const wall = [...hands.flatMap(parseHand), ...liveTiles, ...deadTiles];
  expect(wall).toHaveLength(136);
  expect(Math.max(...toCounts(wall))).toBe(4);
  return { wall };
}

describe("scripted game", () => {
  const rng = seededRng(3);
  const games = Array.from({ length: 6 }, () => generateGame({ rng, minStartShanten: 2, maxStartShanten: 3 }));

  it("deals a full wall that the efficiency route wins with a yaku", () => {
    for (const game of games) {
      expect(toCounts(game.wall)).toEqual(new Array(34).fill(4));
      const shanten = calculateShanten(toCounts(game.wall.slice(0, 13)));
      expect(shanten).toBeGreaterThanOrEqual(2);
      expect(shanten).toBeLessThanOrEqual(3);
      expect(playerWon(game.parOutcome)).toBe(true);
      if (game.parOutcome.kind === "win") expect(game.parOutcome.score.yaku.length).toBeGreaterThan(0);
      // Replaying the stored route reproduces its outcome.
      expect(playGame(game, game.parActions).outcome).toEqual(game.parOutcome);
      expect(playOptimally(game).outcome).toEqual(game.parOutcome);
    }
  });

  it("keeps the points zero-sum", () => {
    for (const game of games) {
      const end = playGame(game, game.parActions);
      const total = end.table.points.reduce((a, b) => a + b, 0) + end.outcome!.payments.reduce((a, b) => a + b, 0);
      expect(total).toBe(100_000);
    }
  });

  it("counts every visible tile in the ukeire", () => {
    const game = games[0];
    const d = playGame(game, game.parActions.slice(0, 3)).decision!;
    expect(d.kind).toBe("discard");
    const table: Tile[] = [...d.table.doraIndicators];
    for (const s of d.table.seats) {
      table.push(...s.river.filter((r) => !r.called).map((r) => r.tile));
      table.push(...s.melds.flatMap(meldTiles));
    }
    expect(d.seen).toEqual(toCounts(table));
    const visible = toCounts([...d.hand, ...table]);
    for (const o of evaluateHand(d.hand, { seen: d.seen, called: d.melds.length }).options) {
      for (const u of o.ukeire.tiles) expect(u.remaining).toBe(4 - visible[u.tile]);
    }
  });

  it("plays on its own after riichi", () => {
    for (const game of games) {
      const i = game.parActions.findIndex((a) => a.type === "discard" && a.riichi);
      if (i === -1) continue;
      // After the riichi discard the player takes no more discard decisions.
      expect(game.parActions.slice(i + 1).every((a) => a.type === "call")).toBe(true);
    }
  });

  it("lets the player call, and then discard without drawing", () => {
    let tested = 0;
    for (const game of games) {
      const actions: Action[] = [];
      let call: Decision | null = null;
      simulate(game, (d) => {
        if (d.kind === "call") {
          call = d;
          return null;
        }
        // Cut the last tile every turn (no riichi), just to reach a call quickly.
        const a: Action = { type: "discard", tile: d.hand[d.hand.length - 1] };
        actions.push(a);
        return a;
      });
      const c = call as Decision | null;
      if (!c || c.kind !== "call") continue;
      const option = c.options[0];
      const after = playGame(game, [...actions, { type: "call", option }]);
      if (!after.decision) continue;
      expect(after.decision).toMatchObject({ kind: "discard", drawn: null });
      expect(after.decision.melds).toHaveLength(1);
      expect(after.decision.hand).toHaveLength(11);
      // Kuikae: the called tile (and a chi's other end) can't be discarded now.
      const d = after.decision;
      if (d.kind !== "discard") continue;
      expect(d.forbidden).toEqual(kuikaeTiles(c.tile, option));
      const banned = d.hand.find((t) => d.forbidden.includes(t));
      if (banned !== undefined) expect(() => playGame(game, [...actions, { type: "call", option }, { type: "discard", tile: banned }])).toThrow("Invalid discard");
      const evaluation = evaluateHand(d.hand, { seen: d.seen, called: 1, exclude: d.forbidden });
      expect(evaluation.options.every((o) => !d.forbidden.includes(o.discard))).toBe(true);
      tested++;
    }
    expect(tested).toBeGreaterThan(0);
  });

  it("offers riichi only with discards that leave tenpai", () => {
    expect(tenpaiDiscards(parseHand("123m456p789s1122z3z"))).toEqual([t("3z")]);
    expect(tenpaiDiscards(parseHand("123m456p78s1z5z7z"), 1)).toEqual([]);
    expect(tenpaiDiscards(parseHand("123m456p78s11z5z"), 1)).toEqual([t("5z")]);
  });
});

describe("ron and yaku on a hand-built wall", () => {
  // Player: 123m 55m 999p 777s 22z, waiting on 5m / South: no yaku without riichi.
  // Shimocha: 111m 222m 333m 444p 5p; drawing the last 5m it declares riichi and cuts it.
  const hands = ["123m55m999p777s22z", "111m222m333m444p5p", "468m1368p1258s13z", "479m278p3469s567z"];
  const game = wallOf(hands, "4z5m9s9s9m");

  it("can't ron without a yaku, which leaves temporary furiten", () => {
    const d = playGame(game, [{ type: "discard", tile: t("4z") }]).decision!;
    expect(d.missedRon).toEqual([{ tile: t("5m"), from: 1 }]);
  });

  it("wins the same tile with riichi (double riichi on the first discard, and ippatsu)", () => {
    const o = playGame(game, [{ type: "discard", tile: t("4z"), riichi: true }]).outcome!;
    expect(o).toMatchObject({ kind: "win", winner: 0, from: 1, winTile: t("5m") });
    if (o.kind === "win") expect(o.score.yaku.map((y) => y.name)).toEqual(["Doble riichi", "Ippatsu"]);
  });

  it("a rival rons the player's discard when it has a yaku", () => {
    // Shimocha holds tanyao tenpai on 1s-4s; the player draws and cuts 4s.
    const g = wallOf(["123m55m999p777s22z", "234m555p345s66p23s", "468m1368p1258s13z", "479m278p3469s567z"], "4s");
    const o = playGame(g, [{ type: "discard", tile: t("4s") }]).outcome!;
    expect(o).toMatchObject({ kind: "win", winner: 1, from: 0 });
    if (o.kind === "win") {
      expect(o.score.yaku.map((y) => y.name)).toContain("Tanyao");
      expect(o.payments[0]).toBeLessThan(0);
    }
  });
});

describe("kuikae", () => {
  const t = (n: string) => parseHand(n)[0];
  it("forbids the ponned tile", () => {
    expect(kuikaeTiles(t("5z"), { type: "pon" })).toEqual([t("5z")]);
  });
  it("forbids both ends of a ryanmen chi", () => {
    expect(kuikaeTiles(t("3m"), { type: "chi", tiles: [t("4m"), t("5m")] })).toEqual([t("3m"), t("6m")]);
    expect(kuikaeTiles(t("6p"), { type: "chi", tiles: [t("4p"), t("5p")] })).toEqual([t("6p"), t("3p")]);
  });
  it("forbids only the called tile for kanchan and edge chi", () => {
    expect(kuikaeTiles(t("5s"), { type: "chi", tiles: [t("4s"), t("6s")] })).toEqual([t("5s")]);
    expect(kuikaeTiles(t("7m"), { type: "chi", tiles: [t("8m"), t("9m")] })).toEqual([t("7m")]);
    expect(kuikaeTiles(t("3p"), { type: "chi", tiles: [t("1p"), t("2p")] })).toEqual([t("3p")]);
  });
});
