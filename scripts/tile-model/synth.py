"""Synthetic mahjong tile images.

Tile faces come from the CC0 FluffyStuff art (Regular and Black sets, red fives included) and from
a procedural "set": man and honour tiles drawn with one of several Japanese fonts (gothic, mincho,
brush-like), pin and sou drawn from circles and sticks in the standard layouts with varying ring and
stick styles, sometimes with a corner index as on beginner sets. So the classifier does not learn
one drawing only.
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
FONTS = [
    "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
    "/usr/share/fonts/opentype/ipafont-mincho/ipam.ttf", "/usr/share/fonts/opentype/ipaexfont-mincho/ipaexm.ttf",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc", "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc",
    "/usr/share/fonts/truetype/hanazono/HanaMinA.ttf", "/usr/share/fonts/truetype/vlgothic/VL-Gothic-Regular.ttf",
]
FONTS = [f for f in FONTS if os.path.exists(f)]
_fonts = {}


def font(path, size):
    if (path, size) not in _fonts:
        _fonts[(path, size)] = ImageFont.truetype(path, size)
    return _fonts[(path, size)]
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


def make_look(rng):
    """The drawing style of one procedural set (fonts, inks, ring and stick shapes)."""
    return {
        "font": pick(rng, FONTS),
        "ink": pick(rng, [(20, 20, 30), (25, 35, 110), (10, 10, 10), (20, 60, 40)]),
        "red": pick(rng, [(190, 30, 30), (210, 40, 50), (160, 20, 20), (200, 60, 30)]),
        "green": pick(rng, [(20, 120, 50), (30, 140, 70), (10, 90, 40)]),
        "blue": pick(rng, [(30, 60, 160), (25, 40, 120), (40, 90, 170)]),
        "bold": int(rng.integers(0, 6)),
        "ring": pick(rng, ["rings", "solid", "dot", "flower"]),
        "stick": pick(rng, ["nodes", "plain", "segments"]),
        "index": rng.random() < 0.25,
        "scale": rng.uniform(0.85, 1.05),
    }


# Circle centres for pin tiles on a 300x400 face (x, y, colour key).
PIN_LAYOUT = {
    1: [(150, 200, "c")],
    2: [(150, 115, "g"), (150, 285, "b")],
    3: [(80, 90, "b"), (150, 200, "r"), (220, 310, "g")],
    4: [(95, 120, "b"), (205, 120, "g"), (95, 280, "g"), (205, 280, "b")],
    5: [(85, 100, "b"), (215, 100, "g"), (150, 200, "r"), (85, 300, "g"), (215, 300, "b")],
    6: [(95, 85, "g"), (205, 85, "g"), (95, 210, "r"), (205, 210, "r"), (95, 320, "r"), (205, 320, "r")],
    7: [(80, 65, "g"), (150, 105, "g"), (220, 145, "g"), (95, 245, "r"), (205, 245, "r"), (95, 340, "r"), (205, 340, "r")],
    8: [(95, 65, "b"), (205, 65, "b"), (95, 155, "b"), (205, 155, "b"), (95, 245, "b"), (205, 245, "b"), (95, 335, "b"), (205, 335, "b")],
    9: [(80, 85, "b"), (150, 85, "b"), (220, 85, "b"), (80, 200, "r"), (150, 200, "r"), (220, 200, "r"), (80, 315, "g"), (150, 315, "g"), (220, 315, "g")],
}
# Stick centres for sou tiles (x, y, colour key, tilt in degrees).
SOU_LAYOUT = {
    2: [(150, 115, "g", 0), (150, 285, "g", 0)],
    3: [(150, 115, "g", 0), (95, 285, "g", 0), (205, 285, "g", 0)],
    4: [(95, 115, "g", 0), (205, 115, "b", 0), (95, 285, "b", 0), (205, 285, "g", 0)],
    5: [(85, 115, "g", 0), (215, 115, "b", 0), (150, 200, "r", 0), (85, 285, "b", 0), (215, 285, "g", 0)],
    6: [(80, 115, "g", 0), (150, 115, "g", 0), (220, 115, "g", 0), (80, 285, "b", 0), (150, 285, "b", 0), (220, 285, "b", 0)],
    7: [(150, 70, "r", 0), (80, 200, "g", 0), (150, 200, "b", 0), (220, 200, "g", 0), (80, 330, "g", 0), (150, 330, "b", 0), (220, 330, "g", 0)],
    8: [(60, 115, "g", 0), (115, 115, "g", 25), (185, 115, "g", -25), (240, 115, "g", 0),
        (60, 285, "b", 0), (115, 285, "b", -25), (185, 285, "b", 25), (240, 285, "b", 0)],
    9: [(80, 70, "g", 0), (150, 70, "r", 0), (220, 70, "b", 0), (80, 200, "g", 0), (150, 200, "r", 0), (220, 200, "b", 0),
        (80, 330, "g", 0), (150, 330, "r", 0), (220, 330, "b", 0)],
}


def _colour(look, key, red_five):
    if red_five:
        return look["red"]
    return {"r": look["red"], "g": look["green"], "b": look["blue"], "c": look["blue"]}[key]


def _circle(d, x, y, r, colour, look):
    style = look["ring"]
    if style == "solid":
        d.ellipse((x - r, y - r, x + r, y + r), fill=colour)
        d.ellipse((x - r * 0.35, y - r * 0.35, x + r * 0.35, y + r * 0.35), fill=(250, 248, 240))
    elif style == "dot":
        d.ellipse((x - r, y - r, x + r, y + r), outline=colour, width=max(3, int(r * 0.22)))
        d.ellipse((x - r * 0.3, y - r * 0.3, x + r * 0.3, y + r * 0.3), fill=colour)
    elif style == "flower":
        d.ellipse((x - r, y - r, x + r, y + r), outline=colour, width=max(3, int(r * 0.15)))
        for k in range(8):
            a = k * math.pi / 4
            px, py = x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.55
            d.ellipse((px - r * 0.17, py - r * 0.17, px + r * 0.17, py + r * 0.17), fill=colour)
    else:  # concentric rings
        for f in (1.0, 0.66, 0.33):
            d.ellipse((x - r * f, y - r * f, x + r * f, y + r * f), outline=colour, width=max(2, int(r * 0.12)))


def _stick(img, x, y, colour, tilt, look, length=120, width=30):
    layer = Image.new("RGBA", (width + 20, length + 20), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle((10, 10, 10 + width, 10 + length), width // 2, fill=colour)
    if look["stick"] == "nodes":
        for f in (0.33, 0.5, 0.67):
            yy = 10 + length * f
            d.line((10, yy, 10 + width, yy), fill=(250, 248, 240), width=3)
    elif look["stick"] == "segments":
        d.line((10 + width / 2, 16, 10 + width / 2, 4 + length), fill=(250, 248, 240), width=3)
        d.line((10, 10 + length / 2, 10 + width, 10 + length / 2), fill=(250, 248, 240), width=4)
    layer = layer.rotate(tilt, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(layer, (int(x - layer.width / 2), int(y - layer.height / 2)))


def font_face(code, rng, size=(300, 400), look=None):
    """A face of the procedural set (None for 1s, which keeps the art: its bird has no simple drawing)."""
    look = look or make_look(rng)
    n, s = code[0], code[1]
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    num = 5 if n == "0" else int(n)
    red_five = n == "0"
    if code == "5z":  # haku: blank or a coloured frame
        if rng.random() < 0.6:
            w = int(rng.integers(10, 26))
            d.rounded_rectangle((40, 50, 260, 350), 20, outline=pick(rng, [look["blue"], (40, 40, 40), look["green"]]), width=w)
        return img
    if s == "m":
        f1, f2 = font(look["font"], int(150 * look["scale"])), font(look["font"], int(170 * look["scale"]))
        d.text((150, 105), NUM_KANJI[num - 1], font=f1, fill=look["red"] if red_five else look["ink"], anchor="mm", stroke_width=look["bold"], stroke_fill=look["red"] if red_five else look["ink"])
        d.text((150, 285), "萬", font=f2, fill=look["red"], anchor="mm", stroke_width=look["bold"], stroke_fill=look["red"])
    elif s == "z":
        colour = {"6z": look["green"], "7z": look["red"]}.get(code, look["ink"])
        d.text((150, 200), HONOR_KANJI[code], font=font(look["font"], int(250 * look["scale"])), fill=colour, anchor="mm", stroke_width=look["bold"], stroke_fill=colour)
    elif s == "p":
        r = 125 if num == 1 else 52 if num <= 5 else 40
        for x, y, key in PIN_LAYOUT[num]:
            _circle(d, x, y, r, look["red"] if num == 1 and rng.random() < 0.3 else _colour(look, key, red_five), look)
    else:
        if num == 1:
            return None
        length = 130 if num <= 6 else 100
        for x, y, key, tilt in SOU_LAYOUT[num]:
            _stick(img, x, y, _colour(look, key, red_five), tilt, look, length=length, width=26 if num >= 6 else 32)
    if look["index"] and s in "mps":  # small corner index, as on beginner sets
        d.text((22, 18), str(num), font=font(FONTS[0], 70), fill=look["red"] if red_five else look["ink"], anchor="lt")
    return img


def face(code, rng, kind=None, look=None):
    """kind: "font", "regular" or "black" to force one look (a whole hand shares it, and its `look`)."""
    r = rng.random()
    if kind is not None:
        r = {"font": 0.0, "regular": 0.5, "black": 0.9}[kind]
    if r < 0.4:
        f = font_face(code, rng, look=look)
        if f is not None:
            return f, False
    dark = r > 0.88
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
        "kind": "font" if r < 0.4 else "black" if r > 0.9 else "regular",
        "look": make_look(rng),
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
    return _tile(code, rng, tw, th, *face(code, rng, style["kind"], style["look"]), style)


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
