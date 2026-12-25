// Le panier gardé sur l’appareil, commun aux onze styles : { service, lines: [{ id, without, plus, qty, photo? }] }.
// Chaque collection l’affiche à sa façon ; ici, on ne fait que le lire, l’écrire et prévenir quand une autre page l’a changé.
const CLE = 'pizza-carte.panier';
const lu = (cle) => { try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; } };

/** ancien : clé d’un panier d’avant la mise en commun, repris si le panier commun n’existe pas encore */
export function lirePanier(ancien) {
  const p = lu(CLE) ?? (ancien ? lu(ancien) : null);
  return { service: p?.service, lines: Array.isArray(p?.lines) ? p.lines.filter((l) => l && typeof l.id === 'string' && l.qty > 0) : [] };
}
export function garderPanier(p) {
  try { localStorage.setItem(CLE, JSON.stringify(p)); }
  catch { try { localStorage.setItem(CLE, JSON.stringify(p, (k, v) => (k === 'photo' ? undefined : v))); } catch { /* navigation privée */ } } // plus de place : le panier sans ses photos
}
/** relire est appelé quand le panier a pu changer ailleurs : un autre onglet, ou une page retrouvée par « retour » */
export function suivrePanier(relire) {
  addEventListener('storage', (e) => { if (e.key === CLE) relire(); });
  addEventListener('pageshow', (e) => { if (e.persisted) relire(); });
}
