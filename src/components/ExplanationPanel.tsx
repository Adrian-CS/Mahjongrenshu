import { BlockKind, Explanation, tileName } from "@/lib/mahjong";
import type { Lesson } from "@/lib/lessons";
import { PRACTICE } from "@/lib/lessonPractice";
import { msg } from "@/lib/i18n/core";
import { useT } from "@/lib/i18n/I18nProvider";
import { TileDisplay } from "./TileDisplay";

const BLOCK_LABELS: Record<BlockKind, string> = {
  shuntsu: msg("Secuencia"),
  koutsu: msg("Trío"),
  toitsu: msg("Pareja"),
  ryanmen: msg("Ryanmen"),
  penchan: msg("Penchan"),
  kanchan: msg("Kanchan"),
  floating: msg("Suelto"),
};

interface ExplanationPanelProps {
  explanation: Explanation;
  lesson: Lesson | null;
  /** 0 = the lesson's worked example; later steps are practice problems. */
  lessonStep: number;
}

/** "Why?" section: lesson text (if any), how the hand reads and the engine-derived reasoning. */
export function ExplanationPanel({ explanation, lesson, lessonStep }: ExplanationPanelProps) {
  const lessonText = lesson ? (lessonStep === 0 ? lesson.explanation : [PRACTICE[lesson.id]?.rule].filter(Boolean)) : [];
  const { reading, optimal, form } = explanation;
  const { t } = useT();
  return (
    <section className="card w-full space-y-3 p-4">
      <h2 className="font-serif text-lg font-bold tracking-wide">
        なぜ？ <span className="text-base font-normal text-muted">{t("¿Por qué?")}</span>
      </h2>

      {lesson && (
        <div className="space-y-2 rounded-xl bg-warn-bg p-3 text-warn">
          <p className="font-semibold">
            {lessonStep === 0 ? t("Lección: {title}", { title: t(lesson.title) }) : t("Regla de la lección: {title}", { title: t(lesson.title) })}
          </p>
          {lessonText.map((p, i) => (
            <p key={i}>{t(p)}</p>
          ))}
        </div>
      )}

      <div>
        <p className="mb-2 text-sm text-muted">
          {form === "chiitoitsu"
            ? t("Parejas tras cortar {tile}:", { tile: tileName(optimal.discard) })
            : t("Así se lee la mano tras cortar {tile}:", { tile: tileName(optimal.discard) })}
        </p>
        <div className="flex flex-wrap gap-3">
          {reading.map((block, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <span className="flex gap-0.5">
                {block.tiles.map((t, j) => (
                  <TileDisplay key={j} tile={t} size="sm" />
                ))}
              </span>
              <span className={`text-xs ${block.kind === "floating" ? "text-muted opacity-70" : "text-muted"}`}>
                {t(BLOCK_LABELS[block.kind])}
              </span>
            </div>
          ))}
        </div>
      </div>

      <ul className="list-disc space-y-1 pl-5">
        {explanation.points.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
    </section>
  );
}
