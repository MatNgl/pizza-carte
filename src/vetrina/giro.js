// Giro : la carte est une roue. On la tourne du pouce ; la pizza choisie sort de son logement et passe en grand.
// Trois hauteurs, une étape à la fois : 0 la pizza seule, 1 la demi-roue, 2 la roue entière avec les huit pizzas.
import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource-variable/figtree/wght.css';
import './base.css';
import './giro.css';
import { gsap } from 'gsap';
import { FAMILIES, ITEMS } from '../data/carte.js';
import { photoUrl } from '../data/files.js';
import { clamp, euros, h, lerp, priceOf } from '../ui/format.js';
import { createIngredients, createMode, createTools } from '../ui/controls.js';
import { createPrice } from '../ui/price.js';
import { around, deck, loop } from '../ui/loop.js';
import { createFamilies } from './families.js';
import { backLink, createKit, indexOf, isWide, many, reduced, root } from './kit.js';

const RAD = Math.PI / 180;
const ease = (v) => v * v * (3 - 2 * v);
const kit = createKit({ name: 'Giro', stage: { change: 'swing', props: { box: 'box_giro' }, look: { tint: '#7d63b5', bounce: 0.2, fill: 0.9 } } });
const { state } = kit;
const s = { t: indexOf(state.id), p: 1 }; // t : rang en haut de la roue, sans bornes ; p : la vue

/* ---------- structure ---------- */
const disc = h('div', { class: 'disc', 'aria-hidden': 'true' });
// Une famille courte est répétée pour garnir le bord de la roue ; la roue entière, elle, ne montre chaque produit qu’une fois.
const n = () => deck.items.length;
let items = [], M = 0;
const near2 = (d) => { const v = ((d % M) + M) % M; return v > M / 2 ? v - M : v; }; // écart entre deux logements
const makeSlot = (p, i) => {
  const price = createPrice('slot__price');
  const img = h('img', { src: photoUrl(p, true), alt: '', width: 192, height: 192, draggable: 'false' });
  const label = h('span', { class: 'slot__label' }, h('span', { class: 'slot__name' }, p.name), price.el);
  const el = h('button', { type: 'button', class: 'slot', onclick: () => { turn(s.t + near2(i - s.t)); if (view === 2) go(1); } }, h('i', { class: 'slot__hole' }), img, label);
  if (i >= n()) { el.setAttribute('aria-hidden', 'true'); el.dataset.copy = ''; }
  return { p, el, img, label, price, hole: el.firstElementChild };
};
function garnish() {
  M = n() < 2 ? 1 : n() * Math.ceil(6 / n());
  items = Array.from({ length: M }, (_, i) => makeSlot(deck.items[i % n()], i));
  disc.after(...items.map((i) => i.el));
}
const dishes = ITEMS.map((p) => {
  const price = createPrice('dish__price'), name = h('span', { class: 'dish__name' }, p.name);
  const head = h('div', { class: 'dish__head' }, name, price.el), ings = createIngredients(p);
  return { p, price, head, ings, el: h('div', { class: 'dish' }, head, ings) };
});
const title = h('h2', { class: 'vh' });
const info = h('section', { class: 'info', 'aria-label': 'Produit choisi' }, title, h('div', { class: 'dishes' }, ...dishes.map((d) => d.el)));
const mode = createMode((m) => kit.setMode(m)), tools = createTools({ onLayers: () => kit.setExploded(!state.exploded), onFamily: many ? () => kit.choose() : null });
const hub = h('button', { type: 'button', class: 'hub', onclick: () => kit.choose() }); // au centre de la roue entière : la famille, et le chemin vers les autres
const chevron = h('button', { type: 'button', class: 'grip', onclick: () => go(view === 1 ? 2 : 1) });
chevron.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const brand = h('header', { class: 'brand' }, h('h1', { class: 'brand__name' }, 'Giro', h('span', { class: 'vh' }, ', la carte')), backLink('giro'));
const wheel = h('nav', { class: 'wheel', 'aria-label': 'La carte, en roue' }, disc);
const families = createFamilies({ families: FAMILIES, onPick: (f, image) => kit.enter(f, { id: f.hero, image }) });
const parts = [wheel, info, tools.el, mode.el, chevron, hub];
document.getElementById('app').replaceWith(h('main', {}, ...parts, brand), families.el);

