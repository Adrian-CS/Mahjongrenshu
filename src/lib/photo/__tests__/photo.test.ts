import { describe, expect, it } from "vitest";
import { TILE_KINDS } from "@/lib/mahjong";
import { decodeModel } from "../classifier";
import { assign, codeToTile } from "../recognize";
import { findHand, quadPoint, rectify, type Quad, type Rgb } from "../split";

/** A table with a row of `n` light tiles (dark art in the middle), the last set apart, turned by `deg`. */
function row(n: number, deg = 0, tw = 40, th = 54): { img: Rgb; x0: number; pitch: number; gap: number } {
  const W = 900, H = 400, gap = 14, x0 = 120, y0 = 170;
  const data = new Uint8ClampedArray(W * H * 4);
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), cx = W / 2, cy = H / 2;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // Undo the turn to find the pixel in the upright layout.
      const u = cx + (x - cx) * c + (y - cy) * s, v = cy - (x - cx) * s + (y - cy) * c;
      let rgb = [30, 100, 60];
      if (v >= y0 && v < y0 + th) {
        let lx = u - x0;
        if (lx >= (n - 1) * tw) lx -= gap;
        const k = Math.floor(lx / tw), fx = lx - k * tw;
        if (lx >= 0 && k < n && (lx < (n - 1) * tw || (k === n - 1 && u - x0 >= (n - 1) * tw + gap))) {
          rgb = fx < 1.5 ? [120, 120, 110] : [245, 242, 232];
          const fy = v - y0;
          if (fx > tw * 0.3 && fx < tw * 0.7 && fy > th * 0.25 && fy < th * 0.75 && (k + Math.floor(fy / 6)) % 2) rgb = [40, 40, 120];
        }
      }
      data.set([...rgb, 255], (y * W + x) * 4);
    }
  return { img: { data, width: W, height: H }, x0, pitch: tw, gap };
}

describe("photo splitting", () => {
  it("finds a hand and splits it into evenly sized tiles, the drawn one apart", () => {
    const { img } = row(14);
    const q = findHand(img);
    expect(Math.min(q[0].x, q[3].x)).toBeLessThan(125);
    expect(Math.max(q[1].x, q[2].x)).toBeGreaterThan(120 + 14 * 40 + 14 - 5);
    const { tiles } = rectify(img, q, 14);
    expect(tiles).toHaveLength(14);
    const widths = tiles.map((t) => t.w);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(8);
    // The gap sits before the last tile.
    const gaps = tiles.slice(1).map((t, i) => t.x - (tiles[i].x + tiles[i].w));
    expect(gaps.indexOf(Math.max(...gaps))).toBe(12);
  });

  it.each([5, -12, 20])("follows a row turned by %i°", (deg) => {
    const { img } = row(14, deg);
    const q = findHand(img);
    const angle = (Math.atan2(q[1].y - q[0].y, q[1].x - q[0].x) * 180) / Math.PI;
    expect(Math.abs(angle - deg)).toBeLessThan(1);
    const { tiles } = rectify(img, q, 14);
    const widths = tiles.map((t) => t.w);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(8);
  });

  it("maps the unit square onto the outline", () => {
    const q: Quad = [{ x: 10, y: 20 }, { x: 110, y: 30 }, { x: 120, y: 90 }, { x: 0, y: 80 }];
    expect(quadPoint(q, 0, 0)).toEqual({ x: 10, y: 20 });
    const p = quadPoint(q, 1, 1);
    expect(p.x).toBeCloseTo(120);
    expect(p.y).toBeCloseTo(90);
  });
});

describe("photo recognition helpers", () => {
  it("maps codes to tiles, red fives to plain fives", () => {
    expect(codeToTile("1m")).toBe(0);
    expect(codeToTile("0p")).toBe(13);
    expect(codeToTile("7z")).toBe(33);
  });

  it("never assigns more than 4 copies of a tile", () => {
    const probs = Array.from({ length: 6 }, (_, i) => {
      const p = new Float32Array(TILE_KINDS);
      p[4] = 0.9 - i * 0.01; // everyone thinks 5m…
      p[5] = 0.05;
      return p;
    });
    const boxes = probs.map((_, i) => ({ x: i, y: 0, w: 1, h: 1 }));
    const tiles = assign(probs, boxes).map((g) => g.tile);
    expect(tiles.filter((t) => t === 4)).toHaveLength(4);
    expect(tiles.slice(4)).toEqual([5, 5]); // …the least sure ones take their next best
  });

  it("decodes float16 weights", () => {
    const manifest = {
      input: [1, 1] as [number, number],
      mean: 0,
      std: 1,
      classes: ["1m"],
      layers: [{ type: "dense" as const, w: { shape: [1, 2], offset: 0 }, b: { shape: [2], offset: 4 } }],
    };
    const buf = new ArrayBuffer(8);
    const v = new DataView(buf);
    [0x3c00, 0xc000, 0x3800, 0x0000].forEach((h, i) => v.setUint16(i * 2, h, true)); // 1, -2, 0.5, 0
    expect(Array.from(decodeModel(manifest, buf).weights.flatMap((w) => Array.from(w)))).toEqual([1, -2, 0.5, 0]);
  });
});
