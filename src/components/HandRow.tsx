import { useLayoutEffect, useRef } from "react";
import { Tile } from "@/lib/mahjong";
import { reducedMotion, rememberDiscard } from "./motion";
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
  /**
   * Table play: tiles slide to their new places when the hand changes, and a
   * newly drawn tile arrives after this many ms (the rivals' turns before it).
   */
  animate?: { drawDelay: number };
}

/** Stable keys: the n-th copy of a tile keeps its key while the hand is re-sorted. */
function tileKeys(tiles: Tile[]): string[] {
  const seen = new Map<Tile, number>();
  return tiles.map((t) => {
    const n = seen.get(t) ?? 0;
    seen.set(t, n + 1);
    return `${t}#${n}`;
  });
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
  animate,
}: HandRowProps) {
  const answered = chosenIndex !== null || revealed;
  const stateFor = (tile: Tile, index: number): TileState => {
    if (!answered) return disabledTiles.includes(tile) ? "dimmed" : suggested.includes(tile) ? "best" : "idle";
    const isBest = bestDiscards.includes(tile);
    if (index === chosenIndex) return isBest ? "chosen-best" : "chosen";
    return isBest ? "best" : "dimmed";
  };

  const tiles = [...hand, draw];
  const keys = animate ? tileKeys(tiles) : tiles.map((_, i) => String(i));
  const row = useRef<HTMLDivElement>(null);
  const rects = useRef<Map<string, DOMRect>>(new Map());
  const drawDelay = animate?.drawDelay ?? 0;

  // FLIP: tiles that stayed slide from where they were; new ones (the draw) drop in.
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || !animate) return;
    const before = rects.current;
    const after = new Map<string, DOMRect>();
    const reduced = reducedMotion();
    // On first mount only the draw arrives (e.g. after a call the hand is drawn anew).
    const firstMount = before.size === 0;
    const drawKey = separateDraw ? keys[hand.length] : null;
    let lock = 0;
    for (const node of el.querySelectorAll<HTMLElement>("[data-key]")) {
      const key = node.dataset.key!;
      const rect = node.getBoundingClientRect();
      after.set(key, rect);
      if (reduced || (firstMount && (key !== drawKey || drawDelay === 0))) continue;
      const old = before.get(key);
      if (old) {
        const dx = old.left - rect.left;
        if (Math.abs(dx) > 1) node.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.3,.8,.4,1)" });
      } else {
        node.animate([{ opacity: 0, transform: "translateY(-40%)" }, { opacity: 1, transform: "none" }], {
          duration: 220,
          delay: drawDelay,
          easing: "cubic-bezier(.3,.8,.4,1)",
          fill: "backwards",
        });
        lock = Math.max(lock, drawDelay + 220);
      }
    }
    rects.current = after;
    // Nothing to click before the draw has arrived.
    if (lock > 0) {
      el.style.pointerEvents = "none";
      const t = window.setTimeout(() => (el.style.pointerEvents = ""), lock);
      return () => {
        window.clearTimeout(t);
        el.style.pointerEvents = "";
      };
    }
  });

  const render = (tile: Tile, index: number) => (
    <span key={keys[index]} data-key={keys[index]} className="flex min-w-0 flex-1 max-w-14 justify-center short:max-w-[12dvh]">
      <TileDisplay
        tile={tile}
        size="fluid"
        state={stateFor(tile, index)}
        onClick={(e) => {
          rememberDiscard(e.currentTarget);
          onDiscard(index);
        }}
        disabled={busy || (answered && !allowReselect) || (!answered && disabledTiles.includes(tile))}
      />
    </span>
  );

  return (
    <div ref={row} className={`flex w-full items-end justify-center gap-0.5 pt-4 pb-2 transition-opacity sm:gap-1 short:pt-2 short:pb-1 ${busy ? "opacity-50" : ""}`}>
      {hand.map(render)}
      {separateDraw && <span className="w-1.5 shrink-0 sm:w-4" />}
      {render(draw, hand.length)}
    </div>
  );
}
