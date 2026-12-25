// Images des plats, des desserts et des boissons, dans le vrai moteur : l'image ronde de la vue de haut (ronde-<id>.webp) et l'image de secours de la roue (<id>.webp).
// node roue/scripts/plats.cjs [id...], le serveur de développement ouvert (npm run dev:roue -- --port 5190). Les pizzas ont leur propre script : images.sh.
const { chromium } = require('playwright'); const sharp = require('sharp'); const { join } = require('node:path');
const T = 1200, SORTIE = join(__dirname, '../public/img');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: T, height: T } });
  p.on('pageerror', (e) => console.log('ERREUR', e.message)); await p.goto(`http://localhost:${process.env.PORT || 5190}/labo.html?t=${T}`); await p.waitForFunction('window.labo'); await p.addStyleTag({ content: 'html,body{background:none!important}' });
  const ids = process.argv.length > 2 ? process.argv.slice(2) : await p.evaluate(() => labo.CARTE.filter((r) => r.plat).map((r) => r.id));
  for (const id of ids) for (const [nom, rayon, pente, cote] of [[`ronde-${id}`, T * 780 / 1680, 0, 800], [id, T / 2.1, undefined, 1000]]) {
    await p.evaluate(async ([id, rayon, pente, T]) => { const { m } = labo; await m.charger(labo.CARTE.find((r) => r.id === id)); m.cadrer({ rayon, cx: T / 2, cy: T / 2, pente }); m.dessiner([{ id, x: 0, angle: 0 }]); }, [id, rayon, pente, T]);
    await sharp(await p.screenshot({ omitBackground: true })).resize(cote).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(`${SORTIE}/${nom}.webp`); console.log(nom);
  }
  await b.close();
})();
