// Le panier : des lignes (produit, ingrédients retirés, suppléments, quantité) et un service. Gardé sur l’appareil, un par restaurant.
import { itemById } from '../data/carte.js';
import { priceOf } from '../ui/format.js';
import { extraPrice, extras, MAX_PLUS, removable } from './choix.js';

export const DELIVERY = { fee: 2.5, free: 30, time: [30, 40] };
export const PICKUP = { time: [15, 20] };
export const MAX = 12;

export function createCart(shop) {
  const KEY = `pizza-carte.panier.${shop}`;
  let state = { service: 'livraison', lines: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    const lines = (saved?.lines ?? []).filter((l) => itemById(l.id) && l.qty > 0)
      .map((l) => ({ id: l.id, qty: Math.min(MAX, Math.round(l.qty)), without: removable(itemById(l.id)).map((i) => i.id).filter((i) => l.without?.includes(i)), plus: extras(itemById(l.id)).map((i) => i.id).filter((i) => l.plus?.includes(i)).slice(0, MAX_PLUS), ...(typeof l.photo === 'string' && l.photo.startsWith('data:image/') && { photo: l.photo }) }));
    state = { service: saved?.service === 'emporter' ? 'emporter' : 'livraison', lines };
  } catch { /* stockage indisponible ou illisible : panier neuf */ }
  const heard = new Set();
  const keyOf = (l) => [l.id, ...[...l.without].sort()].join('-') + [...(l.plus ?? [])].sort().map((i) => `+${i}`).join('');
  const changed = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch { try { localStorage.setItem(KEY, JSON.stringify(state, (k, v) => (k === 'photo' ? undefined : v))); } catch { /* navigation privée */ } } // plus de place : le panier sans ses photos
    heard.forEach((fn) => fn());
  };
  const find = (key) => state.lines.find((l) => keyOf(l) === key);
  return {
    keyOf, find,
    onChange(fn) { heard.add(fn); },
    get lines() { return state.lines; },
    get service() { return state.service; },
    set service(v) { state.service = v; changed(); },
    unit(id, plus = []) { return priceOf(itemById(id), state.service === 'emporter' ? 'box' : 'table') + extraPrice(itemById(id), plus); },
    get count() { return state.lines.reduce((n, l) => n + l.qty, 0); },
    get subtotal() { return state.lines.reduce((n, l) => n + l.qty * this.unit(l.id, l.plus), 0); },
    get fee() { return state.service === 'livraison' && state.lines.length && this.subtotal < DELIVERY.free ? DELIVERY.fee : 0; },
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
