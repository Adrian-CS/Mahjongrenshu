"use client";

import { AnalyzeView } from "@/components/AnalyzeView";
import { GameView, START_SHANTEN } from "@/components/GameView";
import { HandRow } from "@/components/HandRow";
import { MatchView } from "@/components/MatchView";
import { ResultPanel, shantenLabel } from "@/components/ResultPanel";
import { StatsPanel } from "@/components/StatsPanel";
import { SHAPE_LABELS } from "@/components/shapeLabels";
import { DIFFICULTIES, LESSON_STEPS, Mode, TIME_LIMITS, useGameController } from "@/hooks/useGameController";
import { TimerBar } from "@/components/TimerBar";
import { LESSONS } from "@/lib/lessons";

const MODES: { id: Mode; jp: string; label: string }[] = [
  { id: "normal", jp: "何切る", label: "Problemas" },
  { id: "review", jp: "復習", label: "Repaso" },
  { id: "mistakes", jp: "反省", label: "Mis fallos" },
  { id: "lessons", jp: "講座", label: "Lecciones" },
  { id: "timed", jp: "早切り", label: "Contrarreloj" },
  { id: "game", jp: "対局", label: "Partida guiada" },
  { id: "match", jp: "対戦", label: "Contra la máquina" },
  { id: "analyze", jp: "分析", label: "Analizar" },
];

