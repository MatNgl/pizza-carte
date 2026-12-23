// Commandes partagées entre bureau et mobile : elles n’existent qu’une fois et changent de parent.
import { h } from './format.js';
import { RESTAURANT } from '../data/pizzas.js';

export function createBrand() {
  return h('header', { class: 'brand' },
    h('h1', { class: 'brand__name' }, RESTAURANT.name, h('span', { class: 'vh' }, ', la carte')),
    h('a', { class: 'brand__link', href: './restaurant.html' }, 'Le four'));
}

// lien provisoire, à retirer quand le chantier sera fini
export const worksLink = () => h('a', { class: 'works', href: './avancement.html' }, 'Avancement du chantier');

export function createMode(onPick) {
  const modes = [['table', 'Sur place'], ['box', 'À emporter']];
  const buttons = modes.map(([id, label]) => h('button', { type: 'button', role: 'radio', class: 'mode__btn', 'data-mode': id, onclick: () => onPick(id) }, h('span', {}, label)));
  const el = h('div', { class: 'mode', role: 'radiogroup', 'aria-label': 'Service' }, ...buttons);
  el.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    const next = buttons.find((b) => b.getAttribute('aria-checked') !== 'true');
    onPick(next.dataset.mode); next.focus();
  });
  return {
    el,
    set(mode) {
      buttons.forEach((b) => { const on = b.dataset.mode === mode; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
    },
  };
}

export function createTools({ onLayers, onReplay }) {
  const layers = h('button', { type: 'button', class: 'tool', onclick: onLayers });
  const replay = h('button', { type: 'button', class: 'tool', onclick: onReplay }, 'Rejouer');
  return {
    el: h('div', { class: 'tools' }, layers, replay),
    set(exploded) { return (layers.textContent = exploded ? 'Rassembler' : 'Voir les couches'); },
  };
}

/** Ingrédients interactifs : survol et focus éclairent, un appui garde l’ingrédient allumé. */
export function createIngredients(pizza, { onPeek, onPin }) {
  const buttons = pizza.ing.map((ing) => h('button', {
    type: 'button', class: 'ing', 'data-ing': ing.id, 'aria-pressed': 'false',
    onpointerenter: (e) => e.pointerType === 'mouse' && onPeek(ing.id),
    onpointerleave: (e) => e.pointerType === 'mouse' && onPeek(null),
    onfocus: (e) => e.target.matches(':focus-visible') && onPeek(ing.id),
    onblur: () => onPeek(null),
    onclick: () => onPin(ing.id),
  }, h('span', {}, ing.label)));
  return h('ul', { class: 'ings', 'aria-label': `Ingrédients de la ${pizza.name}` }, ...buttons.map((b) => h('li', {}, b)));
}
