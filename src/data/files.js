// Un fichier remplacé sous le même nom change d’adresse : sans cela, un navigateur pourrait garder l’ancien
// modèle avec la nouvelle pose. À chaque remplacement, augmenter le numéro.
const VERSIONS = {
  'models/toppings/salami.glb': 2, 'models/layouts/diavola.json': 2, 'textures/contact/diavola.webp': 2, // spianata : 14 tranches
  'models/plats/spaghetti.glb': 2, 'models/plats/tiramisu.glb': 2, 'models/plats/burrata.glb': 2,
  'img/spaghetti.webp': 2, 'img/tiramisu.webp': 2, 'img/burrata.webp': 2, 'img/dessus/spaghetti.webp': 2, 'img/dessus/tiramisu.webp': 2, 'img/dessus/burrata.webp': 2,
  'img/regina.webp': 2, 'img/tartufo.webp': 2, 'img/dessus/regina.webp': 2, 'img/dessus/tartufo.webp': 2, 'img/dessus/regina-s.webp': 2, 'img/dessus/tartufo-s.webp': 2, // nouveaux champignons
  'img/diavola.webp': 2, 'img/dessus/diavola.webp': 2, 'img/dessus/diavola-s.webp': 2,
};
export const fileUrl = (path) => import.meta.env.BASE_URL + path + (VERSIONS[path] ? `?v=${VERSIONS[path]}` : '');