export default function Home() {
  const game = useGameController();
  const { problem, evaluation, chosen, correct, score } = game;
  // Table modes: on a phone held sideways the page chrome hides so the table fits.
  const tableMode = game.mode === "match" || game.mode === "game";
  const modeSwitch = (
    <select
      aria-label="Modo"
      value={game.mode}
      onChange={(e) => game.changeMode(e.target.value as Mode)}
      className="select hidden short:block short:py-0.5 short:text-xs"
    >
      {MODES.map((m) => (
        <option key={m.id} value={m.id}>
          {m.jp} · {m.label}
        </option>
      ))}
    </select>
  );

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center gap-5 px-4 py-6 short:gap-1.5 short:py-1">
      <header className={`flex w-full flex-wrap items-center gap-3 ${tableMode ? "short:hidden" : ""}`}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="seal short:hidden">
            麻雀
            <br />
            練習
          </span>
          <div className="min-w-0">
            <h1 className="font-serif text-2xl font-extrabold tracking-wider short:text-lg">何切る練習</h1>
            <p className="text-sm text-muted short:hidden">
              Nanikiru · ¿qué tile descartas?<span className="hidden sm:inline"> Eficiencia pura (máximo ukeire).</span>
            </p>
          </div>
        </div>
        {game.mode !== "game" && game.mode !== "analyze" && game.mode !== "match" && (
          <div className="ml-auto flex gap-2 text-sm" title="Aciertos / intentos · racha">
            <span className="chip">
              ✓ <b className="text-accent">{score.correct}</b>/{score.total}
            </span>
            <span className="chip">
              🔥 racha <b className="text-accent">{score.streak}</b>
            </span>
          </div>
        )}
      </header>

      <nav className={`tabs w-full ${tableMode ? "short:hidden" : ""}`} role="tablist" aria-label="Modo">
        {MODES.map((m) => (
          <button key={m.id} type="button" role="tab" aria-selected={game.mode === m.id} className="tab" onClick={() => game.changeMode(m.id)}>
            <span className="jp">{m.jp}</span>
            {m.label}
          </button>
        ))}
      </nav>

      {game.mode !== "analyze" && game.mode !== "match" && (
        <div className={`flex w-full flex-wrap items-center gap-2 text-sm ${tableMode ? "short:hidden" : ""}`}>
          {game.mode === "lessons" ? (
            <select
              aria-label="Lección"
              value={game.lessonIndex}
              onChange={(e) => game.selectLesson(Number(e.target.value))}
              className="select max-w-full"
            >
              {LESSONS.map((l, i) => (
                <option key={l.id} value={i}>
                  {game.lessonProgress[l.id]?.completed ? "✓ " : ""}
                  {i + 1}. {l.title}
                  {game.lessonProgress[l.id]?.completed
                    ? ` (${game.lessonProgress[l.id].correct}/${game.lessonProgress[l.id].answered})`
                    : ""}
                </option>
              ))}
            </select>
          ) : game.mode === "mistakes" ? null : (
            <div className="seg" role="group" aria-label="Dificultad">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={game.difficulty.id === d.id}
                  onClick={() => game.changeDifficulty(d.id)}
                  title={game.mode === "game" ? `Reparto ${START_SHANTEN[d.id].join("–")} shanten` : d.label}
                >
                  {d.label.split(" ")[0]}
                </button>
              ))}
            </div>
          )}
          {game.mode === "timed" && (
            <div className="seg" role="group" aria-label="Tiempo por mano">
              {TIME_LIMITS.map((s) => (
                <button key={s} type="button" aria-pressed={game.timeLimit === s} onClick={() => game.changeTimeLimit(s)}>
                  ⏱ {s} s
                </button>
              ))}
            </div>
          )}
          <span className="text-xs text-muted">
            {game.mode === "game"
              ? `Reparto ${START_SHANTEN[game.difficulty.id].join("–")} shanten · no cuenta para estadísticas`
              : game.mode === "lessons" || game.mode === "mistakes"
                ? null
                : DIFFICULTIES.find((d) => d.id === game.difficulty.id)?.label.replace(/^\S+ /, "")}
          </span>
        </div>
      )}

      {game.mode === "analyze" ? (
        <AnalyzeView />
      ) : game.mode === "match" ? (
        <MatchView modeSwitch={modeSwitch} />
      ) : game.mode === "game" ? (
        <GameView difficultyId={game.difficulty.id} modeSwitch={modeSwitch} />
      ) : game.mode === "mistakes" && !problem && !game.generating ? (
        <div className="card w-full p-6 text-center">
          {game.mistakesError ? (
            <p>
              No se pudieron cargar tus fallos: {game.mistakesError}. Este modo necesita conexión con el servidor.
            </p>
          ) : (
            <p>
              No tienes fallos pendientes. Cada mano que falles en los otros modos aparecerá aquí hasta que la aciertes.
            </p>
          )}
        </div>
      ) : problem && evaluation ? (
        <>
          <div className="table-rim w-full">
          <div className="felt px-2 py-4 sm:px-4 short:py-2">
            <p className="mb-1 font-serif text-center text-lg tracking-wider short:hidden">何を切る？</p>
            <p className="mb-1 text-center text-sm text-felt-muted">
              {game.lesson && (
                <span className="mr-2 tag bg-gold text-white">
                  Lección {game.lessonIndex + 1}/{LESSONS.length}: {game.lesson.title} · problema {game.lessonStep + 1}/
                  {LESSON_STEPS}
                </span>
              )}
              {game.currentMistake && (
                <span className="mr-2 tag bg-gold text-white">
                  Fallo repetido · fallada {game.currentMistake.misses} {game.currentMistake.misses === 1 ? "vez" : "veces"} · quedan{" "}
                  {game.mistakes?.length ?? 0}
                </span>
              )}
              {game.reviewCategory && (
                <span className="mr-2 tag bg-gold text-white">
                  Repaso: {SHAPE_LABELS[game.reviewCategory]}
                </span>
              )}
              {game.mode === "review" && !game.reviewCategory && <span className="mr-2">Sin fallos que repasar ·</span>}
              Mano: {shantenLabel(evaluation.shanten)} tras el mejor descarte · último tile a la derecha (tsumo)
            </p>
            {game.deadline !== null && !game.timedOut && game.chosenIndex === null && (
              <div className="mb-2">
                <TimerBar deadline={game.deadline} seconds={game.timeLimit} />
              </div>
            )}
            <HandRow
              hand={problem.hand}
              draw={problem.draw}
              chosenIndex={game.chosenIndex}
              revealed={game.timedOut}
              busy={game.generating}
              bestDiscards={evaluation.bestDiscards}
              onDiscard={game.discard}
            />
          </div>
          </div>

          {(chosen && correct !== null) || game.timedOut ? (
            <ResultPanel
              evaluation={evaluation}
              chosen={chosen}
              correct={correct ?? false}
              category={game.category}
              explanation={game.explanation}
              lesson={game.lesson}
              lessonStep={game.lessonStep}
              nextLabel={
                !game.lesson
                  ? "Siguiente problema →"
                  : game.lessonStep + 1 < LESSON_STEPS
                    ? "Siguiente problema de la lección →"
                    : "Siguiente lección →"
              }
              generating={game.generating}
              onNext={game.nextProblem}
            />
          ) : (
            <>
              <p className="text-muted">Pulsa el tile que quieres descartar.</p>
              <p className="rounded-full bg-surface-2 px-4 py-2 text-center text-sm text-muted sm:hidden landscape:hidden">
                📱↻ Gira el móvil para ver los tiles más grandes.
              </p>
            </>
          )}
        </>
      ) : (
        <p className="text-muted">Generando mano…</p>
      )}

      {game.mode !== "match" && <StatsPanel stats={game.stats} synced={game.statsSynced} error={game.statsError} />}

      <footer className={`mt-auto pt-8 text-xs text-muted short:pt-2 ${tableMode ? "short:hidden" : ""}`}>
        Tiles: FluffyStuff/riichi-mahjong-tiles (CC0). Ukeire contado sobre las copias no visibles en tu mano.
      </footer>
    </main>
  );
}
