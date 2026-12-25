// Toutes les pizzas à la carte, dans une version : chaque ingrédient retiré seul, chaque supplément ajouté, tout retiré. Ce qu'on voit est ce qu'on a demandé,
// l'atelier tient à l'écran, la photo n'est pas vide. node scripts/compositions.cjs <pizza> <version 1 à 6> [adresse du site] [dossier de captures]
const { chromium } = require('playwright');
(async () => {
  const [id, version, U = `http://localhost:${process.env.PORT || 5191}/`, O] = process.argv.slice(2), f = [], vrai = (ok, q) => { if (!ok) f.push(q); }; const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 673 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', (e) => f.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|KHR_parallel/.test(m.text()) && f.push(m.text().slice(0, 200)));
  await p.addInitScript(() => localStorage.setItem('pizza-carte/roue', '{"actif":true}')); await p.goto(`${U}catalogue.html?essai&version=${version}#lido/${id}`); await p.waitForFunction('__catalogue.etat.vive', null, { timeout: 90000 });
  const r = await p.evaluate(async (id) => {
    const c = __catalogue, r = c.CARTE.find((x) => x.id === id), z = c.moteur.pretes.get(id), out = [], compte = () => { const n = {}; for (const x of z.pieces) if (x.la === 1) n[x.ing] = (n[x.ing] ?? 0) + 1; return n; }; const plein = compte();
    const R = r.retirables.map((i) => i.id), S = r.supplements.map((i) => i.id); const essais = [...R.map((i) => [[i], []]), ...S.map((i) => [[], [i]]), [R, []], [R, S.slice(0, 3)], [[R[0]], S.slice(1)], [[], []]];
    for (const [sans, plus] of essais) {
      await z.composer({ sans, plus }); z.finir(); c.dessiner(); const n = compte();
      for (const i of R) if ((n[i] ?? 0) !== (sans.includes(i) ? 0 : plein[i])) out.push(`${sans}/${plus} : ${n[i] ?? 0} ${i}`); for (const i of S) if (plus.includes(i) ? !(n[i] >= 3) : n[i]) out.push(`${sans}/${plus} : ${n[i] ?? 0} ${i}`);
    }
    return { out, noms: [...r.retirables, ...r.supplements].filter((i) => !i.nom).map((i) => i.id), n: essais.length, S, plein };
  }, id); f.push(...r.out); vrai(!r.noms.length, `sans nom : ${r.noms}`);
  await p.tap('#composer'); for (const [w, h] of [[320, 568], [360, 640], [430, 800], [844, 390], [1440, 900], [390, 673]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); f.push(...(await p.evaluate(() => { const B = (e) => e.getBoundingClientRect(), d = document.querySelector('#detail .fiche'), F = B(d), out = []; for (const e of document.querySelectorAll('.puce, .duo button')) { const q = B(e); if (q.left < F.left || q.right > F.right + 0.5 || e.scrollWidth > e.clientWidth + 1) out.push(`${e.textContent} dépasse`); } d.scrollTop = 1e4; if (Math.max(...[...document.querySelectorAll('.puce')].map((e) => B(e).bottom)) > B(document.querySelector('.duo .rangee button')).top) out.push('les boutons cachent une puce'); if (B(document.querySelector('.scene')).height < innerHeight * 0.26) out.push(`pizza trop petite : ${Math.round(B(document.querySelector('.scene')).height)} px`); d.scrollTop = 0; return out; })).map((x) => `${w}x${h} ${x}`)); }
  if (O) { for (const [k, [sans, plus, pente]] of Object.entries({ plus: [[], r.S.slice(0, 3), 0.35], sans: [Object.keys(r.plein).slice(0, 1), r.S.slice(1), 1.0] })) { await p.evaluate(async ([id, sans, plus, pente]) => { const c = __catalogue, z = c.moteur.pretes.get(id); await z.composer({ sans, plus }); z.finir(); Object.assign(c.vue, { angle: 0, va: 0, pente, versPente: pente, zoom: 1.12, versZoom: 1.12 }); c.dessiner(); }, [id, sans, plus, pente]); await p.waitForTimeout(200); await (await p.$('#detail .scene')).screenshot({ path: `${O}/co_${id}_${version}_${k}.png` }); } }
  console.log(id, version, r.n, 'compositions', f.length ? [...new Set(f)].slice(0, 8) : 'OK'); await b.close();
})();
