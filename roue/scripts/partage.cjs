// Les images d'aperçu quand on partage un lien, 1200 × 630, rendues par le vrai moteur. node scripts/partage.cjs   (serveur de développement ouvert)
// La roue : une pizza coupée en sept parts, une par style. Le catalogue : les huit pizzas vues de haut, chacune dans un style.
const { chromium } = require('playwright'); const sharp = require('sharp');
const W = 1200, H = 630, K = 2, U = `http://localhost:${process.env.PORT || 5190}/`;
const PARTS = [['controra', 'regina'], ['ruzzola', 'margherita'], ['tovaglia', 'diavola'], ['lume', 'parma'], ['lido', 'ortolana'], ['nebbia', 'quattro'], ['flipper', 'tonno']];
const CASES = [['controra', 'margherita'], ['ruzzola', 'quattro'], ['lume', 'regina'], ['lido', 'parma'], ['tovaglia', 'diavola'], ['nebbia', 'ortolana'], ['controra', 'tartufo'], ['flipper', 'tonno']];
const enregistrer = async (image, nom) => { for (let q = 88; ; q -= 4) { const b = await image.clone().resize(W, H).jpeg({ quality: q, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer(); if (b.length < 290000 || q < 60) { require('fs').writeFileSync(`public/img/${nom}.jpg`, b); return console.log(nom, `${Math.round(b.length / 1024)} Ko, qualité ${q}`); } } }; // WhatsApp ignore les images trop lourdes
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const part = async ([s, id]) => {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: K }); p.on('pageerror', (e) => console.log(e.message)); await p.goto(`${U}?essai#${s}`); await p.waitForFunction('window.__toutPret && window.__carte.etat.pret', null, { timeout: 170000 });
    await p.addStyleTag({ content: '#mer,.enseigne,.coin,#site::before{display:none!important}' });
    await p.evaluate(([W, H, id]) => { const c = __carte, s = c.STYLES.find((x) => x.id === c.etat.style), f = s.composer; s.composer = (w, h) => ({ ...f(w, h), cx: W / 2, cy: H / 2, rayon: 252, pas: 3000 }); const m = c.moteur, d = m.dessiner; m.dessiner = () => {}; for (let i = 0; i < 200; i++) c.avancer(1 / 60); m.dessiner = d; c.roue.p = c.roue.cible = c.CARTE.findIndex((r) => r.id === id); dispatchEvent(new Event('resize')); }, [W, H, id]);
    await p.waitForTimeout(1200); const i = await p.screenshot(); await p.close(); return i;
  };
  const vues = []; for (let i = 0; i < PARTS.length; i += 2) vues.push(...await Promise.all(PARTS.slice(i, i + 2).map(part)));
  const n = PARTS.length, x = W * K / 2, y = H * K / 2, R = 1700, pt = (a) => `${x + R * Math.cos(a)},${y + R * Math.sin(a)}`, debut = (i) => -Math.PI / 2 + (i - 0.5) * 2 * Math.PI / n;
  const coins = await Promise.all(vues.map((v, i) => sharp(v).ensureAlpha().composite([{ input: Buffer.from(`<svg width="${W * K}" height="${H * K}"><path d="M${x},${y}L${pt(debut(i))} ${pt(debut(i + 0.5))} ${pt(debut(i + 1))}Z"/></svg>`), blend: 'dest-in' }]).png().toBuffer()));
  const coupes = `<svg width="${W * K}" height="${H * K}"><g stroke="#fff" stroke-width="${3.5 * K}">${PARTS.map((_, i) => `<path d="M${x},${y}L${pt(debut(i))}"/>`).join('')}</g></svg>`;
  await enregistrer(sharp(await sharp({ create: { width: W * K, height: H * K, channels: 3, background: '#fff' } }).composite([...coins.map((input) => ({ input })), { input: Buffer.from(coupes) }]).png().toBuffer()), 'partage-roue');

  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: K }); await p.goto(`${U}catalogue.html`);
  await p.evaluate(async (cases) => {
    const { STYLES } = await import('/src/styles/index.js'); const { assiette } = await import('/src/assiettes.js'); const { teindre } = await import('/src/sommaire.js');
    document.querySelector('#sommaire').innerHTML = `<div class="choix" style="display:grid;grid-template:1fr 1fr/repeat(4,1fr);height:${innerHeight}px"></div>`;
    for (const [s, id] of cases) { const a = document.createElement('a'), st = STYLES.find((x) => x.id === s); a.dataset.style = s; teindre(a, st, id); a.style.cssText += ';grid-column:auto;height:auto;padding:0'; a.innerHTML = `<div class="plat" style="--d:206px;left:50%;right:auto;top:50%"><img class="assiette" src="${assiette(st, id)}"><img class="pizza" src="/img/ronde-${id}.webp"></div>`; document.querySelector('.choix').append(a); }
    await Promise.all([...document.images].map((i) => i.decode()));
  }, CASES); await p.waitForTimeout(400); await enregistrer(sharp(await p.screenshot()), 'partage-catalogue'); await b.close();
})();
