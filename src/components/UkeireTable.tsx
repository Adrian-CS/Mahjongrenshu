import { HandEvaluation, Tile } from "@/lib/mahjong";
import { useT } from "@/lib/i18n/I18nProvider";
import { shantenLabel } from "./labels";
import { TileDisplay } from "./TileDisplay";

function TileList({ tiles }: { tiles: Tile[] }) {
  return (
      <span className="inline-flex flex-wrap gap-0.5 align-middle">
        {tiles.map((t) => (
          <TileDisplay key={t} tile={t} size="sm" />
        ))}
      </span>
  );
}

/** Every possible discard with its result, ukeire and accepted tiles, best first. */
export function UkeireTable({ evaluation, chosen }: { evaluation: HandEvaluation; chosen: Tile | null }) {
  const { t } = useT();
  const max = Math.max(1, ...evaluation.options.map((o) => o.ukeire.total));
  return (
  <div className="card overflow-x-auto p-3 sm:p-4">
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-muted">
        <tr>
          <th className="py-1 pr-3 font-medium">{t("Descarte")}</th>
          <th className="py-1 pr-3 font-medium">{t("Resultado")}</th>
          <th className="py-1 pr-3 font-medium">Ukeire</th>
          <th className="py-1 font-medium">{t("Tiles que mejoran")}</th>
        </tr>
      </thead>
      <tbody>
        {evaluation.options.map((o) => {
          const isBest = evaluation.bestDiscards.includes(o.discard);
          const isChosen = o.discard === chosen;
          return (
            <tr
              key={o.discard}
              className={`border-t border-dashed border-line ${isChosen ? "shadow-[inset_3px_0_0_var(--accent)]" : ""}`}
            >
              <td className="py-1.5 pr-3 pl-2">
                <span className="flex items-center gap-1.5">
                  <TileList tiles={[o.discard]} />
                  {isChosen && <span className={`tag ${isBest ? "bg-ok-bg text-ok" : "bg-ng-bg text-ng"}`}>{t("tú")}</span>}
                  {isBest && !isChosen && <span className="tag bg-gold/20 text-gold">{t("mejor")}</span>}
                </span>
              </td>
              <td className="py-1 pr-3 whitespace-nowrap">{shantenLabel(o.shanten)}</td>
              <td className="py-1 pr-3 font-semibold tabular-nums">
                {o.ukeire.total} <span className="font-normal text-muted">{t("({n} tipos)", { n: o.ukeire.tiles.length })}</span>
                <span className="mt-0.5 block h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-jade" style={{ width: `${(100 * o.ukeire.total) / max}%` }} />
                </span>
                {o.improvement && (
                  <span className="block text-xs font-normal text-muted" title={t("Tiles que mejoran la forma sin avanzar la mano")}>
                    {t("+{n} de mejora", { n: o.improvement.total })}
                  </span>
                )}
              </td>
              <td className="py-1">
                <TileList tiles={o.ukeire.tiles.map((u) => u.tile)} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
  );
}
