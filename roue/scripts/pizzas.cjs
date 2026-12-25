// Chaque pizza en 3D, téléphone et ordinateur, dans une version donnée : tout se charge, rien ne manque, console vide. node scripts/pizzas.cjs <tel|ordi> <version 1 à 6> [adresse du site]
const { chromium } = require('playwright');
(async () => {
  const [ou, version, U = `http://localhost:${process.env.PORT || 5191}/`] = process.argv.slice(2), tel = ou === 'tel'; const f = [], lus = new Set();
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await (await b.newContext(tel ? { viewport: { width: 390, height: 673 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', (e) => f.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|parallel_shader/.test(m.text()) && f.push(m.text())); p.on('requestfailed', (r) => f.push(`échec ${r.url()}`));
  p.on('response', (r) => { if (r.status() >= 400) f.push(`${r.status()} ${r.url()}`); const m = /\/((?:models|contact)\/[^?]+)(\?v=\w+)?$/.exec(r.url()); if (m) { lus.add(m[1]); if (!m[2]) f.push(`sans empreinte : ${m[1]}`); } });
  await p.goto(`${U}?essai&version=${version}#lume`); await p.waitForFunction('window.__toutPret && __carte.etat.pret', null, { timeout: 170000 });
  await p.evaluate(() => { const c = __carte, m = c.moteur, d = m.dessiner; m.dessiner = () => {}; for (let i = 0; i < 260; i++) c.avancer(1 / 60); m.dessiner = d; });
  const r = []; for (let k = 0; k < 8; k++) { await p.evaluate((k) => { const c = __carte; c.roue.p = c.roue.cible = k; return c.approcher(); }, k); r.push(await p.evaluate((k) => { const c = __carte, m = c.moteur, q = c.CARTE[k]; c.peindre(); return [q.id, q.version, m.pretes.has(q.id), m.renderer.info.render.triangles, m.pretes.size]; }, k)); }
  if (r.some(([, , , , n]) => n > (tel ? 5 : 8))) f.push(`trop de pizzas en mémoire : ${r.map((x) => x[4])}`);
  for (const [id, v, prete, t] of r) { if (!prete || t < 50000) f.push(`${id} pas affichée (${t})`); if (v !== (version > 1 ? `${id}_${version}` : id)) f.push(`${id} : version ${v}`); for (const x of [`models/layouts/${v}.json`, `contact/${v}.webp`]) if (!lus.has(x)) f.push(`non lu : ${x}`); }
  if (version == 1) for (const [id] of r) { await p.goto('about:blank'); await p.goto(`${U}catalogue.html?essai#lume/${id}`); await p.waitForFunction('__catalogue.etat.vive', null, { timeout: 90000 }).catch(() => f.push(`${id} ne s'ouvre pas dans le catalogue`)); }
  console.log(ou, 'version', version, r.length, 'pizzas,', lus.size, 'fichiers', f.length ? [...new Set(f)].slice(0, 10) : 'OK'); await b.close();
})();
