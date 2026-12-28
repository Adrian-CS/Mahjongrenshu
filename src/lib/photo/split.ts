/**
 * Finding a hand in a photo and splitting it into tiles, with plain image processing.
 *
 * - The hand is the band with the most texture (tile art and tile outlines are full of edges; tables
 *   are smooth), so it works on any table colour, found at the photo's dominant angle (up to ±25°).
 * - It is outlined by four corners the user can move, and the outline is warped to an upright
 *   rectangle, so a photo taken at an angle (perspective) straightens too.
 * - Columns that differ from the table are tiles; a wide run of table columns separates the drawn
 *   tile. Cuts between tiles go to the darkest seams near an even spacing.
 */

export interface Rgb {
  data: Uint8ClampedArray | Uint8Array; // RGBA, row-major
  width: number;
  height: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The hand straightened: an upright image of the row, and where its tiles are in it. */
export interface Rectified {
  img: Rgb;
  quad: Quad; // the outline it was taken from
  tiles: Box[]; // in `img` coordinates
  /** Other plausible splits, best first (tiles is the first); the classifier can pick among them. */
  candidates: Box[][];
}

function gray(img: Rgb): Float32Array {
  const { data, width, height } = img;
  const g = new Float32Array(width * height);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  return g;
}

/** |dx| and |dy| (central differences). */
function gradients(g: Float32Array, w: number, h: number) {
  const dx = new Float32Array(w * h), dy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      dx[i] = Math.abs(g[i + 1] - g[i - 1]);
      dy[i] = Math.abs(g[i + w] - g[i - w]);
    }
  return { dx, dy };
}

function percentile(values: ArrayLike<number>, q: number): number {
  const a = Float32Array.from(values).sort();
  return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : 0;
}

function smooth(p: Float32Array, r: number): Float32Array {
  return p.map((_, i) => {
    let s = 0, c = 0;
    for (let k = Math.max(0, i - r); k <= Math.min(p.length - 1, i + r); k++) {
      s += p[k];
      c++;
    }
    return s / c;
  });
}

/** Strongest run of indices where `p >= level` (summed), bridging dips shorter than `bridge`. */
function bestRun(p: Float32Array, level: number, bridge: number): [number, number] {
  let best: [number, number] = [0, p.length - 1], bestScore = -1;
  let start = -1, last = -1, score = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] < level) continue;
    if (start < 0 || i - last > bridge) {
      start = i;
      score = 0;
    }
    last = i;
    score += p[i];
    if (score > bestScore) {
      bestScore = score;
      best = [start, i];
    }
  }
  return best;
}

/** A corner of the hand outline, in image pixels. */
export interface Pt {
  x: number;
  y: number;
}
/** The hand outline: top-left, top-right, bottom-right, bottom-left. Any four-sided shape (perspective). */
export type Quad = [Pt, Pt, Pt, Pt];

/**
 * The likeliest hand, as a tilted outline. The whole photo's dominant angle is found first (tile tops
 * and bottoms are long aligned edges), the photo turned upright, the band of rows with most texture
 * found there, the angle refined on that band, and the result turned back.
 * Only a starting point: the user drags the corners before recognition.
 */
export function findHand(img: Rgb): Quad {
  return handCandidates(img)[0];
}

/**
 * Likely outlines of the hand, the likeliest first (the classifier picks among them: see
 * `locate` in recognize.ts). The whole photo's dominant angle is found first (tile tops and bottoms
 * are long aligned edges) and the photo turned upright. There, the row of tile faces gives a
 * four-sided outline (perspective included): as fitted, widened to take in raised tiles, and
 * lengthened over tile texture at its ends;
 * the band of rows with most texture, turned by its own angle, is the fallback for photos where tile
 * faces do not stand out from the table.
 */
export function handCandidates(img: Rgb): Quad[] {
  const small = shrink(img, 640);
  const k = img.width / small.width;
  const a0 = rowAngle(small, { x: 0, y: 0, w: small.width, h: small.height }, 25);
  const turned = turn(small, a0);
  const cx = small.width / 2, cy = small.height / 2;
  // `turned` sampled the photo turned by a0: map its points back.
  const back = (q: Quad) =>
    q.map((p) => {
      const [ux, uy] = rot(p.x - cx, p.y - cy, a0);
      return { x: Math.min(img.width, Math.max(0, (ux + cx) * k)), y: Math.min(img.height, Math.max(0, (uy + cy) * k)) };
    }) as Quad;
  const box = findBox(turned);
  const da = rowAngle(turned, box, 4);
  // Box corners, turned by the refinement around the box centre.
  const bcx = box.x + box.w / 2, bcy = box.y + box.h / 2;
  const corners: [number, number][] = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]];
  const band = corners.map(([x, y]) => {
    const [rx, ry] = rot(x - bcx, y - bcy, da);
    return { x: rx + bcx, y: ry + bcy };
  }) as Quad;
  const row = bestTileRow(turned, box);
  const edges = edgeRow(turned, box);
  const out = [...(row ? [row.envelope, row.quad, extendRow(turned, row.envelope)] : []), ...(edges ? [edges] : []), band];
  // Drop near duplicates.
  const same = (p: Quad, q: Quad) => p.every((c, i) => dist(c, q[i]) < 3);
  return out.filter((q, i) => !out.slice(0, i).some((p) => same(p, q))).map(back);
}

