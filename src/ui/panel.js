// Le panneau mobile : une seule feuille, trois hauteurs.
//   menu : toute la carte ; card : la pizza choisie ; full : la pizza en plein écran, trois lignes de texte.
// Une étape à la fois : un geste ne saute jamais de « full » à « menu », ni l’inverse ; il bute sur « card ».
// Son bord supérieur (le trait) suit le doigt, dans les deux sens ; le contenu se fond
// d’un état à l’autre. La couleur du panneau est peinte sous le canvas (feuilles du lavage) ; devant lui, un
// verre dépoli : agrandie, la pizza passe derrière le texte, floue, et rien d’autre ne bouge.
import { gsap } from 'gsap';
import { clamp, h as make } from './format.js';

export const ramp = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const ORDER = ['full', 'card', 'menu'];
const LABEL = {
  card: 'Voir toute la carte', menu: 'Revenir à la pizza', full: 'Rouvrir le panneau de la pizza',
};

export function createPanel({ root, card, menu, strip, brand, isWide, reduced, onPlace, onAt }) {
  const grip = make('button', { type: 'button', class: 'grip', 'aria-expanded': 'false', onclick: () => snap({ card: 'menu', menu: 'card', full: 'card' }[at]) }, make('i', {}));
  const H = { full: 1, card: 2, menu: 3 };
  const s = { h: 0 };
  let at = 'card', from = 0;

  /** h : hauteur visible du panneau, en px */
  function place(h) {
    const W = window.innerHeight;
    const t = clamp((H.card - h) / (H.card - H.full), 0, 1), u = clamp((h - H.card) / (H.menu - H.card), 0, 1);
    s.h = h;
    const y = (v) => (Math.abs(v) < 0.05 ? '' : `translate3d(0,${v.toFixed(1)}px,0)`);
    root.style.setProperty('--card-h', h.toFixed(1) + 'px');
    root.style.setProperty('--open', t.toFixed(3));
    grip.style.transform = `translate3d(0,${(W - h).toFixed(1)}px,0)`;
    card.info.style.transform = y(H.full - h);
    card.info.style.opacity = u ? 1 - ramp(u, 0, 0.3) : '';
    card.info.style.visibility = u > 0.3 ? 'hidden' : '';
    card.el.style.transform = y(H.card - h);
    card.el.style.opacity = (1 - ramp(t, 0.15, 0.7)) * (1 - ramp(u, 0, 0.3));
    card.el.style.visibility = t > 0.7 || u > 0.3 ? 'hidden' : '';
    menu.el.style.transform = y(H.menu - h);
    menu.el.style.opacity = ramp(u, 0.12, 0.55);
    menu.el.style.visibility = u > 0.12 ? 'visible' : 'hidden';
    strip.style.opacity = u ? 1 - ramp(u, 0, 0.25) : '';
    root.style.setProperty('--up', u.toFixed(3));
    brand.classList.toggle('is-bare', t > 0.55);
    onPlace(t, u);
  }
  /** un seul état reçoit les gestes et le focus */
  function hold() {
    const had = [card.el, card.info, menu.el].find((el) => el.contains(document.activeElement));
    card.el.inert = at !== 'card'; card.info.inert = at === 'menu'; menu.el.inert = at !== 'menu'; strip.inert = at === 'menu';
    root.classList.toggle('is-full', at === 'full');
    if (had?.inert) grip.focus({ preventScroll: true });
    grip.setAttribute('aria-label', LABEL[at]); grip.setAttribute('aria-expanded', at === 'menu');
  }
  function snap(to, v = 0) {
    if (isWide()) return;
    const changed = to !== at;
    at = to; hold();
    if (changed) onAt(at);
    gsap.killTweensOf(s);
    const h = H[at], gap = Math.abs(h - s.h);
    if (reduced() || gap < 0.5) return place(h);
    const dur = Math.abs(v) > 0.35 ? clamp((gap / Math.abs(v)) * 0.0026, 0.26, 0.55) : clamp(0.3 + gap / 1900, 0.34, 0.6);
    gsap.to(s, { h, duration: dur, ease: 'power3.out', onUpdate: () => place(s.h) });
  }
  /** hauteurs permises pendant un geste : l’état tenu et ses voisins directs */
  const reach = () => ({ full: [H.full, H.card], card: [H.full, H.menu], menu: [H.card, H.menu] }[at]);
  const soft = (d) => 34 * (1 - Math.exp(-d / 160));

  return {
    grip, snap, place,
    get at() { return at; },
    get height() { return H[at]; },
    get heights() { return H; },
    measure() {
      H.menu = window.innerHeight - brand.offsetHeight;
      menu.el.style.height = H.menu + 'px';
      H.full = card.info.offsetHeight;
      H.card = H.full - parseFloat(getComputedStyle(card.info).paddingBottom) + card.el.offsetHeight;
    },
    /** après un changement de taille */
    settle() { gsap.killTweensOf(s); hold(); place(H[at]); },
    leave() { // vers la version grand écran
      gsap.killTweensOf(s);
      for (const el of [card.el, card.info, menu.el, strip]) { el.inert = false; el.removeAttribute('style'); }
      root.style.setProperty('--up', 0); root.style.setProperty('--card-h', '0px'); root.style.setProperty('--open', 0);
      brand.classList.remove('is-bare'); root.classList.remove('is-full');
    },
    /* le doigt tient le bord */
    grab() { gsap.killTweensOf(s); from = s.h; if (at !== 'menu') menu.reveal(null, true); },
    drag(dy) {
      const h = from - dy, [lo, hi] = reach();
      // au-delà de l’étape voisine, le bord résiste : le doigt sent qu’il y a un cran
      place(h > hi ? (hi === H.menu ? hi : hi + soft(h - hi)) : h < lo ? lo - soft(lo - h) : h);
    },
    drop(v) { // v en px/ms, positif vers le bas
      const list = ORDER.map((k) => H[k]);
      const i = at === 'full' ? 0 : at === 'menu' ? 1 : +(s.h >= list[1]), a = list[i], b = list[i + 1], f = clamp((s.h - a) / (b - a), 0, 1);
      const up = Math.abs(v) > 0.35 ? v < 0 : f > (from <= a + 1 ? 0.26 : 0.74);
      snap(ORDER[up ? i + 1 : i], v);
    },
  };
}
