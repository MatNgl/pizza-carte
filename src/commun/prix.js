// Les prix, communs aux deux collections (En scène et La roue) : un prix se change ici, et nulle part ailleurs. En euros.
import { RESTO } from './resto.js';

/** les prix d'origine ; PRIX, plus bas, est ce qu'on affiche */
export const PRIX_CARTE = {
  burrata: 11, tagliere: 16, bruschette: 8,
  spaghetti: 12, lasagne: 14.5,
  margherita: 11, tonno: 14, regina: 13.5, quattro: 14.5, diavola: 14, ortolana: 13, tartufo: 18, parma: 16,
  tiramisu: 7.5, panna_cotta: 7,
  spritz: 9, coca_cola: 4,
};
export const PRIX = { ...PRIX_CARTE, ...RESTO?.prix }; // en démo, ceux du restaurant
/** ce qu’un supplément ajoute au prix d’une pizza */
export const SUPPLEMENTS = { spianata: 2.5, gorgonzola: 2, champignon: 1.5, parmesan: 1.5, cerise: 1.5, poivron: 1.5, basilic: 1, olive: 1, oignon: 1, piment: 1, roquette: 1 };
export const MAX_PLUS = 3; // suppléments par pizza
export const MAX = 12; // exemplaires d’un même produit
export const EMPORTER = { remise: 1, delai: [15, 20] }; // remise : par pizza
export const LIVRAISON = { prix: 2.5, offerteDes: 30, delai: [30, 40] };
export const fraisDe = (service, total) => (service === 'livraison' && total > 0 && total < LIVRAISON.offerteDes ? LIVRAISON.prix : 0);
