// Le menu des familles et les plats, dans la roue puis la vue de haut : aller à chaque famille, tous les produits en 3D, ajouter un plat, prix à emporter, commande mélangée.
// node roue/scripts/familles.cjs <style> [adresse du site]
const { chromium } = require('playwright');
(async () => {
  const [s, U = `http://localhost:${process.env.PORT || 5191}/`] = process.argv.slice(2), f = [], vrai = (ok, q) => { if (!ok) f.push(q); };
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: 390, height: 673 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await c.newPage();
  p.on('pageerror', (e) => f.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|KHR_parallel/.test(m.text()) && f.push(m.text().slice(0, 200))); p.on('response', (r) => r.status() >= 400 && f.push(`${r.status()} ${r.url()}`));
  const lire = (q) => p.evaluate((q) => document.querySelector(q)?.textContent.replace(/\s/g, ' ').trim() ?? null, q), menu = (n) => p.locator('.familles button', { hasText: n });
  await p.goto(`${U}?version=1#${s}`); await p.waitForFunction('window.__carte?.etat.leve === 1 && !__carte.etat.tourne', null, { timeout: 90000 }); if (await p.getAttribute('.bascule', 'aria-checked') !== 'true') await p.tap('.bascule'); vrai(await lire('.familles [aria-current]') === 'Pizze', 'la roue ne s’ouvre pas sur les pizzas');
  for (const [nom, id] of [['Bevande', 'spritz'], ['Antipasti', 'burrata'], ['Dolci', 'tiramisu'], ['Pasta', 'spaghetti']]) {
    await menu(nom).tap(); await p.waitForFunction((id) => { const c = __carte, n = c.CARTE.length; return c.CARTE[((c.roue.cible % n) + n) % n].id === id && !c.etat.tourne && c.roue.p === c.roue.cible; }, id, { timeout: 60000 }).catch(() => f.push(`${nom} ne mène pas à ${id}`));
    vrai(await lire('.familles [aria-current]') === nom, `menu : ${await lire('.familles [aria-current]')} au lieu de ${nom}`); vrai(await p.isHidden('#perso'), `${id} se personnalise`); await p.tap('#mer .rangee button'); await p.waitForTimeout(700);
  }
  vrai(await lire('.sac b') === '4', `sac ${await lire('.sac b')}`); await p.tap('.sac'); await p.waitForTimeout(400); const T = async (i) => { await p.tap(`.mode label:nth-of-type(${i})`); await p.waitForTimeout(150); return lire('.total .chiffre'); };
  vrai(await T(1) === '39,50 €', `sur place ${await lire('.total .chiffre')}`); vrai(await T(2) === '39,50 €', `à emporter, un plat ne baisse pas : ${await lire('.total .chiffre')}`); vrai(await p.evaluate(() => [...document.querySelectorAll('.lignes img')].every((i) => i.complete && i.naturalWidth > 0)), 'une image manque au panier');
  await p.fill('#champ-nom', 'Lucie'); await p.tap('.bouton[type=submit]'); await p.waitForTimeout(300); vrai(/^Commande à venir chercher/.test(await lire('.quand p')), await lire('.quand p')); await p.tap('.bouton.large');
  await p.goto(`${U}catalogue.html?version=1#${s}`); await p.waitForSelector('.rayon'); vrai(await p.locator('.article').count() === 17 && await p.locator('.rayon').count() === 5, 'la carte n’est pas complète'); await menu('Dolci').tap(); await p.waitForTimeout(1300); vrai(await lire('.familles [aria-current]') === 'Dolci', 'le menu ne suit pas le défilement');
  for (const id of ['tiramisu', 'panna_cotta', 'spritz', 'coca_cola', 'burrata', 'tagliere', 'bruschette', 'spaghetti', 'lasagne']) { await p.evaluate((h) => { location.hash = h; }, `#${s}/${id}`); await p.waitForFunction((id) => __catalogue.etat.ouverte === id && __catalogue.etat.vive, id, { timeout: 60000 }).catch(() => f.push(`${id} : pas de 3D`)); vrai(await p.isHidden('#composer'), `${id} se personnalise`); }
  console.log(s, f.length ? [...new Set(f)].slice(0, 12).join('\n   ') : 'OK'); await b.close();
})().catch((e) => { console.log('ARRÊT', e.message.slice(0, 400)); process.exit(1); });
