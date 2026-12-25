# Tile model for photo input

The "Desde foto" button in Analizar reads a hand from a photo on the device. Two parts:

- `src/lib/photo/split.ts` finds the hand (turned up to ±25°), proposes a four-corner outline the
  user can move, warps it upright (perspective corrected) and proposes ways to cut it into tiles
  (plain image processing, no model).
- A small CNN (about 230k weights, 470 KB as float16) reads each tile:
  `public/models/tile-model.{json,bin}`, run by `src/lib/photo/classifier.ts` (no ML runtime).
  Among the proposed cuts, the one it reads with most confidence wins. A tile is flagged as doubtful
  when a close rival cut reads it differently, when its confidence is below 0.97, or when the 4-copy
  limit pushed it off its best reading (`isDoubtful` in `src/lib/photo/recognize.ts`).

The classifier is trained only on synthetic images, built from the CC0 tile art of
[FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) (Regular
and Black sets, red fives) and from a procedural set: man and honour tiles in ten Japanese fonts
(gothic, mincho, brush-like), pin and sou drawn from circles and sticks in four ring and three stick
styles, varying inks, sometimes a corner index. Each sample is drawn as a physical tile and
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

Fonts (Debian/Ubuntu packages): `fonts-ipafont-gothic fonts-ipafont-mincho fonts-ipaexfont-mincho
fonts-wqy-zenhei fonts-noto-cjk fonts-hanazono fonts-vlgothic`. Missing ones are skipped.

## Evaluate on whole synthetic hands

```bash
mkdir /tmp/hands && /tmp/venv/bin/python hands.py /tmp/hands 60 && /tmp/venv/bin/python torgba.py /tmp/hands
cd ../.. && PHOTO_EVAL=/tmp/hands node_modules/.bin/vitest run src/lib/photo/__tests__/eval.local.test.ts --silent=false
```

Hands are turned up to ±15° (`MAX_TURN`) and 60 % of them are seen at an angle (`MAX_TILT`).
Last run, 60 such hands:

| | tiles right | hands perfect |
|---|---|---|
| automatic outline | 91.9 % | 48/60 |
| true outline (as if the user placed the corners) | 92.3 % | 47/60 |

The doubtful flag (automatic outline) caught 78 % of the wrong tiles and flagged 19 % of the right
ones; the earlier rule, confidence below 0.6, caught 12 %. The remaining errors are tiles the model
reads wrongly with confidence, so the screen says that unflagged tiles can be wrong too.

**These figures are for synthetic photos drawn from the same styles the model trained on.** No real
photo has been measured yet. Physical sets come in many more drawings than these, so expect real
photos to read clearly worse until the model has seen real tiles: a few dozen corrected real photos
would be the next step. `src/lib/photo/__tests__/photo-e2e.test.ts` runs three of the synthetic
photos end to end in CI, to catch regressions in the chain, not to measure accuracy.
