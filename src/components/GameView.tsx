"use client";

import { useEffect, useMemo, useState } from "react";
import {
  GAME_ROUNDS,
  GameOptions,
  HandScore,
  Outcome,
  SEAT_NAMES,
  ScriptedGame,
  Tile,
  calculateShanten,
  evaluateHand,
  explain,
  findOption,
  generateGame,
  isSameValue,
  playGame,
  playerWon,
  problemTiles,
  sortTiles,
  tileName,
  toCounts,
  waits,
  winScore,
} from "@/lib/mahjong";
import { HandRow } from "./HandRow";
import { shantenLabel } from "./labels";
import { ResultPanel } from "./ResultPanel";
import { TileDisplay } from "./TileDisplay";

const STORAGE_KEY = "nanikiru:game-v3";

/** Shanten of the dealt hand per difficulty id. */
export const START_SHANTEN: Record<string, [number, number]> = {
  easy: [1, 2],
  normal: [2, 3],
  hard: [3, 4],
};

interface SavedGame {
  game: ScriptedGame;
  /** The player's discard on each turn played so far. */
  discards: Tile[];
  /** Whether each of those discards was optimal. */
  results: boolean[];
  /** Index into [...hand, draw] of this turn's discard, while its correction is shown. */
  chosenIndex: number | null;
  /** Round whose discard declared riichi, if any. */
  riichiAt: number | null;
}

function loadGame(): SavedGame | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as SavedGame | null;
    if (!s || s.game.draws.length !== GAME_ROUNDS || s.discards.length !== s.results.length) return null;
    playGame(s.game, s.discards, s.riichiAt); // throws on a corrupted game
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
  return { game, discards: [], results: [], chosenIndex: null, riichiAt: null };
}

interface TileRowProps {
  tiles: Tile[];
  /** Per tile, whether it was the optimal discard; false rings it in red. */
  misses?: boolean[];
  highlightLast?: boolean;
  /** Index of the riichi declaration tile, drawn sideways. */
  riichiIndex?: number | null;
}

function TileRow({ tiles, misses, highlightLast, riichiIndex = null }: TileRowProps) {
  return (
    <div className="flex min-h-8 flex-wrap items-end gap-0.5">
      {tiles.map((t, i) => (
        <span
          key={i}
          className={`rounded-[12%] ${misses?.[i] === false ? "ring-2 ring-red-500" : ""} ${highlightLast && i === tiles.length - 1 ? "ring-2 ring-amber-300" : ""} ${
            i === riichiIndex ? "mx-1.5 rotate-90" : ""
          }`}
          title={i === riichiIndex ? `Turno ${i + 1} · riichi` : `Turno ${i + 1}`}
        >
          <TileDisplay tile={t} size="sm" />
        </span>
      ))}
    </div>
  );
}

/** The four discard ponds. The player's misses are ringed in red. */
function Rivers({ rivers, results, riichi, dora }: { rivers: Tile[][]; results: boolean[]; riichi: (number | null)[]; dora: Tile }) {
  return (
    <div className="grid gap-2 rounded-lg bg-emerald-900/60 p-2 text-xs text-emerald-100 sm:grid-cols-2">
      {[1, 2, 3, 0].map((seat) => (
        <div key={seat}>
          <p className="mb-0.5">
            {SEAT_NAMES[seat]}
            {seat === 0 ? " (en rojo, los no óptimos)" : ""}
            {riichi[seat] !== null && <span className="ml-1.5 rounded bg-sky-600 px-1 font-semibold text-white">riichi</span>}
          </p>
          <TileRow tiles={rivers[seat]} misses={seat === 0 ? results : undefined} highlightLast={seat !== 0} riichiIndex={riichi[seat]} />
        </div>
      ))}
      <div className="flex items-center gap-2 sm:col-span-2">
        Indicador de dora: <TileDisplay tile={dora} size="sm" />
        <span className="opacity-80">· el ukeire descuenta todos los tiles a la vista (tu mano, los descartes y este indicador)</span>
      </div>
    </div>
  );
}

