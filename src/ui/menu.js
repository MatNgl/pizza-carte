// La carte : colonne de gauche sur grand écran, tiroir à tirer du pouce sur mobile.
import { gsap } from 'gsap';
import { RESTAURANT } from '../data/pizzas.js';
import { FAMILIES, familyOf, ITEMS } from '../data/carte.js';
import { clamp, h, ingredientLine, lerp, priceOf } from './format.js';
import { emWidth, fitWdth, stretch, WMIN } from './dough.js';
import { createIngredients, worksLink } from './controls.js';
import { createPrice } from './price.js';

const REST_W = 560, OPEN_W = 800;

export function createMenu({ onPick, onFamily, reduced }) {
  const all = ITEMS.map((pizza) => {
    const name = h('span', { class: 'row__name' }, pizza.name);
    const price = createPrice('row__price');
    const line = h('span', { class: 'row__line' }, h('span', {}, ingredientLine(pizza)));
    const btn = h('button', { type: 'button', class: 'row__btn' }, h('span', { class: 'row__head' }, name, price.el), line);
    const more = h('div', { class: 'row__more' }, h('div', {}, createIngredients(pizza)));
    const el = h('li', { class: 'row' }, btn, more);
    btn.addEventListener('click', (e) => onPick(pizza.id, e));
    return { pizza, family: familyOf(pizza), el, btn, name, price, more, k: 0, wdth: 100, slim: [1, 1] };
  });
  let rows = all; // ceux de la famille ouverte
  const chips = FAMILIES.map((f) => h('button', { type: 'button', class: 'chip', 'data-id': f.id, onclick: () => onFamily(f) }, f.name));
  const bar = FAMILIES.length > 1 ? h('div', { class: 'chips', role: 'group', 'aria-label': 'Familles de la carte' }, ...chips) : null;
  const list = h('ol', { class: 'menu__list', role: 'list' }, ...all.map((r) => r.el));
  const foot = h('footer', { class: 'menu__foot' },
    h('p', {}, RESTAURANT.address), h('p', {}, 'Restaurant fictif, projet de démonstration. ', worksLink()));
  const scroll = h('div', { class: 'menu__scroll' }, list);
  const el = h('nav', { class: 'menu', 'aria-label': 'La carte', tabindex: '-1' }, bar, scroll, foot);

  let sizes = { rest: 34, open: 60 };
  function paint(r) {
    const t = clamp(r.k, 0, 1);
    r.name.style.fontSize = lerp(sizes.rest * r.slim[0], sizes.open * r.slim[1], t).toFixed(2) + 'px';
    stretch(r.name, lerp(WMIN + 4, r.wdth, r.k), lerp(REST_W, OPEN_W, t));
  }
  function measure() {
    const cs = getComputedStyle(el);
    sizes = { rest: parseFloat(cs.getPropertyValue('--name-rest')), open: parseFloat(cs.getPropertyValue('--name-open')) };
    for (const r of rows) {
      const room = r.btn.clientWidth - r.price.el.offsetWidth - 18;
      // un nom trop long même tassé prend un corps plus petit : il ne pousse jamais le prix
      r.slim = [emWidth(r.pizza.name, WMIN + 4, REST_W) * sizes.rest, emWidth(r.pizza.name, WMIN, OPEN_W) * sizes.open].map((w) => (room > 0 ? Math.min(1, room / w) : 1));
      r.wdth = room > 0 ? fitWdth(r.pizza.name, sizes.open * r.slim[1], OPEN_W, room) : 100;
      gsap.killTweensOf(r); r.k = r.el.classList.contains('is-open') ? 1 : 0;
      paint(r);
    }
  }
  function select(id, animate = true) {
    for (const r of rows) {
      const on = r.pizza.id === id;
      const was = r.el.classList.contains('is-open');
      r.el.classList.toggle('is-open', on);
      if (on) r.btn.setAttribute('aria-current', 'true'); else r.btn.removeAttribute('aria-current');
      r.more.inert = !on;
      if (on === was && animate) continue;
      gsap.killTweensOf(r);
      if (!animate || reduced()) { r.k = on ? 1 : 0; paint(r); continue; }
      gsap.to(r, on
        ? { k: 1, duration: 1.25, ease: 'elastic.out(1,0.5)', onUpdate: () => paint(r) }
        : { k: 0, duration: 0.42, ease: 'power3.out', onUpdate: () => paint(r) });
    }
  }
  const row = (id) => rows.find((r) => r.pizza.id === id);
  return {
    el, list, scroll, foot, get rows() { return rows; }, row, measure, select,
    family(f) {
      rows = all.filter((r) => r.family === f);
      for (const r of all) r.el.hidden = r.family !== f;
      chips.forEach((c) => { const on = c.dataset.id === f.id; c.setAttribute('aria-pressed', on); if (on) bar?.scrollTo({ left: c.offsetLeft - (bar.clientWidth - c.offsetWidth) / 2 }); });
      scroll.scrollTop = 0;
    },
    prices(mode, roll) { all.forEach((r, i) => r.price.set(priceOf(r.pizza, mode), { roll, delay: roll ? i * 28 : 0 })); },
    reveal(id, now) {
      const r = (id ? row(id) : rows.find((x) => x.el.classList.contains('is-open'))).el, a = r.offsetTop - 12, b = a + r.offsetHeight + 24;
      const v = scroll.scrollTop, H = scroll.clientHeight;
      if (scroll.scrollHeight <= H + 1) return;
      const to = a < v ? a : b > v + H ? Math.min(a, b - H) : null;
      if (to != null) scroll.scrollTo({ top: to, behavior: now || reduced() ? 'auto' : 'smooth' });
    },
  };
}
