// Où est le téléphone par rapport à la table ? Le gyroscope donne le sens de rotation, l'image donne le reste : on suit une centaine de détails de la table
// d'une image à l'autre, et on cherche la position d'où on les verrait là. La table est le plan y = 0, en mètres.
// Trois choses changent d'un téléphone à l'autre et se mesurent pendant les premières secondes, téléphone en mouvement : ce que voit l'objectif, le retard de
// l'image sur les capteurs (regler), et la distance à la table : l'image dit « deux fois plus loin », l'accéléromètre dit combien de mètres (mesurer).
// Rien ici ne touche à la page : des images en gris, des nombres. Repère de la caméra : x à droite, y en haut, z vers l'arrière.
const R = 4, NIVEAUX = 4, BORD = 7; // demi-fenêtre, étages de la pyramide, marge au bord (px)

/* ---------- quaternions [x, y, z, w] ---------- */
export const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const norme = (q) => { const n = Math.hypot(...q) || 1; return q.map((v) => v / n); };
export const tourner = (q, [x, y, z]) => { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
const petit = (w) => { const n = Math.hypot(...w), s = n > 1e-9 ? Math.sin(n / 2) / n : 0.5; return [w[0] * s, w[1] * s, w[2] * s, Math.cos(n / 2)]; };

/** Résout A x = b, 6 inconnues (A symétrique). */
function resoudre(A, b) {
  const n = 6; for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; if (Math.abs(A[p][i]) < 1e-12) return null; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j < n; j++) A[k][j] -= f * A[i][j]; b[k] -= f * b[i]; } }
  for (let i = n - 1; i >= 0; i--) { for (let j = i + 1; j < n; j++) b[i] -= A[i][j] * b[j]; b[i] /= A[i][i]; } return b;
}
const moitie = ({ d, w, h }) => { const W = w >> 1, H = h >> 1, o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * w + 2 * x; o[y * W + x] = (d[i] + d[i + 1] + d[i + w] + d[i + w + 1]) / 4; } return { d: o, w: W, h: H }; };
const lire = ({ d, w, h }, x, y) => { x = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x; y = y < 0 ? 0 : y > h - 1.001 ? h - 1.001 : y; const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * w + i; return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + w] * (1 - a) + d[k + w + 1] * a) * b; };

const N = (2 * R + 1) ** 2, T = new Float32Array(N), GX = new Float32Array(N), GY = new Float32Array(N);
/** Le même détail dans l'image suivante, en partant d'une estimation. null s'il est perdu. */
function retrouver(avant, apres, x, y, gx, gy) {
  let dx = (gx - x) / 2 ** (NIVEAUX - 1), dy = (gy - y) / 2 ** (NIVEAUX - 1), erreur = 0;
  for (let l = NIVEAUX - 1; l >= 0; l--) {
    const A = avant[l], B = apres[l], px = (x + 0.5) / 2 ** l - 0.5, py = (y + 0.5) / 2 ** l - 0.5; let a = 0, b = 0, c = 0, k = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, k++) { T[k] = lire(A, px + i, py + j); const u = GX[k] = (lire(A, px + i + 1, py + j) - lire(A, px + i - 1, py + j)) / 2, v = GY[k] = (lire(A, px + i, py + j + 1) - lire(A, px + i, py + j - 1)) / 2; a += u * u; b += u * v; c += v * v; }
    const det = a * c - b * b; if (det < 1) { if (!l) return null; dx *= 2; dy *= 2; continue; }
    for (let n = 0; n < 9; n++) {
      let ex = 0, ey = 0, m = 0; for (k = 0; k < N; k++) m += lire(B, px + dx + (k % (2 * R + 1)) - R, py + dy + ((k / (2 * R + 1)) | 0) - R) - T[k]; m /= N; erreur = 0; // m : l'exposition de l'appareil change sans cesse
      for (k = 0; k < N; k++) { const e = lire(B, px + dx + (k % (2 * R + 1)) - R, py + dy + ((k / (2 * R + 1)) | 0) - R) - T[k] - m; ex += e * GX[k]; ey += e * GY[k]; erreur += Math.abs(e); }
      const sx = (c * ex - b * ey) / det, sy = (a * ey - b * ex) / det; dx -= sx; dy -= sy; if (sx * sx + sy * sy < 0.0009) break;
    }
    if (l) { dx *= 2; dy *= 2; }
  }
  const nx = x + dx, ny = y + dy, [{ w, h }] = apres; return erreur / N > 13 || nx < BORD || ny < BORD || nx > w - BORD || ny > h - BORD ? null : [nx, ny];
}

