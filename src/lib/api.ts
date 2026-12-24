import type { CategoryStats, Shape } from "@/lib/mahjong";
import { msg } from "@/lib/i18n/msg";

/** Attempt as sent to POST /api/attempts (tiles in compact notation). */
export interface AttemptRecord {
  hand: string;
  draw: string;
  discardChosen: string;
  discardOptimal: string[];
  wasCorrect: boolean;
  shanten: number;
  ukeireChosen: number;
  ukeireOptimal: number;
  category: Shape;
  chosenShape: Shape;
}

export interface Stats {
  categories: CategoryStats[];
  overall: { total: number; correct: number };
}

/**
 * Attempts are queued in localStorage and flushed in batches, so answers made
 * offline (installed PWA) or while the API is unreachable are not lost.
 */
const QUEUE_KEY = "nanikiru:pending-attempts";

function readQueue(): AttemptRecord[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]") as AttemptRecord[];
  } catch {
    return [];
  }
}

function writeQueue(queue: AttemptRecord[]) {
  try {
    if (queue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    else localStorage.removeItem(QUEUE_KEY);
  } catch {
    // Storage unavailable (private mode): the attempt is simply not persisted.
  }
}

let flushing = false;

export async function flushAttempts(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    for (let queue = readQueue(); queue.length; queue = readQueue()) {
      const batch = queue.slice(0, 100);
      const res = await fetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(batch),
      });
      // 400 means the API rejected the data: drop it rather than retry forever.
      // Anything else (404 without Functions, 5xx, Access login redirect) is retried later.
      if (!res.ok && res.status !== 400) return;
      if (res.ok && !res.headers.get("content-type")?.includes("json")) return;
      writeQueue(readQueue().slice(batch.length));
    }
  } catch {
    // Offline or no API (e.g. `next dev`): keep the queue for later.
  } finally {
    flushing = false;
  }
}

export function saveAttempt(attempt: AttemptRecord): void {
  writeQueue([...readQueue(), attempt]);
  void flushAttempts();
}

/** `reason` is a Spanish key (msg) or text from the server: show it with t(reason). */
export type StatsResult = { ok: true; stats: Stats } | { ok: false; reason: string };

/** Loads server stats; on failure says why, so setup problems are visible in the app. */
export async function fetchStats(): Promise<StatsResult> {
  let res: Response;
  try {
    res = await fetch("/api/stats", { cache: "no-store" });
  } catch {
    return { ok: false, reason: msg("sin conexión") };
  }
  const isJson = res.headers.get("content-type")?.includes("json");
  if (res.ok && isJson) return { ok: true, stats: (await res.json()) as Stats };
  if (isJson) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    if (body?.message) return { ok: false, reason: body.message };
  }
  if (res.status === 404) return { ok: false, reason: msg("la API no está desplegada (404 en /api/stats)") };
  if (res.ok) return { ok: false, reason: msg("la API no respondió JSON (¿login de Cloudflare Access?)") };
  return { ok: false, reason: `HTTP ${res.status} · /api/stats` };
}

// ---- repeat mistakes -----------------------------------------------------

export interface Mistake {
  hand: string;
  draw: string;
  /** Times this exact hand was answered wrong. */
  misses: number;
}

export type MistakesResult = { ok: true; mistakes: Mistake[] } | { ok: false; reason: string };

export async function fetchMistakes(): Promise<MistakesResult> {
  try {
    const res = await fetch("/api/mistakes", { cache: "no-store" });
    const isJson = res.headers.get("content-type")?.includes("json");
    const body = isJson ? ((await res.json()) as { mistakes?: Mistake[]; message?: string }) : null;
    if (res.ok && body?.mistakes) return { ok: true, mistakes: body.mistakes };
    return { ok: false, reason: body?.message ?? `HTTP ${res.status} · /api/mistakes` };
  } catch {
    return { ok: false, reason: msg("sin conexión") };
  }
}

/** Fire-and-forget: if it fails, the hand simply stays in the queue. */
export function markMastered(hand: string, draw: string): void {
  void fetch("/api/mistakes/mastered", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hand, draw }),
  }).catch(() => undefined);
}

// ---- lesson progress sync ------------------------------------------------

export interface SyncedLessonResult {
  correct: number;
  answered: number;
  completed: boolean;
  /** ISO timestamp; the latest update wins when merging devices. */
  updatedAt: string;
}

export async function fetchLessonProgress(): Promise<Record<string, SyncedLessonResult> | null> {
  try {
    const res = await fetch("/api/lessons", { cache: "no-store" });
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) return null;
    return ((await res.json()) as { progress: Record<string, SyncedLessonResult> }).progress;
  } catch {
    return null;
  }
}

export function pushLessonProgress(entries: Record<string, SyncedLessonResult>): void {
  const body = Object.entries(entries).map(([lessonId, r]) => ({ lessonId, ...r }));
  if (body.length === 0) return;
  void fetch("/api/lessons", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body.slice(0, 100)),
  }).catch(() => undefined);
}

/** Per lesson, keep the most recently updated result; "completed" is never lost. */
export function mergeLessonProgress(
  a: Record<string, SyncedLessonResult>,
  b: Record<string, SyncedLessonResult>,
): Record<string, SyncedLessonResult> {
  const out: Record<string, SyncedLessonResult> = { ...a };
  for (const [id, r] of Object.entries(b)) {
    const cur = out[id];
    if (!cur) out[id] = r;
    else {
      const newer = Date.parse(r.updatedAt) > Date.parse(cur.updatedAt) ? r : cur;
      out[id] = { ...newer, completed: cur.completed || r.completed };
    }
  }
  return out;
}
