// Evaluation on synthetic hand photos (scripts/tile-model/hands.py + torgba.py), skipped by default:
//   PHOTO_EVAL=<dir> vitest run src/lib/photo/__tests__/eval.local.test.ts --silent=false
// Reports tiles read right with the true outline and with the automatic one, and how well the
// "doubtful" flag covers the wrong tiles.
import { readFileSync } from "node:fs";
import { describe, it } from "vitest";
import { decodeModel, type ModelManifest } from "../classifier";
import { isDoubtful, recognize, type Guess } from "../recognize";
import { findHand, type Quad } from "../split";

const dir = process.env.PHOTO_EVAL;
const MODEL = process.env.PHOTO_MODEL ?? "public/models/tile-model";
const CODES = ["m", "p", "s", "z"];
const code = (t: number) => `${(t % 9) + 1}${CODES[Math.floor(t / 9)]}`;
const norm = (c: string) => (c[0] === "0" ? "5" + c[1] : c);
const bbox = (q: Quad) => {
  const xs = q.map((p) => p.x), ys = q.map((p) => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
};
const iou = (qa: Quad, qb: Quad) => {
  const a = bbox(qa), b = bbox(qb);
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (x * y) / (a.w * a.h + b.w * b.h - x * y);
};

describe.skipIf(!dir)("photo eval", () => {
  it("runs", () => {
    const model = decodeModel(JSON.parse(readFileSync(`${MODEL}.json`, "utf8")) as ModelManifest, readFileSync(`${MODEL}.bin`).buffer as ArrayBuffer);
    const labels = JSON.parse(readFileSync(`${dir}/labels.json`, "utf8")) as Record<string, { codes: string[]; quad?: number[][]; box: number[]; size: number[] }>;
    const tot = { trueQ: 0, autoQ: 0, tiles: 0, perfectTrue: 0, perfectAuto: 0, iou: 0, n: 0 };
    const records: { g: Guess; right: boolean }[] = []; // automatic outline
    for (const [file, l] of Object.entries(labels)) {
      const data = new Uint8Array(readFileSync(`${dir}/${file}.rgba`));
      const img = { data, width: l.size[0], height: l.size[1] };
      const want = l.codes.map(norm);
      const [bx, by, bw, bh] = l.box; // older sets have no outline
      const tq = (l.quad ?? [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]]).map(([x, y]) => ({ x, y })) as Quad;
      const auto = findHand(img);
      const a = recognize(model, img, tq, want.length), b = recognize(model, img, auto, want.length);
      const ha = want.filter((c, i) => code(a[i].tile) === c).length, hb = want.filter((c, i) => code(b[i].tile) === c).length;
      b.forEach((g, i) => records.push({ g, right: code(g.tile) === want[i] }));
      tot.trueQ += ha; tot.autoQ += hb; tot.tiles += want.length; tot.n++;
      tot.perfectTrue += +(ha === want.length); tot.perfectAuto += +(hb === want.length);
      tot.iou += iou(tq, auto);
      const flags = b.map((g) => (isDoubtful(g) ? "?" : "")).join("");
      console.log(file, `true ${ha}/14`, `auto ${hb}/14 (iou ${iou(tq, auto).toFixed(2)}, ${flags.length} flagged)`, hb < 14 ? `want ${want.join(" ")} | got ${b.map((g) => code(g.tile) + (isDoubtful(g) ? "?" : "")).join(" ")}` : "");
    }
    const pct = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`;
    console.log(`TRUE OUTLINE tiles ${pct(tot.trueQ, tot.tiles)} perfect ${tot.perfectTrue}/${tot.n} · AUTO tiles ${pct(tot.autoQ, tot.tiles)} perfect ${tot.perfectAuto}/${tot.n} · mean iou ${(tot.iou / tot.n).toFixed(2)}`);
    const wrong = records.filter((r) => !r.right), right = records.filter((r) => r.right);
    const report = (name: string, f: (g: Guess) => boolean) =>
      console.log(`FLAG ${name}: catches ${pct(wrong.filter((r) => f(r.g)).length, wrong.length)} of ${wrong.length} wrong tiles · flags ${pct(right.filter((r) => f(r.g)).length, right.length)} of right ones`);
    report("isDoubtful", isDoubtful);
    report("confidence<0.6 (old)", (g) => g.confidence < 0.6);
    for (const gap of [0.5, 1, 2, 4]) for (const c of [0.6, 0.9, 0.97]) report(`rival<${gap}|reassigned|conf<${c}`, (g) => g.rivalGap < gap || g.reassigned || g.confidence < c);
    report("unstable only", (g) => g.unstable);
    report("reassigned only", (g) => g.reassigned);
  }, 1200000);
});
