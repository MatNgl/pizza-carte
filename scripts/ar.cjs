// Les modèles de « Voir sur ma table » : public/ar/<id>.usdz (iPhone) et <id>.glb (Android), tirés des modèles de la banque tels que la scène les assemble.
// node scripts/ar.cjs <port du serveur de développement> <dossier de sortie> [id...] ; appelé par scripts/ar.sh
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [port, out, ...ids] = process.argv.slice(2); const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 200, height: 200 } }); p.on('pageerror', (e) => console.log('ERREUR', e.message));
  await p.goto(`http://localhost:${port}/stage-dev.html?manual=1&bare=1&quality=high`); await p.waitForFunction('window.__stage');
  for (const id of ids.length ? ids : await p.evaluate(() => __stage.PIZZAS.map((x) => x.id))) {
    const r = await p.evaluate(async (id) => { await __stage.show(id, 'table'); __stage.advance(12); const { exportAR } = await import('/scripts/ar.js'); return exportAR(); }, id);
    for (const k of ['usdz', 'glb']) fs.writeFileSync(`${out}/${id}.${k}`, Buffer.from(r[k], 'base64')); console.log(id, Math.round(r.triangles), 'triangles');
  }
  await b.close();
})();
