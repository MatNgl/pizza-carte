// Le catalogue : les pizzas figées, vues de haut, toutes au même format. En toucher une l'ouvre en grand, en 3D, à faire tourner.
import './style.css';
import './boutique.css';
import { CARTE, FAMILLES } from './carte.js';
import { creerFamilles, placeEnseigne } from './familles.js';
import { ajuster, nomDe } from '../../src/commun/resto.js';
import { surTable } from '../../src/commun/table.js';
import '../../src/commun/table.css';
import { STYLES } from './styles/index.js';
import { prixEcrit, listeEcrite } from './texte.js';
import { peindreHaut } from './haut.js';
import { assiette } from './assiettes.js';
import { creerSommaire, teindre, PAGE, IMG } from './sommaire.js';
import { creerPanier } from './panier.js';
import { creerAtelier } from './atelier.js';
import { tirer } from './versions.js';
import { creerRoue } from './roue.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const essai = params.has('essai'), reduit = params.has('calme') || matchMedia('(prefers-reduced-motion: reduce)').matches;
tirer(params);
const sommaire = $('#sommaire'), catalogue = $('#catalogue'), etal = $('.etal'), detail = $('#detail'), scene = $('.scene'), canvas = $('.scene canvas');
const image = (src, classe) => { const im = new Image(); im.alt = ''; im.className = classe; im.decoding = 'async'; im.draggable = false; im.src = src; return im; };
const garnir = (plat, style, id) => { plat.replaceChildren(image(assiette(style, id), 'assiette'), image(`${IMG}ronde-${id}.webp`, 'pizza')); return plat; };
let [grand, voisin] = scene.querySelectorAll('.plat'); // la photo de la pizza ouverte, et celle de sa voisine pendant un passage : elles servent quand la 3D n'est pas prête
const table = surTable('../'); scene.append(table.el); // la 3D devant soi, au bas de la photo
const nouveau = (nom, classe, texte = '') => { const e = document.createElement(nom); e.className = classe; e.textContent = texte; return e; };

const peindreAccueil = creerSommaire(sommaire, { vignette: (s) => garnir(nouveau('div', 'plat'), s, s.vitrine), commander: (oui) => panier.regler(oui) });
const accueillir = () => {
  if (location.hash === '#commande' || location.hash === '#carte') panier.regler(location.hash === '#commande'); // l'accueil d'une autre collection a déjà choisi
  peindreAccueil(panier.actif);
};

/* ---------- le mode commande ---------- */
const caisse = $('#caisse'); const panier = creerPanier({ hote: caisse, reduit, derriere: () => [catalogue, detail], changer: (oui) => { document.body.classList.toggle('vente', oui); atelier.activer(oui); if (ouverte) { mesurer(); dessiner(); } } });
document.body.classList.toggle('vente', panier.actif);
const depuisPlat = (plat) => () => { const b = plat.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2 }; };
const habillerCaisse = (id) => { caisse.dataset.style = style.id; teindre(caisse, style, id); caisse.hidden = false; };

/* ---------- l'étal ---------- */
let style = null, ouverte = null, dedans = false; // dedans : la vue détaillée a été ouverte depuis l'étal
function etaler(s) {
  style = s; catalogue.dataset.style = detail.dataset.style = s.id; teindre(catalogue, s, s.vitrine); $('.enseigne').textContent = nomDe(s.nom); ajuster($('.enseigne'), placeEnseigne);
  const article = (r) => {
    const a = nouveau('article', 'article'); a.dataset.id = r.id; teindre(a, s, r.id); const lien = nouveau('a', 'lien'); lien.href = `#${s.id}/${r.id}`; lien.setAttribute('aria-label', `${r.nom} : voir en grand`);
    const f = nouveau('div', 'fiche'); f.append(nouveau('h2', 'titre', r.nom), nouveau('p', 'cout chiffre', prixEcrit(r.prix)), nouveau('p', 'avec', listeEcrite(r)));
    const plat = garnir(nouveau('div', 'plat'), s, r.id), rangee = nouveau('div', 'rangee'); f.append(rangee); a.append(plat, f, lien); panier.brancher(rangee, r, depuisPlat(plat)); return a;
  };
  etal.replaceChildren(...FAMILLES.map((f) => { // un rayon par famille, son nom en tête
    const g = nouveau('section', 'rayon'), grille = nouveau('div', 'grille'); g.dataset.famille = f.id; grille.append(...f.produits.map(article)); teindre(g, s, f.produits[0].id); if (FAMILLES.length > 1) g.append(nouveau('h2', 'titre enseigne-rayon', f.nom)); g.append(grille); return g; }));
  catalogue.scrollTop = 0; situer();
}
const familles = creerFamilles((f) => { const g = etal.querySelector(`[data-famille=${f.id}]`); catalogue.scrollTo({ top: g === etal.firstChild ? 0 : g.offsetTop - familles.el.offsetHeight - familles.el.offsetTop + 2, behavior: reduit ? 'auto' : 'smooth' }); }); caisse.prepend(familles.el);
/** La famille qu'on a sous les yeux : la dernière dont le nom est passé sous le menu. */
function situer() { let ici = null; const y = catalogue.scrollTop + catalogue.clientHeight * 0.4; for (const g of etal.children) if (!ici || g.offsetTop <= y) ici = g; if (ici) familles.montrer(ici.dataset.famille); }
catalogue.addEventListener('scroll', situer, { passive: true });
let haut = 0; catalogue.addEventListener('scroll', () => { const y = Math.max(0, catalogue.scrollTop); if (Math.abs(y - haut) < 8 && y > 8) return; $('.coin').classList.toggle('efface', y > haut && y > 40 && !ouverte); haut = y; }, { passive: true });

