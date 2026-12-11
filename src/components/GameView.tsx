"use client";

import { useEffect, useMemo, useState } from "react";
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
function asProblem(d: DiscardDecision) {
  if (d.drawn !== null) {
    const rest = [...d.hand];
    rest.splice(rest.lastIndexOf(d.drawn), 1);
    return { hand: sortTiles(rest), draw: d.drawn };
  }
  const sorted = sortTiles(d.hand);
  return { hand: sorted.slice(0, -1), draw: sorted[sorted.length - 1] };
}

const CALL_LABEL = (o: CallOption) => (o.type === "pon" ? "Pon" : o.type === "minkan" ? "Kan" : "Chi");
const WIND = ["Este", "Sur", "Oeste", "Norte"];

function MeldRow({ melds, size = "sm" }: { melds: Meld[]; size?: "sm" | "md" }) {
  if (melds.length === 0) return null;
  return (
    <div className="flex flex-wrap items-end gap-1.5">
      {melds.map((m, i) => (
        <span key={i} className="flex items-end gap-px" title={m.kind}>
          {meldTiles(m).map((t, k) =>
            m.kind === "ankan" && (k === 0 || k === 3) ? (
              <span key={k} className={`${size === "sm" ? "w-6" : "w-10"} block aspect-[3/4] rounded-[12%] bg-emerald-950`} />
            ) : (
              <TileDisplay key={k} tile={t} size={size} />
            ),
          )}
        </span>
      ))}
    </div>
  );
}

function River({ river, misses }: { river: TableView["seats"][number]["river"]; misses?: boolean[] }) {
  return (
    <div className="flex min-h-8 flex-wrap items-end gap-0.5">
      {river.map((r, i) => (
        <span
          key={i}
          className={`rounded-[12%] ${misses?.[i] === false ? "ring-2 ring-red-500" : ""} ${r.riichi ? "mx-1.5 rotate-90" : ""} ${r.called ? "opacity-40" : ""}`}
          title={`${tileName(r.tile)}${r.riichi ? " · riichi" : ""}${r.called ? " · cantado" : ""}`}
        >
          <TileDisplay tile={r.tile} size="sm" />
        </span>
      ))}
    </div>
  );
}

/** Per tile of the player's river, whether it was an optimal discard (auto discards in riichi count as fine). */
function riverMisses(table: TableView, results: boolean[]): boolean[] {
  return table.seats[0].river.map((_, i) => results[i] ?? true);
}

