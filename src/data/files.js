// Un fichier remplacé sous le même nom change d’adresse : sans cela, un navigateur pourrait garder l’ancien
// modèle avec la nouvelle pose. À chaque remplacement, augmenter le numéro.
const VERSIONS = {
  'models/toppings/salami.glb': 2, 'models/layouts/diavola.json': 2, 'textures/contact/diavola.webp': 2, // spianata : 14 tranches
  'img/diavola.webp': 2, 'img/dessus/diavola.webp': 2, 'img/dessus/diavola-s.webp': 2,
};
export const fileUrl = (path) => import.meta.env.BASE_URL + path + (VERSIONS[path] ? `?v=${VERSIONS[path]}` : '');
