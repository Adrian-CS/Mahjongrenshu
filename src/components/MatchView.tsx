"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  Action,
  BotLevel,
  DiscardOption,
  HandEvaluation,
  Match,
  MatchLength,
  SEAT_NAMES,
  advanceMatch,
  evaluateHand,
  finalPoints,
  findOption,
  handResult,
  isSameValue,
  kyokuName,
  newMatch,
  placements,
  playHand,
  playerWon,
  roundOf,
  seatWindOf,
  sortTiles,
} from "@/lib/mahjong";
import { useT } from "@/lib/i18n/I18nProvider";
import { CALL_LABEL, HandTiles, MeldRow, ScoreBreakdown, Table, WaitsInfo, asProblem, commaList, limitText, missedRonText, norList, orList, outcomeText, tileText } from "./GameView";
import { HandRow } from "./HandRow";
import { HandSummary } from "./HandSummary";
import { tableEnter, tableOf } from "./motion";
import { Mascot, Stamp } from "./Mascot";
import { TileDisplay } from "./TileDisplay";
import { UkeireTable } from "./UkeireTable";

const STORAGE_KEY = "nanikiru:match-v1";
const WIND_JP = ["東", "南", "西", "北"];
const SEAT_JP = ["自家", "下家", "対面", "上家"];

interface SavedMatch {
  match: Match;
  /** Per discard of the current hand, whether it was the most efficient one (only with hints). */
  results: boolean[];
  /** The match is over: the final standings are on screen. */
  over: boolean;
}

interface Hint {
  evaluation: HandEvaluation;
  chosen: DiscardOption;
  correct: boolean;
}

function load(): SavedMatch | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as SavedMatch | null;
    if (!s || !Array.isArray(s.match?.hands) || s.match.hands.length === 0) return null;
    // Replaying checks the saved actions still fit the rules.
    const m = s.match;
    playHand(m.config, m.hands[m.hands.length - 1]);
    return s;
  } catch {
    return null;
  }
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/**
 * "Contra la máquina": full offline matches (East-only or East + South)
 * against three bots, random walls, everything saved on the device. The
 * optional hints say when a discard wasn't the most efficient one.
 */