/* ---------- la vue détaillée ---------- */
let dprMax = 2, pannes = 0;
let moteur = null, plateau = null, pretMoteur = null, tour = 0;
const vue = { angle: 0, pente: 0, zoom: 1, va: 0, vp: 0, vz: 0, versPente: 0, versZoom: 1, versAngle: null }; let g = null, vive = false, tourne = false, dernier = 0;
const PENTE = 0.66, PENTE_MAX = 1.2, ZOOM_MAX = 2;

function reveillerMoteur() {
  pretMoteur ??= (async () => {
    if (params.has('fixe') || !document.createElement('canvas').getContext('webgl2')) return null;
    const [{ creerMoteur }, { creerPlateau }] = await Promise.all([import('./scene/moteur.js'), import('./scene/plateau.js')]);
    const tactile = matchMedia('(pointer: coarse)').matches;
    const m = creerMoteur(canvas, { transparent: true, ombre: tactile ? 1536 : 2048,
      surPerte() { plateau?.oublier(); pannes++; dprMax = 1.5; vive = false; detail.classList.remove('vive'); if (roule) dessiner(); }, // carte graphique réinitialisée : l'image reprend sa place, le temps de tout relire
      surRetour() { if (ouverte && !roule && pannes < 3) montrer(CARTE.find((x) => x.id === ouverte), ++tour); } }); plateau = creerPlateau(m.scene, m.renderer); return m;
  })().catch((e) => { console.warn('3D indisponible', e); return null; });
  return pretMoteur;
}
/* ---------- la pizza en entier : la fiche se tire vers le bas, et se remonte ---------- */
// q : 0, la fiche est là ; 1, il n'en reste que le nom et la pizza prend l'écran. Le doigt, le toucher et la poignée ne font que bouger q ; tout le reste se lit dessus.
const paysage = matchMedia('(min-aspect-ratio: 23/20)'), fiche = $('#detail .fiche'), poignee = $('.poignee'), tirable = () => !!style && !paysage.matches; // sur téléphone tenu droit
const RESTE = ['.cout', '.avec', 'dl', '.duo', '.carte-libre'].map((s) => $(`#detail ${s}`)); // tout sauf le nom
let q = 0, vq = 0, versQ = 0, plein = false; const pente = () => (versQ ? 0.42 : atelier.ouvert ? 0.42 : PENTE); // en entier, elle se redresse
function cadre() { // la place de la pizza, entre la vue normale et la vue en entier
  if (!g) return; const { n, p } = g, m = (a, b) => a + (b - a) * q; g.rayon = m(n.rayon, p.rayon); g.cy = m(n.H, p.H) / 2; g.pas = Math.max(3, g.L / 2 / g.rayon + 1.5); /* pas : de quoi sortir en entier, assiette comprise */
  detail.style.setProperty('--d', `${2 * g.rayon}px`); fiche.style.translate = q ? `0 ${q * g.course}px` : ''; if (!roule) { for (const e of RESTE) e.style.opacity = q ? Math.max(0, 1 - 1.6 * q) : ''; grand.style.translate = plein ? `0 ${g.cy - g.H / 2}px` : ''; }
}
/** L'image prend tout l'écran dès que la fiche bouge, et reprend sa taille quand elle est revenue. */
function etendre(oui) { if (plein === oui) return; plein = oui; detail.classList.toggle('plein', oui); mesurer(); dessiner(); }
function enEntier(oui) {
  if (oui && !tirable()) return; const change = versQ !== +oui; versQ = oui ? 1 : 0; poignee.setAttribute('aria-expanded', !oui); for (const e of detail.querySelectorAll('.duo, .carte-libre')) e.inert = oui; if (oui) fiche.scrollTop = 0; else vue.versZoom = 1; if (vive && change) vue.versPente = pente();
  if (oui) etendre(true); if (reduit) { q = versQ; vq = 0; cadre(); if (!q) etendre(false); dessiner(); } reveiller();
}
function rabattre() { q = vq = versQ = 0; plein = false; detail.classList.remove('plein'); fiche.style.translate = ''; for (const e of RESTE) e.style.opacity = ''; poignee.setAttribute('aria-expanded', true); for (const e of detail.querySelectorAll('.duo, .carte-libre')) e.inert = false; }
poignee.onclick = () => enEntier(!versQ);

