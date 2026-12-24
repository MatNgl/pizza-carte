// Lid artwork of the other styles: one ink on white. node box_art_styles.mjs <nerofumo|corso|giro> out.png [px]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))); const { chromium } = createRequire(root + '/package.json')('playwright');
const [, , style, out, px = '2048'] = process.argv;
const font = (p) => fs.readFileSync(`${root}/node_modules/${p}`).toString('base64');
const P = (r, a, cx = 500, cy = 500) => [cx + r * Math.cos(a), cy - r * Math.sin(a)].map((v) => v.toFixed(2)).join(' ');
const ART = {
  // almost nothing: a hairline frame, the name, one small flame
  nerofumo: { file: '@fontsource/forum/files/forum-latin-400-normal.woff2', svg: `
    <rect x="70" y="70" width="860" height="860" fill="none" stroke="#000" stroke-width="5"/>
    <text x="507" y="546" text-anchor="middle" font-size="122" letter-spacing="14">NEROFUMO</text>
    <path d="M500 330C468 372 452 392 452 418C452 446 473 466 500 466C527 466 548 446 548 418C548 392 532 372 500 330ZM500 392C514 412 522 422 522 434C522 447 512 456 500 456C488 456 478 447 478 434C478 422 486 412 500 392Z" fill-rule="evenodd" transform="translate(0 -40)"/>
    <text x="504" y="640" text-anchor="middle" font-size="34" letter-spacing="9">PIZZERIA DI NOTTE</text>` },
  // the arcades of a corso, seen from the street
  corso: { file: '@fontsource/limelight/files/limelight-latin-400-normal.woff2', svg: (() => {
    let s = '<rect x="60" y="60" width="880" height="880" fill="none" stroke="#000" stroke-width="16"/><rect x="88" y="88" width="824" height="824" fill="none" stroke="#000" stroke-width="5"/>';
    for (let i = 0; i < 5; i++) { const x = 130 + i * 148; s += `<path d="M${x} 560V${336}A74 74 0 0 1 ${x + 148} 336V560H${x + 124}V338A50 50 0 0 0 ${x + 24} 338V560Z"/><path d="M${x + 40} 560V350A34 34 0 0 1 ${x + 108} 350V560Z"/>`; }
    s += '<path d="M112 224H888V246H112ZM112 572H888V584H112ZM112 594H888V600H112Z"/>'; for (let i = 0; i < 24; i++) s += `<rect x="${118 + i * 32.2}" y="196" width="20" height="20"/>`;
    return s + '<text id="fit" data-w="700" x="500" y="776" text-anchor="middle" font-size="200">Corso</text><text x="500" y="858" text-anchor="middle" font-size="44">pizzeria di città</text>'; })() },
  // the wheel of the interface
  giro: { file: '@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2', svg: (() => {
    let s = '<path fill-rule="evenodd" d="M500 60A440 440 0 1 0 500 940A440 440 0 1 0 500 60ZM500 96A404 404 0 1 1 500 904A404 404 0 1 1 500 96Z"/>';
    for (let i = 0; i < 8; i++) { const a = Math.PI / 2 - i * Math.PI / 4; const [x, y] = P(312, a).split(' '); s += `<circle cx="${x}" cy="${y}" r="70"/>`; for (let k = 0; k < 5; k++) { const b = k * 1.257 + i; s += `<circle fill="#fff" cx="${(+x + 36 * Math.cos(b)).toFixed(1)}" cy="${(+y + 36 * Math.sin(b)).toFixed(1)}" r="13"/>`; } }
    return s + '<text x="500" y="560" text-anchor="middle" font-size="196">Giro</text>'; })() },
};
const a = ART[style];
const html = `<style>@font-face{font-family:F;src:url(data:font/woff2;base64,${font(a.file)})}body{margin:0;background:#fff}svg{display:block}text{font-family:F}</style><svg width="${px}" height="${px}" viewBox="0 0 1000 1000">${a.svg}</svg><script>document.fonts.load('100px F').then(()=>{document.title='ok'})</script>`;
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: +px, height: +px } });
await pg.setContent(html); await pg.waitForFunction(() => document.title === 'ok'); await pg.waitForTimeout(150); await pg.screenshot({ path: out }); await b.close();
