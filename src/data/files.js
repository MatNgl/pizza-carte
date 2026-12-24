// Un fichier remplacé sous le même nom change d’adresse : sans cela, un navigateur pourrait garder l’ancien modèle avec la nouvelle pose.
// Rien à faire à la main : l’empreinte vient de la banque (aliments.json) pour ce qu’elle fournit, et du fichier lui-même pour les
// images du site (calculée par vite.config.js).
import { fichiers } from '../../aliments.json';

const IMAGES = typeof __IMAGES__ === 'undefined' ? {} : __IMAGES__;
export const fileUrl = (path) => { const v = IMAGES[path] ?? fichiers[path]; return import.meta.env.BASE_URL + path + (v ? `?v=${v}` : ''); };
