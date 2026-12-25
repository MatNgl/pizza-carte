// Une version de chaque pizza par visite : la même dans la roue, le catalogue et après rechargement ; les images et la commande gardent la référence.
// node scripts/versions.cjs [adresse du site]
const { chromium } = require('playwright');
(async () => {
  const U = process.argv[2] ?? `http://localhost:${process.env.PORT || 5191}/`; const f = [], vrai = (ok, q) => { if (!ok) f.push(q); };
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const visite = async () => { const c = await b.newContext({ viewport: { width: 390, height: 673 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); const p = await c.newPage(); p.lus = []; p.on('pageerror', (e) => f.push(e.message)); p.on('request', (r) => { const m = /layouts\/(\w+)\.json/.exec(r.url()); if (m) p.lus.push(m[1]); }); return [c, p]; };
  const roue = (p) => p.evaluate(() => Object.fromEntries(__carte.CARTE.filter((r) => !r.plat).map((r) => [r.id, r.version]))), cat = (p) => p.evaluate(() => Object.fromEntries(__catalogue.CARTE.filter((r) => !r.plat).map((r) => [r.id, r.version])));
  // plusieurs visites : les versions varient (les images fixes suffisent, on ne lit que le tirage)
  const vues = {}; for (let i = 0; i < 24; i++) { const [c, p] = await visite(); await p.goto(`${U}?fixe`); for (const [k, v] of Object.entries(await roue(p))) (vues[k] ??= new Set()).add(v); await c.close(); }
  // une visite complète, en 3D
  const [c, p] = await visite(); await p.goto(`${U}#lume`); await p.waitForFunction('window.__toutPret && __carte.etat.pret', null, { timeout: 170000 }); const v = await roue(p); vrai(p.lus.length === 3 && /* de l'autre côté, ce sont des plats : ils n'ont pas de pose */ p.lus.every((x) => Object.values(v).includes(x)), `au départ, la première pizza et deux voisines de chaque côté, dans les versions tirées : ${p.lus}`); for (let k = 1; k < 8; k++) await p.evaluate((k) => { const c = __carte; c.roue.p = c.roue.cible = k; c.peindre(); return c.approcher(); }, k); vrai(p.lus.length === 8 && Object.values(v).every((x) => p.lus.includes(x)), `la roue ne montre pas les versions tirées, une fois chacune : ${p.lus}`);
  await p.reload(); vrai(JSON.stringify(await roue(p)) === JSON.stringify(v), 'un rechargement change la version');
  const id = Object.keys(v).find((k) => vues[k].size > 1) ?? 'tonno'; await p.goto('about:blank'); p.lus.length = 0; /* la roue rechargée demande encore sa première pizza : on la quitte avant de compter */ await p.goto(`${U}catalogue.html#lume/${id}`); vrai(JSON.stringify(await cat(p)) === JSON.stringify(v), 'le catalogue tire une autre version'); await p.waitForFunction('__catalogue.etat.vive', null, { timeout: 90000 }); vrai(p.lus.join() === v[id], `la vue 3D montre ${p.lus}`);
  vrai(await p.evaluate(() => [...document.querySelectorAll('.pizza')].every((i) => /ronde-[a-z_]+\.webp/.test(i.src))), 'les images ne montrent pas la référence'); await p.waitForFunction('__catalogue.vue.versPente > 0', null, { timeout: 20000 }); await c.close();
  // une alternative qui ne se charge pas : la référence la remplace
  if (vues[id].size > 1) { const [c2, q] = await visite(); await q.route(/layouts\/\w+_\d+\.json/, (r) => r.abort()); await q.goto(`${U}catalogue.html?version=2#lume/${id}`); await q.waitForFunction('__catalogue.etat.vive', null, { timeout: 120000 }); vrai(q.lus.at(-1) === (await q.evaluate((i) => __catalogue.CARTE.find((r) => r.id === i).pose, id)), `secours : ${q.lus}`); await c2.close(); }
  console.log(Object.entries(vues).map(([k, s]) => `${k} : ${[...s].sort().join(' ')}`).join('\n')); console.log(f.length ? f : 'OK'); await b.close();
})();
