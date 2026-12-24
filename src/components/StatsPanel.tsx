import type { Stats } from "@/lib/api";
import { weakness } from "@/lib/mahjong";
import { useT } from "@/lib/i18n/I18nProvider";
import { SHAPE_LABELS } from "./shapeLabels";

interface StatsPanelProps {
  stats: Stats;
  synced: boolean;
  /** Why server stats could not be loaded, if they couldn't. */
  error: string | null;
}

/** Per-category accuracy over recent attempts, weakest first. */
export function StatsPanel({ stats, synced, error }: StatsPanelProps) {
  const { t, lang } = useT();
  const rows = [...stats.categories].sort((a, b) => weakness(b) - weakness(a));
  const pct = (correct: number, total: number) => (total ? `${Math.round((100 * correct) / total)}%` : "–");

  return (
    <details className="card w-full p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        <span className="font-serif">成績</span>
        {/* In Japanese the heading is the kanji alone. */}
        {lang !== "ja" && ` · ${t("Estadísticas")}`} · {stats.overall.correct}/{stats.overall.total} ({pct(stats.overall.correct, stats.overall.total)})
        {!synced && (
          <span className="ml-2 font-normal text-muted">
            {error
              ? t("(sin datos del servidor: solo esta sesión · {error})", { error: t(error) })
              : t("(sin datos del servidor: solo esta sesión)")}
          </span>
        )}
      </summary>
      {rows.length === 0 ? (
        <p className="mt-2 text-muted">{t("Aún no hay intentos.")}</p>
      ) : (
        <table className="mt-2 w-full text-left">
          <thead className="text-muted">
            <tr>
              <th className="py-1 pr-3 font-medium">{t("Tipo de problema (descarte óptimo)")}</th>
              <th className="py-1 pr-3 font-medium">{t("Aciertos")}</th>
              <th className="py-1 font-medium">%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.category} className="border-t border-dashed border-line">
                <td className="py-1 pr-3">{t(SHAPE_LABELS[r.category])}</td>
                <td className="py-1 pr-3 tabular-nums">
                  {r.correct}/{r.total}
                </td>
                <td className="py-1 tabular-nums">{pct(r.correct, r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-xs text-muted">
        {t("El modo repaso genera más problemas de los tipos con más fallos (últimos 300 intentos).")}
      </p>
    </details>
  );
}