/** "Riichi 1 · Tanyao 1 · Dora 2 → 4 han". */
function ScoreLine({ score }: { score: HandScore }) {
  const parts = score.yaku.map((y) => `${y.name} ${y.han >= 13 ? "(yakuman)" : y.han}`);
  if (score.dora > 0) parts.push(`Dora ${score.dora}`);
  return (
    <p>
      {parts.join(" · ")} → <strong>{score.yakuman ? "yakuman" : `${score.han + score.dora} han`}</strong>
    </p>
  );
}

/** Tenpai waits of a 13-tile hand and what a ron on each would be worth. */
function WaitsInfo({ game, hand, river, riichi }: { game: ScriptedGame; hand: Tile[]; river: Tile[]; riichi: boolean }) {
  const ws = waits(hand);
  if (ws.length === 0) return null;
  const furiten = ws.some((w) => river.includes(w));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-emerald-900/60 px-2 py-1 text-xs text-emerald-100">
      <span className="font-semibold">Tenpai · esperas:</span>
      {ws.map((w) => {
        const ron = winScore(game, 0, hand, w, false, riichi);
        const yaku = ron?.yaku.map((y) => y.name).join(", ");
        return (
          <span key={w} className="flex items-center gap-1">
            <TileDisplay tile={w} size="sm" />
            {furiten ? "solo tsumo (furiten)" : yaku ? `ron: ${yaku}` : "sin yaku: solo tsumo"}
          </span>
        );
      })}
      {!riichi && !furiten && ws.some((w) => !winScore(game, 0, hand, w, false, false)?.yaku.length) && (
        <span className="opacity-80">Con riichi, cualquier espera vale para ron.</span>
      )}
    </div>
  );
}

function outcomeText(outcome: Outcome, rivers: Tile[][]): { title: string; detail: string } {
  const round = `ronda ${outcome.round + 1}`;
  switch (outcome.kind) {
    case "tsumo":
      return { title: "¡Tsumo!", detail: `Completas la mano robando en la ${round}.` };
    case "ron":
      return { title: "¡Ron!", detail: `${SEAT_NAMES[outcome.from]} descarta ${tileName(rivers[outcome.from].at(-1)!)} y completa tu mano (${round}).` };
    case "dealt-in":
      return { title: "Has dado ron", detail: `Tu ${tileName(rivers[0].at(-1)!)} completa la mano de ${SEAT_NAMES[outcome.winner]} (${round}).` };
    case "rival-tsumo":
      return { title: `${SEAT_NAMES[outcome.winner]} hace tsumo`, detail: `Un rival gana antes que tú (${round}).` };
    case "rival-ron":
      return { title: `${SEAT_NAMES[outcome.winner]} hace ron`, detail: `Gana con el descarte de ${SEAT_NAMES[outcome.from]} (${round}).` };
    case "exhausted":
      return { title: "Ryuukyoku", detail: "Se agota el muro sin que nadie gane." };
  }
}

/** The winning rival's hand, revealed at the end. */
function rivalWinningHand(game: ScriptedGame, outcome: Outcome, rivers: Tile[][]): Tile[] | null {
  if (outcome.kind === "dealt-in") return [...game.rivals[outcome.winner - 1].hands[outcome.round], rivers[0].at(-1)!];
  if (outcome.kind === "rival-tsumo") return [...game.rivals[outcome.winner - 1].hands[outcome.round], game.draws[outcome.round][outcome.winner]];
  if (outcome.kind === "rival-ron") {
    const r = game.rivals[outcome.winner - 1];
    const hand = outcome.winner > outcome.from ? r.hands[outcome.round] : r.hands[outcome.round + 1];
    return [...hand, rivers[outcome.from].at(-1)!];
  }
  return null;
}

/**
 * "Partida": a scripted hand against three efficiency bots. The wall is fixed
 * in advance; the player draws and discards turn by turn, with the usual
 * correction after each discard (ukeire counting every visible tile), until
 * someone wins or the wall runs out. Every wall can be won by playing the
 * optimal discard each turn. Nothing here counts for stats.
 */
