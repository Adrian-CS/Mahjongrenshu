# Tile model for photo input

The "Desde foto" button in Analizar reads a hand from a photo on the device. Two parts:

- `src/lib/photo/split.ts` proposes outlines of the hand (turned up to ±25°): the row of tile faces
  as four fitted edge lines (so perspective too), that row lengthened over tile texture at its ends,
  and the band of most texture. The user can move the four corners. The outline is warped upright
  and cut into tiles in a few candidate ways (plain image processing, no model).
- A small CNN (about 230k weights, 470 KB as float16) reads each tile:
  `public/models/tile-model.{json,bin}`, run by `src/lib/photo/classifier.ts` (no ML runtime).
  Among the proposed outlines and cuts, the one it reads with most confidence wins (`locate`). A tile
  is flagged as doubtful when its probability mixed over the likely cuts is below 0.8, or when the
  4-copy limit pushed it off its best reading (`isDoubtful` in `src/lib/photo/recognize.ts`).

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

`MAX_TURN`, `MIN_TILT`, `MAX_TILT`, `TILT_SHARE`, `SEED`, `OBJECTS` (things on the table), `HUE`
(tiles in turned hues with thicker strokes, a drawing the model has not seen) and `RED` (many red
fives) choose the set. Last runs,
automatic outline (the outline the app proposes, no corner moved):

| set | tiles right | hands perfect | doubtful flag: wrong tiles caught · right tiles flagged |
|---|---|---|---|
| no turn, no perspective (`MAX_TURN=0 MAX_TILT=0`, 40) | 94.5 % | 33/40 | 65 % · 9 % |
| strong perspective (`MAX_TURN=0 MIN_TILT=0.12 MAX_TILT=0.25 TILT_SHARE=1`, 40) | 93.2 % | 30/40 | 40 % · 13 % |
| turn up to 15°, 60 % with perspective (defaults, 60) | 92.6 % | 51/60 | 45 % · 11 % |
| objects on the table (`OBJECTS=1`, 60) | 95.4 % | 50/60 | 56 % · 11 % |
| many red fives, at an angle (`RED=1 MAX_TURN=5 MIN_TILT=0.08 MAX_TILT=0.22 TILT_SHARE=1`, 60) | 94.6 % | 47/60 | 73 % · 13 % |
| unseen drawing, at an angle (`HUE=1`, same camera, 60) | 43.6 % | 1/60 | 51 % · 23 % |
| screenshots of this app's practice screen, desktop and phone (16) | 96.4 % | 8/16 | 0 % · 7 % |
| screenshots of this app's Analizar screen, 1280×800 (42) | 91.3 % | 16/42 | 43 % · 8 % |

The screenshot sets come from scratch scripts (not in the repo) that load hands in the built app.
On the practice screenshots the first automatic outline (texture band only) read 32 %: the board's
frame and the text around it are textured too. Analizar dims the tiles that are not the best
discard and raises the best ones, a look the model has not seen: even with the true outline it reads
97.6 % there. The outline candidates are also checked for plausible tiles: a row must be 4–15 tile
heights long, made of tile-shaped pieces (shadows and tile edges make long flat strips), light tile
faces are tried before dark ones (the art on light tiles lines up as small dark pieces), and a cut
whose tiles are not about 3:4 rules its outline out, as does tile texture right above or below an
outline (a strip across the tiles).

How much the choice of outline costs: picking the best candidate every time (an oracle) would read
89.0 % over the eight sets above against 87.6 % now; with the unseen drawing 47.4 % against 43.6 %,
and 51.5 % with the true outline. Mixing a geometric fit (texture inside against around the outline)
into the classifier's confidence did not help on any of these sets (`cands.local.test.ts` dumps
the candidates' features to try such rules). The unseen drawing is the weak point: the classifier
reads it badly whatever the outline, and its confidence is then a poor guide to the outline too.

**These figures are for synthetic photos drawn from the same styles the model trained on.** No real
photo has been measured yet. Physical sets come in many more drawings than these, so expect real
photos to read clearly worse until the model has seen real tiles: a few dozen corrected real photos
would be the next step. The sets are drawn by the same generator as the training data (new hands,
same tile styles), so they cannot say how the model does on drawings it has not seen.
`src/lib/photo/__tests__/photo-e2e.test.ts` runs three synthetic photos and an app screenshot end to
end in CI, to catch regressions in the chain, not to measure accuracy.
