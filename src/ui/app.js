import { gsap } from 'gsap';
import { PIZZAS, TAKEAWAY_DISCOUNT, pizzaById } from '../data/pizzas.js';
import { clamp, euros, h, lerp, priceOf } from './format.js';
import { setTokens, TOKENS } from './palette.js';
import { createWash } from './wash.js';
import { createMenu } from './menu.js';
import { createCard } from './card.js';
import { createDrawer } from './drawer.js';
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
const live = h('p', { class: 'vh', 'aria-live': 'polite' });

const brand = createBrand();
const mode = createMode((m) => setMode(m));
const tools = createTools({ onLayers: () => setExploded(!state.exploded), onReplay: replay });
const price = createPrice('strip__price');
const note = h('p', { class: 'strip__note' });
const meta = h('p', { class: 'strip__meta' });
const facts = h('div', { class: 'strip__facts' }, price.el, h('div', {}, note, meta));
const strip = h('div', { class: 'strip' });
const front = h('div', { class: 'front' }, strip);
const frontRoot = h('div', { class: 'fronts' }, front);

const menu = createMenu({ onPick: pick, onPeek: peek, onPin: pin, reduced });
const card = createCard({ onStep: step, onPeek: peek, onPin: pin, onOpen: (from) => drawer.show(from), onLayers: () => setExploded(!state.exploded), onToggle: () => snapPanel(!panel.mini), reduced });
const main = h('main', {}, frontRoot, card.el);
const drawer = createDrawer({ menu, others: [main], isWide, reduced, onOpened: () => { menu.measure(); menu.reveal(state.id); } });

canvas.before(sheets);
canvas.after(still);
document.getElementById('app').replaceWith(main, drawer.scrim, menu.el, live);

