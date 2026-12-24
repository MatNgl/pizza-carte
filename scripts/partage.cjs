// Images d’aperçu des liens. node scripts/partage.cjs <port de vite> -> public/partage/<page>.jpg, et l’icône d’écran d’accueil
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const out = path.join(__dirname, '../public/partage'); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } }); const pb = [];
  p.on('response', (r) => { if (r.status() > 399) pb.push(`${r.status()} ${r.url()}`); });
  await p.goto(`http://localhost:${process.argv[2]}/scripts/partage.html`, { waitUntil: 'networkidle' });
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  for (const id of await p.evaluate(() => [...document.querySelectorAll('section')].map((s) => s.id))) {
    if (id === 'icone') { await p.locator('#icone').screenshot({ path: path.join(out, '../icone-180.png') }); continue; }
    const f = path.join(out, `${id}.jpg`); await p.locator(`#${id}`).screenshot({ path: f, type: 'jpeg', quality: 86 }); console.log(id, Math.round(fs.statSync(f).size / 1024), 'Ko');
  }
  await b.close(); if (pb.length) { console.error(pb.join('\n')); process.exit(1); }
})();
