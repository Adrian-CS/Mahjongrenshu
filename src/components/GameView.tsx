"use client";

import { useEffect, useMemo, useState } from "react";
import {
  GAME_DRAWS,
  ScriptedGame,
  Tile,
  calculateShanten,
  evaluateHand,
  explain,
  findOption,
  generateGame,
  handAtTurn,
  isSameValue,
  isWinningHand,
  problemTiles,
  toCounts,
  turnProblem,
} from "@/lib/mahjong";
import { HandRow } from "./HandRow";
import { shantenLabel } from "./labels";
import { ResultPanel } from "./ResultPanel";
import { TileDisplay } from "./TileDisplay";

const STORAGE_KEY = "nanikiru:game";

/** Shanten of the dealt hand per difficulty id. */
export const START_SHANTEN: Record<string, [number, number]> = {
  easy: [1, 2],
  normal: [2, 3],
  hard: [3, 4],
};

interface GameState {
  game: ScriptedGame;
  /** The player's discard on each turn played so far. */
  discards: Tile[];
  /** Whether each of those discards was optimal. */
  results: boolean[];
  /** Index into [...hand, draw] of this turn's discard, while its correction is shown. */
  chosenIndex: number | null;
}

function loadGame(): GameState | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as GameState | null;
    if (!s || s.game.draws.length !== GAME_DRAWS || s.discards.length !== s.results.length) return null;
    handAtTurn(s.game, s.discards, s.discards.length); // throws on a corrupted game
    return s;
  } catch {
    return null;
  }
}

function newGame(difficultyId: string): GameState {
  const [minStartShanten, maxStartShanten] = START_SHANTEN[difficultyId] ?? START_SHANTEN.normal;
  return { game: generateGame({ minStartShanten, maxStartShanten }), discards: [], results: [], chosenIndex: null };
}

function River({ discards, results }: { discards: Tile[]; results?: boolean[] }) {
  return (
    <div className="flex flex-wrap gap-0.5">
      {discards.map((t, i) => (
        <span key={i} className={`relative ${results && !results[i] ? "rounded-[12%] ring-2 ring-red-500" : ""}`} title={`Turno ${i + 1}`}>
          <TileDisplay tile={t} size="sm" />
        </span>
      ))}
    </div>
  );
}

/**
 * "Partida": a scripted game. The wall is fixed in advance and the player
 * draws and discards turn by turn, with the usual correction after each
 * discard, until tsumo or the wall runs out. Every wall can be won by
 * playing the optimal discard each turn. Nothing here counts for stats.
 */
export function GameView({ difficultyId }: { difficultyId: string }) {
  const [state, setState] = useState<GameState | null>(null);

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
    const turn = chosenIndex !== null ? discards.length - 1 : discards.length;
    if (turn >= GAME_DRAWS) return { kind: "exhausted" as const, turn, hand: handAtTurn(game, discards, turn) };
    const problem = turnProblem(game, discards, turn);
    if (chosenIndex === null && isWinningHand(problem)) return { kind: "won" as const, turn, problem };
    return { kind: "playing" as const, turn, problem, evaluation: evaluateHand(problemTiles(problem)) };
  }, [state]);

  if (!state || !view) return <p className="text-zinc-500">Repartiendo…</p>;

  const { game, discards, results, chosenIndex } = state;
  const correctCount = results.filter(Boolean).length;
  const start = () => setState(newGame(difficultyId));

  if (view.kind !== "playing") {
    const won = view.kind === "won";
    const finalTiles = won ? [...view.problem.hand, view.problem.draw] : view.hand;
    const finalShanten = won ? -1 : calculateShanten(toCounts(view.hand));
    return (
      <section className="w-full space-y-4">
        <div className="w-full rounded-xl bg-emerald-800 px-2 py-4 shadow-inner sm:px-4">
          <p className="mb-1 text-center text-sm text-emerald-100">
            {won ? `Tsumo en el turno ${view.turn + 1}` : `Muro agotado · tu mano quedó en ${shantenLabel(finalShanten)}`}
          </p>
          <div className="flex w-full items-end justify-center gap-px pt-3 sm:gap-0.5">
            {finalTiles.map((t, i) => (
              <span key={i} className={`flex min-w-0 max-w-14 flex-1 ${won && i === 13 ? "ml-2 sm:ml-4" : ""}`}>
                <TileDisplay tile={t} size="fluid" state={won && i === 13 ? "best" : "idle"} />
              </span>
            ))}
          </div>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg p-4 ${
            won ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" : "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100"
          }`}
        >
          <div className="space-y-1">
            <p className="text-lg font-semibold">{won ? "¡Tsumo!" : finalShanten === 0 ? "Ryuukyoku · tenpai" : "Ryuukyoku · noten"}</p>
            <p>
              Descartes óptimos: <strong>{correctCount}</strong> de {results.length}
            </p>
            <p>
              Jugando óptimo en cada turno: tsumo en el turno <strong>{game.parTurn}</strong>
              {won && view.turn + 1 <= game.parTurn && " · ¡igualaste o mejoraste la ruta óptima!"}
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
          <p className="text-sm font-semibold">Tus descartes (en rojo, los que no eran óptimos)</p>
          <River discards={discards} results={results} />
          <p className="pt-2 text-sm font-semibold">Ruta óptima (mismo muro)</p>
          <River discards={game.parDiscards} />
          <p className="text-xs text-zinc-500">Si te desvías, los robos siguen siendo los mismos: el muro está fijado de antemano.</p>
        </div>
      </section>
    );
  }

  const { turn, problem, evaluation } = view;
  const tiles = problemTiles(problem);
  const chosen = chosenIndex !== null ? findOption(evaluation, tiles[chosenIndex]) : null;
  const correct = chosen ? isSameValue(chosen, evaluation.options[0]) : null;
  const explanation = chosen ? explain(problem, evaluation, chosen.discard) : null;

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
  const draw = () => setState({ ...state, chosenIndex: null });

  return (
    <section className="w-full space-y-4">
      <div className="w-full rounded-xl bg-emerald-800 px-2 py-4 shadow-inner sm:px-4 short:py-2">
        <div className="mb-1 flex flex-wrap items-center justify-center gap-x-3 text-center text-sm text-emerald-100">
          <span className="rounded bg-amber-300 px-1.5 py-0.5 font-semibold text-amber-950">
            Partida · turno {turn + 1}/{GAME_DRAWS}
          </span>
          <span>Quedan {GAME_DRAWS - turn - 1} en el muro</span>
          <span>
            Óptimos {correctCount}/{results.length}
          </span>
          <span>Mano: {shantenLabel(evaluation.shanten)} tras el mejor descarte</span>
        </div>
        <HandRow
          hand={problem.hand}
          draw={problem.draw}
          chosenIndex={chosenIndex}
          bestDiscards={evaluation.bestDiscards}
          onDiscard={discard}
        />
        {discards.length > 0 && (
          <div className="mt-3 rounded-lg bg-emerald-900/60 p-2">
            <p className="mb-1 text-xs text-emerald-100">Tus descartes</p>
            <River discards={discards} />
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
          nextLabel={turn + 1 < GAME_DRAWS ? "Robar →" : "Ver resultado →"}
          generating={false}
          onNext={draw}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-zinc-500">Pulsa el tile que quieres descartar. Si llegas a agari al robar, es tsumo.</p>
          <button type="button" onClick={start} className="rounded border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700">
            Nueva partida
          </button>
        </div>
      )}
    </section>
  );
}
