import { msg } from "@/lib/i18n/msg";
import { Tile, isHonor, isTerminalOrHonor, toCounts } from "./tiles";

/**
 * Scoring of a complete hand: yaku, dora, fu and points.
 *
 * Covers every yaku and yakuman of the standard (EMA/WRC-like) list except
 * nagashi mangan, with the usual open-hand reductions (kuisagari) and kuitan
 * allowed. Situational yaku (ippatsu, haitei, rinshan...) come from the game
 * through the context. No red fives, honba or double yakuman.
 */

export type CallKind = "chi" | "pon" | "minkan" | "ankan" | "kakan";

export interface CalledMeld {
  kind: CallKind;
  /** Lowest tile of the meld. */
  tile: Tile;
}

export interface WinContext {
  winTile: Tile;
  tsumo: boolean;
  riichi: boolean;
  doubleRiichi?: boolean;
  ippatsu?: boolean;
  /** Tsumo on the last live tile / ron on the last discard. */
  haitei?: boolean;
  houtei?: boolean;
  /** Tsumo on the replacement tile after a kan / ron on a tile added to a kan. */
  rinshan?: boolean;
  chankan?: boolean;
  /** Dealer / non-dealer tsumo on their first draw, with no calls before. */
  tenhou?: boolean;
  chiihou?: boolean;
  /** 27 = East ... 30 = North. */
  seatWind: Tile;
  roundWind: Tile;
  /** Every face-up dora indicator (one more per kan). */
  doraIndicators: Tile[];
  /** Indicators under them, counted only for riichi. */
  uraIndicators?: Tile[];
}

export interface YakuItem {
  /** Translation key (msg-marked): shown with `t(name)`. */
  name: string;
  /** 13 for yakuman. */
  han: number;
}

export interface HandScore {
  yaku: YakuItem[];
  /** Han from yaku; dora are counted apart (they never make a hand win). */
  han: number;
  dora: number;
  uraDora: number;
  fu: number;
  /** Number of yakuman (0 for a normal hand). */
  yakuman: number;
  /** Basic points: fu × 2^(han + 2), capped by the limit hands. */
  base: number;
  /** "Mangan", "Haneman"... (translation keys; "2× yakuman" for several yakuman) or null below the limits. */
  limit: string | null;
}

interface Group {
  kind: "shuntsu" | "koutsu";
  tile: Tile;
  kan: boolean;
  /** Called (pon, chi, open kan), or completed by ron for a triplet. */
  open: boolean;
}

const EAST = 27;
const HAKU = 31;
// Whole names per tile, so each one is a translation key.
const YAKUHAI = [msg("Yakuhai: Haku"), msg("Yakuhai: Hatsu"), msg("Yakuhai: Chun")];
const ROUND_WIND = [msg("Viento de ronda (Este)"), msg("Viento de ronda (Sur)"), msg("Viento de ronda (Oeste)"), msg("Viento de ronda (Norte)")];
const SEAT_WIND = [msg("Viento de asiento (Este)"), msg("Viento de asiento (Sur)"), msg("Viento de asiento (Oeste)"), msg("Viento de asiento (Norte)")];
const GREEN = new Set([19, 20, 21, 23, 25, 32]); // 2s 3s 4s 6s 8s, Hatsu

/** The dora is the tile after the indicator, wrapping within its suit, the winds and the dragons. */
export function doraFromIndicator(indicator: Tile): Tile {
  if (indicator < 27) return indicator - (indicator % 9) + (((indicator % 9) + 1) % 9);
  if (indicator < HAKU) return EAST + ((indicator - EAST + 1) % 4);
  return HAKU + ((indicator - HAKU + 1) % 3);
}

/** The tiles of a called meld (4 for a kan). */
export function meldTiles(m: CalledMeld): Tile[] {
  if (m.kind === "chi") return [m.tile, m.tile + 1, m.tile + 2];
  return m.kind === "pon" ? [m.tile, m.tile, m.tile] : [m.tile, m.tile, m.tile, m.tile];
}

