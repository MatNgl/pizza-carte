// L’écran des familles : une bande par famille, dans sa couleur, son nom en énorme, un plat qui dépasse du bord.
// Celle qu’on touche prend tout l’écran ; son plat, lui, s’envole vers sa place (envol.js) et devient le premier produit montré.
import { h, orderLink } from './format.js';
import { emWidth } from './dough.js';
import { photoUrl } from '../data/files.js';
import { envol } from './envol.js';

export function createFamilies({ families, brand, onPick, reduced }) {
  const bands = families.map((f) => {
    const hero = f.items.find((p) => p.id === f.hero), n = f.items.length, label = h('span', { class: 'fam__n' }, `${n} ${n > 1 ? f.many : f.one}`);
    const el = h('button', { type: 'button', class: hero.face ? 'fam fam--face' : 'fam', 'data-id': f.id, onclick: () => pick(f, el) },
      h('span', { class: 'fam__t' }, h('span', { class: 'fam__name' }, f.name), label),
      h('img', { src: photoUrl(hero), alt: '', width: 720, height: 720, decoding: 'async' }));
    el.style.setProperty('--bg', f.colors.bg); el.style.setProperty('--fg', f.colors.ink);
    return { f, el, name: el.querySelector('.fam__name') };
  });
  const title = h('h2', { class: 'fams__title vh', tabindex: '-1' }, 'La carte');
  const el = h('section', { class: 'fams', 'aria-label': 'Les familles de la carte', hidden: true },
    h('header', { class: 'fams__top' }, h('span', { class: 'brand__name' }, brand), title, h('nav', { class: 'brand__nav', 'aria-label': 'Navigation' }, orderLink('brace-viva'), h('a', { class: 'brand__back', href: './index.html', 'aria-label': 'Tous les styles' }, 'Styles'))),
    h('div', { class: 'fams__list' }, ...bands.map((b) => b.el)));
  let busy = false, turn = 0; // turn : un retour en arrière pendant la sortie l’annule
  async function pick(f, band) {
    if (busy) return;
    busy = true; const mine = ++turn; onPick(f, reduced() ? null : envol(band.querySelector('img')));
    if (!reduced()) {
      el.classList.add('is-leaving'); band.classList.add('is-chosen');
      await new Promise((r) => setTimeout(r, 330));
      if (mine !== turn) return;
      await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    }
    if (mine === turn) close();
  }
  function close() { turn++; el.hidden = true; el.classList.remove('is-leaving', 'is-on'); el.getAnimations().forEach((a) => a.cancel()); bands.forEach((b) => b.el.classList.remove('is-chosen')); busy = false; }
  return {
    el, close,
    get open() { return !el.hidden && !busy; },
    show(current) {
      if (busy) close(); else if (!el.hidden) return;
      busy = false; el.hidden = false; this.measure();
      bands.forEach((b) => { if (b.f === current) b.el.setAttribute('aria-current', 'true'); else b.el.removeAttribute('aria-current'); });
      el.getBoundingClientRect(); requestAnimationFrame(() => el.classList.add('is-on'));
      (bands.find((b) => b.f === current)?.el ?? title).focus({ preventScroll: true });
    },
    /** les noms ont tous la même largeur de lettres, réglée sur le plus long */
    measure() {
      if (el.hidden) return;
      const { offsetWidth: W, offsetHeight: H } = bands[0].el, long = Math.max(...bands.map((b) => emWidth(b.f.name, 100, 800)));
      el.style.setProperty('--fam', Math.min((W * (W > 700 ? 0.42 : 0.455)) / long, H * 0.44, 150).toFixed(1) + 'px');
    },
  };
}
