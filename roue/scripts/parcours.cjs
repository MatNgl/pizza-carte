// Parcours complet sur la version construite : choix -> style -> glissement -> retour -> autre style ; aucune erreur dans la console.
const { chromium } = require('playwright'); (async () => {
  const O = process.argv[2]; const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 390, height: 673 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); const p = await c.newPage(); const err = [];
  p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|parallel_shader/.test(m.text()) && err.push(m.text())); p.on('response', (r) => r.status() >= 400 && err.push(r.status() + r.url()));
  await p.goto(`http://localhost:${process.env.PORT || 5191}/`); await p.waitForTimeout(700); await p.screenshot({ path: `${O}/som_390.png` });
  await p.waitForFunction('window.__toutPret', null, { timeout: 60000 });
  await p.evaluate(() => { __carte.moteur.dessiner = () => {}; });
  const vu = [];
  for (const s of process.argv[3] ? [process.argv[3]] : ['controra', 'ruzzola', 'lido', 'lume', 'nebbia', 'tovaglia', 'flipper']) {
    await p.tap(`#sommaire a[data-style=${s}]`); await p.waitForFunction(`__carte.etat.style==='${s}' && __carte.etat.leve===1 && !__carte.etat.tourne`, null, { timeout: 30000 });
    const s2 = await c.newCDPSession(p); const T = (type, x) => s2.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 260 }] });
    await T('touchStart', 10); await T('touchMove', 200); await T('touchEnd'); const bord = await p.evaluate('__carte.roue.p'); // bord gauche : au système
    await T('touchStart', 320); for (const x of [280, 230, 180]) { await T('touchMove', x); } await T('touchEnd'); await p.waitForFunction('!__carte.etat.tourne');
    // toucher une voisine l'amène ; toucher le centre l'agrandit ; on glisse aussi en grand ; un second toucher range
    const calme = () => p.waitForFunction('!__carte.etat.tourne'); const etat = () => p.evaluate(() => [__carte.roue.p, __carte.zoom.z]); const suite = [];
    const attendu = async (quoi, x, y, r) => { await p.touchscreen.tap(x, y); await calme(); const e = await etat(); if (String(e) !== String(r)) err.push(`${s} ${quoi} : ${e}, attendu ${r}`); };
    await attendu('voisine droite', 382, 330, [2, 0]); await attendu('voisine gauche', 8, 330, [1, 0]); await attendu('agrandir', 195, 300, [1, 1]);
    await p.screenshot({ path: `${O}/plein_${s}.png` });
    await T('touchStart', 300); for (const x of [260, 200, 150]) await T('touchMove', x); await T('touchEnd'); await calme(); if (String(await etat()) !== '2,1') err.push(`${s} glisser en grand : ${await etat()}`);
    await attendu('ranger', 195, 300, [2, 0]); await attendu('texte', 100, 560, [2, 0]);
    vu.push([s, bord, await p.evaluate(() => [__carte.roue.p, document.querySelector('.noms .la').textContent, document.querySelector('meta[name=theme-color]').content])].join(' '));
    await p.tap(vu.length % 2 ? '.enseigne' : '.coin .retour'); await p.waitForSelector('#sommaire:not([hidden])');
  }
  console.log(vu.join('\n'), '\nerreurs', err); await b.close();
})();