/* ---------- géométrie réelle ---------- */
// un peu d’air autour de la pizza : les lettres géantes doivent rester lisibles derrière elle
const air = (i, W, H, k) => {
  const a = Math.round(Math.min(W - i.left - i.right, H - i.top - i.bottom) * k);
  return { top: i.top + a, right: i.right + a, bottom: i.bottom + a, left: i.left + a };
};
const panel = { mini: false, o: 0, t: 0 }; // position du panneau mobile, gardée d’une pizza à l’autre
let geos = null; // { full, mini } sur mobile, { full } sur grand écran
const geometry = () => { geos ??= measureGeometry(); return (panel.mini && geos.mini) || geos.full; };
function measureGeometry() {
  const W = window.innerWidth, H = window.innerHeight;
  if (isWide()) {
    const left = menu.el.offsetWidth, sh = strip.offsetHeight;
    return { full: { wide: true, stage: { left, top: 0, width: W - left, height: H }, big: { top: 0, bottom: H - sh - 6 },
      insets: air({ top: 0, right: 0, bottom: sh, left }, W, H, 0.055) } };
  }
  const bh = brand.offsetHeight, th = tools.el.offsetHeight, qh = card.quiet.offsetHeight;
  const at = (big, bottom) => ({ wide: false, stage: { left: 0, top: 0, width: W, height: H }, big: { top: bh + 4, bottom: H - big },
    insets: air({ top: bh, right: 0, bottom, left: 0 }, W, H, 0.02) });
  return { full: at(card.full + th + 2, card.full + Math.round(th * 0.8)), mini: at(qh + 2, qh) };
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
const keyOf = () => [menu.el.offsetWidth, strip.offsetHeight, card.el.offsetHeight, card.quiet.offsetHeight, window.innerWidth, window.innerHeight].join();
function layout() {
  const wide = isWide();
  if (wide !== wasWide) {
    wasWide = wide;
    root.classList.toggle('is-wide', wide);
    if (wide) { menu.el.prepend(brand); menu.el.append(menu.foot); strip.append(facts, tools.el, mode.el); card.quiet.remove(); strip.inert = false; strip.style.opacity = ''; }
    else { front.prepend(brand); front.append(card.quiet); menu.scroll.append(menu.foot); strip.inert = panel.mini; strip.append(tools.el); card.slot.append(mode.el); facts.remove(); }
  }
  drawer.layout();
  menu.measure(); card.measure();
  geos = null; geometry(); centre();
  gsap.killTweensOf(panel);
  if (wide) { root.style.setProperty('--card-h', '0px'); stage?.setInsets(geometry().insets); }
  else { setPanel(panel.mini ? card.travel : 0); card.hold(panel.mini ? 'quiet' : 'card'); }
  wash.refit();
  sizeKey = keyOf();
}

/* ---------- panneau mobile : normal, plein écran, et tout le trajet entre les deux ---------- */
function setPanel(o) {
  const t = clamp(o / card.travel, 0, 1), { full, mini } = geos;
  panel.o = o; panel.t = t;
  root.style.setProperty('--card-h', card.place(o, t).toFixed(1) + 'px');
  root.style.setProperty('--open', t.toFixed(3));
  brand.classList.toggle('is-bare', t > 0.55);
  strip.style.opacity = clamp(1 - t * 2, 0, 1);
  wash.blend(full, mini, t);
  const i = Object.fromEntries(Object.keys(full.insets).map((k) => [k, lerp(full.insets[k], mini.insets[k], t)]));
  centre(i); stage?.setInsets(i); // la pizza grandit sous le doigt
}
function snapPanel(mini, v = 0) {
  if (isWide()) return;
  panel.mini = mini; paintTheme();
  card.hold(mini ? 'quiet' : 'card'); strip.inert = mini;
  const o = mini ? card.travel : 0;
  gsap.killTweensOf(panel);
  if (reduced() || Math.abs(panel.o - o) < 0.5) return setPanel(o);
  gsap.to(panel, { o, duration: clamp(0.6 - Math.abs(v) * 0.12, 0.34, 0.6), ease: 'power3.out', onUpdate: () => setPanel(panel.o) });
}

/* ---------- peinture ---------- */
function paintFront() {
  const p = pizzaById(state.id);
  setTokens(front, p.id);
  price.set(priceOf(p, state.mode));
  paintNote();
}
function paintNote() {
  const p = pizzaById(state.id), off = euros(TAKEAWAY_DISCOUNT);
  note.textContent = p.note;
  meta.textContent = [...p.tags, state.mode === 'box' ? `${off} de moins que sur place` : `${off} de moins à emporter`].join('. ');
}
function paintPage() {
  const p = pizzaById(state.id);
  for (const el of [menu.el, card.el, root]) setTokens(el, p.id);
  paintTheme();
  document.title = `${p.name}, ${euros(priceOf(p, state.mode))} | Brace Viva`;
}
function paintTheme() {
  const t = TOKENS[state.id];
  document.querySelector('meta[name="theme-color"]').content = isWide() || panel.mini ? t.stage : t.panel;
}
function announce() {
  const p = pizzaById(state.id);
  live.textContent = `${p.name}, ${euros(priceOf(p, state.mode))}, ${state.mode === 'box' ? 'à emporter' : 'sur place'}`;
}

/* ---------- actions ---------- */
const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const visible = () => (panel.mini ? card.quiet.offsetHeight : card.full);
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
  if (state.exploded) { state.exploded = false; setLayers(false); stage?.setExploded(false); }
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
  const wasOpen = drawer.isOpen;
  const btn = menu.row(id).btn;
  const m = mid(btn);
  const origin = e?.clientX || e?.clientY ? { x: e.clientX, y: e.clientY } : m; // clic clavier : centre de la ligne
  if (id === state.id) { if (!wasOpen) replay(); }
  else select(id, { origin });
  if (wasOpen) drawer.close();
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
  if (state.exploded) { state.exploded = false; setLayers(false); stage?.setExploded(false); }
  mode.set(m); writeHash(); announce();
  roll = roll && !reduced();
  menu.prices(m, roll); card.prices(m, roll);
  price.set(priceOf(pizzaById(state.id), m), { roll }); paintNote();
  if (roll) price.el.animate([{ fontStretch: '78%' }, { fontStretch: m === 'box' ? '56%' : '110%', offset: 0.3 }, { fontStretch: '78%' }], { duration: 700, easing: 'ease-out' });
  document.title = document.title.replace(/, [^|]+ \|/, `, ${euros(priceOf(pizzaById(state.id), m))} |`);
  if (stageOn) stage.setMode(m);
}

