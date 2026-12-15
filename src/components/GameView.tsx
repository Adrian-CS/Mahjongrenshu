"use client";

import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Action,
  CallOption,
  DiscardDecision,
  GameOptions,
  HandScore,
  Meld,
  Outcome,
  SEAT_NAMES,
  ScriptedGame,
  TableView,
  Tile,
  calculateShanten,
  evaluateHand,
  explain,
  findOption,
  generateGame,
  isSameValue,
  meldTiles,
  playGame,
  playerRonScore,
  playerWon,
  sortTiles,
  tileName,
  toCounts,
  waits,
} from "@/lib/mahjong";
import { HandRow } from "./HandRow";
import { type TableEnter, reducedMotion, tableEnter, tableOf, takeDiscardRect } from "./motion";
import { Mascot, Stamp } from "./Mascot";
import { shantenLabel } from "./labels";
import { ResultPanel } from "./ResultPanel";
import { TileDisplay } from "./TileDisplay";

const STORAGE_KEY = "nanikiru:game-v4";

/** Shanten of the dealt hand per difficulty id. */
export const START_SHANTEN: Record<string, [number, number]> = {
  easy: [1, 2],
  normal: [2, 3],
  hard: [3, 4],
};

interface SavedGame {
  game: ScriptedGame;
  /** Every decision the player has taken, in order. */
  actions: Action[];
  /** Per discard decision, whether it was the optimal discard. */
  results: boolean[];
  /** Index into the shown hand of the discard whose correction is on screen (the last action). */
  chosenIndex: number | null;
}

function loadGame(): SavedGame | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as SavedGame | null;
    if (!s || s.game.wall?.length !== 136 || !Array.isArray(s.actions)) return null;
    playGame(s.game, s.actions); // throws on a corrupted game
    return s;
  } catch {
    return null;
  }
}

/** Deals in the problems web worker (it can take a few hundred ms), or here if workers fail. */
function dealGame(options: GameOptions): Promise<ScriptedGame> {
  if (typeof Worker === "undefined") return Promise.resolve(generateGame(options));
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("../workers/problems.worker.ts", import.meta.url), { type: "module" });
    } catch {
      return resolve(generateGame(options));
    }
    worker.onmessage = (e: MessageEvent<{ game: ScriptedGame }>) => {
      worker.terminate();
      resolve(e.data.game);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(generateGame(options));
    };
    worker.postMessage({ id: 0, game: options });
  });
}

async function newGame(difficultyId: string): Promise<SavedGame> {
  const [minStartShanten, maxStartShanten] = START_SHANTEN[difficultyId] ?? START_SHANTEN.normal;
  const game = await dealGame({ minStartShanten, maxStartShanten });
  return { game, actions: [], results: [], chosenIndex: null };
}

/** The tiles of a decision as a nanikiru problem: the draw apart, or the last tile after a call. */
export function asProblem(d: DiscardDecision) {
  if (d.drawn !== null) {
    const rest = [...d.hand];
    rest.splice(rest.lastIndexOf(d.drawn), 1);
    return { hand: sortTiles(rest), draw: d.drawn };
  }
  const sorted = sortTiles(d.hand);
  return { hand: sorted.slice(0, -1), draw: sorted[sorted.length - 1] };
}

export const CALL_LABEL = (o: CallOption) => (o.type === "pon" ? "Pon" : o.type === "minkan" ? "Kan" : "Chi");

export function MeldRow({ melds, size = "sm" }: { melds: Meld[]; size?: "xs" | "sm" | "md" }) {
  if (melds.length === 0) return null;
  return (
    <div className="flex flex-wrap items-end gap-2 pb-1">
      {melds.map((m, i) => (
        <span key={i} className="flex items-end gap-0.5" title={m.kind}>
          {meldTiles(m).map((t, k) =>
            m.kind === "ankan" && (k === 0 || k === 3) ? (
              <span key={k} className={`${size === "xs" ? "w-[1.15rem] sm:w-6 short:w-[4.6dvh]!" : size === "sm" ? "w-6" : "w-10 sm:w-12 short:w-[8dvh]!"} tile-down block aspect-[3/4]`} />
            ) : (
              <TileDisplay key={k} tile={t} size={size} />
            ),
          )}
        </span>
      ))}
    </div>
  );
}

