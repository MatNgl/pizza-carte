// Mobile : la pizza choisie.
// `info` (nom, prix, ingrédients) est un seul et même bloc dans le panneau et en plein écran : il suit le
// bord de la feuille et ne change que de couleur. `el` porte les commandes, que le plein écran escamote.
// La carte est une boucle : la position `t` n’a pas de bornes, seul l’écart au plus court compte.
import { gsap } from 'gsap';
import { PIZZAS } from '../data/pizzas.js';
import { clamp, h, lerp, priceOf } from './format.js';
import { emWidth, fitWdth, stretch, WMIN } from './dough.js';
import { createIngredients } from './controls.js';
import { createPrice } from './price.js';

const FAT = 800;
const arrow = (dir) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<path d="${dir < 0 ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'}" fill="none" stroke="currentColor" stroke-width="2.6"/>`;
  return s;
};

const N = PIZZAS.length;
export const loop = (i) => ((i % N) + N) % N;
const around = (d) => { const v = loop(d); return v > N / 2 ? v - N : v; };

export function createCard({ onStep, onPeek, onPin, reduced }) {
  const prev = h('button', { type: 'button', class: 'step', 'aria-label': 'Pizza précédente', onclick: () => onStep(-1) }, arrow(-1));
  const next = h('button', { type: 'button', class: 'step', 'aria-label': 'Pizza suivante', onclick: () => onStep(1) }, arrow(1));
  const slot = h('div', { class: 'card__mode' });
  const el = h('div', { class: 'card' }, prev, slot, next);

  // vit dans l’avant-plan : le lavage de couleur le traite comme le reste
  const prices = PIZZAS.map((p) => ({ p, view: createPrice('info__price') }));
  const title = h('h2', { class: 'vh' });
  const names = h('div', { class: 'names', 'aria-hidden': 'true' }, ...PIZZAS.map((p) => h('span', {}, p.name)));
  const ings = h('div', { class: 'stack info__ings' }, ...PIZZAS.map((p) => createIngredients(p, { onPeek, onPin })));
  const info = h('section', { class: 'info', 'aria-label': 'Pizza choisie' }, title,
    h('div', { class: 'info__head' }, names, h('div', { class: 'stack' }, ...prices.map(({ view }) => h('div', {}, view.el)))), ings);

  const s = { t: 0 };
  let wdths = PIZZAS.map(() => 100);
  /** un seul nom au repos ; sous le doigt, l’un part tassé pendant que l’autre s’étire */
  function paint() {
    const { t } = s, W = window.innerWidth, near = loop(Math.round(t));
    // les clones du lavage suivent aussi le doigt
    document.querySelectorAll('.info .names').forEach((box) => [...box.children].forEach((n, i) => {
      const d = around(i - t), a = clamp(1 - Math.abs(d), 0, 1);
      n.style.visibility = a > 0.02 ? 'visible' : 'hidden';
      if (a <= 0.02) return;
      n.style.opacity = clamp(a * 2 - 0.5, 0, 1);
      n.style.transform = Math.abs(d) > 0.001 ? `translate3d(${(d * W * 0.6).toFixed(1)}px,0,0)` : '';
      stretch(n, lerp(WMIN, wdths[i], a), lerp(560, FAT, a));
    }));
    document.querySelectorAll('.info .stack').forEach((st) => [...st.children].forEach((g, i) => {
      const d = around(i - t), on = i === near;
      g.classList.toggle('is-on', on);
      g.style.opacity = on ? clamp(1 - Math.abs(d) * 2.2, 0, 1) : 0;
      g.style.transform = on && Math.abs(d) > 0.001 ? `translate3d(${(d * W * 0.18).toFixed(1)}px,0,0)` : '';
    }));
  }
  const px = (n) => parseFloat(getComputedStyle(n).fontSize);
  /** deux lignes au plus, sans rien couper : on resserre le corps, puis l’espacement, puis la chasse */
  function fitIngredients(g) {
    const lines = () => new Set([...g.children].map((c) => c.offsetTop)).size;
    const at = (size, gap, wdth) => { g.style.fontSize = size + 'px'; g.style.columnGap = gap + 'px'; g.style.fontStretch = wdth + '%'; return lines() <= 2; };
    g.style.fontSize = '';
    const max = px(g);
    for (let f = max; f >= 13; f -= 0.5) if (at(f, 14, 100)) return;
    for (const [gap, wdth] of [[10, 100], [9, 94], [9, 88], [8, 82], [8, 75]]) if (at(13, gap, wdth)) return;
  }

  return {
    el, info, slot,
    get t() { return s.t; },
    set(t) { gsap.killTweensOf(s); s.t = t; paint(); },
    go(i, animate = true) {
      title.textContent = PIZZAS[i].name;
      gsap.killTweensOf(s);
      if (!animate || reduced()) { s.t = i; return paint(); }
      let d = around(i - s.t);
      if (Math.abs(d) > 1.5) d = Math.sign(d); // saut depuis la liste : on n’égrène pas les noms intermédiaires
      s.t = i - d;
      gsap.to(s, { t: i, duration: 0.6, ease: 'back.out(1.25)', onUpdate: paint });
    },
    prices(mode, roll) { prices.forEach(({ p, view }) => view.set(priceOf(p, mode), { roll })); },
    measure() {
      const room = names.clientWidth - 2;
      if (room < 1) return;
      const size = px(names);
      wdths = PIZZAS.map((p, i) => {
        const n = names.children[i], least = emWidth(p.name, WMIN, FAT) * size;
        const k = Math.min(1, room / least); // nom trop long même tassé : un corps plus petit
        n.style.fontSize = k < 1 ? (size * k).toFixed(1) + 'px' : '';
        return Math.min(118, fitWdth(p.name, size * k, FAT, room));
      });
      [...ings.children].forEach(fitIngredients);
      paint();
    },
  };
}