/** Threshold between the two main brightness groups of `values` (Otsu). */
function otsu(values: Float32Array): number {
  const hist = new Float64Array(256);
  for (const v of values) hist[Math.min(255, Math.max(0, Math.round(v)))]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let wB = 0, sB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB || wB === values.length) continue;
    sB += i * hist[i];
    const mB = sB / wB, mF = (sum - sB) / (values.length - wB);
    const between = wB * (values.length - wB) * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      t = i;
    }
  }
  return t;
}

interface Blob {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  area: number;
  pixels: number[];
}

/**
 * The hand as a row of tile faces: tile bodies are light and their tops line up, so the light
 * regions (above an Otsu threshold) of about the same height side by side are the hand, whether
 * tiles touch (one long region) or not (one per tile). Their top, bottom, left and right edges give
 * four lines, so a row seen at an angle gets a four-sided outline. Null when no such row stands
 * out (a white table, say): then the texture band is used instead.
 */
function bestTileRow(img: Rgb, box: Box): TileRow | null {
  // Light tiles first; dark ones (the black sets) only when no light row shows: on light tiles the
  // dark art lines up as a row of small pieces, and a dark felt board is one big dark region.
  // Only a row inside the textured band counts.
  const inBand = (r: TileRow | null) => {
    if (!r) return null;
    const mid = (r.quad[0].y + r.quad[3].y + r.quad[1].y + r.quad[2].y) / 4;
    return mid > box.y && mid < box.y + box.h ? r : null;
  };
  return inBand(findTileRow(img, false)) ?? inBand(findTileRow(img, true));
}

/**
 * Lengthens the row sideways over tile-like texture between its top and bottom lines: a tile set
 * apart (the drawn one), or one whose body did not pass the brightness test, still belongs to it.
 */
function extendRow(img: Rgb, q: Quad): Quad {
  const { width: W, height: H } = img;
  const { dx, dy } = gradients(blur3(gray(img), W, H), W, H);
  const h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
  const density = (x: number) => {
    const u = (x - (q[0].x + q[3].x) / 2) / Math.max(1, (q[1].x + q[2].x) / 2 - (q[0].x + q[3].x) / 2);
    const top = q[0].y + (q[1].y - q[0].y) * u, bottom = q[3].y + (q[2].y - q[3].y) * u;
    const y0 = Math.max(0, Math.round(top + (bottom - top) * 0.15)), y1 = Math.min(H - 1, Math.round(bottom - (bottom - top) * 0.15));
    let n = 0;
    for (let y = y0; y <= y1; y++) if (dx[y * W + x] + dy[y * W + x] > 40) n++;
    return n / Math.max(1, y1 - y0 + 1);
  };
  const xl = Math.round((q[0].x + q[3].x) / 2), xr = Math.round((q[1].x + q[2].x) / 2);
  const inside: number[] = [];
  for (let x = Math.max(0, xl); x <= Math.min(W - 1, xr); x++) inside.push(density(x));
  const level = percentile(inside, 0.5) * 0.35;
  const bridge = Math.round(h * 0.6);
  const reach = (from: number, step: number) => {
    let last = from;
    for (let x = from + step, gap = 0; x >= 0 && x < W && gap <= bridge; x += step) {
      if (density(x) >= level) {
        last = x;
        gap = 0;
      } else gap++;
    }
    return last;
  };
  const dl = reach(xl, -1) - xl, dr = reach(xr, 1) - xr;
  // Move each side along the top and bottom lines.
  const along = (a: Pt, b: Pt, d: number): Pt => {
    const len = Math.max(1, b.x - a.x);
    return { x: a.x + d, y: a.y + ((b.y - a.y) * d) / len };
  };
  return [along(q[0], q[1], dl), along(q[0], q[1], q[1].x - q[0].x + dr), along(q[3], q[2], q[2].x - q[3].x + dr), along(q[3], q[2], dl)] as Quad;
}

/**
 * The row outlined from edges rather than brightness, for tiles about as light as the table or a
 * row at an angle: within the texture box, the columns with texture (bridging small gaps such as
 * the drawn tile's) give the ends, and lines fitted to each column's first and last edge give the
 * top and bottom, so a trapezoid seen at an angle stays one.
 */
