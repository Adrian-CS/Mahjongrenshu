import { describe, expect, it } from "vitest";
import { WinContext, doraFromIndicator, scoreHand } from "../yaku";
import { parseHand } from "../tiles";

const t = (s: string) => parseHand(s)[0];
const ctx = (win: string, extra: Partial<WinContext> = {}): WinContext => ({
  winTile: t(win),
  tsumo: false,
  riichi: false,
  seatWind: t("2z"),
  roundWind: t("1z"),
  doraIndicator: t("9m"),
  ...extra,
});
const score = (hand: string, win: string, extra?: Partial<WinContext>) => scoreHand(parseHand(hand), ctx(win, extra))!;
const names = (hand: string, win: string, extra?: Partial<WinContext>) => score(hand, win, extra).yaku.map((y) => y.name).sort();

describe("yaku", () => {
  it("finds the dora after the indicator, wrapping", () => {
    expect(doraFromIndicator(t("9m"))).toBe(t("1m"));
    expect(doraFromIndicator(t("4p"))).toBe(t("5p"));
    expect(doraFromIndicator(t("4z"))).toBe(t("1z"));
    expect(doraFromIndicator(t("7z"))).toBe(t("5z"));
  });

  it("returns null for an incomplete hand", () => {
    expect(scoreHand(parseHand("123m456p789s1122z3z"), ctx("3z"))).toBeNull();
  });

  it("a closed ron can have no yaku; tsumo and riichi always count", () => {
    expect(names("123m456p789s111s99m", "1s")).toEqual([]);
    expect(names("123m456p789s111s99m", "1s", { tsumo: true, riichi: true })).toEqual(["Menzen tsumo", "Riichi"]);
  });

  it("pinfu needs a two-sided wait and a valueless pair", () => {
    expect(names("234m567p345s678s88p", "2m")).toEqual(["Pinfu", "Tanyao"]);
    expect(names("234m567p345s678s88p", "3m")).toEqual(["Tanyao"]); // kanchan
    expect(names("112233m456p789s55p", "1m")).toEqual(["Iipeikou", "Pinfu"]);
  });

  it("counts dragons and winds", () => {
    expect(names("123m456p789s555z22z", "9s")).toEqual(["Yakuhai: Haku"]);
    expect(names("123m456p789s111z22z", "9s", { seatWind: t("1z") })).toEqual(["Viento de asiento (Este)", "Viento de ronda (Este)"]);
    expect(names("123456789m111z22z", "2z")).toEqual(["Honitsu", "Ittsu", "Viento de ronda (Este)"]);
  });

  it("concealed triplets depend on how the hand is won", () => {
    expect(names("111m333p555s777s99m", "7s")).toEqual(["Sanankou", "Toitoi"]);
    expect(score("111m333p555s777s99m", "9m", { tsumo: true })).toMatchObject({ yakuman: true, yaku: [{ name: "Suuankou", han: 13 }] });
  });

  it("chiitoitsu, kokushi and daisangen", () => {
    expect(names("1133m5577p99s2244z", "4z")).toEqual(["Chiitoitsu"]);
    expect(names("19m19p19s1234567z1m", "1m")).toEqual(["Kokushi musou"]);
    expect(names("555z666z777z123m11p", "1p")).toEqual(["Daisangen"]);
  });

  it("counts dora apart from yaku", () => {
    expect(score("123m456p789s111s11m", "1s", { tsumo: true })).toMatchObject({ han: 1, dora: 3 });
  });
});
