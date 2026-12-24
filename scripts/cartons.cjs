// Cartons ouverts et fermés, fond transparent, rendus par la scène du site (bandes « La commande », panier, confirmation).
// node scripts/cartons.cjs <port de vite dev> <dossier> <carton> <pizza>
const { chromium } = require('playwright');
(async () => {
  const [port, out, box, id] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 1100 } }); p.on('pageerror', (e) => console.log(e.message));
  const props = encodeURIComponent(JSON.stringify(box === 'box' ? {} : { box }));
  await p.goto(`http://localhost:${port}/stage-dev.html?manual=1&bare=1&change=serve&insets=560,270,130,270&props=${props}&bg=transparent`); await p.waitForFunction('window.__stage');
  await p.evaluate(async (i) => { await __stage.show(i, 'box'); __stage.core.advance(6, 30); }, id);
  for (const [name, lid] of [['ouvert', null], ['ferme', 0]]) {
    await p.evaluate((lid) => {
      document.documentElement.style.background = document.body.style.background = 'transparent';
      document.querySelectorAll('body > *:not(canvas)').forEach((e) => { e.style.display = 'none'; });
      const c = __stage.core; c.ground.mesh.visible = false; c.fx.steam = 0; c.idleAmount = 0; c.rig.cine.pitch = 0.1;
      if (lid !== null) { c.actor.s.lid = lid; c.actor.s.lidFlex = 0; c.actor.s.visible = 0; }
      c.dirty = true; c.advance(0.02);
    }, lid);
    await p.screenshot({ path: `${out}/${box}-${name}.png`, omitBackground: true });
  }
  console.log(box); await b.close();
})();
