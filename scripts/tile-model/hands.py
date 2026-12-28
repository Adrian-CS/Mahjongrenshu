"""Synthetic photos of whole hands (for an end-to-end test of finding, splitting and classifying).

Each hand is one set (same tile style), turned up to MAX_TURN degrees and often seen at an angle
(perspective up to MAX_TILT, for TILT_SHARE of them; SEED picks another set); labels.json has the tiles, the hand's true outline and its bounding box.
"""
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
    row = [(x0, y), (x - gap, y), (x - gap, y + th), (x0, y + th)]  # tl, tr, br, bl on the flat table
    # Camera: a turn of up to MAX_TURN degrees and, sometimes, a tilt (perspective): the canvas corners
    # move, and the photo is the canvas seen through the homography that moves them.
    ang = np.radians(rng.uniform(-MAX_TURN, MAX_TURN))
    tilt = rng.uniform(MIN_TILT, MAX_TILT) if rng.random() < TILT_SHARE else 0.0
    side = rng.uniform(-0.5, 0.5) * tilt
    src = np.array([(0, 0), (W, 0), (W, H), (0, H)], float)
    # Far edge narrower (camera tilted towards the table), with some sideways skew.
    dst = np.array([(W * (tilt + side), H * tilt * 0.3), (W * (1 - tilt + side), H * tilt * 0.3), (W, H), (0, H)], float)
    cx, cy = W / 2, H / 2
    c, s_ = np.cos(ang), np.sin(ang)
    dst = np.array([(cx + (px - cx) * c - (py - cy) * s_, cy + (px - cx) * s_ + (py - cy) * c) for px, py in dst])
    Hm = homography(src, dst)
    inv = np.linalg.inv(Hm); inv /= inv[2, 2]
    fill = tuple(int(v) for v in np.asarray(canvas.convert("RGB")).reshape(-1, 3).mean(0))
    img = canvas.convert("RGB").transform((W, H), Image.PERSPECTIVE, tuple(inv.flatten()[:8]), Image.BICUBIC, fillcolor=fill)
    quad = [apply(Hm, px, py) for px, py in row]
    xs, ys = [q[0] for q in quad], [q[1] for q in quad]
    box = [int(min(xs)), int(min(ys)), int(max(xs) - min(xs)), int(max(ys) - min(ys))]
    img = photograph(img, rng)
    return img, codes, box, quad


MAX_TURN = float(__import__("os").environ.get("MAX_TURN", 15))
MAX_TILT = float(__import__("os").environ.get("MAX_TILT", 0.18))
MIN_TILT = float(__import__("os").environ.get("MIN_TILT", 0))
TILT_SHARE = float(__import__("os").environ.get("TILT_SHARE", 0.6))  # share of hands seen at an angle


def homography(src, dst):
    """3x3 matrix mapping the four `src` points onto `dst`."""
    A, b = [], []
    for (x, y), (u, v) in zip(src, dst):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); b.append(v)
    h = np.linalg.solve(np.array(A, float), np.array(b, float))
    return np.append(h, 1).reshape(3, 3)


def apply(Hm, x, y):
    u, v, w = Hm @ np.array([x, y, 1.0])
    return [float(u / w), float(v / w)]

if __name__ == "__main__":
    out, count = sys.argv[1], int(sys.argv[2])
    rng = np.random.default_rng(int(__import__("os").environ.get("SEED", 1234)))
    labels = {}
    for i in range(count):
        img, codes, box, quad = hand_photo(rng)
        img.save(f"{out}/hand{i:02d}.jpg", quality=88)
        labels[f"hand{i:02d}.jpg"] = {"codes": codes, "box": box, "quad": quad, "size": list(img.size)}
    json.dump(labels, open(f"{out}/labels.json", "w"))
