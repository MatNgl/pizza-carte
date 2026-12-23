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

const ramp = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const chevron = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'chev');
  s.innerHTML = '<path d="M3 10.5 8 5.5l5 5" fill="none" stroke="currentColor" stroke-width="2"/>';
  return s;
};

const GRIP = () => h('i', { class: 'grip' });

export function createCard({ onStep, onPeek, onPin, onOpen, onToggle, onLayers, reduced }) {
  const names = () => h('div', { class: 'ribbon__track', 'aria-hidden': 'true' }, ...PIZZAS.map((p) => h('span', { class: 'ribbon__name' }, p.name)));
  const groups = () => PIZZAS.map((p) => createIngredients(p, { onPeek, onPin }));
  const prices = PIZZAS.map((p) => ({ p, a: createPrice('card__price'), b: createPrice('quiet__price') }));
  const openBtn = () => h('button', { type: 'button', class: 'card__open', 'aria-haspopup': 'dialog', onclick: (e) => onOpen(e.currentTarget) }, h('span', {}, 'Toute la carte'), chevron());

  /* panneau normal */
  const track = names();
  const title = h('h2', { class: 'vh' });
  const ribbon = h('div', { class: 'ribbon' }, title, track);
  const prev = h('button', { type: 'button', class: 'step', 'aria-label': 'Pizza précédente', onclick: () => onStep(-1) }, arrow(-1));
  const next = h('button', { type: 'button', class: 'step', 'aria-label': 'Pizza suivante', onclick: () => onStep(1) }, arrow(1));
  const fold = h('button', { type: 'button', class: 'card__fold', 'aria-expanded': 'true', onclick: onToggle }, h('span', {}, 'Réduire'), h('span', { class: 'vh' }, ' le panneau et voir la pizza en plein écran'), chevron(), GRIP());
  const slot = h('div', { class: 'card__mode' });
  const top = h('div', { class: 'card__top' }, fold, openBtn());
  const body = h('div', { class: 'card__body' }, ribbon,
    h('div', { class: 'stack' }, ...groups()),
    h('div', { class: 'stack' }, ...prices.map(({ p, a }) => h('div', { class: 'facts' }, a.el, h('p', { class: 'facts__note' }, p.note)))),
    h('div', { class: 'card__bar' }, prev, slot, next),
    h('p', { class: 'card__foot' }, 'Restaurant fictif, projet de démonstration. ', worksLink()));
  const el = h('section', { class: 'card', 'aria-label': 'Pizza choisie' }, top, body);

  /* plein écran : les mêmes informations, en petit, posées sur la couleur de scène.
     Ce bloc vit dans l’avant-plan, donc le lavage de couleur le traite comme le reste. */
  const layers = h('button', { type: 'button', class: 'quiet__layers', onclick: onLayers });
  const unfold = h('button', { type: 'button', class: 'quiet__fold', 'aria-expanded': 'false', 'aria-label': 'Rouvrir le panneau', onclick: onToggle }, GRIP());
  const quiet = h('section', { class: 'quiet', 'aria-label': 'Pizza choisie, plein écran' },
    h('div', { class: 'quiet__head' }, h('div', { class: 'ribbon' }, names()), h('div', { class: 'stack' }, ...prices.map(({ b }) => h('div', {}, b.el)))),
    h('div', { class: 'stack quiet__ings' }, ...groups()),
    h('div', { class: 'quiet__bar' }, layers, unfold, openBtn()));

  const s = { t: 0 };
  let wide = PIZZAS.map(() => 100), slim = wide;
  const last = PIZZAS.length - 1;
  function slide(t, el2, wdths) {
    const n = el2.children;
    for (let i = 0; i <= last; i++) {
      const a = clamp(1 - Math.abs(i - t), 0, 1);
      stretch(n[i], lerp(WMIN, wdths[i], a), lerp(FAR_W, NEAR_W, a));
    }
    const lo = clamp(Math.floor(t), 0, last), hi = Math.min(lo + 1, last);
    const over = t < 0 ? t * 90 : t > last ? (t - last) * 90 : 0;
    el2.style.transform = `translate3d(${-(lerp(n[lo].offsetLeft, n[hi].offsetLeft, clamp(t - lo, 0, 1)) + over).toFixed(1)}px,0,0)`;
  }
  function paint() {
    const { t } = s;
    const near = Math.round(clamp(t, 0, last)), fade = clamp(1 - Math.abs(t - near) * 2.2, 0, 1);
    slide(t, track, wide);
    // les clones du lavage suivent aussi le doigt
    document.querySelectorAll('.quiet .ribbon__track').forEach((q) => slide(t, q, slim));
    document.querySelectorAll('.card .stack, .quiet .stack').forEach((st) => [...st.children].forEach((g, i) => {
      g.classList.toggle('is-on', i === near); g.style.opacity = i === near ? fade : 0;
    }));
  }
  return {
    el, quiet, ribbon, slot, fold, unfold,
    full: 0, low: 0, // hauteurs visibles : panneau normal, poignée seule
    get travel() { return Math.max(1, this.full - this.low); },
    /** o : px descendus depuis la position normale ; t : 0 normal, 1 plein écran */
    place(o, t) {
      el.style.transform = o ? `translate3d(0,${o.toFixed(1)}px,0)` : '';
      body.style.opacity = 1 - ramp(t, 0.3, 0.75);
      top.style.opacity = 1 - ramp(t, 0.5, 0.8);
      quiet.style.opacity = ramp(t, 0.62, 1);
      return this.full - o;
    },
    /** 'card' ou 'quiet' reçoit les gestes et le focus ; pendant le trajet, les deux se voient */
    hold(which) {
      const q = which === 'quiet';
      const had = (q ? el : quiet).contains(document.activeElement);
      el.inert = q; quiet.inert = !q;
      el.classList.toggle('is-off', q); quiet.classList.toggle('is-live', q);
      if (had) (q ? unfold : fold).focus({ preventScroll: true });
    },
    layersLabel(text) { layers.textContent = text; },
    scrolls: (target) => { const g = target.closest?.('.quiet .ings'); return !!g && g.scrollWidth > g.clientWidth + 1; },
    get pos() { return s.t; },
    set(t) { gsap.killTweensOf(s); s.t = t; paint(); },
    go(i, animate = true) {
      title.textContent = PIZZAS[i].name;
      quiet.querySelectorAll('.ings').forEach((g) => { g.scrollLeft = 0; });
      gsap.killTweensOf(s);
      if (!animate || reduced()) { s.t = i; return paint(); }
      gsap.to(s, { t: i, duration: Math.abs(i - s.t) > 1.5 ? 0.9 : 0.62, ease: Math.abs(i - s.t) > 1.5 ? 'power3.inOut' : 'back.out(1.25)', onUpdate: paint });
    },
    prices(mode, roll) { prices.forEach(({ p, a, b }) => { a.set(priceOf(p, mode), { roll }); b.set(priceOf(p, mode)); }); },
    measure() {
      if (!ribbon.clientWidth) return;
      const px = (n) => parseFloat(getComputedStyle(n).fontSize);
      const q = quiet.querySelector('.ribbon');
      wide = PIZZAS.map((p) => fitWdth(p.name, px(track.firstChild), NEAR_W, ribbon.clientWidth * 0.8));
      slim = PIZZAS.map((p) => fitWdth(p.name, px(q.querySelector('.ribbon__name')), NEAR_W, q.clientWidth * 0.68));
      paint();
      this.full = el.offsetHeight;
      this.low = quiet.querySelector('.quiet__bar').offsetHeight;
    },
  };
}
