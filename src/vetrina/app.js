// Styles « à la pelle » (Nerofumo, Corso) : les familles, puis trois vues par étapes ; le texte est présenté une fois le plat posé.
// Tout ce qui se voit est dans la feuille du style ; ici, la structure et les gestes.
import { FAMILIES, familyOf, ITEMS } from '../data/carte.js';
import { heading, clamp, h, ingredientLine, lerp, priceOf } from '../ui/format.js';
import { createIngredients, createMode, createTools } from '../ui/controls.js';
import { createPanel } from '../ui/panel.js';
import { createPrice } from '../ui/price.js';
import { around } from '../ui/loop.js';
import { createFamilies } from './families.js';
import { createKit, indexOf, isWide, many, reduced, root } from './kit.js';

const arrow = (d) => { const s = h('span', { class: 'arrow', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24"><path d="${d < 0 ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'}" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`; return s; };

export async function startStyle({ name, tagline, stage, fonts = [], ground = null, wide }) {
  const kit = createKit({ name, stage });
  const { state } = kit;
  root.style.setProperty('--open', 0); root.style.setProperty('--up', 0);

  /* ---------- le produit présenté ---------- */
  const dishes = ITEMS.map((p) => {
    const price = createPrice('dish__price');
    const words = p.name.split(' ').map((w) => h('span', { class: 'word' }, ...[...w].map((c) => h('span', { class: 'ltr' }, c))));
    let n = 0; words.forEach((w) => [...w.children].forEach((l) => l.style.setProperty('--n', n++)));
    const title = h('h2', { class: 'dish__name', 'aria-label': p.name }, h('span', { class: 'dish__fit', 'aria-hidden': 'true' }, ...words.flatMap((w, i) => (i ? [' ', w] : [w]))));
    const ings = createIngredients(p); [...ings.children].forEach((li, i) => { li.style.setProperty('--n', i); if (li.textContent.endsWith(',')) { li.textContent = li.textContent.slice(0, -1); li.append(h('span', { class: 'com' }, ',')); } });
    return { p, price, title, ings, el: h('article', { class: 'dish', 'aria-hidden': 'true' }, title, price.el, h('i', { class: 'dish__rule' }), ings) };
  });
  const dish = (id) => dishes.find((d) => d.p.id === id);
  const stack = h('div', { class: 'dishes' }, ...dishes.map((d) => d.el));
  const info = h('section', { class: 'info', 'aria-label': 'Produit choisi' }, stack);

  const mode = createMode((m) => kit.setMode(m));
  const tools = createTools({ onLayers: () => kit.setExploded(!state.exploded), onFamily: many ? () => kit.choose() : null });
  const all = h('button', { type: 'button', class: 'all', onclick: () => panel.snap('menu') }); // à la place de « à emporter » pour ce qui se sert à l’assiette
  const strip = h('div', { class: 'strip' }, tools.el);
  const card = h('div', { class: 'card' },
    h('button', { type: 'button', class: 'step', 'aria-label': 'Produit précédent', onclick: () => kit.step(-1) }, arrow(-1)), mode.el, all,
    h('button', { type: 'button', class: 'step', 'aria-label': 'Produit suivant', onclick: () => kit.step(1) }, arrow(1)));
  const brand = h('header', { class: 'brand' }, ...heading(name, 'la carte'));

  /* ---------- la carte entière ---------- */
  const rows = ITEMS.map((p) => {
    const price = createPrice('row__price');
    const btn = h('button', { type: 'button', class: 'row__btn', onclick: () => pick(p.id) },
      h('span', { class: 'row__name' }, p.name), h('i', { class: 'row__lead', 'aria-hidden': 'true' }), price.el, h('span', { class: 'row__line' }, ingredientLine(p)));
    return { p, price, btn, el: h('li', { class: 'row' }, btn) };
  });
  const scroll = h('div', { class: 'menu__scroll', 'data-scroll': true }, h('ol', { class: 'menu__list', role: 'list' }, ...rows.map((r) => r.el)),
    h('footer', { class: 'menu__foot' }, `${tagline}. Restaurant fictif, projet de démonstration.`));
  const chips = FAMILIES.map((f) => h('button', { type: 'button', class: 'chip', 'data-id': f.id, onclick: () => kit.enter(f) }, f.name));
  const menuEl = h('nav', { class: 'menu', 'aria-label': 'La carte', tabindex: '-1' }, many ? h('div', { class: 'chips', role: 'group', 'aria-label': 'Familles de la carte' }, ...chips) : null, scroll);
  const row = (id) => rows.find((r) => r.p.id === id), shown = () => rows.filter((r) => !r.el.hidden);
  const menu = { el: menuEl, reveal() {
    const { el } = row(state.id), a = el.offsetTop - 12, b = a + el.offsetHeight + 24;
    if (a < scroll.scrollTop || b > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = Math.max(0, a - scroll.clientHeight / 3);
  } };

  const sheet = h('div', { class: 'sheet', 'aria-hidden': 'true' });
  const cardPart = { el: card, info };
  const panel = createPanel({ root, card: cardPart, menu, strip, brand, isWide, reduced, onPlace: follow,
    onAt: (at) => {
      if (at === 'menu') { kit.stage?.pause(); menu.reveal(); } else kit.stage?.resume();
      if (at !== 'full') kit.stage?.resetView();
    } });
  kit.on('zoom', (z) => { if (z > 1.1 && !isWide() && panel.at === 'card') panel.snap('full'); }); // on zoome : la fiche s’efface et laisse l’écran au plat
  if (ground) document.body.prepend(ground); // sous l’image fixe comme sous la 3D
  const families = createFamilies({ families: FAMILIES, onPick: (f, image) => kit.enter(f, { id: f.hero, image }) });
  document.getElementById('app').replaceWith(h('main', {}, sheet, brand, strip, info, card, panel.grip), menuEl, families.el);

  /* ---------- présentation ---------- */
  function mark() {
    tools.item(kit.pizza());
    rows.forEach((r) => { const on = r.p.id === state.id; r.el.classList.toggle('is-on', on); if (on) r.btn.setAttribute('aria-current', 'true'); else r.btn.removeAttribute('aria-current'); });
  }
  function retire() { for (const d of dishes) { if (d.el.classList.contains('is-on')) d.el.classList.add('is-off'); d.el.classList.remove('is-on'); d.el.setAttribute('aria-hidden', 'true'); } root.classList.add('is-serving'); }
  kit.on('leave', () => { retire(); mark(); });
  kit.on('present', (p) => {
    pull(0);
    const d = dish(p.id); retire(); d.el.classList.remove('is-off');
    d.el.getBoundingClientRect(); // l’état de départ est posé avant la transition
    d.el.classList.add('is-on'); d.el.removeAttribute('aria-hidden'); root.classList.remove('is-serving');
  });
  const prices = (roll) => { for (const x of [...dishes, ...rows]) x.price.set(priceOf(x.p, state.mode), { roll: roll && !reduced() }); };
  kit.on('mode', (m) => { mode.set(m); prices(true); tools.set(false); });
  kit.on('layers', (v) => tools.set(v));
  /* ---------- les familles ---------- */
  function dress() {
    const f = kit.family, pizzas = !f.items[0].dish;
    rows.forEach((r) => { r.el.hidden = familyOf(r.p) !== f; }); scroll.scrollTop = 0;
    chips.forEach((c) => c.setAttribute('aria-pressed', c.dataset.id === f.id));
    mode.el.hidden = !pizzas; all.hidden = pizzas; all.textContent = `Voir les ${f.many}`; tools.family(f, pizzas);
    root.classList.toggle('is-dish', !pizzas); card.classList.toggle('is-single', f.items.length < 2);
    if (geo || was) layout();
  }
  kit.on('family', dress);
  kit.on('choose', ({ open: on, picked }) => {
    root.classList.toggle('is-choosing', on);
    for (const el of [strip, info, card, panel.grip, menuEl]) el.inert = on;
    if (on) { kit.stage?.pause(); families.show(kit.family); return; }
    kit.stage?.resume();
    if (!isWide()) { panel.snap('card'); panel.settle(); }
    if (!picked) families.close(); // sinon il s’efface de lui-même
  });
  function pick(id) { if (id !== state.id) kit.select(id, Math.sign(around(indexOf(id) - indexOf(state.id))) || 1); if (!isWide()) panel.snap('card'); }

  /* ---------- géométrie ---------- */
  let geo = null;
  function follow(t) {
    if (!geo) return;
    kit.setInsets(Object.fromEntries(Object.keys(geo.card).map((k) => [k, lerp(geo.card[k], geo.full[k], t)])));
  }
  /** chaque nom tient sur sa ligne, chaque liste sur deux : on resserre le corps, on ne coupe jamais */
  function fit() {
    for (const d of dishes) {
      const f = d.title.firstElementChild; f.style.fontSize = '';
      let size = parseFloat(getComputedStyle(f).fontSize);
      while (f.offsetWidth > d.title.clientWidth && size > 16) f.style.fontSize = (size -= 1) + 'px';
      const max = isWide() ? 99 : 2; d.ings.style.fontSize = ''; size = parseFloat(getComputedStyle(d.ings).fontSize);
      while (Math.round(d.ings.offsetHeight / parseFloat(getComputedStyle(d.ings).lineHeight)) > max && size > 12) d.ings.style.fontSize = (size -= 0.5) + 'px';
    }
  }
  let was = null, key = '';
  const keyOf = () => [window.innerWidth, window.innerHeight, info.offsetHeight, card.offsetHeight, brand.offsetHeight, menuEl.offsetWidth].join();
  function layout() {
    const W = window.innerWidth, H = window.innerHeight, big = isWide();
    if (big !== was) { was = big; root.classList.toggle('is-wide', big); if (big) panel.leave(); }
    fit();
    if (big) { geo = null; kit.setInsets(wide({ W, H, menu: menuEl, info, card, brand })); }
    else {
      panel.measure();
      const top = brand.offsetHeight, at = (b, gap) => ({ top: top + 6, right: W * 0.02, bottom: b + gap, left: W * 0.02 });
      geo = { card: at(panel.heights.card, 16), full: at(panel.heights.full, 8) };
      panel.settle();
    }
    key = keyOf();
  }

  /* ---------- gestes ---------- */
  const pull = (px) => { info.style.setProperty('--pull', px.toFixed(1)); };
  function bind(el) {
    let g = null, block = false;
    el.addEventListener('pointerdown', (e) => {
      if (isWide() || !e.isPrimary || e.button) return;
      g = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), vx: 0, vy: 0, axis: null }; block = false;
    });
    el.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.axis) {
        if (Math.hypot(dx, dy) < 9) return;
        g.axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
        if (g.axis === 'x' && panel.at === 'menu') { g = null; return; }
        if (g.axis === 'x') g.x += Math.sign(dx) * 9; else { g.y += Math.sign(dy) * 9; panel.grab(); }
        el.setPointerCapture(e.pointerId); block = true;
      }
      const now = performance.now(), dt = Math.max(1, now - g.t);
      g.vx = 0.6 * g.vx + 0.4 * ((e.clientX - g.lx) / dt); g.vy = 0.6 * g.vy + 0.4 * ((e.clientY - g.ly) / dt);
      g.lx = e.clientX; g.ly = e.clientY; g.t = now;
      if (g.axis === 'y') panel.drag(e.clientY - g.y); else pull(e.clientX - g.x);
    });
    const end = (e) => {
      if (!g || e.pointerId !== g.id) return;
      if (performance.now() - g.t > 70) g.vx = g.vy = 0;
      const { axis, vx, vy } = g, d = e.clientX - g.x; g = null;
      if (axis === 'y') return panel.drop(e.type === 'pointerup' ? vy : 0);
      if (axis !== 'x') return;
      if (e.type === 'pointerup' && (Math.abs(d) > window.innerWidth * 0.24 || (Math.abs(vx) > 0.35 && Math.sign(vx) === Math.sign(d)))) kit.step(d < 0 ? 1 : -1);
      else pull(0);
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', (e) => { if (block) { e.preventDefault(); e.stopPropagation(); block = false; } }, true);
  }
  [info, card, panel.grip].forEach(bind);
  { // la liste, une fois en haut, se rabat en tirant vers le bas
    let g = null;
    scroll.addEventListener('touchstart', (e) => { const t = e.touches[0]; g = isWide() || e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY, last: t.clientY, at: e.timeStamp, v: 0, on: false }; }, { passive: true });
    scroll.addEventListener('touchmove', (e) => {
      if (!g) return;
      const { clientX: x, clientY: y } = e.touches[0];
      if (!g.on) {
        if (Math.hypot(x - g.x, y - g.y) < 6) return;
        if (y < g.y || Math.abs(x - g.x) > y - g.y || scroll.scrollTop > 0) { g = null; return; }
        g.on = true; g.y = y; panel.grab();
      }
      e.preventDefault();
      g.v = 0.6 * g.v + 0.4 * ((y - g.last) / Math.max(1, e.timeStamp - g.at)); g.last = y; g.at = e.timeStamp;
      panel.drag(y - g.y);
    }, { passive: false });
    const end = (e) => { if (g?.on) panel.drop(e.type === 'touchend' && e.timeStamp - g.at < 70 ? g.v : 0); g = null; };
    scroll.addEventListener('touchend', end); scroll.addEventListener('touchcancel', end);
  }
  document.addEventListener('keydown', (e) => {
    if (kit.choosing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Escape') { if (!isWide() && panel.at !== 'card') panel.snap('card'); else if (state.exploded) kit.setExploded(false); else kit.stage?.resetView(); return; }
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    if (!isWide() && panel.at === 'menu') { const list = shown(), at = list.findIndex((r) => r.el.contains(document.activeElement)); return list[clamp(at + d, 0, list.length - 1)].btn.focus(); }
    const inMenu = menuEl.contains(document.activeElement); kit.step(d);
    if (inMenu) row(state.id).btn.focus({ preventScroll: true });
  });

  /* ---------- départ ---------- */
  const loaded = Promise.all(fonts.map((f) => document.fonts.load(f)));
  await Promise.race([loaded, new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {});
  mode.set(state.mode); tools.set(false); prices(false); dress(); mark(); layout();
  if (kit.choosing) { root.classList.add('is-choosing'); for (const el of [strip, info, card, panel.grip, menuEl]) el.inert = true; families.show(null); }
  let q = 0; const again = () => { cancelAnimationFrame(q); q = requestAnimationFrame(layout); };
  const ro = new ResizeObserver(() => { if (keyOf() !== key) again(); }); [info, card, menuEl].forEach((el) => ro.observe(el));
  window.addEventListener('resize', again); loaded.then(again, again);
  root.classList.add('is-ready');
  kit.start();
}