const entre = (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return norme(a.map((v, i) => v * (1 - k) + s * b[i] * k)); };
const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))), ecartement = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** champ : l'angle vu par le grand côté de l'image (radians), hauteur : celle du téléphone au-dessus de la table (m) ; tous deux supposés, le temps de les mesurer. */
export function creerSuivi({ champ = 1.15, hauteur = 0.45 } = {}) {
  let avant = null, points = [], q = null, p = [0, hauteur, 0], qAvant = null, tAvant = null, f = 1, cx = 0, cy = 0, qualite = 0, image = 0, retard = 0.06, manquees = 0, numero = 0, periode = 1 / 30, elanP = [0, 0, 0], tBon = null;
  let regle = false, mesure = null, film = [], clefs = []; const gyro = [], elan = []; // les capteurs, avec leurs heures
  const versCam = (X, Q = q, P = p) => tourner(inv(Q), [X[0] - P[0], X[1] - P[1], X[2] - P[2]]), projeter = ([x, y, z]) => (z > -0.02 ? null : [cx - f * x / z, cy + f * y / z]);
  const rayon = (u, v, Q, F) => tourner(Q, [(u - cx) / F, -(v - cy) / F, -1]);
  /** Le point de la table vu à ce pixel ; null au-dessus de l'horizon ou trop loin. */
  const surTable = (u, v, loin = 7) => { const d = rayon(u, v, q, f); if (d[1] > -0.05) return null; const t = -p[1] / d[1]; return t > loin * p[1] ? null : [p[0] + d[0] * t, 0, p[2] + d[2] * t]; };
  const orientation = (t) => { // le sens du téléphone à cette heure
    const n = gyro.length; if (!n) return null; if (t >= gyro[n - 1].t) return gyro[n - 1].q; let i = n - 1; while (i > 0 && gyro[i - 1].t > t) i--; if (!i) return gyro[0].q; const a = gyro[i - 1], b = gyro[i]; return entre(a.q, b.q, (t - a.t) / (b.t - a.t || 1)); };
  function chercher() { // le détail le plus net de chaque case encore vide
    const { d, w, h } = avant[0], C = 20, NX = (w / C) | 0, NY = (h / C) | 0, pris = new Uint8Array(NX * NY); for (const o of points) pris[Math.min(NY - 1, (o.y / C) | 0) * NX + Math.min(NX - 1, (o.x / C) | 0)] = 1;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      if (pris[j * NX + i]) continue; let max = 260, bx = 0, by = 0;
      for (let y = Math.max(BORD + 1, j * C); y < Math.min(h - BORD - 1, (j + 1) * C); y += 2) for (let x = Math.max(BORD + 1, i * C); x < Math.min(w - BORD - 1, (i + 1) * C); x += 2) {
        let a = 0, b = 0, c = 0; for (let m = -2; m <= 2; m++) for (let n = -2; n <= 2; n++) { const k = (y + m) * w + x + n, u = d[k + 1] - d[k - 1], v = d[k + w] - d[k - w]; a += u * u; b += u * v; c += v * v; }
        const e = (a + c - Math.hypot(a - c, 2 * b)) / 2; if (e > max) { max = e; bx = x; by = y; }
      }
      if (!bx) continue; const X = surTable(bx, by, 5); if (X) points.push({ n: numero++, x: bx, y: by, X, faux: 0 });
    }
  }
  /** Rapproche le « haut » estimé de celui du gyroscope : lui ne dérive pas. */
  const redresser = (g, part) => { const a = tourner(inv(q), [0, 1, 0]), b = tourner(inv(g), [0, 1, 0]), w = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; q = norme(mul(q, petit(w.map((v) => -v * part)))); };

  /** Refait le parcours du début avec un autre objectif et un autre retard, le gyroscope donnant seul la rotation. Les bons réglages sont ceux où tout se superpose. */
  function rejouer(F, R, pas = 1, un = 1) {
    let P = [0, hauteur, 0], cout = 0, n = 0; const Xs = new Map(), route = [];
    for (let k = 0; k < film.length; k += pas) {
      const { t } = film[k], vus = un > 1 ? film[k].vus.filter((o) => o[0] % un === 0) : film[k].vus, Q = orientation(t - R), iQ = inv(Q), ax = tourner(Q, [1, 0, 0]), ay = tourner(Q, [0, 1, 0]), az = tourner(Q, [0, 0, 1]), connus = vus.filter((o) => Xs.has(o[0]));
      for (let tour = 0; tour < 4 && connus.length > 7; tour++) {
        const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0]; let c = 0, m = 0;
        for (const [id, x, y] of connus) {
          const X = Xs.get(id), C = tourner(iQ, [X[0] - P[0], -P[1], X[2] - P[2]]); if (C[2] > -0.05) continue; const iz = 1 / C[2], eu = x - cx + F * C[0] * iz, ev = y - cy - F * C[1] * iz, e = Math.hypot(eu, ev), w = e < 1.5 ? 1 : 1.5 / e; c += Math.min(e, 4) ** 2; m++;
          for (const [r, J] of [[eu, [0, 1, 2].map((i) => F * iz * (ax[i] - az[i] * C[0] * iz))], [ev, [0, 1, 2].map((i) => -F * iz * (ay[i] - az[i] * C[1] * iz))]]) for (let i = 0; i < 3; i++) { b[i] += w * r * J[i]; for (let j = 0; j < 3; j++) A[i][j] += w * J[i] * J[j]; }
        }
        if (tour === 3) { cout += c; n += m; break; } const G = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i < 3 && j < 3 ? A[i][j] : 0) + (i === j ? 1e-3 : 0))), s = resoudre(G, [...b, 0, 0, 0]); if (!s) break; P = [P[0] + s[0], P[1] + s[1], P[2] + s[2]];
      }
      if (P[1] < 0.05) return { cout: 1e9 }; for (const [id, x, y] of vus) if (!Xs.has(id)) { const d = rayon(x, y, Q, F); if (d[1] < -0.12) { const l = -P[1] / d[1]; Xs.set(id, [P[0] + d[0] * l, 0, P[2] + d[2] * l]); } } route.push({ t: t - R, p: P });
    }
    return { cout: n > 120 ? cout / n : 1e9, route, Xs, P };
  }
  let essais = null; // le réglage s'étale sur plusieurs images, pour ne rien bloquer
  function regler() {
    if (!essais) { const tours = film.reduce((m, { t }) => Math.max(m, angle(orientation(t), orientation(film[0].t))), 0); if (film.length < 50 || (tours < 0.12 && film.length < 170)) return; const L = Math.max(cx, cy) + 0.5; essais = { L, reste: [], faits: [] }; for (const c of [0.96, 1.05, 1.14, 1.23, 1.32]) for (const r of [0, 0.04, 0.08, 0.12]) essais.reste.push([L / Math.tan(c / 2), r]); }
    const fin = performance.now() + 4; while (essais.reste.length && performance.now() < fin) { const [F, r] = essais.reste.pop(); essais.faits.push({ F, r, c: rejouer(F, r, essais.fin ? 2 : 3, 2).cout }); } if (essais.reste.length) return;
    const F0 = essais.L / Math.tan(1.15 / 2), note = (e) => e.c * (1 + 0.12 * ((e.F / F0 - 1) / 0.1) ** 2), tri = () => essais.faits.sort((a, b) => note(a) - note(b))[0]; // à égalité, l'objectif le plus courant
    essais.fin = (essais.fin ?? 0) + 1; if (essais.fin === 4) { const m = tri(); essais.garde = m; essais.faits = []; essais.reste.push([m.F * 0.88, m.r], [m.F * 1.13, m.r]); return; } if (essais.fin < 4) { const { F, r } = tri(), k = [0, 1, 0.5, 0.25][essais.fin]; if (essais.fin === 1) essais.faits = []; for (const a of [-0.05, 0, 0.05]) for (const b of [-0.02, 0, 0.02]) if (essais.fin === 1 || a || b) essais.reste.push([F * (1 + a * k), r + b * k]); return; }
    const m = essais.garde, large = Math.min(...essais.faits.map((e) => e.c)); regle = true; // sans rotation, l'image ne dit rien de l'objectif : on garde alors le supposé
    const net = large > m.c * 1.06, F = net ? m.F : f, r = net ? m.r : retard, fin2 = rejouer(F, r); if (fin2.cout > 1e8) return; f = F; retard = r; p = fin2.P; q = orientation(film.at(-1).t - r); clefs = []; elanP = [0, 0, 0]; qAvant = q; points = points.filter((o) => { const X = fin2.Xs.get(o.n); if (X) o.X = X; o.faux = 0; return X; }); film = fin2.route;
  }
  /** Le parcours vu par l'image, dérivé deux fois, contre ce que l'accéléromètre a senti : le rapport des deux donne les mètres. */
  function mesurer() {
    if (film.length < 60 || image % 3) return; const S = 0.1, PAS = 1 / 60, debut = film[0].t, fin = film.at(-1).t, N3 = Math.round(3 * S / PAS);
    const regulier = (L, val) => { const o = []; let i = 0; for (let t = debut; t <= fin; t += PAS) { while (i < L.length - 2 && L[i + 1].t < t) i++; const a = L[i], b = L[i + 1], k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1))), x = val(a), y = val(b); o.push([0, 1, 2].map((n) => x[n] * (1 - k) + y[n] * k)); } return o; };
    const lieu = regulier(film, (o) => o.p), senti = regulier(elan, (o) => o.a), K = [], K2 = []; for (let i = -N3; i <= N3; i++) { const d = i * PAS / S, e = Math.exp(-d * d / 2); K.push(e); K2.push((d * d - 1) * e); }
    // le même lissage des deux côtés : une cloche sur l'accélération, la dérivée seconde de cette cloche sur le parcours
    const nK = K.reduce((a, b) => a + b, 0), m2 = K2.reduce((a, b) => a + b, 0) / nK; for (let i = 0; i < K.length; i++) { K2[i] -= m2 * K[i]; } const n2 = K2.reduce((a, v, i) => a + v * ((i - N3) * PAS) ** 2 / 2, 0);
    const passer = (L, k, n, c) => { const v = [0, 0, 0]; for (let i = -N3; i <= N3; i++) for (let a = 0; a < 3; a++) v[a] += k[i + N3] * (L[c + i][a] - L[c][a] * (k === K2 ? 1 : 0)); return v.map((x) => x / n); };
    const A = [], B = []; for (let c = N3; c < lieu.length - N3; c += 3) { A.push(passer(lieu, K2, n2, c)); B.push(passer(senti, K, nK, c)); } if (A.length < 20) return;
    const moy = (L) => [0, 1, 2].map((i) => L.reduce((s, v) => s + v[i], 0) / L.length), ma = moy(A), mb = moy(B); let aa = 0, bb = 0, ab = 0; for (let k = 0; k < A.length; k++) for (let i = 0; i < 3; i++) { const x = A[k][i] - ma[i], y = B[k][i] - mb[i]; aa += x * x; bb += y * y; ab += x * y; }
    const accord = Math.abs(ab) / Math.sqrt(aa * bb || 1), force = Math.sqrt(bb / A.length), duree = fin - debut; etat = { accord, force, duree, k: Math.abs(ab) / aa };
    if (accord > 0.95 && force > 0.15 && duree > 2.2 || accord > 0.9 && force > 0.1 && duree > 3.5 || accord > 0.8 && force > 0.08 && duree > 7) { const k = Math.sqrt(bb / aa) * 0.5 + Math.abs(ab) / aa * 0.5; if (k * p[1] > 0.12 && k * p[1] < 1.6) { for (const o of points) o.X = o.X.map((v) => v * k); for (const c of clefs) { c.p = c.p.map((v) => v * k); for (const o of c.points) o.X = o.X.map((v) => v * k); } p = p.map((v) => v * k); elanP = elanP.map((v) => v * k); mesure = { k, accord, force }; film = []; } }
    if (film.length > 420) film.splice(0, 60); // toujours pas assez de mouvement : on garde les dernières secondes
  }
  let etat = null;

  /** Cherche la position d'où l'on verrait ces détails là où ils sont. */
  function placer(vus, clef, qg, p0) {
    const tous = clef.length ? [...vus, ...clef] : vus;
    for (let n = 0; n < 7; n++) {
      const A = Array.from({ length: 6 }, () => new Float64Array(6)), b = new Float64Array(6), coupe = n < 3 ? 6 : 2.2;
      for (const o of tous) {
        const c = versCam(o.X), m = projeter(c); if (!m) { o.e = 99; continue; } const eu = o.x - m[0], ev = o.y - m[1]; o.e = Math.hypot(eu, ev); const k = (o.poids ?? 1) * (o.e < coupe ? 1 : o.e > coupe * 4 ? 0 : coupe / o.e); if (!k) continue; const [x, y, z] = c, iz = 1 / z;
        // dérivées de la projection pour un petit déplacement (3) et une petite rotation (3) de la caméra
        const J = (dx, dy, dz) => [-f * (dx * iz - x * dz * iz * iz), f * (dy * iz - y * dz * iz * iz)], D = [J(-1, 0, 0), J(0, -1, 0), J(0, 0, -1), J(0, z, -y), J(-z, 0, x), J(y, -x, 0)];
        for (let i = 0; i < 6; i++) { b[i] += k * (D[i][0] * eu + D[i][1] * ev); for (let j = 0; j < 6; j++) A[i][j] += k * (D[i][0] * D[j][0] + D[i][1] * D[j][1]); }
      }
      const retenue = gyro.length ? (0.7 / 0.005) ** 2 : 40, ecart = mul(inv(qg), q).slice(0, 3).map((v) => 2 * v), glisse = (0.7 / (0.08 * p0[1])) ** 2, dp = tourner(inv(q), [p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]]); // on croit le gyroscope à 0,3° près, et la main ne saute pas
      for (let i = 0; i < 3; i++) { A[i][i] += glisse; b[i] -= glisse * dp[i]; A[i + 3][i + 3] += retenue; b[i + 3] -= retenue * ecart[i]; }
      const s = resoudre(A, b); if (!s || s.some((v) => !Number.isFinite(v))) return false;
      const d = tourner(q, [s[0], s[1], s[2]]); p = [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; q = norme(mul(q, petit([s[3], s[4], s[5]]))); if (Math.hypot(...s) < 1e-5) break;
    }
    return true;
  }
  /** Les vues gardées en mémoire : revenu près de l'une d'elles, on se recale dessus, et ce qui avait glissé revient. */
  const plusProche = (perdu) => { let m = null, d = 1; for (const c of clefs) { const e = Math.max(ecartement(c.p, p) / ((perdu ? 0.6 : 0.3) * p[1]), angle(c.q, q) / (perdu ? 0.35 : 0.24)); if (e < d) { d = e; m = c; } } return m && { c: m, d }; };

  return {
    get pose() { return { q, p }; }, get qualite() { return qualite; }, get points() { return points; }, surTable, get focale() { return { f, cx, cy }; }, get retard() { return retard; }, get regle() { return regle; }, get mesure() { return mesure; }, /** Où en est la mesure, de 0 à 1. */ get avancee() { return mesure ? 1 : regle ? 0.6 + 0.35 * Math.min(1, (etat?.accord ?? 0) / 0.95) : Math.min(0.55, film.length / 90); },
    /** L'orientation du téléphone (y en haut) et son accélération sans la pesanteur, dans ce même repère ; t en secondes, même horloge que les images. */
    capter(t, g) { gyro.push({ t, q: g }); if (gyro.length > 900) gyro.splice(0, 200); }, accelerer(t, a) { if (!mesure) elan.push({ t, a }); if (elan.length > 1200) elan.splice(0, 200); },
    /** gris : Float32Array (0..255) ; t : l'heure où l'image est arrivée. */
    avancer(gris, w, h, t) {
      const niveaux = [{ d: gris, w, h }]; while (niveaux.length < NIVEAUX) niveaux.push(moitie(niveaux.at(-1))); image++; if (tAvant === null || Math.abs(t - tAvant) > 0.3) tAvant = t; else { const n = Math.max(1, Math.round((t - tAvant) / periode)); periode += Math.max(-0.01, Math.min(0.01, (t - tAvant) / n - periode)) * 0.04; tAvant += n * periode; tAvant += (t - tAvant) * 0.12; } const heure = tAvant; // les images arrivent par à-coups, l'appareil les prend à pas réguliers
      const g = orientation(heure - retard);
      if (!avant || avant[0].w !== w) { f = Math.max(w, h) / 2 / Math.tan(champ / 2); cx = (w - 1) / 2; cy = (h - 1) / 2; q = g ?? q ?? petit([-0.87, 0, 0]); qAvant = g; avant = niveaux; points = []; clefs = []; film = []; essais = null; tBon = heure; chercher(); return this.pose; }
      const q0 = q, p0 = p, dt = tBon === null ? 0 : Math.min(0.25, heure - tBon); if (manquees || dt) p = p0.map((v, i) => v + elanP[i] * dt * 0.9); const pv = p; if (g && qAvant) q = norme(mul(q, mul(inv(qAvant), g))); // la rotation annoncée par le gyroscope
      const vus = []; for (const o of points) { const a = projeter(versCam(o.X)), a0 = projeter(versCam(o.X, q0, p0)), n = a && a0 && retrouver(avant, niveaux, o.x, o.y, o.x + a[0] - a0[0], o.y + a[1] - a0[1]); if (n) vus.push({ ...o, x: n[0], y: n[1] }); }
      const qg = q; let ok = vus.length >= 10 && placer(vus, [], qg, pv), bons = ok ? vus.filter((o) => o.e < 2.5) : [];
      const juste = () => bons.length >= 8 && p[1] > 0.06 && p[1] < 3 && ecartement(p, p0) < 0.35 * p0[1] * (1 + manquees); ok = ok && juste(); if (!ok) { q = qg; p = pv; }
      const pres = regle && (image % 2 === 0 || !ok) ? plusProche(!ok) : null;
      if (pres) {
        const clef = []; for (const o of pres.c.points) { const a = projeter(versCam(o.X)), n = a && a[0] > 4 && a[1] > 4 && a[0] < w - 4 && a[1] < h - 4 && retrouver(pres.c.niveaux, niveaux, o.x, o.y, a[0], a[1]); if (n) clef.push({ X: o.X, x: n[0], y: n[1], poids: ok ? 1.5 : 1 }); }
        if (clef.length >= 12) { const [qa, pa] = [q, p]; if (placer(ok ? vus : [], clef, qg, pa)) { const justes = clef.filter((o) => o.e < 2).length; if (justes > clef.length * 0.55 && justes > 9 && p[1] > 0.06 && p[1] < 3) { if (!ok) { ok = true; bons = clef; points = []; } else for (const o of vus) if (o.e > 0.7) { const X = surTable(o.x, o.y, 6); if (X) o.X = [o.X[0] + (X[0] - o.X[0]) * 0.3, 0, o.X[2] + (X[2] - o.X[2]) * 0.3]; } } else { q = qa; p = pa; } } else { q = qa; p = pa; } }
      }
      qualite = ok ? bons.length : 0;
      if (ok) { points = (points.length ? vus : []).filter((o) => { o.faux = o.e > 2.5 ? o.faux + 1 : 0; return o.faux < 3; }); manquees = 0; avant = niveaux; qAvant = g; if (dt > 0) elanP = elanP.map((v, i) => { const n = (p[i] - p0[i]) / dt; return Math.abs(n) > 1.5 ? 0 : v * 0.4 + n * 0.6; }); tBon = heure; }
      else if (++manquees > (clefs.length ? 40 : 7)) { points = []; avant = niveaux; qAvant = g; manquees = 0; q = qg; p = p0; elanP = [0, 0, 0]; tBon = heure; if (!mesure) { film = []; essais = null; regle = false; clefs = []; etat = null; } } // image floue : on attend la suivante. Si ça dure, on repart d'ici ; et si l'on mesurait, on recommence, car la hauteur n'est plus sûre
      else { q = q0; p = p0; const pose = { q: qg, p: p0 }; return pose; }
      if (g) redresser(g, 0.03); if (points.length < 70 && (image % 4 === 0 || points.length < 25)) chercher();
      if (!mesure && gyro.length) { if (!regle) { film.push({ t: heure, vus: points.map((o) => [o.n, o.x, o.y]) }); if (film.length > 240) film.splice(0, 60); regler(); } else { film.push({ t: heure - retard, p }); if (elan.length) mesurer(); } }
      if (regle && qualite > 35 && (!clefs.length || !plusProche() || plusProche().d > 0.62)) { clefs.push({ niveaux, q, p, points: points.filter((o) => o.e < 1.2).slice(0, 60).map(({ x, y, X }) => ({ x, y, X })) }); if (clefs.length > 14) clefs.splice(1, 1); }
      return this.pose;
    },
  };
}
