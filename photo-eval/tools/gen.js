const { chromium } = require('playwright');
const fs = require('fs');
const EV = '/tmp/claude-0/s/027021708966/scratchpad/ev';
const SVG = '/tmp/claude-0/s/027021708966/scratchpad/mj/public/tiles';
const FL = EV + '/fluffy/Regular';
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const code = (t) => `${(t % 9) + 1}${'mpsz'[Math.floor(t / 9)]}`;
function randHand() { const wall = []; for (let t = 0; t < 34; t++) for (let k = 0; k < 4; k++) wall.push(t);
  const h = []; for (let i = 0; i < 14; i++) h.push(wall.splice(Math.floor(rnd() * wall.length), 1)[0]); return h; }
const N = Number(process.env.N || 60);
(async () => {
  const b = await chromium.launch();
  // 1) The app's own analysis screen, full-screen screenshots.
  for (const [name, vp, dpr, n] of [['app_phone', { width: 390, height: 844 }, 3, N], ['app_desk', { width: 1280, height: 800 }, 1, Math.round(N * 0.7)]]) {
    fs.mkdirSync(`${EV}/${name}`, { recursive: true });
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dpr, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); await p.goto('http://localhost:3999/');
    await p.getByRole('tab', { name: /Analizar/ }).click();
    const labels = {};
    for (let i = 0; i < n; i++) {
      const h = randHand();
      await p.evaluate((h) => localStorage.setItem('nanikiru:analyze', JSON.stringify(h)), h);
      await p.reload(); await p.waitForSelector('.felt .tile'); await p.waitForTimeout(250);
      const rects = await p.$$eval('.felt .tile', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
      const x0 = Math.min(...rects.map((r) => r[0])), y0 = Math.min(...rects.map((r) => r[1]));
      const x1 = Math.max(...rects.map((r) => r[0] + r[2])), y1 = Math.max(...rects.map((r) => r[1] + r[3] + 7));
      const f = `s${String(i).padStart(3, '0')}.png`;
      await p.screenshot({ path: `${EV}/${name}/${f}` });
      const sorted = h.slice(0, 13).sort((a, b) => a - b);
      labels[f] = { codes: [...sorted, h[13]].map(code), box: [x0, y0, x1 - x0, y1 - y0].map((v) => Math.round(v * dpr)), size: [vp.width * dpr, vp.height * dpr], tiles: rects.length };
    }
    fs.writeFileSync(`${EV}/${name}/labels.json`, JSON.stringify(labels));
    await ctx.close();
  }
  // 2) Clean rows on a transparent background, for the photo-like conditions.
  const ctx = await b.newContext({ viewport: { width: 1400, height: 300 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const svgCache = {};
  const svgOf = (file) => (svgCache[file] ??= 'data:image/svg+xml;base64,' + fs.readFileSync(file).toString('base64'));
  const UNI = { m: 0x1f007, s: 0x1f010, p: 0x1f019 }; const UNIZ = [0x1f000, 0x1f001, 0x1f002, 0x1f003, 0x1f006, 0x1f005, 0x1f004];
  for (const set of ['app', 'red', 'uni']) {
    fs.mkdirSync(`${EV}/rows_${set}`, { recursive: true });
    const labels = {};
    for (let i = 0; i < N; i++) {
      const h = randHand(); const sorted = [...h.slice(0, 13).sort((a, b) => a - b), h[13]];
      let codes = sorted.map(code);
      if (set === 'red') { // make one or two fives red
        let any = false;
        codes = codes.map((c) => { if (c[0] === '5' && c[1] !== 'z' && (!any || rnd() < 0.5)) { any = true; return '0' + c[1]; } return c; });
        if (!any) { codes[3] = '0p'; }
      }
      const faces = codes.map((c) => {
        if (set === 'uni') { const n = c[0] === '0' ? 5 : +c[0]; const cp = c[1] === 'z' ? UNIZ[n - 1] : UNI[c[1]] + n - 1;
          return `<span class="u">${String.fromCodePoint(cp)}</span>`; }
        let file;
        if (set === 'app') file = `${SVG}/${c}.svg`;
        else { const n = c[0]; const nm = { m: 'Man', p: 'Pin', s: 'Sou' }[c[1]]; const HZ = ['Ton', 'Nan', 'Shaa', 'Pei', 'Haku', 'Hatsu', 'Chun'];
          file = c[1] === 'z' ? `${FL}/${HZ[+n - 1]}.svg` : n === '0' ? `${FL}/${nm}5-Dora.svg` : `${FL}/${nm}${n}.svg`; }
        return `<img src="${svgOf(file)}">` + (c === '5z' && set === 'app' ? '<i class="hk"></i>' : '');
      });
      const tw = 72;
      const html = `<style>body{margin:0;background:transparent}#r{display:inline-flex;gap:2px;padding:20px 20px 30px}
        .t{position:relative;width:${tw}px;aspect-ratio:3/4;border-radius:14%;background:#fbf7ec;box-shadow:0 -1px 0 #fff inset,0 3px 0 #d8cfb9,0 7px 0 #e8a33a,0 10px 10px -2px rgb(0 0 0/45%)}
        .t img{position:absolute;inset:8%;width:84%;height:84%}.hk{position:absolute;inset:22% 24%;border:2px solid rgb(3 105 161/.7);border-radius:8%}
        .u{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:FreeSerif;font-size:${tw * 1.25}px;line-height:1;color:#111}
        .d{margin-left:${Math.round(tw * 0.35)}px}</style>
        <div id="r">${faces.map((f, k) => `<div class="t${k === 13 ? ' d' : ''}">${f}</div>`).join('')}</div>`;
      await p.setContent(html); await p.waitForTimeout(50);
      const rects = await p.$$eval('.t', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
      const rr = await p.locator('#r').boundingBox();
      const f = `r${String(i).padStart(3, '0')}.png`;
      await p.locator('#r').screenshot({ path: `${EV}/rows_${set}/${f}`, omitBackground: true });
      const x0 = rects[0][0] - rr.x, y0 = rects[0][1] - rr.y, x1 = rects[13][0] + rects[13][2] - rr.x, y1 = rects[0][1] + rects[0][3] + 7 - rr.y;
      labels[f] = { codes, box: [x0, y0, x1 - x0, y1 - y0].map(Math.round) };
    }
    fs.writeFileSync(`${EV}/rows_${set}/labels.json`, JSON.stringify(labels));
  }
  await b.close();
})();
