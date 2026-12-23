// Tiroir mobile : la carte complète, tirée à la main depuis le panneau, repoussée vers le bas.
import { gsap } from 'gsap';
import { clamp, h } from './format.js';

export function createDrawer({ menu, others, isWide, reduced, onOpened }) {
  const scrim = h('div', { class: 'scrim', onclick: () => close() });
  const el = menu.el;
  const s = { y: 1 }; // 0 ouvert, 1 fermé
  let open = false, opener = null;
  const height = () => el.offsetHeight || window.innerHeight;
  const paint = () => {
    el.style.transform = `translate3d(0,${(Math.max(0, s.y) * 100).toFixed(2)}%,0)`;
    scrim.style.opacity = (1 - clamp(s.y, 0, 1)) * 0.62;
    const shown = s.y < 0.999;
    el.classList.toggle('is-shown', shown); scrim.classList.toggle('is-shown', shown);
  };
  const to = (y, v = 0) => {
    gsap.killTweensOf(s);
    if (reduced()) { s.y = y; return paint(); }
    gsap.to(s, { y, duration: clamp(0.5 - Math.abs(v) * 0.12, 0.24, 0.5), ease: 'power3.out', onUpdate: paint });
  };
  function show(from, v) {
    if (isWide()) return;
    if (!open) {
      const keys = (from ?? document.activeElement)?.matches?.(':focus-visible');
      open = true; opener = from ?? document.activeElement;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      others.forEach((o) => { o.inert = true; });
      onOpened();
      requestAnimationFrame(() => (keys ? menu.list.querySelector('[aria-current]') : el)?.focus({ preventScroll: true }));
    }
    to(0, v);
  }
  function close(v) {
    if (isWide()) return;
    if (open) {
      open = false;
      el.removeAttribute('role'); el.removeAttribute('aria-modal');
      others.forEach((o) => { o.inert = false; });
      opener?.focus?.({ preventScroll: true });
    }
    to(1, v);
  }

  // glisser depuis la poignée, ou depuis la liste quand elle est en haut
  let t0 = null;
  el.addEventListener('touchstart', (e) => {
    if (isWide() || e.touches.length > 1) return;
    t0 = { y: e.touches[0].clientY, x: e.touches[0].clientX, last: e.touches[0].clientY, time: e.timeStamp, v: 0, on: false, grip: menu.grip.contains(e.target) };
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (!t0) return;
    const y = e.touches[0].clientY, dy = y - t0.y;
    if (!t0.on) {
      if (Math.abs(dy) < 6) return;
      if (dy > 0 && Math.abs(dy) > Math.abs(e.touches[0].clientX - t0.x) && (t0.grip || menu.scroll.scrollTop <= 0)) { t0.on = true; t0.y = y; gsap.killTweensOf(s); }
      else if (!t0.grip) { t0 = null; return; }
    }
    if (e.cancelable) e.preventDefault();
    const dt = Math.max(1, e.timeStamp - t0.time);
    t0.v = 0.6 * t0.v + 0.4 * ((y - t0.last) / dt); t0.last = y; t0.time = e.timeStamp;
    if (t0.on) { s.y = Math.max(0, (y - t0.y) / height()); paint(); }
  }, { passive: false });
  const end = () => { if (t0?.on) (t0.v > 0.45 || s.y > 0.32) ? close(t0.v) : to(0); t0 = null; };
  el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  menu.grip.addEventListener('click', () => close());

  return {
    scrim, show, close,
    get isOpen() { return open; },
    /** tiré depuis le panneau du bas : px parcourus vers le haut */
    pull(px) { gsap.killTweensOf(s); s.y = clamp(1 - px / height(), 0, 1); paint(); },
    release(px, v, from) { (px > height() * 0.16 || v > 0.4) ? show(from, v) : to(1); },
    layout() {
      if (isWide()) {
        open = false; others.forEach((o) => { o.inert = false; });
        el.removeAttribute('role'); el.removeAttribute('aria-modal');
        gsap.killTweensOf(s); s.y = 1; el.style.transform = ''; scrim.classList.remove('is-shown'); el.classList.remove('is-shown');
      } else { if (!gsap.isTweening(s)) s.y = open ? 0 : 1; paint(); }
    },
  };
}
