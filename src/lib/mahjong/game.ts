import { msg } from "@/lib/i18n/msg";
import { evaluateHand } from "./evaluator";
import { Problem, Rng, drawTiles } from "./generator";
import { representativeDiscard } from "./review";
import { calculateShanten } from "./shanten";
import { COPIES_PER_TILE, Counts, TILE_KINDS, Tile, isHonor, sortTiles, toCounts } from "./tiles";
import { CalledMeld, HandScore, isClosedHand, meldTiles, payments, scoreHand } from "./yaku";

/**
 * Scripted game ("Partida"): one hand of riichi mahjong, East round, the
 * player in seat 0 (East, dealer) against three bots, dealt from a fixed wall.
 *
 * Wall: 52 tiles dealt, a 70-tile live wall and a 14-tile dead wall (dora
 * indicators, ura indicators, kan replacement tiles). Rules: calls (pon, chi,
 * open and closed kan, added kan), riichi, furiten (permanent, temporary and
 * riichi), yaku needed to win, situational yaku (ippatsu, double riichi,
 * haitei, houtei, rinshan, chankan, tenhou, chiihou), kan dora and ura dora,
 * fu and points, riichi sticks and noten payments. Not modelled: abortive
 * draws, nagashi mangan, multiple ron (head bump: first in turn order wins),
 * red fives. Swap-calling (kuikae) is forbidden: after a call you may not
 * discard the called tile, nor the other end of a chi's sequence.
 *
 * Bots play tile efficiency, pon dragons and their own value winds (which
 * gives them a yaku), otherwise stay closed and declare riichi on reaching
 * tenpai. They are deterministic, so the whole hand is a pure function of the
 * wall and the player's actions; it's replayed from the start on each step.
 *
 * A wall is only accepted if the player's efficiency route (optimal discard
 * every turn, riichi on reaching tenpai, no calls) wins the hand, so every
 * game can be won by playing well.
 */

/** Translated where shown: `t(SEAT_NAMES[seat])`. */
export const SEAT_NAMES = [msg("Tú"), msg("Shimocha"), msg("Toimen"), msg("Kamicha")];
export const LIVE_START = 52;
export const LIVE_END = 122;
const EAST = 27;
const START_POINTS = 25_000;

/** Bot strength: "easy" plays efficiency only; "normal" also defends against riichi and calls for tanyao. */
export type BotLevel = "easy" | "normal";

/**
 * Where a hand sits in a match. Seat 0 is always the player; seats follow
 * turn order (1 = shimocha, 2 = toimen, 3 = kamicha). The default is the
 * scripted game's: the player deals East 1 with 25 000 each.
 */
export interface RoundContext {
  /** Seat of the dealer (East this hand). */
  dealer: number;
  /** 27 = East round, 28 = South round. */
  roundWind: Tile;
  honba: number;
  /** Riichi sticks left on the table by earlier hands. */
  sticks: number;
  points: number[];
  botLevel: BotLevel;
}

export const DEFAULT_ROUND: RoundContext = {
  dealer: 0,
  roundWind: EAST,
  honba: 0,
  sticks: 0,
  points: [START_POINTS, START_POINTS, START_POINTS, START_POINTS],
  botLevel: "easy",
};

/** A seat's wind (27 = East…) for this dealer. */
export const seatWindOf = (seat: number, dealer: number): Tile => EAST + ((seat - dealer + 4) % 4);

export type CallOption = { type: "pon" } | { type: "minkan" } | { type: "chi"; tiles: [Tile, Tile] };

export type Action =
  | { type: "discard"; tile: Tile; riichi?: boolean }
  | { type: "kan"; kind: "ankan" | "kakan"; tile: Tile }
  | { type: "call"; option: CallOption | null };

export interface RiverTile {
  tile: Tile;
  /** Declared riichi with this discard (drawn sideways). */
  riichi: boolean;
  /** Taken by another seat's call. */
  called: boolean;
}

export interface Meld extends CalledMeld {
  /** Seat the called tile came from (null for a concealed kan). */
  from: number | null;
}

export interface SeatView {
  river: RiverTile[];
  melds: Meld[];
  riichi: boolean;
}

export interface TableView {
  seats: SeatView[];
  dealer: number;
  roundWind: Tile;
  honba: number;
  doraIndicators: Tile[];
  /** Tiles left in the live wall. */
  wallLeft: number;
  /** Riichi sticks on the table. */
  sticks: number;
  /** Points before this hand's result (riichi sticks already paid). */
  points: number[];
}

