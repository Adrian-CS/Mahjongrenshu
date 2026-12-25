"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TILE_KINDS, type Tile } from "@/lib/mahjong";
import { useT } from "@/lib/i18n/I18nProvider";
import { loadTileModel } from "@/lib/photo/classifier";
import { recognize, type Guess } from "@/lib/photo/recognize";
import type { RecognizeRequest } from "@/lib/photo/worker";
import { findHand, rectify, type Box, type Rgb } from "@/lib/photo/split";
import { TileDisplay } from "./TileDisplay";

const MAX_SIDE = 1280;
const ALL_TILES: Tile[] = Array.from({ length: TILE_KINDS }, (_, i) => i);

type Corner = "nw" | "ne" | "sw" | "se" | "move";

/**
 * Hand from a photo, all on the device: the hand is found and split with image processing, each
 * tile is read by a small model shipped with the app, and the user fixes whatever it got wrong.
 */
export function PhotoInput({ onDone, onCancel }: { onDone: (tiles: Tile[]) => void; onCancel: () => void }) {
  const { t } = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<{ url: string; rgb: Rgb } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [count, setCount] = useState(14);
  const [guesses, setGuesses] = useState<Guess[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => () => void (img && URL.revokeObjectURL(img.url)), [img]);

  const open = async (file: File) => {
    setError(null);
    setGuesses(null);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const rgb = { data, width: w, height: h };
      const url = await new Promise<string>((res) => canvas.toBlob((b) => res(URL.createObjectURL(b!)), "image/jpeg", 0.9));
      setImg({ url, rgb });
      setBox(findHand(rgb));
    } catch {
      setError(t("No se pudo abrir la imagen."));
    }
  };

  // Where the tiles split, in box coordinates (the straightened row has the box's width).
  const cuts = useMemo(() => (img && box ? rectify(img.rgb, box, count).tiles.map((b) => ({ ...b, x: b.x + box.x })) : []), [img, box, count]);

  const read = async () => {
    if (!img || !box) return;
    setBusy(true);
    setError(null);
    try {
      setGuesses(await recognizeOffThread({ data: img.rgb.data as Uint8ClampedArray, width: img.rgb.width, height: img.rgb.height, box, n: count }));
    } catch {
      setError(t("No se pudo cargar el reconocedor. Abre la app con conexión una vez para guardarlo."));
    } finally {
      setBusy(false);
    }
  };

  const setTile = (i: number, tile: Tile) => {
    setGuesses((g) => g && g.map((x, k) => (k === i ? { ...x, tile, confidence: 1 } : x)));
    setEditing(null);
    setShowAll(false);
  };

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
          <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-primary btn-sm">
            {t("Hacer o elegir foto")}
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">{t("Ajusta el recuadro a la mano (arrastra las esquinas) y comprueba que las líneas separan los tiles.")}</p>
          {box && <Cropper url={img.url} rgb={img.rgb} box={box} onBox={(b) => (setBox(b), setGuesses(null))} cuts={cuts} />}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">{t("Tiles en la foto:")}</span>
            <div className="seg" role="group" aria-label={t("Tiles en la foto:")}>
              {[13, 14].map((n) => (
                <button key={n} type="button" onClick={() => (setCount(n), setGuesses(null))} aria-pressed={count === n}>
                  {n}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-ghost btn-sm">
              {t("Otra foto")}
            </button>
            <button type="button" onClick={read} disabled={busy} className="btn btn-primary btn-sm">
              {busy ? t("Reconociendo…") : t("Reconocer")}
            </button>
          </div>
        </>
      )}
      {error && <p className="text-sm text-ng">{error}</p>}

      {guesses && (
        <div className="space-y-2">
          <p className="text-sm text-muted">{t("Esto es lo que veo. Toca un tile para corregirlo; los dudosos van marcados.")}</p>
          <div className="flex flex-wrap gap-1">
            {guesses.map((g, i) => (
              <span key={i} className={`rounded-md p-0.5 ${editing === i ? "bg-accent/30" : g.confidence < 0.6 ? "bg-amber-300/70" : ""}`}>
                <TileDisplay tile={g.tile} size="md" onClick={() => (setEditing(editing === i ? null : i), setShowAll(false))} />
              </span>
            ))}
          </div>
          {editing !== null && (
            <div className="space-y-1 rounded-lg bg-surface p-2">
              <p className="text-xs text-muted">{t("¿Cuál es? Opciones probables:")}</p>
              <div className="flex flex-wrap items-center gap-1">
                {guesses[editing].alternatives.map((alt) => (
                  <TileDisplay key={alt} tile={alt} size="md" onClick={() => setTile(editing, alt)} />
                ))}
                <button type="button" onClick={() => setShowAll((v) => !v)} className="btn btn-ghost btn-sm">
                  {showAll ? t("Menos") : t("Todos los tiles")}
                </button>
              </div>
              {showAll && (
                <div className="flex flex-wrap gap-1">
                  {ALL_TILES.map((tile) => (
                    <TileDisplay key={tile} tile={tile} size="sm" onClick={() => setTile(editing, tile)} />
                  ))}
                </div>
              )}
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

/** Recognition in a worker (the page stays responsive); on the main thread where workers fail. */
function recognizeOffThread(req: RecognizeRequest): Promise<Guess[]> {
  const inline = async () => recognize(await loadTileModel(), req, req.box, req.n);
  if (typeof Worker === "undefined") return inline();
  return new Promise<Guess[]>((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("../lib/photo/worker.ts", import.meta.url));
    } catch {
      return inline().then(resolve, reject);
    }
    worker.onmessage = (e: MessageEvent<{ ok: boolean; guesses?: Guess[]; error?: string }>) => {
      worker.terminate();
      if (e.data.ok) resolve(e.data.guesses!);
      else reject(new Error(e.data.error));
    };
    worker.onerror = () => {
      worker.terminate();
      inline().then(resolve, reject);
    };
    worker.postMessage(req);
  });
}

/** The photo with the hand box: corners and the box itself can be dragged. Shows where tiles split. */
function Cropper({ url, rgb, box, onBox, cuts }: { url: string; rgb: Rgb; box: Box; onBox: (b: Box) => void; cuts: Box[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ corner: Corner; x: number; y: number; box: Box } | null>(null);
  // The box follows the finger here; the parent (and the split lines) update on release.
  const [live, setLive] = useState<Box | null>(null);
  const shown = live ?? box;
  const pct = (v: number, of: number) => `${(100 * v) / of}%`;

  const start = (corner: Corner, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { corner, x: e.clientX, y: e.clientY, box };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    const k = rgb.width / el.getBoundingClientRect().width;
    const dx = (e.clientX - d.x) * k, dy = (e.clientY - d.y) * k;
    let { x, y, w, h } = d.box;
    if (d.corner === "move") {
      x += dx;
      y += dy;
    }
    if (d.corner === "nw" || d.corner === "sw") {
      x += dx;
      w -= dx;
    }
    if (d.corner === "ne" || d.corner === "se") w += dx;
    if (d.corner === "nw" || d.corner === "ne") {
      y += dy;
      h -= dy;
    }
    if (d.corner === "sw" || d.corner === "se") h += dy;
    w = Math.max(20, w);
    h = Math.max(12, h);
    x = Math.min(Math.max(0, x), rgb.width - w);
    y = Math.min(Math.max(0, y), rgb.height - h);
    setLive({ x, y, w: Math.min(w, rgb.width), h: Math.min(h, rgb.height) });
  };
  const end = () => {
    drag.current = null;
    if (live) onBox(live);
    setLive(null);
  };
  const handle = "absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[var(--accent)] shadow touch-none";

  return (
    <div ref={ref} className="relative w-full touch-none select-none overflow-hidden rounded-lg" onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img src={url} alt="" className="block w-full" draggable={false} />
      <div
        className="absolute cursor-move border-2 border-[var(--accent)] bg-[var(--accent)]/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"
        style={{ left: pct(shown.x, rgb.width), top: pct(shown.y, rgb.height), width: pct(shown.w, rgb.width), height: pct(shown.h, rgb.height) }}
        onPointerDown={(e) => start("move", e)}
      >
        {!live && cuts.slice(1).map((c, i) => (
          <span key={i} className="absolute inset-y-0 w-px bg-white/90" style={{ left: pct(c.x - box.x, box.w) }} />
        ))}
      </div>
      {(["nw", "ne", "sw", "se"] as const).map((c) => (
        <span
          key={c}
          className={handle}
          style={{ left: pct(shown.x + (c.endsWith("e") ? shown.w : 0), rgb.width), top: pct(shown.y + (c.startsWith("s") ? shown.h : 0), rgb.height) }}
          onPointerDown={(e) => start(c, e)}
        />
      ))}
    </div>
  );
}
