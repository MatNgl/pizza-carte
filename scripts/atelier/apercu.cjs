// Capture des pizzas dans le vrai moteur 3D, sans carte graphique (le serveur vite doit tourner sur PORT).
// node scripts/atelier/apercu.cjs <dossier> <angle: auto|degrés> <id...>   ->  <dossier>/<id>.png
const { chromium } = require('playwright');
(async () => {
  const [dir, deg, ...ids] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 900, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('ERREUR', e.message));
  await p.goto(`http://localhost:${process.env.PORT || 5173}/stage-dev.html?manual=1&bare=1&insets=20,20,20,20`);
  await p.waitForFunction('window.__stage'); await p.evaluate(() => window.__ready);
  for (const id of ids) {
    await p.evaluate((i) => __stage.show(i, 'table'), id);
    await p.evaluate((d) => { const c = __stage.core; c.advance(12, 20); if (d !== 'auto') { c.rig.user.pitch = d * Math.PI / 180 - c.rig.frame.pitch; c.step(.05); c.fx.steam = 0; c.render(); } }, deg);
    await p.screenshot({ path: `${dir}/${id}.png` }); console.log(id);
  }
  await b.close();
})();