/* La pizza à la carte : l'atelier dit ce qu'on veut, la 3D suit, le panier compte. */
const atelier = creerAtelier({ detail,
  changer: async (choix) => { panier.repeindre($('#detail .rangee')); await recomposer(choix); },
  ouvrirFermer: (oui) => { panier.repeindre($('#detail .rangee')); mesurer(); $('#detail .fiche').scrollTop = 0; if (oui && vive) { vue.va = 0; vue.versPente = 0.42; vue.versZoom = 1; } dessiner(); reveiller(); } }); // elle se redresse un peu : on voit tous les ingrédients
async function recomposer(choix, dUnCoup = false) {
  const p = vive || dUnCoup ? moteur?.pretes.get(ouverte) : null; if (!p) return;
  try { await p.composer(choix); } catch (e) { console.warn('à la carte', e); return; }
  if (reduit || dUnCoup) { p.finir(); dessiner(); } else reveiller();
}
const composee = { cle: () => atelier.cle(), compte: (n) => atelier.compte(n), photo() { // la vraie photo de la pizza telle qu'on l'a composée
  const p = vive && moteur.pretes.get(ouverte); if (!p) return null; p.finir(); plateau.montrer(false); const image = moteur.photo(ouverte, 176); plateau.montrer(true); dessiner(); return image; } };
function mesurer() {
  const f = $('#detail .fiche'); detail.classList.toggle('long', f.scrollHeight > f.clientHeight + 1); // la fiche défile : les boutons ont besoin d'un fond
  const s = scene.getBoundingClientRect(), n = { H: s.height }, p = {}; detail.classList.toggle('tirable', tirable()); if (plein && !tirable()) { rabattre(); return mesurer(); }
  const bas = fiche.offsetHeight + parseFloat(getComputedStyle(fiche).marginBottom), T = $('#detail .titre'), reste = T.offsetTop + T.offsetHeight + 14 + (parseFloat(getComputedStyle(poignee).scrollMarginBottom) || 0); // ce qui dépasse encore de la fiche, le nom
  if (plein) n.H = detail.clientHeight - bas; n.rayon = Math.min(s.width * 0.41, n.H * 0.43); p.H = detail.clientHeight - reste; p.rayon = Math.min(s.width * 0.455, p.H * 0.43);
  g = { L: s.width, H: s.height, cx: s.width / 2, n, p, course: bas - reste }; cadre();
  moteur?.taille(s.width, s.height, Math.min(devicePixelRatio || 1, dprMax));
}

