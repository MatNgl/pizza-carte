// Un fichier remplacé sous le même nom change d’adresse : sans cela, un navigateur pourrait garder l’ancien modèle avec la nouvelle pose.
// Rien à faire à la main : l’empreinte vient de la banque (aliments.json) pour ce qu’elle fournit, et du fichier lui-même pour les
// images du site (calculée par vite.config.js).
import { fichiers } from '../../aliments.json';

const IMAGES = typeof __IMAGES__ === 'undefined' ? {} : __IMAGES__;
export const fileUrl = (path) => { const v = IMAGES[path] ?? fichiers[path]; return import.meta.env.BASE_URL + path + (v ? `?v=${v}` : ''); };
/** La photo d’un produit, celle qui devient la 3D : vue de dessus, ou de face pour une boisson (`face` dans carte.js). */
export const photoUrl = (p, small) => fileUrl(`img/${p.face ? 'face' : 'dessus'}/${p.id}${small ? '-s' : ''}.webp`);
/** Son image fixe en grand, quand la 3D ne peut pas s’afficher. */
export const stillUrl = (p) => fileUrl(p.face ? `img/face/${p.id}.webp` : `img/${p.id}.webp`);