export function GameView({ difficultyId }: { difficultyId: string }) {
  const [state, setState] = useState<SavedGame | null>(null);
  /** The player pressed "Riichi": the next discard declares it. */
  const [armed, setArmed] = useState(false);

  const [dealing, setDealing] = useState(false);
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
    const { game, discards, chosenIndex, riichiAt } = state;
    // While a correction is shown, stay on the decision that was just answered.
    const played = chosenIndex !== null ? discards.slice(0, -1) : discards;
    const current = playGame(game, played, riichiAt);
    if (!current.decision) return { ...current, evaluation: null };
    const { problem, seen } = current.decision;
    return { ...current, evaluation: evaluateHand(problemTiles(problem), { seen }) };
  }, [state]);

  if (!state || !view || dealing) return <p className="text-zinc-500">Repartiendo…</p>;

  const { game, discards, results, chosenIndex, riichiAt } = state;
  const correctCount = results.filter(Boolean).length;
  const start = deal;

  if (!view.decision) {
    const { outcome, rivers, hand, riichi } = view;
    const won = playerWon(outcome);
    const { title, detail } = outcomeText(outcome, rivers);
    const rivalHand = rivalWinningHand(game, outcome, rivers);
    const myHand = outcome.kind === "ron" ? [...hand, rivers[outcome.from].at(-1)!] : hand;
    const myShanten = calculateShanten(toCounts(myHand));
    const par = outcomeText(game.parOutcome, [[], [], [], []]);
    return (
      <section className="w-full space-y-4">
        <div className="w-full space-y-3 rounded-xl bg-emerald-800 px-2 py-4 shadow-inner sm:px-4">
          <p className="text-center text-sm text-emerald-100">Tu mano final · {shantenLabel(myShanten)}</p>
          <div className="flex w-full items-end justify-center gap-px sm:gap-0.5">
            {myHand.map((t, i) => (
              <span key={i} className={`flex min-w-0 max-w-14 flex-1 ${won && i === myHand.length - 1 ? "ml-2 sm:ml-4" : ""}`}>
                <TileDisplay tile={t} size="fluid" state={won && i === myHand.length - 1 ? "best" : "idle"} />
              </span>
            ))}
          </div>
          {rivalHand && (
            <div className="text-center text-sm text-emerald-100">
              <p className="mb-1">Mano ganadora de {"winner" in outcome ? SEAT_NAMES[outcome.winner] : ""}</p>
              <div className="flex flex-wrap justify-center gap-0.5">
                {[...sortTiles(rivalHand.slice(0, -1)), rivalHand.at(-1)!].map((t, i) => (
                  <span key={i} className={i === 13 ? "ml-2" : ""}>
                    <TileDisplay tile={t} size="md" state={i === 13 ? "chosen" : "idle"} />
                  </span>
                ))}
              </div>
            </div>
          )}
          <Rivers rivers={rivers} results={results} riichi={riichi} dora={game.doraIndicator} />
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg p-4 ${
            won ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" : "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100"
          }`}
        >
          <div className="space-y-1">
            <p className="text-lg font-semibold">
              {title}
              {outcome.kind === "exhausted" ? (myShanten === 0 ? " · tenpai" : " · noten") : ""}
            </p>
            <p>{detail}</p>
            {"score" in outcome && <ScoreLine score={outcome.score} />}
            <p>
              Descartes óptimos: <strong>{correctCount}</strong> de {results.length}
            </p>
            <p>
              Jugando óptimo en cada turno{game.parRiichi !== null ? ` (con riichi en la ronda ${game.parRiichi + 1})` : ""}:{" "}
              <strong>{par.title}</strong> en la ronda {game.parOutcome.round + 1}
              {"score" in game.parOutcome && ` · ${game.parOutcome.score.yaku.map((y) => y.name).join(", ")}`}
              {won && outcome.round <= game.parOutcome.round && " · ¡igualaste o mejoraste la ruta óptima!"}
            </p>
          </div>
          <button
            type="button"
            onClick={start}
            autoFocus
            className="rounded-lg bg-zinc-900 px-5 py-2 font-semibold text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            Nueva partida →
          </button>
        </div>

        <div className="space-y-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <p className="text-sm font-semibold">Tus descartes</p>
          <TileRow tiles={discards} misses={results} riichiIndex={riichiAt} />
          <p className="pt-2 text-sm font-semibold">Ruta óptima (mismo muro, mismos rivales)</p>
          <TileRow tiles={game.parDiscards} riichiIndex={game.parRiichi} />
          <p className="text-xs text-zinc-500">Los rivales no reaccionan a tus descartes: sus robos y descartes están fijados de antemano.</p>
        </div>
      </section>
    );
  }

  const { decision, evaluation } = view;
  const { round, problem, rivers, furiten, riichi, riichiTiles, missedRon } = decision;
  const tiles = problemTiles(problem);
  const chosen = chosenIndex !== null ? findOption(evaluation, tiles[chosenIndex]) : null;
  const correct = chosen ? isSameValue(chosen, evaluation.options[0]) : null;
  const explanation = chosen ? explain(problem, evaluation, chosen.discard) : null;
  const wallLeft = 4 * GAME_ROUNDS - (4 * round + 1);

  const declaring = riichiAt === round;
  const discard = (index: number) => {
    if (chosenIndex !== null) return;
    // Riichi has to be declared with a discard that leaves the hand tenpai.
    if (armed && !riichiTiles.includes(tiles[index])) return;
    const option = findOption(evaluation, tiles[index]);
    setState({
      ...state,
      discards: [...discards, option.discard],
      results: [...results, isSameValue(option, evaluation.options[0])],
      chosenIndex: index,
      riichiAt: armed ? round : riichiAt,
    });
    setArmed(false);
  };
  const next = () => setState({ ...state, chosenIndex: null });
  // Waits after the discard just made, or of the 13 tiles held while choosing.
  const heldAfter = chosen ? sortTiles(tiles.filter((_, i) => i !== chosenIndex)) : problem.hand;
  const riverAfter = chosen ? [...rivers[0], chosen.discard] : rivers[0];

  return (
    <section className="w-full space-y-4">
      <div className="w-full space-y-3 rounded-xl bg-emerald-800 px-2 py-4 shadow-inner sm:px-4 short:py-2">
        <div className="flex flex-wrap items-center justify-center gap-x-3 text-center text-sm text-emerald-100">
          <span className="rounded bg-amber-300 px-1.5 py-0.5 font-semibold text-amber-950">
            Partida · ronda {round + 1}/{GAME_ROUNDS}
          </span>
          <span>Quedan {wallLeft} en el muro</span>
          <span>
            Óptimos {correctCount}/{results.length}
          </span>
          <span>Mano: {shantenLabel(evaluation.shanten)} tras el mejor descarte</span>
          {furiten && <span className="rounded bg-red-600 px-1.5 py-0.5 font-semibold text-white">Furiten: solo puedes ganar por tsumo</span>}
          {declaring && <span className="rounded bg-sky-600 px-1.5 py-0.5 font-semibold text-white">Riichi declarado</span>}
        </div>
        {missedRon.length > 0 && (
          <p className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
            {missedRon.map((m) => `${SEAT_NAMES[m.from]} descartó ${tileName(m.tile)}`).join(" y ")}, que completaba tu mano, pero sin yaku no puedes hacer ron (y
            dejarlo pasar te deja en furiten hasta tu próximo descarte). Declara riichi o busca un yaku.
          </p>
        )}
        <Rivers rivers={rivers} results={results.slice(0, rivers[0].length)} riichi={riichi} dora={game.doraIndicator} />
        <HandRow hand={problem.hand} draw={problem.draw} chosenIndex={chosenIndex} bestDiscards={evaluation.bestDiscards} onDiscard={discard} />
        <WaitsInfo game={game} hand={heldAfter} river={riverAfter} riichi={riichiAt !== null && riichiAt <= round} />
        {chosenIndex === null && riichiTiles.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-emerald-100">
            <button
              type="button"
              onClick={() => setArmed(!armed)}
              className={`rounded-lg px-4 py-1.5 font-semibold ${armed ? "bg-sky-500 text-white ring-2 ring-white" : "bg-sky-700 text-white hover:bg-sky-600"}`}
            >
              {armed ? "Riichi: elige el descarte" : "Riichi"}
            </button>
            {armed ? (
              <span>Descartes que te dejan tenpai: {riichiTiles.map(tileName).join(", ")}. Después robarás y descartarás solo, y cualquier espera vale para ron.</span>
            ) : (
              <span>Puedes declarar riichi con este descarte.</span>
            )}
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
          onNext={next}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-zinc-500">
            Pulsa el tile que quieres descartar. Tsumo y ron se declaran solos (el ron necesita yaku); ojo, los rivales también pueden ganar con tu
            descarte.
          </p>
          <button type="button" onClick={start} className="rounded border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700">
            Nueva partida
          </button>
        </div>
      )}
    </section>
  );
}
