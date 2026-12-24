"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AttemptRecord,
  Mistake,
  Stats,
  fetchLessonProgress,
  fetchMistakes,
  fetchStats,
  flushAttempts,
  markMastered,
  mergeLessonProgress,
  pushLessonProgress,
  saveAttempt,
} from "@/lib/api";
import { msg } from "@/lib/i18n/core";
import { useUiLang } from "@/lib/i18n/I18nProvider";
import { LESSONS, lessonProblem } from "@/lib/lessons";
import { generatePracticeProblem } from "@/lib/lessonPractice";
import { ProblemSource } from "@/lib/problemSource";
import {
  CategoryStats,
  HandEvaluation,
  Problem,
  Shape,
  classifyTile,
  evaluateHand,
  explain,
  findOption,
  formatHand,
  isSameValue,
  pickReviewCategory,
  problemCategory,
  parseHand,
  problemTiles,
  representativeDiscard,
  sortTiles,
  tileToString,
  toCounts,
} from "@/lib/mahjong";

export interface Difficulty {
  id: string;
  /** Spanish key (translated where shown), e.g. "Fácil". */
  label: string;
  /** The shanten range, e.g. "1–2 shanten". */
  detail: string;
  minShanten: number;
  maxShanten: number;
}

export const DIFFICULTIES: Difficulty[] = [
  { id: "easy", label: msg("Fácil"), detail: msg("tenpai–1 shanten"), minShanten: 0, maxShanten: 1 },
  { id: "normal", label: msg("Normal"), detail: msg("1–2 shanten"), minShanten: 1, maxShanten: 2 },
  { id: "hard", label: msg("Difícil"), detail: msg("2–3 shanten"), minShanten: 2, maxShanten: 3 },
];

export type Mode = "normal" | "review" | "lessons" | "analyze" | "timed" | "mistakes" | "game" | "match";

/** Seconds per hand in timed mode. */
export const TIME_LIMITS = [5, 10, 20];

/** Practice problems after each lesson's worked example. */
export const PRACTICE_PER_LESSON = 5;
/** Steps per lesson: the worked example (step 0) plus the practice problems. */
export const LESSON_STEPS = 1 + PRACTICE_PER_LESSON;

/** Per lesson: correct answers in the latest run and whether it was ever finished. Kept per device. */
export interface LessonResult {
  correct: number;
  answered: number;
  completed: boolean;
  /** ISO timestamp, for syncing across devices (latest wins). */
  updatedAt: string;
}
type LessonProgress = Record<string, LessonResult>;
const LESSONS_KEY = "nanikiru:lessons-v2";

function loadLessonProgress(): LessonProgress {
  try {
    const raw = JSON.parse(localStorage.getItem(LESSONS_KEY) ?? "{}") as Record<string, Partial<LessonResult>>;
    // Entries saved before sync existed have no timestamp: treat them as oldest.
    return Object.fromEntries(
      Object.entries(raw).map(([id, r]) => [
        id,
        { correct: r.correct ?? 0, answered: r.answered ?? 0, completed: !!r.completed, updatedAt: r.updatedAt ?? new Date(0).toISOString() },
      ]),
    );
  } catch {
    return {};
  }
}

function storeLessonProgress(progress: LessonProgress) {
  try {
    localStorage.setItem(LESSONS_KEY, JSON.stringify(progress));
  } catch {
    // Storage unavailable: progress lasts for this session only.
  }
}

/** Where the player left off, restored when the app is reopened. Kept per device. */
interface SavedSession {
  mode: Mode;
  difficultyId: string;
  timeLimit?: number;
  /** By id, so adding or reordering lessons doesn't move the player. */
  lessonId: string;
  lessonStep: number;
  /** Current problem, if it was still unanswered. */
  problem: Problem | null;
  reviewCategory: Shape | null;
  answered: boolean;
  score: Score;
}
const SESSION_KEY = "nanikiru:session";

function loadSession(): SavedSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as SavedSession | null;
    if (!s || !["normal", "review", "lessons", "analyze", "timed", "mistakes", "game", "match"].includes(s.mode)) return null;
    // Reject a corrupted or outdated saved hand rather than crash on it.
    if (s.problem) evaluateHand(problemTiles(s.problem));
    return s;
  } catch {
    return null;
  }
}

function storeSession(session: SavedSession) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable: the app simply starts fresh next time.
  }
}

export interface Score {
  correct: number;
  total: number;
  streak: number;
}

function addResult(stats: Stats, category: Shape, ok: boolean): Stats {
  const found = stats.categories.some((c) => c.category === category);
  const categories: CategoryStats[] = found
    ? stats.categories.map((c) => (c.category === category ? { ...c, total: c.total + 1, correct: c.correct + (ok ? 1 : 0) } : c))
    : [...stats.categories, { category, total: 1, correct: ok ? 1 : 0 }];
  return { categories, overall: { total: stats.overall.total + 1, correct: stats.overall.correct + (ok ? 1 : 0) } };
}

