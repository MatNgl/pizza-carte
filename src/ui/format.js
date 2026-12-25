import { EMPORTER } from '../commun/prix.js';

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
/** vers la commande en ligne du même style */
export const orderLink = (style) => h('a', { class: 'go-order', href: `./commande.html#${style}` }, 'Commander');
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
