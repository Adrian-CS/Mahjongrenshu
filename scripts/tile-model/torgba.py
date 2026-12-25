import json, sys
from PIL import Image
d = sys.argv[1]
labels = json.load(open(f"{d}/labels.json"))
for f in labels:
    im = Image.open(f"{d}/{f}").convert("RGBA")
    open(f"{d}/{f}.rgba", "wb").write(im.tobytes())
