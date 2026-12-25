// Le mode commande, commun à la roue et au catalogue. Un interrupteur l'allume : la carte devient un menu où l'on commande, sur place, à emporter
// ou en livraison. Éteint, il ne reste que la carte. Rien ne quitte l'appareil : c'est un prototype.
import './boutique.css';
import { CARTE } from './carte.js';
import { prixEcrit } from './texte.js';
import { changements, enCle, enLigne, enToutes, lire, prixDe, ranger } from './choix.js';
import { garderPanier, lirePanier, suivrePanier } from '../../src/commun/panier.js';
import { EMPORTER, fraisDe, MAX } from '../../src/commun/prix.js';

export const RANGEE = { large: 58, haute: 74 }; // hauteur prise au bas de la fiche, en px ; sur téléphone, le repère passe au-dessus des boutons
const DELAI = 30 * 60000, CLE = 'pizza-carte/roue';
const IMG = `${import.meta.env.BASE_URL}img/`;
const trait = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PICTO = {
  sac: trait('<path d="M5 8.5h14l-1 12H6zM8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5"/>'), moins: trait('<path d="M6 12h12"/>'), plus: trait('<path d="M6 12h12M12 6v12"/>'), fleche: trait('<path d="M20 12H4.5M11 5l-7 7 7 7"/>'), croix: trait('<path d="m6 6 12 12M18 6 6 18"/>'),
  place: trait('<path d="M3 11.5h18M6.5 11.5 5 20M17.5 11.5 19 20M7 11.5a5 3.6 0 0 1 10 0M12 7.9V6.4"/>'),
  emporter: trait('<path d="M3 9.5h18V19H3zM3 9.5 5.6 5h12.8L21 9.5M9.5 14.2h5"/>'),
  livraison: trait('<path d="M8.6 17.5h6l2.3-9.7h-3.1M3.7 17c-.4-3.4 1.6-5.4 4.6-5.4h7.6M2.6 6h6.2v5.4H4M16.9 7.8l2 7.2"/><circle cx="6.2" cy="17.6" r="2.4"/><circle cx="18.4" cy="17.6" r="2.4"/>'),
};
// Les trois façons de commander : ce qu'on demande, ce qu'on annonce, et les étapes jusqu'à la table ou la porte. s : « s » au pluriel.
const MODES = {
  place: { nom: 'Sur place', champs: ['table'], prevue: (s) => `Servie${s} vers `, annonce: (s, quoi) => `${quoi}${s} servie${s} vers`, qui: (c) => `À la table ${c.table}`, etapes: (s) => [`Reçue${s}`, 'Au four', `Servie${s}`] },
  emporter: { nom: 'À emporter', champs: ['nom'], prevue: (s) => `Prête${s} à `, annonce: (s, quoi) => `${quoi}${s} à venir chercher à`, qui: (c) => `Au nom de ${c.nom}`, etapes: (s) => [`Reçue${s}`, 'Au four', `Prête${s}`] },
  livraison: { nom: 'Livraison', champs: ['nom', 'adresse'], prevue: () => 'Livraison prévue à ', annonce: () => 'Livraison prévue à', qui: (c) => `Pour ${c.nom}, ${c.adresse}`, etapes: (s) => [`Reçue${s}`, 'Au four', 'En route', `Livrée${s}`] },
};
const CHAMPS = {
  table: { texte: 'Numéro de table', manque: 'Indiquez votre numéro de table.', plus: { inputmode: 'numeric', autocomplete: 'off', maxlength: 3, enterkeyhint: 'done' }, propre: (v) => v.replace(/\D/g, '').replace(/^0+/, '') },
  nom: { texte: 'Votre nom', manque: 'Indiquez votre nom pour la commande.', plus: { autocomplete: 'name', maxlength: 60, enterkeyhint: 'done' }, propre: (v) => v },
  adresse: { texte: 'Adresse de livraison', manque: 'Indiquez l\u2019adresse de livraison.', plus: { autocomplete: 'street-address', maxlength: 160, enterkeyhint: 'done' }, propre: (v) => v },
};
const heure = (t) => { const d = new Date(t); return `${d.getHours()}\u00A0h\u00A0${String(d.getMinutes()).padStart(2, '0')}`; };
/** Petit fabricant d'éléments : el('p.classe', { attributs }, enfants…). */
function el(quoi, attributs = {}, ...enfants) {
  const [nom, ...classes] = quoi.split('.'); const e = document.createElement(nom); if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(attributs)) if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e[k] = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  e.append(...enfants.filter((x) => x != null)); return e;
}

