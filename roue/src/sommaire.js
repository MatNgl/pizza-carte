// L'accueil, commun aux deux pages : les trois collections du projet, « Carte » ou « Commande », puis les sept styles qu'on fait défiler.
import { STYLES } from './styles/index.js';
import { fondre } from './couleur.js';
import { N } from './carte.js';

const NOMBRE = { 5: 'Cinq', 6: 'Six', 7: 'Sept', 8: 'Huit', 9: 'Neuf', 10: 'Dix' };
const PAGES = [
  { id: 'roue', fichier: './', nom: 'La roue', titre: `${NOMBRE[N] ?? N} pizzas, sept styles` },
  { id: 'catalogue', fichier: './catalogue.html', nom: 'Vue de haut', titre: `${NOMBRE[N] ?? N} pizzas vues de haut, sept styles` },
];
export const PAGE = PAGES.find((p) => p.id === (document.documentElement.dataset.page ?? 'roue'));
export const IMG = `${import.meta.env.BASE_URL}img/`;

/** Pose sur un élément les couleurs d'un style pour une pizza, ou entre deux pizzas : t = 0 pour la première, 1 pour l'autre. */
export function teindre(el, style, id, autre = id, t = 0) {
  for (const k in style.teintes) el.style.setProperty(k, fondre(style.teintes[k](id), style.teintes[k](autre), t));
  style.tons[id].forEach((c, i) => { const d = style.tons[autre][i]; el.style.setProperty(`--ton${i}`, t && c[0] === '#' && d?.[0] === '#' ? `rgb(${fondre(c, d, t)})` : c); });
  el.style.setProperty('--ciel', fondre(style.haut(id), style.haut(autre), t));
}

/** commander(oui) : allume ou éteint le mode commande. Rend peindre(oui), à appeler quand l'accueil s'affiche : l'onglet suit le mode. */
export function creerSommaire(racine, { vignette = null, commander }) {
  racine.className = 'defile';
  const lien = (dans, href, nom) => { const a = document.createElement('a'); a.href = href; a.textContent = nom; dans.append(a); return a; };
  const rangee = (classe, nom) => { const n = document.createElement('nav'); n.className = classe; n.setAttribute('aria-label', nom); return n; };
  const onglets = document.createElement('header'), collections = rangee('collections', 'Les collections'), usages = rangee('usages', 'Carte ou commande'); onglets.className = 'onglets'; onglets.append(collections, usages);
  const vers = [{ fichier: '../', nom: 'En scène' }, ...PAGES].map((p) => { const a = lien(collections, p.fichier, p.nom); if (p === PAGE) a.setAttribute('aria-current', 'true'); return a; });
  const choisir = [['#carte', 'Carte'], ['#commande', 'Commande']].map(([href, nom], i) => { const a = lien(usages, href, nom); a.onclick = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); commander(!!i); history.replaceState(null, '', href); racine.scrollTop = 0; peindre(!!i); }; return a; });
  const peindre = (oui) => { racine.dataset.usage = oui ? 'commande' : 'carte'; choisir.forEach((a, i) => { if (i === +oui) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); for (const a of vers) a.hash = oui ? '#commande' : '#carte'; };
  const choix = document.createElement('div'); choix.className = 'choix';
  for (const s of STYLES) {
    const a = document.createElement('a'); a.href = `#${s.id}`; a.dataset.style = s.id; teindre(a, s, s.vitrine);
    const n = document.createElement('span'); n.textContent = s.nom; const m = document.createElement('small'); m.textContent = 'Commander en ligne'; n.append(m);
    if (vignette) a.append(vignette(s)); else for (const f of ['bande', 'colonne']) a.style.setProperty(`--${f}`, `url("${new URL(`${IMG}${f}-${s.id}.webp`, document.baseURI)}")`);
    a.append(n); choix.append(a);
  }
  racine.replaceChildren(onglets, choix); return peindre;
}
