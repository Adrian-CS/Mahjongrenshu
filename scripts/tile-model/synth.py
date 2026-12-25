"""Synthetic mahjong tile images.

Tile faces come from the CC0 FluffyStuff art (Regular and Black sets, red fives included) plus
font-drawn variants of the man and honour tiles, so the classifier does not learn one drawing only.
Each sample is drawn as a physical tile (body colour, back colour showing at the edge, rounded
corners), set in a row between neighbours, photographed (perspective, light, blur, noise, JPEG) and
then cropped the way the in-app splitter would crop it: imprecisely.
"""
import io, math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

SRC = os.environ.get("TILES_SRC", os.path.join(os.path.dirname(__file__), "tiles-src"))  # render.mjs output
W, H = 48, 64  # classifier input (width, height)
CLASSES = [f"{n}{s}" for s in "mps" for n in range(10)] + [f"{n}z" for n in range(1, 8)]  # 0m = red 5m
FONTS = ["/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"]
FONTS = [f for f in FONTS if os.path.exists(f)]
NUM_KANJI = "一二三四五六七八九"
HONOR_KANJI = {"1z": "東", "2z": "南", "3z": "西", "4z": "北", "6z": "發", "7z": "中"}

_art = {}


def pick(rng, seq):
    return seq[int(rng.integers(len(seq)))]


def art(set_name, code):
    key = (set_name, code)
    if key not in _art:
        _art[key] = Image.open(os.path.join(SRC, f"{set_name}-{code}.png")).convert("RGBA")
    return _art[key]


def font_face(code, rng, size=(300, 400)):
    """A font-drawn face for man and honour tiles (None for others)."""
    n, s = code[0], code[1]
    if code == "5z":  # haku: blank or a coloured frame
        img = Image.new("RGBA", size, (0, 0, 0, 0))
        if rng.random() < 0.6:
            colour = pick(rng, [(30, 60, 160), (40, 40, 40), (30, 120, 60)])
            w = int(rng.integers(10, 26))
            ImageDraw.Draw(img).rounded_rectangle((40, 50, 260, 350), 20, outline=colour, width=w)
        return img
    if s not in "mz":
        return None
    font = pick(rng, FONTS)
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    ink = pick(rng, [(20, 20, 30), (25, 35, 110), (10, 10, 10)])
    red = pick(rng, [(190, 30, 30), (210, 40, 50), (160, 20, 20)])
    if s == "m":
        num = NUM_KANJI[(5 if n == "0" else int(n)) - 1]
        f1, f2 = ImageFont.truetype(font, 150), ImageFont.truetype(font, 170)
        d.text((150, 105), num, font=f1, fill=red if n == "0" else ink, anchor="mm")
        d.text((150, 285), "萬", font=f2, fill=red, anchor="mm")
    else:
        colour = {"6z": (20, 120, 50), "7z": red}.get(code, ink)
        d.text((150, 200), HONOR_KANJI[code], font=ImageFont.truetype(font, 250), fill=colour, anchor="mm")
    return img


def face(code, rng, kind=None):
    """kind: "font", "regular" or "black" to force one look (a whole hand shares it)."""
    r = rng.random()
    if kind is not None:
        r = {"font": 0.0, "regular": 0.5, "black": 0.9}[kind]
    if r < 0.25:
        f = font_face(code, rng)
        if f is not None:
            return f, False
    dark = r > 0.85
    img = art("Black" if dark else "Regular", code).copy()
    # Stroke weight and hue drift between physical sets.
    if rng.random() < 0.3:
        img = img.filter(ImageFilter.MaxFilter(3) if rng.random() < 0.5 else ImageFilter.MinFilter(3))
    if rng.random() < 0.3:
        rgb, a = img.convert("RGB"), img.getchannel("A")
        rgb = ImageEnhance.Color(rgb).enhance(rng.uniform(0.6, 1.4))
        img = Image.merge("RGBA", (*rgb.split(), a))
    return img, dark


