// Attente : une boule de pâte s’ouvre jusqu’au diamètre de la pizza, au rythme réel du chargement.
import { gsap } from 'gsap';
import { h } from './format.js';
import { doughPath } from './dough.js';

export function createLoader({ reduced, onStretch }) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-120 -120 240 240'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  const rim = document.createElementNS(NS, 'path'); rim.setAttribute('class', 'loader__rim');
  svg.append(rim, path);
  const num = h('span', { class: 'loader__num' });
  const el = h('div', { class: 'loader', role: 'progressbar', 'aria-label': 'Chargement de la pizza', 'aria-valuemin': 0, 'aria-valuemax': 100 }, svg, num);
  const s = { p: 0 };
  let gone = false;
  const draw = (time = 0) => {
    const r = 34 + 66 * s.p;
    const o = { seed: 3, wobble: 0.09 * (1.15 - s.p), turn: reduced() ? 0 : time * 0.9, points: 16 };
    rim.setAttribute('d', doughPath(0, 0, r, o));
    path.setAttribute('d', doughPath(0, 0, r * 0.86, { ...o, seed: 3.2 }));
    num.textContent = Math.round(s.p * 100) + '\u00a0%';
    onStretch(s.p);
  };
  const tick = (t) => draw(t);
  gsap.ticker.add(tick);
  return {
    el,
    progress(p) {
      if (gone) return;
      el.setAttribute('aria-valuenow', Math.round(p * 100));
      if (p > s.p) gsap.to(s, { p, duration: 0.7, ease: 'power2.out', overwrite: true });
    },
    /** termine l’ouverture, puis laisse la place */
    done() {
      if (gone) return Promise.resolve();
      gone = true;
      return new Promise((ok) => {
        gsap.timeline({ onComplete: () => { gsap.ticker.remove(tick); el.remove(); } })
          .to(s, { p: 1, duration: reduced() ? 0.1 : 0.55, ease: 'power2.inOut', overwrite: true })
          .add(ok)
          .to(num, { opacity: 0, duration: 0.15 })
          .to(svg, { scale: reduced() ? 1 : 0.2, opacity: 0, duration: 0.45, ease: 'power3.in' }, '<');
      });
    },
  };
}
