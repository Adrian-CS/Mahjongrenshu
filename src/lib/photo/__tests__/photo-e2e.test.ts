// End to end on a few sample images: three synthetic photos (scripts/tile-model/hands.py) and a
// phone screenshot of the app. Decode, find the hand, split it and read it with the model the app
// ships. Guards the whole chain against regressions; it says nothing about real photos.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { decodeModel, type ModelManifest } from "../classifier";
import { locate } from "../recognize";
import { handCandidates } from "../split";

const FIXTURES = join(__dirname, "fixtures");
const CODES = ["m", "p", "s", "z"];
const code = (t: number) => `${(t % 9) + 1}${CODES[Math.floor(t / 9)]}`;
const norm = (c: string) => (c[0] === "0" ? "5" + c[1] : c);

const model = decodeModel(
  JSON.parse(readFileSync("public/models/tile-model.json", "utf8")) as ModelManifest,
  readFileSync("public/models/tile-model.bin").buffer as ArrayBuffer,
);
const labels = JSON.parse(readFileSync(join(FIXTURES, "labels.json"), "utf8")) as Record<string, { codes: string[] }>;

describe("photo end to end", () => {
  it.each(Object.keys(labels))("reads %s", async (file) => {
    const { data, info } = await sharp(join(FIXTURES, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const img = { data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height };
    const want = labels[file].codes.map(norm);
    const got = locate(model, img, handCandidates(img), want.length).guesses.map((g) => code(g.tile));
    const right = got.filter((c, i) => c === want[i]).length;
    // Tolerates a tile of drift (float differences between machines), not a broken step.
    expect(right, `want ${want.join(" ")}\ngot  ${got.join(" ")}`).toBeGreaterThanOrEqual(want.length - 1);
  }, 60000);
});
