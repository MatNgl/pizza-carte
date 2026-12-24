// Le panier : des lignes (pizza, ingrédients retirés, quantité) et un service. Gardé sur l’appareil, un par restaurant.
import { pizzaById } from '../data/pizzas.js';
import { priceOf } from '../ui/format.js';

export const DELIVERY = { fee: 2.5, free: 30, time: [30, 40] };
export const PICKUP = { time: [15, 20] };
export const MAX = 12;

/** ce qui se retire vraiment : posé sur la pizza, et pas fondu avec la base */
export const removable = (pizza) => pizza.ing.filter((i) => i.model && i.id !== 'fiordilatte');

export function createCart(shop) {
  const KEY = `pizza-carte.panier.${shop}`;
  let state = { service: 'livraison', lines: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    const lines = (saved?.lines ?? []).filter((l) => pizzaById(l.id) && l.qty > 0)
      .map((l) => ({ id: l.id, qty: Math.min(MAX, Math.round(l.qty)), without: removable(pizzaById(l.id)).map((i) => i.id).filter((i) => l.without?.includes(i)) }));
    state = { service: saved?.service === 'emporter' ? 'emporter' : 'livraison', lines };
  } catch { /* stockage indisponible ou illisible : panier neuf */ }
  const heard = new Set();
  const keyOf = (l) => [l.id, ...[...l.without].sort()].join('-');
  const changed = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* navigation privée */ }
    heard.forEach((fn) => fn());
  };
  const find = (key) => state.lines.find((l) => keyOf(l) === key);
  return {
    keyOf, find,
    onChange(fn) { heard.add(fn); },
    get lines() { return state.lines; },
    get service() { return state.service; },
    set service(v) { state.service = v; changed(); },
    unit(id) { return priceOf(pizzaById(id), state.service === 'emporter' ? 'box' : 'table'); },
    get count() { return state.lines.reduce((n, l) => n + l.qty, 0); },
    get subtotal() { return state.lines.reduce((n, l) => n + l.qty * this.unit(l.id), 0); },
    get fee() { return state.service === 'livraison' && state.lines.length && this.subtotal < DELIVERY.free ? DELIVERY.fee : 0; },
    get total() { return this.subtotal + this.fee; },
    add(id, without = [], qty = 1) {
      const line = { id, without: [...without], qty }, old = find(keyOf(line));
      if (old) old.qty = Math.min(MAX, old.qty + qty); else state.lines.push(line);
      changed();
    },
    setQty(key, qty) {
      const l = find(key); if (!l) return;
      l.qty = Math.min(MAX, qty); if (l.qty < 1) state.lines = state.lines.filter((x) => x !== l);
      changed();
    },
    /** une ligne modifiée garde sa place, ou rejoint sa jumelle */
    replace(key, without, qty) {
      const l = find(key); if (!l) return;
      const next = { id: l.id, without: [...without], qty }, twin = find(keyOf(next));
      if (twin && twin !== l) { twin.qty = Math.min(MAX, twin.qty + qty); state.lines = state.lines.filter((x) => x !== l); } else Object.assign(l, next);
      changed();
    },
    clear() { state.lines = []; changed(); },
  };
}