/** Board units: the board is 18 river-tile widths across (--tw). */
const u = (n: number) => `calc(var(--tw) * ${n})`;

/** A river in rows of six, read by its owner; the third row runs on, as on a real table. */
/**
 * A river tile that plays its arrival once, when it mounts: the player's own
 * discard flies in from the hand, the others drop in from their owner's side
 * one after another (delay), so a round of turns reads as it happened.
 */
function Arrive({ delay, fly, className, style, title, children }: { delay: number | null; fly: boolean; className: string; style?: React.CSSProperties; title: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || delay === null || reducedMotion()) return;
    const from = fly ? takeDiscardRect() : null;
    if (from) {
      const to = el.getBoundingClientRect();
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      el.style.zIndex = "30";
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` }, { transform: "none" }], {
        duration: 260,
        easing: "cubic-bezier(.25,.8,.35,1)",
      }).onfinish = () => (el.style.zIndex = "");
    } else {
      el.animate([{ opacity: 0, transform: "translateY(70%) scale(1.3)" }, { opacity: 1, transform: "none" }], {
        duration: 240,
        delay,
        easing: "cubic-bezier(.3,.9,.4,1.15)",
        fill: "backwards",
      });
    }
    // Only on mount: a tile arrives once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <span ref={ref} title={title} className={`relative ${className}`} style={style}>
      {children}
    </span>
  );
}

function BoardRiver({ river, misses, delays, own }: { river: TableView["seats"][number]["river"]; misses?: boolean[]; delays?: (number | null)[]; own: boolean }) {
  const rows = [river.slice(0, 6), river.slice(6, 12), river.slice(12)];
  return (
    <div className="absolute flex flex-col" style={{ left: u(6), top: u(12.45) }}>
      {rows.map((row, r) => (
        <div key={r} className="flex items-center" style={{ height: u(4 / 3) }}>
          {row.map((d, k) => {
            const i = r * 6 + k;
            const title = `${tileName(d.tile)}${d.riichi ? " · riichi" : ""}${d.called ? " · cantado" : ""}`;
            const tile = <TileDisplay tile={d.tile} size="board" state={misses?.[i] === false ? "miss" : "idle"} />;
            const delay = delays?.[i] ?? null;
            const fly = own && delay === 0;
            return d.riichi ? (
              <Arrive key={k} delay={delay} fly={fly} title={title} className={`flex items-center justify-center ${d.called ? "opacity-40" : ""}`} style={{ width: u(4 / 3), height: u(1) }}>
                <span className="block rotate-90">{tile}</span>
              </Arrive>
            ) : (
              <Arrive key={k} delay={delay} fly={fly} title={title} className={`block ${d.called ? "opacity-40" : ""}`}>
                {tile}
              </Arrive>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Per tile of the player's river, whether it was an optimal discard (auto discards in riichi count as fine). */
function riverMisses(table: TableView, results: boolean[]): boolean[] {
  return table.seats[0].river.map((_, i) => results[i] ?? true);
}

const WIND_JP = ["東", "南", "西", "北"];

/**
 * Everything that belongs to one seat, drawn as if that seat sat at the bottom
 * and then turned to face its owner: the score plate on the centre panel, the
 * riichi stick, the river and (for rivals) the face-down hand and melds.
 */
function SeatLayer({ table, seat, results, payments, enter }: { table: TableView; seat: number; results: boolean[]; payments?: number[]; enter?: TableEnter }) {
  const s = table.seats[seat];
  const pay = payments?.[seat] ?? 0;
  const wind = (seat - table.dealer + 4) % 4;
  const concealed = Math.max(0, 13 - 3 * s.melds.length);
  return (
    <div className="pointer-events-none absolute inset-0" style={{ transform: `rotate(${-90 * seat}deg)` }}>
      <div
        className="absolute flex items-center justify-center leading-none tabular-nums"
        style={{ left: u(7.1), width: u(3.8), top: u(10.5), height: u(1.45), gap: u(0.25), fontSize: u(0.6) }}
        title={`${SEAT_NAMES[seat]} · ${WIND_JP[wind]}`}
      >
        <b className={`font-serif ${wind === 0 ? "text-[#ff8a74]" : "text-white"}`} style={{ fontSize: u(0.8) }}>
          {WIND_JP[wind]}
        </b>
        <span className="flex flex-col items-start" style={{ gap: u(0.08) }}>
          <span className={seat === 0 ? "font-bold text-[#ffd27a]" : "text-[#d6e2dc]"}>{(table.points[seat] + pay).toLocaleString("es-ES")}</span>
          {pay !== 0 && (
            <b className={pay > 0 ? "text-[#9fe3b8]" : "text-[#ffb4a8]"} style={{ fontSize: u(0.5) }}>{`${pay > 0 ? "+" : ""}${pay.toLocaleString("es-ES")}`}</b>
          )}
        </span>
      </div>
      {s.riichi && (
        <span className="absolute rounded-full bg-white shadow" style={{ left: u(7.6), width: u(2.8), top: u(12.1), height: u(0.22) }} title="riichi">
          <span className="absolute top-1/2 left-1/2 -translate-1/2 rounded-full bg-[#c23b2c]" style={{ width: u(0.16), height: u(0.16) }} />
        </span>
      )}
      <BoardRiver river={s.river} misses={seat === 0 ? riverMisses(table, results) : undefined} delays={enter?.delays[seat]} own={seat === 0} />
      {seat !== 0 && (
        <div className="absolute inset-x-0 flex items-end justify-center" style={{ top: u(16.6), height: u(1.3), gap: u(0.5) }}>
          <span className="max-w-[20%] truncate text-felt-muted" style={{ fontSize: u(0.55) }}>
            {SEAT_NAMES[seat]}
          </span>
          <span className="flex" style={{ gap: u(0.04) }}>
            {Array.from({ length: concealed }, (_, i) => (
              <span key={i} className="tile-down block" style={{ width: u(0.75), height: u(1) }} />
            ))}
          </span>
          {s.melds.map((m, i) => (
            <span key={i} className="flex items-end" title={m.kind}>
              {meldTiles(m).map((t, k) =>
                m.kind === "ankan" && (k === 0 || k === 3) ? (
                  <span key={k} className="tile-down block" style={{ width: u(0.75), height: u(1) }} />
                ) : (
                  <span key={k} className="block" style={{ width: u(0.75) }}>
                    <TileDisplay tile={t} size="fill" />
                  </span>
                ),
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The table seen from your seat, the way online riichi clients lay it out:
 * a centre panel with the round, wall and dora; around it the four rivers,
 * each turned to face its owner; rivals' hands face down along the edges.
 * Your non-optimal discards are ringed.
 */
export function Table({
  table,
  results,
  payments,
  label = "東一局",
  enter,
}: {
  table: TableView;
  results: boolean[];
  payments?: number[];
  label?: string;
  /** River tiles new since the player's last decision, played back in turn. */
  enter?: TableEnter;
}) {
  return (
    <div className="board-wrap @container mx-auto">
      <div className="relative aspect-square w-full select-none" style={{ ["--tw" as string]: "calc(100cqw / 18)", marginBottom: u(-1.3) }}>
        <div
          className="table-center absolute flex flex-col items-center justify-center text-center leading-tight"
          style={{ left: u(6), top: u(6), width: u(6), height: u(6), gap: u(0.15), fontSize: u(0.55), borderRadius: u(0.7) }}
        >
          <span className="font-serif text-white" style={{ fontSize: u(0.7) }}>
            {label}
            {table.honba > 0 && <span className="text-felt-muted" style={{ fontSize: u(0.5) }}>{` ${table.honba}本場`}</span>}
          </span>
          {/* After the hand the plates carry two lines (score and change): keep the middle short. */}
          {!payments && (
            <span className="font-bold text-[#ffd27a] tabular-nums" style={{ fontSize: u(0.7) }}>
              残 {table.wallLeft}
              {table.sticks > 0 && (
                <span className="font-normal text-felt-muted" style={{ fontSize: u(0.5) }}>{` 供託${table.sticks}`}</span>
              )}
            </span>
          )}
          <span className="flex items-center" style={{ gap: u(0.08) }}>
            {table.doraIndicators.map((t, i) => (
              <span key={i} className="block" style={{ width: u(0.62) }}>
                <TileDisplay tile={t} size="fill" />
              </span>
            ))}
          </span>
        </div>
        {[0, 1, 2, 3].map((seat) => (
          <SeatLayer key={seat} table={table} seat={seat} results={results} payments={payments} enter={enter} />
        ))}
      </div>
    </div>
  );
}

export function ScoreBreakdown({ score }: { score: HandScore }) {
  const items = score.yaku.map((y) => `${y.name} · ${y.han >= 13 ? "yakuman" : `${y.han} han`}`);
  if (score.dora > 0) items.push(`Dora · ${score.dora}`);
  if (score.uraDora > 0) items.push(`Ura dora · ${score.uraDora}`);
  const han = score.han + score.dora + score.uraDora;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      {items.map((it) => (
        <span key={it} className="rounded-full bg-surface-2 px-2.5 py-0.5">
          {it}
        </span>
      ))}
      <b className="ml-1">
        → {score.yakuman ? score.limit : `${han} han ${score.fu} fu`}
        {score.limit && !score.yakuman ? ` (${score.limit})` : ""}
      </b>
    </div>
  );
}

/** Tenpai waits of the concealed hand and what a ron on each would be worth. */
export function WaitsInfo({
  hand,
  melds,
  river,
  riichi,
  dora,
  seatWind,
  roundWind,
}: {
  hand: Tile[];
  melds: Meld[];
  river: Tile[];
  riichi: boolean;
  dora: Tile[];
  seatWind?: Tile;
  roundWind?: Tile;
}) {
  const ws = waits(hand, melds.length);
  if (ws.length === 0) return null;
  const furiten = ws.some((w) => river.includes(w));
  const closedHand = melds.every((m) => m.kind === "ankan");
  const scores = ws.map((w) => playerRonScore(hand, melds, w, riichi, dora, seatWind, roundWind));
  return (
    <div className="felt-chip flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-1 text-xs">
      <span className="font-semibold">Tenpai · esperas:</span>
      {ws.map((w, i) => {
        const yaku = scores[i]?.yaku.map((y) => y.name).join(", ");
        return (
          <span key={w} className="flex items-center gap-1">
            <TileDisplay tile={w} size="sm" />
            {furiten ? "solo tsumo (furiten)" : yaku ? `ron: ${yaku}` : closedHand ? "sin yaku: solo tsumo" : "sin yaku: no puedes ganar"}
          </span>
        );
      })}
      {!riichi && !furiten && closedHand && scores.some((s) => !s?.yaku.length) && <span className="opacity-80">Con riichi, cualquier espera vale para ron.</span>}
    </div>
  );
}

export function outcomeText(o: Outcome): { title: string; detail: string } {
  if (o.kind === "exhausted") {
    const tenpai = o.tenpai.map((t, s) => (t ? SEAT_NAMES[s] : null)).filter(Boolean);
    return { title: "Ryuukyoku", detail: `Se agota el muro. En tenpai: ${tenpai.join(", ") || "nadie"}.` };
  }
  if (o.winner === 0) {
    return {
      title: o.from === null ? "¡Tsumo!" : "¡Ron!",
      detail: o.from === null ? `Completas la mano robando ${tileName(o.winTile)}.` : `${SEAT_NAMES[o.from]} descarta ${tileName(o.winTile)} y completa tu mano.`,
    };
  }
  if (o.from === 0) return { title: "Has dado ron", detail: `Tu ${tileName(o.winTile)} completa la mano de ${SEAT_NAMES[o.winner]}.` };
  return {
    title: `${SEAT_NAMES[o.winner]} hace ${o.from === null ? "tsumo" : "ron"}`,
    detail: o.from === null ? "Un rival gana antes que tú." : `Gana con el descarte de ${SEAT_NAMES[o.from]}.`,
  };
}

export function ActionList({ actions, results }: { actions: Action[]; results?: boolean[] }) {
  let n = 0;
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs">
      {actions.map((a, i) => {
        if (a.type === "discard") {
          const ok = results?.[n++];
          return (
            <span key={i} className={a.riichi ? "mx-1.5 rotate-90" : ""}>
              <TileDisplay tile={a.tile} size="sm" state={ok === false ? "miss" : "idle"} />
            </span>
          );
        }
        if (a.type === "kan") {
          return (
            <span key={i} className="tag bg-[#6a3fa3] text-white">
              kan {tileName(a.tile)}
            </span>
          );
        }
        return a.option ? (
          <span key={i} className="tag bg-sky text-white">
            {CALL_LABEL(a.option)}
          </span>
        ) : null;
      })}
    </div>
  );
}

export function HandTiles({ closed, melds, winTile, won }: { closed: Tile[]; melds: Meld[]; winTile?: Tile; won?: boolean }) {
  const shown = winTile === undefined ? sortTiles(closed) : [...sortTiles(withoutOne(closed, winTile)), winTile];
  return (
    <div className="flex flex-wrap items-end justify-center gap-0.5 pb-1">
      {shown.map((t, i) => {
        const isWin = winTile !== undefined && i === shown.length - 1;
        return (
          <span key={i} className={isWin ? "ml-2" : ""}>
            <TileDisplay tile={t} size="md" state={isWin ? (won ? "best" : "chosen") : "idle"} />
          </span>
        );
      })}
      <span className="ml-3">
        <MeldRow melds={melds} size="md" />
      </span>
    </div>
  );
}

function withoutOne(tiles: Tile[], tile: Tile): Tile[] {
  const out = [...tiles];
  out.splice(out.lastIndexOf(tile), 1);
  return out;
}

/**
 * "Partida": one scripted hand against three bots (see game.ts). After each
 * discard the usual correction is shown (ukeire counting every visible tile);
 * calls, kans and riichi are the player's choice. Nothing here counts for stats.
 */
export function GameView({ difficultyId, modeSwitch }: { difficultyId: string; modeSwitch?: ReactNode }) {
  const [state, setState] = useState<SavedGame | null>(null);
  const [dealing, setDealing] = useState(false);
  /** The player pressed "Riichi": the next discard declares it. */
  const [armed, setArmed] = useState(false);

  const deal = () => {
    setArmed(false);
    setDealing(true);
    newGame(difficultyId).then((s) => {
      setState(s);
      setDealing(false);
    });
  };

  useEffect(() => {
    // Generated after mount: random walls must not run during the static export.
    const saved = loadGame();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setState(saved);
    else deal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!state) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage unavailable: the game is just not remembered.
    }
  }, [state]);

  const view = useMemo(() => {
    if (!state) return null;
    const { game, actions, chosenIndex } = state;
    // While a correction is shown, stay on the decision that was just answered.
    const current = playGame(game, chosenIndex !== null ? actions.slice(0, -1) : actions);
    // Turns played since the previous decision, played back on the table (not while a correction is shown).
    const last = chosenIndex === null ? actions[actions.length - 1] : undefined;
    const enter = last ? tableEnter(tableOf(playGame(game, actions.slice(0, -1))), tableOf(current)!, last) : undefined;
    if (current.decision?.kind !== "discard") return { ...current, enter, evaluation: null, problem: null };
    const d = current.decision;
    const evaluation = evaluateHand(d.hand, { seen: d.seen, called: d.melds.length, exclude: d.forbidden });
    return { ...current, enter, evaluation, problem: asProblem(d) };
  }, [state]);

  if (!state || !view || dealing) return <p className="text-muted">Repartiendo…</p>;

  const { game, actions, results, chosenIndex } = state;
  const correctCount = results.filter(Boolean).length;
  const act = (action: Action) => setState({ ...state, actions: [...actions, action], chosenIndex: null });
  const newGameButton = (
    <button type="button" onClick={deal} className="btn btn-ghost btn-sm">
      Nueva partida
    </button>
  );

  // ----- End of the hand -----
  if (view.outcome) {
    const o = view.outcome;
    const won = playerWon(o);
    const { title, detail } = outcomeText(o);
    const par = game.parOutcome;
    const parText =
      par.kind === "win"
        ? `${par.from === null ? "tsumo" : "ron"} en tu turno ${par.turn} (${par.score.yaku.map((y) => y.name).join(", ")}), ${par.payments[0] > 0 ? "+" : ""}${par.payments[0]} puntos`
        : "";
    const myMelds = view.table.seats[0].melds;
    return (
      <section className="w-full space-y-4">
        <div className="table-rim w-full">
        <div className="felt space-y-3 px-2 py-4 sm:px-4">
          {o.kind === "win" && (
            <div className="space-y-1 text-center text-sm">
              <p>{o.winner === 0 ? "Tu mano ganadora" : `Mano ganadora de ${SEAT_NAMES[o.winner]}`}</p>
              <HandTiles closed={o.closed} melds={o.melds} winTile={o.winTile} won={won} />
            </div>
          )}
          {!won && (
            <div className="space-y-1 text-center text-sm">
              <p>Tu mano final · {shantenLabel(calculateShanten(toCounts(o.hands[0]), myMelds.length))}</p>
              <HandTiles closed={o.hands[0]} melds={myMelds} />
            </div>
          )}
          <Table table={view.table} results={results} payments={o.payments} enter={view.enter} />
        </div>
        </div>

        <div className="card space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-4">
            <Stamp tone={won ? "ok" : o.kind === "exhausted" ? "warn" : "ng"}>{won ? "和" : o.kind === "exhausted" ? "流" : "負"}</Stamp>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-serif text-xl font-bold tracking-wide">
                {title}
                {won && <span className="cheer ml-2">🌸</span>}
              </p>
              <p className="text-muted">{detail}</p>
              {o.kind === "win" && <ScoreBreakdown score={o.score} />}
            </div>
            <div className="text-right">
              <p className={`font-serif text-3xl font-extrabold tabular-nums ${o.payments[0] > 0 ? "text-accent" : o.payments[0] < 0 ? "text-muted" : ""}`}>
                {o.payments[0] > 0 ? "+" : ""}
                {o.payments[0].toLocaleString("es-ES")}
              </p>
              {o.kind === "win" && o.score.limit && <p className="text-sm text-muted">{o.score.limit}</p>}
            </div>
            <button type="button" onClick={deal} autoFocus className="btn btn-primary w-full sm:w-auto">
              Nueva partida →
            </button>
          </div>
          <Mascot>
            {won
              ? `¡Lo conseguiste! ${o.payments[0] > 0 ? `+${o.payments[0]} puntos` : ""} 💮`
              : o.kind === "exhausted"
                ? "Nadie gana esta vez. ¡A por la siguiente!"
                : o.from === 0
                  ? "¡Auch! Ese descarte le venía bien a un rival."
                  : "Un rival se ha adelantado. Mira la ruta óptima abajo."}{" "}
            Descartes óptimos: {correctCount} de {results.length}.
          </Mascot>
          <p className="text-sm text-muted">Ruta óptima (eficiencia, riichi en tenpai, sin llamadas): {parText}</p>
        </div>

        <div className="card space-y-2 p-4">
          <p className="text-sm font-semibold">Tus decisiones</p>
          <ActionList actions={actions} results={results} />
          <p className="pt-2 text-sm font-semibold">Ruta óptima (mismo muro)</p>
          <ActionList actions={game.parActions} />
          <p className="text-xs text-muted">
            Los rivales juegan siempre igual: si haces lo mismo, la mano se repite. Tus llamadas cambian el orden de los robos y, con él, la mano.
          </p>
        </div>
      </section>
    );
  }

  const d = view.decision!;
  const header = (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-sm text-felt-muted short:hidden">
      <span className="font-serif text-lg tracking-widest text-white">東一局</span>
      <span>eres el Este</span>
      <span>
        Óptimos {correctCount}/{results.length}
      </span>
      {view.evaluation && <span>Mano: {shantenLabel(view.evaluation.shanten)} tras el mejor descarte</span>}
    </div>
  );
  // Phone held sideways: these controls stack in the felt left of the board.
  const sideBar = (
    <div className="side-bar hidden short:block">
      <div className="flex gap-1.5 text-xs">
        {modeSwitch}
        <span className="chip font-serif">東一局 · eres 東</span>
        <span className="chip">
          Óptimos {correctCount}/{results.length}
        </span>
        {view.evaluation && <span className="text-muted">{shantenLabel(view.evaluation.shanten)} tras el mejor corte</span>}
        {newGameButton}
      </div>
    </div>
  );
  const furiten = d.kind === "discard" && d.furiten ? (
    <p className="text-center text-sm">
      <span className="tag bg-ng text-white">Furiten: solo puedes ganar por tsumo</span>
    </p>
  ) : null;
  const missed =
    d.missedRon.length > 0 ? (
      <p className="rounded-xl bg-ng-bg px-3 py-2 text-sm text-ng">
        {d.missedRon.map((m) => `${SEAT_NAMES[m.from]} descartó ${tileName(m.tile)}`).join(" y ")}, que completaba tu mano, pero sin yaku no puedes hacer ron (y dejarlo
        pasar te deja en furiten hasta tu próximo descarte).
      </p>
    ) : null;

  // ----- A call on a rival's discard -----
  if (d.kind === "call") {
    return (
      <section className="w-full space-y-4">
        {sideBar}
        <div className="table-rim w-full">
        <div className="felt space-y-3 px-2 py-4 sm:px-4 short:space-y-1 short:py-1">
          {header}
          <div className="side-note space-y-2 empty:hidden">{missed}</div>
          <Table table={d.table} results={results} enter={view.enter} />
          <div className="hand-bar space-y-3">
          <HandTiles closed={d.hand} melds={d.melds} />
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm short:flex-nowrap short:gap-1.5 short:text-xs">
            <span className="flex items-center gap-1">
              {SEAT_NAMES[d.from]} descarta <TileDisplay tile={d.tile} size="md" />
            </span>
            {d.options.map((o, i) => (
              <button
                key={i}
                type="button"
                onClick={() => act({ type: "call", option: o })}
                className={`btn btn-call ${o.type === "chi" ? "btn-riichi" : o.type === "pon" ? "btn-pon" : "btn-kan"}`}
              >
                <span className="kanji">{o.type === "chi" ? "チー" : o.type === "pon" ? "ポン" : "カン"}</span>
                <span className="es flex items-center gap-0.5">
                  {CALL_LABEL(o)}
                  {o.type === "chi" && o.tiles.map((t) => <TileDisplay key={t} tile={t} size="xs" />)}
                </span>
              </button>
            ))}
            <button type="button" autoFocus onClick={() => act({ type: "call", option: null })} className="btn btn-call btn-pass">
              <span className="kanji">見送り</span>
              <span className="es">Pasar</span>
            </button>
          </div>
          </div>
          <p className="text-center text-xs text-felt-muted short:hidden">
            Llamar abre la mano: pierdes riichi, menzen tsumo, pinfu… y sin otro yaku no podrás ganar. La ruta óptima no llama.
          </p>
        </div>
        </div>
        <div className="flex justify-end short:hidden">{newGameButton}</div>
        <div className="hand-bar-spacer" />
      </section>
    );
  }

  // ----- A discard -----
  const { evaluation, problem } = view;
  if (!evaluation || !problem) return null;
  const tiles = [...problem.hand, problem.draw];
  const chosen = chosenIndex !== null ? findOption(evaluation, tiles[chosenIndex]) : null;
  const correct = chosen ? isSameValue(chosen, evaluation.options[0]) : null;
  const explanation = chosen ? explain(problem, evaluation, chosen.discard, d.melds.length) : null;
  const lastAction = actions[actions.length - 1];
  const declaring = chosenIndex !== null && lastAction?.type === "discard" && !!lastAction.riichi;

  const discard = (index: number) => {
    if (chosenIndex !== null || d.forbidden.includes(tiles[index])) return;
    // Riichi has to be declared with a discard that leaves the hand tenpai.
    if (armed && !d.riichiTiles.includes(tiles[index])) return;
    const option = findOption(evaluation, tiles[index]);
    setState({
      ...state,
      actions: [...actions, { type: "discard", tile: option.discard, riichi: armed }],
      results: [...results, isSameValue(option, evaluation.options[0])],
      chosenIndex: index,
    });
    setArmed(false);
  };
  const heldAfter = chosen ? sortTiles(tiles.filter((_, i) => i !== chosenIndex)) : d.drawn !== null ? problem.hand : null;
  const riverTiles = d.table.seats[0].river.map((r) => r.tile);

  return (
    <section className="w-full space-y-4">
      {sideBar}
      <div className="table-rim w-full">
      <div className="felt space-y-3 px-2 py-4 sm:px-4 short:space-y-1 short:py-1">
        {header}
        <div className="side-note space-y-2 empty:hidden">
          {furiten}
          {missed}
          {chosenIndex === null && d.forbidden.length > 0 && (
            <p className="text-center text-sm text-felt-muted">
              Kuikae: tras la llamada no puedes descartar {d.forbidden.map(tileName).join(" ni ")}.
            </p>
          )}
          {heldAfter && (
            <WaitsInfo
              hand={heldAfter}
              melds={d.melds}
              river={chosen ? [...riverTiles, chosen.discard] : riverTiles}
              riichi={declaring || d.table.seats[0].riichi}
              dora={d.table.doraIndicators}
            />
          )}
          {chosen && correct !== null && (
            <p className="hidden rounded-xl bg-black/25 px-2 py-1.5 short:block">
              {correct ? "✓ " : "✗ "}
              {tileName(chosen.discard)}: {chosen.ukeire.total} tiles útiles
              {!correct && ` · mejor: ${evaluation.bestDiscards.map(tileName).join(" o ")} (${evaluation.options[0].ukeire.total})`}. Detalles abajo.
            </p>
          )}
        </div>
        <Table table={d.table} results={results} enter={view.enter} />
        <div className="hand-bar space-y-3">
        <div className="flex items-end gap-2 short:min-w-0 short:flex-1">
          <div className="min-w-0 flex-1">
            <HandRow
              hand={problem.hand}
              draw={problem.draw}
              chosenIndex={chosenIndex}
              bestDiscards={evaluation.bestDiscards}
              onDiscard={discard}
              separateDraw={d.drawn !== null}
              disabledTiles={d.forbidden}
              animate={{ drawDelay: view.enter?.total ?? 0 }}
            />
          </div>
          <MeldRow melds={d.melds} size="md" />
        </div>
        {chosenIndex !== null && (
          <button type="button" onClick={() => setState({ ...state, chosenIndex: null })} className="btn btn-primary btn-sm hidden shrink-0 self-center short:inline-flex">
            Siguiente →
          </button>
        )}
        {chosenIndex === null && (d.riichiTiles.length > 0 || d.kanOptions.length > 0) && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm short:flex-nowrap short:gap-1.5 short:pb-1">
            {d.riichiTiles.length > 0 && (
              <button type="button" onClick={() => setArmed(!armed)} aria-pressed={armed} className={`btn btn-call btn-riichi ${armed ? "on" : ""}`}>
                <span className="kanji">立直</span>
                <span className="es">{armed ? "Elige el descarte" : "Riichi"}</span>
              </button>
            )}
            {d.kanOptions.map((k) => (
              <button
                key={`${k.kind}${k.tile}`}
                type="button"
                onClick={() => act({ type: "kan", kind: k.kind, tile: k.tile })}
                className="btn btn-call btn-kan"
              >
                <span className="kanji">カン</span>
                <span className="es flex items-center gap-1">
                  {k.kind === "ankan" ? "Cerrado" : "Añadido"} <TileDisplay tile={k.tile} size="xs" />
                </span>
              </button>
            ))}
            {armed && <span className="w-full text-center text-felt-muted short:hidden">Descartes que te dejan tenpai: {d.riichiTiles.map(tileName).join(", ")}. Después robas y descartas solo.</span>}
          </div>
        )}
        </div>
      </div>
      </div>

      {chosen && correct !== null ? (
        <ResultPanel
          evaluation={evaluation}
          chosen={chosen}
          correct={correct}
          category={null}
          explanation={explanation}
          lesson={null}
          lessonStep={0}
          nextLabel={declaring ? "Siguiente turno (en riichi juegas solo) →" : "Siguiente turno →"}
          generating={false}
          onNext={() => setState({ ...state, chosenIndex: null })}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            Pulsa el tile que quieres descartar. Tsumo y ron se declaran solos si tienes yaku; los rivales también pueden ganar con tu descarte. El ukeire descuenta todos los tiles a la vista.
          </p>
          {newGameButton}
        </div>
      )}
      <div className="hand-bar-spacer" />
    </section>
  );
}
