// La page qui met les onze styles au nom d'un restaurant. Elle n'enregistre rien ailleurs que sur l'appareil : tout ce qu'on choisit est écrit dans le lien.
import '@fontsource-variable/anybody/wdth.css'; import '@fontsource/forum/latin-400.css'; import '@fontsource/limelight/latin-400.css'; import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource-variable/georama/wdth.css'; import '@fontsource-variable/mona-sans/wdth-italic.css'; import '@fontsource/shrikhand/latin-400.css'; import '@fontsource-variable/bodoni-moda/wght.css';
import '@fontsource/lobster/latin-400.css'; import '@fontsource/yellowtail/latin-400.css'; import '@fontsource-variable/hanken-grotesk/wght.css';
import './demo.css';
import { FAMILIES } from '../data/carte.js';
import { PRIX_CARTE } from '../commun/prix.js';
import { decliner, LIEU_MAX, lireResto, NOM_MAX } from '../commun/resto.js';
import { euros, h } from '../ui/format.js';

const CLE = 'pizza-carte.demo', TEINTES = ['#17463A', '#8E1B1B', '#C4501B', '#B8860B', '#1D4E89', '#5B2A86', '#A23B72', '#3A3A3A'];
const STYLES = [['Brace Viva', 'brace'], ['Nerofumo', 'nero'], ['Corso', 'corso'], ['Giro', 'giro'], ['Controra', 'controra'], ['Ruzzola', 'ruzzola'], ['Lido', 'lido'], ['Lume', 'lume'], ['Nebbia', 'nebbia'], ['Tovaglia', 'tovaglia'], ['Flipper', 'flipper']];
const PRODUITS = FAMILIES.flatMap((f) => f.items), MINI = 5; // en dessous, la roue montrerait deux fois le même plat
let etat = { nom: '', lieu: '', couleur: null, prix: {}, sans: [] };
try { etat = { ...etat, ...JSON.parse(localStorage.getItem(CLE)) }; } catch { /* navigation privée */ }
etat = lireResto(new URLSearchParams(location.search)) ?? etat; // on modifie la démo dont on vient

/** L'adresse d'accueil de cette démo, la plus courte possible. */
function lien() {
  const u = new URL('./', location.href); u.search = u.hash = ''; u.searchParams.set('resto', etat.nom.trim()); if (etat.lieu.trim()) u.searchParams.set('lieu', etat.lieu.trim()); if (etat.couleur) u.searchParams.set('couleur', etat.couleur.slice(1).toLowerCase());
  const prix = Object.entries(etat.prix).filter(([id, v]) => v !== PRIX_CARTE[id] && !etat.sans.includes(id)).map(([id, v]) => `${id}.${v}`); if (prix.length) u.searchParams.set('prix', prix.join(',')); if (etat.sans.length) u.searchParams.set('sans', etat.sans.join(',')); return u.href.replace(/%2C/g, ',');
}
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* navigation privée */ } };

