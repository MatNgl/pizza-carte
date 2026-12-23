// Jetons de couleur dérivés de la carte. Chaque texte garde au moins AA (4,5:1),
// y compris pendant le lavage, où l’encre d’une pizza peut passer sur le panneau d’une autre.
import { PIZZAS } from '../data/pizzas.js';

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

/** voile translucide posé sur la pizza floutée : le plus transparent qui garde l’AA, même sur la
    mozzarella (texte clair) ou sur une croûte brûlée (texte foncé). Le CSS assombrit ou éclaircit le flou. */
function veil(stage, on, onLight) {
  const tint = mix(stage, onLight ? '#000000' : '#ffffff', 0.22);
  const worst = onLight ? mix('#000000', '#fbf0d8', 0.7) : mix('#1c0f08', '#ffffff', 0.3);
  let a = 0.4;
  while (a < 0.95 && contrast(on, mix(worst, tint, a)) < 4.6) a += 0.02;
  return tint + Math.round(a * 255).toString(16).padStart(2, '0');
}

const AIM = 4.75;
const panels = PIZZAS.map((p) => p.colors.panel);

export const TOKENS = Object.fromEntries(PIZZAS.map(({ id, colors: { stage, panel, ink, accent } }) => {
  // encre : lisible sur les 8 panneaux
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
  return [id, { stage, panel, ink: pInk, accent: pAccent, on, big, veil: veil(stage, on, onLight), dim: onLight ? 0.7 : 1.1 }];
}));

export const setTokens = (el, id) => {
  for (const [k, v] of Object.entries(TOKENS[id])) el.style.setProperty(`--${k}`, v);
};