/* ---------- d'une pizza à l'autre : elle s'en va en roulant, la suivante arrive en roulant ---------- */
// La même roue que la page « La roue » : p dit où l'on en est. Image, texte et couleurs se lisent tous sur elle.
const roue = creerRoue(0), bases = new Map(); let roule = false;
const N = CARTE.length, recette = (k) => CARTE[((k % N) + N) % N], repos = (r) => r.angle * Math.PI / 180;
const prete = (id) => !!moteur && !moteur.perdu && moteur.pretes.has(id) && plateau.pret(assiette(style, id));
const angleDe = (k) => (k === Math.round(roue.p) ? vue.angle : bases.get(k) ?? repos(recette(k)));
const TEXTES = [['.titre', 1], ['.cout', 1.08], ['.avec', 1.17], ['dl', 1.26]].map(([q, vite]) => [$(`#detail ${q}`), vite]); // le nom part le premier
function dessiner() {
  if (!g || !ouverte) return; let v = [{ k: Math.round(roue.p), x: 0 }];
  if (roule) {
    const { p } = roue; v = [...new Set([Math.floor(p), Math.ceil(p)])].map((k) => ({ k, x: (k - p) * g.pas })).filter((o) => Math.abs(o.x) * g.rayon < g.L / 2 + 1.55 * g.rayon);
    for (const o of v) { const id = recette(o.k).id, plat = o.k === Math.round(p) ? grand : voisin; o.photo = !prete(id); plat.hidden = !o.photo && plat === voisin; plat.style.visibility = o.photo ? 'visible' : 'hidden'; plat.style.translate = `${o.x * g.rayon}px ${g.cy - g.H / 2}px`; if (o.photo && plat.dataset.id !== id) { garnir(plat, style, id); plat.dataset.id = id; } }
    if (v.length < 2) voisin.hidden = true;
    const a = Math.floor(p), t = p - a, s = p - Math.round(p); teindre(detail, style, recette(a).id, recette(a + 1).id, t); teindre(caisse, style, recette(a).id, recette(a + 1).id, t);
    for (const [e, vite] of TEXTES) { const f = Math.min(1, Math.max(0, (Math.abs(s) * vite - 0.05) / 0.43)); e.style.translate = `${-s * vite * Math.min(120, 0.7 * g.rayon)}px`; e.style.opacity = (1 - f) * (vite > 1 ? Math.max(0, 1 - 1.6 * q) : 1); }
  }
  if (!moteur || moteur.perdu || !(vive || roule)) return;
  v = v.filter((o) => !o.photo).map((o) => ({ id: recette(o.k).id, x: o.x, angle: angleDe(o.k) - o.x })); // sans patinage : angle = distance / rayon
  moteur.cadrer({ rayon: g.rayon * vue.zoom, cx: g.cx, cy: g.cy - g.rayon * 0.05 * vue.pente, pente: vue.pente });
  plateau.poser(v.map((o) => ({ ...o, adresse: assiette(style, o.id) }))); moteur.dessiner(v);
}
/** La pizza la plus proche du centre devient celle de la fiche. */
function suivreRoue() {
  const k = Math.round(roue.p), r = recette(k); if (r.id === ouverte) return; const avant = CARTE.findIndex((x) => x.id === ouverte), k0 = [k - 1, k + 1, k - 2, k + 2].find((n) => ((n % N) + N) % N === avant);
  if (k0 !== undefined) bases.set(k0, vue.angle); vue.angle = bases.get(k) ?? repos(r); tour++; ouverte = r.id; [grand, voisin] = [voisin, grand]; scene.prepend(grand); vive = prete(r.id); detail.classList.toggle('vive', vive); detail.classList.remove('autre');
  remplir(r); history.replaceState(history.state, '', `#${style.id}/${r.id}`);
}
function partir() { if (roule) return; roule = true; vue.va = 0; if (vive) { vue.versPente = pente(); vue.versZoom = 1; } detail.classList.add('roule'); }
function arreter() { // plus rien ne roule : tout revient à sa place
  roule = false; bases.clear(); detail.classList.remove('roule'); voisin.hidden = true; for (const e of [grand, voisin]) e.style.visibility = e.style.translate = ''; for (const [e] of TEXTES) e.style.translate = e.style.opacity = ''; cadre();
}
function arriver() {
  arreter(); const r = recette(Math.round(roue.p)); if (grand.dataset.id !== r.id) { garnir(grand, style, r.id); grand.dataset.id = r.id; }
  teindre(detail, style, r.id); habillerCaisse(r.id); peindreHaut(style.haut(r.id)); document.title = `${r.nom}, ${nomDe(style.nom)}`; vive = prete(r.id); detail.classList.toggle('vive', vive);
  if (vive) { dessiner(); approcher(); } else montrer(r, ++tour);
}
/** Une pizza plus loin, dans un sens ou dans l'autre. */
function passer(n) {
  if (!ouverte || atelier.ouvert) return; if (!reduit) { partir(); roue.pas(n); return reveiller(); }
  arreter(); roue.p = roue.cible = Math.round(roue.p) + n; suivreRoue(); arriver(); for (const e of [scene, $('#detail .fiche')]) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); // moins d'animations : un fondu
}
/** Les voisines se préparent dès que la pizza est posée, et les autres rendent leur mémoire. */
async function approcher() {
  const moi = tour, k = Math.round(roue.p), garde = [0, 1, -1].map((n) => recette(k + n)); moteur.garder(garde.map((r) => r.id));
  for (const r of garde) { try { await moteur.charger(r); await plateau.preparer(assiette(style, r.id)); } catch { return; } if (moi !== tour || !ouverte) return; }
  moteur.garder(garde.map((r) => r.id));
}
function avancer(dt) {
  let bouge = false; const avant = vue.va;
  if (roule) { const encore = roue.avancer(dt); suivreRoue(); if (encore) bouge = true; else arriver(); }
  if (geste?.mode !== 'tirer' && q !== versQ) {
    for (let i = 0; i < 4; i++) { vq += (-150 * (q - versQ) - 2 * Math.sqrt(150) * vq) * dt / 4; q += vq * dt / 4; } q = Math.min(1, Math.max(0, q)); if (Math.abs(q - versQ) < 0.0015 && Math.abs(vq) < 0.03) { q = versQ; vq = 0; }
    if (q || versQ) cadre(); else etendre(false); bouge = true;
  }
  if (!doigts.size && vive) {
    if (!roule) { vue.va *= Math.exp(-2.6 * dt); vue.angle += vue.va * dt; if (Math.abs(vue.va) < 0.02) vue.va = 0; else bouge = true; }
    for (const [k, v, c, f] of [['pente', 'vp', 'versPente', 46], ['zoom', 'vz', 'versZoom', 120]]) {
      for (let i = 0; i < 4; i++) { vue[v] += (-f * (vue[k] - vue[c]) - 1.7 * Math.sqrt(f) * vue[v]) * dt / 4; vue[k] += vue[v] * dt / 4; }
      if (Math.abs(vue[k] - vue[c]) < 0.0006 && Math.abs(vue[v]) < 0.006) { vue[k] = vue[c]; vue[v] = 0; } else bouge = true;
    }
  }
  const p = vive && moteur.pretes.get(ouverte), pousse = roule ? roue.a * g.pas : (vue.va - avant) / dt; if (p) { if (p.herbes(Math.max(-60, Math.min(60, pousse)), dt)) bouge = true; if (p.bouger(dt)) bouge = true; }
  dessiner(); return bouge || doigts.size > 0;
}
function boucle(t) { if (!ouverte || !anime()) { tourne = false; return; } const dt = dernier ? Math.min(50, t - dernier) / 1000 : 0.0167; dernier = t; if (avancer(Math.max(dt, 0.001))) requestAnimationFrame(boucle); else tourne = false; }
const anime = () => vive || roule || q !== versQ;
function reveiller() { if (tourne || essai || !anime()) return; tourne = true; dernier = 0; requestAnimationFrame(boucle); }

