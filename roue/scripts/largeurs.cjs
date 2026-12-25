// Aucun texte coupé, aucun chevauchement, à toutes les tailles : node scripts/largeurs.cjs <style> [commande] (avec le mode commande allumé)
const { chromium } = require('playwright');
(async () => {
  const id = process.argv[2]; const b = await chromium.launch(); let mal = 0;
  const p = await b.newPage(); if (process.argv[3]) await p.addInitScript(() => { localStorage.setItem('pizza-carte/roue', '{"actif":true}'); localStorage.setItem('pizza-carte.panier', '{"service":"place","lines":[{"id":"regina","qty":2,"without":[],"plus":[]}]}'); }); await p.goto(`http://localhost:${process.env.PORT || 5191}/?essai&fixe&table=iphone${process.env.DEMO ? '&' + process.env.DEMO : ''}#${id}`); await p.waitForFunction('window.__carte?.etat.pret', null, { timeout: 60000 });
  for (const [w, h] of [[320, 568], [360, 640], [390, 673], [390, 844], [430, 932], [768, 1024], [844, 390], [1024, 768], [1440, 900], [1920, 1080]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(120);
    const r = await p.evaluate(() => {
      const c = __carte; const f = []; for (let i = 0; i < 90; i++) c.avancer(1 / 60); if (c.etat.leve !== 1) f.push('texte pas en place'); const W = innerWidth, H = innerHeight;
      const encre = (s) => { const R = [...document.querySelectorAll(s)]; let q = [1e9, 1e9, -1e9, -1e9]; for (const e of R) { const b = e.getBoundingClientRect(); const c = parseFloat(getComputedStyle(e).fontSize); const m = (b.top + b.bottom) / 2; q = [Math.min(q[0], b.left), Math.min(q[1], m - c * 0.42), Math.max(q[2], b.right), Math.max(q[3], m + c * 0.44)]; } return q; };
      for (let k = 0; k < c.CARTE.length; k++) {
        c.roue.p = c.roue.cible = k; c.peindre(); const z = { nom: encre('.noms .la span:not(.mot)'), ing: encre('.garnitures .la span:not(.mot)'), prix: encre('.prix .la span:not(.mot)'), repere: (() => { const b = [...document.querySelectorAll('.repere i')].map((e) => e.getBoundingClientRect()).filter((x) => x.width); if (!b.length) return null; /* masqué sur les petits écrans */ return [b[0].left, Math.min(...b.map((x) => x.top)), b[b.length - 1].right, Math.max(...b.map((x) => x.bottom))]; })() };
        if (!z.repere) delete z.repere;
        const mer = document.querySelector('.verre').getBoundingClientRect(); const nom = c.CARTE[k].nom;
        for (const n in z) { const [a, t, d, u] = z[n]; if (a < 6 || d > W - 6 || t < mer.top + 2 || u > H - 4) f.push(`${nom} ${n} sort ${z[n].map(Math.round)}`); }
        const L = Object.keys(z); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const A = z[L[i]], B = z[L[j]]; if (Math.min(A[2], B[2]) - Math.max(A[0], B[0]) > 0 && Math.min(A[3], B[3]) - Math.max(A[1], B[1]) > 0) f.push(`${nom} ${L[i]}/${L[j]} ${Math.round(Math.min(A[3], B[3]) - Math.max(A[1], B[1]))}px`); }
      }
      { // le menu des familles ne cache ni la flèche, ni le nom du style, ni l'interrupteur, et tient à l'écran
        const B = (q) => document.querySelector(q)?.getBoundingClientRect(), m = B('.familles'); if (m.left < 0 || m.right > W) f.push('menu hors de l’écran'); if (document.querySelector('.familles').scrollWidth > m.width + 1) f.push('menu coupé');
        for (const q of ['.coin .retour', '.enseigne', '.bascule', '.sac', '#site > .ar']) { const x = B(q); if (x?.width && Math.min(x.right, m.right) - Math.max(x.left, m.left) > 1 && Math.min(x.bottom, m.bottom) - Math.max(x.top, m.top) > 1) f.push(`menu sur ${q}`); } }
      if (c.g.plein) { // vue entière : la fiche ne montre plus que le nom, entier, sous la pizza
        c.zoom.z = c.zoom.cible = 1; c.cadrer(); const g = c.g;
        for (let k = 0; k < c.CARTE.length; k++) { c.roue.p = c.roue.cible = k; c.peindre(); const [a, t, d, u] = encre('.noms .la span:not(.mot)'); const nom = c.CARTE[k].nom;
          if (a < 6 || d > W - 6 || u > H - 4) f.push(`${nom} entière sort ${[a, t, d, u].map(Math.round)}`); const V = document.querySelector('.verre').getBoundingClientRect(), B = document.querySelector('.poignee').getBoundingClientRect(); if (V.top < g.cy + g.rayon * 1.02) f.push(`${nom} : la fiche touche la pizza`); if (t < B.bottom - 6) f.push(`${nom} sous la poignée`); if (t < g.cy + g.rayon * 1.03) f.push(`${nom} touche la pizza`); if (g.cy - g.rayon * 1.04 < 12 || getComputedStyle(document.querySelector('.enseigne')).visibility !== 'hidden' || g.rayon * 1.03 > W / 2) f.push('pizza trop grande');
          if (+getComputedStyle(document.querySelector('.garnitures')).opacity || +getComputedStyle(document.querySelector('.prix')).opacity) f.push(`${nom} fiche visible`); }
        c.zoom.z = c.zoom.cible = 0; c.cadrer();
      }
      const visible = Math.round((c.g.horizon - c.g.cy + c.g.rayon) / (2 * c.g.rayon) * 100), voisine = Math.round(W / 2 - 1.1 * c.g.rayon);
      return { m: c.g.mesure, f, visible, voisine };
    });
    mal += r.f.length; console.log(id, `${w}x${h}`, `pizza visible à ${r.visible} %, voisines ${r.voisine}px, nom ${r.m.corps} ingrédients ${r.m.taille}`, r.f.length ? r.f.slice(0, 5).join(' | ') : 'ok');
  }
  await b.close();
})();