function edgeRow(img: Rgb, box: Box): Quad | null {
  const { width: W, height: H } = img;
  const { dx, dy } = gradients(blur3(gray(img), W, H), W, H);
  const y0 = Math.max(1, Math.round(box.y - box.h * 0.15)), y1 = Math.min(H - 2, Math.round(box.y + box.h * 1.15));
  const x0 = Math.max(1, Math.round(box.x - box.w * 0.1)), x1 = Math.min(W - 2, Math.round(box.x + box.w * 1.1));
  const tops: [number, number][] = [], bottoms: [number, number][] = [];
  const dens = new Float32Array(x1 - x0 + 1), top = new Int32Array(x1 - x0 + 1), bottom = new Int32Array(x1 - x0 + 1);
  for (let x = x0; x <= x1; x++) {
    let n = 0, first = -1, last = -1;
    for (let y = y0; y <= y1; y++)
      if (dx[y * W + x] + dy[y * W + x] > EDGE_ROW) {
        n++;
        if (first < 0) first = y;
        last = y;
      }
    dens[x - x0] = n / (y1 - y0 + 1);
    top[x - x0] = first;
    bottom[x - x0] = last + 1;
  }
  const inBox = Array.from(dens.slice(Math.max(0, box.x - x0), box.x + box.w - x0));
  const level = percentile(inBox, 0.5) * 0.35;
  if (!(level > 0)) return null;
  // Longest run of textured columns, bridging gaps up to about half a tile.
  const bridge = Math.round(box.h * 0.6);
  let best: [number, number] | null = null;
  for (let i = 0; i < dens.length; ) {
    if (dens[i] < level) {
      i++;
      continue;
    }
    let j = i, last = i;
    for (let gap = 0; j < dens.length && gap <= bridge; j++) {
      if (dens[j] >= level) {
        last = j;
        gap = 0;
      } else gap++;
    }
    if (!best || last - i > best[1] - best[0]) best = [i, last];
    i = last + 1;
  }
  if (!best) return null;
  for (let i = best[0]; i <= best[1]; i++)
    if (dens[i] >= level) {
      tops.push([i + x0, top[i]]);
      bottoms.push([i + x0, bottom[i]]);
    }
  const t = fitLine(tops), b = fitLine(bottoms);
  if (!t || !b) return null;
  const xl = best[0] + x0, xr = best[1] + x0 + 1;
  const q = [
    { x: xl, y: t[0] * xl + t[1] },
    { x: xr, y: t[0] * xr + t[1] },
    { x: xr, y: b[0] * xr + b[1] },
    { x: xl, y: b[0] * xl + b[1] },
  ] as Quad;
  const h = (q[3].y - q[0].y + q[2].y - q[1].y) / 2;
  return h > 4 && q[3].y > q[0].y && q[2].y > q[1].y && xr - xl > h * 2 ? q : null;
}
const EDGE_ROW = 24;

const MAX_ROW = 15;

interface TileRow {
  quad: Quad;
  envelope: Quad;
  score: number;
}

