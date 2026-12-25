// La carte complète : des familles, et dans chacune des produits. Une pizza a une pâte et des garnitures ;
// un plat a un seul modèle, `dish` = nom du GLB dans public/models/plats. Les recettes viennent de la banque (voir pizzas.js). Une famille vide ne s’affiche pas, et une
// carte d’une seule famille n’a ni écran de familles ni bouton pour en changer : c’est alors une pizzeria.
//   big : lignes des lettres géantes { wide, narrow } ; cold, dans la recette : pas de vapeur ; through : couleur de la lumière qui traverse une boisson ;
//   face : montrée de face partout (public/img/face, faites par scripts/decors.sh), car vue de dessus on ne la reconnaît pas
import { PIZZAS, produit } from './pizzas.js';
import { servi } from '../commun/resto.js';

export const FAMILIES = [
  { id: 'antipasti', name: 'Antipasti', one: 'entrée', many: 'entrées', hero: 'burrata', colors: { bg: '#1F5B45', ink: '#E6F2DC' },
    items: [
      produit('burrata', {
        big: { wide: ['BURR', 'ATA'], narrow: ['BUR', 'RA', 'TA'] },
        colors: { stage: '#1F5B45', panel: '#E2EFDD', ink: '#0F2A20', accent: '#1F5B45' } }),
      produit('tagliere', {
        big: { wide: ['TAGL', 'IERE'], narrow: ['TA', 'GLIE', 'RE'] },
        colors: { stage: '#DDC79C', panel: '#F9F0DD', ink: '#2E1A10', accent: '#8A2F1E' } }),
      produit('bruschette', {
        big: { wide: ['BRUS', 'CHETTE'], narrow: ['BRU', 'SCHE', 'TTE'] },
        colors: { stage: '#B9C98F', panel: '#F1F5DF', ink: '#20300F', accent: '#9A2C14' } }),
    ] },
  { id: 'pasta', name: 'Pasta', one: 'plat de pâtes', many: 'plats de pâtes', hero: 'spaghetti', colors: { bg: '#F0B63A', ink: '#3B1D05' },
    items: [
      produit('spaghetti', {
        big: { wide: ['SPA', 'GHETTI'], narrow: ['SPA', 'GHE', 'TTI'] },
        colors: { stage: '#F0B63A', panel: '#FFF1CF', ink: '#3B1D05', accent: '#8F3B00' } }),
      produit('lasagne', {
        big: { wide: ['LASA', 'GNE'], narrow: ['LA', 'SA', 'GNE'] },
        colors: { stage: '#2E6B54', panel: '#DDEEDF', ink: '#0F2A20', accent: '#1F5B45' } }),
    ] },
  { id: 'pizze', name: 'Pizze', one: 'pizza', many: 'pizzas', hero: 'margherita', colors: { bg: '#B8321F', ink: '#F9E6CC' }, items: PIZZAS },
  { id: 'dolci', name: 'Dolci', one: 'dessert', many: 'desserts', hero: 'tiramisu', colors: { bg: '#E9B7B0', ink: '#3A1714' },
    items: [
      produit('tiramisu', {
        big: { wide: ['TIRA', 'MISÙ'], narrow: ['TI', 'RA', 'MISÙ'] },
        colors: { stage: '#E9B7B0', panel: '#FCEBE6', ink: '#3A1714', accent: '#8A3A33' } }),
      produit('panna_cotta', {
        big: { wide: ['PANNA', 'COTTA'], narrow: ['PAN', 'NA', 'COTTA'] },
        colors: { stage: '#7E1F3A', panel: '#FBE3E6', ink: '#3A0A18', accent: '#8E2342' } }),
    ] },
  { id: 'bevande', name: 'Bevande', one: 'boisson', many: 'boissons', hero: 'spritz', colors: { bg: '#1E5872', ink: '#E4F1F5' },
    items: [
      produit('spritz', { face: true, through: '#FF7A1C',
        big: { wide: ['SPR', 'ITZ'], narrow: ['SPR', 'ITZ'] },
        colors: { stage: '#1E5872', panel: '#E2F0F4', ink: '#0B2733', accent: '#1E5872' } }),
      produit('coca_cola', { face: true, through: '#7A2E12',
        big: { wide: ['COCA', 'COLA'], narrow: ['COCA', 'COLA'] },
        colors: { stage: '#EADBC6', panel: '#FBF4EA', ink: '#2B0A08', accent: '#C4141B' } }),
    ] },
].map((f) => { const items = f.items.filter((p) => servi(p.id)); return { ...f, items, hero: items.some((p) => p.id === f.hero) ? f.hero : items[0]?.id }; }).filter((f) => f.items.length); // en démo, le restaurant choisit ses plats

export const ITEMS = FAMILIES.flatMap((f) => f.items);
export const itemById = (id) => ITEMS.find((p) => p.id === id);
export const familyOf = (item) => FAMILIES.find((f) => f.items.includes(item));
/** le produit sur lequel un style s’ouvre : la Margherita, ou ce qui reste de plus proche si le restaurant ne la sert pas */
export const PREMIER = itemById('margherita') ?? FAMILIES.find((f) => f.id === 'pizze')?.items[0] ?? ITEMS[0];