def make_style(rng):
    """One physical set: the same look for every tile of a hand."""
    r = rng.random()
    return {
        "kind": "font" if r < 0.25 else "black" if r > 0.88 else "regular",
        "body": tuple(int(c) for c in np.clip(np.array(pick(rng, [(250, 248, 240), (245, 240, 225), (255, 255, 255), (235, 232, 222)])) + rng.integers(-12, 8, 3), 0, 255)),
        "back": pick(rng, [(40, 110, 60), (30, 70, 140), (220, 170, 40), (200, 90, 40), (60, 60, 60), (230, 230, 230)]),
        "edge": rng.uniform(0.0, 0.18),
        "rad": rng.uniform(0.05, 0.15),
        "m": rng.uniform(0.04, 0.14),
    }


def tile_image(code, rng, tw=72, th=96, style=None):
    """One upright tile: body, coloured back edge at the bottom, face art."""
    if style is None:
        return _tile(code, rng, tw, th, *face(code, rng), None)
    return _tile(code, rng, tw, th, *face(code, rng, style["kind"]), style)


def _tile(code, rng, tw, th, f, dark, style):
    body = tuple(int(c) for c in np.clip(np.array(pick(rng, [(250, 248, 240), (245, 240, 225), (255, 255, 255), (235, 232, 222)]))
                                          + rng.integers(-12, 8, 3), 0, 255))
    if dark:  # the light-on-dark art goes on black tiles
        body = tuple(int(v) for v in np.clip(np.array([28, 30, 34]) + rng.integers(-15, 25, 3), 0, 255))
    back = pick(rng, [(40, 110, 60), (30, 70, 140), (220, 170, 40), (200, 90, 40), (60, 60, 60), (230, 230, 230)])
    edge = int(th * rng.uniform(0.0, 0.18))  # visible thickness (camera above, tile standing)
    if style:
        body = (28, 30, 34) if dark else style["body"]
        back, edge = style["back"], int(th * style["edge"])
    img = Image.new("RGBA", (tw, th + edge), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rad = int(tw * (style["rad"] if style else rng.uniform(0.05, 0.15)))
    if edge:
        d.rounded_rectangle((0, edge // 2, tw - 1, th + edge - 1), rad, fill=back)
    d.rounded_rectangle((0, 0, tw - 1, th - 1), rad, fill=body, outline=tuple(max(0, c - 40) for c in body), width=2)
    m = style["m"] if style else rng.uniform(0.04, 0.14)
    fw, fh = int(tw * (1 - 2 * m)), int(th * (1 - 2 * m))
    f = f.resize((fw, fh), Image.LANCZOS)
    img.alpha_composite(f, (int(tw * m), int(th * m)))
    return img


def background(rng, w, h):
    base = np.array(pick(rng, [(30, 90, 60), (25, 60, 110), (120, 85, 50), (90, 90, 95), (200, 195, 185), (20, 20, 25)]), float)
    yy, xx = np.mgrid[0:h, 0:w]
    grad = (xx / w - 0.5) * rng.uniform(-60, 60) + (yy / h - 0.5) * rng.uniform(-60, 60)
    noise = rng.normal(0, rng.uniform(2, 14), (h, w, 1))
    arr = np.clip(base + grad[..., None] + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, "RGB").filter(ImageFilter.GaussianBlur(rng.uniform(0, 1.5)))


def photograph(img, rng):
    """Light, colour cast, blur, noise, JPEG."""
    img = ImageEnhance.Brightness(img).enhance(rng.uniform(0.55, 1.35))
    img = ImageEnhance.Contrast(img).enhance(rng.uniform(0.6, 1.3))
    arr = np.asarray(img).astype(float)
    arr *= np.array([rng.uniform(0.9, 1.1) for _ in range(3)])  # white balance
    h, w = arr.shape[:2]
    if rng.random() < 0.6:  # uneven light / shadow
        yy, xx = np.mgrid[0:h, 0:w]
        cx, cy = rng.uniform(0, w), rng.uniform(0, h)
        dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / max(w, h)
        arr *= (1 - rng.uniform(0, 0.5) * dist)[..., None]
    arr += rng.normal(0, rng.uniform(0, 10), arr.shape)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    r = rng.random()
    if r < 0.35:
        img = img.filter(ImageFilter.GaussianBlur(rng.uniform(0.3, 1.6)))
    elif r < 0.5:  # motion blur
        k = int(rng.integers(3, 6))
        img = img.filter(ImageFilter.BoxBlur(1)) if k < 4 else img.filter(ImageFilter.Kernel((5, 5), [1 if i // 5 == 2 else 0 for i in range(25)], 5))
    if rng.random() < 0.8:
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=int(rng.integers(25, 95)))
        img = Image.open(io.BytesIO(buf.getvalue())).convert("RGB")
    return img


def sample(code, rng):
    """A crop centred on one tile of a photographed row, sized W x H."""
    tw, th = 72, 96
    clean = rng.random() < 0.12  # screenshots / tight digital crops
    neigh = [pick(rng, CLASSES) for _ in range(2)]
    tiles = [tile_image(c, rng, tw, th) for c in (neigh[0], code, neigh[1])]
    gap = int(rng.integers(0, 6))
    row_h = max(t.height for t in tiles)
    pad = 36
    canvas = background(rng, 3 * tw + 2 * gap + 2 * pad, row_h + 2 * pad).convert("RGBA")
    for i, t in enumerate(tiles):
        canvas.alpha_composite(t, (pad + i * (tw + gap), pad))
    img = canvas.convert("RGB")
    cx, cy = pad + tw + gap + tw / 2, pad + th / 2
    if not clean:
        # Perspective / rotation of the whole photo around the target tile.
        ang = rng.uniform(-8, 8)
        img = img.rotate(ang, resample=Image.BICUBIC, center=(cx, cy))
        sx, sy = rng.uniform(-0.12, 0.12), rng.uniform(-0.06, 0.06)
        coeffs = (1, sx, -sx * cy, sy, 1, -sy * cx)
        img = img.transform(img.size, Image.AFFINE, coeffs, Image.BICUBIC)
        if rng.random() < 0.5:  # mild keystone (camera tilted towards the row)
            k = rng.uniform(-0.15, 0.15) * tw
            w0, h0 = img.size
            img = img.transform(img.size, Image.QUAD, (k, 0, 0, h0, w0, h0, w0 - k, 0), Image.BICUBIC)
        img = photograph(img, rng)
    # Imprecise crop: the splitter may be off by a bit in position and size.
    jx, jy = (rng.uniform(-0.12, 0.12) * tw, rng.uniform(-0.08, 0.08) * th) if not clean else (0, 0)
    sw = tw * (rng.uniform(0.9, 1.15) if not clean else 1)
    sh = th * (rng.uniform(0.9, 1.2) if not clean else 1)
    box = (cx + jx - sw / 2, cy + jy - sh / 2, cx + jx + sw / 2, cy + jy + sh / 2)
    crop = img.crop(tuple(int(round(v)) for v in box)).resize((W, H), Image.BILINEAR)
    return crop


def make(n_per_class, seed, out):
    rng = np.random.default_rng(seed)
    random.seed(seed)
    xs = np.zeros((n_per_class * len(CLASSES), H, W, 3), np.uint8)
    ys = np.zeros(len(xs), np.int16)
    i = 0
    for _ in range(n_per_class):
        for k, code in enumerate(CLASSES):
            xs[i] = np.asarray(sample(code, rng))
            ys[i] = k
            i += 1
    np.savez_compressed(out, x=xs, y=ys)


if __name__ == "__main__":
    import sys
    make(int(sys.argv[1]), int(sys.argv[2]), sys.argv[3])
