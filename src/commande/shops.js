// Les quatre maisons qui prennent commande : même parcours, chacune dans son style.
// corner : le panier est un bouton dans le coin, qui se déplie ; sinon il reste ouvert à droite sur grand écran.
import { nomDe, RESTO } from '../commun/resto.js';

export const SHOPS = {
  'brace-viva': { name: nomDe('Brace Viva'), address: RESTO ? RESTO.lieu : '14 rue des Forgerons, Vieille-Ville', skin: () => import('./brace-viva.js'), stage: {} },
  nerofumo: { name: nomDe('Nerofumo'), address: RESTO ? RESTO.lieu : '3 impasse du Charbon, Vieille-Ville', skin: () => import('./nerofumo.js'), stage: { look: { tint: '#0b0a09', env: 0.4, key: 3.3, keyColor: '#fff0dc', rim: 1.0, bounce: 0.15 } } },
  corso: { name: nomDe('Corso'), address: RESTO ? RESTO.lieu : '27 cours des Arcades, Centre', corner: true, skin: () => import('./corso.js'), stage: { props: { table: 'table_corso' }, look: { tint: '#7d5a3c', keyColor: '#fff1d8', bounce: 0.35 } } },
  giro: { name: nomDe('Giro'), address: RESTO ? RESTO.lieu : '8 place du Manège, Les Halles', corner: true, skin: () => import('./giro.js'), stage: { look: { tint: '#7d63b5', bounce: 0.2 } } },
};
