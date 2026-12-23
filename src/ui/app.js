import { gsap } from 'gsap';
import { PIZZAS, pizzaById } from '../data/pizzas.js';
import { clamp, euros, h, lerp, priceOf } from './format.js';
import { setTokens, TOKENS } from './palette.js';
import { createWash } from './wash.js';
import { createMenu } from './menu.js';
import { createCard } from './card.js';
import { createPanel } from './panel.js';
import { createLoader } from './loader.js';
import { createPrice } from './price.js';
import { createBrand, createMode, createTools } from './controls.js';

// une seule définition de « grand écran », partagée avec le CSS par la classe .is-wide
const WIDE = window.matchMedia('(min-width: 640px) and (min-aspect-ratio: 1/1)');
const CALM = window.matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const isWide = () => WIDE.matches;
const reduced = () => CALM.matches;
const index = (id) => PIZZAS.findIndex((p) => p.id === id);

/* ---------- état et adresse ---------- */
function readHash() {
  const [id, mode] = decodeURIComponent(location.hash.slice(1)).split('/');
  return { id: pizzaById(id) ? id : null, mode: mode === 'emporter' ? 'box' : 'table' };
}
const first = readHash();
const state = { id: first.id ?? PIZZAS[0].id, mode: first.mode, exploded: false, pin: null };
const writeHash = () => history.replaceState(null, '', `#${state.id}${state.mode === 'box' ? '/emporter' : ''}`);

/* ---------- structure ---------- */
const canvas = document.getElementById('scene');
const sheets = h('div', { class: 'sheets', 'aria-hidden': 'true' });
const still = h('img', { class: 'still', alt: '', hidden: true, decoding: 'async' });
const under = h('div', { class: 'under' }, still); // attente et image fixe, sous le canvas
const live = h('p', { class: 'vh', 'aria-live': 'polite' });

const brand = createBrand();
const mode = createMode((m) => setMode(m));
const tools = createTools({ onLayers: () => layersAction() });
const price = createPrice('strip__price');
const strip = h('div', { class: 'strip' });
const front = h('div', { class: 'front' }, h('i', { class: 'lip' }), strip);
const frontRoot = h('div', { class: 'fronts' }, front);

const menu = createMenu({ onPick: pick, onPeek: peek, onPin: pin, reduced });
const card = createCard({ onStep: step, onPeek: peek, onPin: pin, reduced });
const panel = createPanel({ root, scene: [canvas, under], card, menu, strip, brand, isWide, reduced,
  onPlace: (t) => followPanel(t),
  onAt: (at) => {
    paintTheme(); limitZoom();
    if (at === 'menu') stage?.pause(); else stage?.resume(); // cachée, la 3D se repose
    if (at !== 'full' && zoomed) stage?.resetView?.();
    if (at === 'menu') menu.reveal(state.id, true);
  } });
const main = h('main', {}, frontRoot, card.el, panel.grip);

canvas.before(sheets);
canvas.before(under);
document.getElementById('app').replaceWith(main, menu.el, live);