export const isKan = (m: CalledMeld) => m.kind === "minkan" || m.kind === "ankan" || m.kind === "kakan";
/** A hand is closed (menzen) if its only calls are concealed kans. */
export const isClosedHand = (melds: CalledMeld[]) => melds.every((m) => m.kind === "ankan");

function toGroup(m: CalledMeld): Group {
  return { kind: m.kind === "chi" ? "shuntsu" : "koutsu", tile: m.tile, kan: isKan(m), open: m.kind !== "ankan" };
}

/** All ways to split counts into melds. */
function meldSplits(counts: number[], from = 0): Tile[][][] {
  let i = from;
  while (i < 34 && counts[i] === 0) i++;
  if (i === 34) return [[]];
  const out: Tile[][][] = [];
  if (counts[i] >= 3) {
    counts[i] -= 3;
    for (const rest of meldSplits(counts, i)) out.push([[i, i, i], ...rest]);
    counts[i] += 3;
  }
  if (i < 27 && i % 9 <= 6 && counts[i + 1] > 0 && counts[i + 2] > 0) {
    counts[i]--;
    counts[i + 1]--;
    counts[i + 2]--;
    for (const rest of meldSplits(counts, i)) out.push([[i, i + 1, i + 2], ...rest]);
    counts[i]++;
    counts[i + 1]++;
    counts[i + 2]++;
  }
  return out;
}

type WaitKind = "ryanmen" | "kanchan" | "penchan" | "shanpon" | "tanki";

/** Standard-form readings of the concealed tiles, with each place the winning tile can sit. */
function readings(closed: Tile[], needed: number, win: Tile): { pair: Tile; groups: Group[]; wait: WaitKind }[] {
  const counts = toCounts(closed);
  const out: { pair: Tile; groups: Group[]; wait: WaitKind }[] = [];
  for (let p = 0; p < 34; p++) {
    if (counts[p] < 2) continue;
    counts[p] -= 2;
    for (const split of meldSplits(counts)) {
      if (split.length !== needed) continue;
      const groups: Group[] = split.map((m) => ({ kind: m[0] === m[1] ? "koutsu" : "shuntsu", tile: m[0], kan: false, open: false }));
      if (p === win) out.push({ pair: p, groups, wait: "tanki" });
      groups.forEach((g, i) => {
        let wait: WaitKind | null = null;
        if (g.kind === "koutsu") wait = g.tile === win ? "shanpon" : null;
        else if (win === g.tile + 1) wait = "kanchan";
        else if (win === g.tile) wait = g.tile % 9 === 6 ? "penchan" : "ryanmen";
        else if (win === g.tile + 2) wait = g.tile % 9 === 0 ? "penchan" : "ryanmen";
        if (!wait) return;
        // A triplet completed by ron counts as open (fu and sanankou).
        const marked = groups.map((x, k) => (k === i && wait === "shanpon" ? { ...x, open: true } : x));
        out.push({ pair: p, groups: marked, wait });
      });
    }
    counts[p] += 2;
  }
  return out;
}

const groupTiles = (g: Group): Tile[] => (g.kind === "koutsu" ? [g.tile, g.tile, g.tile] : [g.tile, g.tile + 1, g.tile + 2]);
const suitOf = (t: Tile) => Math.floor(t / 9);
const total = (yaku: YakuItem[]) => yaku.reduce((s, y) => s + y.han, 0);

/** Yaku from the situation and the tile set, shared by every reading. */
function situationalYaku(ctx: WinContext, closed: boolean): YakuItem[] {
  const yaku: YakuItem[] = [];
  if (closed && ctx.doubleRiichi) yaku.push({ name: msg("Doble riichi"), han: 2 });
  else if (closed && ctx.riichi) yaku.push({ name: msg("Riichi"), han: 1 });
  if (closed && ctx.riichi && ctx.ippatsu) yaku.push({ name: msg("Ippatsu"), han: 1 });
  if (closed && ctx.tsumo) yaku.push({ name: msg("Menzen tsumo"), han: 1 });
  if (ctx.haitei) yaku.push({ name: msg("Haitei raoyue"), han: 1 });
  if (ctx.houtei) yaku.push({ name: msg("Houtei raoyui"), han: 1 });
  if (ctx.rinshan) yaku.push({ name: msg("Rinshan kaihou"), han: 1 });
  if (ctx.chankan) yaku.push({ name: msg("Chankan"), han: 1 });
  return yaku;
}