function findTileRow(img: Rgb, dark: boolean): TileRow | null {
  const { width: W, height: H, data } = img;
  const lum = new Float32Array(W * H);
  const sat = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    sat[i] = Math.max(r, g, b) - Math.min(r, g, b);
  }
  const t = otsu(lum);
  const mask = new Uint8Array(W * H);
  if (dark) for (let i = 0; i < W * H; i++) mask[i] = lum[i] < t && lum[i] < 110 ? 1 : 0;
  else for (let i = 0; i < W * H; i++) mask[i] = lum[i] > Math.max(t, 110) && sat[i] < 70 ? 1 : 0;
  // Connected light regions (4-neighbours).
  const label = new Int32Array(W * H).fill(-1);
  const blobs: Blob[] = [];
  const stack: number[] = [];
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || label[s] >= 0) continue;
    const blob: Blob = { x0: W, x1: 0, y0: H, y1: 0, area: 0, pixels: [] };
    label[s] = blobs.length;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W, y = (i - x) / W;
      blob.area++;
      blob.pixels.push(i);
      if (x < blob.x0) blob.x0 = x;
      if (x > blob.x1) blob.x1 = x;
      if (y < blob.y0) blob.y0 = y;
      if (y > blob.y1) blob.y1 = y;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1])
        if (j >= 0 && mask[j] && label[j] < 0) {
          label[j] = blobs.length;
          stack.push(j);
        }
    }
    blobs.push(blob);
  }
  const hOf = (b: Blob) => b.y1 - b.y0 + 1, wOf = (b: Blob) => b.x1 - b.x0 + 1;
  // Tile-like: not tiny, at least about one tile wide, mostly filled, not the whole picture.
  const cand = blobs.filter((b) => {
    const h = hOf(b), w = wOf(b);
    return h >= 8 && h < H * 0.6 && w >= h * 0.45 && w <= h * MAX_ROW && b.area >= 0.45 * w * h;
  });
  // Rows: blobs of similar height whose middles line up. Score: row length in tile heights.
  let best: { blobs: Blob[]; score: number } | null = null;
  for (const seed of cand) {
    const h = hOf(seed), mid = (seed.y0 + seed.y1) / 2;
    const row = cand.filter((b) => Math.abs(hOf(b) - h) < h * 0.25 && Math.abs((b.y0 + b.y1) / 2 - mid) < h * 0.3);
    const score = row.reduce((acc, b) => acc + wOf(b), 0) / h;
    // Separate pieces must each be about one tile (3:4); wide flat pieces are shadows or tile edges.
    const ratios = row.map((b) => wOf(b) / hOf(b)).sort((a, b) => a - b);
    if (row.length >= 3 && ratios[Math.floor(ratios.length / 2)] > 1.3) continue;
    if (score > MAX_ROW) continue;
    if (!best || score > best.score) best = { blobs: row, score };
  }
  // A hand is 4 to ~15 tile heights long (14 tiles at about 3:4, the drawn one apart): longer thin
  // strips are shadows or edges.
  if (!best || best.score < 4) return null;
  const row = best.blobs.sort((a, b) => a.x0 - b.x0);
  // Edge samples: per column the top and bottom of the row, per line its left and right end.
  const tops: [number, number][] = [], bottoms: [number, number][] = [], lefts: [number, number][] = [], rights: [number, number][] = [];
  const colTop = new Map<number, number>(), colBot = new Map<number, number>();
  for (const b of row)
    for (const i of b.pixels) {
      const x = i % W, y = (i - x) / W;
      if (!colTop.has(x) || y < colTop.get(x)!) colTop.set(x, y);
      if (!colBot.has(x) || y > colBot.get(x)!) colBot.set(x, y + 1);
    }
  for (const [x, y] of colTop) tops.push([x, y]);
  for (const [x, y] of colBot) bottoms.push([x, y]);
  const first = row[0], last = row[row.length - 1];
  const ends = (b: Blob, left: boolean) => {
    const line = new Map<number, number>();
    for (const i of b.pixels) {
      const x = i % W, y = (i - x) / W;
      if (!line.has(y) || (left ? x < line.get(y)! : x > line.get(y)!)) line.set(y, left ? x : x + 1);
    }
    return [...line].map(([y, x]) => [y, x] as [number, number]);
  };
  lefts.push(...ends(first, true));
  rights.push(...ends(last, false));
  const top = fitLine(tops), bottom = fitLine(bottoms), left = fitLine(lefts), right = fitLine(rights);
  if (!top || !bottom || !left || !right) return null;
  // Corners: where the horizontal lines (y = a x + b) meet the vertical ones (x = c y + d).
  const meet = (hl: [number, number], vl: [number, number]): Pt => {
    const [a, b] = hl, [c, d] = vl;
    const y = (a * d + b) / (1 - a * c);
    return { x: c * y + d, y };
  };
  const q = [meet(top, left), meet(top, right), meet(bottom, right), meet(bottom, left)] as Quad;
  // A sane outline only: wider than tall, corners in order.
  const w = dist(q[0], q[1]), h = dist(q[0], q[3]);
  if (!(w > h * 2) || q[1].x <= q[0].x || q[2].x <= q[3].x || q[3].y <= q[0].y || q[2].y <= q[1].y) return null;
  // The fit leaves out outliers, such as a tile raised above the others (a highlighted one): the
  // same lines moved out until every tile of the row is inside, keeping their slope.
  const up = Math.max(0, ...tops.map(([x, y]) => top[0] * x + top[1] - y));
  const down = Math.max(0, ...bottoms.map(([x, y]) => y - (bottom[0] * x + bottom[1])));
  const topOut: [number, number] = [top[0], top[1] - up], bottomOut: [number, number] = [bottom[0], bottom[1] + down];
  const envelope = [meet(topOut, left), meet(topOut, right), meet(bottomOut, right), meet(bottomOut, left)] as Quad;
  return { quad: q, envelope, score: best.score };
}

/**
 * Least-squares line v = a u + b through (u, v) samples, refitted without the worst quarter (art
 * reaching the edge, a shadow): [a, b], or null for too few samples.
 */
function fitLine(pts: [number, number][]): [number, number] | null {
  let use = pts;
  let line: [number, number] | null = null;
  for (let pass = 0; pass < 3 && use.length >= 3; pass++) {
    let su = 0, sv = 0, suu = 0, suv = 0;
    for (const [u, v] of use) {
      su += u;
      sv += v;
      suu += u * u;
      suv += u * v;
    }
    const n = use.length, den = n * suu - su * su;
    const a = den ? (n * suv - su * sv) / den : 0;
    line = [a, (sv - a * su) / n];
    const [la, lb] = line;
    use = [...use].sort((p, q) => Math.abs(p[1] - la * p[0] - lb) - Math.abs(q[1] - la * q[0] - lb)).slice(0, Math.ceil(use.length * 0.75));
  }
  return line;
}

