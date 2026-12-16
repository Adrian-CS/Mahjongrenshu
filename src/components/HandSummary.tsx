"use client";

import { useEffect, useState } from "react";
import { GameState, Match, SEAT_NAMES, handResult, kyokuName, nextHandCounters, placements, roundOf, seatWindOf } from "@/lib/mahjong";
import { reducedMotion } from "./motion";

const WIND_JP = ["東", "南", "西", "北"];
const PLACE_JP = ["", "一位", "二位", "三位", "四位"];
const PLACE_TONE = ["", "bg-[#e9b949] text-[#3b2a06]", "bg-[#c9d1d6] text-[#20272b]", "bg-[#d79b6b] text-[#3a1f0b]", "bg-surface-2 text-muted"];

/** Counts from one score to another (in 100s), starting after a delay. */
function useCountUp(from: number, to: number, delay: number, duration: number): number {
  const [value, setValue] = useState(from);
  useEffect(() => {
    const ms = reducedMotion() ? 0 : duration;
    const start = performance.now() + (reducedMotion() ? 0 : delay);
    let raf = 0;
    const tick = (now: number) => {
      const t = ms === 0 ? 1 : Math.min(1, Math.max(0, (now - start) / ms));
      const eased = 1 - (1 - t) ** 3;
      setValue(Math.round((from + (to - from) * eased) / 100) * 100);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, delay, duration]);
  return value;
}

function Row({ seat, wind, before, after, place, dealer }: { seat: number; wind: number; before: number; after: number; place: number; dealer: boolean }) {
  const value = useCountUp(before, after, 500, 1100);
  const delta = after - before;
  return (
    <div className={`flex h-full items-center gap-3 rounded-xl px-3 ${seat === 0 ? "bg-ok-bg ring-2 ring-[var(--accent)]/40" : "bg-surface-2"}`}>
      <span className={`flex w-12 shrink-0 justify-center rounded-lg py-1 font-serif text-sm font-bold transition-colors duration-500 short:w-10 short:text-xs ${PLACE_TONE[place]}`}>
        {PLACE_JP[place]}
      </span>
      <b className={`font-serif text-lg short:text-base ${dealer ? "text-accent" : ""}`} title={dealer ? "dealer" : undefined}>
        {WIND_JP[wind]}
      </b>
      <span className="min-w-0 flex-1 truncate">{seat === 0 ? "Tú" : SEAT_NAMES[seat]}</span>
      {delta !== 0 && (
        <b className={`rounded-full px-2 py-0.5 text-sm tabular-nums short:text-xs ${delta > 0 ? "bg-ok-bg text-ok" : "bg-ng-bg text-ng"}`}>
          {delta > 0 ? "+" : ""}
          {delta.toLocaleString("es-ES")}
        </b>
      )}
      <b className="w-20 text-right font-serif text-xl tabular-nums short:text-lg">{value.toLocaleString("es-ES")}</b>
    </div>
  );
}

/**
 * The scores between two hands: each player's points count to their new
 * value and the rows move to the new standings.
 */
export function HandSummary({
  match,
  state,
  skip,
  onSkipChange,
  onNext,
}: {
  match: Match;
  state: GameState;
  skip: boolean;
  onSkipChange: (skip: boolean) => void;
  onNext: () => void;
}) {
  const hand = match.hands[match.hands.length - 1];
  const result = handResult(state)!;
  const round = roundOf(match.config, hand);
  const before = state.table.points;
  const after = result.points;
  const placeBefore = placements(before, match.config);
  const placeAfter = placements(after, match.config);
  const next = nextHandCounters(match.config, hand, result);

  // The rows start in the old standings and move to the new ones as the points change.
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setMoved(true), reducedMotion() ? 0 : 900);
    return () => window.clearTimeout(t);
  }, []);
  const place = moved ? placeAfter : placeBefore;

  return (
    <section className="card mx-auto w-full max-w-xl space-y-4 p-5 short:space-y-2 short:p-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-serif text-xl font-bold tracking-wide short:text-lg">
          {kyokuName(hand.kyoku)}
          {hand.honba > 0 && ` ${hand.honba}本場`} · Puntuación
        </h2>
        <span className="text-sm text-muted short:text-xs">
          {next ? `Siguiente: ${kyokuName(next.kyoku)}${next.honba > 0 ? ` ${next.honba}本場` : ""}` : "Última mano: fin de la partida"}
          {result.sticks > 0 && ` · ${result.sticks} × 1000 siguen en la mesa`}
        </span>
      </div>
      <div className="relative h-[14.5rem] short:h-[10.5rem]">
        {[0, 1, 2, 3].map((seat) => (
          <div
            key={seat}
            className="absolute inset-x-0 h-[3.25rem] transition-transform duration-700 ease-[cubic-bezier(.3,.8,.3,1)] motion-reduce:transition-none short:h-[2.4rem]"
            style={{ transform: `translateY(calc(${place[seat] - 1} * 100% + ${place[seat] - 1} * 0.4rem))` }}
          >
            <Row seat={seat} wind={seatWindOf(seat, round.dealer) - 27} before={before[seat]} after={after[seat]} place={place[seat]} dealer={seat === round.dealer} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" autoFocus onClick={onNext} className="btn btn-primary">
          {next ? "Siguiente mano →" : "Ver resultado final →"}
        </button>
        <label className="ml-auto flex items-center gap-2 text-sm text-muted short:text-xs">
          <input type="checkbox" checked={skip} onChange={(e) => onSkipChange(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          Saltar esta pantalla en las próximas manos
        </label>
      </div>
    </section>
  );
}
