import { familyOf, PREMIER } from '../data/carte.js';
/** Ce que l’on parcourt : les huit pizzas, ou les produits de la famille ouverte. */
export const deck = { items: familyOf(PREMIER).items };
/** la carte est une boucle : n’importe quel entier donne un produit */
export const loop = (i) => { const n = deck.items.length; return ((i % n) + n) % n; };
/** écart au plus court entre deux rangs */
export const around = (d) => { const n = deck.items.length, v = loop(d); return v > n / 2 ? v - n : v; };