/* ---------- géométrie réelle ---------- */
// un peu d’air autour de la pizza : les lettres géantes doivent rester lisibles derrière elle
const air = (i, W, H, k) => {
  const a = Math.round(Math.min(W - i.left - i.right, H - i.top - i.bottom) * k);
  return { top: i.top + a, right: i.right + a, bottom: i.bottom + a, left: i.left + a };
};
let geos = null; // { card, full } sur mobile, { card } sur grand écran
const geometry = () => { geos ??= measureGeometry(); return (panel.at === 'full' && geos.full) || geos.card; };
function measureGeometry() {
  const W = window.innerWidth, H = window.innerHeight;
  if (isWide()) {
    const left = menu.el.offsetWidth, sh = strip.offsetHeight;
    return { card: { wide: true, stage: { left, top: 0, width: W - left, height: H }, big: { top: 0, bottom: H - sh - 6 },
      insets: air({ top: 0, right: 0, bottom: sh, left }, W, H, 0.055) } };
  }
  const bh = brand.offsetHeight, ch = card.el.offsetHeight, qh = card.quiet.offsetHeight;
  const at = (b, gap) => ({ wide: false, stage: { left: 0, top: 0, width: W, height: H }, big: { top: bh + 4, bottom: H - b - 8 },
    insets: air({ top: bh, right: 0, bottom: b + gap, left: 0 }, W, H, 0.02) });
  return { card: at(ch, 10), full: at(qh, 4) };
}
/** place l’attente et l’image fixe au centre de la zone libre */
function centre(i = geometry().insets) {
  const w = window.innerWidth - i.left - i.right, hh = window.innerHeight - i.top - i.bottom;
  const free = { x: i.left + w / 2, y: i.top + hh / 2, d: Math.min(w, hh) * 0.92 };
  for (const [k, v] of Object.entries(free)) root.style.setProperty(`--free-${k}`, v + 'px');
  return free;
}

const wash = createWash({ sheets, frontRoot, front, geometry, reduced });

let wasWide = null, sizeKey = '';
const keyOf = () => [menu.el.offsetWidth, strip.offsetHeight, card.el.offsetHeight, card.quiet.offsetHeight, brand.offsetHeight, window.innerWidth, window.innerHeight].join();
function layout() {
  const wide = isWide();
  if (wide !== wasWide) {
    wasWide = wide;
    root.classList.toggle('is-wide', wide);
    if (wide) {
      panel.leave(); card.quiet.remove();
      menu.el.prepend(brand); menu.el.append(menu.foot); strip.append(price.el, tools.el, mode.el);
    } else {
      front.prepend(brand); front.append(card.quiet); menu.scroll.append(menu.foot);
      strip.append(tools.el); card.slot.append(mode.el); price.el.remove();
    }
  }
  if (!wide) panel.measure();
  menu.measure(); card.measure();
  if (!wide) panel.measure();
  geos = null; geometry(); centre();
  if (wide) { root.style.setProperty('--menu-w', menu.el.offsetWidth + 'px'); stage?.setInsets(geometry().insets); }
  else panel.settle();
  wash.refit();
  paintTheme(); limitZoom();
  sizeKey = keyOf();
}

/** t : 0 panneau normal, 1 plein écran. La pizza et les lettres géantes suivent le doigt */
function followPanel(t) {
  const { card: a, full: b } = geos;
  wash.blend(a, b, t);
  const i = Object.fromEntries(Object.keys(a.insets).map((k) => [k, lerp(a.insets[k], b.insets[k], t)]));
  centre(i); stage?.setInsets(i);
}
/** dans le panneau normal, la pizza ne grossit qu’un peu ; en plein écran, librement */
const limitZoom = () => stage?.setZoomLimit?.(isWide() || panel.at === 'full' ? 2.6 : 1.2);

/* ---------- peinture ---------- */
function paintFront() {
  const p = pizzaById(state.id);
  setTokens(front, p.id);
  price.set(priceOf(p, state.mode));
}
function paintPage() {
  const p = pizzaById(state.id);
  for (const el of [menu.el, card.el, root]) setTokens(el, p.id);
  paintTheme();
  document.title = `${p.name}, ${euros(priceOf(p, state.mode))} | Brace Viva`;
}
/** la couleur qui touche le haut de l’écran déborde sous la barre d’état du téléphone.
    Safari iOS ignore un theme-color modifié sur place : on remplace le nœud, et le fond de page suit */
function paintTheme() {
  const t = TOKENS[state.id], c = isWide() || panel.at === 'full' ? t.stage : t.panel;
  root.style.background = document.body.style.background = c;
  const old = document.querySelector('meta[name="theme-color"]');
  if (old?.content !== c) { old?.remove(); document.head.append(h('meta', { name: 'theme-color', content: c })); }
}
function announce() {
  const p = pizzaById(state.id);
  live.textContent = `${p.name}, ${euros(priceOf(p, state.mode))}, ${state.mode === 'box' ? 'à emporter' : 'sur place'}`;
}

