// Mobile : le panneau du bas. Le ruban de noms suit le doigt, la pâte s’étire sous lui.
import { gsap } from 'gsap';
import { PIZZAS } from '../data/pizzas.js';
import { clamp, h, lerp, priceOf } from './format.js';
import { fitWdth, stretch, WMIN } from './dough.js';
import { createIngredients, worksLink } from './controls.js';
import { createPrice } from './price.js';

const FAR_W = 480, NEAR_W = 800;
const arrow = (dir) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<path d="${dir < 0 ? 'M14.5 4.5 7 12l7.5 7.5' : 'M9.5 4.5 17 12l-7.5 7.5'}" fill="none" stroke="currentColor" stroke-width="2.6"/>`;
  return s;
};

const chevron = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'chev');
  s.innerHTML = '<path d="M3 10.5 8 5.5l5 5" fill="none" stroke="currentColor" stroke-width="2"/>';
  return s;
};

export function createCard({ onStep, onPeek, onPin, onOpen, onToggle, reduced }) {
  const names = PIZZAS.map((p) => h('span', { class: 'ribbon__name' }, p.name));
  const track = h('div', { class: 'ribbon__track', 'aria-hidden': 'true' }, ...names);
  const title = h('h2', { class: 'vh' });
  const ribbon = h('div', { class: 'ribbon' }, title, track);
  const facts = PIZZAS.map((p) => {
    const price = createPrice('card__price');
    return { p, price, el: h('div', { class: 'facts' }, price.el, h('p', { class: 'facts__note' }, p.note)) };
  });
  const groups = PIZZAS.map((p) => createIngredients(p, { onPeek, onPin }));
  const prev = h('button', { type: 'button', class: 'step', 'aria-label': 'Pizza précédente', onclick: () => onStep(-1) }, arrow(-1));
  const next = h('button', { type: 'button', class: 'step', 'aria-label': 'Pizza suivante', onclick: () => onStep(1) }, arrow(1));
  const foldText = h('span', {}, 'Réduire');
  const fold = h('button', { type: 'button', class: 'card__fold', 'aria-expanded': 'true', onclick: onToggle }, foldText, h('span', { class: 'vh' }, ' le panneau'), chevron(), h('i', {}));
  const open = h('button', { type: 'button', class: 'card__open', 'aria-haspopup': 'dialog', onclick: onOpen }, h('span', {}, 'Toute la carte'), chevron());
  const slot = h('div', { class: 'card__mode' });
  const ings = h('div', { class: 'stack' }, ...groups);
  // ce qui disparaît quand le panneau est réduit
  const rest = h('div', { class: 'card__rest' },
    h('div', { class: 'stack' }, ...facts.map((f) => f.el)),
    h('div', { class: 'card__bar' }, prev, slot, next),
    h('p', { class: 'card__foot' }, 'Restaurant fictif, projet de démonstration. ', worksLink()));
  const el = h('section', { class: 'card', 'aria-label': 'Pizza choisie' },
    h('div', { class: 'card__top' }, fold, open), ribbon, ings, rest);

  const s = { t: 0 };
  let size = 54, wdths = PIZZAS.map(() => 100);
  function paint() {
    const t = s.t;
    names.forEach((n, i) => {
      const a = clamp(1 - Math.abs(i - t), 0, 1);
      stretch(n, lerp(WMIN, wdths[i], a), lerp(FAR_W, NEAR_W, a));
    });
    const lo = clamp(Math.floor(t), 0, names.length - 1), hi = Math.min(lo + 1, names.length - 1);
    const over = t < 0 ? t * 90 : t > names.length - 1 ? (t - names.length + 1) * 90 : 0;
    track.style.transform = `translate3d(${-(lerp(names[lo].offsetLeft, names[hi].offsetLeft, clamp(t - lo, 0, 1)) + over).toFixed(1)}px,0,0)`;
    const near = Math.round(clamp(t, 0, names.length - 1));
    const fade = clamp(1 - Math.abs(t - near) * 2.2, 0, 1);
    [facts.map((f) => f.el), groups].forEach((set) => set.forEach((g, i) => {
      g.classList.toggle('is-on', i === near); g.style.opacity = i === near ? fade : 0;
    }));
  }
  return {
    el, ribbon, slot, open, fold,
    full: 0, mini: 0, // hauteurs visibles, panneau normal et réduit
    /** o : px descendus depuis la position normale */
    place(o) {
      const t = clamp(o / Math.max(1, this.full - this.mini), 0, 1);
      el.style.transform = o ? `translate3d(0,${o.toFixed(1)}px,0)` : '';
      rest.style.opacity = clamp(1 - t * 1.7, 0, 1);
      return this.full - o;
    },
    /** réduit : une seule ligne d’ingrédients, qui défile de côté */
    setMini(on) {
      if (el.classList.contains('is-mini') === on) return;
      if (on) ings.style.height = ings.offsetHeight + 'px';
      else { groups.forEach((g) => { g.scrollLeft = 0; }); ings.style.height = ''; }
      el.classList.toggle('is-mini', on);
      rest.inert = on;
    },
    label(on) { fold.setAttribute('aria-expanded', !on); foldText.textContent = on ? 'Déplier' : 'Réduire'; },
    scrolls: (target) => { const g = target.closest?.('.is-mini .ings'); return !!g && g.scrollWidth > g.clientWidth + 1; },
    get pos() { return s.t; },
    set(t) { gsap.killTweensOf(s); s.t = t; paint(); },
    go(i, animate = true) {
      title.textContent = PIZZAS[i].name;
      gsap.killTweensOf(s);
      if (!animate || reduced()) { s.t = i; return paint(); }
      gsap.to(s, { t: i, duration: Math.abs(i - s.t) > 1.5 ? 0.9 : 0.62, ease: Math.abs(i - s.t) > 1.5 ? 'power3.inOut' : 'back.out(1.25)', onUpdate: paint });
    },
    prices(mode, roll) { facts.forEach((f) => f.price.set(priceOf(f.p, mode), { roll })); },
    measure() {
      const W = ribbon.clientWidth;
      if (!W) return;
      size = parseFloat(getComputedStyle(names[0]).fontSize);
      wdths = PIZZAS.map((p) => fitWdth(p.name, size, NEAR_W, W * 0.8));
      paint();
      const mini = el.classList.contains('is-mini');
      this.setMini(false);
      this.full = el.offsetHeight;
      this.mini = ribbon.offsetTop + ribbon.offsetHeight + 46 + Math.max(6, parseFloat(getComputedStyle(el).paddingBottom) - 4);
      this.setMini(mini);
    },
  };
}
