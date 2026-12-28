"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TILE_KINDS, type Tile } from "@/lib/mahjong";
import { useT } from "@/lib/i18n/I18nProvider";
import { msg } from "@/lib/i18n/msg";
import { loadTileModel } from "@/lib/photo/classifier";
import { isDoubtful, locate, type Guess } from "@/lib/photo/recognize";
import type { RecognizeRequest } from "@/lib/photo/worker";
import { cutLines, findHand, handCandidates, rectify, type Pt, type Quad, type Rgb } from "@/lib/photo/split";
import { TileDisplay } from "./TileDisplay";

const MAX_SIDE = 1280;
const ALL_TILES: Tile[] = Array.from({ length: TILE_KINDS }, (_, i) => i);

/**
 * Hand from a photo, all on the device: the hand is found and split with image processing, each
 * tile is read by a small model shipped with the app, and the user fixes whatever it got wrong.
 */
export function PhotoInput({ onDone, onCancel }: { onDone: (tiles: Tile[]) => void; onCancel: () => void }) {
  const { t } = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<{ url: string; rgb: Rgb } | null>(null);
  const [quad, setQuad] = useState<Quad | null>(null);
  const [count, setCount] = useState(14);
  const [guesses, setGuesses] = useState<Guess[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  // Every change (photo, corners, tile count) starts a new job: a reading that comes back for an
  // older one is dropped, so it never shows the result of an outline the user has since moved.
  const job = useRef(0);
  const bump = () => {
    job.current++;
    setBusy(false);
    setLocating(false);
    return job.current;
  };
  // Finding the hand already reads it: reused by "Reconocer" while outline and count are unchanged.
  const located = useRef<{ quad: Quad; n: number; guesses: Guess[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => () => void (img && URL.revokeObjectURL(img.url)), [img]);

  const open = async (file: File) => {
    setError(null);
    setGuesses(null);
    setQuad(null);
    located.current = null;
    bump();
    try {
      // Decode already scaled down where the browser can: a 48 MP photo decoded whole takes ~190 MB.
      const probe = await createImageBitmap(file, { resizeWidth: 64, resizeQuality: "low" }).catch(() => null);
      const aspect = probe ? probe.height / probe.width : 0;
      probe?.close();
      const scaled = aspect
        ? await createImageBitmap(file, aspect > 1 ? { resizeHeight: MAX_SIDE, resizeQuality: "high" } : { resizeWidth: MAX_SIDE, resizeQuality: "high" }).catch(() => null)
        : null;
      const bitmap = scaled ?? (await createImageBitmap(file));
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close();
      const data = ctx.getImageData(0, 0, w, h).data;
      const rgb = { data, width: w, height: h };
      const url = await new Promise<string>((res) => canvas.toBlob((b) => res(URL.createObjectURL(b!)), "image/jpeg", 0.9));
      setImg({ url, rgb });
      setQuad(null);
      const id = bump();
      setLocating(true);
      const n = count;
      try {
        const r = await recognizeOffThread({ id, data: rgb.data as Uint8ClampedArray, width: w, height: h, n });
        if (id !== job.current) return;
        located.current = { quad: r.quad, n, guesses: r.guesses };
        setQuad(r.quad);
      } catch {
        if (id === job.current) setQuad(findHand(rgb)); // no model (offline before first use): outline only
      } finally {
        if (id === job.current) setLocating(false);
      }
    } catch {
      setError(t("No se pudo abrir la imagen."));
    }
  };

  // Where the tiles split, drawn over the photo.
  const cuts = useMemo(() => (img && quad ? cutLines(rectify(img.rgb, quad, count)) : []), [img, quad, count]);

  const read = async () => {
    if (!img || !quad) return;
    setError(null);
    const pre = located.current;
    if (pre && pre.quad === quad && pre.n === count) {
      setGuesses(pre.guesses);
      return;
    }
    const id = bump();
    setBusy(true);
    try {
      const r = await recognizeOffThread({ id, data: img.rgb.data as Uint8ClampedArray, width: img.rgb.width, height: img.rgb.height, quads: [quad], n: count });
      if (id === job.current) setGuesses(r.guesses);
    } catch (e) {
      if (id !== job.current) return;
      setError(
        String(e).includes("timeout")
          ? t("El reconocimiento tarda demasiado en este dispositivo. Prueba con otra foto.")
          : t("No se pudo cargar el reconocedor. Abre la app con conexión una vez para guardarlo."),
      );
    } finally {
      if (id === job.current) setBusy(false);
    }
  };

  // Copies of each tile, the one being corrected left out (a corrected hand never has 5 of a tile).
  const copies = (except: number | null) => {
    const n = new Array(TILE_KINDS).fill(0);
    guesses?.forEach((g, i) => i !== except && n[g.tile]++);
    return n;
  };
  const setTile = (i: number, tile: Tile) => {
    if (copies(i)[tile] >= 4) return;
    setGuesses((g) => g && g.map((x, k) => (k === i ? { ...x, tile, confidence: 1, reassigned: false } : x)));
    setEditing(null);
    setShowAll(false);
  };

  const doubtful = guesses?.filter(isDoubtful).length ?? 0;
  const full: Record<number, boolean> = {};
  if (editing !== null) copies(editing).forEach((n, tile) => n >= 4 && (full[tile] = true));

  return (
    <div className="space-y-3 rounded-xl bg-surface-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{t("Mano desde una foto")}</p>
        <button type="button" onClick={onCancel} className="btn btn-ghost btn-sm">
          {t("Cancelar")}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void open(f);
          e.target.value = "";
        }}
      />
      {!img ? (
        <div className="space-y-2 text-sm">
          <p className="text-muted">
            {t("Haz una foto de frente a tu mano, con todos los tiles en fila y bien iluminados, o elige una captura de pantalla.")}
          </p>
          <p className="text-xs text-muted">{t("Solo se lee la fila de la mano: las combinaciones abiertas (pon, chi, kan) no se reconocen.")}</p>
          <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-primary btn-sm">
            {t("Hacer o elegir foto")}
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">
            {t("Lleva cada esquina a una esquina de la mano (si la foto está en ángulo, sigue la forma de la fila) y comprueba que las líneas separan los tiles.")}
          </p>
          {locating && <p className="text-sm">{t("Buscando la mano…")}</p>}
          {!quad && (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL
            <img src={img.url} alt="" className="block w-full rounded-lg opacity-70" />
          )}
          {quad && (
            <Cropper
              url={img.url}
              rgb={img.rgb}
              quad={quad}
              onQuad={(q) => {
                bump();
                setQuad(q);
                setGuesses(null);
              }}
              cuts={cuts}
            />
          )}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">{t("Tiles en la foto:")}</span>
            <div className="seg" role="group" aria-label={t("Tiles en la foto:")}>
              {[13, 14].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    bump();
                    setCount(n);
                    setGuesses(null);
                  }}
                  aria-pressed={count === n}
                >
                  {n}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-ghost btn-sm">
              {t("Otra foto")}
            </button>
            <button type="button" onClick={read} disabled={busy || locating || !quad} className="btn btn-primary btn-sm">
              {busy ? t("Reconociendo…") : t("Reconocer")}
            </button>
          </div>
        </>
      )}
      {error && <p className="text-sm text-ng">{error}</p>}

      {guesses && (
        <div className="space-y-2">
          <p className="text-sm text-muted">{t("Esto es lo que veo. Toca un tile para corregirlo.")}</p>
          {doubtful > 0 && (
            <p className="text-sm">
              <span className="mr-1 inline-block rounded bg-amber-300/80 px-1 text-xs font-bold text-black">?</span>
              {doubtful === 1
                ? t("1 tile dudoso: revísalo. Los demás también pueden estar mal.")
                : t("{n} tiles dudosos: revísalos. Los demás también pueden estar mal.", { n: doubtful })}
            </p>
          )}
          <div className="flex flex-wrap gap-1">
            {guesses.map((g, i) => (
              <span key={i} className={`relative rounded-md p-0.5 ${editing === i ? "bg-accent/30" : isDoubtful(g) ? "bg-amber-300/70" : ""}`}>
                <TileDisplay tile={g.tile} size="md" onClick={() => (setEditing(editing === i ? null : i), setShowAll(false))} />
                {isDoubtful(g) && (
                  <span className="pointer-events-none absolute -top-1 -right-1 rounded bg-amber-300 px-1 text-[10px] font-bold leading-tight text-black" title={t("Dudoso")}>
                    ?
                  </span>
                )}
              </span>
            ))}
          </div>
          {editing !== null && (
            <div className="space-y-1 rounded-lg bg-surface p-2">
              <p className="text-xs text-muted">{t("¿Cuál es? Opciones probables:")}</p>
              <div className="flex flex-wrap items-center gap-1">
                {guesses[editing].alternatives.map((alt) => (
                  <TileDisplay key={alt} tile={alt} size="md" onClick={() => setTile(editing, alt)} disabled={full[alt]} />
                ))}
                <button type="button" onClick={() => setShowAll((v) => !v)} className="btn btn-ghost btn-sm">
                  {showAll ? t("Menos") : t("Todos los tiles")}
                </button>
              </div>
              {showAll && (
                <div className="flex flex-wrap gap-1">
                  {ALL_TILES.map((tile) => (
                    <TileDisplay key={tile} tile={tile} size="sm" onClick={() => setTile(editing, tile)} disabled={full[tile]} />
                  ))}
                </div>
              )}
              {guesses[editing] && Object.values(full).some(Boolean) && <p className="text-xs text-muted">{t("Los tiles apagados ya tienen 4 copias en la mano.")}</p>}
            </div>
          )}
          <button type="button" onClick={() => onDone(guesses.map((g) => g.tile))} className="btn btn-primary btn-sm">
            {t("Usar esta mano")}
          </button>
        </div>
      )}
    </div>
  );
}