/** Le texte de la fiche. */
const ecrireFiche = (r) => {
  $('#detail .avec').textContent = listeEcrite(r); const T = $('#detail .titre'); T.textContent = r.nom; T.style.fontSize = ''; $('#detail .cout').textContent = prixEcrit(r.prix);
  if (T.scrollWidth > T.clientWidth) T.style.fontSize = `${Math.max(15, Math.floor(parseFloat(getComputedStyle(T).fontSize) * T.clientWidth / T.scrollWidth * 2 - 0.5) / 2)}px`; // un nom long tient sur une ligne
  $('#detail dl').replaceChildren(...Object.entries(r.details).map(([k, v]) => { const d = document.createElement('div'); d.append(nouveau('dt', '', k), nouveau('dd', '', v)); return d; }));
};
/** La même hauteur de fiche pour toutes les pizzas : rien ne saute en passant de l'une à l'autre. */
let egale = '';
function egaliser(r) {
  const cle = [style.id, innerWidth, innerHeight, document.fonts.status].join(); if (cle === egale || atelier.ouvert) return; egale = cle;
  const E = ['.titre', '.avec', 'dl'].map((q) => $(`#detail ${q}`)), H = E.map(() => 0); for (const e of E) e.style.minHeight = '';
  for (const x of CARTE) { ecrireFiche(x); E.forEach((e, i) => { H[i] = Math.max(H[i], e.getBoundingClientRect().height); }); } E.forEach((e, i) => { e.style.minHeight = `${H[i]}px`; }); ecrireFiche(r);
}
/** Toute la fiche passe à cette pizza. */
function remplir(r) {
  table.montrer(r.id, r.nom); ecrireFiche(r); atelier.recevoir(r); atelier.activer(panier.actif); panier.brancher($('#detail .rangee'), r, () => depuisPlat(grand)(), composee); panier.repeindre($('#detail .rangee')); fiche.scrollTop = 0; for (const e of detail.querySelectorAll('.duo, .carte-libre')) e.inert = versQ > 0;
}

