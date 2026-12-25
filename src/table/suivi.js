// Où est le téléphone par rapport à la table ? Le gyroscope donne le sens de rotation, l'image donne le reste : on suit une centaine de détails de la table
// d'une image à l'autre, et on cherche la position d'où on les verrait là. La table est le plan y = 0, en mètres ; le téléphone part à une hauteur supposée.
// Rien ici ne touche à la page : des images en gris, des nombres. Repère de la caméra : x à droite, y en haut, z vers l'arrière.
const R = 4, NIVEAUX = 3, BORD = 7; // demi-fenêtre, étages de la pyramide, marge au bord (px)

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

/** champ : l'angle vu par le grand côté de l'image (radians). hauteur : celle du téléphone au-dessus de la table, au départ (m). */
export function creerSuivi({ champ = 1.12, hauteur = 0.42 } = {}) {
  let avant = null, points = [], q = null, p = [0, hauteur, 0], gyroAvant = null, f = 1, cx = 0, cy = 0, qualite = 0, image = 0;
  const versCam = (X, Q = q, P = p) => tourner(inv(Q), [X[0] - P[0], X[1] - P[1], X[2] - P[2]]), projeter = ([x, y, z]) => (z > -0.02 ? null : [cx - f * x / z, cy + f * y / z]);
  /** Le point de la table vu à ce pixel ; null au-dessus de l'horizon ou trop loin. */
  const surTable = (u, v, loin = 7) => { const d = tourner(q, [(u - cx) / f, -(v - cy) / f, -1]); if (d[1] > -0.05) return null; const t = -p[1] / d[1]; return t > loin * p[1] ? null : [p[0] + d[0] * t, 0, p[2] + d[2] * t]; };
  function chercher() { // le détail le plus net de chaque case encore vide
    const { d, w, h } = avant[0], C = 20, NX = (w / C) | 0, NY = (h / C) | 0, pris = new Uint8Array(NX * NY); for (const o of points) pris[Math.min(NY - 1, (o.y / C) | 0) * NX + Math.min(NX - 1, (o.x / C) | 0)] = 1;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      if (pris[j * NX + i]) continue; let max = 260, bx = 0, by = 0;
      for (let y = Math.max(BORD + 1, j * C); y < Math.min(h - BORD - 1, (j + 1) * C); y += 2) for (let x = Math.max(BORD + 1, i * C); x < Math.min(w - BORD - 1, (i + 1) * C); x += 2) {
        let a = 0, b = 0, c = 0; for (let m = -2; m <= 2; m++) for (let n = -2; n <= 2; n++) { const k = (y + m) * w + x + n, u = d[k + 1] - d[k - 1], v = d[k + w] - d[k - w]; a += u * u; b += u * v; c += v * v; }
        const e = (a + c - Math.hypot(a - c, 2 * b)) / 2; if (e > max) { max = e; bx = x; by = y; }
      }
      if (!bx) continue; const X = surTable(bx, by, 5); if (X) points.push({ x: bx, y: by, X, faux: 0, age: 0 });
    }
  }
  /** Rapproche le « haut » estimé de celui du gyroscope : lui ne dérive pas. */
  const redresser = (gyro, part) => { const a = tourner(inv(q), [0, 1, 0]), b = tourner(inv(gyro), [0, 1, 0]), w = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; q = norme(mul(q, petit(w.map((v) => -v * part)))); };

  return {
    get pose() { return { q, p }; }, get qualite() { return qualite; }, get points() { return points; }, surTable, get focale() { return { f, cx, cy }; },
    /** gris : Float32Array (0..255). gyro : l'orientation absolue du téléphone (y en haut), ou null. */
    avancer(gris, w, h, gyro) {
      const niveaux = [{ d: gris, w, h }]; while (niveaux.length < NIVEAUX) niveaux.push(moitie(niveaux.at(-1))); image++;
      if (!avant || avant[0].w !== w) { f = Math.max(w, h) / 2 / Math.tan(champ / 2); cx = (w - 1) / 2; cy = (h - 1) / 2; q = gyro ?? petit([-0.87, 0, 0]); gyroAvant = gyro; avant = niveaux; points = []; chercher(); return this.pose; }
      const q0 = q, p0 = p; if (gyro && gyroAvant) q = norme(mul(q, mul(inv(gyroAvant), gyro))); gyroAvant = gyro; // la rotation annoncée par le gyroscope
      const vus = []; for (const o of points) { const g = projeter(versCam(o.X)), g0 = projeter(versCam(o.X, q0, p0)); const n = g && g0 && retrouver(avant, niveaux, o.x, o.y, o.x + g[0] - g0[0], o.y + g[1] - g0[1]); if (n) { o.x = n[0]; o.y = n[1]; o.age++; vus.push(o); } }
      const qg = q; let bons = vus;
      if (vus.length >= 10) for (let n = 0; n < 7; n++) {
        const A = Array.from({ length: 6 }, () => new Float64Array(6)), b = new Float64Array(6), res = []; const coupe = n < 3 ? 6 : 2.2;
        for (const o of vus) {
          const c = versCam(o.X), m = projeter(c); if (!m) { o.e = 99; continue; } const eu = o.x - m[0], ev = o.y - m[1]; o.e = Math.hypot(eu, ev); res.push(o.e); const k = o.e < coupe ? 1 : o.e > coupe * 4 ? 0 : coupe / o.e; if (!k) continue; const [x, y, z] = c, iz = 1 / z;
          // dérivées de la projection pour un petit déplacement (3) et une petite rotation (3) de la caméra
          const J = (dx, dy, dz) => [-f * (dx * iz - x * dz * iz * iz), f * (dy * iz - y * dz * iz * iz)], D = [J(-1, 0, 0), J(0, -1, 0), J(0, 0, -1), J(0, z, -y), J(-z, 0, x), J(y, -x, 0)];
          for (let i = 0; i < 6; i++) { b[i] += k * (D[i][0] * eu + D[i][1] * ev); for (let j = 0; j < 6; j++) A[i][j] += k * (D[i][0] * D[j][0] + D[i][1] * D[j][1]); }
        }
        const retenue = gyro ? (0.7 / 0.004) ** 2 : 40, ecart = mul(inv(qg), q).slice(0, 3).map((v) => 2 * v), glisse = (0.7 / 0.03) ** 2, dp = tourner(inv(q), [p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]]); // on croit le gyroscope à 0,2° près, et la main ne saute pas
        for (let i = 0; i < 3; i++) { A[i][i] += glisse; b[i] -= glisse * dp[i]; A[i + 3][i + 3] += retenue; b[i + 3] -= retenue * ecart[i]; }
        const s = resoudre(A, b); if (!s || s.some((v) => !Number.isFinite(v))) { q = qg; p = p0; break; }
        const d = tourner(q, [s[0], s[1], s[2]]); p = [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; q = norme(mul(q, petit([s[3], s[4], s[5]]))); if (Math.hypot(...s) < 1e-5) break;
      }
      bons = vus.filter((o) => (o.e ?? 0) < 2.5); qualite = bons.length;
      if (bons.length < 8 || p[1] < 0.08 || p[1] > 2 || Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]) > 0.12) { q = qg; p = p0; points = []; qualite = 0; } // table lisse, image floue, geste brusque : le gyroscope continue seul
      else points = vus.filter((o) => { o.faux = o.e > 2.5 ? o.faux + 1 : 0; return o.faux < 3; });
      if (gyro) redresser(gyro, 0.03); avant = niveaux; if (points.length < 70 && (image % 4 === 0 || points.length < 25)) chercher(); return this.pose;
    },
  };
}