/* ---------- actions ---------- */
const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const visible = () => panel.height;
let lastShow = 0, showTimer = 0;
function showOnStage() {
  if (standIn) { standIn = false; still.hidden = true; }
  still3d();
  if (!stageOn) return;
  clearTimeout(showTimer);
  const now = performance.now(), go = () => { stage.show(state.id, { mode: state.mode }); };
  if (now - lastShow < 160) showTimer = setTimeout(go, 160); else go();
  lastShow = now;
}

function select(id, { origin, handle } = {}) {
  if (id === state.id) return;
  state.id = id; state.pin = null;
  if (state.exploded) { state.exploded = false; setLayers(); stage?.setExploded(false); }
  markIngredient(null); stage?.highlight(null);
  const p = pizzaById(id);
  if (handle) handle.commit();
  else wash.run(p, origin ?? (isWide() ? mid(menu.row(id).btn) : centre()), paintFront, { enter: !booting });
  paintPage(); writeHash(); announce();
  menu.select(id); menu.reveal(id);
  card.go(index(id));
  showOnStage();
}

function pick(id, e) {
  const wasOpen = !isWide();
  const btn = menu.row(id).btn;
  const m = mid(btn);
  const origin = e?.clientX || e?.clientY ? { x: e.clientX, y: e.clientY } : m; // clic clavier : centre de la ligne
  if (id === state.id) { if (!wasOpen) replay(); }
  else select(id, { origin });
  if (wasOpen) panel.snap('card');
}

function step(dir, { focus = false } = {}) {
  const i = (index(state.id) + dir + PIZZAS.length) % PIZZAS.length;
  const id = PIZZAS[i].id;
  const origin = isWide() ? mid(menu.row(id).btn) : { x: dir > 0 ? window.innerWidth : 0, y: window.innerHeight - visible() * 0.45 };
  select(id, { origin });
  if (focus) menu.row(id).btn.focus({ preventScroll: true });
}

function setMode(m, { roll = true } = {}) {
  if (m === state.mode) return;
  state.mode = m;
  if (state.exploded) { state.exploded = false; setLayers(); stage?.setExploded(false); }
  mode.set(m); writeHash(); announce();
  roll = roll && !reduced();
  menu.prices(m, roll); card.prices(m, roll);
  price.set(priceOf(pizzaById(state.id), m), { roll });
  if (roll) price.el.animate([{ fontStretch: '78%' }, { fontStretch: m === 'box' ? '56%' : '110%', offset: 0.3 }, { fontStretch: '78%' }], { duration: 700, easing: 'ease-out' });
  document.title = document.title.replace(/, [^|]+ \|/, `, ${euros(priceOf(pizzaById(state.id), m))} |`);
  if (stageOn) stage.setMode(m);
}

/* pizza agrandie : le texte se retire, et le même bouton ramène la vue entière */
let zoomed = false;
const setLayers = () => tools.set(state.exploded, zoomed);
function setZoomed(on) {
  if (zoomed === on) return;
  zoomed = on; root.classList.toggle('is-zoomed', on); setLayers();
  card.calm(on);
}
const layersAction = () => (zoomed ? stage?.resetView?.() : setExploded(!state.exploded));
function setExploded(on) { state.exploded = on; setLayers(); stage?.setExploded(on); }
function replay() {
  if (state.exploded) setExploded(false);
  if (stageOn) stage.replay();
  if (!gsap.isTweening(wash.current)) wash.enter();
  still3d(true);
}

/* ---------- ingrédients ---------- */
function markIngredient(id) {
  for (const b of document.querySelectorAll('main .ing, .menu .ing')) {
    const own = b.closest('.is-on, .is-open');
    b.classList.toggle('is-lit', !!own && b.dataset.ing === id);
    b.setAttribute('aria-pressed', !!own && b.dataset.ing === state.pin);
  }
}
function peek(id) { const v = id ?? state.pin; markIngredient(v); stage?.highlight(v); }
function pin(id) { state.pin = state.pin === id ? null : id; markIngredient(state.pin); stage?.highlight(state.pin); }