export interface MissedRon {
  tile: Tile;
  from: number;
}

interface DecisionBase {
  table: TableView;
  /** The player's concealed tiles (including the draw, if any) and melds. */
  hand: Tile[];
  melds: Meld[];
  /** Tiles visible outside the concealed hand, for ukeire. */
  seen: Counts;
  /** Winning tiles the player had to let pass since their last discard. */
  missedRon: MissedRon[];
}

export interface DiscardDecision extends DecisionBase {
  kind: "discard";
  /** The tile just drawn, or null right after a pon or chi. */
  drawn: Tile | null;
  /** Discards that leave the hand tenpai, when riichi can be declared. */
  riichiTiles: Tile[];
  kanOptions: { kind: "ankan" | "kakan"; tile: Tile }[];
  /** Tiles that may not be discarded now (kuikae, right after a call). */
  forbidden: Tile[];
  /** A wait is in the player's own discards: no ron. */
  furiten: boolean;
  /** How many of the player's discard decisions came before this one. */
  index: number;
}

export interface CallDecision extends DecisionBase {
  kind: "call";
  tile: Tile;
  from: number;
  options: CallOption[];
}

export type Decision = DiscardDecision | CallDecision;

export type Outcome =
  | {
      kind: "win";
      winner: number;
      /** Discarder on ron, null on tsumo. */
      from: number | null;
      winTile: Tile;
      /** Concealed tiles, winning tile included. */
      closed: Tile[];
      melds: Meld[];
      score: HandScore;
      /** Point changes per seat, riichi sticks included. */
      payments: number[];
      /** The player's draws so far. */
      turn: number;
      /** Every seat's concealed tiles at the end (the winner's without the winning tile). */
      hands: Tile[][];
    }
  | { kind: "exhausted"; tenpai: boolean[]; payments: number[]; turn: number; hands: Tile[][] };

export type GameState = { decision: Decision; outcome: null; table: TableView } | { decision: null; outcome: Outcome; table: TableView };

export interface ScriptedGame {
  /** 136 tiles: 4 × 13 dealt (seat by seat), the live wall, then the dead wall. */
  wall: Tile[];
  /** The player's efficiency route and how it ends. */
  parActions: Action[];
  parOutcome: Outcome;
}

export type Agent = (decision: Decision) => Action | null;

export interface GameOptions {
  minStartShanten?: number;
  maxStartShanten?: number;
  /** Earliest player turn (1-based) the route may win on. */
  minParTurn?: number;
  rng?: Rng;
  maxAttempts?: number;
}

interface Seat {
  closed: Tile[];
  melds: Meld[];
  river: RiverTile[];
  riichi: boolean;
  doubleRiichi: boolean;
  ippatsu: boolean;
  /** Let a winning tile pass: no ron until this seat's next discard (for good in riichi). */
  tempFuriten: boolean;
  riichiFuriten: boolean;
  discarded: boolean;
  /** Kuikae: tiles this seat may not discard right after its call. */
  forbidden: Tile[];
}

/**
 * Kuikae: after a pon, the same tile; after a chi, the called tile and, when
 * the two hand tiles are consecutive, the tile at the other end (chi 3 with
 * 4-5 forbids 3 and 6).
 */
export function kuikaeTiles(tile: Tile, option: CallOption): Tile[] {
  if (option.type !== "chi") return [tile];
  const [a, b] = [...option.tiles].sort((x, y) => x - y);
  const out = [tile];
  if (b === a + 1) {
    const other = tile < a ? b + 1 : tile > b ? a - 1 : null;
    if (other !== null && Math.floor(other / 9) === Math.floor(tile / 9) && other >= 0) out.push(other);
  }
  return out;
}

/** Whether a call leaves at least one tile that may be discarded. */
function leavesLegalDiscard(closed: Tile[], tile: Tile, option: CallOption): boolean {
  if (option.type === "minkan") return true;
  const rest = option.type === "pon" ? remove(closed, tile, 2) : remove(remove(closed, option.tiles[0]), option.tiles[1]);
  const forbidden = kuikaeTiles(tile, option);
  return rest.some((t) => !forbidden.includes(t));
}

