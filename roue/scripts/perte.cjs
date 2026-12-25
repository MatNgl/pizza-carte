// La carte graphique est réinitialisée (iOS le fait quand la mémoire manque) et vide les images déjà décodées : la pizza doit revenir, jamais noire.
// node scripts/perte.cjs <roue|catalogue> [adresse du site] [dossier de captures]
const { chromium } = require('playwright'); const sharp = require('sharp');
(async () => {
  const [ou, U = `http://localhost:${process.env.PORT || 5191}/`, O] = process.argv.slice(2), f = [], vrai = (ok, q) => { if (!ok) f.push(q); }; const roue = ou === 'roue', M = roue ? '__carte' : '__catalogue';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await (await b.newContext({ viewport: { width: 390, height: 673 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage();
  p.on('pageerror', (e) => f.push(e.message)); p.on('console', (m) => m.type() === 'error' && f.push(m.text().slice(0, 200)));
  await p.addInitScript(() => { window.bitmaps = []; const c = window.createImageBitmap.bind(window); window.createImageBitmap = async (...a) => { const r = await c(...a); window.bitmaps.push(r); return r; }; });
  // clarté moyenne d'un carré au milieu de la pizza : une pâte noire tombe tout en bas
  const clair = async (nom) => { if (!roue) { await p.evaluate(() => { const c = __catalogue; Object.assign(c.vue, { angle: 0, va: 0, vp: 0, vz: 0, pente: 0.66, versPente: 0.66 }); if (c.etat.vive) c.dessiner(); }); await p.waitForTimeout(200); } /* même angle à chaque mesure */ const i = await p.screenshot(); if (O) require('fs').writeFileSync(`${O}/perte_${ou}_${nom}.png`, i); const s = await sharp(i).extract(roue ? { left: 110, top: 240, width: 170, height: 90 } : { left: 110, top: 120, width: 170, height: 90 }).removeAlpha().stats(); return Math.round(s.channels.reduce((a, c) => a + c.mean, 0) / 3); };
  const perdre = () => p.evaluate((M) => { const { renderer, scene } = window[M].moteur; const gl = renderer.getContext(); window.ext ??= gl.getExtension('WEBGL_lose_context'); window.ext.loseContext();
    for (const i of window.bitmaps) i.close(); // iOS vide tout ce qui était décodé : images, textures compressées
    scene.traverse((o) => { for (const m of [o.material ?? []].flat()) for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) for (const x of m[k]?.mipmaps ?? []) if (x.data?.fill) x.data.fill(0); }); }, M);
  const rendre = () => p.evaluate(() => window.ext.restoreContext());
  const remis = async () => { await p.waitForFunction((M) => { const c = window[M]; return !(c.moteur?.perdu ?? false) && !document.querySelector('canvas').hidden && (M === '__carte' ? c.moteur?.pretes.has(c.CARTE[((Math.round(c.roue.p) % 8) + 8) % 8].id) && !c.etat.tourne : c.etat.vive); }, M, { timeout: 90000 }); await p.waitForTimeout(1500); };
  await p.goto(roue ? `${U}?version=1#lume` : `${U}catalogue.html?version=1#lume/regina`); await p.waitForFunction(roue ? 'window.__toutPret && __carte.etat.pret && __carte.etat.leve === 1 && !__carte.etat.tourne' : '__catalogue.etat.vive', null, { timeout: 170000 }); await p.waitForTimeout(roue ? 500 : 6000);
  const avant = await clair('1avant'); await perdre(); await p.waitForTimeout(700); const pendant = await clair('2pendant'); await rendre(); await remis(); const apres = await clair('3apres');
  vrai(pendant > avant * 0.6, `pendant la panne : clarté ${pendant} au lieu de ${avant}`); vrai(Math.abs(apres - avant) < avant * 0.12, `après la panne : clarté ${apres} au lieu de ${avant}`);
  const clartes = [];
  for (let i = 0; i < (roue ? 8 : 3); i++) { // on change de pizza : aucune ne doit être noire
    if (roue) { const k = await p.evaluate('__carte.roue.cible'); await p.evaluate(() => document.querySelector('#apres').click()); await p.waitForFunction((k) => __carte.roue.cible === k + 1 && !__carte.etat.tourne, k, { timeout: 60000 }).catch(() => f.push(`bloquée à ${k}`)); await p.waitForTimeout(500); }
    else { await p.evaluate((i) => { location.hash = `#lume/${['parma', 'tonno', 'quattro'][i]}`; }, i); await p.waitForTimeout(500); await p.waitForFunction('__catalogue.etat.vive', null, { timeout: 60000 }); await p.waitForTimeout(4500); }
    clartes.push(await clair(`4pizza${i}`));
  }
  vrai(clartes.every((c) => c > avant * 0.6), `pizza noire : ${clartes}`);
  console.log(ou, `clarté avant ${avant}, pendant ${pendant}, après ${apres}, puis ${clartes.join(' ')} ; images décodées suivies : ${await p.evaluate('window.bitmaps.length')}`, f.length ? [...new Set(f)].slice(0, 8) : 'OK'); await b.close();
})();