function rot(x: number, y: number, a: number): [number, number] {
  const c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

/** Box-filtered copy whose longer side is at most `max`. */
function shrink(img: Rgb, max: number): Rgb {
  const f = Math.max(1, Math.ceil(Math.max(img.width, img.height) / max));
  if (f === 1) return img;
  const w = Math.floor(img.width / f), h = Math.floor(img.height / f);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 4; c++) {
        let s = 0;
        for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += img.data[((y * f + dy) * img.width + x * f + dx) * 4 + c];
        out[(y * w + x) * 4 + c] = s / (f * f);
      }
  return { data: out, width: w, height: h };
}

/** The photo turned by `-a` around its centre (same size; outside filled with the mean colour). */
function turn(img: Rgb, a: number): Rgb {
  const { width: W, height: H, data } = img;
  const mean = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4 * 17) for (let c = 0; c < 3; c++) mean[c] += data[i + c];
  const n = Math.ceil(data.length / (4 * 17));
  const fill = mean.map((v) => v / n);
  const out = new Uint8ClampedArray(W * H * 4);
  const cx = W / 2, cy = H / 2;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = rot(x - cx, y - cy, a);
      const sx = Math.round(u + cx), sy = Math.round(v + cy);
      const o = (y * W + x) * 4;
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) {
        out.set([fill[0], fill[1], fill[2], 255], o);
      } else {
        const i = (sy * W + sx) * 4;
        out[o] = data[i];
        out[o + 1] = data[i + 1];
        out[o + 2] = data[i + 2];
        out[o + 3] = 255;
      }
    }
  return { data: out, width: W, height: H };
}

/** On an upright photo: the band of rows with most edges, trimmed to the columns with edges. */
function findBox(img: Rgb): Box {
  const { width: W, height: H } = img;
  const { dx, dy } = gradients(blur3(gray(img), W, H), W, H);
  const mag = new Float32Array(W * H);
  for (let i = 0; i < mag.length; i++) mag[i] = dx[i] + dy[i];
  const sample = new Float32Array(Math.ceil(mag.length / 7));
  for (let i = 0; i < sample.length; i++) sample[i] = mag[i * 7];
  const t = Math.max(24, percentile(sample, 0.9) * 0.8);
  const rows = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0; x < W; x++) if (mag[y * W + x] > t) n++;
    rows[y] = n / W;
  }
  const rs = smooth(rows, Math.max(2, Math.round(H / 100)));
  // Above the noise floor by a good part of the peak. The floor comes from the rows: most rows are
  // table, while most columns of the band are tiles.
  const floor = percentile(rs, 0.5);
  const above = (p: Float32Array, f: number) => floor + (Math.max(...p) - floor) * f;
  const [y0, y1] = bestRun(rs, above(rs, 0.3), Math.round(H / 60));
  const cols = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let n = 0;
    for (let y = y0; y <= y1; y++) if (mag[y * W + x] > t) n++;
    cols[x] = n / Math.max(1, y1 - y0 + 1);
  }
  const cs = smooth(cols, Math.max(2, Math.round((y1 - y0) / 6)));
  const [x0, x1] = bestRun(cs, above(cs, 0.12), Math.round((y1 - y0) * 1.2));
  const padY = Math.round((y1 - y0) * 0.12), padX = Math.round((y1 - y0) * 0.15);
  const x = Math.max(0, x0 - padX), y = Math.max(0, y0 - padY);
  return { x, y, w: Math.min(W, x1 + padX + 1) - x, h: Math.min(H, y1 + padY + 1) - y };
}

/** 3x3 box blur (calms noise before taking gradients). */
function blur3(g: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(g.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy, xx = x + dx;
          if (yy >= 0 && yy < h && xx >= 0 && xx < w) {
            s += g[yy * w + xx];
            c++;
          }
        }
      out[y * w + x] = s / c;
    }
  return out;
}

/**
 * Angle (radians, within ±maxDeg) of the row inside `box`: the one whose horizontal edges line up
 * best (projection profile), searched coarse (1°) then fine (0.1°).
 */