/* ---------- mobile : glisser le panneau ---------- */
function bindSwipe(el) {
  let g = null, block = false;
  const vibe = () => performance.now();
  const begin = (dir) => {
    const i = index(state.id), n = i + dir;
    if (n < 0 || n >= PIZZAS.length) return { dir, i, handle: null };
    const keep = state.id;
    const handle = wash.grab(PIZZAS[n], { x: dir > 0 ? window.innerWidth + 10 : -10, y: window.innerHeight - visible() * 0.62 },
      () => setTokens(front, PIZZAS[n].id));
    return { dir, i, n, handle, back: () => { if (state.id === keep) setTokens(front, keep); } };
  };
  el.addEventListener('pointerdown', (e) => {
    if (isWide() || !e.isPrimary || e.button) return;
    g = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: vibe(), vx: 0, vy: 0, axis: null, id: e.pointerId, dy: 0 };
    block = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    let dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.axis) {
      if (Math.hypot(dx, dy) < 9) return;
      g.axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
      if (g.axis === 'x' && panel.at === 'menu') { g = null; return; }
      // on ne retire que le seuil : un geste vif peut avoir déjà parcouru bien plus
      if (g.axis === 'x') { g.x += Math.sign(dx) * 9; dx = e.clientX - g.x; } else { g.y += Math.sign(dy) * 9; dy = e.clientY - g.y; }
      if (g.axis === 'y') panel.grab();
      if (g.axis === 'x') { wash.settle(); card.set(index(state.id)); }
      el.setPointerCapture(e.pointerId); block = true;
    }
    const now = vibe(), dt = Math.max(1, now - g.t);
    g.vx = 0.6 * g.vx + 0.4 * ((e.clientX - g.lx) / dt); g.vy = 0.6 * g.vy + 0.4 * ((e.clientY - g.ly) / dt);
    g.lx = e.clientX; g.ly = e.clientY; g.t = now;
    if (g.axis === 'y') return panel.drag(dy);
    const f = clamp(-dx / (window.innerWidth * 0.72), -1, 1), dir = Math.sign(f) || 1;
    if (!g.s || g.s.dir !== dir) { g.s?.handle?.drop(g.s.back); g.s = begin(dir); }
    const a = Math.abs(f);
    card.set(g.s.i + (g.s.handle ? f : f * 0.35));
    g.s.handle?.set(a * 0.8);
    g.f = a;
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (vibe() - g.t > 70) g.vx = g.vy = 0; // doigt arrêté avant de lâcher : pas d’élan
    const { axis, s, f = 0, vx, vy } = g;
    g = null;
    if (axis === 'y') return panel.drop(e.type === 'pointerup' ? vy : 0);
    if (axis !== 'x' || !s) return;
    const flick = Math.abs(vx) > 0.35 && Math.sign(-vx) === s.dir;
    if (e.type === 'pointerup' && s.handle && (f > 0.4 || flick)) {
      select(PIZZAS[s.n].id, { handle: s.handle }); price.set(priceOf(PIZZAS[s.n], state.mode));
    } else { s.handle?.cancel(s.back); card.go(s.i); }
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => { if (block) { e.preventDefault(); e.stopPropagation(); block = false; } }, true);
}

