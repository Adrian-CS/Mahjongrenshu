/// <reference lib="webworker" />
// Runs recognition off the main thread so the page stays responsive on slow phones.
import { loadTileModel } from "./classifier";
import { recognize } from "./recognize";
import type { Quad } from "./split";

export interface RecognizeRequest {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  quad: Quad;
  n: number;
}

self.onmessage = async (e: MessageEvent<RecognizeRequest>) => {
  const { data, width, height, quad, n } = e.data;
  try {
    const model = await loadTileModel();
    self.postMessage({ ok: true, guesses: recognize(model, { data, width, height }, quad, n) });
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) });
  }
};
