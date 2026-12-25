// Evaluation on synthetic hand photos (scripts/tile-model/hands.py + torgba.py), skipped by default:
//   PHOTO_EVAL=<dir> vitest run src/lib/photo/__tests__/eval.local.test.ts --silent=false
import { readFileSync, writeFileSync } from "node:fs";
import { describe, it } from "vitest";
import { decodeModel, type ModelManifest } from "../classifier";
import { recognize } from "../recognize";
import { findHand, rectify, type Box } from "../split";

const dir = process.env.PHOTO_EVAL;
const MODEL = process.env.PHOTO_MODEL ?? "public/models/tile-model";
const CODES = ["m", "p", "s", "z"];
const code = (t: number) => `${(t % 9) + 1}${CODES[Math.floor(t / 9)]}`;
const norm = (c: string) => (c[0] === "0" ? "5" + c[1] : c);
const iou = (a: Box, b: Box) => {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (x * y) / (a.w * a.h + b.w * b.h - x * y);
};

describe.skipIf(!dir)("photo eval", () => {
  it("runs", () => {
    const model = decodeModel(JSON.parse(readFileSync(`${MODEL}.json`, "utf8")) as ModelManifest, readFileSync(`${MODEL}.bin`).buffer as ArrayBuffer);
    const labels = JSON.parse(readFileSync(`${dir}/labels.json`, "utf8")) as Record<string, { codes: string[]; box: number[]; size: number[] }>;
    const tbRef: { box: Box | null } = { box: null };
    const tot = { trueBox: 0, autoBox: 0, tiles: 0, perfectTrue: 0, perfectAuto: 0, iou: 0, n: 0 };
    for (const [file, l] of Object.entries(labels)) {
      const data = new Uint8Array(readFileSync(`${dir}/${file}.rgba`));
      const img = { data, width: l.size[0], height: l.size[1] };
      const want = l.codes.map(norm);
      const run = (box: Box) => {
        const r = rectify(img, box, want.length);
        if (process.env.PHOTO_DUMP && (process.env.PHOTO_DUMP_AUTO ? box !== tbRef.box : box === tbRef.box)) {
          // PPM of the straightened row with the cuts drawn in red.
          const { width: w, height: h, data: d } = r.img;
          const px = Buffer.alloc(w * h * 3);
          for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) px[i * 3 + k] = d[i * 4 + k];
          for (const t of r.tiles) for (let y = 0; y < h; y++) for (const x of [Math.round(t.x), Math.min(w - 1, Math.round(t.x + t.w))]) px.set([255, 0, 0], (y * w + x) * 3);
          writeFileSync(`${process.env.PHOTO_DUMP}/${file}.ppm`, Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`), px]));
        }
        return recognize(model, img, box, want.length).map((g) => code(g.tile));
      };
      const tb = { x: l.box[0], y: l.box[1], w: l.box[2], h: l.box[3] };
      tbRef.box = tb;
      const auto = findHand(img);
      if (process.env.PHOTO_DUMP) writeFileSync(`${process.env.PHOTO_DUMP}/${file}.box`, JSON.stringify({ auto, tb })); // AUTOBOX
      const a = run(tb), b = run(auto);
      const ha = want.filter((c, i) => a[i] === c).length, hb = want.filter((c, i) => b[i] === c).length;
      tot.trueBox += ha; tot.autoBox += hb; tot.tiles += want.length; tot.n++;
      tot.perfectTrue += +(ha === want.length); tot.perfectAuto += +(hb === want.length);
      tot.iou += iou(tb, auto);
      console.log(file, `true box ${ha}/14`, `auto box ${hb}/14 (iou ${iou(tb, auto).toFixed(2)})`, ha < 14 ? `want ${want.join(" ")} | got ${a.join(" ")}` : "");
    }
    console.log(`TRUE BOX tiles ${((100 * tot.trueBox) / tot.tiles).toFixed(1)}% perfect ${tot.perfectTrue}/${tot.n} · AUTO BOX tiles ${((100 * tot.autoBox) / tot.tiles).toFixed(1)}% perfect ${tot.perfectAuto}/${tot.n} · mean iou ${(tot.iou / tot.n).toFixed(2)}`);
  }, 600000);
});
