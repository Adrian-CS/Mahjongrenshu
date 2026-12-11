import { Tile } from "@/lib/mahjong";
import { TileDisplay, TileState } from "./TileDisplay";

interface HandRowProps {
  hand: Tile[];
  draw: Tile;
  /** Index into [...hand, draw] of the tile the player discarded, if any. */
  chosenIndex: number | null;
  bestDiscards: Tile[];
  onDiscard: (index: number) => void;
  /** Keep tiles clickable after a discard is chosen (hand analysis). */
  allowReselect?: boolean;
  /** Show the answer without a chosen tile (ran out of time). */
  revealed?: boolean;
  /** A new hand is on its way: nothing is clickable meanwhile. */
  busy?: boolean;
  /** Set the last tile apart as the draw (false right after a call, when nothing was drawn). */
  separateDraw?: boolean;
  /** Tiles that may not be discarded now (kuikae): shown greyed out, not clickable. */
  disabledTiles?: Tile[];
  /** Tiles to highlight before choosing (the "show the best discard" aid). */
  suggested?: Tile[];
}

/** The player's 13 sorted tiles plus the drawn tile, set slightly apart. */
export function HandRow({
  hand,
  draw,
  chosenIndex,
  bestDiscards,
  onDiscard,
  allowReselect = false,
  revealed = false,
  busy = false,
  separateDraw = true,
  disabledTiles = [],
  suggested = [],
}: HandRowProps) {
  const answered = chosenIndex !== null || revealed;
  const stateFor = (tile: Tile, index: number): TileState => {
    if (!answered) return disabledTiles.includes(tile) ? "dimmed" : suggested.includes(tile) ? "best" : "idle";
    const isBest = bestDiscards.includes(tile);
    if (index === chosenIndex) return isBest ? "chosen-best" : "chosen";
    return isBest ? "best" : "dimmed";
  };

  const render = (tile: Tile, index: number) => (
    <TileDisplay
      key={index}
      tile={tile}
      size="fluid"
      state={stateFor(tile, index)}
      onClick={() => onDiscard(index)}
      disabled={busy || (answered && !allowReselect) || (!answered && disabledTiles.includes(tile))}
    />
  );

  return (
    <div className={`flex w-full items-end justify-center gap-0.5 pt-4 pb-2 transition-opacity sm:gap-1 short:pt-2 short:pb-1 ${busy ? "opacity-50" : ""}`}>
      {hand.map(render)}
      {separateDraw && <span className="w-1.5 shrink-0 sm:w-4" />}
      {render(draw, hand.length)}
    </div>
  );
}
