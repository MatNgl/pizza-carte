// Le socle commun des nouveaux styles : l’état, l’adresse, la scène 3D et ses secours. Aucune mise en page ici.
//   on('leave')    la pizza présentée s’en va : le style range son texte
//   on('present')  la nouvelle est posée : le style la présente
//   on('mode'), on('layers'), on('ready')
import { PIZZAS, pizzaById } from '../data/pizzas.js';
import { fileUrl } from '../data/files.js';
import { versionOf } from '../data/versions.js';
import { clamp, euros, h, priceOf } from '../ui/format.js';
import { loop } from '../ui/loop.js';

const WIDE = window.matchMedia('(min-width: 640px) and (min-aspect-ratio: 1/1)');
const CALM = window.matchMedia('(prefers-reduced-motion: reduce)');
export const isWide = () => WIDE.matches;
export const reduced = () => CALM.matches;
export const indexOf = (id) => PIZZAS.findIndex((p) => p.id === id);
export const root = document.documentElement;

export function createKit({ name, stage: options }) {
  const hub = {};
  const on = (k, fn) => { (hub[k] ??= []).push(fn); };
  const emit = (k, e) => (hub[k] ?? []).forEach((fn) => fn(e));

  function readHash() {
    const [id, mode] = decodeURIComponent(location.hash.slice(1)).split('/');
    return { id: pizzaById(id) ? id : null, mode: mode === 'emporter' ? 'box' : 'table' };
  }
  const first = readHash();
  const state = { id: first.id ?? PIZZAS[0].id, mode: first.mode, exploded: false, shown: null };
  const pizza = () => pizzaById(state.id);
  function sync() {
    history.replaceState(null, '', `#${state.id}${state.mode === 'box' ? '/emporter' : ''}`);
    document.title = `${pizza().name}, ${euros(priceOf(pizza(), state.mode))} | ${name}`;
  }

  /* ---------- structure ---------- */
  const canvas = document.getElementById('scene');
  const still = h('img', { class: 'still', alt: '', hidden: true, decoding: 'async' });
  const bar = h('i', {}), wait = h('div', { class: 'wait', role: 'progressbar', 'aria-label': 'Chargement de la première pizza' }, bar);
  const live = h('p', { class: 'vh', 'aria-live': 'polite' });
  canvas.before(still); document.body.append(wait, live);

  let insets = { top: 0, right: 0, bottom: 0, left: 0 };
  function setInsets(i) {
    insets = i;
    const w = window.innerWidth - i.left - i.right, hh = window.innerHeight - i.top - i.bottom;
    root.style.setProperty('--free-x', i.left + w / 2 + 'px'); root.style.setProperty('--free-y', i.top + hh / 2 + 'px');
    root.style.setProperty('--free-d', Math.min(w, hh) * 0.92 + 'px');
    stage?.setInsets(i);
  }

  /* ---------- la scène ---------- */
  let stage = null, stageOn = false, flat = false, standIn = false, booting = true, zoomMax = 1.6, late = 0;
  function present() {
    clearTimeout(late);
    if (state.shown === state.id) return;
    state.shown = state.id;
    live.textContent = `${pizza().name}, ${euros(priceOf(pizza(), state.mode))}, ${state.mode === 'box' ? 'à emporter' : 'sur place'}`;
    emit('present', pizza());
  }
  function opened() {
    if (!booting) return;
    booting = false; wait.classList.add('is-done'); setTimeout(() => wait.remove(), 700);
    root.classList.add('is-open');
  }
  function picture() {
    const src = fileUrl(`img/${state.id}.webp`);
    still.alt = `Pizza ${pizza().name}`;
    still.onload = () => { still.hidden = !(flat || standIn); };
    still.onerror = () => { still.hidden = true; };
    if (still.getAttribute('src') !== src) still.src = src; else still.hidden = false;
    still.animate(reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateX(34%) rotate(16deg)' }, { opacity: 1, transform: 'none' }], { duration: reduced() ? 250 : 800, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    setTimeout(present, reduced() ? 0 : 420);
  }
  function goFlat() {
    if (flat) return;
    flat = true; stageOn = false; root.classList.add('is-flat'); canvas.hidden = true;
    try { stage?.dispose(); } catch { /* déjà arrêtée */ }
    stage = null; opened(); picture();
  }
  let last = 0, timer = 0;
  function show(dir = 1) {
    if (flat || standIn) picture();
    if (!stageOn) return;
    clearTimeout(timer); clearTimeout(late);
    const now = performance.now(), go = () => stage.show(state.id, { mode: state.mode, dir });
    if (now - last < 160) timer = setTimeout(go, 160); else go();
    last = now;
    late = setTimeout(present, 7000); // réseau très lent : le texte n’attend pas la pizza indéfiniment
  }
  async function start() {
    sync();
    const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
    if (!gl) return goFlat();
    try {
      const { createPizzaStage } = await import('../stage/index.js');
      stage = createPizzaStage(canvas, { quality: 'auto', reducedMotion: reduced(), layoutOf: versionOf, ...options });
      if (import.meta.env.DEV) window.__stage = stage;
      stage.on('progress', (e) => {
        const p = typeof e === 'number' ? e : e?.progress ?? e?.value ?? e?.ratio ?? (e?.total ? e.loaded / e.total : null);
        if (Number.isFinite(p) && booting && (!e?.id || e.id === state.id)) bar.style.transform = `scaleX(${clamp(0.12 + p * 0.88, 0, 1)})`;
      });
      stage.on('error', (e) => {
        console.warn('Scène 3D :', e?.code ?? '', e?.message ?? '');
        if (!e?.code || e.code === 'webgl' || e.code === 'init') return goFlat();
        if (e.code === 'load' || e.code === 'context-lost') { opened(); standIn = true; picture(); }
      });
      stage.on('restored', () => { standIn = false; still.hidden = true; });
      stage.on('phase', (e) => {
        if (e.id !== state.id) return;
        if (e.phase === 'base' || e.phase === 'lid') opened();
        if (e.phase === 'served' || (e.phase === 'base' && e.mode === 'box')) present();
      });
      stage.on('settled', (e) => { if (e.id === state.id) { opened(); present(); } });
      stage.setInsets(insets); stage.setZoomLimit(zoomMax);
      await stage.ready;
      if (flat) return;
      stageOn = true; show(); emit('ready');
    } catch (err) { console.warn('Scène 3D indisponible, image fixe affichée.', err?.message ?? err); goFlat(); }
  }

  /* ---------- actions ---------- */
  function setExploded(v) { state.exploded = v; stage?.setExploded(v); emit('layers', v); }
  function select(id, dir = 1) {
    if (id === state.id || !pizzaById(id)) return false;
    if (state.exploded) setExploded(false);
    state.id = id; state.shown = null;
    if (standIn) { standIn = false; still.hidden = true; }
    sync(); emit('leave', { pizza: pizza(), dir }); show(dir);
    return true;
  }
  function step(dir) { select(PIZZAS[loop(indexOf(state.id) + dir)].id, dir); }
  function setMode(m) {
    if (m === state.mode) return;
    if (state.exploded) setExploded(false);
    state.mode = m; sync(); emit('mode', m);
    if (stageOn) stage.setMode(m);
  }
  window.addEventListener('hashchange', () => { const n = readHash(); if (n.id) { setMode(n.mode); select(n.id); } });
  // iOS : ni rebond de page ni « tirer pour actualiser » ; seules les listes défilent
  document.addEventListener('touchmove', (e) => {
    if (e.cancelable && (e.touches.length === 1 || e.target === canvas) && !e.target.closest?.('[data-scroll]')) e.preventDefault();
  }, { passive: false });

  return {
    state, pizza, canvas, on, start, select, step, setMode, setExploded, setInsets,
    get stage() { return stage; }, get flat() { return flat; },
    setZoomLimit(z) { zoomMax = z; stage?.setZoomLimit(z); },
  };
}

/** retour discret vers le catalogue des styles */
export const backLink = () => h('a', { class: 'back', href: './index.html', 'aria-label': 'Tous les styles' },
  (() => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<path d="M4 6.500h16M4 12h16M4 17.500h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'; return s; })(), h('span', {}, 'Styles'));
