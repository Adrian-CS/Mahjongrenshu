/// <reference lib="webworker" />
// Runs recognition off the main thread so the page stays responsive on slow phones.
import { loadTileModel } from "./classifier";
import { locate } from "./recognize";
import { handCandidates, type Quad } from "./split";

export interface RecognizeRequest {
  id: number;
  data: Uint8ClampedArray;
  width: number;
  height: number;
  /** Outlines to read; the most confidently read one wins. Absent: find the hand first. */
  quads?: Quad[];
  n: number;
}

self.onmessage = async (e: MessageEvent<RecognizeRequest>) => {
  const { id, data, width, height, quads, n } = e.data;
  try {
    const model = await loadTileModel();
    const img = { data, width, height };
    self.postMessage({ id, ok: true, ...locate(model, img, quads ?? handCandidates(img), n) });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err) });
  }
};