function colourYaku(tiles: Tile[], closed: boolean): YakuItem[] {
  const yaku: YakuItem[] = [];
  if (tiles.every((t) => !isTerminalOrHonor(t))) yaku.push({ name: msg("Tanyao"), han: 1 });
  const suits = new Set(tiles.filter((t) => !isHonor(t)).map(suitOf));
  const honors = tiles.some(isHonor);
  if (suits.size === 1 && !honors) yaku.push({ name: msg("Chinitsu"), han: closed ? 6 : 5 });
  else if (suits.size === 1 && honors) yaku.push({ name: msg("Honitsu"), han: closed ? 3 : 2 });
  if (tiles.every(isTerminalOrHonor) && honors && suits.size > 0) yaku.push({ name: msg("Honroutou"), han: 2 });
  return yaku;
}

function tileSetYakuman(tiles: Tile[], ctx: WinContext): YakuItem[] {
  const yaku: YakuItem[] = [];
  if (ctx.tenhou) yaku.push({ name: msg("Tenhou"), han: 13 });
  if (ctx.chiihou) yaku.push({ name: msg("Chiihou"), han: 13 });
  if (tiles.every(isHonor)) yaku.push({ name: msg("Tsuuiisou"), han: 13 });
  if (tiles.every((t) => !isHonor(t) && isTerminalOrHonor(t))) yaku.push({ name: msg("Chinroutou"), han: 13 });
  if (tiles.every((t) => GREEN.has(t))) yaku.push({ name: msg("Ryuuiisou"), han: 13 });
  return yaku;
}