/* ---------- l'aperçu : le nom dans les lettres de chaque style ---------- */
const noms = STYLES.map(([nom, cle]) => { const b = h('b', {}); return { b, nom, el: h('li', { class: `carte carte--${cle}` }, b, h('small', {}, nom)) }; });
const apercu = h('ul', { class: 'apercu', role: 'list', 'aria-label': 'Aperçu dans les onze styles', tabindex: '0' }, ...noms.map((n) => n.el));
function peindre() {
  const texte = etat.nom.trim() || 'Chez vous';
  for (const { b } of noms) { b.textContent = texte; b.style.fontSize = ''; let px = parseFloat(getComputedStyle(b).fontSize); const place = b.parentElement.clientWidth - 28; while (place > 0 && px > 11 && (b.scrollWidth > place || b.offsetHeight > b.parentElement.clientHeight - 58)) { px *= 0.94; b.style.fontSize = `${px}px`; } }
  const d = etat.couleur && decliner(etat.couleur); for (const k of ['fonce', 'encre', 'clair', 'vif']) if (d) apercu.style.setProperty(`--m-${k}`, d[k]); else apercu.style.removeProperty(`--m-${k}`);
  for (const p of pastilles) p.setAttribute('aria-pressed', (etat.couleur ?? '').toLowerCase() === (p.dataset.c ?? '').toLowerCase()); libre.closest('label').classList.toggle('est-la', !!etat.couleur && !TEINTES.some((t) => t.toLowerCase() === etat.couleur.toLowerCase()));
  const n = PRODUITS.length - etat.sans.length; compte.textContent = `${n} plats et boissons${Object.keys(etat.prix).some((id) => etat.prix[id] !== PRIX_CARTE[id]) ? ', à vos prix' : ''}`;
}
/* ---------- le formulaire ---------- */
const nom = h('input', { id: 'nom', type: 'text', maxlength: NOM_MAX, autocomplete: 'organization', enterkeyhint: 'done', placeholder: 'Chez Marco', required: true }), lieu = h('input', { id: 'lieu', type: 'text', maxlength: LIEU_MAX, autocomplete: 'off', enterkeyhint: 'done', placeholder: '12 rue du Four, Lyon' });
nom.value = etat.nom; lieu.value = etat.lieu; const alerte = h('p', { class: 'alerte', role: 'alert' });
nom.addEventListener('input', () => { etat.nom = nom.value; alerte.textContent = ''; nom.removeAttribute('aria-invalid'); peindre(); garder(); }); lieu.addEventListener('input', () => { etat.lieu = lieu.value; garder(); });
const teinter = (c) => { etat.couleur = c; peindre(); garder(); };
const pastilles = [null, ...TEINTES].map((c) => { const b = h('button', { type: 'button', class: 'pastille', 'data-c': c ?? '', 'aria-label': c ? `Couleur ${c}` : 'Les couleurs d’origine', onclick: () => teinter(c) }, c ? null : 'D’origine'); if (c) b.style.background = c; return b; });
const libre = h('input', { type: 'color', 'aria-label': 'Choisir une autre couleur', value: etat.couleur ?? '#17463a' }); libre.addEventListener('input', () => teinter(libre.value));
const compte = h('span', { class: 'compte' });
const lignes = FAMILIES.map((f) => h('fieldset', {}, h('legend', {}, f.name), ...f.items.map((p) => {
  const la = h('input', { type: 'checkbox', id: `p-${p.id}` }), prix = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': `Prix, ${p.name}, en euros`, maxlength: 6 }); la.checked = !etat.sans.includes(p.id); prix.value = euros(etat.prix[p.id] ?? PRIX_CARTE[p.id]).replace(/\s*€/, ''); prix.disabled = !la.checked;
  la.addEventListener('change', () => { if (!la.checked && PRODUITS.length - etat.sans.length <= MINI) { la.checked = true; alerte.textContent = `Gardez au moins ${MINI} plats.`; return; } alerte.textContent = ''; etat.sans = la.checked ? etat.sans.filter((x) => x !== p.id) : [...etat.sans, p.id]; prix.disabled = !la.checked; peindre(); garder(); });
  prix.addEventListener('change', () => { const v = Math.round(parseFloat(prix.value.replace(',', '.').replace(/[^\d.]/g, '')) * 100) / 100; if (v > 0 && v < 1000) etat.prix[p.id] = v; else delete etat.prix[p.id]; prix.value = euros(etat.prix[p.id] ?? PRIX_CARTE[p.id]).replace(/\s*€/, ''); peindre(); garder(); });
  return h('div', { class: 'ligne' }, h('label', { for: `p-${p.id}` }, la, h('span', {}, p.name)), h('span', { class: 'prix' }, prix, '€'));
})));
const pret = () => { if (etat.nom.trim()) return true; alerte.textContent = 'Écrivez d’abord le nom du restaurant.'; nom.setAttribute('aria-invalid', 'true'); nom.focus(); return false; };
const partager = h('button', { type: 'button', class: 'bouton bouton--vide', onclick: async () => {
  if (!pret()) return; const url = lien(); if (navigator.share) { try { await navigator.share({ title: `La carte de ${etat.nom.trim()}`, url }); } catch { /* fermé sans partager */ } return; }
  try { await navigator.clipboard.writeText(url); partager.textContent = 'Lien copié'; } catch { prompt('Le lien à envoyer :', url); } setTimeout(() => { partager.textContent = 'Partager le lien'; }, 2200);
} }, 'Partager le lien');
const form = h('form', { novalidate: true }, h('div', { class: 'champ' }, h('label', { for: 'nom' }, 'Nom du restaurant'), nom), h('div', { class: 'champ' }, h('label', { for: 'lieu' }, 'Adresse ou ville ', h('i', {}, 'facultatif')), lieu),
  h('fieldset', { class: 'champ couleurs' }, h('legend', {}, 'Votre couleur'), h('div', { class: 'pastilles' }, ...pastilles, h('label', { class: 'pastille pastille--libre' }, libre))),
  h('details', {}, h('summary', {}, h('span', {}, 'Plats et prix'), compte), ...lignes));
form.addEventListener('submit', (e) => { e.preventDefault(); if (pret()) location.href = lien(); });
const retour = h('a', { class: 'retour', href: `./${location.search}`, 'aria-label': 'Revenir aux styles' }); retour.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4.5M11 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
document.getElementById('app').replaceWith(h('header', { class: 'haut' }, retour, h('h1', {}, 'Votre restaurant')), h('main', {}, apercu, form), h('footer', { class: 'bas' }, alerte, h('div', {}, partager, h('button', { type: 'button', class: 'bouton', onclick: () => form.requestSubmit() }, 'Voir ma carte'))));
peindre(); document.fonts.ready.then(peindre); addEventListener('resize', peindre); if (!etat.nom && matchMedia('(pointer: fine)').matches) nom.focus();