/**
 * GameController: orchestrates generate → render → validate → next problem,
 * and records each attempt for error-category review.
 * Problems are generated after mount so server and client markup match.
 */
export function useGameController() {
  const [difficulty, setDifficulty] = useState<Difficulty>(DIFFICULTIES[1]);
  const [mode, setMode] = useState<Mode>("normal");
  const [problem, setProblem] = useState<Problem | null>(null);
  /** Category being reviewed for the current problem (review mode only). */
  const [reviewCategory, setReviewCategory] = useState<Shape | null>(null);
  const [generating, setGenerating] = useState(false);
  const sourceRef = useRef<ProblemSource | null>(null);
  const requestToken = useRef(0);
  const prefetchRef = useRef<{ key: string; promise: Promise<Problem | null> } | null>(null);
  useEffect(() => () => sourceRef.current?.dispose(), []);
  const [timeLimit, setTimeLimit] = useState(TIME_LIMITS[1]);
  /** Timed mode: when the current hand runs out of time (ms epoch), or null. */
  const [deadline, setDeadline] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  /** Repeat-mistakes queue (null until loaded) and why it couldn't load. */
  const [mistakes, setMistakes] = useState<Mistake[] | null>(null);
  const [mistakesError, setMistakesError] = useState<string | null>(null);
  const mistakesRef = useRef<Mistake[] | null>(null);
  useEffect(() => {
    mistakesRef.current = mistakes;
  }, [mistakes]);
  const [chosenIndex, setChosenIndex] = useState<number | null>(null);
  const [score, setScore] = useState<Score>({ correct: 0, total: 0, streak: 0 });
  const [stats, setStats] = useState<Stats>({ categories: [], overall: { total: 0, correct: 0 } });
  const [statsSynced, setStatsSynced] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [lessonStep, setLessonStep] = useState(0);
  const [lessonProgress, setLessonProgress] = useState<LessonProgress>({});
  // Don't persist anything until the saved session has been restored.
  const [restored, setRestored] = useState(false);

  // Latest stats for generation without re-creating callbacks on every answer.
  const statsRef = useRef(stats);
  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  const nextProblem = useCallback(
    (d: Difficulty = difficulty, m: Mode = mode, lesson?: number, step = 0) => {
      requestToken.current++; // any pending generated hand is now stale
      // Hand analysis and the scripted game have their own views and state.
      if (m === "analyze" || m === "game" || m === "match") {
        setProblem(null);
        setChosenIndex(null);
        setTimedOut(false);
        return;
      }
      if (m === "mistakes") {
        setGenerating(true);
        setChosenIndex(null);
        setTimedOut(false);
        setReviewCategory(null);
        const show = (queue: Mistake[]) => {
          const next = queue[0];
          setProblem(next ? { hand: sortTiles(parseHand(next.hand)), draw: parseHand(next.draw)[0] } : null);
          setGenerating(false);
        };
        if (mistakesRef.current) show(mistakesRef.current);
        else
          fetchMistakes().then((r) => {
            if (!r.ok) {
              setMistakesError(r.reason);
              setMistakes([]);
              return show([]);
            }
            setMistakesError(null);
            setMistakes(r.mistakes);
            mistakesRef.current = r.mistakes;
            show(r.mistakes);
          });
        return;
      }
      if (m === "lessons") {
        const idx = lesson ?? lessonIndex;
        setLessonIndex(idx);
        setLessonStep(step);
        // Step 0 is the worked example; later steps are fresh hands of the same concept.
        const practice = step > 0 ? generatePracticeProblem(LESSONS[idx].id) : null;
        setProblem(practice ?? lessonProblem(LESSONS[idx]));
        setReviewCategory(null);
        setChosenIndex(null);
        setTimedOut(false);
        return;
      }
      setGenerating(true);
      // Generation runs in a web worker; the next hand is usually prefetched already.
      const source = (sourceRef.current ??= new ProblemSource());
      const token = ++requestToken.current;
      const range = { minShanten: d.minShanten, maxShanten: d.maxShanten };
      const prefetchKey = `${m}:${d.id}`;
      let result: Promise<{ problem: Problem | null; category: Shape | null }>;
      if (m === "review") {
        const category = pickReviewCategory(statsRef.current.categories);
        result = (category ? source.request({ kind: "category", category, ...range }) : Promise.resolve(null)).then(async (p) =>
          p ? { problem: p, category } : { problem: await source.request({ kind: "balanced", ...range }), category: null },
        );
      } else {
        const prefetched = prefetchRef.current?.key === prefetchKey ? prefetchRef.current.promise : null;
        result = (prefetched ?? source.request({ kind: "balanced", ...range })).then((problem) => ({ problem, category: null }));
      }
      prefetchRef.current = null;
      result.then(({ problem: next, category }) => {
        if (token !== requestToken.current) return; // superseded by a newer request
        setProblem(next);
        setReviewCategory(category);
        setChosenIndex(null);
        setTimedOut(false);
        setGenerating(false);
        // Prepare the following hand while this one is being played.
        if (m !== "review") prefetchRef.current = { key: prefetchKey, promise: source.request({ kind: "balanced", ...range }) };
      });
    },
    [difficulty, mode, lessonIndex],
  );

  useEffect(() => {
    // Restore where the player left off. Random generation must not run during SSR/static export.
    const saved = loadSession();
    const d = DIFFICULTIES.find((x) => x.id === saved?.difficultyId) ?? DIFFICULTIES[1];
    const m = saved?.mode ?? "normal";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDifficulty(d);
    setMode(m);
    if (saved) setScore(saved.score);
    if (saved?.timeLimit && TIME_LIMITS.includes(saved.timeLimit)) setTimeLimit(saved.timeLimit);
    if (m === "lessons") {
      const idx = Math.max(LESSONS.findIndex((l) => l.id === saved?.lessonId), 0);
      const step = Math.min(Math.max(saved?.lessonStep ?? 0, 0), LESSON_STEPS - 1);
      if (saved?.answered) {
        const [nextIdx, nextStep] = step + 1 < LESSON_STEPS ? [idx, step + 1] : [(idx + 1) % LESSONS.length, 0];
        nextProblem(d, m, nextIdx, nextStep);
      } else if (saved?.problem && step > 0) {
        setLessonIndex(idx);
        setLessonStep(step);
        setProblem(saved.problem);
      } else {
        nextProblem(d, m, idx, step);
      }
    } else if (saved?.problem && !saved.answered && m !== "mistakes") {
      setProblem(saved.problem);
      setReviewCategory(saved.reviewCategory);
    } else {
      nextProblem(d, m);
    }
    setRestored(true);
    const localLessons = loadLessonProgress();
    setLessonProgress(localLessons);
    // Sync lesson progress: merge with the server, then send back what the server lacks.
    fetchLessonProgress().then((server) => {
      if (!server) return;
      const merged = mergeLessonProgress(localLessons, server);
      setLessonProgress(merged);
      storeLessonProgress(merged);
      const toPush = Object.fromEntries(
        Object.entries(merged).filter(([id, r]) => !server[id] || Date.parse(r.updatedAt) > Date.parse(server[id].updatedAt) || r.completed !== server[id].completed),
      );
      pushLessonProgress(toPush);
    });
    void flushAttempts();
    fetchStats().then((r) => {
      if (!r.ok) return setStatsError(r.reason);
      setStats(r.stats);
      setStatsSynced(true);
    });
    const onOnline = () => void flushAttempts();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!restored) return;
    storeSession({
      mode,
      difficultyId: difficulty.id,
      lessonId: LESSONS[lessonIndex].id,
      lessonStep,
      problem: mode === "lessons" && lessonStep === 0 ? null : problem,
      reviewCategory,
      answered: chosenIndex !== null || timedOut,
      score,
      timeLimit,
    });
  }, [restored, mode, difficulty, lessonIndex, lessonStep, problem, reviewCategory, chosenIndex, timedOut, score, timeLimit]);

  // Timed mode: start the clock for each new hand; running out counts as a miss.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDeadline(mode === "timed" && problem ? Date.now() + timeLimit * 1000 : null);
  }, [mode, problem, timeLimit]);

  useEffect(() => {
    if (deadline === null || chosenIndex !== null || timedOut) return;
    const id = setTimeout(() => {
      setTimedOut(true);
      setDeadline(null);
      setScore((s) => ({ correct: s.correct, total: s.total + 1, streak: 0 }));
    }, Math.max(0, deadline - Date.now()));
    return () => clearTimeout(id);
  }, [deadline, chosenIndex, timedOut]);

  const evaluation: HandEvaluation | null = useMemo(() => (problem ? evaluateHand(problemTiles(problem)) : null), [problem]);
  const category = useMemo(() => (problem && evaluation ? problemCategory(problem, evaluation) : null), [problem, evaluation]);

  const tiles = problem ? problemTiles(problem) : [];
  const chosen = evaluation && chosenIndex !== null ? findOption(evaluation, tiles[chosenIndex]) : null;
  const correct = chosen && evaluation ? isSameValue(chosen, evaluation.options[0]) : null;
  // explain() writes its sentences in the current language: rebuilt when the language changes.
  const lang = useUiLang();
  const explanation = useMemo(() => {
    void lang;
    if (!problem || !evaluation) return null;
    if (chosenIndex !== null) return explain(problem, evaluation, problemTiles(problem)[chosenIndex]);
    // Out of time: explain the optimal discard.
    if (timedOut) return explain(problem, evaluation, representativeDiscard(problem, evaluation));
    return null;
  }, [problem, evaluation, chosenIndex, timedOut, lang]);
  const lesson = mode === "lessons" ? LESSONS[lessonIndex] : null;

  const discard = (index: number) => {
    if (!problem || !evaluation || !category || chosenIndex !== null || timedOut || generating) return;
    setDeadline(null);
    const option = findOption(evaluation, tiles[index]);
    const best = evaluation.options[0];
    const ok = isSameValue(option, best);
    setChosenIndex(index);

    if (mode === "lessons") {
      // Lessons are for learning: they don't count towards score, stats or review.
      const id = LESSONS[lessonIndex].id;
      setLessonProgress((p) => {
        // Starting a lesson (its worked example) begins a new run.
        const prev = lessonStep === 0 || !p[id] ? { correct: 0, answered: 0 } : p[id];
        const result: LessonResult = {
          correct: prev.correct + (ok ? 1 : 0),
          answered: prev.answered + 1,
          completed: (p[id]?.completed ?? false) || lessonStep === LESSON_STEPS - 1,
          updatedAt: new Date().toISOString(),
        };
        const next = { ...p, [id]: result };
        storeLessonProgress(next);
        pushLessonProgress({ [id]: result });
        return next;
      });
      return;
    }

    setScore((s) => ({ correct: s.correct + (ok ? 1 : 0), total: s.total + 1, streak: ok ? s.streak + 1 : 0 }));
    setStats((s) => addResult(s, category, ok));

    if (mode === "mistakes") {
      // Right: the hand is mastered and leaves the queue. Wrong: it goes to the back.
      const hand = formatHand(problem.hand);
      const draw = tileToString(problem.draw);
      const same = (x: Mistake) => x.hand === hand && x.draw === draw;
      if (ok) markMastered(hand, draw);
      setMistakes((q) => {
        if (!q) return q;
        const current = q.find(same);
        const rest = q.filter((x) => !same(x));
        const next = ok || !current ? rest : [...rest, { ...current, misses: current.misses + 1 }];
        mistakesRef.current = next;
        return next;
      });
    }

    const record: AttemptRecord = {
      hand: formatHand(problem.hand),
      draw: tileToString(problem.draw),
      discardChosen: tileToString(option.discard),
      discardOptimal: evaluation.bestDiscards.map(tileToString),
      wasCorrect: ok,
      shanten: best.shanten,
      ukeireChosen: option.ukeire.total,
      ukeireOptimal: best.ukeire.total,
      category,
      chosenShape: classifyTile(option.discard, toCounts(tiles)),
    };
    saveAttempt(record);
  };

  const changeDifficulty = (id: string) => {
    const d = DIFFICULTIES.find((x) => x.id === id) ?? DIFFICULTIES[1];
    setDifficulty(d);
    nextProblem(d, mode);
  };

  const changeMode = (m: Mode) => {
    // Reload the mistakes queue each time the mode is entered.
    if (m === "mistakes") {
      mistakesRef.current = null;
      setMistakes(null);
    }
    setMode(m);
    nextProblem(difficulty, m);
  };

  const selectLesson = (idx: number) => nextProblem(difficulty, "lessons", idx, 0);

  const next = () => {
    if (mode !== "lessons") return nextProblem(difficulty, mode);
    if (lessonStep + 1 < LESSON_STEPS) return nextProblem(difficulty, mode, lessonIndex, lessonStep + 1);
    nextProblem(difficulty, mode, (lessonIndex + 1) % LESSONS.length, 0);
  };

  return {
    problem,
    evaluation,
    category,
    reviewCategory,
    generating,
    chosenIndex,
    chosen,
    timedOut,
    mistakes,
    mistakesError,
    currentMistake:
      mode === "mistakes" && problem
        ? (mistakes?.find((x) => x.hand === formatHand(problem.hand) && x.draw === tileToString(problem.draw)) ?? null)
        : null,
    deadline,
    timeLimit,
    changeTimeLimit: (seconds: number) => setTimeLimit(seconds),
    correct,
    score,
    stats,
    statsSynced,
    statsError,
    difficulty,
    mode,
    discard,
    explanation,
    lesson,
    lessonIndex,
    lessonStep,
    lessonProgress,
    selectLesson,
    nextProblem: next,
    changeDifficulty,
    changeMode,
  };
}
