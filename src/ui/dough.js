// La pâte : tout ce qui s’étire. Mesure et réglage des axes wdth/wght d’Anybody, contours irréguliers.
import { clamp } from './format.js';

const FAMILY = "'Anybody Variable'";
export const WMIN = 50, WMAX = 150;

let probe;
const widths = new Map();
let loaded = false;
const ready = () => (loaded ||= document.fonts.check(`800 60px ${FAMILY}`));
/** largeur (en em) d’un texte à un couple wdth/wght donné */
export function emWidth(text, wdth, wght) {
  if (!ready()) return measure(text, wdth, wght); // police pas encore là : mesure provisoire, jamais gardée
  const key = `${text}|${wdth.toFixed(1)}|${wght}`;
  if (!widths.has(key)) widths.set(key, measure(text, wdth, wght));
  return widths.get(key);
}
function measure(text, wdth, wght) {
  if (!probe) {
    probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = `position:absolute;left:0;top:0;visibility:hidden;white-space:pre;pointer-events:none;font:100px ${FAMILY}`;
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;contain:strict';
    box.append(probe);
    document.body.append(box);
  }
  probe.textContent = text;
  probe.style.fontStretch = wdth + '%';
  probe.style.fontWeight = wght;
  return probe.getBoundingClientRect().width / 100;
}

/** wdth qui donne à `text` la largeur `target` (px) au corps `size`. Borné par l’axe. */
export function fitWdth(text, size, wght, target) {
  const t = target / size;
  if (emWidth(text, WMIN, wght) >= t) return WMIN;
  if (emWidth(text, WMAX, wght) <= t) return WMAX;
  let lo = WMIN, hi = WMAX;
  for (let i = 0; i < 9; i++) {
    const m = (lo + hi) / 2;
    if (emWidth(text, m, wght) < t) lo = m; else hi = m;
  }
  return Math.round(lo * 10) / 10;
}

let metrics;
/** métriques verticales en em : hauteur de capitale et position de la ligne de base (line-height 1) */
export function fontMetrics() {
  if (metrics) return metrics;
  const c = document.createElement('canvas').getContext('2d');
  c.font = `800 1000px ${FAMILY}`;
  const m = c.measureText('H');
  const asc = m.fontBoundingBoxAscent / 1000, desc = m.fontBoundingBoxDescent / 1000;
  const v = { cap: m.actualBoundingBoxAscent / 1000, base: (1 - (asc + desc)) / 2 + asc };
  if (ready()) metrics = v;
  return v;
}

/** contour fermé et irrégulier, comme un disque de pâte ouvert à la main. Renvoie un attribut `d`. */
export function doughPath(cx, cy, r, { seed = 0, wobble = 0.05, turn = 0, points = 18 } = {}) {
  if (r <= 0.5) return `M${cx} ${cy}h.01v.01z`;
  const pt = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const n = Math.sin(a * 2 + seed * 1.7 + turn) * 0.5 + Math.sin(a * 3 - seed * 2.3 - turn * 0.7) * 0.32 + Math.sin(a * 5 + seed * 4.1) * 0.18;
    const rr = r * (1 + n * wobble);
    pt.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  const f = (v) => v.toFixed(1);
  let d = `M${f(pt[0][0])} ${f(pt[0][1])}`;
  for (let i = 0; i < points; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => pt[(i + k + points) % points]);
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}

// coupe des noms pour les lettres géantes
const SPLIT = {
  margherita: ['Marghe', 'rita'], tonno: ['Ton', 'no'], regina: ['Re', 'gina'], quattro: ['Quattro', 'Formaggi'],
  diavola: ['Dia', 'vola'], ortolana: ['Orto', 'lana'], tartufo: ['Tar', 'tufo'], parma: ['Par', 'ma'],
};
export const splitName = (p) => {
  const s = SPLIT[p.id] ?? (p.name.includes(' ') ? p.name.split(/ (.*)/).slice(0, 2)
    : [p.name.slice(0, Math.ceil(p.name.length / 2)), p.name.slice(Math.ceil(p.name.length / 2))]);
  return s.map((x) => x.toUpperCase());
};

export const stretch = (el, wdth, wght) => {
  el.style.fontStretch = clamp(wdth, WMIN, WMAX).toFixed(1) + '%';
  if (wght != null) el.style.fontWeight = Math.round(clamp(wght, 100, 900));
};
