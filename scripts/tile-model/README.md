# Tile model for photo input

The "Desde foto" button in Analizar reads a hand from a photo on the device. Two parts:

- `src/lib/photo/split.ts` finds the hand, straightens it and proposes ways to cut it into tiles
  (plain image processing, no model).
- A small CNN (about 230k weights, 470 KB as float16) reads each tile:
  `public/models/tile-model.{json,bin}`, run by `src/lib/photo/classifier.ts` (no ML runtime).
  Among the proposed cuts, the one it reads with most confidence wins.

The classifier is trained only on synthetic images, built from the CC0 tile art of
[FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) (Regular
and Black sets, red fives) plus font-drawn man and honour tiles, drawn as physical tiles and
"photographed" (perspective, light, blur, noise, JPEG, imprecise crops). No third-party model or
dataset is involved.

## Rebuild

```bash
git clone --depth 1 https://github.com/FluffyStuff/riichi-mahjong-tiles /tmp/fluffy
node scripts/tile-model/render.mjs /tmp/fluffy scripts/tile-model/tiles-src   # needs Playwright
python3 -m venv /tmp/venv && /tmp/venv/bin/pip install jax optax pillow numpy
cd scripts/tile-model
for i in 1 2 3 4; do /tmp/venv/bin/python synth.py 400 $i train$i.npz & done; /tmp/venv/bin/python synth.py 100 99 val.npz; wait
/tmp/venv/bin/python train.py ../../public/models/tile-model     # about 15 min on 4 CPU cores
```

Fonts: IPAGothic and WenQuanYi Zen Hei (`fonts-ipafont-gothic`, `fonts-wqy-zenhei`).

## Evaluate on whole synthetic hands

```bash
mkdir /tmp/hands && /tmp/venv/bin/python hands.py /tmp/hands 60 && /tmp/venv/bin/python torgba.py /tmp/hands
cd ../.. && PHOTO_EVAL=/tmp/hands node_modules/.bin/vitest run src/lib/photo/__tests__/eval.local.test.ts --silent=false
```

Last run (60 hands, automatic box): 94.6 % of tiles right, 53/60 hands perfect. Real photos are the
real test and will do worse; the correction step is there for that.
