// L'accueil de La roue, commun à ses deux pages : les deux collections du projet, les deux présentations de celle-ci, puis ses sept styles qu'on fait défiler.
import { STYLES } from './styles/index.js';
import { fondre } from './couleur.js';
import { N } from './carte.js';

const NOMBRE = { 5: 'Cinq', 6: 'Six', 7: 'Sept', 8: 'Huit', 9: 'Neuf', 10: 'Dix' };
const PAGES = [
  { id: 'roue', fichier: './', nom: 'Roue', titre: `${NOMBRE[N] ?? N} pizzas, sept styles` },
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

export function creerSommaire(racine, vignette = null) {
  racine.className = 'defile';
  const onglets = document.createElement('header'); onglets.className = 'onglets';
  for (const p of PAGES) { const a = document.createElement('a'); a.href = p.fichier; a.textContent = p.nom; if (p === PAGE) a.setAttribute('aria-current', 'page'); onglets.append(a); }
  const collections = document.createElement('nav'); collections.className = 'collections'; collections.setAttribute('aria-label', 'Les collections');
  for (const [href, nom] of [['../', 'En scène'], ['./', 'La roue']]) { const a = document.createElement('a'); a.href = href; a.textContent = nom; if (nom === 'La roue') a.setAttribute('aria-current', 'true'); collections.append(a); }
  const presentations = document.createElement('nav'); presentations.className = 'presentations'; presentations.setAttribute('aria-label', 'Les présentations de La roue'); presentations.append(...onglets.childNodes);
  onglets.append(collections, presentations);
  const choix = document.createElement('div'); choix.className = 'choix';
  for (const s of STYLES) {
    const a = document.createElement('a'); a.href = `#${s.id}`; a.dataset.style = s.id; teindre(a, s, s.vitrine);
    const n = document.createElement('span'); n.textContent = s.nom;
    if (vignette) a.append(vignette(s)); else for (const f of ['bande', 'colonne']) a.style.setProperty(`--${f}`, `url("${new URL(`${IMG}${f}-${s.id}.webp`, document.baseURI)}")`);
    a.append(n); choix.append(a);
  }
  racine.replaceChildren(onglets, choix);
}
