// Commandes partagées entre bureau et mobile : elles n’existent qu’une fois et changent de parent.
import { h, ingredientLabels } from './format.js';
import { RESTAURANT } from '../data/pizzas.js';

export function createBrand() {
  return h('header', { class: 'brand' },
    h('h1', { class: 'brand__name' }, RESTAURANT.name, h('span', { class: 'vh' }, ', la carte')),
    h('a', { class: 'brand__back', href: './index.html', 'aria-label': 'Tous les styles' }, 'Styles'));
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

/** onFamily : bouton qui dit la famille ouverte et ramène à toutes les autres */
export function createTools({ onLayers, onFamily }) {
  const layers = h('button', { type: 'button', class: 'tool tool--layers', onclick: onLayers });
  const family = onFamily ? h('button', { type: 'button', class: 'tool tool--family', onclick: onFamily }) : null;
  return {
    el: h('div', { class: 'tools' }, layers, family),
    family(f, layered) { layers.hidden = !layered; if (family) { family.textContent = f.name; family.setAttribute('aria-label', `${f.name}, changer de famille`); } },
    set(exploded) { layers.textContent = exploded ? 'Rassembler' : 'Voir les couches'; },
  };
}

/** même écriture que dans la liste : une phrase séparée par des virgules */
export function createIngredients(pizza) {
  const last = pizza.ing.length - 1;
  return h('ul', { class: 'ings', role: 'list', 'aria-label': `Ingrédients de la ${pizza.name}` },
    ...ingredientLabels(pizza).flatMap((t, i) => [h('li', {}, i < last ? `${t},` : t), ' ']));
}
