import { gsap } from 'gsap';
import { FAMILIES, familyOf, itemById } from '../data/carte.js';
import { stillUrl } from '../data/files.js';
import { versionOf } from '../data/versions.js';
import { clamp, euros, h, lerp, priceOf } from './format.js';
import { setTokens, TOKENS } from './palette.js';
import { createWash } from './wash.js';
import { createMenu } from './menu.js';
import { createCard } from './card.js';
import { around, deck, loop } from './loop.js';
import { createFamilies } from './families.js';
import { hideScene, showScene, target } from './envol.js';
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
const index = (id) => deck.items.findIndex((p) => p.id === id); // rang dans la famille ouverte

/* ---------- état et adresse ---------- */
function readHash() {
  const [id, mode] = decodeURIComponent(location.hash.slice(1)).split('/');
  return { id: itemById(id) ? id : null, mode: mode === 'emporter' ? 'box' : 'table' };
}
const first = readHash();
const state = { id: first.id ?? 'margherita', mode: first.mode, exploded: false };
let family = familyOf(itemById(state.id)); deck.items = family.items;
const lastOf = new Map(); // dans chaque famille, le produit où l’on s’était arrêté
const many = FAMILIES.length > 1;
let choosing = false; // l’écran des familles attend un choix
const writeHash = () => history.replaceState(null, '', `#${state.id}${state.mode === 'box' && !itemById(state.id).dish ? '/emporter' : ''}`);

/* ---------- structure ---------- */
const canvas = document.getElementById('scene');
const sheets = h('div', { class: 'sheets', 'aria-hidden': 'true' });
const still = h('img', { class: 'still', alt: '', hidden: true, decoding: 'async' });
const under = h('div', { class: 'under' }, still); // attente et image fixe, sous le canvas
const live = h('p', { class: 'vh', 'aria-live': 'polite' });

const brand = createBrand();
const mode = createMode((m) => setMode(m));
const tools = createTools({ onLayers: () => setExploded(!state.exploded), onFamily: many ? () => openFamilies() : null });
const price = createPrice('strip__price');
const strip = h('div', { class: 'strip' });
const front = h('div', { class: 'front' }, h('i', { class: 'pane pane--main tint' }), h('i', { class: 'pane pane--edge tint' }), strip);
// le flou reste hors de l’avant-plan : pendant un lavage, celui-ci est découpé et ne flouterait plus rien
const glass = ['main', 'edge'].map((n) => h('i', { class: `pane pane--${n} glass`, 'aria-hidden': 'true' }));
const frontRoot = h('div', { class: 'fronts' }, front);

const menu = createMenu({ onPick: pick, onFamily: (f) => enterFamily(f), reduced });
const card = createCard({ onStep: step, onList: () => panel.snap('menu'), reduced });
const families = createFamilies({ families: FAMILIES, brand: 'Brace Viva', onPick: (f, image) => enterFamily(f, { id: f.hero, under: true, image }), reduced });
const panel = createPanel({ root, card, menu, strip, brand, isWide, reduced,
  onPlace: (t) => followPanel(t),
  onAt: (at) => {
    paintTheme(); limitZoom();
    if (at === 'menu') stage?.pause(); else stage?.resume(); // cachée, la 3D se repose
    if (at !== 'full') stage?.resetView?.();
    if (at === 'menu') menu.reveal(state.id, true);
  } });
const main = h('main', {}, ...glass, frontRoot, card.el, panel.grip);