/** Tiles that complete a hand (concealed part, `called` melds aside). */
export function waits(closed: Tile[], called = 0): Tile[] {
  const counts = toCounts(closed);
  const out: Tile[] = [];
  for (let t = 0; t < TILE_KINDS; t++) {
    if (counts[t] >= COPIES_PER_TILE) continue;
    counts[t]++;
    if (calculateShanten(counts, called) === -1) out.push(t);
    counts[t]--;
  }
  return out;
}

function remove(hand: Tile[], tile: Tile, n = 1): Tile[] {
  const out = [...hand];
  for (let k = 0; k < n; k++) {
    const i = out.indexOf(tile);
    if (i === -1) throw new Error(`Tile ${tile} is not in the hand`);
    out.splice(i, 1);
  }
  return out;
}

/** Discards that leave a hand (concealed part including the draw) tenpai. */
export function tenpaiDiscards(closed: Tile[], called = 0): Tile[] {
  return [...new Set(closed)].filter((t) => calculateShanten(toCounts(remove(closed, t)), called) === 0);
}

const count = (tiles: Tile[], t: Tile) => tiles.filter((x) => x === t).length;
const isValueTile = (tile: Tile, seatWind: Tile, roundWind: Tile) => tile >= 31 || tile === roundWind || tile === seatWind;
const isTerminalOrHonor = (t: Tile) => isHonor(t) || t % 9 === 0 || t % 9 === 8;

/**
 * How dangerous `tile` is to discard against a riichi whose river is `river`
 * (0 = safe). Genbutsu is safe; honors get safer as more copies are visible;
 * number tiles are safer on suji, and middle tiles are the most dangerous.
 */
export function dangerAgainst(tile: Tile, river: Tile[], visible: Counts): number {
  if (river.includes(tile)) return 0;
  if (isHonor(tile)) return visible[tile] >= 3 ? 1 : visible[tile] === 2 ? 2 : 4;
  const n = tile % 9; // 0..8
  const inRiver = (d: number) => n + d >= 0 && n + d <= 8 && river.includes(tile + d);
  const low = inRiver(-3);
  const high = inRiver(3);
  if (n === 0 || n === 8) return low || high ? 2 : 5;
  if (n === 1 || n === 7 || n === 2 || n === 6) {
    const side = n < 4 ? high : low;
    return side ? 3 : 7;
  }
  return low && high ? 3 : low || high ? 6 : 9;
}

/** The most efficient allowed discard for a concealed hand, as a problem for representativeDiscard. */
function efficientDiscard(closed: Tile[], called: number, seen: Counts | undefined, tiebreak: boolean, exclude: Tile[] = []): Tile {
  const problem: Problem = { hand: sortTiles(closed.slice(0, -1)), draw: closed[closed.length - 1] };
  return representativeDiscard(problem, evaluateHand(closed, { tiebreak, seen, called, exclude }));
}

/**
 * A normal bot's discard: efficiency, unless a rival is in riichi and the bot
 * isn't tenpai. Then it folds: the least dangerous tile against every riichi,
 * the most efficient among equally safe ones.
 */
function botDiscard(closed: Tile[], called: number, exclude: Tile[], riichiRivers: Tile[][], visible: Counts): Tile {
  const evaluation = evaluateHand(closed, { tiebreak: false, called, exclude });
  const best = evaluation.options[0];
  if (riichiRivers.length === 0 || best.shanten === 0) {
    const problem: Problem = { hand: sortTiles(closed.slice(0, -1)), draw: closed[closed.length - 1] };
    return representativeDiscard(problem, evaluation);
  }
  let pick = best.discard;
  let pickDanger = Infinity;
  for (const o of evaluation.options) {
    const danger = Math.max(...riichiRivers.map((r) => dangerAgainst(o.discard, r, visible)));
    if (danger < pickDanger) {
      pick = o.discard;
      pickDanger = danger;
    }
  }
  return pick;
}

/** Whether a normal bot calls this tile for tanyao: a simple tile, a hand nearly free of terminals and honors, and a call that advances it. */
function tanyaoCall(closed: Tile[], called: number, tile: Tile, option: CallOption): boolean {
  if (isTerminalOrHonor(tile) || closed.filter(isTerminalOrHonor).length > 1) return false;
  const rest = option.type === "chi" ? remove(remove(closed, option.tiles[0]), option.tiles[1]) : remove(closed, tile, 2);
  if (option.type === "chi" && option.tiles.some(isTerminalOrHonor)) return false;
  // After the call the bot discards one tile: compare its best shanten then with now.
  let after = Infinity;
  for (const t of new Set(rest)) after = Math.min(after, calculateShanten(toCounts(remove(rest, t)), called + 1));
  return after < calculateShanten(toCounts(closed), called);
}

