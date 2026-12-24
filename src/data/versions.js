// Chaque pizza a une référence et cinq alternatives : même recette, garnitures placées autrement. À l’arrivée, on en tire une par
// pizza, gardée jusqu’à la fermeture de l’onglet. Les images fixes et la commande montrent toujours la référence ; la vedette
// d’une famille aussi, puisque son image devient le plat quand on choisit la famille.
import { PIZZAS } from './pizzas.js';
import { FAMILIES } from './carte.js';
const TOTAL = 6, KEY = 'pizza-carte.versions';
let tirage;
function tirer() {
  try { tirage = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* stockage indisponible : tirage de la page */ }
  tirage ??= {};
  for (const { id } of PIZZAS) if (!(tirage[id] >= 1 && tirage[id] <= TOTAL)) tirage[id] = 1 + Math.floor(Math.random() * TOTAL);
  try { sessionStorage.setItem(KEY, JSON.stringify(tirage)); } catch { /* navigation privée */ }
}
/** nom de la pose à charger : « regina », ou « regina_2 » à « regina_6 » */
export const versionOf = (pizza) => { if (FAMILIES.some((f) => f.hero === pizza.id)) return pizza.id; if (!tirage) tirer(); const n = tirage[pizza.id]; return n > 1 ? `${pizza.id}_${n}` : pizza.id; };