canvas.before(sheets);
canvas.before(under);
document.getElementById('app').replaceWith(main, menu.el, families.el, live);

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
    return { card: { wide: true, stage: { left, top: 0, width: W - left, height: H }, big: { top: 18, bottom: H - sh - 2 },
      insets: air({ top: 0, right: 0, bottom: sh, left }, W, H, 0.055) } };
  }
  const bh = brand.offsetHeight, { card: ch, full: qh } = panel.heights;
  const at = (b, gap, fade) => ({ wide: false, stage: { left: 0, top: 0, width: W, height: H }, big: { top: bh + 10 + fade * 16, bottom: H - b - 10 - fade * 32 },
    insets: air({ top: bh, right: 0, bottom: b + gap, left: 0 }, W, H, 0.02) });
  return { card: at(ch, 10, 0), full: at(qh, 4, 1) };
}
/** place l’attente et l’image fixe au centre de la zone libre */
function centre(i = geometry().insets) {
  const w = window.innerWidth - i.left - i.right, hh = window.innerHeight - i.top - i.bottom;
  const free = { x: i.left + w / 2, y: i.top + hh / 2, d: Math.min(w, hh) * 0.92 };
  for (const [k, v] of Object.entries(free)) root.style.setProperty(`--free-${k}`, v + 'px');
  return free;
}

let zoomed = false; // la pizza agrandie passe derrière le verre dépoli
const wash = createWash({ sheets, frontRoot, front, geometry, reduced, plain: () => !zoomed });

