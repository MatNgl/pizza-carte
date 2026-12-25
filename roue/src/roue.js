// La roue : une seule valeur, `p`, dit où en est la carte (0 = première pizza, 1 = deuxième, 1.5 = entre les deux...).
// Image, texte, couleurs et verre se lisent tous sur elle. Ressort sous-amorti, rattrapable à tout instant.
const RAIDEUR = 12.5; const AMORTI = 0.8;
const ELAN = 0.2; // secondes de vitesse ajoutées à la distance pour deviner l'intention
const SEUIL = 0.27;

export function creerRoue(depart = 0) {
  const r = { p: depart, v: 0, a: 0, cible: depart, tenue: false };
  let ancre = depart; let traces = [];
  r.saisir = (t) => { r.tenue = true; ancre = r.cible; r.v = 0; traces = [[t, r.p]]; };
  /** dp : déplacement du doigt, en pas. 1 pour 1, sans filtre. */
  r.suivre = (dp, t) => {
    r.p += dp;
    traces.push([t, r.p]); while (traces.length > 2 && t - traces[0][0] > 90) traces.shift();
    if (Math.abs(r.p - ancre) > 1) ancre = Math.round(r.p);
  };
  r.lacher = (t) => {
    r.tenue = false;
    const [t0, p0] = traces[0]; const [t1, p1] = traces[traces.length - 1];
    r.v = t - t1 > 80 || t1 - t0 < 8 ? 0 : ((p1 - p0) / (t1 - t0)) * 1000;
    r.v = Math.max(-9, Math.min(9, r.v));
    const vise = r.p + r.v * ELAN - ancre;
    r.cible = ancre + (vise > SEUIL ? 1 : vise < -SEUIL ? -1 : 0);
  };
  r.pas = (n) => { r.cible = Math.max(Math.round(r.p) - 2, Math.min(Math.round(r.p) + 2, r.cible + n)); };
  /** Avance de dt secondes. Rend vrai tant que ça bouge. */
  r.avancer = (dt) => {
    if (r.tenue) { r.a = 0; return true; }
    const avant = r.v; const n = Math.max(1, Math.ceil(dt / 0.004)); const h = dt / n;
    for (let i = 0; i < n; i++) { r.v += (-RAIDEUR * RAIDEUR * (r.p - r.cible) - 2 * AMORTI * RAIDEUR * r.v) * h; r.p += r.v * h; }
    r.a = (r.v - avant) / Math.max(dt, 1e-4);
    if (Math.abs(r.p - r.cible) < 0.00025 && Math.abs(r.v) < 0.004) { const bougeait = r.v !== 0; r.p = r.cible; r.v = r.a = 0; return bougeait; }
    return true;
  };
  return r;
}