/** The chi options for a hand on `tile` (no honors; the two tiles around it). */
function chiOptions(closed: Tile[], tile: Tile): CallOption[] {
  if (isHonor(tile)) return [];
  const r = tile % 9;
  const has = (d: number) => r + d >= 0 && r + d <= 8 && closed.includes(tile + d);
  const out: CallOption[] = [];
  for (const [a, b] of [
    [-2, -1],
    [-1, 1],
    [1, 2],
  ]) {
    if (has(a) && has(b)) out.push({ type: "chi", tiles: [tile + a, tile + b] });
  }
  return out;
}

/** Plays the hand, asking `agent` for each of the player's decisions; stops when it returns null. */
export function simulate(game: Pick<ScriptedGame, "wall">, agent: Agent, round: RoundContext = DEFAULT_ROUND): GameState {
  const { wall } = game;
  const { dealer: DEALER, roundWind: ROUND_WIND, honba, botLevel } = round;
  const dead = wall.slice(LIVE_END);
  const seats: Seat[] = [0, 1, 2, 3].map((s) => ({
    closed: wall.slice(s * 13, s * 13 + 13),
    melds: [],
    river: [],
    riichi: false,
    doubleRiichi: false,
    ippatsu: false,
    tempFuriten: false,
    riichiFuriten: false,
    discarded: false,
    forbidden: [],
  }));
  const points = [...round.points];
  let live = LIVE_START;
  let liveEnd = LIVE_END;
  let kans = 0;
  let sticks = round.sticks;
  let anyCall = false;
  let playerTurns = 0;
  let playerDiscards = 0;
  let missedRon: MissedRon[] = [];

  const doraIndicators = () => dead.slice(0, 1 + kans);
  const table = (): TableView => ({
    seats: seats.map((s) => ({ river: s.river.map((r) => ({ ...r })), melds: s.melds.map((m) => ({ ...m })), riichi: s.riichi })),
    dealer: DEALER,
    roundWind: ROUND_WIND,
    honba,
    doraIndicators: doraIndicators(),
    wallLeft: liveEnd - live,
    sticks,
    points: [...points],
  });
  /** Every tile face up on the table: discards, melds and dora indicators. */
  const seenOnTable = (): Counts => {
    const tiles: Tile[] = [...doraIndicators()];
    for (const s of seats) {
      for (const r of s.river) if (!r.called) tiles.push(r.tile);
      for (const m of s.melds) tiles.push(...meldTiles(m));
    }
    return toCounts(tiles);
  };
  const furitenOf = (s: Seat) => waits(s.closed, s.melds.length).some((w) => s.river.some((r) => r.tile === w));

  const scoreFor = (seat: number, closed: Tile[], winTile: Tile, tsumo: boolean, flags: { haitei?: boolean; houtei?: boolean; rinshan?: boolean; chankan?: boolean }) => {
    const s = seats[seat];
    const firstDraw = tsumo && !s.discarded && !anyCall;
    return scoreHand(
      closed,
      {
        winTile,
        tsumo,
        riichi: s.riichi,
        doubleRiichi: s.doubleRiichi,
        ippatsu: s.ippatsu,
        ...flags,
        tenhou: firstDraw && seat === DEALER,
        chiihou: firstDraw && seat !== DEALER,
        seatWind: seatWindOf(seat, DEALER),
        roundWind: ROUND_WIND,
        doraIndicators: doraIndicators(),
        uraIndicators: dead.slice(5, 5 + 1 + kans),
      },
      s.melds,
    );
  };

  const win = (winner: number, from: number | null, winTile: Tile, closed: Tile[], score: HandScore): GameState => {
    const pay = payments(score.base, winner, from, DEALER);
    // Honba: 300 per counter, from the discarder or split among everyone on tsumo.
    for (let k = 0; k < 4; k++) {
      if (k === winner) continue;
      const extra = from === null ? 100 * honba : k === from ? 300 * honba : 0;
      pay[k] -= extra;
      pay[winner] += extra;
    }
    pay[winner] += sticks * 1000;
    return {
      decision: null,
      outcome: {
        kind: "win",
        winner,
        from,
        winTile,
        closed: sortTiles(closed),
        melds: seats[winner].melds,
        score,
        payments: pay,
        turn: playerTurns,
        hands: seats.map((x, i) => sortTiles(i === winner ? remove(closed, winTile) : x.closed)),
      },
      table: table(),
    };
  };

  const callMeld = (caller: number, from: number, tile: Tile, option: CallOption) => {
    const s = seats[caller];
    seats[from].river[seats[from].river.length - 1].called = true;
    anyCall = true;
    for (const x of seats) x.ippatsu = false;
    s.forbidden = kuikaeTiles(tile, option);
    if (option.type === "chi") {
      for (const t of option.tiles) s.closed = remove(s.closed, t);
      s.melds.push({ kind: "chi", tile: Math.min(tile, ...option.tiles), from });
    } else {
      s.closed = remove(s.closed, tile, option.type === "pon" ? 2 : 3);
      s.melds.push({ kind: option.type, tile, from });
      if (option.type === "minkan") kans++;
    }
  };

  /** A discard by `seat`. Returns the ron that ends the hand, if any. */
  const discard = (seat: number, tile: Tile, riichi: boolean): GameState | null => {
    const s = seats[seat];
    s.closed = remove(s.closed, tile);
    s.river.push({ tile, riichi, called: false });
    if (riichi) {
      s.riichi = true;
      s.doubleRiichi = !s.discarded && !anyCall;
      s.ippatsu = true;
      points[seat] -= 1000;
      sticks++;
    } else {
      s.ippatsu = false;
    }
    s.discarded = true;
    s.tempFuriten = false;
    s.forbidden = [];
    if (seat === 0) missedRon = [];
    const houtei = live >= liveEnd;
    for (let k = 1; k < 4; k++) {
      const r = (seat + k) % 4;
      const o = seats[r];
      const closed = [...o.closed, tile];
      if (calculateShanten(toCounts(closed), o.melds.length) !== -1) continue;
      const furiten = furitenOf(o) || o.tempFuriten || o.riichiFuriten;
      const score = scoreFor(r, closed, tile, false, { houtei });
      if (!furiten && score && score.yaku.length > 0) return win(r, seat, tile, closed, score);
      if (!furiten && r === 0) missedRon.push({ tile, from: seat });
      o.tempFuriten = true;
      if (o.riichi) o.riichiFuriten = true;
    }
    return null;
  };

  let seat = DEALER;
  let mode: "draw" | "rinshan" | "afterCall" = "draw";
  for (;;) {
    const s = seats[seat];
    let drawn: Tile | null = null;
    if (mode === "draw") {
      if (live >= liveEnd) break;
      drawn = wall[live++];
    } else if (mode === "rinshan") {
      drawn = dead[10 + kans - 1];
      liveEnd--; // the dead wall is topped up from the end of the live wall
    }
    if (drawn !== null) {
      s.closed.push(drawn);
      if (seat === 0) playerTurns++;
      if (calculateShanten(toCounts(s.closed), s.melds.length) === -1) {
        const score = scoreFor(seat, s.closed, drawn, true, { haitei: mode === "draw" && live >= liveEnd, rinshan: mode === "rinshan" });
        if (score && score.yaku.length > 0) return win(seat, null, drawn, s.closed, score);
      }
    }

    // The seat's action: a discard, or a kan (then it draws again).
    let tile: Tile;
    let riichi = false;
    if (s.riichi && drawn !== null) {
      tile = drawn;
    } else if (seat === 0) {
      const closedHand = isClosedHand(s.melds);
      const canKan = drawn !== null && kans < 4 && live < liveEnd;
      const decision: DiscardDecision = {
        kind: "discard",
        table: table(),
        hand: [...s.closed],
        melds: s.melds.map((m) => ({ ...m })),
        seen: seenOnTable(),
        missedRon: [...missedRon],
        drawn,
        riichiTiles: closedHand && liveEnd - live >= 4 ? tenpaiDiscards(s.closed, s.melds.length) : [],
        kanOptions: canKan
          ? [
              ...[...new Set(s.closed)].filter((t) => count(s.closed, t) === 4).map((t) => ({ kind: "ankan" as const, tile: t })),
              ...s.melds.filter((m) => m.kind === "pon" && s.closed.includes(m.tile)).map((m) => ({ kind: "kakan" as const, tile: m.tile })),
            ]
          : [],
        forbidden: drawn === null ? [...s.forbidden] : [],
        furiten: drawn !== null && furitenOf({ ...s, closed: remove(s.closed, drawn) }),
        index: playerDiscards,
      };
      const action = agent(decision);
      if (!action) return { decision, outcome: null, table: decision.table };
      if (action.type === "kan") {
        if (!decision.kanOptions.some((k) => k.kind === action.kind && k.tile === action.tile)) throw new Error("Invalid kan");
        anyCall = true;
        for (const x of seats) x.ippatsu = false;
        if (action.kind === "ankan") {
          s.closed = remove(s.closed, action.tile, 4);
          s.melds.push({ kind: "ankan", tile: action.tile, from: null });
        } else {
          s.closed = remove(s.closed, action.tile);
          const m = s.melds.find((x) => x.kind === "pon" && x.tile === action.tile)!;
          m.kind = "kakan";
          // Chankan: a bot waiting on that tile can rob the kan.
          for (let k = 1; k < 4; k++) {
            const o = seats[k];
            const closed = [...o.closed, action.tile];
            if (calculateShanten(toCounts(closed), o.melds.length) !== -1 || furitenOf(o) || o.tempFuriten || o.riichiFuriten) continue;
            const score = scoreFor(k, closed, action.tile, false, { chankan: true });
            if (score && score.yaku.length > 0) return win(k, 0, action.tile, closed, score);
          }
        }
        kans++;
        mode = "rinshan";
        continue;
      }
      if (action.type !== "discard" || !s.closed.includes(action.tile) || decision.forbidden.includes(action.tile)) throw new Error("Invalid discard");
      if (action.riichi && !decision.riichiTiles.includes(action.tile)) throw new Error("Invalid riichi");
      tile = action.tile;
      riichi = !!action.riichi;
      playerDiscards++;
    } else {
      const exclude = drawn === null ? s.forbidden : [];
      const riichiRivers = seats.filter((o, k) => k !== seat && o.riichi).map((o) => o.river.map((r) => r.tile));
      tile =
        botLevel === "normal"
          ? botDiscard(s.closed, s.melds.length, exclude, riichiRivers, seenOnTable())
          : efficientDiscard(s.closed, s.melds.length, undefined, false, exclude);
      riichi =
        s.melds.length === 0 &&
        liveEnd - live >= 4 &&
        calculateShanten(toCounts(remove(s.closed, tile)), 0) === 0;
    }

    const ron = discard(seat, tile, riichi);
    if (ron) return ron;

    // Calls on the discard: a bot's value pon first, then the player's options.
    let next = (seat + 1) % 4;
    mode = "draw";
    if (live < liveEnd) {
      let caller: { seat: number; option: CallOption } | null = null;
      for (let k = 1; k < 4 && !caller; k++) {
        const r = (seat + k) % 4;
        const o = seats[r];
        if (r === 0 || o.riichi || count(o.closed, tile) < 2 || !leavesLegalDiscard(o.closed, tile, { type: "pon" })) continue;
        if (isValueTile(tile, seatWindOf(r, DEALER), ROUND_WIND) || (botLevel === "normal" && tanyaoCall(o.closed, o.melds.length, tile, { type: "pon" })))
          caller = { seat: r, option: { type: "pon" } };
      }
      const p = seats[0];
      if (!caller && seat !== 0 && !p.riichi) {
        const options: CallOption[] = [];
        if (count(p.closed, tile) >= 2) options.push({ type: "pon" });
        if (count(p.closed, tile) >= 3 && kans < 4) options.push({ type: "minkan" });
        if (seat === 3) options.push(...chiOptions(p.closed, tile));
        // A call that would leave only forbidden discards isn't allowed.
        for (let i = options.length - 1; i >= 0; i--) if (!leavesLegalDiscard(p.closed, tile, options[i])) options.splice(i, 1);
        if (options.length > 0) {
          const decision: CallDecision = {
            kind: "call",
            table: table(),
            hand: [...p.closed],
            melds: p.melds.map((m) => ({ ...m })),
            seen: seenOnTable(),
            missedRon: [...missedRon],
            tile,
            from: seat,
            options,
          };
          const action = agent(decision);
          if (!action) return { decision, outcome: null, table: decision.table };
          if (action.type !== "call") throw new Error("Expected a call decision");
          if (action.option) caller = { seat: 0, option: action.option };
        }
      }
      // A normal bot next in turn may chi for tanyao (the player passed or had nothing).
      const chiSeat = (seat + 1) % 4;
      if (!caller && botLevel === "normal" && chiSeat !== 0 && !seats[chiSeat].riichi) {
        const o = seats[chiSeat];
        const chi = chiOptions(o.closed, tile).find(
          (opt) => leavesLegalDiscard(o.closed, tile, opt) && tanyaoCall(o.closed, o.melds.length, tile, opt),
        );
        if (chi) caller = { seat: chiSeat, option: chi };
      }
      if (caller) {
        callMeld(caller.seat, seat, tile, caller.option);
        next = caller.seat;
        mode = caller.option.type === "minkan" ? "rinshan" : "afterCall";
        if (caller.option.type === "minkan") kans++;
      }
    }
    seat = next;
  }

  // Exhaustive draw: noten payments, 3000 split between the tenpai and noten seats.
  const tenpai = seats.map((s) => calculateShanten(toCounts(s.closed), s.melds.length) === 0);
  const n = tenpai.filter(Boolean).length;
  const pay = tenpai.map((t) => (n === 0 || n === 4 ? 0 : t ? 3000 / n : -3000 / (4 - n)));
  return {
    decision: null,
    outcome: { kind: "exhausted", tenpai, payments: pay, turn: playerTurns, hands: seats.map((x) => sortTiles(x.closed)) },
    table: table(),
  };
}

