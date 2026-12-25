// Images du catalogue : chaque pizza vue exactement de haut, dans le vrai moteur, puis son contour ramené à un cercle parfait. node scripts/rondes.cjs <id>...
const { chromium } = require('playwright'); const sharp = require('sharp');
const T = 1680, R = 780, SORTIE = 800; // côté du rendu, rayon de la pizza, côté de l'image
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: T, height: T } }); p.on('pageerror', (e) => console.log('ERREUR', e.message));
  await p.goto(`http://localhost:${process.env.PORT || 5190}/?essai&fixe`);
  await p.evaluate(async ([T, R]) => {
    const { creerMoteur } = await import('/src/scene/moteur.js'); const { CARTE } = await import('/src/carte.js');
    document.body.innerHTML = '<canvas style="position:fixed;inset:0;width:100%;height:100%"></canvas>'; document.head.insertAdjacentHTML('beforeend', '<style>html,body{background:none!important}</style>');
    const m = creerMoteur(document.querySelector('canvas'), { transparent: true, ombre: 4096 }); m.taille(T, T, 1); m.habiller(null, { env: 0.66, cle: 2.8, teinte: '#fff8ec', rebond: 0.45 });
    window.voir = async (id) => { const r = CARTE.find((x) => x.id === id); await m.charger(r); m.cadrer({ rayon: R, cx: T / 2, cy: T / 2, pente: 0 }); m.dessiner([{ id, x: 0, angle: r.angle * Math.PI / 180 }]); };
  }, [T, R]);
  for (const id of process.argv.slice(2)) {
    await p.evaluate((i) => voir(i), id);
    const { data: S } = await sharp(await p.screenshot({ omitBackground: true })).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alpha = (x, y) => S[((y | 0) * T + (x | 0)) * 4 + 3];
    let sx = 0, sy = 0, n = 0; for (let y = 0; y < T; y += 2) for (let x = 0; x < T; x += 2) if (alpha(x, y) > 127) { sx += x; sy += y; n++; } const cx = sx / n, cy = sy / n;
    const N = 720, brut = Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI; let r = T * 0.49; while (alpha(cx + Math.cos(a) * r, cy + Math.sin(a) * r) < 128) r -= 0.5; return r; });
    const bord = brut.map((_, i) => { let s = 0, w = 0; for (let k = -10; k <= 10; k++) { const g = Math.exp(-k * k / 24); s += brut[(i + k + N) % N] * g; w += g; } return s / w; });
    const moyen = bord.reduce((a, v) => a + v) / N; const D = Buffer.alloc(T * T * 4);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const dx = x + 0.5 - T / 2, dy = y + 0.5 - T / 2, r = Math.hypot(dx, dy); if (r > R * 1.05) continue;
      const a = ((Math.atan2(dy, dx) / (2 * Math.PI)) * N + N) % N, i = Math.floor(a), f = a - i; const e = (bord[i % N] * (1 - f) + bord[(i + 1) % N] * f) / R; // 1 = déjà rond
      const t = Math.min(1, Math.max(0, (r / R - 0.35) / 0.65)), k = moyen / R + (e - moyen / R) * t * t * (3 - 2 * t); // le cœur ne bouge pas, le bord s'aligne
      const u = cx + dx * k - 0.5, v = cy + dy * k - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0; if (x0 < 0 || y0 < 0 || x0 > T - 2 || y0 > T - 2) continue;
      const q = [0, 0, 0, 0]; for (const [ox, oy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const o = ((y0 + oy) * T + x0 + ox) * 4, al = S[o + 3] * w; q[0] += S[o] * al; q[1] += S[o + 1] * al; q[2] += S[o + 2] * al; q[3] += al; }
      const o = (y * T + x) * 4; if (q[3] > 0) { D[o] = q[0] / q[3]; D[o + 1] = q[1] / q[3]; D[o + 2] = q[2] / q[3]; D[o + 3] = q[3]; }
    }
    await sharp(D, { raw: { width: T, height: T, channels: 4 } }).resize(SORTIE).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(`public/img/ronde-${id}.webp`);
    console.log(id, 'rayon moyen', (moyen / R).toFixed(3), 'écart au cercle', ((Math.max(...bord) - Math.min(...bord)) / moyen * 100).toFixed(1), '% ramené à 0');
  }
  await b.close();
})();
