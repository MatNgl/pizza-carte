import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { RESTAURANT } from '../data/pizzas.js';
import { createSound } from './sound.js';
import { clamp, ss, lerp } from './tracks.js';

gsap.registerPlugin(ScrollTrigger); ScrollTrigger.config({ ignoreMobileResize: true });
const root = document.documentElement, $ = (s, p = document) => p.querySelector(s), $$ = (s, p = document) => [...p.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const nb = (s) => s.replace(/(\d)h(?=\d)/g, '$1\u00a0h\u00a0').replace(/(\d)h/g, '$1\u00a0h').replace(/ à /g, '\u00a0à\u00a0');

// ---- données du restaurant
$('[data-address]').textContent = RESTAURANT.address;
const ph = $('[data-phone]'); ph.textContent = RESTAURANT.phone.replace(/ /g, '\u00a0'); ph.href = 'tel:' + RESTAURANT.phone.replace(/ /g, '');
$('[data-hours]').innerHTML = RESTAURANT.hours.map(([d, h]) => `<dt>${d}</dt><dd>${nb(h)}</dd>`).join('');

// ---- passage entre les pages
const veil = $('.veil');
const arrive = () => { if (root.classList.contains('arrived')) return; root.classList.add('arrived'); gsap.fromTo(veil, { opacity: 1, scale: 1 }, { opacity: 0, scale: reduced ? 1 : 1.25, duration: reduced ? .3 : 1.1, ease: 'power2.out' }); };
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href$="brace-viva.html"]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault(); root.classList.add('leaving'); gsap.killTweensOf(veil);
  gsap.fromTo(veil, { opacity: 0, scale: reduced ? 1 : .8 }, { opacity: 1, scale: 1, duration: reduced ? .2 : .55, ease: 'power2.in', onComplete: () => { location.href = a.href; } });
});
addEventListener('pageshow', (e) => { if (e.persisted) { root.classList.remove('leaving'); gsap.set(veil, { opacity: 0 }); } });

// ---- textes
const sections = $$('.beat'); sections.forEach((s) => s.style.setProperty('--h', s.dataset.h));
const items = $$('.t').map((el) => ({ el, from: +el.dataset.from, to: +el.dataset.to, hold: el.closest('.hold'), lit: el.matches('.huge,.big,.line,.count') ? [el] : $$('.big,.count', el), x: 0, y: 0, a: -1 }));
items.forEach((i) => i.lit.forEach((l) => l.classList.add('lit')));
// largeur réelle du 0 aux deux extrêmes de l'axe wdth, pour des chiffres qui ne sautent pas
let dw = [.42, .80]; const digitW = (s) => lerp(dw[0], dw[1], (s - 56) / 62);
const measureDigits = () => { const e = document.createElement('span'); e.className = 'count'; e.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;display:inline-block'; document.body.append(e);
  dw = [56, 118].map((s) => { e.style.fontStretch = s + '%'; return Math.max(...['0', '4', '8'].map((c) => { e.textContent = c; return e.getBoundingClientRect().width; })) / 100 + .012; }); e.remove(); };
const setDigits = (box, n, stretch) => {
  const s = String(n), key = s + '|' + stretch; if (box._k === key) return; box._k = key;
  while (box.children.length > s.length) box.lastChild.remove(); while (box.children.length < s.length) box.append(document.createElement('i'));
  box.style.fontStretch = stretch + '%'; const w = digitW(stretch).toFixed(3);
  [...box.children].forEach((c, i) => { if (c.textContent !== s[i]) c.textContent = s[i]; c.style.width = w + 'em'; });
};
const tempBox = $('[data-temp] [data-digits]'), timeBox = $('[data-time] [data-digits]');
const measure = () => items.forEach((i) => i.lit.forEach((l) => { const t = i.el.style.transform; i.el.style.transform = 'none'; const r = l.getBoundingClientRect(); l._x = r.left; l._y = r.top; i.el.style.transform = t; }));

function paint(u, s) {
  const vw = innerWidth, vh = innerHeight;
  for (const i of items) {
    const d = i.to - i.from > .3 ? .09 : .035, a = Math.min(ss(i.from, i.from + d, u), 1 - ss(i.to - d * .8, i.to, u)), v = i.from < 0 ? 1 - ss(i.to - d, i.to, u) : a;
    if (v <= 0 && i.a <= 0) continue;
    i.a = v; const flick = 1 - .07 * clamp(.5 - s.flicker * .8);
    i.el.style.opacity = (v * flick).toFixed(3); i.el.classList.toggle('on', v > .5);
    const k = reduced ? 0 : (u < (i.from + i.to) / 2 ? 1 - v : v - 1); i.el.style.transform = `translate3d(0,${(k * 2.2).toFixed(2)}rem,0)`;
    if (v > 0) for (const l of i.lit) { l.style.setProperty('--gx', (s.fx * vw - l._x).toFixed(0) + 'px'); l.style.setProperty('--gy', (s.fy * vh - l._y).toFixed(0) + 'px'); }
  }
  // le chiffre se dilate avec la chaleur
  if (u > 2.4 && u < 3.1) setDigits(tempBox, Math.round(s.temp), Math.round(lerp(56, 118, ss(330, 450, s.temp))));
  if (u > 3.1 && u < 4.05) setDigits(timeBox, Math.round(s.seconds), 84);
  root.style.setProperty('--flick', clamp(.5 + s.flicker * .6).toFixed(2)); root.style.setProperty('--fire', s.fire.toFixed(2));
}

