// Mobile : la pizza choisie.
// `info` (nom, prix, ingrédients) est un seul et même bloc dans le panneau et en plein écran : il suit le
// bord de la feuille et ne change que de couleur. `el` porte les commandes, que le plein écran escamote.
// La carte est une boucle : la position `t` n’a pas de bornes, seul l’écart au plus court compte.
import { gsap } from 'gsap';
import { ITEMS } from '../data/carte.js';
import { clamp, h, lerp, priceOf } from './format.js';
import { emWidth, fitWdth, stretch, WMIN } from './dough.js';
import { createIngredients } from './controls.js';
import { createPrice } from './price.js';
import { around, deck, loop } from './loop.js';

const FAT = 800;
const arrow = (dir) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<path d="${dir < 0 ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'}" fill="none" stroke="currentColor" stroke-width="2.6"/>`;
  return s;
};


export function createCard({ onStep, onList, reduced }) {
  const prev = h('button', { type: 'button', class: 'step', 'aria-label': 'Produit précédent', onclick: () => onStep(-1) }, arrow(-1));
  const next = h('button', { type: 'button', class: 'step', 'aria-label': 'Produit suivant', onclick: () => onStep(1) }, arrow(1));
  const all = h('button', { type: 'button', class: 'card__all', onclick: onList });
  const slot = h('div', { class: 'card__mode' }, all);
  const el = h('div', { class: 'card' }, prev, slot, next);

  // vit dans l’avant-plan : le lavage de couleur le traite comme le reste
  const prices = ITEMS.map((p) => ({ p, view: createPrice('info__price') }));
  const title = h('h2', { class: 'vh' });
  const names = h('div', { class: 'names', 'aria-hidden': 'true' }, ...ITEMS.map((p) => h('span', {}, p.name)));
  const ings = h('div', { class: 'stack info__ings' }, ...ITEMS.map((p) => createIngredients(p)));
  const info = h('section', { class: 'info', 'aria-label': 'Produit choisi' }, title,
    h('div', { class: 'info__head' }, names, h('div', { class: 'stack' }, ...prices.map(({ view }) => h('div', {}, view.el)))), ings);

  const s = { t: 0 };
  let ranks = []; // rang de chaque produit dans la famille ouverte, -1 pour les autres
  let least = ITEMS.map(() => 1); // largeur de chaque nom à sa chasse la plus étroite, sur sa largeur au repos
  /** un seul nom au repos ; sous le doigt, l’un part tassé pendant que l’autre s’étire */
  function paint() {
    const { t } = s, W = window.innerWidth, near = loop(Math.round(t));
    // les clones du lavage suivent aussi le doigt
    document.querySelectorAll('.info .names').forEach((box) => [...box.children].forEach((n, i) => {
      const d = around(ranks[i] - t), a = ranks[i] < 0 ? 0 : clamp(1 - Math.abs(d), 0, 1);
      n.style.visibility = a > 0.02 ? 'visible' : 'hidden';
      if (a <= 0.02) return;
      n.style.opacity = clamp(a * 2 - 0.5, 0, 1);
      // tassé par une transformation : changer la chasse à chaque image ferait tout remesurer
      n.style.transform = Math.abs(d) > 0.001 ? `translate3d(${(d * W * 0.6).toFixed(1)}px,0,0) scaleX(${lerp(least[i], 1, a).toFixed(4)})` : '';
    }));
    document.querySelectorAll('.info .stack').forEach((st) => [...st.children].forEach((g, i) => {
      const d = around(ranks[i] - t), on = ranks[i] === near;
      g.classList.toggle('is-on', on);
      g.style.opacity = on ? clamp(1 - Math.abs(d) * 2.2, 0, 1) : 0;
      g.style.transform = on && Math.abs(d) > 0.001 ? `translate3d(${(d * W * 0.18).toFixed(1)}px,0,0)` : '';
    }));
  }
  const px = (n) => parseFloat(getComputedStyle(n).fontSize);
  /** deux lignes au plus, sans rien couper : on resserre le corps, puis la chasse */
  function fitIngredients(g) {
    const lines = () => Math.round(g.offsetHeight / parseFloat(getComputedStyle(g).lineHeight));
    const at = (size, wdth) => { g.style.fontSize = size + 'px'; g.style.fontStretch = wdth + '%'; return lines() <= 2; };
    g.style.fontSize = '';
    const max = px(g);
    for (let f = max; f >= 13; f -= 0.5) if (at(f, 100)) return;
    for (let wdth = 96; wdth >= 75; wdth -= 3) if (at(13, wdth)) return;
  }

  return {
    el, info, slot,
    /** la famille ouverte ; `label` : ce que dit le bouton du milieu quand il n’y a pas de vente à emporter */
    family(label) { ranks = ITEMS.map((p) => deck.items.indexOf(p)); all.textContent = label ?? ''; all.hidden = !label; el.classList.toggle('is-single', deck.items.length < 2); },
    get t() { return s.t; },
    set(t) { gsap.killTweensOf(s); s.t = t; paint(); },
    go(i, animate = true) {
      title.textContent = deck.items[i].name;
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
      least = ITEMS.map((p, i) => {
        const n = names.children[i], tight = emWidth(p.name, WMIN, FAT);
        const k = Math.min(1, room / (tight * size)); // nom trop long même tassé : un corps plus petit
        n.style.fontSize = k < 1 ? (size * k).toFixed(1) + 'px' : '';
        const wdth = Math.min(118, fitWdth(p.name, size * k, FAT, room));
        stretch(n, wdth, FAT);
        return tight / emWidth(p.name, wdth, FAT);
      });
      [...ings.children].forEach(fitIngredients);
      paint();
    },
  };
}
