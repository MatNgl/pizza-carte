// Mobile : la pizza choisie. Deux présentations des mêmes informations, l’une dans le panneau,
// l’autre (`quiet`) en petit, à même la couleur de scène, quand la pizza est en plein écran.
import { gsap } from 'gsap';
import { PIZZAS } from '../data/pizzas.js';
import { clamp, h, lerp, priceOf } from './format.js';
import { fitWdth, stretch, WMIN } from './dough.js';
import { createIngredients } from './controls.js';
import { createPrice } from './price.js';

const FAT = 800;
const arrow = (dir) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<path d="${dir < 0 ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'}" fill="none" stroke="currentColor" stroke-width="2.6"/>`;
  return s;
};

export function createCard({ onStep, onPeek, onPin, reduced }) {
  const prices = PIZZAS.map((p) => ({ p, a: createPrice('card__price'), b: createPrice('quiet__price') }));
  const names = (split) => h('div', { class: 'names', 'aria-hidden': 'true' },
    ...PIZZAS.map((p, i) => h('span', {}, ...(split ? p.name.split(' ') : [p.name]).map((w) => h('b', {}, w)), ...(split ? [prices[i].a.el] : []))));
  const groups = () => PIZZAS.map((p) => createIngredients(p, { onPeek, onPin }));

  const title = h('h2', { class: 'vh' });
  const big = names(true);
  const prev = h('button', { type: 'button', class: 'step', 'aria-label': 'Pizza précédente', onclick: () => onStep(-1) }, arrow(-1));
  const next = h('button', { type: 'button', class: 'step', 'aria-label': 'Pizza suivante', onclick: () => onStep(1) }, arrow(1));
  const slot = h('div', { class: 'card__mode' });
  const el = h('section', { class: 'card', 'aria-label': 'Pizza choisie' },
    h('div', { class: 'card__cols' },
      h('div', { class: 'card__id' }, title, big),
      h('div', { class: 'stack card__ings' }, ...groups())),
    h('div', { class: 'card__bar' }, prev, slot, next));

  // ce bloc vit dans l’avant-plan : le lavage de couleur le traite comme le reste
  const small = names(false);
  const quiet = h('section', { class: 'quiet', 'aria-label': 'Pizza choisie, plein écran' },
    h('div', { class: 'quiet__head' }, small, h('div', { class: 'stack' }, ...prices.map(({ b }) => h('div', {}, b.el)))),
    h('div', { class: 'stack quiet__ings' }, ...groups()));

  const s = { t: 0 };
  const last = PIZZAS.length - 1;
  let wide = PIZZAS.map(() => 100), slim = wide;
  /** un seul nom au repos ; sous le doigt, l’un part tassé pendant que l’autre s’étire */
  function slide(box, wdths, step) {
    [...box.children].forEach((n, i) => {
      const d = i - s.t, a = clamp(1 - Math.abs(d), 0, 1);
      n.style.visibility = a > 0.02 ? 'visible' : 'hidden';
      if (a <= 0.02) return;
      n.style.opacity = clamp(a * 2 - 0.5, 0, 1);
      n.style.transform = d ? `translate3d(${(d * step).toFixed(1)}px,0,0)` : '';
      for (const w of n.querySelectorAll('b')) stretch(w, lerp(WMIN, wdths[i], a), lerp(560, FAT, a));
    });
  }
  function paint() {
    const { t } = s, W = window.innerWidth;
    const near = Math.round(clamp(t, 0, last));
    slide(big, wide, W * 0.5);
    // les clones du lavage suivent aussi le doigt
    document.querySelectorAll('.quiet .names').forEach((q) => slide(q, slim, W * 0.6));
    document.querySelectorAll('.card .stack, .quiet .stack').forEach((st) => [...st.children].forEach((g, i) => {
      const d = i - t, on = i === near;
      g.classList.toggle('is-on', on);
      g.style.opacity = on ? clamp(1 - Math.abs(d) * 2.2, 0, 1) : 0;
      g.style.transform = on && d ? `translate3d(${(d * W * 0.18).toFixed(1)}px,0,0)` : '';
    }));
  }
  const px = (n) => parseFloat(getComputedStyle(n).fontSize);
  /** wdth commun aux mots d’un nom pour que le plus long tienne en entier */
  const fit = (words, size, room, max) => Math.min(max, ...words.map((w) => fitWdth(w, size, FAT, room)));

  return {
    el, quiet, slot,
    /** pizza agrandie : les ingrédients s’effacent et ne prennent plus ni doigt ni focus */
    calm(on) { quiet.querySelector('.quiet__ings').inert = on; },
    set(t) { gsap.killTweensOf(s); s.t = t; paint(); },
    go(i, animate = true) {
      title.textContent = PIZZAS[i].name;
      gsap.killTweensOf(s);
      if (!animate || reduced()) { s.t = i; return paint(); }
      const far = Math.abs(i - s.t) > 1.5;
      if (far) s.t = i - Math.sign(i - s.t); // saut depuis la liste : on n’égrène pas les noms intermédiaires
      gsap.to(s, { t: i, duration: 0.6, ease: 'back.out(1.25)', onUpdate: paint });
    },
    prices(mode, roll) { prices.forEach(({ p, a, b }) => { a.set(priceOf(p, mode), { roll }); b.set(priceOf(p, mode), { roll }); }); },
    measure() {
      if (!big.clientWidth) return;
      wide = PIZZAS.map((p) => fit(p.name.split(' '), px(big), big.clientWidth - 4, 138));
      slim = PIZZAS.map((p) => fit([p.name], px(small), small.clientWidth - 2, 122));
      // ingrédients : deux lignes au plus, en resserrant le corps si besoin
      for (const g of quiet.querySelectorAll('.ings')) {
        g.style.fontSize = '';
        for (let f = px(g); f > 12 && g.children.length && g.lastChild.offsetTop - g.firstChild.offsetTop > g.firstChild.offsetHeight * 1.5; f -= 0.5) g.style.fontSize = f - 0.5 + 'px';
      }
      const ings = quiet.querySelector('.quiet__ings');
      document.documentElement.style.setProperty('--sink', ings.offsetHeight + 'px');
      paint();
    },
  };
}
