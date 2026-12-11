"use client";

import { useEffect, useMemo, useState } from "react";
import {
  GAME_ROUNDS,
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
} from "@/lib/mahjong";
import { HandRow } from "./HandRow";
import { shantenLabel } from "./labels";
import { ResultPanel } from "./ResultPanel";
import { TileDisplay } from "./TileDisplay";

const STORAGE_KEY = "nanikiru:game-v2";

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
}

function loadGame(): SavedGame | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as SavedGame | null;
    if (!s || s.game.draws.length !== GAME_ROUNDS || s.discards.length !== s.results.length) return null;
    playGame(s.game, s.discards); // throws on a corrupted game
    return s;
  } catch {
    return null;
  }
}

function newGame(difficultyId: string): SavedGame {
  const [minStartShanten, maxStartShanten] = START_SHANTEN[difficultyId] ?? START_SHANTEN.normal;
  return { game: generateGame({ minStartShanten, maxStartShanten }), discards: [], results: [], chosenIndex: null };
}

function TileRow({ tiles, misses, highlightLast }: { tiles: Tile[]; misses?: boolean[]; highlightLast?: boolean }) {
  return (
    <div className="flex min-h-8 flex-wrap gap-0.5">
      {tiles.map((t, i) => (
        <span
          key={i}
          className={`rounded-[12%] ${misses && !misses[i] ? "ring-2 ring-red-500" : ""} ${highlightLast && i === tiles.length - 1 ? "ring-2 ring-amber-300" : ""}`}
          title={`Turno ${i + 1}`}
        >
          <TileDisplay tile={t} size="sm" />
        </span>
      ))}
    </div>
  );
}

/** The four discard ponds. The player's misses are ringed in red. */
function Rivers({ rivers, results, dora }: { rivers: Tile[][]; results: boolean[]; dora: Tile }) {
  return (
    <div className="grid gap-2 rounded-lg bg-emerald-900/60 p-2 text-xs text-emerald-100 sm:grid-cols-2">
      {[1, 2, 3, 0].map((seat) => (
        <div key={seat}>
          <p className="mb-0.5">
            {SEAT_NAMES[seat]}
            {seat === 0 ? " (en rojo, los no óptimos)" : ""}
          </p>
          <TileRow tiles={rivers[seat]} misses={seat === 0 ? results : undefined} highlightLast={seat !== 0} />
        </div>
      ))}
      <div className="flex items-center gap-2 sm:col-span-2">
        Indicador de dora: <TileDisplay tile={dora} size="sm" />
        <span className="opacity-80">· el ukeire descuenta todos los tiles a la vista (tu mano, los descartes y este indicador)</span>
      </div>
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

  useEffect(() => {
    // Generated after mount: random walls must not run during the static export.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(loadGame() ?? newGame(difficultyId));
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
    const { game, discards, chosenIndex } = state;
    // While a correction is shown, stay on the decision that was just answered.
    const played = chosenIndex !== null ? discards.slice(0, -1) : discards;
    const current = playGame(game, played);
    if (!current.decision) return { ...current, evaluation: null };
    const { problem, seen } = current.decision;
    return { ...current, evaluation: evaluateHand(problemTiles(problem), { seen }) };
  }, [state]);

  if (!state || !view) return <p className="text-zinc-500">Repartiendo…</p>;

  const { game, discards, results, chosenIndex } = state;
  const correctCount = results.filter(Boolean).length;
  const start = () => setState(newGame(difficultyId));

  if (!view.decision) {
    const { outcome, rivers, hand } = view;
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
          <Rivers rivers={rivers} results={results} dora={game.doraIndicator} />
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
            <p>
              Descartes óptimos: <strong>{correctCount}</strong> de {results.length}
            </p>
            <p>
              Jugando óptimo en cada turno: <strong>{par.title}</strong> en la ronda {game.parOutcome.round + 1}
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
          <TileRow tiles={discards} misses={results} />
          <p className="pt-2 text-sm font-semibold">Ruta óptima (mismo muro, mismos rivales)</p>
          <TileRow tiles={game.parDiscards} />
          <p className="text-xs text-zinc-500">Los rivales no reaccionan a tus descartes: sus robos y descartes están fijados de antemano.</p>
        </div>
      </section>
    );
  }

  const { decision, evaluation } = view;
  const { round, problem, rivers, furiten } = decision;
  const tiles = problemTiles(problem);
  const chosen = chosenIndex !== null ? findOption(evaluation, tiles[chosenIndex]) : null;
  const correct = chosen ? isSameValue(chosen, evaluation.options[0]) : null;
  const explanation = chosen ? explain(problem, evaluation, chosen.discard) : null;
  const wallLeft = 4 * GAME_ROUNDS - (4 * round + 1);

  const discard = (index: number) => {
    if (chosenIndex !== null) return;
    const option = findOption(evaluation, tiles[index]);
    setState({
      ...state,
      discards: [...discards, option.discard],
      results: [...results, isSameValue(option, evaluation.options[0])],
      chosenIndex: index,
    });
  };
  const next = () => setState({ ...state, chosenIndex: null });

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
        </div>
        <Rivers rivers={rivers} results={results.slice(0, rivers[0].length)} dora={game.doraIndicator} />
        <HandRow hand={problem.hand} draw={problem.draw} chosenIndex={chosenIndex} bestDiscards={evaluation.bestDiscards} onDiscard={discard} />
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
          nextLabel="Siguiente turno →"
          generating={false}
          onNext={next}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-zinc-500">
            Pulsa el tile que quieres descartar. Tsumo y ron se declaran solos; ojo, los rivales también pueden ganar con tu descarte.
          </p>
          <button type="button" onClick={start} className="rounded border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700">
            Nueva partida
          </button>
        </div>
      )}
    </section>
  );
}
