// Rasterise the CC0 tile SVGs (face art only; the tile body is drawn by the generator).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
// usage: node render.js <riichi-mahjong-tiles checkout> <out dir>
const SRC = process.argv[2], OUT = process.argv[3];
const MAP = { Man: 'm', Pin: 'p', Sou: 's' };
const HON = { Ton: '1z', Nan: '2z', Shaa: '3z', Pei: '4z', Haku: '5z', Hatsu: '6z', Chun: '7z' };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 300, height: 400 } });
  for (const set of ['Regular', 'Black']) for (const f of fs.readdirSync(path.join(SRC, set))) {
    const base = f.replace('.svg', ''); let code;
    const m = base.match(/^(Man|Pin|Sou)(\d)(-Dora)?$/);
    if (m) code = (m[3] ? '0' : m[2]) + MAP[m[1]]; else code = HON[base];
    if (!code) continue;
    const svg = fs.readFileSync(path.join(SRC, set, f), 'utf8');
    await p.setContent(`<body style="margin:0;background:transparent">${svg.replace('<svg', '<svg id=s style="width:300px;height:400px"')}</body>`);
    await p.locator('#s').screenshot({ path: `${OUT}/${set}-${code}.png`, omitBackground: true });
  }
  await b.close();
})();
