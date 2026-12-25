// Photo d'une page locale : node scripts/photo.cjs <url> <l> <h> <échelle> <sortie>
const { chromium } = require('playwright');
(async () => { const [u, l, h, k, o] = process.argv.slice(2); const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +l, height: +h }, deviceScaleFactor: +k });
  p.on('pageerror', (e) => console.log('ERREUR', e.message)); await p.goto(u); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); await p.screenshot({ path: o }); await b.close(); })();
