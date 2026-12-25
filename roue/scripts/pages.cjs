// Captures d'une page locale, en suivant un scénario : node scripts/pages.cjs <sortie> <LxH> <page.html#ancre> [etape...]   (etape : t:<sélecteur>, w:<ms>, js:<code>, c:<nom>)
const { chromium } = require('playwright');
(async () => {
  const [O, t, u, ...etapes] = process.argv.slice(2); const [w, h] = t.split('x').map(Number); const tel = w < 700;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: tel, isMobile: tel, deviceScaleFactor: 1 })).newPage();
  p.on('pageerror', (e) => console.log('ERREUR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)));
  await p.goto(`http://localhost:${process.env.PORT || 5190}/${u}`); await p.waitForTimeout(900);
  for (const e of etapes) { const i = e.indexOf(':'), q = e.slice(0, i), v = e.slice(i + 1); if (q === 't') await p.click(v); else if (q === 'w') await p.waitForTimeout(+v); else if (q === 'js') { const r = await p.evaluate(v); if (r !== undefined) console.log(u, JSON.stringify(r)); } else if (q === 'pleine') { const H = await p.evaluate((s) => document.querySelector(s).scrollHeight, v); await p.setViewportSize({ width: w, height: Math.max(h, H) }); await p.waitForTimeout(400); } else await p.screenshot({ path: `${O}/${v}.png` }); }
  await b.close();
})();
