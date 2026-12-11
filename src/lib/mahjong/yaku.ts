import { Tile, isHonor, isTerminalOrHonor, toCounts } from "./tiles";

/**
 * Yaku of a complete closed hand (no calls). Covers every closed yaku that
 * depends on the hand itself plus riichi and menzen tsumo; situational ones
 * (ippatsu, haitei/houtei, rinshan, chankan, double riichi, tenhou...) are not
 * modelled. A hand without yaku can't win by ron.
 */

export interface WinContext {
  winTile: Tile;
  tsumo: boolean;
  riichi: boolean;
  /** 27 = East ... 30 = North. */
  seatWind: Tile;
  roundWind: Tile;
  doraIndicator: Tile;
}

export interface YakuItem {
  name: string;
  /** 13 for yakuman. */
  han: number;
}

export interface HandScore {
  yaku: YakuItem[];
  /** Han from yaku; dora are counted apart (they never make a hand win). */
  han: number;
  dora: number;
  yakuman: boolean;
}

interface Meld {
  kind: "shuntsu" | "koutsu";
  /** Lowest tile of the meld. */
  tile: Tile;
}

const EAST = 27;
const HAKU = 31;
const DRAGON_NAMES = ["Haku", "Hatsu", "Chun"];
const WIND_NAMES = ["Este", "Sur", "Oeste", "Norte"];
const GREEN = new Set([19, 20, 21, 23, 25, 32]); // 2s 3s 4s 6s 8s, Hatsu

/** The dora is the tile after the indicator, wrapping within its suit, the winds and the dragons. */
export function doraFromIndicator(indicator: Tile): Tile {
  if (indicator < 27) return indicator - (indicator % 9) + (((indicator % 9) + 1) % 9);
  if (indicator < HAKU) return EAST + ((indicator - EAST + 1) % 4);
  return HAKU + ((indicator - HAKU + 1) % 3);
}

/** All ways to split counts into melds (counts must be a multiple of 3). */
function meldSplits(counts: number[], from = 0): Meld[][] {
  let i = from;
  while (i < 34 && counts[i] === 0) i++;
  if (i === 34) return [[]];
  const out: Meld[][] = [];
  if (counts[i] >= 3) {
    counts[i] -= 3;
    for (const rest of meldSplits(counts, i)) out.push([{ kind: "koutsu", tile: i }, ...rest]);
    counts[i] += 3;
  }
  if (i < 27 && i % 9 <= 6 && counts[i + 1] > 0 && counts[i + 2] > 0) {
    counts[i]--;
    counts[i + 1]--;
    counts[i + 2]--;
    for (const rest of meldSplits(counts, i)) out.push([{ kind: "shuntsu", tile: i }, ...rest]);
    counts[i]++;
    counts[i + 1]++;
    counts[i + 2]++;
  }
  return out;
}

/** Standard-form readings of a complete 14-tile hand: a pair and four melds. */
function standardReadings(counts: number[]): { pair: Tile; melds: Meld[] }[] {
  const out: { pair: Tile; melds: Meld[] }[] = [];
  for (let p = 0; p < 34; p++) {
    if (counts[p] < 2) continue;
    counts[p] -= 2;
    for (const melds of meldSplits(counts)) if (melds.length === 4) out.push({ pair: p, melds });
    counts[p] += 2;
  }
  return out;
}

const meldTiles = (m: Meld): Tile[] => (m.kind === "koutsu" ? [m.tile, m.tile, m.tile] : [m.tile, m.tile + 1, m.tile + 2]);
const suitOf = (t: Tile) => Math.floor(t / 9);

function isValuePair(tile: Tile, ctx: WinContext): boolean {
  return tile >= HAKU || tile === ctx.seatWind || tile === ctx.roundWind;
}

