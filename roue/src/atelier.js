// « Personnaliser » : dans la fiche d'une pizza, les détails laissent la place à ses ingrédients. On touche, la pizza change.
import { MAX_PLUS, ecrire, prixDe } from './choix.js';
import { prixEcrit } from './texte.js';

const trait = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, OUI = trait('<path d="m5 12.5 4.5 4.5L19 7.5"/>'), PLUS = trait('<path d="M6 12h12M12 6v12"/>');
const majuscule = (t) => t[0].toUpperCase() + t.slice(1);

/** detail : la vue d'une pizza. changer(choix) : la 3D suit. ouvrirFermer(ouvert) : la fiche a changé de taille. */
export function creerAtelier({ detail, changer, ouvrirFermer }) {
  const zone = detail.querySelector('.carte-libre'), bouton = detail.querySelector('#composer'), prix = detail.querySelector('.cout'), autres = [detail.querySelector('dl'), detail.querySelector('.avec')];
  let r = null, ouvert = false, ajoutee = false, actif = false, choix = { sans: new Set(), plus: new Set() }; prix.setAttribute('aria-live', 'polite');
  const cle = () => ecrire(r, choix);
  const puce = (i, plus) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'puce'; b.dataset.ing = i.id;
    b.innerHTML = `${PLUS}${OUI}<span></span>${plus ? '<small></small>' : ''}`; /* même largeur dans les deux états : rien ne saute sous le doigt */ b.querySelector('span').textContent = majuscule(i.nom); if (plus) b.querySelector('small').textContent = prixEcrit(i.prix);
    b.onclick = () => { const e = plus ? choix.plus : choix.sans; if (e.has(i.id)) e.delete(i.id); else e.add(i.id); peindre(); changer(choix); }; return b;
  };
  function peindre() {
    for (const b of zone.querySelectorAll('.puce')) {
      const { ing } = b.dataset, plus = !!b.querySelector('small'), la = plus ? choix.plus.has(ing) : !choix.sans.has(ing); b.setAttribute('aria-pressed', la); b.classList.toggle('retiree', !plus && !la);
      b.disabled = plus && !la && choix.plus.size >= MAX_PLUS;
    }
    prix.textContent = prixEcrit(prixDe(cle()));
  }
  const groupe = (titre, liste, plus) => { const s = document.createElement('fieldset'), l = document.createElement('legend'), d = document.createElement('div'); l.textContent = titre; d.className = 'puces'; d.append(...liste.map((i) => puce(i, plus))); s.append(l, d); return s; };
  const nommer = () => { bouton.textContent = !ouvert ? 'Personnaliser' : ajoutee ? 'Terminer' : 'Annuler'; }; // déjà au panier : fermer n'enlève rien
  function montrer(oui) {
    ouvert = oui; zone.hidden = !oui; for (const e of autres) e.hidden = oui; detail.classList.toggle('compose', oui); bouton.hidden = !actif || !r?.supplements.length; nommer(); bouton.setAttribute('aria-expanded', oui);
  }
  /** Revient à la pizza de la carte. */
  const vider = () => { choix = { sans: new Set(), plus: new Set() }; if (r) peindre(); };
  const fermer = () => { if (!ouvert) return false; vider(); montrer(false); changer(choix); ouvrirFermer(false); return true; };
  bouton.onclick = () => { if (ouvert) return fermer(); montrer(true); peindre(); ouvrirFermer(true); };
  return {
    cle, fermer, compte(n) { ajoutee = n > 0; nommer(); }, get ouvert() { return ouvert; }, get choix() { return choix; },
    /** Une pizza s'ouvre : tout repart de la carte. */
    recevoir(recette) { r = recette; vider(); zone.replaceChildren(...(r.supplements.length ? [groupe('Dans votre pizza', r.retirables, false), groupe(`Ajouter, ${MAX_PLUS} au maximum`, r.supplements, true)] : [])); peindre(); montrer(false); },
    /** Le bouton n'existe qu'en mode commande. */
    activer(oui) { actif = oui; if (!oui) fermer(); if (r) montrer(ouvert); },
  };
}
