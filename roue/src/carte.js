// La carte. La recette (nom, pâte, garnitures) vient de la banque blender-aliments, par la clé « recettes » d'aliments.json : ne rien recopier ici.
// Les prix sont communs aux deux collections : src/commun/prix.js, à la racine du projet.
// Le site n'ajoute que ce qui lui est propre : l'ordre des pizzas, `angle` (repos, en degrés), `details` (vue détaillée du catalogue)
// et `ecrits`, la façon de lire les ingrédients. Chaque texte y porte l'identifiant de l'ingrédient dans la banque, ou plusieurs s'il les réunit :
// dans ce cas, `noms` donne le nom de chacun pour « Personnaliser ». La construction échoue si une garniture n'est pas écrite, ou si un texte parle d'un ingrédient qui n'est plus dans la recette (voir vite.config.js).
import { recettes, supplements as banque } from '../aliments.json';
import { PRIX, SUPPLEMENTS as PRIX_SUPPLEMENTS } from '../../src/commun/prix.js';
import { servi } from '../../src/commun/resto.js';

// Les suppléments : leur nom, par identifiant de la banque. Quelle pizza en propose, et où ils se posent, vient de la banque (clé « supplements »).
export const SUPPLEMENTS = { // dans l'ordre où on les propose
  spianata: 'spianata', gorgonzola: 'gorgonzola', champignon: 'champignons', basilic: 'basilic', parmesan: 'parmesan', cerise: 'tomates cerises',
  poivron: 'poivrons', olive: 'olives noires', oignon: 'oignon rouge', piment: 'piments', roquette: 'roquette',
};

export const SITE = [ // les pizzas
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

// Le reste de la carte : un plat a un seul modèle, déjà dressé. Le nom est court, car il s'écrit en très grand ; la recette de la banque dit le nom entier.
// forme : ronde (une assiette ou une planche) ou verre (montré de face, sur un rond).
const PLATS = [
  { id: 'tiramisu', famille: 'dolci', nom: 'Tiramisù', ingredients: ['Mascarpone', 'biscuits au café', 'œufs frais', 'cacao amer'],
    details: { 'Goût': 'Doux et corsé', 'Portion': 'Individuelle', 'Servi': 'Frais', 'Allergènes': 'Gluten, lait, œufs' } },
  { id: 'panna_cotta', famille: 'dolci', nom: 'Panna cotta', ingredients: ['Crème à la vanille', 'coulis de framboise', 'fruits rouges', 'menthe'],
    details: { 'Goût': 'Doux et fruité', 'Portion': 'Individuelle', 'Servi': 'Frais', 'Allergènes': 'Lait' } },
  { id: 'spritz', famille: 'bevande', nom: 'Spritz', forme: 'verre', ingredients: ['Bitter à l’orange', 'prosecco', 'eau gazeuse', 'orange fraîche'],
    details: { 'Goût': 'Amer et frais', 'Portion': '20 cl', 'Servi': 'Avec des glaçons', 'Allergènes': 'Sulfites, alcool' } },
  { id: 'coca_cola', famille: 'bevande', nom: 'Coca-Cola', forme: 'verre', ingredients: ['Bouteille en verre', 'servi bien frais'],
    details: { 'Goût': 'Sucré', 'Portion': '33 cl', 'Servi': 'Bien frais', 'Allergènes': 'Aucun' } },
  { id: 'burrata', famille: 'antipasti', nom: 'Burrata', ingredients: ['Burrata des Pouilles', 'tomates cerises', 'basilic', 'huile d’olive'],
    details: { 'Goût': 'Crémeux et frais', 'Portion': 'Pour une personne', 'Servi': 'Frais', 'Allergènes': 'Lait' } },
  { id: 'tagliere', famille: 'antipasti', nom: 'Tagliere', ingredients: ['Jambon de Parme', 'spianata', 'fromages affinés', 'olives et roquette'],
    details: { 'Goût': 'Salé et corsé', 'Portion': 'À partager', 'Servi': 'Sur sa planche', 'Allergènes': 'Lait' } },
  { id: 'bruschette', famille: 'antipasti', nom: 'Bruschette', ingredients: ['Pain grillé', 'tomates fraîches', 'basilic', 'ail et huile d’olive'],
    details: { 'Goût': 'Frais et croustillant', 'Portion': 'Deux tranches', 'Servi': 'Pain encore tiède', 'Allergènes': 'Gluten' } },
  { id: 'spaghetti', famille: 'pasta', nom: 'Spaghetti', ingredients: ['Spaghetti de Gragnano', 'tomate San Marzano', 'basilic', 'parmesan'],
    details: { 'Goût': 'Doux et acidulé', 'Portion': 'Pour une personne', 'Servi': 'Bien chaud', 'Allergènes': 'Gluten, lait' } },
  { id: 'lasagne', famille: 'pasta', nom: 'Lasagne', ingredients: ['Ragù de bœuf', 'béchamel', 'tomate San Marzano', 'parmesan gratiné'],
    details: { 'Goût': 'Riche et gratiné', 'Portion': 'Pour une personne', 'Servi': 'À la sortie du four', 'Allergènes': 'Gluten, lait, céleri' } },
];
/** Dans l'ordre d'un repas. Une famille vide ne s'affiche pas ; avec une seule famille, il n'y a pas de menu. */
const ORDRE = [['antipasti', 'Antipasti'], ['pasta', 'Pasta'], ['pizze', 'Pizze'], ['dolci', 'Dolci'], ['bevande', 'Bevande']];
/** pate, pose et garnitures : les noms des modèles dans public/models. La pose de référence porte le nom de la pizza. */
const PIZZAS = SITE.map(({ id, ecrits, noms = {}, ...propre }) => {
  const { name, base, ing } = recettes[id];
  const rang = Object.keys(SUPPLEMENTS), ajouts = [...banque[id] ?? []].sort((a, b) => rang.indexOf(a.id) - rang.indexOf(b.id));
  // à la carte : ce qu'on peut retirer (posé sur la pizza, pas fondu dans la pâte) et ce qu'on peut ajouter
  const retirables = ajouts.length ? ing.filter((i) => i.model).map((i) => ({ id: i.id, nom: noms[i.id] ?? ecrits[i.id] })) : [], supplements = ajouts.map((i) => ({ id: i.id, model: i.model, nom: SUPPLEMENTS[i.id], prix: PRIX_SUPPLEMENTS[i.id] }));
  return { id, famille: 'pizze', nom: name, prix: PRIX[id], retirables, supplements, pate: base, pose: id, garnitures: [...new Set(ing.filter((i) => i.model).map((i) => i.model))], ingredients: Object.values(ecrits), ...propre };
});
/** Les pizzas d'abord : la roue s'ouvre sur elles. Elle tourne en boucle, donc les familles se suivent bien dans l'ordre du repas. */
export const CARTE = [...PIZZAS, ...PLATS.map((p) => ({ angle: 0, forme: 'ronde', ...p, plat: recettes[p.id].dish, prix: PRIX[p.id], pose: p.id, garnitures: [], retirables: [], supplements: [] }))].filter((r) => servi(r.id)); // en démo, le restaurant choisit ses plats
export const FAMILLES = ORDRE.map(([id, nom]) => ({ id, nom, produits: CARTE.filter((r) => r.famille === id) })).filter((f) => f.produits.length);
export const N = CARTE.length;
export const modulo = (k) => ((k % N) + N) % N;
export const PLATS_SITE = PLATS;
