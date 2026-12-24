// Vues du dessus, fond transparent, rendues par la scène du site : bandes du catalogue et roue de « Giro ».
// node scripts/dessus.cjs <port de vite dev> <dossier> [ids] [paramètres de stage-dev, ex. '&insets=190,190,190,190&props={"table":"table_corso"}']
const { chromium } = require('playwright');
(async () => {
  const [port, out, ids = 'margherita,tonno,regina,quattro,diavola,ortolana,tartufo,parma', extra = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 900, height: 900 } });
  p.on('pageerror', (e) => console.log(e.message));
  await p.goto(`http://localhost:${port}/stage-dev.html?manual=1&bare=1${extra.includes('insets') ? '' : '&insets=20,20,20,20'}&change=serve&bg=transparent${extra}`); await p.waitForFunction('window.__stage');
  for (const id of ids.split(',')) {
    await p.evaluate(async (i) => {
      document.documentElement.style.background = document.body.style.background = 'transparent';
      await __stage.show(i, { mode: 'table' }); const c = __stage.core; c.advance(6, 12);
      c.scene.traverse((o) => { if (o === c.ground?.mesh || o === c.ground) o.visible = false; }); c.fx.steam = 0; c.idleAmount = 0;
      c.rig.cine.pitch = location.search.includes('incline') ? 0 : 90 - c.rig.goal.pitch * 180 / Math.PI; // incline : l'image fixe des appareils sans 3D if (location.search.includes('table-nue')) c.actor.s.visible = 0; // la table seule
      c.dirty = true; c.advance(0.02);
    }, id);
    await p.screenshot({ path: `${out}/${id}.png`, omitBackground: true }); console.log(id);
  }
  await b.close();
})();