const setLayers = (on) => card.layersLabel(tools.set(on));
function setExploded(on) { state.exploded = on; setLayers(on); stage?.setExploded(on); }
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
    g = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: vibe(), vx: 0, vy: 0, axis: null, id: e.pointerId, scroller: card.scrolls(e.target) };
    block = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    let dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.axis) {
      if (Math.hypot(dx, dy) < 9) return;
      g.axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
      if (g.axis === 'x' && g.scroller) { g = null; return; } // la ligne d’ingrédients défile
      // on ne retire que le seuil : un geste vif peut avoir déjà parcouru bien plus
      if (g.axis === 'x') { g.x += Math.sign(dx) * 9; dx = e.clientX - g.x; } else { g.y += Math.sign(dy) * 9; dy = e.clientY - g.y; }
      if (g.axis === 'y') { gsap.killTweensOf(panel); g.from = panel.o; g.mini = panel.mini; }
      if (g.axis === 'x') { wash.settle(); card.set(index(state.id)); }
      el.setPointerCapture(e.pointerId); block = true;
    }
    const now = vibe(), dt = Math.max(1, now - g.t);
    g.vx = 0.6 * g.vx + 0.4 * ((e.clientX - g.lx) / dt); g.vy = 0.6 * g.vy + 0.4 * ((e.clientY - g.ly) / dt);
    g.lx = e.clientX; g.ly = e.clientY; g.t = now;
    if (g.axis === 'y') {
      const max = card.travel, o = g.from + dy;
      setPanel(o > max ? max + (o - max) * 0.2 : Math.max(0, o)); // élastique en bas, tiroir en haut
      if (o < 0 || g.up) { g.up = true; drawer.pull(Math.max(0, -o)); }
      g.o = o;
      return;
    }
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
    const { axis, s, f = 0, vx, vy, o = 0, up, mini } = g;
    g = null;
    if (axis === 'y') {
      const v = e.type === 'pointerup' ? vy : 0;
      if (up) { snapPanel(false); drawer.release(Math.max(0, -o), mini ? 0 : -v, el.querySelector('.card__open')); return; }
      const t = o / card.travel;
      return snapPanel(v > 0.35 ? true : v < -0.35 ? false : mini ? t > 0.72 : t > 0.28, v);
    }
    if (axis !== 'x' || !s) return;
    const flick = Math.abs(vx) > 0.35 && Math.sign(-vx) === s.dir;
    if (e.type === 'pointerup' && s.handle && (f > 0.4 || flick)) {
      select(PIZZAS[s.n].id, { handle: s.handle }); price.set(priceOf(PIZZAS[s.n], state.mode)); paintNote();
    } else { s.handle?.cancel(s.back); card.go(s.i); }
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => { if (block) { e.preventDefault(); e.stopPropagation(); block = false; } }, true);
}

// iOS : ni rebond de page ni « tirer pour actualiser » ; seuls la liste et la ligne d’ingrédients défilent
document.addEventListener('touchmove', (e) => {
  if (e.cancelable && (e.touches.length === 1 || e.target === canvas) && !e.target.closest?.('.menu, .quiet .ings')) e.preventDefault();
}, { passive: false });

/* ---------- clavier ---------- */
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key === 'Escape') { if (drawer.isOpen) drawer.close(); else if (state.exploded) setExploded(false); return; }
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  const inMenu = menu.el.contains(document.activeElement);
  if (drawer.isOpen) { // dans le tiroir, les flèches déplacent le focus sans choisir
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
  stage = null;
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
  if (!waitTimer) waitTimer = setTimeout(() => { loader = createLoader({ reduced, onStretch() {} }); loader.progress(0.05); canvas.before(loader.el); }, 450);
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
    stage.on('restored', () => { standIn = false; still.hidden = true; });
    stage.on('hover', (e) => { const id = typeof e === 'string' ? e : e?.ingredient ?? e?.ing ?? e?.id ?? null; markIngredient(id ?? state.pin); });
    stage.on('phase', (e) => { if ((e?.phase ?? e?.name ?? e) === 'base') { started = true; opened(); setTimeout(() => wash.thud(), 640); } });
    stage.on('settled', () => { started = true; opened(); });
    stage.setInsets(geometry().insets);
    await stage.ready;
    if (flat) return;
    loader?.progress(0.12);
    stageOn = true; showOnStage();
  } catch (err) { console.warn('Scène 3D indisponible, image fixe affichée.', err?.message ?? err); goFlat(); }
}

/* ---------- départ ---------- */
export async function start() {
  await Promise.race([
    Promise.all([document.fonts.load("800 60px 'Anybody Variable'"), document.fonts.load("400 16px 'Instrument Sans Variable'")]),
    new Promise((ok) => setTimeout(ok, 2500)),
  ]).catch(() => {});
  mode.set(state.mode); setLayers(false);
  menu.prices(state.mode); card.prices(state.mode);
  paintFront(); paintPage();
  menu.select(state.id, false); card.go(index(state.id), false);
  layout();
  wash.set(pizzaById(state.id));
  if (location.hash) writeHash();
  bindSwipe(card.el); bindSwipe(card.quiet);
  loader = createLoader({ reduced, onStretch: (p) => wash.pull(p) });
  canvas.before(loader.el);
  root.classList.add('is-on');
  if (!reduced()) {
    gsap.from(menu.rows.map((r) => r.el), { y: 26, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.035, clearProps: 'transform,opacity' });
  }
  let queued = 0;
  const again = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(layout); };
  const ro = new ResizeObserver(() => { if (keyOf() !== sizeKey) again(); });
  [menu.el, strip, card.el].forEach((el) => ro.observe(el));
  window.addEventListener('resize', again); WIDE.addEventListener('change', again);
  window.visualViewport?.addEventListener('resize', () => { if (keyOf() !== sizeKey) again(); });
  document.fonts.ready.then(again);
  startStage();
}
