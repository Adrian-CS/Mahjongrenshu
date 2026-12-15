import type { Action, GameState, TableView } from "@/lib/mahjong";

/** Time between two discards when the turns since your last decision are played back. */
export const TURN_MS = 300;

export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Where the tile the player just discarded was, so its copy in the river can fly from there. */
let lastDiscard: { rect: DOMRect; at: number } | null = null;

export function rememberDiscard(el: Element) {
  lastDiscard = { rect: el.getBoundingClientRect(), at: Date.now() };
}

/** The rect of the tile discarded in the last moment, used once. */
export function takeDiscardRect(): DOMRect | null {
  const d = lastDiscard;
  lastDiscard = null;
  return d && Date.now() - d.at < 1500 ? d.rect : null;
}

/**
 * Which river tiles are new since the player's previous decision, and in what
 * order they were played: delays[seat][i] is the playback delay of that seat's
 * river tile i, or null for a tile that was already there.
 */
export interface TableEnter {
  delays: (number | null)[][];
  /** When the playback ends (the player's draw arrives then). */
  total: number;
}

export function tableOf(state: GameState | null | undefined): TableView | undefined {
  if (!state) return undefined;
  return state.outcome ? state.table : state.decision?.table;
}

/**
 * Compares the table before and after the player's last action. Turns are
 * played back in seat order starting with the seat that acted first: the
 * player after a discard, the seat after the discarder after a passed call.
 */
export function tableEnter(prev: TableView | undefined, next: TableView, last: Action | undefined): TableEnter | undefined {
  if (!prev || !last) return undefined;
  const first = last.type === "call" && last.option === null ? null : 0;
  // After a passed call the next turn is the discarder's right-hand neighbour; find it as the
  // first seat after the player whose river grew, scanning in turn order from the call's source.
  let start = first ?? 1;
  if (first === null) {
    for (let k = 1; k <= 4; k++) {
      const s = k % 4;
      if (next.seats[s].river.length > prev.seats[s].river.length) {
        start = s;
        break;
      }
    }
  }
  let step = 0;
  const delays: (number | null)[][] = next.seats.map((s) => s.river.map(() => null));
  for (let k = 0; k < 4; k++) {
    const seat = (start + k) % 4;
    const before = prev.seats[seat].river.length;
    for (let i = before; i < next.seats[seat].river.length; i++) delays[seat][i] = TURN_MS * step++;
  }
  if (step === 0) return undefined;
  return { delays, total: TURN_MS * step };
}