/** Yaku shared by every reading: menzen tsumo, riichi and the colour/terminal yaku of the tile set. */
function commonYaku(tiles: Tile[], ctx: WinContext): YakuItem[] {
  const yaku: YakuItem[] = [];
  if (ctx.riichi) yaku.push({ name: "Riichi", han: 1 });
  if (ctx.tsumo) yaku.push({ name: "Menzen tsumo", han: 1 });
  if (tiles.every((t) => !isTerminalOrHonor(t))) yaku.push({ name: "Tanyao", han: 1 });
  const suits = new Set(tiles.filter((t) => !isHonor(t)).map(suitOf));
  const honors = tiles.some(isHonor);
  if (suits.size === 1 && !honors) yaku.push({ name: "Chinitsu", han: 6 });
  else if (suits.size === 1 && honors) yaku.push({ name: "Honitsu", han: 3 });
  if (tiles.every(isTerminalOrHonor) && honors && suits.size > 0) yaku.push({ name: "Honroutou", han: 2 });
  return yaku;
}

function commonYakuman(tiles: Tile[]): YakuItem[] {
  const yaku: YakuItem[] = [];
  if (tiles.every(isHonor)) yaku.push({ name: "Tsuuiisou", han: 13 });
  if (tiles.every((t) => !isHonor(t) && isTerminalOrHonor(t))) yaku.push({ name: "Chinroutou", han: 13 });
  if (tiles.every((t) => GREEN.has(t))) yaku.push({ name: "Ryuuiisou", han: 13 });
  return yaku;
}

function readingYaku(pair: Tile, melds: Meld[], wait: { meld: number | null; kind: string }, tiles: Tile[], ctx: WinContext): YakuItem[] {
  const shuntsu = melds.filter((m) => m.kind === "shuntsu");
  const koutsu = melds.filter((m) => m.kind === "koutsu");
  // On ron, the triplet completed by the winning tile counts as open.
  const concealed = koutsu.length - (!ctx.tsumo && wait.kind === "shanpon" ? 1 : 0);
  const dragonSets = koutsu.filter((m) => m.tile >= HAKU).length;
  const windSets = koutsu.filter((m) => m.tile >= EAST && m.tile < HAKU).length;

  const yakuman: YakuItem[] = commonYakuman(tiles);
  if (concealed === 4) yakuman.push({ name: "Suuankou", han: 13 });
  if (dragonSets === 3) yakuman.push({ name: "Daisangen", han: 13 });
  if (windSets === 4) yakuman.push({ name: "Daisuushii", han: 13 });
  else if (windSets === 3 && pair >= EAST && pair < HAKU) yakuman.push({ name: "Shousuushii", han: 13 });
  const counts = toCounts(tiles);
  const suits = new Set(tiles.map(suitOf));
  if (suits.size === 1 && !isHonor(tiles[0])) {
    const base = suitOf(tiles[0]) * 9;
    const nine = [3, 1, 1, 1, 1, 1, 1, 1, 3];
    if (nine.every((n, r) => counts[base + r] >= n)) yakuman.push({ name: "Chuuren poutou", han: 13 });
  }
  if (yakuman.length > 0) return yakuman;

  const yaku = commonYaku(tiles, ctx);
  if (shuntsu.length === 4 && !isValuePair(pair, ctx) && wait.kind === "ryanmen") yaku.push({ name: "Pinfu", han: 1 });

  const seqKeys = shuntsu.map((m) => m.tile).sort((a, b) => a - b);
  let peiko = 0;
  for (let i = 0; i + 1 < seqKeys.length; i++) {
    if (seqKeys[i] === seqKeys[i + 1]) {
      peiko++;
      i++;
    }
  }
  if (peiko === 2) yaku.push({ name: "Ryanpeikou", han: 3 });
  else if (peiko === 1) yaku.push({ name: "Iipeikou", han: 1 });

  for (const m of koutsu) {
    if (m.tile >= HAKU) yaku.push({ name: `Yakuhai: ${DRAGON_NAMES[m.tile - HAKU]}`, han: 1 });
    if (m.tile === ctx.roundWind) yaku.push({ name: `Viento de ronda (${WIND_NAMES[m.tile - EAST]})`, han: 1 });
    if (m.tile === ctx.seatWind) yaku.push({ name: `Viento de asiento (${WIND_NAMES[m.tile - EAST]})`, han: 1 });
  }

  const ranks = (s: number) => shuntsu.filter((m) => suitOf(m.tile) === s).map((m) => m.tile % 9);
  if ([0, 1, 2, 3, 4, 5, 6].some((r) => [0, 1, 2].every((s) => ranks(s).includes(r)))) yaku.push({ name: "Sanshoku doujun", han: 2 });
  if ([0, 1, 2].some((s) => [0, 3, 6].every((r) => ranks(s).includes(r)))) yaku.push({ name: "Ittsu", han: 2 });
  // Sanshoku doukou: the same triplet number in all three suits.
  if ([0, 1, 2, 3, 4, 5, 6, 7, 8].some((r) => [0, 1, 2].every((s) => koutsu.some((m) => m.tile === s * 9 + r))))
    yaku.push({ name: "Sanshoku doukou", han: 2 });

  const groupsHaveTerminal = melds.every((m) => meldTiles(m).some(isTerminalOrHonor)) && isTerminalOrHonor(pair);
  if (groupsHaveTerminal && shuntsu.length > 0) {
    if (tiles.some(isHonor)) yaku.push({ name: "Chanta", han: 2 });
    else yaku.push({ name: "Junchan", han: 3 });
  }
  if (koutsu.length === 4) yaku.push({ name: "Toitoi", han: 2 });
  if (concealed === 3) yaku.push({ name: "Sanankou", han: 2 });
  if (dragonSets === 2 && pair >= HAKU) yaku.push({ name: "Shousangen", han: 2 });
  return yaku;
}