let sharedWorker: Worker | null = null;
const pending = new Map<number, { resolve: (r: Located) => void; reject: (e: Error) => void }>();
const TIMEOUT_MS = 45000;
type Located = { quad: Quad; guesses: Guess[] };

/**
 * Recognition in a worker (the page stays responsive), kept alive between readings so the model loads
 * once (a new request while one runs restarts it); on the main thread where workers fail. Replies are
 * matched to requests by id. Gives up after TIMEOUT_MS.
 */
function recognizeOffThread(req: RecognizeRequest): Promise<Located> {
  const inline = async () => {
    const img = { data: req.data, width: req.width, height: req.height };
    return locate(await loadTileModel(), img, req.quads ?? handCandidates(img), req.n);
  };
  if (typeof Worker === "undefined") return inline();
  // A reading still running is for an outline, count or photo that has changed (each change starts a
  // new request): stop it rather than wait for it. Its caller drops the outcome anyway.
  if (sharedWorker && pending.size) {
    sharedWorker.terminate();
    sharedWorker = null;
    for (const p of pending.values()) p.reject(new Error("superseded"));
    pending.clear();
  }
  let worker: Worker;
  try {
    worker = sharedWorker ??= startWorker();
  } catch {
    return inline();
  }
  return new Promise<Located>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(req.id);
      worker.terminate();
      if (sharedWorker === worker) sharedWorker = null;
      reject(new Error("timeout"));
    }, TIMEOUT_MS);
    pending.set(req.id, {
      resolve: (r) => (clearTimeout(timer), resolve(r)),
      reject: (e) => {
        clearTimeout(timer);
        // The worker itself failed: read on the main thread instead.
        if (e.message === "worker") inline().then(resolve, reject);
        else reject(e);
      },
    });
    worker.postMessage(req);
  });
}

