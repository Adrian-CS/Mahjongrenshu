"""Synthetic photos of whole hands (for an end-to-end test of finding, splitting and classifying)."""
import json, sys
import numpy as np
from PIL import Image
from synth import CLASSES, background, make_style, photograph, pick, tile_image

def hand_photo(rng, n=14):
    codes = [pick(rng, CLASSES) for _ in range(n)]
    tw = int(rng.integers(55, 90)); th = int(tw * 4 / 3)
    style = make_style(rng)
    tiles = [tile_image(c, rng, tw, th, style) for c in codes]
    draw_gap = int(tw * rng.uniform(0.2, 0.6)) if rng.random() < 0.5 else 0
    gap = int(rng.integers(0, 3))
    row_w = n * tw + (n - 1) * gap + draw_gap
    W = int(row_w * rng.uniform(1.1, 1.4)); H = int(W * rng.uniform(0.5, 0.8))
    canvas = background(rng, W, H).convert("RGBA")
    x = int(rng.uniform(0.02, 0.98) * (W - row_w)); y = int(rng.uniform(0.25, 0.65) * (H - th)); x0 = x
    for i, t in enumerate(tiles):
        if i == n - 1: x += draw_gap
        canvas.alpha_composite(t, (x, y)); x += tw + gap
    box = [x0, y, x - gap - x0, th]
    ang = rng.uniform(-6, 6)
    # Turn without leaving a border: fill with the table's mean colour.
    fill = tuple(int(v) for v in np.asarray(canvas.convert("RGB")).reshape(-1, 3).mean(0))
    img = canvas.convert("RGB").rotate(ang, resample=Image.BICUBIC, fillcolor=fill)
    # Bounding box of the turned row (PIL turns counter-clockwise about the centre).
    a = np.radians(ang); cx, cy = W / 2, H / 2
    xs, ys = [], []
    for px, py in [(box[0], box[1]), (box[0] + box[2], box[1]), (box[0], box[1] + box[3]), (box[0] + box[2], box[1] + box[3])]:
        dx, dy = px - cx, py - cy
        xs.append(cx + dx * np.cos(a) + dy * np.sin(a)); ys.append(cy - dx * np.sin(a) + dy * np.cos(a))
    box = [int(min(xs)), int(min(ys)), int(max(xs) - min(xs)), int(max(ys) - min(ys))]
    img = photograph(img, rng)
    return img, codes, box

if __name__ == "__main__":
    out, count = sys.argv[1], int(sys.argv[2])
    rng = np.random.default_rng(1234)
    labels = {}
    for i in range(count):
        img, codes, box = hand_photo(rng)
        img.save(f"{out}/hand{i:02d}.jpg", quality=88)
        labels[f"hand{i:02d}.jpg"] = {"codes": codes, "box": box, "size": list(img.size)}
    json.dump(labels, open(f"{out}/labels.json", "w"))
