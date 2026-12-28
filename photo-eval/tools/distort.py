import io, json, sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

EV = "/tmp/claude-0/s/027021708966/scratchpad/ev"

def homography(src, dst):
    A = []
    for (x, y), (u, v) in zip(src, dst):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y, -u]); A.append([0, 0, 0, x, y, 1, -v * x, -v * y, -v])
    _, _, vt = np.linalg.svd(np.array(A, float)); H = vt[-1].reshape(3, 3); return H / H[2, 2]

def apply(H, pts):
    out = []
    for x, y in pts:
        p = H @ [x, y, 1]; out.append((p[0] / p[2], p[1] / p[2]))
    return out

def background(rng, W, H, clutter):
    base = np.array([(30, 90, 60), (25, 60, 110), (120, 85, 50), (90, 90, 95), (200, 195, 185), (20, 20, 25), (150, 40, 40)][rng.integers(7)], float)
    yy, xx = np.mgrid[0:H, 0:W]
    arr = base + ((xx / W - .5) * rng.uniform(-50, 50) + (yy / H - .5) * rng.uniform(-50, 50))[..., None] + rng.normal(0, 4, (H, W, 1))
    if clutter:  # wood grain
        arr += (np.sin(yy / rng.uniform(3, 9) + np.sin(xx / 40) * 2) * rng.uniform(5, 20))[..., None]
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    if clutter:
        d = ImageDraw.Draw(img)
        for _ in range(int(rng.integers(8, 20))):
            c = tuple(int(v) for v in rng.integers(0, 256, 3)); x, y = rng.uniform(0, W), rng.uniform(0, H); s = rng.uniform(10, W / 6)
            k = rng.integers(4)
            if k == 0: d.rectangle((x, y, x + s, y + s * rng.uniform(.3, 1.5)), fill=c)
            elif k == 1: d.ellipse((x, y, x + s, y + s), outline=c, width=int(rng.integers(2, 8)))
            elif k == 2: d.line((x, y, x + rng.uniform(-W / 3, W / 3), y + rng.uniform(-H / 3, H / 3)), fill=c, width=int(rng.integers(1, 6)))
            else:
                for j in range(int(rng.integers(3, 8))): d.rectangle((x + j * 9, y, x + j * 9 + 5, y + 12), fill=c)  # text-like strokes
    return img

COND = {
    "clean":  dict(tw=(60, 70)),
    "rot5":   dict(tw=(55, 75), rot=(3, 6)),
    "rot10":  dict(tw=(55, 75), rot=(8, 12)),
    "rot15":  dict(tw=(55, 75), rot=(13, 15)),
    "persp":  dict(tw=(55, 75), key=(0.08, 0.2), yaw=(0.1, 0.3), rot=(0, 3)),
    "light":  dict(tw=(55, 75), light=True),
    "blur":   dict(tw=(55, 75), blur=(1.2, 2.0)),
    "jpeg":   dict(tw=(55, 75), jpeg=(15, 35)),
    "clutter": dict(tw=(55, 75), clutter=True),
    "keyst":  dict(tw=(55, 75), key=(0.08, 0.2)),
    "yaw10": dict(tw=(55, 75), yaw=(0.05, 0.12)),
    "yaw25": dict(tw=(55, 75), yaw=(0.18, 0.3)),
    "small":  dict(tw=(26, 34)),
    "combo":  dict(tw=(40, 80), rot=(0, 6), key=(0, 0.12), yaw=(0, 0.2), light=True, blur=(0, 1.2), jpeg=(50, 85), clutter=0.5, noise=6),
}

def make(row, box, c, rng):
    tw0 = box[2] / 14.4
    s = rng.uniform(*c["tw"]) / tw0
    w, h = row.size
    rw, rh = w * s, h * s
    W = int(rw * rng.uniform(1.15, 1.5)); Hh = int(W * rng.uniform(0.55, 0.85))
    clutter = c.get("clutter", False); clutter = clutter if isinstance(clutter, bool) else rng.random() < clutter
    bg = background(rng, W, Hh, clutter)
    key = rng.uniform(*c["key"]) if "key" in c else 0
    yaw = rng.uniform(*c["yaw"]) * rng.choice([-1, 1]) if "yaw" in c else 0
    # destination quad around the origin: top edge narrower (keystone), one end shorter (yaw)
    hl, hr = rh * (1 - max(0, yaw)), rh * (1 - max(0, -yaw))
    q = [(-rw / 2 + rw * key / 2, -hl / 2), (rw / 2 - rw * key / 2, -hr / 2), (rw / 2, hr / 2), (-rw / 2, hl / 2)]
    a = math.radians(rng.uniform(*c["rot"]) * rng.choice([-1, 1])) if "rot" in c else 0
    cx, cy = rng.uniform(rw / 2 + 5, W - rw / 2 - 5) if W > rw + 10 else W / 2, rng.uniform(0.35, 0.65) * Hh
    q = [(cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a)) for x, y in q]
    Hm = homography([(0, 0), (w, 0), (w, h), (0, h)], q)
    inv = np.linalg.inv(Hm); inv /= inv[2, 2]
    warped = row.transform((W, Hh), Image.PERSPECTIVE, tuple(inv.flatten()[:8]), Image.BICUBIC)
    bg = bg.convert("RGBA"); bg.alpha_composite(warped); img = bg.convert("RGB")
    bx = [(box[0], box[1]), (box[0] + box[2], box[1]), (box[0] + box[2], box[1] + box[3]), (box[0], box[1] + box[3])]
    pts = apply(Hm, bx); xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    tb = [int(min(xs)), int(min(ys)), int(max(xs) - min(xs)), int(max(ys) - min(ys))]
    arr = np.asarray(img).astype(float)
    if c.get("light"):
        yy, xx = np.mgrid[0:Hh, 0:W]
        arr *= (1 - rng.uniform(0.25, 0.5) * ((xx / W) if rng.random() < .5 else (1 - xx / W)))[..., None]  # strong side light
        sx, sy = rng.uniform(0, W), rng.uniform(0, Hh)  # a soft shadow blob
        arr *= (1 - 0.35 * np.exp(-((xx - sx) ** 2 + (yy - sy) ** 2) / (2 * (W / 6) ** 2)))[..., None]
        arr *= np.array([rng.uniform(.85, 1.1) for _ in range(3)])  # colour cast (warm/cool)
    if c.get("noise"): arr += rng.normal(0, c["noise"], arr.shape)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    if "blur" in c: img = img.filter(ImageFilter.GaussianBlur(rng.uniform(*c["blur"])))
    if "jpeg" in c:
        buf = io.BytesIO(); img.save(buf, "JPEG", quality=int(rng.integers(*c["jpeg"]))); img = Image.open(buf).convert("RGB")
    return img, tb

if __name__ == "__main__":
    art, cond, out = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(out, exist_ok=True)
    rng = np.random.default_rng(abs(hash((art, cond))) % 2**32)
    src = json.load(open(f"{EV}/rows_{art}/labels.json")); labels = {}
    for f, l in src.items():
        row = Image.open(f"{EV}/rows_{art}/{f}").convert("RGBA")
        img, tb = make(row, l["box"], COND[cond], rng)
        img.save(f"{out}/{f}.jpg" if cond == "x" else f"{out}/{f}.png")
        open(f"{out}/{f}.rgba", "wb").write(img.convert("RGBA").tobytes())
        labels[f] = {"codes": l["codes"], "box": tb, "size": list(img.size)}
    json.dump(labels, open(f"{out}/labels.json", "w"))
