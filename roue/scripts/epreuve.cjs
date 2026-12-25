// Épreuve des gestes, en temps réel (l'image 3D est coupée pour garder 60 i/s ; on contrôle ce qu'on lui demande de dessiner).
// node scripts/epreuve.cjs <style> <gauche|droite|interrompu> : dix glissements dans chaque sens, lents, rapides, interrompus ; aucun patinage ; texte accordé.
const { chromium } = require('playwright');
(async () => {
  const id = process.argv[2]; const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 390, height: 673 } }); const err = [];
  p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|parallel_shader/.test(m.text()) && err.push(m.text()));
  await p.goto(`http://localhost:${process.env.PORT || 5191}/#${id}`); await p.waitForFunction('window.__toutPret && window.__carte.etat.pret', null, { timeout: 60000 });
  await p.addStyleTag({ content: '.verre{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' }); const partie = process.argv[3];
  await p.evaluate(() => {
    const c = __carte; window.R = { n: 0, glisse: 0, direct: 0, ecart: 0, max: 0, fautes: [] }; let av = null;
    c.moteur.dessiner = (l) => {
      R.n++; const N = 5;
      for (const v of l) { const r = c.CARTE.find((q) => q.id === v.id); R.glisse = Math.max(R.glisse, Math.abs(v.angle - r.angle * Math.PI / 180 + v.x)); }
      const xs = l.map((v) => v.x).sort((a, b) => a - b); for (let i = 1; i < xs.length; i++) R.ecart = Math.max(R.ecart, Math.abs(xs[i] - xs[i - 1] - 2.1));
      if (av !== null) R.max = Math.max(R.max, Math.abs(c.roue.p - av)); av = c.roue.p;
    };
    window.texte = () => { const o = {}; for (const [k, s] of [['nom', '.noms'], ['ing', '.garnitures'], ['prix', '.prix']]) o[k] = [...document.querySelectorAll(`${s} .ligne.la`)].map((e) => e.textContent); return o; };
  });
  const repos = async () => { await p.waitForFunction('!__carte.etat.tourne && __carte.etat.leve === 1', null, { timeout: 8000 }); };
  await repos(); const ok = (c, m) => { if (!c) err.push(m); };
  const lire = () => p.evaluate(() => ({ p: __carte.roue.p, t: texte(), n: __carte.CARTE.map((r) => r.nom) }));
  const geste = async (dx, pas, attente) => { const x = dx < 0 ? 320 : 80; await p.mouse.move(x, 250); await p.mouse.down(); for (let i = 1; i <= pas; i++) { await p.mouse.move(x + dx * i / pas, 250); if (attente) await p.waitForTimeout(attente); } await p.mouse.up(); };
  const verifier = async (attendu, quoi) => { await repos(); const e = await lire(); const nom = e.n[((attendu % e.n.length) + e.n.length) % e.n.length]; ok(Math.abs(e.p - attendu) < 1e-6, `${quoi} : p=${e.p} attendu ${attendu}`); ok(e.t.nom.length === 1 && e.t.nom[0] === nom && e.t.ing.length === 1 && e.t.prix.length === 1, `${quoi} : texte ${JSON.stringify(e.t.nom)} attendu ${nom}`); };
  let k = 0;
  // 1 pour 1 : la pizza avance d'autant de px que le doigt
  await p.mouse.move(300, 250); await p.mouse.down(); await p.mouse.move(200, 250); const q = await p.evaluate(() => __carte.roue.p * __carte.g.pas); ok(Math.abs(q - 100) < 0.01, `suivi ${q}`);
  await p.waitForTimeout(150); await p.mouse.move(280, 250, { steps: 4 }); await p.waitForTimeout(120); await p.mouse.up(); await verifier(0, 'rappel');
  for (const s of partie === 'gauche' ? [-1] : partie === 'droite' ? [1] : []) for (let i = 0; i < 10; i++) { const lent = i % 2; k -= s; await geste(s * (lent ? 190 : 90), lent ? 10 : 4, lent ? 22 : 8); await verifier(k, `${lent ? 'lent' : 'rapide'} ${s} n°${i}`); }
  // interrompus : rattrapés en plein vol, relancés ou inversés
  if (partie === 'interrompu') for (let i = 0; i < 10; i++) { const s = i < 5 ? -1 : 1; await geste(s * 90, 4, 8); await p.waitForTimeout(60 + 17 * (i % 4)); if (i % 2) { k -= s; await geste(s * 90, 4, 8); } else await geste(-s * 110, 4, 8); await repos(); const e = await lire(); const entier = Math.round(e.p); ok(Math.abs(e.p - entier) < 1e-6 && Math.abs(entier - k) <= 2, `interrompu ${i}: ${e.p}`); k = entier; await verifier(k, `interrompu ${i}`); }
  for (const t of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) { await p.keyboard.press(t); k += t === 'ArrowRight' ? 1 : -1; } await verifier(k, 'clavier');
  const r = await p.evaluate(() => R); const fixe = r.n; await p.waitForTimeout(400); const apres = await p.evaluate(() => R.n);
  ok(r.glisse < 1e-9, `patinage ${r.glisse}`); ok(r.ecart < 1e-9, `écart ${r.ecart}`); ok(apres === fixe, 'redessine au repos');
  const mo = await p.evaluate(() => __carte.moteur.modeles.poids()); console.log(id, partie, err.length ? 'ÉCHEC' : 'OK', `${r.n} images, patinage max ${r.glisse.toExponential(1)} rad, écart ${r.ecart.toExponential(1)}`, JSON.stringify(mo).slice(0, 200), err.slice(0, 6)); await b.close();
})();
