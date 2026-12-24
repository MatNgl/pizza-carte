// Jetons de couleur dérivés de la carte. Chaque texte garde au moins AA (4,5:1),
// y compris pendant le lavage, où l’encre d’une pizza peut passer sur le panneau d’une autre.
import { FAMILIES, familyOf, ITEMS } from '../data/carte.js';

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const [x, y] = [rgb(a), rgb(b)]; return hex(x.map((v, i) => v + (y[i] - v) * t)); };
export const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const push = (color, toward, ok) => {
  let c = color;
  for (let i = 1; i <= 40 && !ok(c); i++) c = mix(color, toward, i / 40);
  return c;
};

/* Verre dépoli : une teinte translucide sur la pizza floutée. Chaque teinte est la plus transparente qui
   garde l’AA, même sur la mozzarella (texte clair) ou sur une croûte brûlée (texte foncé). */
const WHITE = '#fbf0d8', CHAR = '#574437';
/** `dim` : luminosité appliquée au flou par le CSS. La teinte la compense, pour que le verre posé sur sa
    propre couleur redonne exactement cette couleur : sans pizza derrière, il est invisible. */
function glass(color, text, { from, dim }) {
  const lit = (v) => Math.min(255, v * dim);
  const backs = [WHITE, '#a8672f', CHAR].map((c) => hex(rgb(c).map(lit)));
  for (let a = from; ; a += 0.01) {
    const tint = hex(rgb(color).map((v) => (v - lit(v) * (1 - a)) / a));
    if (a >= 0.96 || backs.every((b) => contrast(text, mix(b, tint, a)) >= 4.55)) return tint + Math.round(a * 255).toString(16).padStart(2, '0');
  }
}

/** au bord fondu du verre, la teinte doit monter plus vite que le flou pour ne pas laisser de bande sombre ou claire */
const melt = (glassHex, dim) => {
  const a = parseInt(glassHex.slice(7), 16) / 255, d = 1 - dim, over = (1 - dim * (1 - a)) / a - 1;
  return Object.fromEntries([0.1, 0.25, 0.5, 0.75].map((m, i) => [`m${i + 1}`, Math.min(1, (m * d) / (a * (over + m * d))).toFixed(3)]));
};

const AIM = 4.75;
const panelsOf = new Map(FAMILIES.map((f) => [f, f.items.map((p) => p.colors.panel)])); // on ne passe d’un panneau à l’autre qu’au sein d’une famille

export const TOKENS = Object.fromEntries(ITEMS.map((item) => {
  const { id, colors: { stage, panel, ink, accent } } = item, panels = panelsOf.get(familyOf(item));
  // encre : lisible sur tous les panneaux de la famille
  const pInk = push(ink, '#000000', (c) => panels.every((p) => contrast(c, p) >= AIM));
  const pAccent = push(accent, '#000000', (c) => contrast(c, panel) >= AIM);
  // texte sur scène : clair teinté du panneau, ou encre, selon ce qui tient le mieux
  const light = push(mix(panel, '#ffffff', 0.35), '#ffffff', (c) => contrast(c, stage) >= AIM);
  const dark = push(ink, '#000000', (c) => contrast(c, stage) >= AIM);
  const onLight = contrast(light, stage) >= contrast(dark, stage);
  const on = onLight ? light : dark;
  // lettres géantes : elles s’éloignent de la couleur du texte, donc ne lui volent jamais de contraste ;
  // les scènes presque noires font exception, elles ont de la marge
  const away = onLight ? '#000000' : '#ffffff';
  const big = lum(stage) < 0.03 ? mix(stage, panel, 0.17) : mix(stage, away, onLight ? 0.17 : 0.24);
  const dim = onLight ? 0.6 : 1.35; // sous un texte clair on assombrit le flou, sous un texte foncé on l’éclaire
  const onStage = glass(stage, on, { from: 0.7, dim });
  return [id, { stage, panel, ink: pInk, accent: pAccent, on, big, dim, ...melt(onStage, dim),
    'glass-panel': glass(panel, pInk, { from: 0.74, dim: 1 }),
    'glass-stage': onStage,
    veil: glass(mix(stage, onLight ? '#000000' : '#ffffff', 0.22), on, { from: 0.5, dim }) }];
}));

export const setTokens = (el, id) => {
  for (const [k, v] of Object.entries(TOKENS[id])) el.style.setProperty(`--${k}`, v);
};
