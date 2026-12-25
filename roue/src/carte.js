// La carte. La recette (nom, pâte, garnitures) vient de la banque blender-aliments, par la clé « recettes » d'aliments.json : ne rien recopier ici.
// Les prix sont communs aux deux collections : src/commun/prix.js, à la racine du projet.
// Le site n'ajoute que ce qui lui est propre : l'ordre des pizzas, `angle` (repos, en degrés), `details` (vue détaillée du catalogue)
// et `ecrits`, la façon de lire les ingrédients. Chaque texte y porte l'identifiant de l'ingrédient dans la banque, ou plusieurs s'il les réunit :
// dans ce cas, `noms` donne le nom de chacun pour « Personnaliser ». La construction échoue si une garniture n'est pas écrite, ou si un texte parle d'un ingrédient qui n'est plus dans la recette (voir vite.config.js).
import { recettes, supplements as banque } from '../aliments.json';
import { ITEMS } from '../../src/data/carte.js';
import { PRIX, SUPPLEMENTS as PRIX_SUPPLEMENTS } from '../../src/commun/prix.js';

// Les suppléments : leur nom, par identifiant de la banque. Quelle pizza en propose, et où ils se posent, vient de la banque (clé « supplements »).
export const SUPPLEMENTS = { // dans l'ordre où on les propose
  spianata: 'spianata', gorgonzola: 'gorgonzola', champignon: 'champignons', basilic: 'basilic', parmesan: 'parmesan', cerise: 'tomates cerises',
  poivron: 'poivrons', olive: 'olives noires', oignon: 'oignon rouge', piment: 'piments', roquette: 'roquette',
};

export const SITE = [
  { id: 'margherita', angle: 0, ecrits: { tomate: 'Sauce tomate', fiordilatte: 'mozzarella fondue', basilic: 'basilic' },
    details: { 'Goût': 'Doux et acidulé', 'Base': 'Sauce tomate', 'Cuisson': '90 secondes, four à bois', 'Taille': '32 cm', 'Allergènes': 'Gluten, lait' } },
  { id: 'quattro', angle: 0, ecrits: { creme: 'Crème', gorgonzola: 'gorgonzola', chevre: 'chèvre', parmesan: 'parmesan râpé' },
    details: { 'Goût': 'Riche et salé', 'Base': 'Crème', 'Cuisson': '90 secondes, four à bois', 'Taille': '32 cm', 'Allergènes': 'Gluten, lait' } },
  { id: 'regina', angle: 0, ecrits: { mozzarella: 'Mozzarella', jambon: 'jambon cuit', champignon: 'champignons', olive: 'olives noires' },
    details: { 'Goût': 'Doux', 'Base': 'Sauce tomate', 'Cuisson': '90 secondes, four à bois', 'Taille': '32 cm', 'Allergènes': 'Gluten, lait' } },
  { id: 'parma', angle: 0, ecrits: { mozzarella: 'Mozzarella', prosciutto: 'jambon de Parme', roquette: 'roquette', cerise: 'tomates cerises', parmesan: 'copeaux de parmesan' },
    details: { 'Goût': 'Frais et salé', 'Base': 'Sauce tomate', 'Cuisson': 'Garnie en partie à la sortie du four', 'Taille': '32 cm', 'Allergènes': 'Gluten, lait' } },
  { id: 'diavola', angle: 0, ecrits: { mozzarella: 'Mozzarella', spianata: 'spianata', olive: 'olives noires', piment: 'piments entiers', basilic: 'basilic rôti' },
    details: { 'Goût': 'Piquant', 'Base': 'Sauce tomate', 'Cuisson': '90 secondes, four à bois', 'Taille': '32 cm', 'Allergènes': 'Gluten, lait' } },
  { id: 'ortolana', angle: 0, noms: { aubergine: 'aubergines', courgette: 'courgettes' }, ecrits: { mozzarella: 'Mozzarella', 'aubergine courgette': 'aubergines et courgettes grillées', poivron: 'poivrons', cerise: 'tomates cerises' },
    details: { 'Goût': 'Grillé et doux', 'Base': 'Sauce tomate', 'Cuisson': '90 secondes, four à bois', 'Taille': '32 cm', 'Allergènes': 'Gluten, lait' } },
  { id: 'tartufo', angle: 0, ecrits: { creme: 'Crème', champignon: 'champignons', truffe: 'truffe noire', parmesan: 'copeaux de parmesan' },
    details: { 'Goût': 'Boisé et rond', 'Base': 'Crème', 'Cuisson': 'Truffe râpée à la sortie du four', 'Taille': '32 cm', 'Allergènes': 'Gluten, lait' } },
  { id: 'tonno', angle: 0, ecrits: { mozzarella: 'Mozzarella', thon: 'thon', oignon: 'oignon rouge', olive: 'olives noires', capre: 'câpres' },
    details: { 'Goût': 'Salé et iodé', 'Base': 'Sauce tomate', 'Cuisson': '90 secondes, four à bois', 'Taille': '32 cm', 'Allergènes': 'Gluten, lait, poisson' } },
];

/** pate, pose et garnitures : les noms des modèles dans public/models. La pose de référence porte le nom de la pizza. */
export const CARTE = SITE.map(({ id, ecrits, noms = {}, ...propre }) => {
  const { name, base, ing } = recettes[id];
  const rang = Object.keys(SUPPLEMENTS), ajouts = [...banque[id] ?? []].sort((a, b) => rang.indexOf(a.id) - rang.indexOf(b.id));
  // à la carte : ce qu'on peut retirer (posé sur la pizza, pas fondu dans la pâte) et ce qu'on peut ajouter
  const retirables = ajouts.length ? ing.filter((i) => i.model).map((i) => ({ id: i.id, nom: noms[i.id] ?? ecrits[i.id] })) : [], supplements = ajouts.map((i) => ({ id: i.id, model: i.model, nom: SUPPLEMENTS[i.id], prix: PRIX_SUPPLEMENTS[i.id] }));
  return { id, nom: name, prix: PRIX[id], retirables, supplements, pate: base, pose: id, garnitures: [...new Set(ing.filter((i) => i.model).map((i) => i.model))], ingredients: Object.values(ecrits), ...propre };
});
export const N = CARTE.length;
export const modulo = (k) => ((k % N) + N) % N;
/** ce que l'autre collection a pu mettre dans le panier commun (plats, desserts, boissons) : la roue ne le présente pas, mais le compte et le montre */
export const AUTRES = ITEMS.filter((p) => !SITE.some((r) => r.id === p.id)).map((p) => ({ id: p.id, nom: p.name, prix: p.price, retirables: [], supplements: [], image: `../img/${p.face ? 'face' : 'dessus'}/${p.id}-s.webp` }));
