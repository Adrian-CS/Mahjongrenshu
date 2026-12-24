import { Tile, tileNameKey, tileToString } from "@/lib/mahjong";
import { useT } from "@/lib/i18n/I18nProvider";

const SIZES = {
  /** Rivers on the game table: small on phones. */
  xs: "w-[1.15rem] sm:w-6 short:w-[4.6dvh]!",
  sm: "w-6",
  md: "w-10 sm:w-12 short:w-[8dvh]!",
  // Shares the row width with its siblings; used for the 14-tile hand.
  fluid: "min-w-0 flex-1 max-w-14 short:max-w-[12dvh]",
  /** River tiles on the board: one board unit wide. */
  board: "w-[var(--tw)]",
  /** Fills its wrapper (dora, rivals' melds on the board). */
  fill: "w-full",
} as const;

const DEPTH: Record<keyof typeof SIZES, string> = { xs: "tile-flat", sm: "tile-flat", md: "", fluid: "tile-lg", board: "tile-flat", fill: "tile-flat" };

export type TileState = "idle" | "chosen" | "best" | "chosen-best" | "dimmed" | "miss";

const STATE_CLASSES: Record<TileState, string> = {
  idle: "",
  chosen: "is-chosen -translate-y-2",
  best: "is-best -translate-y-1",
  "chosen-best": "is-chosen is-best hop",
  dimmed: "is-dim",
  miss: "is-miss",
};

interface TileDisplayProps {
  tile: Tile;
  size?: keyof typeof SIZES;
  state?: TileState;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
}

/**
 * Renders a single tile: an ivory face (CSS .tile, with its edge and back) and the face drawn on top.
 * Art: FluffyStuff/riichi-mahjong-tiles (CC0), see public/tiles/LICENSE.md.
 */
export function TileDisplay({ tile, size = "md", state = "idle", onClick, disabled }: TileDisplayProps) {
  const { t } = useT();
  const code = tileToString(tile);
  const label = t(tileNameKey(tile));
  const body = (
    <span className="relative block aspect-[3/4] w-full">
      {/* eslint-disable-next-line @next/next/no-img-element -- static SVGs, no optimisation needed */}
      <img
        src={`/tiles/${code}.svg`}
        alt={label}
        className="absolute inset-[8%] h-[84%] w-[84%]"
        draggable={false}
      />
      {/* The CC0 set draws Haku as a blank face; frame it so it doesn't read as an empty tile. */}
      {code === "5z" && <span className="absolute inset-x-[24%] inset-y-[22%] rounded-[8%] border-2 border-sky-700/70" />}
    </span>
  );

  const className = `tile ${DEPTH[size]} ${SIZES[size]} shrink-0 transition ${STATE_CLASSES[state]}`;
  if (!onClick) {
    return (
      <span className={`inline-block ${className}`} title={label}>
        {body}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      className={`${className} cursor-pointer enabled:hover:-translate-y-2 disabled:cursor-default`}
    >
      {body}
    </button>
  );
}
