import { DiscardOption, Explanation, HandEvaluation, Shape, Tile, tileName } from "@/lib/mahjong";
import type { Lesson } from "@/lib/lessons";
import { ExplanationPanel } from "./ExplanationPanel";
import { Mascot, Stamp } from "./Mascot";
import { shantenLabel } from "./labels";
import { UkeireTable } from "./UkeireTable";
import { SHAPE_LABELS } from "./shapeLabels";
import { TileDisplay } from "./TileDisplay";

interface ResultPanelProps {
  evaluation: HandEvaluation;
  /** Null when the player ran out of time (timed mode). */
  chosen: DiscardOption | null;
  correct: boolean;
  category: Shape | null;
  explanation: Explanation | null;
  lesson: Lesson | null;
  lessonStep: number;
  /** Label for the next button, e.g. "Siguiente lección →". */
  nextLabel: string;
  generating: boolean;
  onNext: () => void;
}

export { shantenLabel };

function TileList({ tiles }: { tiles: Tile[] }) {
  return (
    <span className="inline-flex flex-wrap gap-0.5 align-middle">
      {tiles.map((t) => (
        <TileDisplay key={t} tile={t} size="sm" />
      ))}
    </span>
  );
}

/** What the mascot says about the answer. */
function mascotLine(evaluation: HandEvaluation, chosen: DiscardOption | null, correct: boolean): string {
  const best = evaluation.options[0];
  const bestNames = evaluation.bestDiscards.map(tileName).join(" o ");
  if (!chosen) return `¡Uy, se acabó el tiempo! Lo mejor era cortar ${bestNames}: ${best.ukeire.total} tiles útiles.`;
  if (correct) {
    const others = evaluation.bestDiscards.filter((t) => t !== chosen.discard);
    return others.length
      ? `¡Bien visto! ${tileName(chosen.discard)} deja ${best.ukeire.total} tiles útiles; ${others.map(tileName).join(" o ")} daba lo mismo ✨`
      : `¡Bien visto! Con ${tileName(chosen.discard)} te quedan ${best.ukeire.total} tiles útiles ✨`;
  }
  if (chosen.shanten > best.shanten) return `Ay… cortar ${tileName(chosen.discard)} te hace retroceder. Con ${bestNames} sigues avanzando.`;
  return `Casi. Con ${bestNames} entran ${best.ukeire.total - chosen.ukeire.total} tiles más (${best.ukeire.total} frente a ${chosen.ukeire.total}).`;
}

export function ResultPanel({ evaluation, chosen, correct, category, explanation, lesson, lessonStep, nextLabel, generating, onNext }: ResultPanelProps) {
  const best = evaluation.options[0];
  return (
    <section className="w-full space-y-4">
      <div className="card space-y-3 p-4 short:py-2">
        <div className="flex flex-wrap items-center gap-4">
          <Stamp tone={!chosen ? "warn" : correct ? "ok" : "ng"}>{!chosen ? "時" : correct ? "正" : "誤"}</Stamp>
          <div className="min-w-0 flex-1">
            <p className="font-serif text-xl font-bold tracking-wide short:text-base">
              {!chosen ? "¡Se acabó el tiempo!" : correct ? "¡Correcto!" : "Incorrecto"}
              {correct && chosen && <span className="cheer ml-2">🎉</span>}
            </p>
            {chosen && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
                Tu descarte: <TileList tiles={[chosen.discard]} /> → {shantenLabel(chosen.shanten)}, ukeire{" "}
                <strong className="text-ink">{chosen.ukeire.total}</strong>
              </p>
            )}
            {!correct && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
                Óptimo: <TileList tiles={evaluation.bestDiscards} /> → {shantenLabel(best.shanten)}, ukeire{" "}
                <strong className="text-ink">{best.ukeire.total}</strong>
              </p>
            )}
            {category && !lesson && <p className="mt-1 text-sm text-muted">Tipo de problema: {SHAPE_LABELS[category]}</p>}
          </div>
          <button type="button" onClick={onNext} disabled={generating} autoFocus className="btn btn-primary w-full sm:w-auto">
            {generating ? "Generando…" : nextLabel}
          </button>
        </div>
        <Mascot>{mascotLine(evaluation, chosen, correct)}</Mascot>
      </div>

      {explanation && <ExplanationPanel explanation={explanation} lesson={lesson} lessonStep={lessonStep} />}

      <UkeireTable evaluation={evaluation} chosen={chosen?.discard ?? null} />
    </section>
  );
}
