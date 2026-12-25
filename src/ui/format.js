import { EMPORTER } from '../commun/prix.js';
import { ajuster, nomDe } from '../commun/resto.js';

export const NB = '\u00a0';
export const priceOf = (pizza, mode) => pizza.price - (mode === 'box' && !pizza.dish ? EMPORTER.remise : 0);
export const euros = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')) + NB + '€';
const lower = (s) => s[0].toLowerCase() + s.slice(1);
export const ingredientLabels = (pizza) => pizza.ing.map((i, n) => (n ? lower(i.label) : i.label).replace(/(\d) /g, '$1\u00a0'));
export const ingredientLine = (pizza) => ingredientLabels(pizza).join(', ');

export const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.filter((x) => x != null));
  return el;
};
/** l’en-tête d’un style : une flèche et le nom, qui ramènent tous deux à l’accueil. what : ce qu’est la page, pour les lecteurs d’écran */
export const heading = (style, what, { usage = 'carte', tag = 'h1', cls = 'brand__name' } = {}) => {
  const name = nomDe(style), home = h('a', { class: 'home', href: `./index.html#${usage}`, title: 'Tous les styles' }, name); ajuster(home, () => innerWidth - (innerWidth < 1000 ? 136 : innerWidth * 0.72));
  const href = `./index.html#${usage}`, back = h('a', { class: 'back', href, 'aria-label': 'Tous les styles' });
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4.5M11 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return [back, h(tag, { class: cls }, home, h('span', { class: 'vh' }, `, ${what}`))];
};
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