/** What a ron on `tile` would be worth to the player with this concealed hand and melds (null: not a win). */
export function playerRonScore(
  closed: Tile[],
  melds: Meld[],
  tile: Tile,
  riichi: boolean,
  doraIndicators: Tile[],
  seatWind: Tile = EAST,
  roundWind: Tile = EAST,
): HandScore | null {
  if (calculateShanten(toCounts([...closed, tile]), melds.length) !== -1) return null;
  return scoreHand([...closed, tile], { winTile: tile, tsumo: false, riichi, seatWind, roundWind, doraIndicators }, melds);
}

/** Replays the player's actions so far: the next decision, or how the hand ended. */
export function playGame(game: Pick<ScriptedGame, "wall">, actions: Action[], round: RoundContext = DEFAULT_ROUND): GameState {
  let i = 0;
  return simulate(game, () => (i < actions.length ? actions[i++] : null), round);
}

/** The player's efficiency agent: optimal discard (all visible tiles counted), riichi on tenpai, no calls or kans. */
export function optimalAgent(tiebreak = true): Agent {
  return (d) => {
    if (d.kind === "call") return { type: "call", option: null };
    const tile = efficientDiscard(d.hand, d.melds.length, d.seen, tiebreak, d.forbidden);
    return { type: "discard", tile, riichi: d.riichiTiles.includes(tile) };
  };
}