/* ---------- géométrie : tout se déduit de t et p ---------- */
let g = null, view = 1;
function measure() {
  const W = window.innerWidth, H = window.innerHeight, top = brand.offsetHeight, wide = isWide();
  root.classList.toggle('is-wide', wide);
  if (wide) {
    const k = clamp(H / 900, 0.62, 1.35), pw = clamp(W * 0.36, 320, 640), R = H * 1.02;
    g = { wide, W, H, top, k, pw, R, ring: R - 62 * k, size: 92 * k, step: 6.4 };
    info.style.width = pw - 62 * k - 46 * k - W * 0.026 + 'px';
  } else {
    const k = clamp(Math.min(W / 390, H / 600), 0.8, 1.6), safe = parseFloat(getComputedStyle(root).getPropertyValue('--safe-px')) || 0;
    const R = Math.max(370 * k, W * 0.95), H1 = (mode.el.hidden ? 188 : 234) * k + safe, H0 = 128 * k + safe;
    // la roue entière déborde un peu des côtés ; ses pizzas et leurs noms, jamais
    const R2 = Math.min(232 * k, (H - top) / 2 - 6), r2 = Math.min(W / 2 - 48 * k, R2 - 72 * k);
    g = { wide, W, H, top, k, R, R2, H1, H0, r2, cy2: top + (H - top) / 2 };
    info.style.width = Math.min(W - 40, 336 * k) + 'px'; mode.el.style.width = 208 * k + 'px';
  }
  root.style.setProperty('--k', g.k); disc.style.width = disc.style.height = 2 * g.R + 'px';
  for (const d of dishes) { // le nom et le prix sur une ligne, les ingrédients sur deux : le corps s’adapte
    d.head.style.fontSize = d.ings.style.fontSize = '';
    let f = parseFloat(getComputedStyle(d.head).fontSize);
    const room = wide ? info.clientWidth + 0.5 : 256 * g.k; // sur mobile, entre les pizzas voisines
    while (d.head.firstElementChild.offsetWidth + d.price.el.offsetWidth + f * 0.42 > room && f > 15) d.head.style.fontSize = (f -= 0.5) + 'px';
    f = parseFloat(getComputedStyle(d.ings).fontSize);
    while (Math.round(d.ings.offsetHeight / parseFloat(getComputedStyle(d.ings).lineHeight)) > (wide ? 3 : 2) && f > 12) d.ings.style.fontSize = (f -= 0.5) + 'px';
  }
}
const T = (el, x, y, rest = '') => { el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)${rest}`; };
function paint() {
  if (!g) return;
  const near = Math.round(s.t), off = s.t - near, { k } = g;
  dishes.forEach((d) => { const on = d.p === deck.items[loop(near)]; d.el.classList.toggle('is-on', on); if (on) d.el.style.opacity = clamp(1.12 - Math.abs(off) * 2.6, 0, 1); });
  if (g.wide) {
    const cx = g.pw - g.R, cy = g.H / 2 - 24 * k;
    T(disc, cx - g.R, cy - g.R);
    items.forEach((it, i) => {
      const even = n() % 2 ? 0 : 0.5, c = M / 2 - even, d = (((i - s.t + c) % M) + M) % M - c, m = Math.min(1, Math.abs(d)), a = (d + Math.sign(d) * m * 0.32) * g.step * RAD, sel = 1 - m;
      place(it, cx + g.ring * Math.cos(a), cy + g.ring * Math.sin(a), g.size, 1 - sel, a, clamp((n() / 2 - Math.abs(d - even)) * 3.3, 0, 1), 1 - ease(sel), 'left');
    });
    T(info, g.pw - 62 * k - 46 * k - info.offsetWidth, cy - info.offsetHeight / 2 - off * 60 * k);
    return;
  }
  const u = clamp(s.p - 1, 0, 1), q = clamp(1 - s.p, 0, 1), e = ease(u);
  const R = lerp(g.R, g.R2, e), top = lerp(g.H - lerp(g.H1, g.H0, q), g.cy2 - g.R2, e), cy = top + R, r = lerp(g.R - 38 * k, g.r2, e), full = 360 / Math.max(2, n()), step = lerp(15, full, e);
  T(disc, g.W / 2 - g.R, cy - g.R, ` scale(${(R / g.R).toFixed(4)})`);
  items.forEach((it, i) => {
    const d = near2(i - s.t), a = d * step * RAD, sel = 1 - Math.min(1, Math.abs(d));
    place(it, g.W / 2 + r * Math.sin(a), cy - 14 * k * e - r * Math.cos(a), lerp(62, 60, e) * k, lerp(1 - ease(sel), 1, e) * (1 - ease(q)), a, lerp(1, clamp((n() / 2 + 0.12 - Math.abs(d)) * 9, 0, 1), e), ease(clamp(u * 2 - 1, 0, 1)), 'under');
    it.hole.style.opacity = 1 - q;
  });
  const swing = -off * (g.R - 90 * k) * step * RAD, it = top + lerp(lerp(85 * k, 34 * k, q), 60 * k, e);
  T(info, g.W / 2 - info.offsetWidth / 2 + swing, it, ` rotate(${(-off * step).toFixed(2)}deg)`);
  info.style.opacity = clamp(1 - u * 3, 0, 1); info.style.visibility = u > 0.33 ? 'hidden' : '';
  const mh = mode.el.offsetHeight;
  T(mode.el, g.W / 2 - mode.el.offsetWidth / 2, lerp(top + 178 * k, g.cy2 - 14 * k - mh / 2 + 9 * k, e)); mode.el.style.opacity = clamp(1 - q * 2.2, 0, 1); mode.el.style.visibility = q > 0.45 ? 'hidden' : '';
  T(hub, g.W / 2 - hub.offsetWidth / 2, g.cy2 - 14 * k - (mode.el.hidden ? hub.offsetHeight / 2 : mh / 2 + 36 * k)); hub.style.opacity = clamp(u * 3 - 2, 0, 1); hub.style.visibility = u < 0.7 ? 'hidden' : '';
  T(tools.el, 12, Math.min(g.H, top) - 50); tools.el.style.opacity = clamp(1 - u * 4, 0, 1); tools.el.style.visibility = u > 0.25 ? 'hidden' : '';
  T(chevron, g.W / 2 - 24, top + lerp(lerp(14 * k, -8 * k, q), -3 * k, e), ` scale(1,${lerp(1, -1, e).toFixed(3)})`);
  kit.canvas.style.opacity = kit.still.style.opacity = 1 - e; kit.canvas.style.visibility = u > 0.98 ? 'hidden' : '';
  kit.setInsets({ top: g.top + 4, left: g.W * 0.02, right: g.W * 0.02, bottom: g.H - (g.H - lerp(g.H1, g.H0, q)) + 14 });
}
/** un logement et sa pizza ; full : part de la pizza encore dans la roue */
function place(it, x, y, size, full, a, alpha, label, side) {
  T(it.el, x - size / 2, y - size / 2); it.el.style.width = it.el.style.height = size + 'px'; it.el.style.opacity = alpha; it.el.style.visibility = alpha < 0.02 ? 'hidden' : '';
  it.img.style.transform = `rotate(${it.p.face ? 0 : (a / RAD * 1.6).toFixed(1)}deg) scale(${(full * (it.p.face ? 0.82 : 1)).toFixed(3)})`;
  it.label.style.opacity = label; it.label.style.pointerEvents = label > 0.5 ? 'auto' : 'none'; it.label.dataset.side = side;
}

/* ---------- actions ---------- */
let aim = s.t;
function mark() {
  title.textContent = kit.pizza().name;
  items.forEach((it) => { const on = it.p.id === state.id; it.el.classList.toggle('is-on', on); if (on) it.el.setAttribute('aria-current', 'true'); else it.el.removeAttribute('aria-current'); });
}
/** amène un rang en haut : la roue et la pizza tournent du même élan */
function turn(to, { silent = false } = {}) {
  to = Math.round(to); aim = to;
  const id = deck.items[loop(to)].id, d = around(to - indexOf(state.id));
  kit.stage?.setLean?.(0);
  gsap.killTweensOf(s, 't');
  if (!silent && id !== state.id) kit.select(id, Math.sign(d) || 1);
  if (reduced()) { s.t = to; paint(); } else gsap.to(s, { t: to, duration: 0.92, ease: 'back.out(1.15)', onUpdate: paint });
  mark();
}
function go(to) {
  to = clamp(to, 0, 2); const was = view; view = to;
  if (to !== was) { if (to === 2) kit.stage?.pause(); else kit.stage?.resume(); if (to !== 0) kit.stage?.resetView(); }
  kit.setZoomLimit(isWide() || to === 0 ? 2.6 : 1.6);
  chevron.setAttribute('aria-label', ['Rouvrir la roue', `Voir les ${kit.family.many}`, 'Revenir au produit'][to]); chevron.setAttribute('aria-expanded', to === 2);
  items.forEach((it, i) => { it.el.tabIndex = (to || isWide()) && i < n() ? 0 : -1; });
  gsap.killTweensOf(s, 'p');
  if (reduced()) { s.p = to; paint(); } else gsap.to(s, { p: to, duration: 0.62, ease: 'power3.out', onUpdate: paint });
}
kit.on('leave', () => { const i = indexOf(state.id); if (loop(aim) !== i) turn(aim + around(i - aim), { silent: true }); mark(); });
const prices = (roll) => {
  for (const x of [...items, ...dishes]) x.price.set(priceOf(x.p, state.mode), { roll: roll && !reduced() });
  items.forEach((it) => it.el.setAttribute('aria-label', `${it.p.name}, ${euros(priceOf(it.p, state.mode))}`));
};
kit.on('mode', (m) => { mode.set(m); prices(true); tools.set(false); });
kit.on('layers', (v) => tools.set(v));

/* ---------- les familles ---------- */
function dress() {
  const f = kit.family, pizzas = !f.items[0].dish;
  items.forEach((it) => it.el.remove()); garnish(); prices(false);
  gsap.killTweensOf(s, 't'); s.t = aim = Math.max(0, indexOf(state.id));
  mode.el.hidden = !pizzas; tools.family(f, pizzas); hub.textContent = f.name; hub.setAttribute('aria-label', `${f.name}, changer de famille`); root.classList.toggle('is-dish', !pizzas);
}
kit.on('family', () => { dress(); layout(); });
kit.on('choose', ({ open, picked }) => {
  root.classList.toggle('is-choosing', open); parts.forEach((el) => { el.inert = open; });
  if (open) { kit.stage?.pause(); families.show(kit.family); return; }
  kit.stage?.resume(); go(1); gsap.killTweensOf(s, 'p'); s.p = 1; paint(); if (!picked) families.close();
});

/* ---------- le pouce : en travers on tourne, en hauteur on change de vue ---------- */
function bind(el) {
  let d = null, block = false;
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button) return;
    d = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, at: performance.now(), vx: 0, vy: 0, axis: null }; block = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.axis) {
      if (Math.hypot(dx, dy) < 9) return;
      d.axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
      if (g.wide) d.axis = 'x';
      if (d.axis === 'x' && n() < 2) { d = null; return; }
      d.x = e.clientX; d.y = e.clientY; d.t = s.t; d.p = s.p; d.v = view;
      gsap.killTweensOf(s, d.axis === 'x' ? 't' : 'p'); el.setPointerCapture(e.pointerId); block = true;
    }
    const now = performance.now(), dt = Math.max(1, now - d.at);
    d.vx = 0.6 * d.vx + 0.4 * ((e.clientX - d.lx) / dt); d.vy = 0.6 * d.vy + 0.4 * ((e.clientY - d.ly) / dt); d.lx = e.clientX; d.ly = e.clientY; d.at = now;
    if (d.axis === 'x') {
      s.t = d.t - (g.wide ? e.clientY - d.y : e.clientX - d.x) / stepPx();
      if (view < 2) kit.stage?.setLean?.(clamp(aim - s.t, -1, 1));
    } else {
      const raw = d.p - (e.clientY - d.y) / (g.H * 0.42), lo = Math.max(0, d.v - 1), hi = Math.min(2, d.v + 1); // jamais plus d’une vue par geste
      s.p = clamp(raw > hi ? hi + (raw - hi) * 0.1 : raw < lo ? lo + (raw - lo) * 0.1 : raw, 0, 2);
    }
    paint();
  });
  const end = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const o = d; d = null;
    if (!o.axis) return;
    if (performance.now() - o.at > 70 || e.type !== 'pointerup') o.vx = o.vy = 0;
    if (o.axis === 'x') { const v = g.wide ? o.vy : o.vx; turn(s.t - clamp((v * 150) / stepPx(), -2.4, 2.4)); }
    else go(Math.abs(o.vy) > 0.35 ? clamp(o.v - Math.sign(o.vy), 0, 2) : Math.abs(s.p - o.v) > 0.26 ? clamp(o.v + Math.sign(s.p - o.v), 0, 2) : o.v);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => { if (block) { e.preventDefault(); e.stopPropagation(); block = false; } }, true);
}
const stepPx = () => (g.wide ? g.ring * g.step * RAD : view === 2 ? g.r2 * Math.min(90, 360 / n()) * RAD : (g.R - 38 * g.k) * 15 * RAD);
[wheel, info, chevron, mode.el].forEach(bind);
{ // molette sur la roue : un cran par poussée
  let sum = 0, last = 0;
  const wheelie = (e) => { if (!isWide() || n() < 2) return; e.preventDefault(); const now = performance.now(); if (now - last < 260) return; sum += e.deltaY; if (Math.abs(sum) > 30) { turn(aim + Math.sign(sum)); sum = 0; last = now; } };
  [wheel, info].forEach((el) => el.addEventListener('wheel', wheelie, { passive: false }));
}
document.addEventListener('keydown', (e) => {
  if (kit.choosing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key === 'Escape') { if (!isWide() && view !== 1) go(1); else if (state.exploded) kit.setExploded(false); else kit.stage?.resetView(); return; }
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (d && n() > 1) { e.preventDefault(); turn(aim + d); }
});

/* ---------- départ ---------- */
function layout() {
  measure(); paint();
  if (g.wide) { kit.setInsets({ left: g.pw + 6, right: g.W * 0.03, top: g.top * 0.5, bottom: g.H * 0.09 }); kit.canvas.style.opacity = kit.still.style.opacity = ''; kit.canvas.style.visibility = ''; for (const el of [info, mode.el, tools.el, chevron, hub]) { el.style.opacity = ''; el.style.visibility = ''; } for (const el of [mode.el, tools.el]) { el.style.transform = ''; el.style.width = ''; } }
  kit.setZoomLimit(g.wide || view === 0 ? 2.6 : 1.6);
}
(async () => {
  const fonts = Promise.all([document.fonts.load("400 30px 'Bagel Fat One'"), document.fonts.load("400 16px 'Figtree Variable'")]);
  await Promise.race([fonts, new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {});
  mode.set(state.mode); tools.set(false); dress(); prices(false); mark(); layout(); go(1);
  if (kit.choosing) { root.classList.add('is-choosing'); parts.forEach((el) => { el.inert = true; }); families.show(null); }
  let q = 0; const again = () => { cancelAnimationFrame(q); q = requestAnimationFrame(layout); };
  window.addEventListener('resize', again); fonts.then(again, again);
  root.classList.add('is-ready');
  if (!reduced()) { const to = s.t; gsap.fromTo(s, { t: to - 1.6 }, { t: to, duration: 1.5, ease: 'power3.out', onUpdate: paint }); }
  kit.start();
})();