export function MatchView({ modeSwitch }: { modeSwitch?: ReactNode }) {
  const [saved, setSaved] = useState<SavedMatch | null>(null);
  const [ready, setReady] = useState(false);
  const [length, setLength] = useState<MatchLength>("east");
  const [level, setLevel] = useState<BotLevel>("normal");
  const [hints, setHints] = useState(false);
  const [showBest, setShowBest] = useState(false);
  /** Skip the score screen between hands. */
  const [skipSummary, setSkipSummary] = useState(false);
  /** The score screen of the hand just finished is on. */
  const [summary, setSummary] = useState(false);
  const [armed, setArmed] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const { t, locale } = useT();

  useEffect(() => {
    // Read after mount: the page is prerendered without localStorage.
    /* eslint-disable react-hooks/set-state-in-effect */
    setSaved(load());
    setHints(localStorage.getItem(`${STORAGE_KEY}:hints`) === "1");
    setShowBest(localStorage.getItem(`${STORAGE_KEY}:best`) === "1");
    setSkipSummary(localStorage.getItem(`${STORAGE_KEY}:skip-summary`) === "1");
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      else localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(`${STORAGE_KEY}:hints`, hints ? "1" : "0");
      localStorage.setItem(`${STORAGE_KEY}:best`, showBest ? "1" : "0");
      localStorage.setItem(`${STORAGE_KEY}:skip-summary`, skipSummary ? "1" : "0");
    } catch {
      // Storage unavailable: the match is just not remembered.
    }
  }, [saved, hints, showBest, skipSummary, ready]);

  const view = useMemo(() => {
    if (!saved) return null;
    const { match } = saved;
    const hand = match.hands[match.hands.length - 1];
    const state = playHand(match.config, hand);
    const d = state.decision;
    const evaluation = d?.kind === "discard" ? evaluateHand(d.hand, { seen: d.seen, called: d.melds.length, exclude: d.forbidden }) : null;
    // What changed since the previous decision, to play the turns back on the table.
    const last = hand.actions[hand.actions.length - 1];
    const prev = last ? playHand(match.config, { ...hand, actions: hand.actions.slice(0, -1) }) : null;
    const enter = tableEnter(tableOf(prev), tableOf(state)!, last);
    return { match, hand, state, evaluation, enter, round: roundOf(match.config, hand) };
  }, [saved]);

  if (!ready) return <p className="text-muted">{t("Cargando…")}</p>;

  // ----- Setup -----
  if (!saved || !view) {
    return (
      <section className="card w-full space-y-4 p-5 short:space-y-2 short:p-3">
        {modeSwitch && <div className="hidden w-60 short:block">{modeSwitch}</div>}
        <div className="flex items-center gap-3">
          <Stamp tone="ok">戦</Stamp>
          <div>
            <h2 className="font-serif text-xl font-bold tracking-wide">{t("対戦 · Partida contra la máquina")}</h2>
            <p className="text-sm text-muted">{t("Tres rivales, muro aleatorio y todas las reglas. Funciona sin conexión: la partida se guarda en este dispositivo.")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="w-20 text-muted">{t("Duración")}</span>
          <Seg
            label={t("Duración")}
            value={length}
            onChange={setLength}
            options={[
              ["east", t("東風戦 · Este")],
              ["hanchan", t("半荘戦 · Este + Sur")],
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="w-20 text-muted">{t("Rivales")}</span>
          <Seg
            label={t("Rivales")}
            value={level}
            onChange={setLevel}
            options={[
              ["easy", t("Fácil")],
              ["normal", t("Normal")],
            ]}
          />
          <span className="text-xs text-muted">
            {level === "easy" ? t("Solo eficiencia y pon de tiles de valor.") : t("Se defienden ante riichi y llaman para tanyao.")}
          </span>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={hints} onChange={(e) => setHints(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          {t("Ayudas: avisarme cuando un descarte no es el más eficiente")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showBest} onChange={(e) => setShowBest(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          {t("Resaltar en dorado el mejor descarte (por eficiencia) antes de cortar")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!skipSummary} onChange={(e) => setSkipSummary(!e.target.checked)} className="size-4 accent-[var(--accent)]" />
          {t("Pantalla de puntuación tras cada mano (puntos y posiciones)")}
        </label>
        <button
          type="button"
          autoFocus
          className="btn btn-primary"
          onClick={() => {
            setHint(null);
            setSaved({ match: newMatch(length, level), results: [], over: false });
          }}
        >
          {t("Empezar partida →")}
        </button>
      </section>
    );
  }

  const { match, hand, state, evaluation, enter, round } = view;
  const label = kyokuName(hand.kyoku);
  const myWind = WIND_JP[seatWindOf(0, round.dealer) - 27];
  const lengthName = match.config.length === "east" ? "東風戦" : "半荘戦";
  const tiles = (list: number[]) => list.map((x) => tileText(t, x));
  const setMatch = (m: Match, results: boolean[] = saved.results, over = false) => setSaved({ match: m, results, over });
  const act = (action: Action, results?: boolean[]) => {
    const hands = [...match.hands.slice(0, -1), { ...hand, actions: [...hand.actions, action] }];
    setMatch({ ...match, hands }, results);
  };
  const quit = (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={() => {
        if (saved.over || confirm(t("¿Abandonar la partida? Se perderá."))) {
          setSaved(null);
          setSummary(false);
          setHint(null);
        }
      }}
    >
      {saved.over ? t("Nueva partida") : t("Abandonar")}
    </button>
  );
  const topBar = (
    <div className="flex w-full flex-wrap items-center gap-2 text-sm short:flex-nowrap short:gap-1.5 short:text-xs">
      {modeSwitch}
      <span className="chip font-serif">
        {label}
        {hand.honba > 0 && ` ${hand.honba}本場`}
      </span>
      <span className="chip">
        {round.dealer === 0
          ? t.rich("Eres {wind} · dealer", { wind: <b className="font-serif text-accent">{myWind}</b> })
          : t.rich("Eres {wind}", { wind: <b className="font-serif text-accent">{myWind}</b> })}
      </span>
      <span className="text-xs text-muted short:hidden">
        {match.config.botLevel === "easy" ? t("{length} · rivales fáciles", { length: lengthName }) : t("{length} · rivales normales", { length: lengthName })}
      </span>
      <label className="ml-auto flex items-center gap-1.5 text-xs" title={t("Resaltar el mejor descarte por eficiencia")}>
        <input type="checkbox" checked={showBest} onChange={(e) => setShowBest(e.target.checked)} className="size-4 accent-[var(--accent)]" />
        {t("Mejor corte")}
      </label>
      <label className="flex items-center gap-1.5 text-xs" title={t("Avisar cuando un descarte no es el más eficiente")}>
        <input type="checkbox" checked={hints} onChange={(e) => setHints(e.target.checked)} className="size-4 accent-[var(--accent)]" />
        {t("Ayudas")}
      </label>
      {quit}
    </div>
  );
  const hintBox = hint && (
    <div className="card w-full space-y-2 p-3">
      <Mascot>
        {hint.correct
          ? t("¡Bien! {tile} era de los mejores cortes ({n} tiles útiles).", { tile: tileText(t, hint.chosen.discard), n: hint.chosen.ukeire.total })
          : hint.chosen.shanten > hint.evaluation.options[0].shanten
            ? t("Ojo: cortar {tile} te hizo retroceder. Lo eficiente era {best}.", { tile: tileText(t, hint.chosen.discard), best: orList(t, tiles(hint.evaluation.bestDiscards)) })
            : t("Con {best} entraban {n} tiles, {diff} más que con {tile}. (A veces cortar por defensa compensa.)", {
                best: orList(t, tiles(hint.evaluation.bestDiscards)),
                n: hint.evaluation.options[0].ukeire.total,
                diff: hint.evaluation.options[0].ukeire.total - hint.chosen.ukeire.total,
                tile: tileText(t, hint.chosen.discard),
              })}
      </Mascot>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">{t("Ver la tabla de ukeire de ese turno")}</summary>
        <div className="mt-2">
          <UkeireTable evaluation={hint.evaluation} chosen={hint.chosen.discard} />
        </div>
      </details>
    </div>
  );

  // ----- Final standings -----
  if (saved.over) {
    const result = handResult(state)!;
    const points = finalPoints(match.config, result);
    const place = placements(points, match.config);
    const order = [0, 1, 2, 3].sort((a, b) => place[a] - place[b]);
    const mine = place[0];
    return (
      <section className="w-full space-y-4">
        {topBar}
        <div className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-4">
            <Stamp tone={mine === 1 ? "ok" : mine === 4 ? "ng" : "warn"}>{["", "一", "二", "三", "四"][mine]}</Stamp>
            <div>
              <p className="font-serif text-2xl font-bold tracking-wide">
                {mine === 1 ? t("¡Primer puesto!") : t("{n}.º puesto", { n: mine })}
                {mine === 1 && <span className="cheer ml-2">🏆</span>}
              </p>
              <p className="text-muted">{t("{length} terminado en {n} manos.", { length: lengthName, n: match.hands.length })}</p>
            </div>
          </div>
          <ol className="space-y-1.5">
            {order.map((seat) => (
              <li key={seat} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${seat === 0 ? "bg-ok-bg" : "bg-surface-2"}`}>
                <span className="w-6 font-serif text-lg font-bold">{place[seat]}</span>
                <span className="flex-1">
                  {SEAT_JP[seat]} · {t(SEAT_NAMES[seat])}
                </span>
                <b className="tabular-nums">{points[seat].toLocaleString(locale)}</b>
              </li>
            ))}
          </ol>
          <Mascot>
            {mine === 1 ? t("¡Enhorabuena! Has ganado la partida 💮") : mine === 4 ? t("Esta vez no salió… ¡la próxima seguro que sí!") : t("¡Buena partida! Otra más y subimos ese puesto.")}
          </Mascot>
          <button type="button" autoFocus className="btn btn-primary" onClick={() => setSaved(null)}>
            {t("Nueva partida →")}
          </button>
        </div>
      </section>
    );
  }

  // ----- End of a hand -----
  if (state.outcome) {
    const o = state.outcome;
    const won = playerWon(o);
    const { title, detail } = outcomeText(o, t);
    const myMelds = state.table.seats[0].melds;
    const advance = () => {
      setHint(null);
      setSummary(false);
      const m = advanceMatch(match);
      if (m) setMatch(m, []);
      else setMatch(match, saved.results, true);
    };
    const next = () => (skipSummary ? advance() : setSummary(true));
    if (summary) {
      return (
        <section className="w-full space-y-4">
          {topBar}
          <HandSummary match={match} state={state} skip={skipSummary} onSkipChange={setSkipSummary} onNext={advance} />
        </section>
      );
    }
    return (
      <section className="w-full space-y-4">
        <div className="side-bar">{topBar}</div>
        <div className="table-rim w-full">
          <div className="felt space-y-3 px-2 py-4 sm:px-4 short:space-y-1 short:py-1">
            {/* Phone held sideways: the result sits right of the board. */}
            <div className="side-note hidden space-y-1.5 short:block">
              <p className="flex items-center gap-2">
                <b className="font-serif text-base! text-white">{title}</b>
                <b className={`ml-auto tabular-nums ${o.payments[0] > 0 ? "text-[#9fe3b8]" : o.payments[0] < 0 ? "text-[#ffb4a8]" : ""}`}>
                  {o.payments[0] > 0 ? "+" : ""}
                  {o.payments[0].toLocaleString(locale)}
                </b>
              </p>
              <p className="text-felt-muted">{detail}</p>
              {o.kind === "win" && (
                <p className="text-felt-muted">
                  {[
                    ...o.score.yaku.map((y) => `${t(y.name)} ${y.han >= 13 ? t("yakuman") : y.han}`),
                    ...(o.score.dora > 0 ? [t("Dora {n}", { n: o.score.dora })] : []),
                    ...(o.score.uraDora > 0 ? [t("Ura {n}", { n: o.score.uraDora })] : []),
                  ].join(" · ")}{" "}
                  → {o.score.yakuman ? limitText(t, o.score) : t("{han} han {fu} fu", { han: o.score.han + o.score.dora + o.score.uraDora, fu: o.score.fu })}
                  {o.score.limit && !o.score.yakuman ? ` (${limitText(t, o.score)})` : ""}
                </p>
              )}
              {hints && saved.results.length > 0 && (
                <p className="text-felt-muted">{t("Descartes eficientes: {n}/{total}", { n: saved.results.filter(Boolean).length, total: saved.results.length })}</p>
              )}
              <button type="button" onClick={next} className="btn btn-primary btn-sm w-full">
                {t("Siguiente →")}
              </button>
            </div>
            {o.kind === "win" && (
              <div className="hand-bar space-y-1 text-center text-sm short:items-center short:justify-center short:text-xs">
                <p className="short:shrink-0">{o.winner === 0 ? t("Tu mano ganadora") : t("Mano ganadora de {seat}", { seat: t(SEAT_NAMES[o.winner]) })}</p>
                <HandTiles closed={o.closed} melds={o.melds} winTile={o.winTile} won={won} />
              </div>
            )}
            {!won && (
              <div className={`space-y-1 text-center text-sm ${o.kind === "win" ? "short:hidden" : "hand-bar short:items-center short:justify-center short:text-xs"}`}>
                <p className="short:shrink-0">{o.kind !== "exhausted" ? t("Tu mano final") : o.tenpai[0] ? t("Tu mano final · tenpai") : t("Tu mano final · noten")}</p>
                <HandTiles closed={o.hands[0]} melds={myMelds} />
              </div>
            )}
            <Table table={state.table} results={hints ? saved.results : []} payments={o.payments} label={label} enter={enter} />
          </div>
        </div>
        <div className="card space-y-3 p-4 short:hidden">
          <div className="flex flex-wrap items-center gap-4">
            <Stamp tone={won ? "ok" : o.kind === "exhausted" ? "warn" : o.from === 0 ? "ng" : "warn"}>
              {won ? "和" : o.kind === "exhausted" ? "流" : o.from === 0 ? "放" : "負"}
            </Stamp>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-serif text-xl font-bold tracking-wide">
                {title}
                {won && <span className="cheer ml-2">🌸</span>}
              </p>
              <p className="text-muted">{detail}</p>
              {o.kind === "win" && <ScoreBreakdown score={o.score} />}
            </div>
            <div className="text-right">
              <p className={`font-serif text-3xl font-extrabold tabular-nums ${o.payments[0] > 0 ? "text-accent" : o.payments[0] < 0 ? "text-muted" : ""}`}>
                {o.payments[0] > 0 ? "+" : ""}
                {o.payments[0].toLocaleString(locale)}
              </p>
              {o.kind === "win" && o.score.limit && <p className="text-sm text-muted">{limitText(t, o.score)}</p>}
            </div>
            <button type="button" onClick={next} autoFocus className="btn btn-primary w-full sm:w-auto">
              {t("Siguiente →")}
            </button>
          </div>
          {hints && saved.results.length > 0 && (
            <Mascot>{t("Descartes más eficientes en esta mano: {n} de {total}.", { n: saved.results.filter(Boolean).length, total: saved.results.length })}</Mascot>
          )}
        </div>
        <div className="hand-bar-spacer" />
      </section>
    );
  }

  const d = state.decision!;
  const header =
    d.kind === "discard" && d.furiten ? (
      <p className="text-center text-sm">
        <span className="tag bg-ng text-white">{t("Furiten: solo puedes ganar por tsumo")}</span>
      </p>
    ) : null;
  const missed =
    d.missedRon.length > 0 ? (
      <p className="rounded-xl bg-ng-bg px-3 py-2 text-sm text-ng">{missedRonText(t, d.missedRon)}</p>
    ) : null;
  const results = hints ? saved.results : [];

  // ----- A call on a rival's discard -----
  if (d.kind === "call") {
    return (
      <section className="w-full space-y-4">
        <div className="side-bar">{topBar}</div>
        <div className="table-rim w-full">
          <div className="felt space-y-3 px-2 py-4 sm:px-4 short:space-y-1 short:py-2">
            <div className="side-note space-y-2 empty:hidden">
              {header}
              {missed}
            </div>
            <Table table={d.table} results={results} label={label} enter={enter} />
            <div className="hand-bar space-y-3">
            <HandTiles closed={d.hand} melds={d.melds} />
            <div className="flex flex-wrap items-center justify-center gap-2 text-sm short:flex-nowrap short:gap-1.5 short:text-xs">
              <span className="flex items-center gap-1">
                {t.rich("{seat} descarta {tile}", { seat: t(SEAT_NAMES[d.from]), tile: <TileDisplay tile={d.tile} size="md" /> })}
              </span>
              {d.options.map((o, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => act({ type: "call", option: o })}
                  className={`btn btn-call ${o.type === "chi" ? "btn-riichi" : o.type === "pon" ? "btn-pon" : "btn-kan"}`}
                >
                  <span className="kanji">{o.type === "chi" ? "チー" : o.type === "pon" ? "ポン" : "カン"}</span>
                  <span className="es flex items-center gap-0.5">
                    {CALL_LABEL(o)}
                    {o.type === "chi" && o.tiles.map((t) => <TileDisplay key={t} tile={t} size="xs" />)}
                  </span>
                </button>
              ))}
              <button type="button" autoFocus onClick={() => act({ type: "call", option: null })} className="btn btn-call btn-pass">
                <span className="kanji">見送り</span>
                <span className="es">{t("Pasar")}</span>
              </button>
            </div>
            </div>
          </div>
        </div>
        {hintBox}
        <div className="hand-bar-spacer" />
      </section>
    );
  }

  // ----- A discard -----
  if (!evaluation) return null;
  const problem = asProblem(d);
  const handTiles = [...problem.hand, problem.draw];
  const discard = (index: number) => {
    const tile = handTiles[index];
    if (d.forbidden.includes(tile)) return;
    if (armed && !d.riichiTiles.includes(tile)) return;
    const option = findOption(evaluation, tile);
    const correct = isSameValue(option, evaluation.options[0]);
    setHint(hints ? { evaluation, chosen: option, correct } : null);
    setArmed(false);
    act({ type: "discard", tile, riichi: armed }, [...saved.results, correct]);
  };
  const riverTiles = d.table.seats[0].river.map((r) => r.tile);
  // While choosing the riichi discard, only tiles that keep tenpai count.
  const pool = armed ? evaluation.options.filter((o) => d.riichiTiles.includes(o.discard)) : evaluation.options;
  const suggested = showBest && pool.length > 0 ? pool.filter((o) => isSameValue(o, pool[0])).map((o) => o.discard) : [];

  return (
    <section className="w-full space-y-4">
      <div className="side-bar">{topBar}</div>
      <div className="table-rim w-full">
        <div className="felt space-y-3 px-2 py-4 sm:px-4 short:space-y-1 short:py-1">
          <div className="side-note space-y-2 empty:hidden">
            {header}
            {missed}
            {d.forbidden.length > 0 && (
              <p className="text-center text-sm text-felt-muted">{t("Kuikae: tras la llamada no puedes descartar {tiles}.", { tiles: norList(t, tiles(d.forbidden)) })}</p>
            )}
            {d.drawn !== null && (
              <WaitsInfo
                hand={problem.hand}
                melds={d.melds}
                river={riverTiles}
                riichi={d.table.seats[0].riichi}
                dora={d.table.doraIndicators}
                seatWind={seatWindOf(0, round.dealer)}
                roundWind={round.roundWind}
              />
            )}
          </div>
          <Table table={d.table} results={results} label={label} enter={enter} />
          <div className="hand-bar space-y-3">
          <div className="flex items-end gap-2 short:min-w-0 short:flex-1">
            <div className="min-w-0 flex-1">
              <HandRow
                hand={problem.hand}
                draw={problem.draw}
                chosenIndex={null}
                bestDiscards={[]}
                onDiscard={discard}
                separateDraw={d.drawn !== null}
                disabledTiles={d.forbidden}
                suggested={suggested}
                animate={{ drawDelay: enter?.total ?? 0 }}
              />
            </div>
            <MeldRow melds={d.melds} size="md" />
          </div>
          {(d.riichiTiles.length > 0 || d.kanOptions.length > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-2 text-sm short:flex-nowrap short:gap-1.5 short:pb-1">
              {d.riichiTiles.length > 0 && (
                <button type="button" onClick={() => setArmed(!armed)} aria-pressed={armed} className={`btn btn-call btn-riichi ${armed ? "on" : ""}`}>
                  <span className="kanji">立直</span>
                  <span className="es">{armed ? t("Elige el descarte") : "Riichi"}</span>
                </button>
              )}
              {d.kanOptions.map((k) => (
                <button key={`${k.kind}${k.tile}`} type="button" onClick={() => act({ type: "kan", kind: k.kind, tile: k.tile })} className="btn btn-call btn-kan">
                  <span className="kanji">カン</span>
                  <span className="es flex items-center gap-1">
                    {k.kind === "ankan" ? t("Cerrado") : t("Añadido")} <TileDisplay tile={k.tile} size="xs" />
                  </span>
                </button>
              ))}
              {armed && (
                <span className="w-full text-center text-felt-muted short:hidden">
                  {t("Descartes que te dejan tenpai: {tiles}. Después robas y descartas solo.", { tiles: commaList(t, tiles(sortTiles(d.riichiTiles))) })}
                </span>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
      {hintBox}
      <p className="text-sm text-muted short:hidden">{t("Pulsa el tile que quieres descartar. Tsumo y ron se declaran solos si tienes yaku.")}</p>
      <div className="hand-bar-spacer" />
    </section>
  );
}
