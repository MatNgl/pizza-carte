// La pizza à la carte, en une clé : « regina » telle quelle, « regina:-olive+basilic » sans olives et avec du basilic. Le panier compte par clé.
import { AUTRES, CARTE } from './carte.js';
import { EMPORTER, MAX_PLUS } from '../../src/commun/prix.js';

export { MAX_PLUS };
const TOUT = [...CARTE, ...AUTRES];
/** Une clé lue ; null si elle parle d'une pizza ou d'un ingrédient qui n'existe plus. */
export function lire(cle) {
  const [id, reste = ''] = cle.split(':'), r = TOUT.find((x) => x.id === id); if (!r) return null;
  const mots = reste.match(/[-+][a-z]+/g) ?? [], sans = r.retirables.filter((i) => mots.includes(`-${i.id}`)), plus = r.supplements.filter((i) => mots.includes(`+${i.id}`));
  return mots.join('') === reste && sans.length + plus.length === mots.length && plus.length <= MAX_PLUS ? { r, sans, plus } : null;
}
/** Toujours dans l'ordre de la carte : le même choix donne la même clé, quel que soit l'ordre des touchers. */
export const ecrire = (r, { sans, plus }) => {
  const s = r.retirables.filter((i) => sans.has(i.id)).map((i) => `-${i.id}`).join('') + r.supplements.filter((i) => plus.has(i.id)).map((i) => `+${i.id}`).join(''); return s ? `${r.id}:${s}` : r.id;
};
/** À emporter, chaque pizza coûte un peu moins. */
export const prixDe = (cle, mode) => { const { r, plus } = lire(cle); return r.prix - (mode === 'emporter' && !r.image ? EMPORTER.remise : 0) + plus.reduce((a, i) => a + i.prix, 0); };
/** Ce qui part et ce qui arrive : − olives noires, + basilic. */
export const changements = (cle) => { const { sans, plus } = lire(cle); return [...sans.map((i) => `\u2212 ${i.nom}`), ...plus.map((i) => `+ ${i.nom}`)]; };
/** Le même, à lire à voix haute. */
export const enToutes = (cle) => { const { r, sans, plus } = lire(cle); return [r.nom, ...sans.map((i) => `sans ${i.nom}`), ...plus.map((i) => `avec ${i.nom}`)].join(', '); };
/** Les clés dans l'ordre de la carte, chaque pizza telle quelle d'abord. */
export const ranger = (cles) => cles.sort((a, b) => TOUT.indexOf(lire(a).r) - TOUT.indexOf(lire(b).r) || a.length - b.length || (a < b ? -1 : 1));
/** Entre la clé et la ligne du panier commun (src/commun/panier.js). */
export const enLigne = (cle, qty, photo) => { const { r, sans, plus } = lire(cle); return { id: r.id, without: sans.map((i) => i.id), plus: plus.map((i) => i.id), qty, ...(photo && { photo }) }; };
export const enCle = (l) => { const r = TOUT.find((x) => x.id === l.id); return r ? ecrire(r, { sans: new Set(l.without), plus: new Set((l.plus ?? []).slice(0, MAX_PLUS)) }) : null; };