// la liste, une fois en haut, se rabat en tirant vers le bas : même feuille, même trajet
{
  let g = null;
  menu.scroll.addEventListener('touchstart', (e) => {
    const t = e.touches[0]; g = isWide() || e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY, last: t.clientY, at: e.timeStamp, v: 0, on: false };
  }, { passive: true });
  menu.scroll.addEventListener('touchmove', (e) => {
    if (!g) return;
    const { clientX: x, clientY: y } = e.touches[0];
    if (!g.on) {
      if (Math.hypot(x - g.x, y - g.y) < 6) return;
      if (y < g.y || Math.abs(x - g.x) > y - g.y || menu.scroll.scrollTop > 0) { g = null; return; }
      g.on = true; g.y = y; panel.grab();
    }
    e.preventDefault();
    const dt = Math.max(1, e.timeStamp - g.at);
    g.v = 0.6 * g.v + 0.4 * ((y - g.last) / dt); g.last = y; g.at = e.timeStamp;
    panel.drag(y - g.y);
  }, { passive: false });
  const end = (e) => { if (g?.on) panel.drop(e.type === 'touchend' && e.timeStamp - g.at < 70 ? g.v : 0); g = null; };
  menu.scroll.addEventListener('touchend', end); menu.scroll.addEventListener('touchcancel', end);
}

// iOS : ni rebond de page ni « tirer pour actualiser » ; seule la liste défile
document.addEventListener('touchmove', (e) => {
  if (e.cancelable && (e.touches.length === 1 || e.target === canvas) && !e.target.closest?.('.menu')) e.preventDefault();
}, { passive: false });

/* ---------- clavier ---------- */
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key === 'Escape') { if (!isWide() && panel.at === 'menu') panel.snap('card'); else if (zoomed) stage?.resetView?.(); else if (state.exploded) setExploded(false); return; }
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  const inMenu = menu.el.contains(document.activeElement);
  if (!isWide() && panel.at === 'menu') { // dans la liste, les flèches déplacent le focus sans choisir
    if (!d) return;
    e.preventDefault();
    const at = menu.rows.findIndex((r) => r.el.contains(document.activeElement));
    const r = menu.rows[clamp(at + d, 0, menu.rows.length - 1)];
    r.btn.focus({ preventScroll: true }); menu.reveal(r.pizza.id);
    return;
  }
  if (d) { e.preventDefault(); step(d, { focus: isWide() && inMenu }); }
  else if ((e.key === 'Home' || e.key === 'End') && isWide()) {
    e.preventDefault(); const p = PIZZAS.at(e.key === 'Home' ? 0 : -1);
    select(p.id, { origin: mid(menu.row(p.id).btn) }); if (inMenu) menu.row(p.id).btn.focus({ preventScroll: true });
  }
});
window.addEventListener('hashchange', () => { const n = readHash(); if (n.id) { setMode(n.mode); select(n.id); } });

/* ---------- scène 3D, ou image fixe à défaut ---------- */
let stage = null, stageOn = false, loader = null, flat = false;
let waitTimer = 0, booting = true;
let standIn = false; // image fixe provisoire, scène encore vivante
function still3d(again) {
  if (!flat && !standIn) return;
  const src = `${import.meta.env.BASE_URL}img/${state.id}.webp`;
  still.alt = `Pizza ${pizzaById(state.id).name}`;
  still.onerror = () => { still.hidden = true; };
  still.onload = () => { still.hidden = !(flat || standIn); };
  if (still.getAttribute('src') !== src) still.src = src; else if (!again) return;
  gsap.fromTo(still, reduced() ? { opacity: 0 } : { opacity: 0, scale: 0.72, rotate: -38, yPercent: -14 },
    { opacity: 1, scale: 1, rotate: 0, yPercent: 0, duration: reduced() ? 0.3 : 1.1, ease: 'expo.out', delay: reduced() ? 0 : 0.18 });
}
function goFlat() {
  if (flat) return;
  flat = true; stageOn = false; root.classList.add('is-flat'); canvas.hidden = true;
  try { stage?.dispose(); } catch { /* déjà arrêtée */ }
  stage = null; setZoomed(false);
  opened().then(() => still3d());
}
const ratio = (e) => {
  const v = typeof e === 'number' ? e : e?.progress ?? e?.value ?? e?.ratio ?? (e?.total ? e.loaded / e.total : null);
  return Number.isFinite(v) ? clamp(v, 0, 1) : null;
};
/** la pâte de l’attente laisse la place */
async function opened() {
  clearTimeout(waitTimer); waitTimer = 0; booting = false;
  if (!loader) return;
  const l = loader; loader = null; await l.done();
}
/** pizza longue à charger : la boule de pâte revient, mais seulement si l’attente se remarque */
function waiting(p) {
  if (loader) return loader.progress(p);
  if (p >= 1) return;
  if (!waitTimer) waitTimer = setTimeout(() => { loader = createLoader({ reduced, onStretch() {} }); loader.progress(0.05); under.append(loader.el); }, 450);
}
const hasGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

