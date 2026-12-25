// Photos de face des boissons, fond transparent, prises par la scène du site sous l’angle où elle les montre (FACE, camera.js) : la photo devient la 3D sans bouger.
// node scripts/face.cjs <port de vite dev> <dossier> <ids>
const { chromium } = require('playwright');
(async () => {
  const [port, out, ids] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 1100 } }); p.on('pageerror', (e) => console.log(e.message));
  await p.goto(`http://localhost:${port}/stage-dev.html?manual=1&bare=1&insets=20,20,20,20&change=quick&bg=transparent`); await p.waitForFunction('window.__stage');
  for (const id of ids.split(',')) {
    await p.evaluate(async (i) => {
      document.documentElement.style.background = document.body.style.background = 'transparent';
      document.querySelectorAll('body > *:not(canvas)').forEach((e) => { e.style.display = 'none'; });
      await __stage.show(i, { mode: 'table' }); const c = __stage.core; c.advance(3, 20);
      c.ground.mesh.visible = false; c.fx.steam = 0; c.idleAmount = 0; c.yaw = 0; c.dirty = true; c.advance(0.02);
    }, id);
    await p.screenshot({ path: `${out}/${id}.png`, omitBackground: true }); console.log(id);
  }
  await b.close();
})();