export function rowAngle(img: Rgb, box: Box, maxDeg = 25): number {
  const { width: W, height: H, data } = img;
  const bx = Math.max(1, Math.round(box.x)), by = Math.max(1, Math.round(box.y));
  const bw = Math.min(W - 1 - bx, Math.round(box.w)), bh = Math.min(H - 1 - by, Math.round(box.h));
  const lum = (i: number) => 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  const pts: number[] = []; // x, y, weight
  const step = Math.max(1, Math.round(Math.sqrt((bw * bh) / 60000)));
  for (let y = by; y < by + bh; y += step)
    for (let x = bx; x < bx + bw; x += step) {
      const i = y * W + x;
      // Edge strength across the row direction: steep edges count at any tilt, so use the full
      // gradient, weighted towards horizontal edges for small boxes.
      const gy = lum(i + W) - lum(i - W), gx = lum(i + 1) - lum(i - 1);
      const d = Math.hypot(gx, gy);
      if (d > 30 && Math.abs(gy) > Math.abs(gx) * 0.3) pts.push(x - bx - bw / 2, y - by - bh / 2, d);
    }
  // Bins as wide as the sampling step: narrower ones alias with the sampled rows and favour 0°.
  const span = Math.ceil(Math.hypot(bw, bh) / step) + 4;
  const bins = new Float32Array(span);
  const score = (deg: number) => {
    const a = (deg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a);
    bins.fill(0);
    for (let k = 0; k < pts.length; k += 3) {
      const r = Math.round((pts[k + 1] * c - pts[k] * s) / step + span / 2); // row once turned by -a
      if (r >= 0 && r < span) bins[r] += pts[k + 2];
    }
    let total = 0;
    for (const v of bins) total += v * v;
    return total;
  };
  const search = (from: number, to: number, by: number, best: { deg: number; s: number }) => {
    for (let deg = from; deg <= to + 1e-9; deg += by) {
      const v = score(deg);
      if (v > best.s) {
        best.s = v;
        best.deg = deg;
      }
    }
    return best;
  };
  const coarse = search(-maxDeg, maxDeg, maxDeg > 5 ? 1 : 0.25, { deg: 0, s: -1 });
  const fine = search(coarse.deg - 1, coarse.deg + 1, 0.1, { ...coarse });
  return (fine.deg * Math.PI) / 180;
}

/** Projective map from the unit square onto `q` (Heckbert's square-to-quad). */
export function quadPoint(q: Quad, u: number, v: number): Pt {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = den ? (dx3 * dy2 - dx2 * dy3) / den : 0;
  const h = den ? (dx1 * dy3 - dx3 * dy1) / den : 0;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y;
  const w = g * u + h * v + 1;
  return { x: (a * u + b * v + p0.x) / w, y: (d * u + e * v + p0.y) / w };
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** The inside of `q` warped to an upright rectangle (perspective corrected), sampled bilinearly. */
function unwarp(img: Rgb, q: Quad): Rgb {
  const w = Math.max(8, Math.round((dist(q[0], q[1]) + dist(q[3], q[2])) / 2));
  const h = Math.max(8, Math.round((dist(q[0], q[3]) + dist(q[1], q[2])) / 2));
  const out = new Uint8ClampedArray(w * h * 4);
  const { width: W, height: H, data } = img;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = quadPoint(q, (x + 0.5) / w, (y + 0.5) / h);
      const sx = Math.min(W - 1.001, Math.max(0, p.x - 0.5)), sy = Math.min(H - 1.001, Math.max(0, p.y - 0.5));
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const p00 = (y0 * W + x0) * 4, p01 = p00 + 4, p10 = p00 + W * 4, p11 = p10 + 4;
      for (let k = 0; k < 4; k++)
        out[(y * w + x) * 4 + k] =
          data[p00 + k] * (1 - fx) * (1 - fy) + data[p01 + k] * fx * (1 - fy) + data[p10 + k] * (1 - fx) * fy + data[p11 + k] * fx * fy;
    }
  return { data: out, width: w, height: h };
}

/**
 * Texture (share of pixels on a strong edge) inside an outline and in thin bands just above and
 * below it. An outline across the middle of the tiles has as much texture right above it as inside;
 * one around the row has the plain table or the tiles' edge there.
 */
