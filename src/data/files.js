// Un fichier remplacé sous le même nom change d’adresse : sans cela, un navigateur pourrait garder l’ancien modèle avec la nouvelle pose.
// Modèles, poses et ombres : l’adresse suit l’empreinte notée par la banque dans aliments.json, rien à faire.
// Images fixes : augmenter le numéro à chaque remplacement.
import { fichiers } from '../../aliments.json';

const PIZZAS = 3, PLATS = 2;
const IMAGES = { margherita: PIZZAS, tonno: PIZZAS, regina: PIZZAS, quattro: PIZZAS, diavola: PIZZAS, ortolana: PIZZAS, tartufo: PIZZAS, parma: PIZZAS, spaghetti: PLATS, burrata: PLATS, tiramisu: PLATS };
const version = (path) => fichiers[path] ?? (path.startsWith('img/') ? IMAGES[path.match(/([a-z]+)(-s)?\.webp$/)?.[1]] : null);
export const fileUrl = (path) => { const v = version(path); return import.meta.env.BASE_URL + path + (v ? `?v=${v}` : ''); };
