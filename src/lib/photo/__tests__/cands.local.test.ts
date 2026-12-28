// Per-candidate features for choosing among outlines, to try selection rules offline (skipped by
// default): PHOTO_EVAL=<dir> OUT=<json> vitest run src/lib/photo/__tests__/cands.local.test.ts
import { readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { decodeModel, type ModelManifest } from "../classifier";
import { readOutline } from "../recognize";
import { handCandidates, outlineFit } from "../split";
const CODES = ["m", "p", "s", "z"];
const code = (t: number) => `${(t % 9) + 1}${CODES[Math.floor(t / 9)]}`;
const norm = (c: string) => (c[0] === "0" ? "5" + c[1] : c);
it.skipIf(!process.env.PHOTO_EVAL)("cands", () => {
  const dir = process.env.PHOTO_EVAL!;
  const model = decodeModel(JSON.parse(readFileSync("public/models/tile-model.json", "utf8")) as ModelManifest, readFileSync("public/models/tile-model.bin").buffer as ArrayBuffer);
  const labels = JSON.parse(readFileSync(`${dir}/labels.json`, "utf8")) as Record<string, { codes: string[]; size: number[] }>;
  const out: unknown[] = [];
  for (const [file, l] of Object.entries(labels)) {
    const img = { data: new Uint8ClampedArray(readFileSync(`${dir}/${file}.rgba`)), width: l.size[0], height: l.size[1] };
    const want = l.codes.map(norm);
    const cands = handCandidates(img).map((q, k) => {
      const r = readOutline(model, img, q, want.length);
      return { k, score: r.score, aspect: r.aspect, ...outlineFit(img, q), right: want.filter((c, i) => code(r.guesses[i].tile) === c).length };
    });
    out.push({ file, cands });
  }
  writeFileSync(process.env.OUT!, JSON.stringify(out));
}, 3600000);