function standardYaku(pair: Tile, groups: Group[], wait: WaitKind, tiles: Tile[], closedHand: boolean, ctx: WinContext): YakuItem[] {
  const shuntsu = groups.filter((g) => g.kind === "shuntsu");
  const koutsu = groups.filter((g) => g.kind === "koutsu");
  const concealed = koutsu.filter((g) => !g.open).length;
  const kans = groups.filter((g) => g.kan).length;
  const dragonSets = koutsu.filter((g) => g.tile >= HAKU).length;
  const windSets = koutsu.filter((g) => g.tile >= EAST && g.tile < HAKU).length;

  const yakuman = tileSetYakuman(tiles, ctx);
  if (concealed === 4) yakuman.push({ name: msg("Suuankou"), han: 13 });
  if (dragonSets === 3) yakuman.push({ name: msg("Daisangen"), han: 13 });
  if (windSets === 4) yakuman.push({ name: msg("Daisuushii"), han: 13 });
  else if (windSets === 3 && pair >= EAST && pair < HAKU) yakuman.push({ name: msg("Shousuushii"), han: 13 });
  if (kans === 4) yakuman.push({ name: msg("Suukantsu"), han: 13 });
  if (closedHand && kans === 0) {
    const counts = toCounts(tiles);
    const suits = new Set(tiles.map(suitOf));
    if (suits.size === 1 && !isHonor(tiles[0])) {
      const base = suitOf(tiles[0]) * 9;
      if ([3, 1, 1, 1, 1, 1, 1, 1, 3].every((n, r) => counts[base + r] >= n)) yakuman.push({ name: msg("Chuuren poutou"), han: 13 });
    }
  }
  if (yakuman.length > 0) return yakuman;

  const yaku = [...situationalYaku(ctx, closedHand), ...colourYaku(tiles, closedHand)];
  const valuePair = pair >= HAKU || pair === ctx.seatWind || pair === ctx.roundWind;
  if (closedHand && shuntsu.length === 4 && !valuePair && wait === "ryanmen") yaku.push({ name: msg("Pinfu"), han: 1 });

  if (closedHand) {
    const seqs = shuntsu.map((g) => g.tile).sort((a, b) => a - b);
    let peiko = 0;
    for (let i = 0; i + 1 < seqs.length; i++) {
      if (seqs[i] === seqs[i + 1]) {
        peiko++;
        i++;
      }
    }
    if (peiko === 2) yaku.push({ name: msg("Ryanpeikou"), han: 3 });
    else if (peiko === 1) yaku.push({ name: msg("Iipeikou"), han: 1 });
  }

  for (const g of koutsu) {
    if (g.tile >= HAKU) yaku.push({ name: YAKUHAI[g.tile - HAKU], han: 1 });
    if (g.tile === ctx.roundWind) yaku.push({ name: ROUND_WIND[g.tile - EAST], han: 1 });
    if (g.tile === ctx.seatWind) yaku.push({ name: SEAT_WIND[g.tile - EAST], han: 1 });
  }

  const ranks = (s: number) => shuntsu.filter((g) => suitOf(g.tile) === s).map((g) => g.tile % 9);
  if ([0, 1, 2, 3, 4, 5, 6].some((r) => [0, 1, 2].every((s) => ranks(s).includes(r)))) yaku.push({ name: msg("Sanshoku doujun"), han: closedHand ? 2 : 1 });
  if ([0, 1, 2].some((s) => [0, 3, 6].every((r) => ranks(s).includes(r)))) yaku.push({ name: msg("Ittsu"), han: closedHand ? 2 : 1 });
  if ([0, 1, 2, 3, 4, 5, 6, 7, 8].some((r) => [0, 1, 2].every((s) => koutsu.some((g) => g.tile === s * 9 + r))))
    yaku.push({ name: msg("Sanshoku doukou"), han: 2 });

  const allHaveTerminal = groups.every((g) => groupTiles(g).some(isTerminalOrHonor)) && isTerminalOrHonor(pair);
  if (allHaveTerminal && shuntsu.length > 0) {
    if (tiles.some(isHonor)) yaku.push({ name: msg("Chanta"), han: closedHand ? 2 : 1 });
    else yaku.push({ name: msg("Junchan"), han: closedHand ? 3 : 2 });
  }
  if (koutsu.length === 4) yaku.push({ name: msg("Toitoi"), han: 2 });
  if (concealed === 3) yaku.push({ name: msg("Sanankou"), han: 2 });
  if (kans === 3) yaku.push({ name: msg("Sankantsu"), han: 2 });
  if (dragonSets === 2 && pair >= HAKU) yaku.push({ name: msg("Shousangen"), han: 2 });
  return yaku;
}

function standardFu(pair: Tile, groups: Group[], wait: WaitKind, yaku: YakuItem[], closedHand: boolean, ctx: WinContext): number {
  if (yaku.some((y) => y.name === "Pinfu")) return ctx.tsumo ? 20 : 30;
  let fu = 20;
  if (closedHand && !ctx.tsumo) fu += 10;
  if (ctx.tsumo) fu += 2;
  for (const g of groups) {
    if (g.kind !== "koutsu") continue;
    let f = isTerminalOrHonor(g.tile) ? 4 : 2;
    if (!g.open) f *= 2;
    if (g.kan) f *= 4;
    fu += f;
  }
  if (pair >= HAKU) fu += 2;
  if (pair === ctx.seatWind) fu += 2;
  if (pair === ctx.roundWind) fu += 2;
  if (wait === "kanchan" || wait === "penchan" || wait === "tanki") fu += 2;
  // An open hand with no fu at all still counts 30.
  if (!closedHand && fu === 20) fu = 30;
  return Math.ceil(fu / 10) * 10;
}

/** Basic points and limit name for han and fu (yakuman counted apart). */
export function basePoints(han: number, fu: number, yakuman: number): { base: number; limit: string | null } {
  if (yakuman > 0) return { base: 8000 * yakuman, limit: yakuman > 1 ? `${yakuman}× yakuman` : msg("Yakuman") };
  if (han >= 13) return { base: 8000, limit: msg("Kazoe yakuman") };
  if (han >= 11) return { base: 6000, limit: msg("Sanbaiman") };
  if (han >= 8) return { base: 4000, limit: msg("Baiman") };
  if (han >= 6) return { base: 3000, limit: msg("Haneman") };
  const base = fu * 2 ** (han + 2);
  if (han >= 5 || base >= 2000) return { base: 2000, limit: msg("Mangan") };
  return { base, limit: null };
}