async function startStage() {
  if (!hasGL()) return goFlat();
  try {
    const load = import.meta.glob('../stage/index.js')['../stage/index.js'];
    if (!load) return goFlat();
    const { createPizzaStage } = await load();
    stage = createPizzaStage(canvas, { quality: 'auto', reducedMotion: reduced() });
    if (import.meta.env.DEV) window.__stage = stage;
    let started = false;
    stage.on('progress', (e) => {
      const p = ratio(e);
      if (p == null || (e?.id && e.id !== state.id)) return;
      waiting(started ? p : 0.12 + p * 0.88);
    });
    // 'webgl' et 'init' sont définitifs ; une pizza qui ne charge pas ou un contexte perdu, non
    stage.on('error', (e) => {
      console.warn('Scène 3D :', e?.code ?? '', e?.message ?? '');
      if (!e?.code || e.code === 'webgl' || e.code === 'init') return goFlat();
      if (e.code === 'load' || e.code === 'context-lost') { opened(); standIn = true; still3d(); }
    });
    stage.on('zoom', (e) => setZoomed(!!e?.zoomed));
    stage.on('restored', () => { standIn = false; still.hidden = true; });
    stage.on('hover', (e) => { const id = typeof e === 'string' ? e : e?.ingredient ?? e?.ing ?? e?.id ?? null; markIngredient(id ?? state.pin); });
    stage.on('phase', (e) => { if ((e?.phase ?? e?.name ?? e) === 'base') { started = true; opened(); setTimeout(() => wash.thud(), 640); } });
    stage.on('settled', () => { started = true; opened(); });
    stage.setInsets(geometry().insets); limitZoom();
    await stage.ready;
    if (flat) return;
    loader?.progress(0.12);
    stageOn = true; showOnStage();
  } catch (err) { console.warn('Scène 3D indisponible, image fixe affichée.', err?.message ?? err); goFlat(); }
}

/* ---------- départ ---------- */
export async function start() {
  const fonts = Promise.all([document.fonts.load("800 60px 'Anybody Variable'"), document.fonts.load("400 16px 'Instrument Sans Variable'")]);
  await Promise.race([fonts, new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {});
  mode.set(state.mode); setLayers();
  menu.prices(state.mode); card.prices(state.mode);
  paintFront(); paintPage();
  menu.select(state.id, false); card.go(index(state.id), false);
  layout();
  wash.set(pizzaById(state.id));
  if (location.hash) writeHash();
  bindSwipe(card.el); bindSwipe(card.quiet); bindSwipe(panel.grip);
  loader = createLoader({ reduced, onStretch: (p) => wash.pull(p) });
  under.append(loader.el);
  root.classList.add('is-on');
  if (!reduced()) {
    gsap.from(menu.rows.map((r) => r.el), { y: 26, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.035, clearProps: 'transform,opacity' });
  }
  let queued = 0;
  const again = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(layout); };
  const ro = new ResizeObserver(() => { if (keyOf() !== sizeKey) again(); });
  [menu.el, strip, card.el, card.quiet].forEach((el) => ro.observe(el));
  window.addEventListener('resize', again); WIDE.addEventListener('change', again);
  window.visualViewport?.addEventListener('resize', () => { if (keyOf() !== sizeKey) again(); });
  fonts.then(again, again); // police arrivée tard : tout est remesuré avec elle
  startStage();
}
