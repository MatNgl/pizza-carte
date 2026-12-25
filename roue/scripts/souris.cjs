// Ordinateur : cliquer une voisine l'amène en roulant, cliquer le centre ne fait rien, glisser à la souris marche. node scripts/souris.cjs <style>
const { chromium } = require('playwright'); (async () => {
  const s = process.argv[2]; const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const err = [];
  p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => m.type() === 'error' && err.push(m.text()));
  await p.goto(`http://localhost:${process.env.PORT || 5191}/#${s}`); await p.waitForFunction('window.__toutPret && window.__carte.etat.pret', null, { timeout: 120000 }); await p.evaluate(() => { __carte.moteur.dessiner = () => {}; }); await p.waitForFunction('__carte.etat.leve === 1 && !__carte.etat.tourne');
  const voir = async (quoi, r) => { await p.waitForFunction('!__carte.etat.tourne'); const e = await p.evaluate(() => [__carte.roue.p, __carte.zoom.z]); if (String(e) !== String(r)) err.push(`${quoi} : ${e}, attendu ${r}`); };
  await p.mouse.move(1380, 400); await p.waitForTimeout(50); if (await p.evaluate(() => getComputedStyle(document.querySelector('#site')).cursor) !== 'pointer') err.push('curseur');
  await p.mouse.click(1380, 400); await voir('suivante', [1, 0]); await p.mouse.click(60, 400); await voir('précédente', [0, 0]); await p.mouse.click(720, 300); await voir('centre', [0, 0]);
  await p.mouse.move(900, 300); await p.mouse.down(); await p.mouse.move(400, 300, { steps: 8 }); await p.mouse.up(); await voir('glisser', [1, 0]);
  console.log(s, err.length ? err : 'OK'); await b.close();
})();