/** hote : ce qui porte l'interrupteur, le sac et le comptoir. changer(actif) : la page s'adapte au mode. derriere() : ce qui se fige, en plus, quand le comptoir est ouvert. */
export function creerPanier({ hote, reduit, changer, derriere = () => [] }) {
  const vide = () => ({ actif: false, lignes: {}, mode: 'place', table: '', nom: '', adresse: '', commande: null, photos: {} });
  let etat = vide();
  // Le panier et le mode sont communs à tous les styles (src/commun/panier.js) ; l'interrupteur, les coordonnées et la commande passée restent ici, sous CLE.
  const relire = () => { const { service, lines } = lirePanier(); etat.mode = MODES[service] ? service : 'place'; etat.lignes = {};
    for (const l of lines) { const cle = enCle(l); if (!cle) continue; etat.lignes[cle] = Math.min(MAX, (etat.lignes[cle] ?? 0) + Math.floor(l.qty)); if (/^data:image\/(webp|png);/.test(l.photo)) etat.photos[cle] ??= l.photo; } };
  try { // un panier abîmé ou d'une ancienne version ne doit rien casser
    const lu = JSON.parse(localStorage.getItem(CLE)) ?? {}; const propres = (l) => Object.fromEntries(Object.entries(l ?? {}).filter(([cle, n]) => n > 0 && lire(cle)).map(([cle, n]) => [cle, Math.min(MAX, Math.floor(n))]));
    etat = { ...vide(), actif: lu.actif === true, table: String(lu.table ?? ''), nom: String(lu.nom ?? ''), adresse: String(lu.adresse ?? ''), photos: Object.fromEntries(Object.entries(lu.photos ?? {}).filter(([, v]) => /^data:image\/(webp|png);/.test(v))) };
    const c = lu.commande; if (MODES[c?.mode] && c.prete > Date.now() - 2 * 3600e3 && Object.keys(propres(c.lignes)).length) etat.commande = { ...c, lignes: propres(c.lignes) };
  } catch { /* on repart d'un panier vide */ }
  relire();
  const garder = () => { for (const cle of Object.keys(etat.photos)) if (!etat.lignes[cle] && !etat.commande?.lignes[cle]) delete etat.photos[cle];
    garderPanier({ service: etat.mode, lines: Object.entries(etat.lignes).map(([cle, n]) => enLigne(cle, n, etat.photos[cle])) });
    const { actif, table, nom, adresse, commande } = etat, photos = Object.fromEntries(Object.entries(etat.photos).filter(([cle]) => commande?.lignes[cle])); try { localStorage.setItem(CLE, JSON.stringify({ actif, table, nom, adresse, commande, photos })); } catch { /* navigation privée */ } };
  const compte = (l = etat.lignes) => Object.values(l).reduce((a, n) => a + n, 0);
  const sousTotal = (l, mode) => Object.entries(l).reduce((a, [cle, n]) => a + prixDe(cle, mode) * n, 0);
  const imageDe = (cle) => etat.photos[cle] ?? lire(cle).r.image ?? `${IMG}ronde-${lire(cle).r.id}.webp`; // la vraie photo d'une pizza composée
  const melange = (l) => Object.keys(l).some((cle) => lire(cle).r.image); // autre chose que des pizzas : on parle alors de la commande
  const pluriel = (l) => (compte(l) > 1 && !melange(l) ? 's' : '');

  const page = el('section.defile'), comptoir = el('aside', { id: 'comptoir', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'titre-comptoir', hidden: true }, el('div.voile', { onclick: () => fermer() }), page);
  const sac = el('button.sac', { type: 'button', hidden: true, onclick: () => ouvrir() });
  const regler = (oui) => { if (oui === etat.actif) return; etat.actif = oui; garder(); peindreRangees(); peindreSac(); changer(oui); };
  const bascule = el('button.bascule', { type: 'button', role: 'switch', 'aria-label': 'Commander', title: 'Commander', onclick: () => regler(!etat.actif) }, el('span', {}, 'Commander'), el('i', { html: PICTO.sac }));
  hote.append(el('div.coin', {}, el('a.retour', { href: '#', 'aria-label': 'Revenir à l\u2019accueil', title: 'Accueil', html: PICTO.fleche }), el('div', {}, bascule, sac)), comptoir); // la flèche mène à l'accueil depuis chaque style
  const branches = new Map(); // rangée -> { recette, depart } : les endroits où l'on ajoute
  let vue = null, minuterie = 0, retour = null, figes = [];

  const compter = (cle, d) => { const n = Math.min(MAX, Math.max(0, (etat.lignes[cle] ?? 0) + d)); if (n) etat.lignes[cle] = n; else delete etat.lignes[cle]; garder(); peindreRangees(); peindreSac(); };
  const compteur = (cle, faire) => { const n = etat.lignes[cle] ?? 0, nom = enToutes(cle);
    return el('div.compteur', { role: 'group', 'aria-label': `Quantité de ${nom}` }, el('button', { type: 'button', 'data-sens': -1, 'aria-label': `Retirer une ${nom}`, html: PICTO.moins, onclick: () => faire(-1) }), el('b', { 'aria-live': 'polite' }, String(n)), el('button', { type: 'button', 'data-sens': 1, 'aria-label': `Ajouter une ${nom}`, html: PICTO.plus, disabled: n >= MAX, onclick: () => faire(1) })); };

  /* ---------- là où l'on ajoute : « Ajouter », puis la quantité ---------- */
  const peindreRangees = () => { for (const e of branches.keys()) if (e.isConnected) peindreRangee(e); else branches.delete(e); };
  function peindreRangee(rangee) {
    rangee.hidden = !etat.actif; if (!etat.actif) { rangee.replaceChildren(); return; }
    const { recette: r, depart, composee } = branches.get(rangee), cle = composee?.cle() ?? r.id, n = etat.lignes[cle]; composee?.compte(n ?? 0); const sens = rangee.contains(document.activeElement) ? document.activeElement.dataset.sens ?? 1 : null;
    const faire = (d) => { if (d > 0 && cle !== r.id && !etat.photos[cle]) { const v = composee.photo(); if (v) etat.photos[cle] = v; } const im = imageDe(cle); compter(cle, d); if (d > 0) lancer(im, depart()); };
    rangee.replaceChildren(n ? compteur(cle, faire) : el('button.bouton', { type: 'button', 'data-sens': 1, 'aria-label': `Ajouter une ${enToutes(cle)}`, onclick: () => faire(1) }, 'Ajouter'));
    if (sens !== null) (rangee.querySelector(`[data-sens="${sens}"]:not(:disabled)`) ?? rangee.querySelector('button')).focus({ preventScroll: true });
  }
  /** La pizza ajoutée roule jusqu'au sac. */
  function lancer(src, c) {
    if (reduit || !c || !sac.animate) return; const s = sac.getBoundingClientRect(); const x = s.left + s.width / 2, y = s.top + s.height / 2, t = Math.min(150, c.r * 1.6), dx = x - c.x, dy = y - c.y;
    const im = el('img.volante', { src, alt: '' }); im.style.cssText = `width:${t}px;height:${t}px;left:${c.x - t / 2}px;top:${c.y - t / 2}px`; hote.append(im);
    const etapes = Array.from({ length: 13 }, (_, i) => { const k = i / 12; return { transform: `translate(${dx * k}px, ${dy * k - Math.sin(Math.PI * k) * 40}px) rotate(${Math.sign(dx || 1) * k * 300}deg) scale(${1 - 0.82 * k})`, opacity: k > 0.9 ? (1 - k) * 10 : 1 }; });
    im.animate(etapes, { duration: 560, easing: 'cubic-bezier(.45, .05, .7, .7)' }).finished.catch(() => {}).then(() => { im.remove(); sac.animate([{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], { duration: 260, easing: 'ease-out' }); });
  }
  function peindreSac() {
    const n = compte(), c = etat.commande; bascule.setAttribute('aria-checked', etat.actif); sac.hidden = !etat.actif || (!n && !c); sac.classList.toggle('prise', !n && !!c);
    sac.innerHTML = PICTO.sac; sac.append(el('b', {}, n ? String(n) : c ? heure(c.prete) : '')); sac.setAttribute('aria-label', n ? `Voir le panier, ${n} ${melange(etat.lignes) ? 'article' : 'pizza'}${n > 1 ? 's' : ''}` : c ? `Voir la commande, prévue à ${heure(c.prete)}` : 'Panier');
  }

  /* ---------- le comptoir : panier, puis confirmation ---------- */
  const entete = (titre) => el('header', {}, el('h2.titre', { id: 'titre-comptoir', tabindex: -1 }, titre), el('button.fermer', { type: 'button', 'aria-label': 'Fermer', html: PICTO.croix, onclick: fermer }));
  const lignes = (l, vivantes, mode) => el('ul.lignes', {}, ...ranger(Object.keys(l)).map((cle) => { const c = changements(cle); return el('li', { 'data-id': cle }, el('img', { src: imageDe(cle), alt: '' }), el('div', {}, el('h3.titre', {}, lire(cle).r.nom), c.length ? el('ul.modifs', { 'aria-label': 'Modifications' }, ...c.map((t) => el('li', {}, t))) : null, vivantes ? compteur(cle, (d) => { compter(cle, d); dessinerPanier([cle, d]); }) : el('p', {}, `${l[cle]}\u00A0×\u00A0${prixEcrit(prixDe(cle, mode))}`)), el('p.chiffre', {}, prixEcrit(prixDe(cle, mode) * l[cle]))); }));
  const somme = (l, mode) => { const st = sousTotal(l, mode), frais = fraisDe(mode, st); return [
    mode === 'livraison' ? el('p.frais', {}, el('span', {}, 'Livraison'), el('span', {}, frais ? prixEcrit(frais) : 'offerte')) : mode === 'emporter' ? el('p.frais', {}, el('span', {}, `${prixEcrit(EMPORTER.remise)} de moins par pizza à emporter`)) : null,
    el('p.total', {}, el('span', {}, 'Total'), el('span.chiffre', {}, prixEcrit(st + frais)))].filter(Boolean); };

  function dessinerPanier(garderSur = null) {
    vue = 'panier'; const haut = page.scrollTop; clearInterval(minuterie);
    if (!compte()) { page.replaceChildren(entete('Panier'), el('p.rien', {}, 'Votre panier est vide.'), el('button.bouton.large', { type: 'button', onclick: fermer }, 'Choisir une pizza')); if (garderSur) page.querySelector('.bouton').focus(); return; }
    const M = MODES[etat.mode];
    const champ = (cle) => { const { texte, plus, propre } = CHAMPS[cle], id = `champ-${cle}`;
      return el('div.champ', {}, el('label', { for: id }, texte), el('input', { id, name: cle, value: etat[cle], required: true, oninput: (e) => { const v = propre(e.target.value); if (v !== e.target.value) e.target.value = v; etat[cle] = v; e.target.removeAttribute('aria-invalid'); page.querySelector('.erreur').textContent = ''; garder(); }, ...plus })); };
    const choix = (v) => el('label', {}, el('input', { type: 'radio', name: 'mode', value: v, checked: etat.mode === v, onchange: () => { etat.mode = v; garder(); dessinerPanier(['mode', v]); } }), el('span', { html: PICTO[v] }, MODES[v].nom));
    const prevue = el('p.prevue'); const dater = () => prevue.replaceChildren(M.prevue(pluriel(etat.lignes)), el('b', {}, heure(Date.now() + DELAI))); dater(); minuterie = setInterval(dater, 10000);
    page.replaceChildren(entete('Panier'), lignes(etat.lignes, true, etat.mode), el('form', { onsubmit: valider, novalidate: true },
      el('fieldset.mode', {}, el('legend', {}, 'Comment ?'), ...Object.keys(MODES).map(choix)), ...M.champs.map(champ),
      el('p.erreur', { role: 'alert' }), ...somme(etat.lignes, etat.mode), prevue, el('button.bouton.large', { type: 'submit' }, 'Valider la commande')));
    page.scrollTop = haut;
    if (garderSur) { const [a, b] = garderSur; (a === 'mode' ? page.querySelector(`input[value=${b}]`) : page.querySelector(`li[data-id="${a}"] [data-sens="${b}"]:not(:disabled)`) ?? page.querySelector('.fermer')).focus({ preventScroll: true }); }
  }
  function valider(e) {
    e.preventDefault(); const f = e.target, erreur = f.querySelector('.erreur');
    for (const i of f.querySelectorAll('.champ input')) { const manque = !i.value.trim(); i.setAttribute('aria-invalid', manque); if (manque) { erreur.textContent = CHAMPS[i.name].manque; i.focus({ preventScroll: true }); i.scrollIntoView({ block: 'nearest' }); return; } }
    etat.commande = { lignes: etat.lignes, mode: etat.mode, table: etat.table, nom: etat.nom.trim(), adresse: etat.adresse.trim(), prete: Date.now() + DELAI }; etat.lignes = {}; garder(); peindreRangees(); peindreSac(); dessinerCommande(true);
  }
  function dessinerCommande(arrivee = false) {
    vue = 'commande'; clearInterval(minuterie); const c = etat.commande, M = MODES[c.mode], s = pluriel(c.lignes); page.scrollTop = 0;
    const h = el('p.heure.chiffre', {}, heure(c.prete)); const suivi = el('ol.suivi', { 'aria-label': 'Suivi de la commande' }, ...M.etapes(s).map((t) => el('li', {}, t)));
    const avancement = () => { const E = [...suivi.children], k = Math.min(E.length - 1, Math.max(0, Math.floor((1 - (c.prete - Date.now()) / DELAI) * (E.length - 1) + 1e-6))); E.forEach((e, i) => { e.classList.toggle('faite', i <= k); if (i === k) e.setAttribute('aria-current', 'step'); else e.removeAttribute('aria-current'); }); };
    avancement(); minuterie = setInterval(avancement, 10000);
    page.replaceChildren(entete('Merci !'), el('div.quand', {}, el('i', { html: PICTO[c.mode] }), el('p', {}, M.annonce(s, melange(c.lignes) ? 'Commande' : 'Pizza')), h, el('p', {}, M.qui(c))), suivi, lignes(c.lignes, false, c.mode), ...somme(c.lignes, c.mode),
      el('button.bouton.large', { type: 'button', onclick: () => { etat.commande = null; garder(); peindreSac(); fermer(); } }, 'Nouvelle commande'));
    if (arrivee) { page.querySelector('.titre').focus(); if (!reduit) h.animate([{ transform: 'translateY(.5em) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2, 1.3, .4, 1)' }); }
  }
  function ouvrir() {
    if (!comptoir.hidden) return; retour = document.activeElement; if (compte() || !etat.commande) dessinerPanier(); else dessinerCommande();
    comptoir.hidden = false; page.scrollTop = 0; figes = [...derriere(), ...[...hote.children].filter((e) => e !== comptoir)].filter((e) => !e.inert); for (const e of figes) e.inert = true;
    if (!reduit) { const large = innerWidth / innerHeight > 1.15; page.animate([{ transform: large ? 'translateX(100%)' : 'translateY(100%)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2, .9, .25, 1)' }); comptoir.firstElementChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); }
    page.querySelector('.titre').focus({ preventScroll: true });
  }
  function fermer() { if (comptoir.hidden) return; clearInterval(minuterie); comptoir.hidden = true; vue = null; for (const e of figes) e.inert = false; figes = []; if (retour?.isConnected && !retour.hidden) retour.focus({ preventScroll: true }); }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !comptoir.hidden) { e.stopImmediatePropagation(); fermer(); } }, true);
  comptoir.addEventListener('keydown', (e) => { // le clavier reste dans le comptoir
    if (e.key !== 'Tab') return; const t = [...page.querySelectorAll('button:not(:disabled), input')]; const a = t[0], z = t[t.length - 1];
    if (e.shiftKey && (document.activeElement === a || !t.includes(document.activeElement))) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  hote.addEventListener('scroll', () => { hote.scrollLeft = hote.scrollTop = 0; });
  suivrePanier(() => { relire(); peindreRangees(); peindreSac(); if (vue === 'panier') dessinerPanier(); });
  peindreSac();
  return {
    get ouvert() { return !comptoir.hidden; }, get etat() { return etat; }, get vue() { return vue; }, get actif() { return etat.actif; }, fermer,
    /** Allume ou éteint le mode commande. */
    regler,
    /** Pose « Ajouter » pour une pizza dans une rangée. depart() : { x, y, r }, d'où la pizza roule vers le sac.
        composee : pour une pizza à la carte, { cle(), photo(), compte(n) } ; appeler repeindre(rangee) quand le choix change. */
    brancher(rangee, r, depart, composee) { if (branches.get(rangee)?.recette === r) return; branches.set(rangee, { recette: r, depart, composee }); peindreRangee(rangee); },
    repeindre(rangee) { if (branches.has(rangee)) peindreRangee(rangee); },
  };
}