async function ouvrir(id, depuis) {
  const moi = ++tour; const r = CARTE.find((x) => x.id === id); ouverte = id; vive = false; rabattre(); arreter(); roue.p = roue.cible = CARTE.indexOf(r); roue.v = 0;
  teindre(detail, style, id); garnir(grand, style, id); grand.dataset.id = id; remplir(r); habillerCaisse(id); caisse.classList.add('grand'); $('.coin').classList.remove('efface');
  detail.hidden = false; ecrireFiche(r); detail.classList.remove('vive'); $('#detail .fiche').scrollTop = 0; catalogue.inert = true; egaliser(r); mesurer(); peindreHaut(style.haut(id)); document.title = `${r.nom}, ${nomDe(style.nom)}`;
  let pose = Promise.resolve();
  if (!reduit) {
    const but = grand.getBoundingClientRect(); const d = depuis?.getBoundingClientRect();
    if (d?.width) { // la pizza de l'étal grandit jusqu'à sa place
      pose = grand.animate([{ transform: `translate(${d.left + d.width / 2 - but.left - but.width / 2}px, ${d.top + d.height / 2 - but.top - but.height / 2}px) scale(${d.width / but.width})` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2, .9, .25, 1)' }).finished;
    }
    $('#detail .fiche').animate([{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: d?.width ? 120 : 0, easing: 'cubic-bezier(.2, .9, .25, 1)', fill: 'backwards' });
  }
  $('.retour').focus({ preventScroll: true });
  await montrer(r, moi, pose);
}
/** La 3D prend la place de l'image. */
async function montrer(r, moi, pose = Promise.resolve()) {
  const { id } = r; moteur = await reveillerMoteur(); if (!moteur || moi !== tour) return;
  try { await Promise.all([moteur.charger(r), plateau.preparer(assiette(style, id)), pose.catch(() => {})]); } catch (e) { console.warn('3D indisponible', e); return; }
  if (moi !== tour) return;
  await recomposer(atelier.choix, true); if (moi !== tour) return; // telle quelle, ou ce qu'on composait si la carte graphique vient d'être réinitialisée
  moteur.habiller(null, style.lumiere); mesurer();
  const autre = r.version !== r.pose && !reduit; detail.classList.toggle('autre', autre); // l'image montre la référence : si la 3D en montre une autre, l'une se fond dans l'autre avant de bouger
  Object.assign(vue, { angle: r.angle * Math.PI / 180, pente: 0, zoom: 1, va: reduit || autre ? 0 : -1.1, vp: 0, vz: 0, versPente: autre ? 0 : pente(), versZoom: 1 }); if (reduit) vue.pente = pente();
  vive = true; dessiner(); detail.classList.add('vive');
  setTimeout(() => { if (moi === tour && ouverte) approcher(); }, 600);
  if (autre) { await new Promise((f) => setTimeout(f, 380)); if (moi !== tour || doigts.size || roule || vue.versPente) return; vue.va = -1.1; vue.versPente = pente(); }
  reveiller(); // elle se penche et tourne un peu : on comprend qu'on peut la prendre
}
function fermer() {
  tour++; vive = false; arreter(); geste = null; doigts.clear(); rabattre(); const id = ouverte; ouverte = null; detail.hidden = true; catalogue.inert = false; dedans = false; caisse.classList.remove('grand');
  if (style) { habillerCaisse(style.vitrine); peindreHaut(style.haut(style.vitrine)); document.title = nomDe(style.nom); }
  const a = id && etal.querySelector(`[data-id=${id}]`); if (a) { a.scrollIntoView({ block: 'nearest' }); a.querySelector('a').focus({ preventScroll: true }); }
}

/* ---------- la prendre en main ---------- */
// Un geste vif sur le côté, sur la pizza ou sur la fiche : la suivante arrive, au bout du doigt. Un geste posé fait tourner la pizza, vers le haut ou le bas il la penche, à deux doigts on s'approche.
// Pendant qu'on compose ou de tout près, on ne change pas de pizza : le doigt la fait seulement tourner.
const VIF = 240, doigts = new Map(); let geste = null, ecart = 0, zoom0 = 1, avale = 0;
const distance = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
const tenir = (e) => { try { detail.setPointerCapture(e.pointerId); } catch { /* pointeur déjà parti */ } };
const prendre = (e) => { doigts.clear(); geste.mode = 'passer'; geste.x = e.clientX; tenir(e); if (!reduit) { partir(); roue.saisir(e.timeStamp); reveiller(); } };
detail.addEventListener('pointerdown', (e) => {
  if (!ouverte || e.button > 0 || (e.pointerType === 'touch' && e.clientX < 24) || geste?.mode === 'passer' || table.el.contains(e.target)) return; // le bord gauche reste au geste « retour »
  const dessus = scene.contains(e.target); if (geste && !(dessus && geste.dessus)) return;
  if (!geste) { geste = { id: e.pointerId, dessus, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, mode: null, tire: tirable() && (dessus ? e.clientY > fiche.getBoundingClientRect().top - 30 : !detail.classList.contains('long') || q > 0 || !!e.target.closest('.poignee, .titre, .cout')) }; if (roule) return prendre(e); } // rattrapée en route
  if (!dessus || !vive) return;
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); vue.va = vue.vp = vue.vz = 0; vue.versPente = vue.pente;
  if (doigts.size === 2) { geste.mode = 'tourner'; ecart = distance(); zoom0 = vue.zoom; tenir(e); } reveiller();
});
detail.addEventListener('pointermove', (e) => {
  if (!geste) return;
  if (!geste.mode && e.pointerId === geste.id) {
    const dx = Math.abs(e.clientX - geste.x0), dy = Math.abs(e.clientY - geste.y0); if (Math.hypot(dx, dy) < 8) return;
    if (dx > dy * 1.2 && !atelier.ouvert && (!geste.dessus || !vive || (vue.zoom < 1.12 && e.timeStamp - geste.t0 < VIF))) return prendre(e);
    if (geste.tire && dy > dx) { // la jointure entre la pizza et la fiche, ou la fiche elle-même
      if (e.clientY < geste.y0 && !versQ && q === 0) { doigts.delete(e.pointerId); geste = null; return; } // déjà en haut : rien
      doigts.clear(); Object.assign(geste, { mode: 'tirer', y: e.clientY, q0: versQ, traces: [[e.timeStamp, q]] }); vq = 0; tenir(e); etendre(true); return;
    }
    if (!doigts.has(e.pointerId)) { geste = null; return; }
    geste.mode = 'tourner'; tenir(e); Object.assign(doigts.get(e.pointerId), { x: e.clientX, y: e.clientY, t: e.timeStamp }); return;
  }
  if (geste.mode === 'passer') { if (e.pointerId !== geste.id || reduit) return; roue.suivre((geste.x - e.clientX) / (g.pas * g.rayon), e.timeStamp); geste.x = e.clientX; return reveiller(); }
  if (geste.mode === 'tirer') {
    if (e.pointerId !== geste.id) return; q = Math.min(1, Math.max(0, q + (e.clientY - geste.y) / g.course)); geste.y = e.clientY; const T = geste.traces; T.push([e.timeStamp, q]); while (T.length > 2 && e.timeStamp - T[0][0] > 90) T.shift();
    cadre(); if (essai || !vive) dessiner(); return reveiller();
  }
  const d = doigts.get(e.pointerId); if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y, dt = Math.max(4, e.timeStamp - d.t) / 1000; Object.assign(d, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  if (doigts.size === 1) { // le bord proche suit le doigt
    const da = dx / (g.rayon * vue.zoom); vue.angle += da; vue.va = vue.va * 0.5 + (da / dt) * 0.5; vue.pente = vue.versPente = Math.min(PENTE_MAX, Math.max(0, vue.pente - dy / g.rayon * 0.75));
  } else if (doigts.size === 2) { vue.zoom = vue.versZoom = Math.min(ZOOM_MAX, Math.max(0.9, zoom0 * distance() / ecart)); }
  reveiller();
});
const lacher = (e) => {
  if (geste?.mode === 'passer') { if (e.pointerId !== geste.id) return; const dx = e.clientX - geste.x0; geste = null; avale = performance.now(); if (!reduit) { roue.lacher(e.timeStamp); reveiller(); } else if (Math.abs(dx) > 40 && e.type === 'pointerup') passer(dx < 0 ? 1 : -1); return; }
  if (geste?.mode === 'tirer') {
    if (e.pointerId !== geste.id) return; const T = geste.traces, [t0, a] = T[0], [t1, b] = T[T.length - 1], { q0 } = geste; geste = null; avale = performance.now(); vq = e.timeStamp - t1 > 80 || t1 - t0 < 8 ? 0 : (b - a) / (t1 - t0) * 1000;
    const vise = q + vq * 0.15; enEntier(q0 ? vise > 0.72 : vise > 0.28); if (q === versQ) { vq = 0; if (!q) etendre(false); } return;
  }
  if (geste && !geste.mode && e.pointerId === geste.id && geste.dessus && e.type === 'pointerup' && e.timeStamp - geste.t0 < 350 && tirable()) { doigts.clear(); geste = null; return enEntier(!versQ); } // un toucher : en entier, et retour
  const d = doigts.get(e.pointerId); doigts.delete(e.pointerId); if (!doigts.size) geste = null; if (!d) return;
  if (e.timeStamp - d.t > 80) vue.va = 0; vue.va = Math.max(-9, Math.min(9, reduit ? 0 : vue.va)); if (vue.versZoom < 1) vue.versZoom = 1; if (doigts.size) vue.va = 0; reveiller();
};
addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
detail.addEventListener('click', (e) => { if (performance.now() - avale < 300 && e.detail) { e.preventDefault(); e.stopPropagation(); } }, true); // un glissement parti d'un bouton n'appuie pas dessus
$('#avant').onclick = () => passer(-1); $('#apres').onclick = () => passer(1);
scene.addEventListener('wheel', (e) => { e.preventDefault(); if (!vive) return; vue.versZoom = Math.min(ZOOM_MAX, Math.max(1, vue.versZoom * Math.exp(-e.deltaY * 0.0015))); reveiller(); }, { passive: false });
addEventListener('keydown', (e) => {
  if (panier.ouvert) return;
  if (!ouverte) { if (e.key === 'Escape' && style) location.hash = ''; return; }
  if (e.key === 'Escape') return (versQ ? (enEntier(false), true) : atelier.fermer()) || revenir();
  const cote = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (cote && !e.shiftKey && !atelier.ouvert) { e.preventDefault(); return passer(cote); } if (!vive) return; // avec Maj, les flèches la font tourner
  if (cote) vue.va = 2.4 * cote; else if (e.key === 'ArrowUp') vue.versPente = Math.min(PENTE_MAX, vue.versPente + 0.2); else if (e.key === 'ArrowDown') vue.versPente = Math.max(0, vue.versPente - 0.2); else return;
  e.preventDefault(); reveiller();
});
document.addEventListener('gesturestart', (e) => e.preventDefault()); addEventListener('dragstart', (e) => e.preventDefault());

/* ---------- d'une vue à l'autre ---------- */
const revenir = () => { if (dedans) history.back(); else location.hash = `#${style.id}`; };
$('.retour').onclick = revenir;
etal.addEventListener('click', (e) => { if (e.target.closest('a')) dedans = true; });
async function router() {
  const [s, id] = location.hash.slice(1).split('/'); const voulu = STYLES.find((x) => x.id === s);
  panier.fermer();
  if (!voulu) { if (ouverte) fermer(); style = null; caisse.hidden = true; catalogue.hidden = true; sommaire.hidden = false; document.title = PAGE.titre; peindreHaut('#0b0a09'); accueillir(); return; }
  sommaire.hidden = true; catalogue.hidden = false; if (style !== voulu) { etaler(voulu); habillerCaisse(voulu.vitrine); }
  if (CARTE.some((r) => r.id === id)) return ouvrir(id, dedans ? etal.querySelector(`[data-id=${id}] .plat`) : null);
  if (ouverte) fermer(); else { peindreHaut(voulu.haut(voulu.vitrine)); document.title = nomDe(voulu.nom); }
}
let attente = 0; addEventListener('resize', () => { cancelAnimationFrame(attente); attente = requestAnimationFrame(() => { if (!ouverte) return; egaliser(CARTE.find((x) => x.id === ouverte)); mesurer(); dessiner(); }); });
addEventListener('hashchange', router);
document.fonts.addEventListener('loadingdone', () => { if (!ouverte || roule || atelier.ouvert) return; egale = ''; egaliser(CARTE.find((x) => x.id === ouverte)); mesurer(); dessiner(); }); // les lettres définitives n'ont pas la même largeur
window.__catalogue = { STYLES, CARTE, vue, roue, prete, avancer, dessiner, get etat() { return { style: style?.id, ouverte, vive, tourne, roule, g, q }; }, get moteur() { return moteur; } };
router();