/** Where the winning tile can sit in a reading, and the wait it completes. */
function waitsOf(pair: Tile, melds: Meld[], win: Tile): { meld: number | null; kind: string }[] {
  const out: { meld: number | null; kind: string }[] = [];
  if (pair === win) out.push({ meld: null, kind: "tanki" });
  melds.forEach((m, i) => {
    if (m.kind === "koutsu") {
      if (m.tile === win) out.push({ meld: i, kind: "shanpon" });
      return;
    }
    const pos = win - m.tile;
    if (pos === 1) out.push({ meld: i, kind: "kanchan" });
    else if (pos === 0) out.push({ meld: i, kind: m.tile % 9 === 6 ? "penchan" : "ryanmen" });
    else if (pos === 2) out.push({ meld: i, kind: m.tile % 9 === 0 ? "penchan" : "ryanmen" });
  });
  return out;
}

const total = (yaku: YakuItem[]) => yaku.reduce((s, y) => s + y.han, 0);

/**
 * Scores a complete closed 14-tile hand (the winning tile included). Returns
 * null if the hand isn't complete; an empty yaku list means it can't win
 * (only possible by ron: a closed tsumo always has menzen tsumo). When the
 * hand reads several ways, the highest-scoring one is used.
 */
export function scoreHand(hand14: Tile[], ctx: WinContext): HandScore | null {
  const counts = toCounts(hand14);
  const candidates: YakuItem[][] = [];

  // Kokushi musou.
  const orphans = Array.from({ length: 34 }, (_, t) => t).filter(isTerminalOrHonor);
  if (orphans.every((t) => counts[t] >= 1) && hand14.every(isTerminalOrHonor)) candidates.push([{ name: "Kokushi musou", han: 13 }]);

  // Chiitoitsu: seven different pairs.
  if (counts.filter((c) => c === 2).length === 7) {
    const yakuman = commonYakuman(hand14);
    candidates.push(yakuman.length > 0 ? yakuman : [...commonYaku(hand14, ctx), { name: "Chiitoitsu", han: 2 }]);
  }

  for (const { pair, melds } of standardReadings(counts)) {
    for (const wait of waitsOf(pair, melds, ctx.winTile)) candidates.push(readingYaku(pair, melds, wait, hand14, ctx));
  }
  if (candidates.length === 0) return null;

  const best = candidates.reduce((a, b) => (total(b) > total(a) ? b : a));
  const yakuman = best.some((y) => y.han >= 13);
  const dora = yakuman ? 0 : hand14.filter((t) => t === doraFromIndicator(ctx.doraIndicator)).length;
  return { yaku: best, han: total(best), dora, yakuman };
}
