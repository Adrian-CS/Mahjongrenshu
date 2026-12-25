/**
 * Tile classifier for photo input: a small CNN trained on synthetic tiles (scripts/tile-model),
 * run here with a plain forward pass, so it works offline with no ML runtime. Weights are float16
 * in /models/tile-model.bin, described by /models/tile-model.json.
 */

export interface ModelManifest {
  input: [number, number]; // height, width
  mean: number;
  std: number;
  classes: string[]; // "1m"…"9m", "0m" (red five), …, "1z"…"7z"
  layers: Layer[];
}

type Param = { shape: number[]; offset: number };
type Layer = { type: "conv" | "dense"; w: Param; b: Param } | { type: "pool" | "flat" };

export interface TileModel {
  manifest: ModelManifest;
  weights: Float32Array[]; // per conv/dense layer: [w, b, w, b, …]
}

function halfToFloat(h: number): number {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * 2 ** -14 * (f / 1024);
  if (e === 31) return f ? NaN : s * Infinity;
  return s * 2 ** (e - 15) * (1 + f / 1024);
}

export function decodeModel(manifest: ModelManifest, bin: ArrayBuffer): TileModel {
  const view = new DataView(bin);
  const weights: Float32Array[] = [];
  for (const layer of manifest.layers) {
    if (layer.type !== "conv" && layer.type !== "dense") continue;
    for (const p of [layer.w, layer.b]) {
      const n = p.shape.reduce((a, b) => a * b, 1);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = halfToFloat(view.getUint16(p.offset + 2 * i, true));
      weights.push(out);
    }
  }
  return { manifest, weights };
}

let loading: Promise<TileModel> | null = null;

/** Loads (once) the model shipped with the app; cached by the service worker for offline use. */
export function loadTileModel(): Promise<TileModel> {
  loading ??= Promise.all([
    fetch("/models/tile-model.json").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<ModelManifest>;
    }),
    fetch("/models/tile-model.bin").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    }),
  ]).then(([m, b]) => decodeModel(m, b));
  loading.catch(() => (loading = null));
  return loading;
}

/**
 * Class probabilities for one tile image: RGB bytes, `height x width x 3`, at the model's input size.
 */
export function classify(model: TileModel, rgb: Uint8ClampedArray | Uint8Array): Float32Array {
  const { manifest, weights } = model;
  let [h, w] = manifest.input;
  let c = 3;
  let x = new Float32Array(h * w * c);
  for (let i = 0; i < x.length; i++) x[i] = (rgb[i] / 255 - manifest.mean) / manifest.std;
  let wi = 0;
  const denseCount = manifest.layers.filter((l) => l.type === "dense").length;
  let dense = 0;
  for (const layer of manifest.layers) {
    if (layer.type === "conv") {
      const [, , cin, cout] = layer.w.shape; // HWIO, 3x3
      const kw = weights[wi++];
      const bias = weights[wi++];
      const y = new Float32Array(h * w * cout);
      for (let yy = 0; yy < h; yy++) {
        for (let xx = 0; xx < w; xx++) {
          const o = (yy * w + xx) * cout;
          for (let k = 0; k < cout; k++) y[o + k] = bias[k];
          for (let dy = -1; dy <= 1; dy++) {
            const sy = yy + dy;
            if (sy < 0 || sy >= h) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const sx = xx + dx;
              if (sx < 0 || sx >= w) continue;
              const ip = (sy * w + sx) * cin;
              const kp = ((dy + 1) * 3 + (dx + 1)) * cin * cout;
              for (let ci = 0; ci < cin; ci++) {
                const v = x[ip + ci];
                if (v === 0) continue;
                const kr = kp + ci * cout;
                for (let k = 0; k < cout; k++) y[o + k] += v * kw[kr + k];
              }
            }
          }
          for (let k = 0; k < cout; k++) if (y[o + k] < 0) y[o + k] = 0;
        }
      }
      x = y;
      c = cout;
    } else if (layer.type === "pool") {
      const nh = h >> 1, nw = w >> 1;
      const y = new Float32Array(nh * nw * c);
      for (let yy = 0; yy < nh; yy++)
        for (let xx = 0; xx < nw; xx++)
          for (let k = 0; k < c; k++) {
            const a = x[((2 * yy) * w + 2 * xx) * c + k], b = x[((2 * yy) * w + 2 * xx + 1) * c + k];
            const d = x[((2 * yy + 1) * w + 2 * xx) * c + k], e = x[((2 * yy + 1) * w + 2 * xx + 1) * c + k];
            y[(yy * nw + xx) * c + k] = Math.max(a, b, d, e);
          }
      x = y;
      h = nh;
      w = nw;
    } else if (layer.type === "dense") {
      const [nin, nout] = layer.w.shape;
      const kw = weights[wi++];
      const bias = weights[wi++];
      const y = new Float32Array(nout);
      for (let k = 0; k < nout; k++) y[k] = bias[k];
      for (let i = 0; i < nin; i++) {
        const v = x[i];
        if (v === 0) continue;
        const r = i * nout;
        for (let k = 0; k < nout; k++) y[k] += v * kw[r + k];
      }
      dense++;
      if (dense < denseCount) for (let k = 0; k < nout; k++) if (y[k] < 0) y[k] = 0;
      x = y;
    }
    // "flat": NHWC is already row-major, as the training code flattens it.
  }
  // softmax
  let max = -Infinity;
  for (const v of x) max = Math.max(max, v);
  let sum = 0;
  const p = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) sum += p[i] = Math.exp(x[i] - max);
  for (let i = 0; i < p.length; i++) p[i] /= sum;
  return p;
}