export function outlineFit(img: Rgb, q: Quad): { inside: number; above: number; below: number } {
  const { width: W, height: H, data } = img;
  const lum = (x: number, y: number) => {
    const i = (Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };
  const edge = (u: number, v: number) => {
    const p = quadPoint(q, u, v);
    if (p.x < 1 || p.y < 1 || p.x > W - 2 || p.y > H - 2) return 0;
    return Math.abs(lum(p.x + 1, p.y) - lum(p.x - 1, p.y)) + Math.abs(lum(p.x, p.y + 1) - lum(p.x, p.y - 1)) > 40 ? 1 : 0;
  };
  // Two offset grids of samples, so thin strokes are not missed between them.
  const area = (v0: number, v1: number) => {
    let hit = 0;
    for (const [du, dv] of [[0, 0], [0.5, 0.5]])
      for (let i = 0; i < 24; i++) for (let j = 0; j < 8; j++) hit += edge((i + du + 0.25) / 24, v0 + ((v1 - v0) * (j + dv + 0.25)) / 8);
    return hit / (2 * 24 * 8);
  };
  return { inside: area(0.1, 0.9), above: area(-0.16, -0.04), below: area(1.04, 1.16) };
}

/** The axis-aligned box as an outline (tests, callers without a tilt). */
export function boxQuad(b: Box): Quad {
  return [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ];
}

const MARGIN = 0.1;

/** Straightens the hand inside `q` (perspective included) and splits it into `n` tiles. */
export function rectify(img: Rgb, q: Quad, n: number): Rectified {
  // A little margin around the outline: one drawn exactly on the tile edges would clip them, and the
  // splitter finds the row's ends by itself.
  const h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2, w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
  const mu = (MARGIN * h) / Math.max(1, w), mv = MARGIN;
  const grown = [quadPoint(q, -mu, -mv), quadPoint(q, 1 + mu, -mv), quadPoint(q, 1 + mu, 1 + mv), quadPoint(q, -mu, 1 + mv)] as Quad;
  q = grown.map((p) => ({ x: Math.min(img.width, Math.max(0, p.x)), y: Math.min(img.height, Math.max(0, p.y)) })) as Quad;
  const up = unwarp(img, q);
  const candidates = splitUpright(up, n);
  return { img: up, quad: q, tiles: candidates[0], candidates };
}

/** Where the tiles split, as segments in the photo (for drawing over it). */
export function cutLines(r: Rectified): [Pt, Pt][] {
  const { width: w, height: h } = r.img;
  const xs = r.tiles.slice(1).map((t) => t.x);
  const top = r.tiles[0]?.y ?? 0, bottom = top + (r.tiles[0]?.h ?? h);
  return xs.map((x) => [quadPoint(r.quad, x / w, top / h), quadPoint(r.quad, x / w, bottom / h)]);
}

/** Splits an upright image of a row into `n` tiles: the likeliest splits, best first. */
const EDGE_CAP = 60;

export function splitUpright(img: Rgb, n: number): Box[][] {
  const { width: w, height: h, data } = img;
  const g = gray(img);
  const { dx, dy } = gradients(g, w, h);
  // Vertical extent: the band of rows with most texture. Each pixel's edge strength is capped, so the
  // one long, strong edge where the tiles meet a dark table does not outweigh the art in between.
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = 0; x < w; x++) s += Math.min(EDGE_CAP, dx[y * w + x] + dy[y * w + x]);
    rows[y] = s / w;
  }
  const [top, ry1] = bestRun(rows, Math.max(...rows) * 0.2, Math.round(h * 0.1));
  const bottom = Math.max(top + 4, ry1);
  const bandH = bottom - top + 1;
  // Table colour: median of the pixels outside the band (or of the image border).
  const outside: number[][] = [[], [], []];
  for (let y = 0; y < h; y++) {
    if (y >= top - 2 && y <= bottom + 2) continue;
    for (let x = 0; x < w; x += 3) for (let k = 0; k < 3; k++) outside[k].push(data[(y * w + x) * 4 + k]);
  }
  if (outside[0].length < 30)
    for (let y = top; y <= bottom; y++) for (const x of [0, 1, w - 2, w - 1]) for (let k = 0; k < 3; k++) outside[k].push(data[(y * w + x) * 4 + k]);
  const bg = outside.map((v) => percentile(v, 0.5));
  // Column scores over the middle of the band.
  const a = top + Math.round(bandH * 0.15), b = bottom - Math.round(bandH * 0.15);
  const diff = new Float32Array(w), seam = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    let d = 0, s = 0;
    for (let y = a; y <= b; y++) {
      const i = (y * w + x) * 4, j = y * w + x;
      d += Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) + dx[j] + dy[j];
      if (x > 0 && x < w - 1) s += Math.max(0, (g[j - 1] + g[j + 1]) / 2 - g[j]) + dx[j] * 0.25;
    }
    diff[x] = d / Math.max(1, b - a + 1);
    seam[x] = s / Math.max(1, b - a + 1);
  }
  const ds = smooth(diff, 1);
  const level = percentile(ds, 0.9) * 0.3;
  let xL = 0, xR = w - 1;
  while (xL < w - 1 && ds[xL] < level) xL++;
  while (xR > xL && ds[xR] < level) xR--;
  return fitTiles(seam, ds, level, xL, xR + 1, n).map((c) => c.map(([x0, x1]) => ({ x: x0, y: top, w: x1 - x0, h: bandH })));
}

/**
 * Tiles are all the same width: find the pitch and, if there is one, where the gap before a tile set
 * apart (the draw) goes, so that the predicted boundaries sit on the strongest seams. Then each cut
 * moves a little to its nearest strong seam.
 */
