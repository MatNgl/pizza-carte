// Images du choix : une bande (téléphone) et une colonne (ordinateur) par style, rendues par le vrai moteur. node scripts/vitrines.cjs <style>
const { chromium } = require('playwright'); const sharp = require('sharp');
(async () => {
  const id = process.argv[2]; const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [f, W, H, geo] of [['bande', 430, 200, { cx: 325, cy: 118, rayon: 122, pas: 3000 }], ['colonne', 460, 1000, { cx: 230, cy: 400, rayon: 262, pas: 3000 }]]) {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
    await p.goto(`http://localhost:${process.env.PORT || 5190}/?essai#${id}`); await p.waitForFunction('window.__toutPret && window.__carte.etat.pret', null, { timeout: 60000 });
    await p.addStyleTag({ content: '#mer,.enseigne,.coin{display:none}' });
    await p.evaluate((geo) => { const c = __carte; const s = c.STYLES.find((s) => s.id === c.etat.style); const f = s.composer; s.composer = (W, H) => ({ ...f.call(s, W, H), ...geo }); s.composer.call = undefined;
      const m = c.moteur, d = m.dessiner; m.dessiner = () => {}; for (let i = 0; i < 200; i++) c.avancer(1 / 60); m.dessiner = d; const k = c.CARTE.findIndex((r) => r.id === s.vitrine); c.roue.p = c.roue.cible = k; dispatchEvent(new Event('resize')); }, geo);
    await p.waitForTimeout(1500);
    await sharp(await p.screenshot()).webp({ quality: 80, effort: 6 }).toFile(`public/img/${f}-${id}.webp`); await p.close();
  }
  await b.close(); console.log(id);
})();
