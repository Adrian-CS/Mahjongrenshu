import { DiscardOption, Explanation, HandEvaluation, Shape, Tile, tileName } from "@/lib/mahjong";
import type { Lesson } from "@/lib/lessons";
import { useT, type Translator } from "@/lib/i18n/I18nProvider";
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
  /** Label for the next button, e.g. "Siguiente lección →": a Spanish key or text already translated (shown with t()). */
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
function mascotLine(t: Translator, evaluation: HandEvaluation, chosen: DiscardOption | null, correct: boolean): string {
  const best = evaluation.options[0];
  const or = (tiles: Tile[]) => tiles.map(tileName).join(t(" o "));
  const bestNames = or(evaluation.bestDiscards);
  if (!chosen) return t("¡Uy, se acabó el tiempo! Lo mejor era cortar {tiles}: {n} tiles útiles.", { tiles: bestNames, n: best.ukeire.total });
  if (correct) {
    const others = evaluation.bestDiscards.filter((x) => x !== chosen.discard);
    return others.length
      ? t("¡Bien visto! {tile} deja {n} tiles útiles; {others} daba lo mismo ✨", { tile: tileName(chosen.discard), n: best.ukeire.total, others: or(others) })
      : t("¡Bien visto! Con {tile} te quedan {n} tiles útiles ✨", { tile: tileName(chosen.discard), n: best.ukeire.total });
  }
  if (chosen.shanten > best.shanten) return t("Ay… cortar {tile} te hace retroceder. Con {tiles} sigues avanzando.", { tile: tileName(chosen.discard), tiles: bestNames });
  return t("Casi. Con {tiles} entran {more} tiles más ({best} frente a {mine}).", {
    tiles: bestNames,
    more: best.ukeire.total - chosen.ukeire.total,
    best: best.ukeire.total,
    mine: chosen.ukeire.total,
  });
}

export function ResultPanel({ evaluation, chosen, correct, category, explanation, lesson, lessonStep, nextLabel, generating, onNext }: ResultPanelProps) {
  const { t } = useT();
  const best = evaluation.options[0];
  return (
    <section className="w-full space-y-4">
      <div className="card space-y-3 p-4 short:py-2">
        <div className="flex flex-wrap items-center gap-4">
          <Stamp tone={!chosen ? "warn" : correct ? "ok" : "ng"}>{!chosen ? "時" : correct ? "正" : "誤"}</Stamp>
          <div className="min-w-0 flex-1">
            <p className="font-serif text-xl font-bold tracking-wide short:text-base">
              {!chosen ? t("¡Se acabó el tiempo!") : correct ? t("¡Correcto!") : t("Incorrecto")}
              {correct && chosen && <span className="cheer ml-2">🎉</span>}
            </p>
            {chosen && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
                {t.rich("Tu descarte: {tiles} → {shanten}, ukeire {n}", {
                  tiles: <TileList tiles={[chosen.discard]} />,
                  shanten: shantenLabel(chosen.shanten),
                  n: <strong className="text-ink">{chosen.ukeire.total}</strong>,
                })}
              </p>
            )}
            {!correct && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
                {t.rich("Óptimo: {tiles} → {shanten}, ukeire {n}", {
                  tiles: <TileList tiles={evaluation.bestDiscards} />,
                  shanten: shantenLabel(best.shanten),
                  n: <strong className="text-ink">{best.ukeire.total}</strong>,
                })}
              </p>
            )}
            {category && !lesson && <p className="mt-1 text-sm text-muted">{t("Tipo de problema: {shape}", { shape: t(SHAPE_LABELS[category]) })}</p>}
          </div>
          <button type="button" onClick={onNext} disabled={generating} autoFocus className="btn btn-primary w-full sm:w-auto">
            {generating ? t("Generando…") : t(nextLabel)}
          </button>
        </div>
        <Mascot>{mascotLine(t, evaluation, chosen, correct)}</Mascot>
      </div>

      {explanation && <ExplanationPanel explanation={explanation} lesson={lesson} lessonStep={lessonStep} />}

      <UkeireTable evaluation={evaluation} chosen={chosen?.discard ?? null} />
    </section>
  );
}
