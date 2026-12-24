// Ce qui est propre à ce site : prix, textes et couleurs. La recette (nom, pâte, ingrédients) vient de la banque, par aliments.json :
// on ne la corrige jamais ici. Un champ écrit ici l’emporte sur celui de la banque, `name` par exemple.
import { recettes } from '../../aliments.json';

/** un produit du site : la recette de la banque, habillée. ing[].model = garniture posée ; null = fondue dans la pâte */
export const produit = (id, propre) => {
  if (!recettes[id]) throw new Error(`Recette absente de aliments.json : ${id}. Relancer prendre.mjs depuis la banque.`);
  return { id, ...recettes[id], ...propre };
};

export const RESTAURANT = {
  name: 'Brace Viva',
  tagline: 'Pizzeria au feu de bois',
  address: '14 rue des Forgerons, Vieille-Ville',
  phone: '01 99 00 47 12', // plage réservée aux œuvres de fiction (Arcep)
  hours: [
    ['Mardi au jeudi', '12h à 14h, 19h à 22h30'],
    ['Vendredi et samedi', '12h à 14h30, 19h à 23h30'],
    ['Dimanche', '19h à 22h30'],
    ['Lundi', 'Le four se repose'],
  ],
};

export const TAKEAWAY_DISCOUNT = 1; // € de moins à emporter

export const PIZZAS = [
  produit('margherita', { price: 11, tags: ['Végétarienne'], note: 'Celle qui juge toutes les autres.',
    colors: { stage: '#B8321F', panel: '#F2E0C6', ink: '#3A110A', accent: '#A92A18' } }),
  produit('tonno', { price: 14, tags: [], note: 'Le large, côté braise.',
    colors: { stage: '#93C7E2', panel: '#E6F3F9', ink: '#0F2C3B', accent: '#17618C' } }),
  produit('regina', { price: 13.5, tags: [], note: 'Jambon, champignons, aucun débat.',
    colors: { stage: '#AD3560', panel: '#F8DCE5', ink: '#3B0D1E', accent: '#92204A' } }),
  produit('quattro', { price: 14.5, tags: ['Végétarienne'], note: 'Quatre fromages, un filet de miel.',
    colors: { stage: '#E8AE34', panel: '#FCEFCB', ink: '#372404', accent: '#8F4F00' } }),
  produit('diavola', { price: 14, tags: ['Pimentée'], note: 'Elle mord avant vous.',
    colors: { stage: '#2A0E0A', panel: '#F25A24', ink: '#220803', accent: '#220803' } }),
  produit('ortolana', { price: 13, tags: ['Végétarienne'], note: 'Le potager passé au four.',
    colors: { stage: '#6C9A54', panel: '#E6F0D9', ink: '#162709', accent: '#3E6A25' } }),
  produit('tartufo', { price: 18, tags: ['Végétarienne'], note: 'Le sous-bois après la pluie.',
    colors: { stage: '#54443A', panel: '#DFD3C6', ink: '#211711', accent: '#6B4423' } }),
  produit('parma', { price: 16, tags: [], note: 'Tout le frais arrive après le feu.',
    colors: { stage: '#1D6A61', panel: '#D7ECE6', ink: '#06302B', accent: '#125A51' } }),
];

export const pizzaById = (id) => PIZZAS.find((p) => p.id === id);
