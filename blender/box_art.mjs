// Lid artwork: one ink, drawn as SVG, set in Anybody (OFL, node_modules). node box_art.mjs out.png [px]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))); const require = createRequire(root + '/package.json');
const { chromium } = require('playwright'); const out = process.argv[2], px = +(process.argv[3] || 2048);
const font = fs.readFileSync(root + '/node_modules/@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2').toString('base64');
const P = (r, a, cx = 500, cy = 590) => [cx + r * Math.cos(a), cy - r * Math.sin(a)].map((v) => v.toFixed(1)).join(' ');
let s = '';
// heat rays: tapered woodcut wedges, alternating long and short
const N = 37; for (let i = 0; i <= N; i++) { const a = Math.PI * (i / N), l = i % 2 ? 340 : 304, w = 0.021 + 0.004 * Math.sin(i * 2.3);
  const lim = l + 88 * Math.cos(a) ** 2; s += `<path d="M${P(262, a - w * .35)}L${P(lim, a - w)}L${P(lim + 9, a)}L${P(lim, a + w)}L${P(262, a + w * .35)}Z"/>`; }
// dome: outer ring of voussoirs
const V = 15; for (let i = 0; i < V; i++) { const a0 = Math.PI * i / V + .012, a1 = Math.PI * (i + 1) / V - .012; const j = 3 * Math.sin(i * 5.1);
  s += `<path d="M${P(172, a0)}A172 172 0 0 0 ${P(172, a1)}L${P(244 + j, a1)}A244 244 0 0 1 ${P(244 + j, a0)}Z"/>`;
  for (let k = 0; k < 3; k++) { const b = a0 + (a1 - a0) * (.28 + .22 * k); s += `<path class="k" stroke-width="2.6" d="M${P(186 + 6 * k, b)}L${P(206 + 9 * ((i + k) % 3), b)}"/>`; } }
// mouth
s += `<path d="M${P(158, 0)}A158 158 0 0 0 ${P(158, Math.PI)}L342 622L658 622Z"/>`;
// flames: paper-coloured, with ink cores
const fl = (x, y, k, f = 1) => `<g transform="translate(${x} ${y}) scale(${k * f} ${k})">
 <path class="p" d="M0 0C-44 -4 -62 -38 -50 -72C-43 -92 -24 -104 -22 -132C-21 -146 -26 -158 -30 -166C2 -156 20 -130 17 -100C25 -106 30 -117 30 -130C52 -106 64 -76 58 -46C53 -18 32 -1 0 0Z"/>
 <path d="M2 -8C-22 -11 -32 -32 -24 -52C-18 -66 -4 -74 -3 -96C16 -80 20 -64 14 -48C21 -51 25 -57 27 -65C38 -44 32 -12 2 -8Z"/>
 <path class="p" d="M3 -12C-9 -14 -13 -26 -7 -36C-3 -43 3 -46 5 -56C15 -44 19 -18 3 -12Z"/></g>`;
s += fl(436, 584, .62) + fl(566, 584, .66, -1) + fl(500, 586, .92);
// logs
s += `<g class="p2"><path d="M385 588L600 574L603 592L388 606Z"/><path d="M400 574L612 590L610 607L398 592Z"/></g><circle class="p" cx="607" cy="598.500" r="9.500"/><circle cx="607" cy="598.500" r="4.200"/><circle class="p" cx="386" cy="597" r="9.500"/><circle cx="386" cy="597" r="4.200"/>`;
// hearth
s += `<path d="M226 632H774V650H226Z"/>`; for (let i = 0; i < 9; i++) s += `<path d="M${240 + i * 58.5} 657h50v20h-50z"/>`;
const html = `<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-stretch:50% 150%}
body{margin:0;background:#fff}svg{display:block}text{font-family:A;font-weight:900;font-stretch:150%}.p{fill:#fff}.p2 path{fill:#fff;stroke:#000;stroke-width:5}.k{stroke:#fff;fill:none;stroke-linecap:round}</style>
<svg width="${px}" height="${px}" viewBox="0 0 1000 1000">${s}
<text id="t1" x="0" y="0">BRACE</text><text id="t2" x="0" y="0">VIVA</text><text id="t3" style="font-weight:700;font-stretch:125%" x="0" y="0">Pizzeria au feu de bois</text></svg>
<script>document.fonts.load('900 100px A').then(()=>document.fonts.ready).then(()=>{
 const fit=(id,x,y,w,h)=>{const t=document.getElementById(id);t.setAttribute('font-size',100);const b=t.getBBox();
  const c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(t).font;const m=c.measureText(t.textContent);
  const cap=100*.7;const sx=w/b.width,sy=h/cap;t.setAttribute('transform','translate('+(x-b.x*sx)+' '+(y+h)+') scale('+sx+' '+sy+')')};
 fit('t1',62,62,876,150);fit('t2',62,716,876,150);fit('t3',62,896,876,41);document.title='ok'})</script>`;
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: px, height: px } });
await pg.setContent(html); await pg.waitForFunction(() => document.title === 'ok'); await pg.waitForTimeout(200);
await pg.screenshot({ path: out }); await b.close(); console.log('art', out);
