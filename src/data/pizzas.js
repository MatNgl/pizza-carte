// Source unique de la carte. `ing[].model` = nom du GLB dans public/models/toppings
// `pose` = disposition des garnitures dans public/models/layouts, si ce n’est pas l’identifiant de la pizza.
// (null = fait partie de la base : sauce, crème, mozzarella fondue...).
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
  { id: 'margherita', name: 'Margherita', price: 11, base: 'margherita', tags: ['Végétarienne'],
    note: 'Celle qui juge toutes les autres.',
    colors: { stage: '#B8321F', panel: '#F2E0C6', ink: '#3A110A', accent: '#A92A18' },
    ing: [
      { id: 'tomate', label: 'Tomate San Marzano', model: null },
      { id: 'fiordilatte', label: 'Fior di latte', model: 'mozzarella' },
      { id: 'basilic', label: 'Basilic frais', model: 'basil' },
      { id: 'huile', label: 'Huile d’olive vierge', model: null },
    ] },
  { id: 'tonno', name: 'Tonno', price: 14, base: 'rosso', tags: [],
    note: 'Le large, côté braise.',
    colors: { stage: '#93C7E2', panel: '#E6F3F9', ink: '#0F2C3B', accent: '#17618C' },
    ing: [
      { id: 'tomate', label: 'Tomate San Marzano', model: null },
      { id: 'mozzarella', label: 'Mozzarella', model: null },
      { id: 'thon', label: 'Thon à l’huile', model: 'tuna' },
      { id: 'oignon', label: 'Oignon rouge', model: 'red_onion' },
      { id: 'olive', label: 'Olives noires', model: 'olive' },
      { id: 'capre', label: 'Câpres', model: 'caper' },
    ] },
  { id: 'regina', pose: 'regina_design', name: 'Regina', price: 13.5, base: 'rosso', tags: [],
    note: 'Jambon, champignons, aucun débat.',
    colors: { stage: '#AD3560', panel: '#F8DCE5', ink: '#3B0D1E', accent: '#92204A' },
    ing: [
      { id: 'tomate', label: 'Tomate San Marzano', model: null },
      { id: 'mozzarella', label: 'Mozzarella', model: null },
      { id: 'jambon', label: 'Jambon cuit aux herbes', model: 'ham' },
      { id: 'champignon', label: 'Champignons de Paris', model: 'mushroom_design' },
      { id: 'olive', label: 'Olives noires', model: 'olive' },
    ] },
  { id: 'quattro', name: 'Quattro Formaggi', price: 14.5, base: 'bianco', tags: ['Végétarienne'],
    note: 'Quatre fromages, un filet de miel.',
    colors: { stage: '#E8AE34', panel: '#FCEFCB', ink: '#372404', accent: '#8F4F00' },
    ing: [
      { id: 'creme', label: 'Crème et mozzarella', model: null },
      { id: 'gorgonzola', label: 'Gorgonzola', model: 'gorgonzola' },
      { id: 'chevre', label: 'Chèvre', model: 'goat_cheese' },
      { id: 'parmesan', label: 'Parmesan 24 mois', model: 'parmesan' },
      { id: 'miel', label: 'Miel de châtaignier', model: null },
    ] },
  { id: 'diavola', name: 'Diavola', price: 14, base: 'rosso', tags: ['Pimentée'],
    note: 'Elle mord avant vous.',
    colors: { stage: '#2A0E0A', panel: '#F25A24', ink: '#220803', accent: '#220803' },
    ing: [
      { id: 'tomate', label: 'Tomate San Marzano', model: null },
      { id: 'mozzarella', label: 'Mozzarella', model: null },
      { id: 'spianata', label: 'Spianata piquante', model: 'salami' },
      { id: 'olive', label: 'Olives noires', model: 'olive' },
      { id: 'piment', label: 'Piment rouge rôti', model: 'chili' },
      { id: 'basilic', label: 'Basilic frais', model: 'basil' },
    ] },
  { id: 'ortolana', name: 'Ortolana', price: 13, base: 'rosso', tags: ['Végétarienne'],
    note: 'Le potager passé au four.',
    colors: { stage: '#6C9A54', panel: '#E6F0D9', ink: '#162709', accent: '#3E6A25' },
    ing: [
      { id: 'tomate', label: 'Tomate San Marzano', model: null },
      { id: 'mozzarella', label: 'Mozzarella', model: null },
      { id: 'courgette', label: 'Courgettes grillées', model: 'zucchini' },
      { id: 'aubergine', label: 'Aubergines grillées', model: 'eggplant' },
      { id: 'poivron', label: 'Poivrons rôtis', model: 'pepper' },
      { id: 'cerise', label: 'Tomates cerises', model: 'cherry_tomato' },
    ] },
  { id: 'tartufo', pose: 'tartufo_design', name: 'Tartufo', price: 18, base: 'bianco', tags: ['Végétarienne'],
    note: 'Le sous-bois après la pluie.',
    colors: { stage: '#54443A', panel: '#DFD3C6', ink: '#211711', accent: '#6B4423' },
    ing: [
      { id: 'creme', label: 'Crème de truffe', model: null },
      { id: 'champignon', label: 'Champignons de Paris', model: 'mushroom_design' },
      { id: 'truffe', label: 'Truffe noire râpée', model: 'truffle' },
      { id: 'parmesan', label: 'Parmesan 24 mois', model: 'parmesan' },
    ] },
  { id: 'parma', name: 'Parma', price: 16, base: 'margherita', tags: [],
    note: 'Tout le frais arrive après le feu.',
    colors: { stage: '#1D6A61', panel: '#D7ECE6', ink: '#06302B', accent: '#125A51' },
    ing: [
      { id: 'tomate', label: 'Tomate San Marzano', model: null },
      { id: 'mozzarella', label: 'Mozzarella', model: null },
      { id: 'prosciutto', label: 'Jambon de Parme', model: 'prosciutto' },
      { id: 'cerise', label: 'Tomates cerises', model: 'cherry_tomato' },
      { id: 'parmesan', label: 'Copeaux de parmesan', model: 'parmesan' },
      { id: 'roquette', label: 'Roquette', model: 'arugula' },
    ] },
];

export const pizzaById = (id) => PIZZAS.find((p) => p.id === id);