let wasWide = null, sizeKey = '';
const keyOf = () => [menu.el.offsetWidth, strip.offsetHeight, card.el.offsetHeight, card.info.offsetHeight, brand.offsetHeight, window.innerWidth, window.innerHeight].join();
function layout() {
  const wide = isWide(), turned = wide !== wasWide;
  if (turned) {
    wasWide = wide;
    root.classList.toggle('is-wide', wide);
    if (wide) {
      panel.leave(); card.info.remove();
      menu.el.prepend(brand); menu.el.append(menu.foot); strip.append(price.el, tools.el, mode.el);
    } else {
      front.prepend(brand); front.append(card.info); menu.scroll.append(menu.foot);
      strip.append(tools.el); card.slot.append(mode.el); price.el.remove();
    }
  }
  if (!wide) panel.measure();
  menu.measure(); card.measure();
  if (!wide) panel.measure();
  root.style.setProperty('--edge-h', (wide ? strip : brand).offsetHeight + 'px');
  geos = null; geometry(); centre();
  if (wide) { stage?.setInsets(geometry().insets); }
  else panel.settle();
  if (turned && wash.current) { wash.settle(); wash.set(itemById(state.id)); } else wash.refit();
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
/** dans le panneau normal, la pizza grossit moins ; en plein écran, librement */
const limitZoom = () => stage?.setZoomLimit?.(isWide() || panel.at === 'full' ? 2.6 : 1.6);

/* ---------- peinture ---------- */
function paintFront() {
  const p = itemById(state.id);
  setTokens(front, p.id);
  price.set(priceOf(p, state.mode));
}
function paintPage() {
  const p = itemById(state.id);
  for (const el of [menu.el, card.el, root]) setTokens(el, p.id);
  if (choosing) return void (document.title = 'La carte | Brace Viva');
  paintTheme();
  document.title = `${p.name}, ${euros(priceOf(p, state.mode))} | Brace Viva`;
}
/** la couleur qui touche le haut de l’écran déborde sous la barre d’état du téléphone.
    Safari iOS ignore un theme-color modifié sur place : on remplace le nœud, et le fond de page suit.
    Brave iOS affiche la couleur d’AVANT le dernier changement : on la confirme donc plusieurs fois,
    chaque fois avec une nuance d’un cran de bleu (invisible), pour que la précédente soit déjà la bonne. */
let themeTimers = [];
function tintPage(c) {
  root.style.backgroundColor = document.body.style.backgroundColor = c;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  document.head.append(h('meta', { name: 'theme-color', content: c }));
}
const nudge = (c) => '#' + (parseInt(c.slice(1), 16) ^ 1).toString(16).padStart(6, '0').toUpperCase();
function paintTheme() {
  const t = TOKENS[state.id], c = choosing ? FAMILIES[0].colors.bg : isWide() || panel.at === 'full' ? t.stage : t.panel;
  themeTimers.forEach(clearTimeout);
  root.style.setProperty('--strip', c);
  tintPage(c);
  themeTimers = [120, 420, 1300].map((ms, i) => setTimeout(tintPage, ms, i % 2 ? c : nudge(c)));
}
function announce() {
  const p = itemById(state.id);
  live.textContent = `${p.name}, ${euros(priceOf(p, state.mode))}, ${state.mode === 'box' ? 'à emporter' : 'sur place'}`;
}

/* ---------- actions ---------- */
const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const visible = () => panel.height;
let lastShow = 0, showTimer = 0;
let vol = null; // l’image d’une famille, en route vers la place du plat
function land() { if (!vol) return; vol.image.release(); vol = null; showScene(); }
function showOnStage(dir = 1) {
  if (standIn) { standIn = false; still.hidden = true; }
  still3d();
  if (!stageOn) return;
  clearTimeout(showTimer);
  const now = performance.now(), go = () => { if (vol) stage.clear(); stage.show(state.id, vol ? { mode: 'table', quick: true, from: vol.d, at: vol.at, when: vol.posee } : { mode: state.mode, dir }); };
  if (now - lastShow < 160) showTimer = setTimeout(go, 160); else go();
  lastShow = now;
}

function select(id, { origin, handle, dir } = {}) {
  if (id === state.id) return;
  if (!deck.items.includes(itemById(id))) return enterFamily(familyOf(itemById(id)), { id });
  dir ??= Math.sign(around(index(id) - index(state.id))) || 1;
  land(); state.id = id; lastOf.set(family, id);
  if (state.exploded) { state.exploded = false; setLayers(); stage?.setExploded(false); }
  const p = itemById(id);
  if (handle) handle.commit();
  else wash.run(p, origin ?? (isWide() ? mid(menu.row(id).btn) : centre()), paintFront, { enter: !booting });
  paintPage(); writeHash(); announce();
  menu.select(id); menu.reveal(id);
  card.go(index(id));
  showOnStage(dir);
}

/* ---------- les familles ---------- */
/** habille la carte pour la famille ouverte : ce qui se vend à emporter, ce qui a des couches, ce qu’on parcourt */
function dress() {
  const pizzas = !family.items[0].dish;
  deck.items = family.items; menu.family(family); card.family(pizzas ? null : `Voir ${family.items.length > 1 ? `les ${family.many}` : 'la carte'}`);
  mode.el.hidden = !pizzas; tools.family(family, pizzas); root.classList.toggle('is-dish', !pizzas);
}
/** under : l’écran des familles couvre encore la page, on change sans lavage */
function enterFamily(f, { id = lastOf.get(f) ?? f.items[0].id, under = false, image = null } = {}) {
  if (under) { choosing = false; main.inert = menu.el.inert = false; }
  if (f === family && !under) { if (id !== state.id) select(id); return; }
  if (state.exploded) setExploded(false);
  family = f; state.id = id; lastOf.set(f, id); wash.settle();
  dress();
  if (under) { panel.snap('card'); paintFront(); wash.set(itemById(id)); history.pushState(null, '', `#${id}`); }
  else wash.run(itemById(id), isWide() ? mid(menu.el.querySelector('.chip[aria-pressed="true"]') ?? menu.el) : centre(), paintFront);
  paintPage(); writeHash(); announce();
  menu.select(id, false); card.go(index(id), false); layout();
  if (image && state.mode === 'box' && !itemById(id).dish) { image.cancel(); image = null; } // à emporter : c’est le carton qui arrive
  if (image) { land(); hideScene(); const t = target(geometry().insets); vol = { image, d: t.d, at: t, posee: image.go(t) }; if (flat) vol.posee.then(land); }
  if (under) { stage?.resume(); (isWide() ? menu.row(id).btn : panel.grip).focus({ preventScroll: true }); }
  showOnStage();
}
function openFamilies({ push = true } = {}) {
  if (!many || families.open) return;
  land(); choosing = true; families.show(push ? family : null); main.inert = menu.el.inert = true; stage?.pause();
  if (push) history.pushState(null, '', location.pathname + location.search);
  document.title = 'La carte | Brace Viva'; paintTheme();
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
  const { id } = deck.items[loop(index(state.id) + dir)];
  const origin = isWide() ? mid(menu.row(id).btn) : { x: dir > 0 ? window.innerWidth : 0, y: window.innerHeight - visible() * 0.45 };
  select(id, { origin, dir });
  if (focus) menu.row(id).btn.focus({ preventScroll: true });
}

function setMode(m, { roll = true } = {}) {
  if (m === state.mode) return;
  state.mode = m;
  if (state.exploded) { state.exploded = false; setLayers(); stage?.setExploded(false); }
  mode.set(m); writeHash(); announce();
  roll = roll && !reduced();
  menu.prices(m, roll); card.prices(m, roll);
  price.set(priceOf(itemById(state.id), m), { roll });
  if (roll) price.el.animate([{ fontStretch: '78%' }, { fontStretch: m === 'box' ? '56%' : '110%', offset: 0.3 }, { fontStretch: '78%' }], { duration: 700, easing: 'ease-out' });
  document.title = document.title.replace(/, [^|]+ \|/, `, ${euros(priceOf(itemById(state.id), m))} |`);
  if (stageOn) stage.setMode(m);
}

const setLayers = () => tools.set(state.exploded);
function setExploded(on) { state.exploded = on; setLayers(); stage?.setExploded(on); }
function replay() {
  if (state.exploded) setExploded(false);
  if (stageOn) stage.replay();
  if (!gsap.isTweening(wash.current)) wash.enter();
  still3d(true);
}

/* ---------- mobile : glisser le panneau ---------- */
function bindSwipe(el) {
  let g = null, block = false;
  const vibe = () => performance.now();
  const begin = (dir) => {
    const i = index(state.id), n = loop(i + dir);
    const keep = state.id;
    const handle = wash.grab(deck.items[n], { x: dir > 0 ? window.innerWidth + 10 : -10, y: window.innerHeight - visible() * 0.62 },
      () => setTokens(front, deck.items[n].id));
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
    if (!g.s || g.s.dir !== dir) { g.s?.handle.drop(g.s.back); g.s = begin(dir); }
    const a = Math.abs(f);
    card.set(g.s.i + f);
    g.s.handle.set(a * 0.8);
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
    if (e.type === 'pointerup' && (f > 0.4 || flick)) {
      select(deck.items[s.n].id, { handle: s.handle, dir: s.dir }); price.set(priceOf(deck.items[s.n], state.mode));
    } else { s.handle.cancel(s.back); card.go(s.i); }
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
  if (e.key === 'Escape') { if (!isWide() && panel.at === 'menu') panel.snap('card'); else if (state.exploded) setExploded(false); else stage?.resetView?.(); return; }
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
    e.preventDefault(); const p = deck.items.at(e.key === 'Home' ? 0 : -1);
    select(p.id, { origin: mid(menu.row(p.id).btn) }); if (inMenu) menu.row(p.id).btn.focus({ preventScroll: true });
  }
});
window.addEventListener('popstate', () => {
  const n = readHash();
  if (!n.id) return openFamilies({ push: false });
  if (families.open) { choosing = main.inert = menu.el.inert = false; families.close(); if (!isWide()) panel.settle(); stage?.resume(); if (!stage?.debug?.wanted) showOnStage(); }
  if (!itemById(n.id).dish) setMode(n.mode);
  if (n.id !== state.id) select(n.id); else paintPage();
});

