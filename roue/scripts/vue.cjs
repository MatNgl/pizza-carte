// Captures du site : node scripts/vue.cjs <dossier> <LxH@échelle> <p...>   (p = position de la roue ; « i0.4 » = entrée après 0,4 s)
const { chromium } = require('playwright');
(async () => {
  const [dir, taille, ...ps] = process.argv.slice(2); const [, l, h, k = 1] = taille.match(/(\d+)x(\d+)(?:@([\d.]+))?/).map(Number);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: l, height: h }, deviceScaleFactor: k, hasTouch: l < 700, isMobile: l < 700 });
  p.on('pageerror', (e) => console.log('ERREUR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|parallel_shader/.test(m.text()) && console.log(m.type(), m.text().slice(0, 700)));
  await p.goto(`http://localhost:${process.env.PORT || 5190}/?essai${process.env.Q || ""}#${process.env.STYLE || "controra"}`); await p.waitForFunction('window.__carte?.etat.pret', null, { timeout: 60000 });
  if (ps.some((x) => x[0] !== 'i')) await p.waitForFunction('window.__toutPret || document.body.classList.contains("fixe")', null, { timeout: 60000 });
  let t = 0;
  for (const x of ps) {
    if (x[0] === 'i') { const v = +x.slice(1); await p.evaluate((n) => { for (let i = 0; i < n; i++) { const m = __carte.moteur, d = m.dessiner; if (i < n - 1) m.dessiner = () => {}; __carte.avancer(1 / 60); m.dessiner = d; } }, Math.round((v - t) * 60)); t = v; }
    else await p.evaluate((v) => { const c = __carte; const z = v >= 100 ? 1 : 0; v = z ? v - 100 : v; c.zoom.z = c.zoom.cible = z; c.cadrer(); const m = c.moteur, d = m?.dessiner; if (m) m.dessiner = () => {}; c.roue.p = c.roue.cible = 0; c.roue.v = 0; for (let i = 0; i < 200; i++) c.avancer(1 / 60); if (m) m.dessiner = d; c.roue.p = v; c.peindre(); }, +x);
    await p.screenshot({ path: `${dir}/${process.env.STYLE || "controra"}_${l}_${x}.png` });
  }
  console.log(taille, JSON.stringify(await p.evaluate(() => __carte.g.mesure))); await b.close();
})();
