import { describe, expect, it } from "vitest";
import { CalledMeld, WinContext, basePoints, doraFromIndicator, payments, scoreHand } from "../yaku";
import { parseHand } from "../tiles";

const t = (s: string) => parseHand(s)[0];
const ctx = (win: string, extra: Partial<WinContext> = {}): WinContext => ({
  winTile: t(win),
  tsumo: false,
  riichi: false,
  seatWind: t("2z"),
  roundWind: t("1z"),
  doraIndicators: [t("9m")],
  ...extra,
});
const score = (hand: string, win: string, extra?: Partial<WinContext>, melds: CalledMeld[] = []) => scoreHand(parseHand(hand), ctx(win, extra), melds)!;
const names = (hand: string, win: string, extra?: Partial<WinContext>, melds: CalledMeld[] = []) =>
  score(hand, win, extra, melds).yaku.map((y) => y.name).sort();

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
    expect(score("111m333p555s777s99m", "9m", { tsumo: true })).toMatchObject({ yakuman: 1, yaku: [{ name: "Suuankou", han: 13 }] });
  });

  it("chiitoitsu, kokushi and daisangen", () => {
    expect(names("1133m5577p99s2244z", "4z")).toEqual(["Chiitoitsu"]);
    expect(names("19m19p19s1234567z1m", "1m")).toEqual(["Kokushi musou"]);
    expect(names("555z666z777z123m11p", "1p")).toEqual(["Daisangen"]);
  });

  it("counts dora apart from yaku", () => {
    expect(score("123m456p789s111s11m", "1s", { tsumo: true })).toMatchObject({ han: 1, dora: 3 });
  });

  it("open hands lose closed-only yaku and some han", () => {
    const pon = (tile: string): CalledMeld => ({ kind: "pon", tile: t(tile) });
    const chi = (tile: string): CalledMeld => ({ kind: "chi", tile: t(tile) });
    // Open honitsu + Haku, tsumo: no menzen tsumo, honitsu drops to 2.
    expect(names("123456m99m111z", "1z", { tsumo: true }, [pon("5z")]).sort()).toEqual(["Honitsu", "Viento de ronda (Este)", "Yakuhai: Haku"]);
    expect(score("123456m99m111z", "1z", { tsumo: true }, [pon("5z")]).yaku.find((y) => y.name === "Honitsu")!.han).toBe(2);
    // Open tanyao (kuitan) counts; an open hand with nothing else has no yaku.
    expect(names("234m567p66s", "6s", {}, [chi("3s"), pon("8p")])).toEqual(["Tanyao"]);
    expect(names("234m567p66s", "6s", { riichi: true }, [chi("1s"), pon("8p")])).toEqual([]);
  });

  it("situational yaku, kan dora and ura dora", () => {
    expect(names("234m567p345s678s88p", "2m", { tsumo: true, riichi: true, ippatsu: true, haitei: true })).toEqual(
      ["Haitei raoyue", "Ippatsu", "Menzen tsumo", "Pinfu", "Riichi", "Tanyao"].sort(),
    );
    const s = score("234m567p345s678s88p", "2m", { riichi: true, doraIndicators: [t("7p"), t("1m")], uraIndicators: [t("3s")] });
    expect([s.dora, s.uraDora]).toEqual([3, 1]); // 8p ×2, 2m; ura 4s
    expect(score("234m567p345s678s88p", "2m", { uraIndicators: [t("3s")] }).uraDora).toBe(0);
  });

  it("computes fu", () => {
    expect(score("234m567p345s678s88p", "2m").fu).toBe(30); // pinfu ron
    expect(score("234m567p345s678s88p", "2m", { tsumo: true }).fu).toBe(20); // pinfu tsumo
    expect(score("1133m5577p99s2244z", "4z").fu).toBe(25);
    // Closed ron 30 + concealed 999p (8) + tanki (2) = 40.
    expect(score("123m999p345s567s55m", "5m").fu).toBe(40);
    // Closed ron 30 + ankan of East (32) + kanchan (2) = 64, rounded up to 70.
    expect(score("123m456p789s99p", "8s", {}, [{ kind: "ankan", tile: t("1z") }]).fu).toBe(70);
  });

  it("turns han and fu into points", () => {
    expect(basePoints(1, 30, 0)).toEqual({ base: 240, limit: null });
    expect(basePoints(3, 70, 0)).toEqual({ base: 2000, limit: "Mangan" });
    expect(basePoints(4, 30, 0).base).toBe(1920);
    expect(basePoints(7, 30, 0).limit).toBe("Haneman");
    expect(basePoints(13, 30, 0).limit).toBe("Kazoe yakuman");
    // Non-dealer 30 fu 1 han: ron 1000; tsumo 300/500.
    expect(payments(240, 1, 2)).toEqual([0, 1000, -1000, 0]);
    expect(payments(240, 1, null)).toEqual([-500, 1100, -300, -300]);
    // Dealer mangan tsumo: 4000 all.
    expect(payments(2000, 0, null)).toEqual([12000, -4000, -4000, -4000]);
  });
});