// ---- défilement
const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
async function start() {
  if (!hasGL) { arrive(); return; }
  root.classList.add('fx');
  const params = new URLSearchParams(location.search), canvas = $('#feu');
  let fire; try { const { createFireScene } = await import('./scene.js'); fire = await createFireScene(canvas, { reduced, quality: params.get('q') || 'auto' }); }
  catch (e) { console.warn('Feu indisponible', e); root.classList.remove('fx'); arrive(); return; }

  const lenis = reduced ? null : new Lenis({ lerp: .09, wheelMultiplier: .9, syncTouch: false });
  let marks = [];
  const layout = () => { const y = scrollY; marks = sections.map((s) => { const r = s.getBoundingClientRect(); return [r.top + y, r.height]; }); const L = marks[marks.length - 1]; L[1] = Math.max(1, root.scrollHeight - innerHeight - L[0]); measure(); };
  const toU = (y) => { let u = 0; marks.forEach(([t, h], i) => { if (y >= t) u = i + clamp((y - t) / h); }); return u; };
  const toY = (u) => { const i = Math.min(Math.floor(u), marks.length - 1); return marks[i][0] + (u - i) * marks[i][1]; };
  let target = 0, u = 0, hooked = false, visible = !document.hidden, last = 0, burst = false;
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: () => { target = toU(scrollY); }, onRefresh: () => { layout(); target = toU(scrollY); } });
  const resize = () => { fire.resize(canvas.clientWidth, canvas.clientHeight); layout(); if (hooked) return; target = toU(scrollY); };
  new ResizeObserver(resize).observe(canvas); resize(); document.fonts?.ready.then(() => { measureDigits(); layout(); });
  if (lenis) lenis.on('scroll', ScrollTrigger.update);
  // un lien atteint au clavier ramène la page à son moment
  document.addEventListener('focusin', (e) => { const i = items.find((k) => k.el.contains(e.target)); if (i && !i.el.classList.contains('on')) { const y = toY(Math.min(i.from + .3, 4.9)); lenis ? lenis.scrollTo(y, { immediate: true }) : scrollTo(0, y); } });
  $('.skip').addEventListener('click', (e) => { e.preventDefault(); const y = toY(4.95); lenis ? lenis.scrollTo(y, { duration: 1.6 }) : scrollTo(0, y); $('.cta').focus({ preventScroll: true }); });

  const sound = createSound(), btn = $('.sound'); btn.hidden = false;
  btn.addEventListener('click', () => btn.setAttribute('aria-pressed', String(sound.toggle())));
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; sound.pause(!visible); last = 0; });

  // mouvement réduit : des plans fixes, fondus l'un dans l'autre
  const STATIONS = [0, 1.14, 1.76, 2.3, 2.92, 3.27, 3.42, 3.56, 3.74, 3.93, 4.95]; let station = 0, fading = false;
  const nearest = (x) => STATIONS.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
  const step = () => { const n = nearest(target); if (n === station || fading) return; fading = true;
    gsap.to([canvas, ...$$('.hold')], { opacity: 0, duration: .25, onComplete: () => { station = u = n; frame(performance.now() / 1000, 0, true); gsap.to([canvas, ...$$('.hold')], { opacity: 1, duration: .35, onComplete: () => { fading = false; step(); } }); } }); };

  // résolution adaptative : on vise 60 images par seconde
  let acc = 0, cnt = 0, good = 0;
  const adapt = (dt) => { if (dt > .25) return; acc += dt; if (++cnt < 40) return; const ms = acc / cnt * 1000; acc = cnt = 0; if (ms > 19.5) { fire.setScale(fire.scale * (ms > 30 ? .8 : .9)); good = 0; } else if (ms < 17.2 && ++good > 8 && fire.scale < 1) { fire.setScale(fire.scale * 1.06); good = -10; } };

  function frame(time, dt) {
    if (!reduced && !hooked) u += (target - u) * (1 - Math.exp(-dt * (matchMedia('(pointer: coarse)').matches ? 9 : 14)));
    if (u > .40 && !burst) { burst = true; fire.burst(time); } if (u < .3) burst = false;
    const s = fire.update(u, time); fire.render(); paint(u, s); sound.set(s.fire, s.flicker);
  }
  gsap.ticker.lagSmoothing(0);
  let slow = 0;
  gsap.ticker.add((time) => {
    if (lenis) lenis.raf(time * 1000); if (!visible || hooked) return;
    const now = performance.now() / 1000, dt = last ? Math.min(now - last, .3) : .016; last = now;
    if (reduced) { step(); if (now - slow < 1 / 24) return; slow = now; }
    adapt(dt); frame(reduced ? now * .35 : now, Math.min(dt, .05));
  });
  frame(1, .016); root.classList.add('ready'); arrive();

  // crochets de contrôle : images déterministes
  window.__fire = {
    set(progress, time = 10) { hooked = true; lenis?.stop(); const max = root.scrollHeight - innerHeight; scrollTo(0, progress * max); layout(); u = target = toU(progress * max); const s = fire.update(u, time); fire.render(); paint(u, s); return { u, ...s }; },
    setU(x, time = 10) { return this.set(toY(x) / (root.scrollHeight - innerHeight), time); },
    ready: fire.ready, release() { hooked = false; lenis?.start(); }, info: () => ({ tier: fire.tier, ...fire.info() }), burst: (t) => fire.burst(t),
  };
}
start();
