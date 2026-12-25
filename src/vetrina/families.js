// L’écran des familles, commun à Nerofumo, Corso et Giro : ici la structure et le geste, dans chaque feuille de style la mise en scène.
//   .is-on : les familles entrent ; .is-leaving et .is-chosen : l’une est choisie, les autres s’effacent, son plat s’envole vers sa place (envol.js)
import { h } from '../ui/format.js';
import { photoUrl } from '../data/files.js';
import { envol } from '../ui/envol.js';
import { reduced } from './kit.js';

export function createFamilies({ families, onPick }) {
  const list = families.map((f, i) => {
    const hero = f.items.find((p) => p.id === f.hero), n = f.items.length;
    const el = h('button', { type: 'button', class: hero.face ? 'fam fam--face' : 'fam', 'data-id': f.id, onclick: () => pick(f, el) },
      h('span', { class: 'fam__pic' }, h('img', { src: photoUrl(hero), alt: '', width: 720, height: 720, decoding: 'async', draggable: 'false' })),
      h('span', { class: 'fam__t' }, h('span', { class: 'fam__name' }, f.name), h('span', { class: 'fam__n' }, `${n} ${n > 1 ? f.many : f.one}`)));
    el.style.setProperty('--i', i); el.style.setProperty('--turn', (i + (families.length % 2 ? 0 : 0.5)) / families.length);
    return { f, el };
  });
  const title = h('h2', { class: 'fams__title', tabindex: '-1' }, 'La carte');
  const el = h('section', { class: 'fams', 'data-n': families.length, 'aria-label': 'Les familles de la carte', hidden: true }, title, h('div', { class: 'fams__list' }, ...list.map((x) => x.el)));
  let busy = false, turn = 0; // turn : un retour en arrière pendant la sortie l’annule
  async function pick(f, chosen) {
    if (busy) return;
    busy = true; const mine = ++turn; onPick(f, reduced() ? null : envol(chosen.querySelector('img')));
    if (!reduced()) {
      el.classList.add('is-leaving'); chosen.classList.add('is-chosen');
      await new Promise((r) => setTimeout(r, 300));
      if (mine !== turn) return;
      await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    }
    if (mine === turn) close();
  }
  function close() { turn++; el.hidden = true; el.classList.remove('is-leaving', 'is-on'); el.getAnimations().forEach((a) => a.cancel()); list.forEach((x) => x.el.classList.remove('is-chosen')); busy = false; }
  return {
    el, close,
    show(current) {
      if (busy) close(); else if (!el.hidden) return;
      el.hidden = false; el.scrollTop = 0;
      list.forEach((x) => { if (x.f === current) x.el.setAttribute('aria-current', 'true'); else x.el.removeAttribute('aria-current'); });
      el.getBoundingClientRect(); requestAnimationFrame(() => el.classList.add('is-on'));
      (list.find((x) => x.f === current)?.el ?? title).focus({ preventScroll: true });
    },
  };
}