/* ---------- scène 3D, ou image fixe à défaut ---------- */
let stage = null, stageOn = false, loader = null, flat = false;
let booting = true;
let standIn = false; // image fixe provisoire, scène encore vivante
function still3d(again) {
  if (!flat && !standIn) return;
  const src = stillUrl(itemById(state.id));
  still.alt = itemById(state.id).name;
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
/** la pâte de l’attente laisse la place. Elle ne sert qu’à l’ouverture du site : ensuite, la pelle qui
    emporte la pizza couvre le chargement de la suivante */
async function opened() {
  booting = false;
  if (!loader) return;
  const l = loader; loader = null; await l.done();
}
const hasGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

async function startStage() {
  if (!hasGL()) return goFlat();
  try {
    const load = import.meta.glob('../stage/index.js')['../stage/index.js'];
    if (!load) return goFlat();
    const { createPizzaStage } = await load();
    stage = createPizzaStage(canvas, { quality: 'auto', reducedMotion: reduced(), layoutOf: versionOf });
    if (import.meta.env.DEV) window.__stage = stage;
    stage.on('progress', (e) => {
      const p = ratio(e);
      if (p == null || (e?.id && e.id !== state.id)) return;
      loader?.progress(0.12 + p * 0.88);
    });
    // 'webgl' et 'init' sont définitifs ; une pizza qui ne charge pas ou un contexte perdu, non
    stage.on('error', (e) => {
      console.warn('Scène 3D :', e?.code ?? '', e?.message ?? '');
      if (!e?.code || e.code === 'webgl' || e.code === 'init') return goFlat();
      if (e.code === 'load' || e.code === 'context-lost') { opened(); land(); standIn = true; still3d(); }
    });
    stage.on('zoom', (e) => { zoomed = !!e?.zoomed; });
    stage.on('restored', () => { standIn = false; still.hidden = true; });
    stage.on('phase', (e) => { if ((e?.phase ?? e?.name ?? e) === 'base') { opened(); if (vol) land(); else setTimeout(() => wash.thud(), 640); } });
    stage.on('settled', () => opened());
    stage.setInsets(geometry().insets); limitZoom();
    await stage.ready;
    if (flat) return;
    loader?.progress(0.12);
    stageOn = true;
    if (choosing) stage.prepare(FAMILIES.map((f) => f.hero)); else showOnStage();
  } catch (err) { console.warn('Scène 3D indisponible, image fixe affichée.', err?.message ?? err); goFlat(); }
}

/* ---------- départ ---------- */
export async function start() {
  const fonts = Promise.all([document.fonts.load("800 60px 'Anybody Variable'"), document.fonts.load("400 16px 'Instrument Sans Variable'")]);
  await Promise.race([fonts, new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {});
  mode.set(state.mode); setLayers();
  menu.prices(state.mode); card.prices(state.mode); dress();
  paintFront(); paintPage();
  menu.select(state.id, false); card.go(index(state.id), false);
  layout();
  wash.set(itemById(state.id));
  if (first.id || !many) { if (location.hash) writeHash(); } else openFamilies({ push: false });
  bindSwipe(card.el); bindSwipe(card.info); bindSwipe(panel.grip);
  loader = createLoader({ reduced, onStretch: (p) => wash.pull(p) });
  under.append(loader.el);
  root.classList.add('is-on');
  if (!reduced()) {
    gsap.from(menu.rows.map((r) => r.el), { y: 26, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.035, clearProps: 'transform,opacity' });
  }
  let queued = 0;
  const again = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(() => { layout(); families.measure(); }); };
  const ro = new ResizeObserver(() => { if (keyOf() !== sizeKey) again(); });
  [menu.el, strip, card.el, card.info].forEach((el) => ro.observe(el));
  window.addEventListener('resize', again); WIDE.addEventListener('change', again);
  window.visualViewport?.addEventListener('resize', () => { if (keyOf() !== sizeKey) again(); });
  fonts.then(again, again); // police arrivée tard : tout est remesuré avec elle
  startStage();
}
