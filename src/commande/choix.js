// La pizza à la carte : ce qui se retire, ce qui s’ajoute, et à quel prix. Les suppléments de chaque pizza viennent de la banque
// (`extras`, dans src/data/pizzas.js) ; le site ne garde que les prix et les noms courts des boutons.

export const MAX_PLUS = 3;
const PRICES = { spianata: 2.5, gorgonzola: 2, champignon: 1.5, parmesan: 1.5, cerise: 1.5, poivron: 1.5, basilic: 1, olive: 1, oignon: 1, piment: 1, roquette: 1 };
const SHORT = { jambon: 'Jambon cuit', prosciutto: 'Jambon de Parme', champignon: 'Champignons', olive: 'Olives noires', spianata: 'Spianata', piment: 'Piments', basilic: 'Basilic', roquette: 'Roquette', cerise: 'Tomates cerises',
  parmesan: 'Parmesan', gorgonzola: 'Gorgonzola', chevre: 'Chèvre', oignon: 'Oignon rouge', poivron: 'Poivrons', courgette: 'Courgettes', aubergine: 'Aubergines', truffe: 'Truffe noire', thon: 'Thon', capre: 'Câpres' };
const short = (i) => SHORT[i.id] ?? i.label;

/** ce qui se retire vraiment : posé sur la pizza, et pas fondu avec la base. Un plat se prend tel quel. */
export const removable = (pizza) => pizza.ing.filter((i) => i.model).map((i) => ({ ...i, short: short(i) }));
/** ce qui s’ajoute à cette pizza-là, dans l’ordre de la banque */
export const extras = (pizza) => (pizza.extras ?? []).filter((i) => i.id in PRICES).map((i) => ({ ...i, short: short(i), price: PRICES[i.id] }));
export const extraPrice = (pizza, plus = []) => extras(pizza).filter((i) => plus.includes(i.id)).reduce((n, i) => n + i.price, 0);
