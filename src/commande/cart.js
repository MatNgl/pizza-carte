// Le panier : des lignes (produit, ingrédients retirés, suppléments, quantité) et un service. Gardé sur l’appareil, le même dans tous les styles (src/commun/panier.js).
import { garderPanier, lirePanier, suivrePanier } from '../commun/panier.js';
import { fraisDe, MAX } from '../commun/prix.js';
import { itemById } from '../data/carte.js';
import { priceOf } from '../ui/format.js';
import { extraPrice, extras, MAX_PLUS, removable } from './choix.js';

export function createCart(shop) {
  const read = () => { // un produit ou un ingrédient qui n’existe plus est oublié
    const { service, lines } = lirePanier(`pizza-carte.panier.${shop}`);
    return { service, lines: lines.filter((l) => itemById(l.id)).map((l) => { const p = itemById(l.id), keep = (list, ids) => list.map((i) => i.id).filter((i) => ids?.includes(i));
      return { id: l.id, qty: Math.min(MAX, Math.round(l.qty)), without: keep(removable(p), l.without), plus: keep(extras(p), l.plus).slice(0, MAX_PLUS), ...(typeof l.photo === 'string' && l.photo.startsWith('data:image/') && { photo: l.photo }) }; }) };
  };
  let state = read();
  const heard = new Set(), tell = () => heard.forEach((fn) => fn());
  suivrePanier(() => { state = read(); tell(); });
  const keyOf = (l) => [l.id, ...[...l.without].sort()].join('-') + [...(l.plus ?? [])].sort().map((i) => `+${i}`).join('');
  const changed = () => { garderPanier(state); tell(); };
  const find = (key) => state.lines.find((l) => keyOf(l) === key);
  return {
    keyOf, find,
    onChange(fn) { heard.add(fn); },
    get lines() { return state.lines; },
    get service() { return state.service === 'emporter' ? 'emporter' : 'livraison'; }, // « sur place » n’existe que dans La roue,
    set service(v) { state.service = v; changed(); },
    unit(id, plus = []) { return priceOf(itemById(id), this.service === 'emporter' ? 'box' : 'table') + extraPrice(itemById(id), plus); },
    get count() { return state.lines.reduce((n, l) => n + l.qty, 0); },
    get subtotal() { return state.lines.reduce((n, l) => n + l.qty * this.unit(l.id, l.plus), 0); },
    get fee() { return fraisDe(this.service, this.subtotal); },
    get total() { return this.subtotal + this.fee; },
    /** made : { without, plus, photo }, la pizza telle qu’on l’a composée */
    add(id, qty = 1, made = {}) {
      const line = { id, without: [], plus: [], ...made, qty }, old = find(keyOf(line));
      if (old) { old.qty = Math.min(MAX, old.qty + qty); old.photo ??= made.photo; } else state.lines.push(line);
      changed();
    },
    setQty(key, qty) {
      const l = find(key); if (!l) return;
      l.qty = Math.min(MAX, qty); if (l.qty < 1) state.lines = state.lines.filter((x) => x !== l);
      changed();
    },
    /** une ligne modifiée garde sa place, ou rejoint sa jumelle */
    replace(key, qty, made = {}) {
      const l = find(key); if (!l) return;
      const next = { id: l.id, without: [], plus: [], photo: undefined, ...made, qty }, twin = find(keyOf(next));
      if (twin && twin !== l) { twin.qty = Math.min(MAX, twin.qty + qty); state.lines = state.lines.filter((x) => x !== l); } else Object.assign(l, next);
      changed();
    },
    clear() { state.lines = []; changed(); },
  };
}