/** Plays the efficiency route to the end, recording its actions. */
export function playOptimally(game: Pick<ScriptedGame, "wall">, tiebreak = true): { actions: Action[]; outcome: Outcome } {
  const actions: Action[] = [];
  const agent = optimalAgent(tiebreak);
  const state = simulate(game, (d) => {
    const a = agent(d)!;
    actions.push(a);
    return a;
  });
  return { actions, outcome: state.outcome! };
}

export function playerWon(outcome: Outcome): boolean {
  return outcome.kind === "win" && outcome.winner === 0;
}

/** Deals a wall on which the player's efficiency route wins the hand. */
export function generateGame(options: GameOptions = {}): ScriptedGame {
  const { minStartShanten = 2, maxStartShanten = 3, minParTurn = 5, rng = Math.random, maxAttempts = 5_000 } = options;
  const wins = (o: Outcome) => playerWon(o) && o.turn >= minParTurn;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const wall = drawTiles(136, rng);
    const shanten = calculateShanten(toCounts(wall.slice(0, 13)));
    if (shanten < minStartShanten || shanten > maxStartShanten) continue;
    // Filter with the cheap route first; only walls it wins get the exact one.
    if (!wins(playOptimally({ wall }, false).outcome)) continue;
    const par = playOptimally({ wall });
    if (!wins(par.outcome)) continue;
    return { wall, parActions: par.actions, parOutcome: par.outcome };
  }
  throw new Error("Could not deal a winnable game");
}
