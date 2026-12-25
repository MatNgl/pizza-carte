// La pizza à la carte : ce qui se retire, ce qui s’ajoute, et à quel prix. Les suppléments de chaque pizza viennent de la banque
// (`extras`, dans src/data/pizzas.js) ; les prix sont dans src/commun/prix.js ; il ne reste ici que les noms courts des boutons.

import { MAX_PLUS, SUPPLEMENTS as PRICES } from '../commun/prix.js';

export { MAX_PLUS };
const SHORT = { jambon: 'Jambon cuit', prosciutto: 'Jambon de Parme', champignon: 'Champignons', olive: 'Olives noires', spianata: 'Spianata', piment: 'Piments', basilic: 'Basilic', roquette: 'Roquette', cerise: 'Tomates cerises',
  parmesan: 'Parmesan', gorgonzola: 'Gorgonzola', chevre: 'Chèvre', oignon: 'Oignon rouge', poivron: 'Poivrons', courgette: 'Courgettes', aubergine: 'Aubergines', truffe: 'Truffe noire', thon: 'Thon', capre: 'Câpres' };
const short = (i) => SHORT[i.id] ?? i.label;

/** ce qui se retire vraiment : posé sur la pizza, et pas fondu avec la base. Un plat se prend tel quel. */
export const removable = (pizza) => pizza.ing.filter((i) => i.model).map((i) => ({ ...i, short: short(i) }));
/** ce qui s’ajoute à cette pizza-là, dans l’ordre de la banque */
export const extras = (pizza) => (pizza.extras ?? []).filter((i) => i.id in PRICES).map((i) => ({ ...i, short: short(i), price: PRICES[i.id] }));
export const extraPrice = (pizza, plus = []) => extras(pizza).filter((i) => plus.includes(i.id)).reduce((n, i) => n + i.price, 0);
