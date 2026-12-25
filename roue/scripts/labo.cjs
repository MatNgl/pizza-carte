// Photos de contrôle dans le vrai moteur, sans carte graphique : node scripts/labo.cjs <sortie> <côté> <id:deg:zoom:cx:cy>...
const { chromium } = require('playwright');
(async () => {
  const [dir, t, ...vues] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +t, height: +t } });
  p.on('pageerror', (e) => console.log('ERREUR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 600)));
  await p.goto(`http://localhost:${process.env.PORT || 5190}/labo.html?t=${t}`); await p.waitForFunction('window.labo');
  for (const v of vues) {
    const [id, ...n] = v.split(':'); const k = await p.evaluate(([i, a]) => labo.voir(i, ...a), [id, n.map(Number)]);
    await p.screenshot({ path: `${dir}/${v.replace(/:/g, '_')}.png`, omitBackground: true }); console.log(v, k, 'triangles');
  }
  await b.close();
})();
