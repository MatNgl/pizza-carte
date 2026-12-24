// La carte complète : des familles, et dans chacune des produits. Une pizza a une pâte et des garnitures (pizzas.js) ;
// un plat a un seul modèle, `dish` = nom du GLB dans public/models/plats. Une famille vide ne s’affiche pas, et une
// carte d’une seule famille n’a ni écran de familles ni bouton pour en changer : c’est alors une pizzeria.
//   big : lignes des lettres géantes { wide, narrow } ; cold : pas de vapeur
import { PIZZAS } from './pizzas.js';

const ing = (...labels) => labels.map((label, i) => ({ id: `i${i}`, label, model: null }));

export const FAMILIES = [
  { id: 'antipasti', name: 'Antipasti', one: 'entrée', many: 'entrées', hero: 'burrata', colors: { bg: '#1F5B45', ink: '#E6F2DC' },
    items: [
      { id: 'burrata', dish: 'burrata', cold: true, name: 'Burrata e pomodorini', price: 11, note: 'Elle attend le premier coup de couteau.',
        big: { wide: ['BURR', 'ATA'], narrow: ['BUR', 'RA', 'TA'] },
        colors: { stage: '#1F5B45', panel: '#E2EFDD', ink: '#0F2A20', accent: '#1F5B45' },
        ing: ing('Burrata des Pouilles', 'Tomates cerises', 'Basilic frais', 'Huile d’olive vierge', 'Poivre noir') },
    ] },
  { id: 'pasta', name: 'Pasta', one: 'plat de pâtes', many: 'plats de pâtes', hero: 'spaghetti', colors: { bg: '#F0B63A', ink: '#3B1D05' },
    items: [
      { id: 'spaghetti', dish: 'spaghetti', name: 'Spaghetti al pomodoro', price: 12, note: 'Trois ingrédients, aucune excuse.',
        big: { wide: ['SPA', 'GHETTI'], narrow: ['SPA', 'GHE', 'TTI'] },
        colors: { stage: '#F0B63A', panel: '#FFF1CF', ink: '#3B1D05', accent: '#8F3B00' },
        ing: ing('Spaghetti de Gragnano', 'Tomate San Marzano', 'Basilic frais', 'Parmesan 24 mois') },
      { id: 'lasagne', dish: 'lasagne', name: 'Lasagne al forno', price: 14.5, note: 'La part du dimanche.',
        big: { wide: ['LASA', 'GNE'], narrow: ['LA', 'SA', 'GNE'] },
        colors: { stage: '#2E6B54', panel: '#DDEEDF', ink: '#0F2A20', accent: '#1F5B45' },
        ing: ing('Ragù de bœuf', 'Béchamel', 'Tomate San Marzano', 'Parmesan gratiné') },
    ] },
  { id: 'pizze', name: 'Pizze', one: 'pizza', many: 'pizzas', hero: 'margherita', colors: { bg: '#B8321F', ink: '#F9E6CC' }, items: PIZZAS },
  { id: 'dolci', name: 'Dolci', one: 'dessert', many: 'desserts', hero: 'tiramisu', colors: { bg: '#E9B7B0', ink: '#3A1714' },
    items: [
      { id: 'tiramisu', dish: 'tiramisu', cold: true, name: 'Tiramisù', price: 7.5, note: 'Le café du soir, à la cuillère.',
        big: { wide: ['TIRA', 'MISÙ'], narrow: ['TI', 'RA', 'MISÙ'] },
        colors: { stage: '#E9B7B0', panel: '#FCEBE6', ink: '#3A1714', accent: '#8A3A33' },
        ing: ing('Mascarpone', 'Biscuits au café', 'Œufs frais', 'Cacao amer') },
    ] },
].filter((f) => f.items.length);

export const ITEMS = FAMILIES.flatMap((f) => f.items);
export const itemById = (id) => ITEMS.find((p) => p.id === id);
export const familyOf = (item) => FAMILIES.find((f) => f.items.includes(item));