function startWorker(): Worker {
  const w = new Worker(new URL("../lib/photo/worker.ts", import.meta.url));
  w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; quad?: Quad; guesses?: Guess[]; error?: string }>) => {
    const p = pending.get(e.data.id);
    pending.delete(e.data.id);
    if (!p) return;
    if (e.data.ok) p.resolve({ quad: e.data.quad!, guesses: e.data.guesses! });
    else p.reject(new Error(e.data.error));
  };
  w.onerror = () => {
    w.terminate();
    if (sharedWorker === w) sharedWorker = null;
    for (const p of pending.values()) p.reject(new Error("worker"));
    pending.clear();
  };
  return w;
}

const CORNER_NAMES = [
  msg("Esquina superior izquierda"),
  msg("Esquina superior derecha"),
  msg("Esquina inferior derecha"),
  msg("Esquina inferior izquierda"),
];

/**
 * The photo with the hand outline. Each of its four corners can be dragged (or moved with the arrow
 * keys once focused), so a photo taken at an angle can be outlined exactly; dragging inside moves the
 * whole outline. Shows where the tiles split.
 */
function Cropper({ url, rgb, quad, onQuad, cuts }: { url: string; rgb: Rgb; quad: Quad; onQuad: (q: Quad) => void; cuts: [Pt, Pt][] }) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ corner: number; x: number; y: number; quad: Quad } | null>(null); // corner -1: whole outline
  // The outline follows the finger here; the parent (and the split lines) update on release.
  const [live, setLive] = useState<Quad | null>(null);
  const shown = live ?? quad;
  const clamp = (p: Pt): Pt => ({ x: Math.min(rgb.width, Math.max(0, p.x)), y: Math.min(rgb.height, Math.max(0, p.y)) });
  const moved = (q: Quad, corner: number, dx: number, dy: number) =>
    q.map((p, i) => (corner < 0 || i === corner ? clamp({ x: p.x + dx, y: p.y + dy }) : p)) as Quad;

  const start = (corner: number, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { corner, x: e.clientX, y: e.clientY, quad };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    const k = rgb.width / el.getBoundingClientRect().width;
    setLive(moved(d.quad, d.corner, (e.clientX - d.x) * k, (e.clientY - d.y) * k));
  };
  const end = () => {
    drag.current = null;
    if (live) onQuad(live);
    setLive(null);
  };
  const key = (corner: number, e: React.KeyboardEvent) => {
    const step = (e.shiftKey ? 20 : 4) * (rgb.width / 640);
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!dir) return;
    e.preventDefault();
    onQuad(moved(quad, corner, dir[0] * step, dir[1] * step));
  };
  const pts = (q: Quad) => q.map((p) => `${p.x},${p.y}`).join(" ");
  const pct = (v: number, of: number) => `${(100 * v) / of}%`;

  return (
    <div ref={ref} className="relative w-full touch-none select-none overflow-hidden rounded-lg" onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img src={url} alt="" className="block w-full" draggable={false} />
      <svg viewBox={`0 0 ${rgb.width} ${rgb.height}`} className="absolute inset-0 size-full" aria-hidden>
        <path
          d={`M0 0H${rgb.width}V${rgb.height}H0Z M${pts(shown).replace(/ /g, " L")}Z`}
          fillRule="evenodd"
          fill="rgba(0,0,0,0.35)"
        />
        <polygon
          points={pts(shown)}
          fill="var(--accent)"
          fillOpacity={0.1}
          stroke="var(--accent)"
          strokeWidth={rgb.width / 300}
          className="cursor-move"
          onPointerDown={(e) => start(-1, e)}
        />
        {!live &&
          cuts.map(([a, b], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="white" strokeOpacity={0.9} strokeWidth={rgb.width / 640} />)}
      </svg>
      {shown.map((p, c) => (
        <button
          key={c}
          type="button"
          aria-label={`${t(CORNER_NAMES[c])} (${t("flechas para mover")})`}
          className="absolute size-7 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-2 border-white bg-[var(--accent)] shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          style={{ left: pct(p.x, rgb.width), top: pct(p.y, rgb.height) }}
          onPointerDown={(e) => start(c, e)}
          onKeyDown={(e) => key(c, e)}
        />
      ))}
    </div>
  );
}