function fitTiles(seam: Float32Array, ds: Float32Array, level: number, xL: number, xR: number, n: number, keep = 10): [number, number][][] {
  const L = xR - xL;
  let maxSeam = 0;
  for (let x = xL; x < xR; x++) maxSeam = Math.max(maxSeam, seam[x]);
  const norm = maxSeam || 1;
  const at = (x: number) => {
    const r = Math.round(x);
    let m = 0;
    for (let k = r - 1; k <= r + 1; k++) if (k >= 0 && k < seam.length) m = Math.max(m, seam[k]);
    return m / norm;
  };
  const lowOver = (a: number, b: number) => {
    let s = 0, c = 0;
    for (let x = Math.round(a); x < Math.round(b); x++) {
      s += ds[x] < level ? 1 : -1;
      c++;
    }
    return c ? s / c : 0;
  };
  const fits: { score: number; p: number; g: number }[] = [];
  const pMax = L / n, pMin = L / (n + 0.9);
  for (let p = pMin; p <= pMax + 1e-9; p += 0.25) {
    const G = L - n * p;
    const gaps = G < p * 0.12 ? [-1] : Array.from({ length: n - 1 }, (_, k) => k); // gap after tile k
    for (const g of gaps) {
      let score = 0;
      for (let j = 1; j < n; j++) {
        const x = xL + j * p + (g >= 0 && j > g ? G : 0);
        score += at(x);
        if (g >= 0 && j === g + 1) score += at(x - G); // both edges of the gap
      }
      // The gap is table, and costs a little; it is almost always before the last tile (the draw).
      if (g >= 0) score += 2 * lowOver(xL + (g + 1) * p, xL + (g + 1) * p + G) - (g === n - 2 ? 0.3 : 1.5);
      else score -= (G / p) * 2; // unexplained slack
      fits.push({ score, p, g });
    }
  }
  // The best few that differ (another gap position, or a pitch more than a pixel and a half away).
  fits.sort((a, b) => b.score - a.score);
  const chosen: { p: number; g: number }[] = [];
  for (const f of fits) {
    if (chosen.every((c) => c.g !== f.g || Math.abs(c.p - f.p) > 1.5)) chosen.push(f);
    if (chosen.length >= keep) break;
  }
  if (!chosen.length) chosen.push({ p: L / n, g: -1 });
  return chosen.map(({ p, g }) => layout(seam, norm, xL, L, n, p, g));
}

/** Tiles for one fit: even pitch, the gap if any, inner cuts snapped to nearby strong seams. */
function layout(seam: Float32Array, norm: number, xL: number, L: number, n: number, p: number, g: number): [number, number][] {
  const G = Math.max(0, L - n * p);
  const tiles: [number, number][] = [];
  for (let j = 0; j < n; j++) {
    const x0 = xL + j * p + (g >= 0 && j > g ? G : 0);
    tiles.push([x0, x0 + p]);
  }
  // Snap inner shared cuts to the strongest seam within 12% of a tile.
  const snap = (x: number) => {
    let bx = x, bv = -1;
    for (let k = Math.round(x - p * 0.12); k <= Math.round(x + p * 0.12); k++) {
      if (k < 0 || k >= seam.length) continue;
      const v = seam[k] - Math.abs(k - x) * (norm / (p * 2));
      if (v > bv) {
        bv = v;
        bx = k;
      }
    }
    return bx;
  };
  for (let j = 1; j < n; j++) {
    if (g >= 0 && j === g + 1) continue; // gap edges stay where the fit put them
    const c = snap(tiles[j][0]);
    tiles[j - 1][1] = c;
    tiles[j][0] = c;
  }
  return tiles.map(([a, b]) => [Math.round(a), Math.round(b)]);
}

/** Pixels of `box` resampled (bilinear) to `w x h`, as RGB bytes. */
export function cropRgb(img: Rgb, box: Box, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 3);
  const { width: W, height: H, data } = img;
  for (let y = 0; y < h; y++) {
    const sy = Math.min(H - 1.001, Math.max(0, box.y + ((y + 0.5) / h) * box.h - 0.5));
    const y0 = Math.floor(sy), fy = sy - y0;
    for (let x = 0; x < w; x++) {
      const sx = Math.min(W - 1.001, Math.max(0, box.x + ((x + 0.5) / w) * box.w - 0.5));
      const x0 = Math.floor(sx), fx = sx - x0;
      const p00 = (y0 * W + x0) * 4, p01 = p00 + 4, p10 = p00 + W * 4, p11 = p10 + 4;
      for (let c = 0; c < 3; c++)
        out[(y * w + x) * 3 + c] = data[p00 + c] * (1 - fx) * (1 - fy) + data[p01 + c] * fx * (1 - fy) + data[p10 + c] * (1 - fx) * fy + data[p11 + c] * fx * fy;
    }
  }
  return out;
}