/** Rivers, melds, points and the dora indicators. The player's non-optimal discards are ringed in red. */
function Table({ table, results, payments }: { table: TableView; results: boolean[]; payments?: number[] }) {
  return (
    <div className="space-y-2 rounded-lg bg-emerald-900/60 p-2 text-xs text-emerald-100">
      <div className="grid gap-2 sm:grid-cols-2">
        {[1, 2, 3, 0].map((seat) => {
          const s = table.seats[seat];
          const pay = payments?.[seat] ?? 0;
          return (
            <div key={seat} className="space-y-1">
              <p className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold">{SEAT_NAMES[seat]}</span>
                <span className="opacity-80">({WIND[seat]})</span>
                <span className="tabular-nums">
                  {table.points[seat] + pay}
                  {pay !== 0 && ` (${pay > 0 ? "+" : ""}${pay})`}
                </span>
                {s.riichi && <span className="rounded bg-sky-600 px-1 font-semibold text-white">riichi</span>}
              </p>
              <River river={s.river} misses={seat === 0 ? riverMisses(table, results) : undefined} />
              {seat !== 0 && <MeldRow melds={s.melds} />}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        Dora: {table.doraIndicators.map((t, i) => <TileDisplay key={i} tile={t} size="sm" />)}
        <span>· quedan {table.wallLeft} en el muro</span>
        {table.sticks > 0 && <span>· {table.sticks} riichi en la mesa</span>}
        <span className="opacity-80">· el ukeire descuenta todos los tiles a la vista</span>
      </div>
    </div>
  );
}

function ScoreBreakdown({ score }: { score: HandScore }) {
  const items = score.yaku.map((y) => `${y.name} ${y.han >= 13 ? "(yakuman)" : y.han}`);
  if (score.dora > 0) items.push(`Dora ${score.dora}`);
  if (score.uraDora > 0) items.push(`Ura dora ${score.uraDora}`);
  const han = score.han + score.dora + score.uraDora;
  return (
    <p>
      {items.join(" · ")} →{" "}
      <strong>
        {score.yakuman ? score.limit : `${han} han ${score.fu} fu`}
        {score.limit && !score.yakuman ? ` (${score.limit})` : ""}
      </strong>
    </p>
  );
}

/** Tenpai waits of the concealed hand and what a ron on each would be worth. */
function WaitsInfo({ hand, melds, river, riichi, dora }: { hand: Tile[]; melds: Meld[]; river: Tile[]; riichi: boolean; dora: Tile[] }) {
  const ws = waits(hand, melds.length);
  if (ws.length === 0) return null;
  const furiten = ws.some((w) => river.includes(w));
  const closedHand = melds.every((m) => m.kind === "ankan");
  const scores = ws.map((w) => playerRonScore(hand, melds, w, riichi, dora));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-emerald-900/60 px-2 py-1 text-xs text-emerald-100">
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

function outcomeText(o: Outcome): { title: string; detail: string } {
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

function ActionList({ actions, results }: { actions: Action[]; results?: boolean[] }) {
  let n = 0;
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs">
      {actions.map((a, i) => {
        if (a.type === "discard") {
          const ok = results?.[n++];
          return (
            <span key={i} className={`rounded-[12%] ${ok === false ? "ring-2 ring-red-500" : ""} ${a.riichi ? "mx-1.5 rotate-90" : ""}`}>
              <TileDisplay tile={a.tile} size="sm" />
            </span>
          );
        }
        if (a.type === "kan") {
          return (
            <span key={i} className="rounded bg-purple-700 px-1 text-white">
              kan {tileName(a.tile)}
            </span>
          );
        }
        return a.option ? (
          <span key={i} className="rounded bg-sky-700 px-1 text-white">
            {CALL_LABEL(a.option)}
          </span>
        ) : null;
      })}
    </div>
  );
}

function HandTiles({ closed, melds, winTile, won }: { closed: Tile[]; melds: Meld[]; winTile?: Tile; won?: boolean }) {
  const shown = winTile === undefined ? sortTiles(closed) : [...sortTiles(withoutOne(closed, winTile)), winTile];
  return (
    <div className="flex flex-wrap items-end justify-center gap-0.5">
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
export function GameView({ difficultyId }: { difficultyId: string }) {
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
    if (current.decision?.kind !== "discard") return { ...current, evaluation: null, problem: null };
    const d = current.decision;
    const evaluation = evaluateHand(d.hand, { seen: d.seen, called: d.melds.length, exclude: d.forbidden });
    return { ...current, evaluation, problem: asProblem(d) };
  }, [state]);

  if (!state || !view || dealing) return <p className="text-zinc-500">Repartiendo…</p>;

  const { game, actions, results, chosenIndex } = state;
  const correctCount = results.filter(Boolean).length;
  const act = (action: Action) => setState({ ...state, actions: [...actions, action], chosenIndex: null });
  const newGameButton = (
    <button type="button" onClick={deal} className="rounded border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700">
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
        <div className="w-full space-y-3 rounded-xl bg-emerald-800 px-2 py-4 shadow-inner sm:px-4">
          {o.kind === "win" && (
            <div className="space-y-1 text-center text-sm text-emerald-100">
              <p>{o.winner === 0 ? "Tu mano ganadora" : `Mano ganadora de ${SEAT_NAMES[o.winner]}`}</p>
              <HandTiles closed={o.closed} melds={o.melds} winTile={o.winTile} won={won} />
            </div>
          )}
          {!won && (
            <div className="space-y-1 text-center text-sm text-emerald-100">
              <p>Tu mano final · {shantenLabel(calculateShanten(toCounts(o.hands[0]), myMelds.length))}</p>
              <HandTiles closed={o.hands[0]} melds={myMelds} />
            </div>
          )}
          <Table table={view.table} results={results} payments={o.payments} />
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg p-4 ${
            won ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" : "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100"
          }`}
        >
          <div className="space-y-1">
            <p className="text-lg font-semibold">{title}</p>
            <p>{detail}</p>
            {o.kind === "win" && <ScoreBreakdown score={o.score} />}
            <p>
              Tu resultado:{" "}
              <strong>
                {o.payments[0] > 0 ? "+" : ""}
                {o.payments[0]}
              </strong>{" "}
              puntos
            </p>
            <p>
              Descartes óptimos: <strong>{correctCount}</strong> de {results.length}
            </p>
            <p>Ruta óptima (eficiencia, riichi en tenpai, sin llamadas): {parText}</p>
          </div>
          <button
            type="button"
            onClick={deal}
            autoFocus
            className="rounded-lg bg-zinc-900 px-5 py-2 font-semibold text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            Nueva partida →
          </button>
        </div>

        <div className="space-y-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <p className="text-sm font-semibold">Tus decisiones</p>
          <ActionList actions={actions} results={results} />
          <p className="pt-2 text-sm font-semibold">Ruta óptima (mismo muro)</p>
          <ActionList actions={game.parActions} />
          <p className="text-xs text-zinc-500">
            Los rivales juegan siempre igual: si haces lo mismo, la mano se repite. Tus llamadas cambian el orden de los robos y, con él, la mano.
          </p>
        </div>
      </section>
    );
  }

  const d = view.decision!;
  const header = (
    <div className="flex flex-wrap items-center justify-center gap-x-3 text-center text-sm text-emerald-100">
      <span className="rounded bg-amber-300 px-1.5 py-0.5 font-semibold text-amber-950">Partida · ronda Este, eres el Este</span>
      <span>
        Óptimos {correctCount}/{results.length}
      </span>
      {view.evaluation && <span>Mano: {shantenLabel(view.evaluation.shanten)} tras el mejor descarte</span>}
      {d.kind === "discard" && d.furiten && <span className="rounded bg-red-600 px-1.5 py-0.5 font-semibold text-white">Furiten: solo puedes ganar por tsumo</span>}
    </div>
  );
  const missed =
    d.missedRon.length > 0 ? (
      <p className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
        {d.missedRon.map((m) => `${SEAT_NAMES[m.from]} descartó ${tileName(m.tile)}`).join(" y ")}, que completaba tu mano, pero sin yaku no puedes hacer ron (y dejarlo
        pasar te deja en furiten hasta tu próximo descarte).
      </p>
    ) : null;

  // ----- A call on a rival's discard -----
  if (d.kind === "call") {
    return (
      <section className="w-full space-y-4">
        <div className="w-full space-y-3 rounded-xl bg-emerald-800 px-2 py-4 shadow-inner sm:px-4">
          {header}
          {missed}
          <Table table={d.table} results={results} />
          <HandTiles closed={d.hand} melds={d.melds} />
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-emerald-100">
            <span className="flex items-center gap-1">
              {SEAT_NAMES[d.from]} descarta <TileDisplay tile={d.tile} size="md" />
            </span>
            {d.options.map((o, i) => (
              <button
                key={i}
                type="button"
                onClick={() => act({ type: "call", option: o })}
                className="flex items-center gap-1 rounded-lg bg-sky-700 px-3 py-1.5 font-semibold text-white hover:bg-sky-600"
              >
                {CALL_LABEL(o)}
                {o.type === "chi" && o.tiles.map((t) => <TileDisplay key={t} tile={t} size="sm" />)}
              </button>
            ))}
            <button type="button" autoFocus onClick={() => act({ type: "call", option: null })} className="rounded-lg bg-zinc-200 px-3 py-1.5 font-semibold text-zinc-900">
              Pasar
            </button>
          </div>
          <p className="text-center text-xs text-emerald-100/80">
            Llamar abre la mano: pierdes riichi, menzen tsumo, pinfu… y sin otro yaku no podrás ganar. La ruta óptima no llama.
          </p>
        </div>
        <div className="flex justify-end">{newGameButton}</div>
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
      <div className="w-full space-y-3 rounded-xl bg-emerald-800 px-2 py-4 shadow-inner sm:px-4 short:py-2">
        {header}
        {missed}
        <Table table={d.table} results={results} />
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <HandRow
              hand={problem.hand}
              draw={problem.draw}
              chosenIndex={chosenIndex}
              bestDiscards={evaluation.bestDiscards}
              onDiscard={discard}
              separateDraw={d.drawn !== null}
              disabledTiles={d.forbidden}
            />
          </div>
          <MeldRow melds={d.melds} size="md" />
        </div>
        {chosenIndex === null && d.forbidden.length > 0 && (
          <p className="text-center text-sm text-emerald-100">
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
        {chosenIndex === null && (d.riichiTiles.length > 0 || d.kanOptions.length > 0) && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-emerald-100">
            {d.riichiTiles.length > 0 && (
              <button
                type="button"
                onClick={() => setArmed(!armed)}
                className={`rounded-lg px-4 py-1.5 font-semibold ${armed ? "bg-sky-500 text-white ring-2 ring-white" : "bg-sky-700 text-white hover:bg-sky-600"}`}
              >
                {armed ? "Riichi: elige el descarte" : "Riichi"}
              </button>
            )}
            {d.kanOptions.map((k) => (
              <button
                key={`${k.kind}${k.tile}`}
                type="button"
                onClick={() => act({ type: "kan", kind: k.kind, tile: k.tile })}
                className="flex items-center gap-1 rounded-lg bg-purple-700 px-3 py-1.5 font-semibold text-white hover:bg-purple-600"
              >
                {k.kind === "ankan" ? "Kan cerrado" : "Kan añadido"} <TileDisplay tile={k.tile} size="sm" />
              </button>
            ))}
            {armed && <span>Descartes que te dejan tenpai: {d.riichiTiles.map(tileName).join(", ")}. Después robas y descartas solo.</span>}
          </div>
        )}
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
          <p className="text-zinc-500">
            Pulsa el tile que quieres descartar. Tsumo y ron se declaran solos si tienes yaku; los rivales también pueden ganar con tu descarte.
          </p>
          {newGameButton}
        </div>
      )}
    </section>
  );
}