const up100 = (n: number) => Math.ceil(n / 100) * 100;

/**
 * Point transfers for a win: per seat, what it gains (winner) or pays.
 * `from` is the discarder on ron, null on tsumo. `dealer` is the dealer's seat.
 */
export function payments(base: number, winner: number, from: number | null, dealer = 0, seats = 4): number[] {
  const out = new Array<number>(seats).fill(0);
  if (from !== null) {
    const pay = up100(base * (winner === dealer ? 6 : 4));
    out[from] -= pay;
    out[winner] += pay;
    return out;
  }
  for (let s = 0; s < seats; s++) {
    if (s === winner) continue;
    const pay = up100(base * (winner === dealer || s === dealer ? 2 : 1));
    out[s] -= pay;
    out[winner] += pay;
  }
  return out;
}

function countDora(tiles: Tile[], indicators: Tile[]): number {
  return indicators.reduce((n, ind) => n + tiles.filter((t) => t === doraFromIndicator(ind)).length, 0);
}

/**
 * Scores a complete hand: `closed` is the concealed part (winning tile
 * included), `melds` the called melds. Returns null if the hand isn't
 * complete; an empty yaku list means it can't win. When the hand reads
 * several ways, the reading worth the most is used.
 */
export function scoreHand(closed: Tile[], ctx: WinContext, melds: CalledMeld[] = []): HandScore | null {
  const closedHand = isClosedHand(melds);
  const allTiles = [...closed, ...melds.flatMap(meldTiles)];
  const tileSet = [...closed, ...melds.flatMap((m) => meldTiles(m).slice(0, 3))];
  const counts = toCounts(closed);
  const candidates: { yaku: YakuItem[]; fu: number }[] = [];

  if (melds.length === 0) {
    const orphans = Array.from({ length: 34 }, (_, t) => t).filter(isTerminalOrHonor);
    if (orphans.every((t) => counts[t] >= 1) && closed.every(isTerminalOrHonor)) {
      candidates.push({ yaku: [...tileSetYakuman(closed, ctx), { name: msg("Kokushi musou"), han: 13 }], fu: 0 });
    }
    if (counts.filter((c) => c === 2).length === 7) {
      const yakuman = tileSetYakuman(closed, ctx);
      const yaku = yakuman.length > 0 ? yakuman : [...situationalYaku(ctx, true), ...colourYaku(closed, true), { name: msg("Chiitoitsu"), han: 2 }];
      candidates.push({ yaku, fu: 25 });
    }
  }

  const calledGroups = melds.map(toGroup);
  for (const r of readings(closed, 4 - melds.length, ctx.winTile)) {
    const groups = [...r.groups, ...calledGroups];
    const yaku = standardYaku(r.pair, groups, r.wait, tileSet, closedHand, ctx);
    candidates.push({ yaku, fu: standardFu(r.pair, groups, r.wait, yaku, closedHand, ctx) });
  }
  if (candidates.length === 0) return null;

  const scored = candidates.map(({ yaku, fu }) => {
    const yakuman = yaku.filter((y) => y.han >= 13).length;
    const han = total(yaku);
    const dora = yakuman || yaku.length === 0 ? 0 : countDora(allTiles, ctx.doraIndicators);
    const uraDora = yakuman || yaku.length === 0 || !ctx.riichi ? 0 : countDora(allTiles, ctx.uraIndicators ?? []);
    const { base, limit } = yaku.length === 0 ? { base: 0, limit: null } : basePoints(han + dora + uraDora, fu, yakuman);
    return { yaku, han, dora, uraDora, fu, yakuman, base, limit };
  });
  return scored.reduce((a, b) => (b.base > a.base || (b.base === a.base && b.han > a.han) ? b : a));
}
