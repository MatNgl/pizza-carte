import './style.css';
import { CARTE, FAMILLES, N, modulo } from './carte.js';
import { creerFamilles } from './familles.js';
import { STYLES } from './styles/index.js';
import { doux, entiere, estLarge, rangee } from './styles/commun.js';
import { creerRoue } from './roue.js';
import { creerTexte, listeEcrite, prixEcrit } from './texte.js';
import { fondre } from './couleur.js';
import { peindreHaut } from './haut.js';
import { creerSommaire, teindre, PAGE } from './sommaire.js';
import { creerPanier, RANGEE } from './panier.js';
import { creerAtelier } from './atelier.js';
import { tirer } from './versions.js';
import { ajuster, nomDe } from '../../src/commun/resto.js';
import { surTable } from '../../src/commun/table.js';
import '../../src/commun/table.css';
import { placeEnseigne } from './familles.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const essai = params.has('essai'); // horloge à la main, pour les contrôles automatiques
const reduit = params.has('calme') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const tactile = matchMedia('(pointer: coarse)').matches;
const rad = Math.PI / 180;
tirer(params);

const site = $('#site'), sommaire = $('#sommaire'), canvas = $('#ciel'), mer = $('#mer'), eclats = $('.eclats'), poignee = $('.poignee'), fixes = $('#fixes'), enseigne = $('.enseigne');
const roue = creerRoue(0);
const table = surTable('../'); let sur = null; site.append(table.el); // « Sur ma table », sous le menu des familles
let style = null, texte = null, fond = null, extra = null, decor = null; // l'univers ouvert
let moteur = null, creerFond = null, g = null;
let maree = 0;       // 0 : le verre est sous l'écran ; 1 : en place (à l'ouverture seulement)
let entree = false;  // la première pizza est en train d'arriver
let pret = false, finesse = 1;
let dprMax = 2;      // au-delà, l'œil ne voit rien de plus et la mémoire du téléphone double
let secours = false, pannes = 0; // après trois pannes, on n'insiste plus.  carte graphique réinitialisée : les images fixes prennent le relais, le temps de tout relire

/* ---------- mesures ---------- */
function mesurer() {
  const W = innerWidth, H = document.documentElement.clientHeight;
  rangee.haut = !panier.actif ? 0 : estLarge(W, H) || H < 620 ? RANGEE.large : RANGEE.haute;
  const place = mer.style.transform; mer.style.transform = 'none'; if (texte) texte.degager(0); g = style.composer(W, H); g.pas ??= 2.1 * g.rayon; // écart entre deux centres, en px
  const s = document.documentElement.style; const px = (k, v) => s.setProperty(k, `${v}px`);
  px('--horizon', g.horizon); px('--marge', g.marge); px('--haut', g.haut); px('--bas', g.bas);
  px('--cote', g.carte ? (W - g.carte[0]) / 2 : 0); px('--sous', g.carte ? g.carte[1] : 0);
  g.mesure = texte.mesurer(g.texte);
  mer.style.transform = place;
  const e = enseigne.getBoundingClientRect(); g.enseigne = { x: e.left + e.width / 2, y: e.top + e.height / 2, z: e.width / 2, w: e.height / 2 };
  g.repos = { rayon: g.rayon, cx: g.cx, cy: g.cy, pas: g.pas }; if (g.large) zoom.z = zoom.v = zoom.cible = 0; poignee.hidden = g.large;
  g.plein = g.large ? null : entiere(g, { corps: g.mesure.corps, haut: poignee.offsetHeight, sol: parseFloat(getComputedStyle(poignee).scrollMarginBottom) || 0 });
  mesurerFiche();
  if (moteur) { g.dpr = Math.min(devicePixelRatio || 1, dprMax) * finesse; moteur.taille(W, H, g.dpr); }
  cadrer();
}
/** Place la vue entre la fiche (zoom 0) et la pizza entière (zoom 1). */
const zoom = { z: 0, v: 0, cible: 0, tenu: false };
function cadrer() {
  const z = zoom.z, c = compo.z; g.z = Math.max(z, c); g.rayon = g.repos.rayon; g.cx = g.repos.cx; g.cy = g.repos.cy; g.pas = g.repos.pas;
  if (g.plein) { g.rayon = g.repos.rayon + (g.plein.rayon - g.repos.rayon) * z; g.cy = g.repos.cy + (g.plein.cy - g.repos.cy) * z; g.pas = g.repos.pas * g.rayon / g.repos.rayon; }
  if (c) { // « Personnaliser » : la pizza se range tout entière au-dessus de la fiche (à côté, sur grand écran), les voisines s'écartent
    const m = (a, b) => a + (b - a) * c, { rayon, cx, cy } = compo.g; g.rayon = m(g.rayon, rayon); g.cx = m(g.cx, cx); g.cy = m(g.cy, cy); g.pas = m(g.pas, g.W + 2.4 * rayon);
    fiche.style.translate = c >= 1 ? '' : g.large ? `${(1 - c) * 104}% 0` : `0 ${(1 - c) * 104}%`;
  }
  const seul = Math.max(0, 1 - Math.max(z, c) * 1.6); enseigne.style.opacity = z || c ? seul.toFixed(3) : ''; enseigne.style.visibility = seul ? '' : 'hidden';
  const chute = g.plein?.chute ?? 0; site.classList.toggle('zoom', z !== 0);
  texte.degager(z, chute, g.plein ? g.horizon + chute + poignee.offsetHeight - g.mesure.nomHaut : 0); $('.verre').style.transform = eclats.style.transform = poignee.style.transform = z ? `translateY(${(z * chute).toFixed(2)}px)` : '';
  eclats.style.opacity = z ? seul.toFixed(3) : '';
  if (moteur) { moteur.cadrer(g); fond.cadrer(g); extra?.cadrer(g); }
  for (const im of fixes.children) Object.assign(im.style, { left: `${g.cx}px`, top: `${g.cy}px`, width: `${g.rayon * 2.2}px`, height: `${g.rayon * 2.2}px` });
}

/* ---------- une image ---------- */
let derniers = [];
function peindre() {
  if (!style || !g) return; if (roue.cible) entree = false; // on est parti ailleurs avant la fin de l'arrivée
  const { p } = roue; const k0 = Math.floor(p + 1e-6); const f = Math.max(0, p - k0);
  const A = CARTE[modulo(k0)], B = CARTE[modulo(k0 + 1)];
  const vus = []; const pasR = g.pas / g.rayon; const portee = Math.max(g.cx, g.W - g.cx) / g.rayon + 1.15;
  for (let k = Math.ceil(p - portee / pasR); k <= p + portee / pasR; k++) {
    if (entree && k !== 0) continue;
    const r = CARTE[modulo(k)]; const x = (k - p) * pasR; // en rayons
    vus.push({ id: r.id, k, x, dx: x * g.rayon, angle: r.angle * rad - x, loin: Math.abs(k - p), couleur: style.rond(r.id) }); // sans patinage : angle = distance / rayon
  }
  let liste = vus;
  if (reduit) { const n = Math.round(p); const r = CARTE[modulo(n)]; liste = [{ id: r.id, k: n, x: 0, dx: 0, angle: r.angle * rad, loin: 0, couleur: style.rond(r.id) }]; }
  const proches = [...liste].sort((a, b) => a.loin - b.loin).slice(0, 3);
  derniers = liste;
  const nuit = style.penombre ?? 0.1; for (const v of liste) v.jour = 1 - nuit * doux(v.loin);
  if (moteur && !secours) {
    const voile = reduit ? doux(Math.abs(1 - 2 * f)) : 1; canvas.style.opacity = voile === 1 ? '' : voile;
    const places = proches.map((v) => ({ id: v.id, x: g.cx + v.dx, y: g.cy, loin: v.loin, angle: v.angle }));
    fond.poser(places); extra?.poser(places); moteur.dessiner(liste);
  } else [...fixes.children].forEach((im, i) => { const o = i === modulo(k0) ? 1 - f : i === modulo(k0 + 1) ? f : 0; if (o && !im.src) im.src = im.dataset.src; im.style.opacity = o; });
  decor?.(proches, g);
  const a = entree ? CARTE[0] : A, b = entree ? CARTE[0] : B;
  for (const k in style.teintes) site.style.setProperty(k, fondre(style.teintes[k](a.id), style.teintes[k](b.id), f));
  const plonge = Math.max(1 - maree, compo.z); mer.style.transform = maree >= 1 && !compo.z ? '' : `translateY(${(plonge * (g.H - g.horizon + 20)).toFixed(1)}px)`;
  texte.poser(entree ? 0 : p, leve); texte.reperer(entree ? 0 : p, doux(leve * 1.4 - 0.4));
  const ici = CARTE[entree ? 0 : modulo(Math.round(p))]; peindreHaut(style.haut(ici.id)); if (secours) site.style.background = style.haut(ici.id); panier.brancher($('#mer .rangee'), ici, auCentre); perso.hidden = !panier.actif || !ici.supplements.length; familles.montrer(ici.famille); if (sur !== ici.id) { sur = ici.id; table.montrer(ici.id, ici.nom); }
}

/* ---------- horloge : elle s'arrête dès que rien ne bouge ---------- */
let leve = 0, vMaree = 0, tourne = false, dernier = 0, vp = 0, avantP = 0, lents = 0;
function avancer(dt) {
  let vif = roue.avancer(dt);
  const v = (roue.p - avantP) / dt; avantP = roue.p; const acc = (v - vp) / dt; vp = v;
  if (moteur && !reduit) for (const z of moteur.pretes.values()) if (z.herbes(Math.max(-90, Math.min(90, acc * g.pas / g.rayon)), dt)) vif = true;
  if (entree && !roue.tenue && roue.p > -0.12) entree = roue.p < 0 || roue.v !== 0;
  if (pret && roue.p > -0.2 && (maree < 1 || leve < 1)) {
    if (reduit) { maree = 1; leve = Math.min(1, leve + dt * 2.5); } else {
      vMaree += (-60 * (maree - 1) - 11 * vMaree) * dt; maree += vMaree * dt; if (Math.abs(maree - 1) < 0.0008 && Math.abs(vMaree) < 0.01) { maree = 1; vMaree = 0; }
      if (maree > 0.55) leve = Math.min(1, leve + dt / 1.05);
    }
    vif = true;
  }
  if (compo.z !== compo.cible || compo.v) {
    if (reduit) { compo.z = compo.cible; compo.v = 0; } else for (let i = 0; i < 4; i++) { compo.v += (-170 * (compo.z - compo.cible) - 26 * compo.v) * dt / 4; compo.z += compo.v * dt / 4; }
    if (Math.abs(compo.z - compo.cible) < 0.0008 && Math.abs(compo.v) < 0.01) { compo.z = compo.cible; compo.v = 0; if (!compo.z) ranger(); }
    cadrer(); vif = true;
  }
  if (moteur) for (const x of moteur.pretes.values()) if (x.bouger(dt)) vif = true; // des ingrédients tombent ou s'en vont
  if (!zoom.tenu && (zoom.z !== zoom.cible || zoom.v)) {
    if (reduit) { zoom.z = zoom.cible; zoom.v = 0; } else for (let i = 0; i < 4; i++) { zoom.v += (-190 * (zoom.z - zoom.cible) - 24 * zoom.v) * dt / 4; zoom.z += zoom.v * dt / 4; }
    if (Math.abs(zoom.z - zoom.cible) < 0.0006 && Math.abs(zoom.v) < 0.01) { zoom.z = zoom.cible; zoom.v = 0; }
    cadrer(); vif = true;
  }
  peindre();
  return vif;
}
function boucle(t) {
  if (!tourne || !style) { tourne = false; return; }
  const brut = dernier ? t - dernier : 16.7; dernier = t;
  // téléphone à la peine : on baisse la finesse d'un cran plutôt que de saccader
  if (brut < 250) { lents = brut > 24 ? lents + 1 : Math.max(0, lents - 0.5); if (lents > 24 && finesse > 0.6) { finesse *= 0.82; lents = 0; mesurer(); } }
  if (avancer(Math.min(brut, 50) / 1000)) requestAnimationFrame(boucle); else { tourne = false; dire(); approcher(); }
}
function reveiller() { if (tourne || essai || !g || !pret) return; tourne = true; dernier = 0; requestAnimationFrame(boucle); }
let dit = '';
function dire() {
  const r = CARTE[modulo(roue.cible)]; if (dit === r.id) return; dit = r.id;
  $('#annonce').textContent = `${r.nom}, ${prixEcrit(r.prix)}. ${listeEcrite(r)}.`;
}

/* ---------- gestes ---------- */
const disponible = (k) => !moteur || secours || moteur.pretes.has(CARTE[modulo(k)].id);
// Le mode commande : la même roue, avec un bouton dans la fiche et un panier. La fiche se remesure, la pizza ne bouge pas.
const servir = (oui) => { site.classList.toggle('vente', oui); atelier.activer(oui); if (style && g) { mesurer(); peindre(); } };
const auCentre = () => g && { x: g.cx, y: g.cy, r: g.rayon };

/* ---------- « Personnaliser » : la fiche laisse la place aux ingrédients, la pizza se montre en entier et change sous les yeux ---------- */
const detail = $('#detail'), fiche = $('#detail .fiche'), perso = $('#perso');
const compo = { z: 0, v: 0, cible: 0, g: null }; // z : 0, la roue ; 1, l'atelier est ouvert
const courante = () => CARTE[modulo(roue.cible)];
/** La place de la pizza quand l'atelier est ouvert : ce que la fiche laisse libre. */
function mesurerFiche() {
  if (detail.hidden) return; detail.classList.toggle('long', fiche.scrollHeight > fiche.clientHeight + 1); const { W, H } = g, l = fiche.offsetWidth, h = fiche.offsetHeight;
  compo.g = g.large ? { rayon: Math.min((W - l) * 0.41, H * 0.41), cx: (W - l) / 2, cy: H / 2 } : { rayon: Math.min(W * 0.41, (H - h) * 0.45), cx: W / 2, cy: (H - h) / 2 };
}
const atelier = creerAtelier({ detail,
  changer: async (choix) => { panier.repeindre($('#detail .rangee')); await recomposer(choix); },
  ouvrirFermer: (oui) => { if (!oui) fermerAtelier(); } });
async function recomposer(choix, dUnCoup = false) {
  const p = moteur?.pretes.get(courante().id); if (!p) return;
  try { await p.composer(choix); } catch (e) { console.warn('à la carte', e); return; }
  if (reduit || dUnCoup) { p.finir(); peindre(); } else reveiller();
}
const composee = { cle: () => atelier.cle(), compte: (n) => atelier.compte(n), photo() { // la vraie photo de la pizza telle qu'on l'a composée
  const { id } = courante(), p = !secours && moteur?.pretes.get(id); if (!p) return null; p.finir(); const image = moteur.photo(id, 176); cadrer(); peindre(); return image; } };
function ouvrirAtelier() {
  if (!pret || !style || compo.cible) return; const r = courante(); if (roue.p !== roue.cible) { roue.p = roue.cible; roue.v = 0; } entree = false; zoom.z = zoom.v = zoom.cible = 0; poignee.setAttribute('aria-expanded', true);
  detail.dataset.style = style.id; teindre(detail, style, r.id); $('#detail .titre').textContent = r.nom; detail.hidden = false; fiche.scrollTop = 0;
  atelier.recevoir(r); atelier.activer(true); panier.brancher($('#detail .rangee'), r, auCentre, composee); $('#composer').click(); panier.repeindre($('#detail .rangee'));
  compo.cible = 1; mer.inert = true; site.classList.add('atelier'); mesurer(); $('#detail .titre').focus({ preventScroll: true }); peindre(); reveiller();
}
/** La pizza redevient celle de la carte, et la roue reprend sa place. */
function fermerAtelier() { if (!compo.cible) return; compo.cible = 0; mer.inert = false; site.classList.remove('atelier'); reveiller(); perso.focus({ preventScroll: true }); }
function ranger() { detail.hidden = true; fiche.style.translate = ''; }
perso.onclick = ouvrirAtelier;

const panier = creerPanier({ hote: site, reduit, changer: servir }); servir(panier.actif);
let doigt = null, x0 = 0, parcouru = 0;
let tirage = null; // un geste vers le haut ou le bas : la fiche descend et laisse la place à la pizza, ou remonte. { x, y } au départ ; puis { y, de, traces } quand elle suit le doigt
const BORD = 24; // laissé au geste « retour » de l'iPhone
let lancee = false; // elle roulait quand on l'a touchée : le doigt l'attrape, il ne l'agrandit pas
site.addEventListener('pointerdown', (e) => {
  if (doigt === null) { parcouru = 0; lancee = Math.abs(roue.p - roue.cible) > 0.02; }
  if (!pret || !style || compo.cible || doigt !== null || e.button > 0 || e.target.closest('a, button:not(.poignee), #comptoir') || (e.pointerType === 'touch' && e.clientX < BORD)) return;
  doigt = e.pointerId; x0 = e.clientX; entree = false; roue.saisir(e.timeStamp); tirage = g.plein && !lancee ? { x: e.clientX, y: e.clientY, traces: null } : null; document.body.classList.add('tenue');
  try { site.setPointerCapture(doigt); } catch { /* pointeur déjà parti */ }
});
addEventListener('pointermove', (e) => {
  if (e.pointerId !== doigt) return;
  if (tirage?.traces) {
    zoom.z = Math.min(1, Math.max(0, zoom.z + (e.clientY - tirage.y) / g.plein.chute)); tirage.y = e.clientY; const T = tirage.traces; T.push([e.timeStamp, zoom.z]); while (T.length > 2 && e.timeStamp - T[0][0] > 90) T.shift();
    cadrer(); if (essai) peindre(); return reveiller();
  }
  if (tirage) {
    const dx = Math.abs(e.clientX - tirage.x), dy = e.clientY - tirage.y;
    if (Math.abs(dy) > 7 && Math.abs(dy) > dx * 1.2) {
      parcouru = 99; if (dy > 0 === !zoom.cible) { roue.lacher(e.timeStamp + 999); zoom.tenu = true; zoom.v = 0; tirage = { y: e.clientY, de: zoom.cible, traces: [[e.timeStamp, zoom.z]] }; return reveiller(); }
      tirage = null; // déjà en haut, ou déjà en bas : rien
    } else if (dx > 9) tirage = null;
  }
  parcouru += Math.abs(e.clientX - x0); let dp = -(e.clientX - x0) / g.pas; x0 = e.clientX;
  const vers = dp > 0 ? Math.floor(roue.p + 1e-6) + 1 : Math.ceil(roue.p - 1e-6) - 1;
  if (!disponible(vers)) dp *= 0.12; // la voisine n'est pas encore là : la roue résiste
  roue.suivre(dp, e.timeStamp); reveiller();
});
const lacher = (e) => {
  if (e.pointerId !== doigt) return;
  doigt = null; document.body.classList.remove('tenue'); const t = tirage?.traces; const { de } = tirage ?? {}; tirage = null;
  if (t) {
    const [t0, a] = t[0], [t1, b] = t[t.length - 1]; zoom.tenu = false; zoom.v = e.timeStamp - t1 > 80 || t1 - t0 < 8 ? 0 : (b - a) / (t1 - t0) * 1000; const vise = zoom.z + zoom.v * 0.15; return agrandir(de ? vise > 0.72 : vise > 0.28);
  }
  roue.lacher(e.timeStamp);
  if (!disponible(roue.cible)) roue.cible = Math.round(roue.p);
  reveiller(); approcher();
};
addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
/** Va au premier produit d'une famille : la roue saute au plus près, puis il arrive en roulant, du côté où il est. */
const familles = creerFamilles(async (f) => {
  if (!pret || !style || compo.cible || roue.tenue || CARTE[modulo(roue.cible)].famille === f.id) return; const k = CARTE.indexOf(f.produits[0]), d = modulo(k - roue.cible), sens = d <= N / 2 ? 1 : -1, but = roue.cible + (sens > 0 ? d : d - N); entree = false; const moi = ++saut;
  if (moteur && !secours) { try { await moteur.charger(CARTE[k]); } catch { return; } if (moi !== saut || !style) return; }
  if (reduit) { roue.p = roue.cible = but; } else { roue.p = avantP = but - sens; vp = 0; roue.cible = but; } reveiller(); if (essai) peindre(); approcher();
}); let saut = 0; site.append(familles.el);
const pas = (n) => { if (!pret || !style || compo.cible || roue.tenue || !disponible(roue.cible + n)) return; entree = false; roue.pas(n); reveiller(); approcher(); };
const agrandir = (oui) => { if (!pret || !style || !g.plein) return; zoom.cible = oui ? 1 : 0; poignee.setAttribute('aria-expanded', !oui); reveiller(); };
/** Quelle pizza est sous le doigt ? */
const surVerre = (x, y) => { const r = $('.verre').getBoundingClientRect(); return !zoom.cible && x >= r.left && x <= r.right && y >= r.top; };
const touchee = (x, y) => surVerre(x, y) ? undefined : derniers.filter((v) => Math.hypot(x - g.cx - v.dx, y - g.cy) < g.rayon * 1.05).sort((a, b) => a.loin - b.loin)[0];
// Un toucher sans glisser : une voisine arrive en roulant ; celle du centre s'agrandit (téléphone), un second toucher la range.
site.addEventListener('click', (e) => {
  if (!pret || !style || compo.cible || e.target.closest('a, button, #comptoir') || parcouru > 8) return;
  const v = touchee(e.clientX, e.clientY);
  if (v && v.k !== roue.cible) pas(v.k - roue.cible); else if (lancee) return; else if (zoom.cible) agrandir(false); else if (v) agrandir(true);
});
site.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || doigt !== null || !g || !style || compo.cible) return; const v = touchee(e.clientX, e.clientY); site.classList.toggle('voisine', !!v && v.k !== roue.cible); });
addEventListener('keydown', (e) => { if (panier.ouvert) return; if (e.key === 'Escape' && compo.cible) atelier.fermer(); else if (e.key === 'ArrowRight') pas(1); else if (e.key === 'ArrowLeft') pas(-1); else if (e.key === 'Escape' && zoom.cible) agrandir(false); else if (e.key === 'Escape' && style) location.hash = ''; });
$('#avant').onclick = () => pas(-1); $('#apres').onclick = () => pas(1); poignee.onclick = () => { if (parcouru < 9) agrandir(!zoom.cible); };
// la page ne défile ni ne rebondit ; le bord gauche reste au système
let bord = false;
addEventListener('touchstart', (e) => { bord = e.touches[0].clientX < BORD; }, { passive: true });
document.addEventListener('touchmove', (e) => { if (!bord && e.cancelable && !e.target.closest?.('.defile')) e.preventDefault(); }, { passive: false });
addEventListener('contextmenu', (e) => tactile && e.preventDefault());
addEventListener('dragstart', (e) => e.preventDefault());

/* ---------- ouvrir un style, revenir au choix ---------- */
const IMG = `${import.meta.env.BASE_URL}img/`;
const accueillir = () => {
  if (location.hash === '#commande' || location.hash === '#carte') panier.regler(location.hash === '#commande'); // l'accueil d'une autre collection a déjà choisi
  peindreAccueil(panier.actif);
};
const peindreAccueil = creerSommaire(sommaire, { commander: (oui) => panier.regler(oui) });
let tour = 0;
async function router() {
  const voulu = STYLES.find((s) => s.id === location.hash.slice(1)); const moi = ++tour;
  panier.fermer(); atelier.fermer(); compo.z = compo.v = 0; ranger();
  if (!voulu) { style = null; pret = false; site.hidden = true; sommaire.hidden = false; document.title = PAGE.titre; peindreHaut('#0b0a09'); accueillir(); return; }
  pret = false; style = null; sommaire.hidden = true; site.hidden = false; document.body.classList.toggle('attend', true);
  site.dataset.style = voulu.id; document.title = enseigne.textContent = nomDe(voulu.nom); ajuster(enseigne, placeEnseigne); peindreHaut(voulu.haut(CARTE[0].id));
  site.style.background = voulu.haut(CARTE[0].id); mer.style.transform = 'translateY(200%)'; canvas.style.visibility = 'hidden';
  await Promise.all([document.fonts.load(voulu.police).catch(() => {}), document.fonts.ready.catch(() => {}), moteurPret]);
  if (moteur) await moteur.charger(CARTE[0]).catch(() => {});
  if (moi !== tour) return;
  const lettres = creerTexte($('.texte'), voulu, { reduit }); // toutes les polices du style avant de mesurer, sinon les largeurs sont fausses
  const polices = ['.noms', '.garnitures', '.prix', '.enseigne'].map((s) => { const c = getComputedStyle($(s)); return document.fonts.load(`${c.fontStyle} ${c.fontWeight} 20px ${c.fontFamily}`, 'Aé€').catch(() => {}); });
  await Promise.race([Promise.all(polices), new Promise((f) => setTimeout(f, 2500))]);
  if (moi !== tour) return;
  style = voulu; texte = lettres; eclats.textContent = ''; decor = style.decor?.(eclats) ?? null; dit = '';
  if (moteur) { fond = creerFond(style); extra = style.monter?.(fond) ?? null; moteur.habiller(fond, style.lumiere); }
  zoom.z = zoom.v = zoom.cible = 0; zoom.tenu = false; tirage = null; poignee.setAttribute('aria-expanded', true); roue.tenue = false; roue.v = 0; roue.cible = 0; doigt = null; entree = !!moteur && !reduit; roue.p = avantP = entree ? -1 : 0; vp = 0; maree = moteur && !reduit ? 0 : 1; leve = vMaree = 0;
  mesurer(); peindre(); canvas.style.visibility = ''; pret = true; if (!essai) reveiller(); approcher();
}
async function preparer() {
  let ok = !params.has('fixe') && !!document.createElement('canvas').getContext('webgl2');
  if (ok) {
    try {
      const [m, f] = await Promise.all([import('./scene/moteur.js'), import('./scene/fond.js')]);
      creerFond = f.creerFond; moteur = m.creerMoteur(canvas, { transparent: true, ombre: tactile ? 1536 : 2048, plafond: tactile ? 1024 : undefined, surPerte: enPanne, surRetour: () => approcher() });
      await moteur.charger(CARTE[0]);
    } catch (e) { console.warn('3D indisponible', e); moteur = null; ok = false; }
  }
  if (!ok) {
    moteur = null; montrerImages(); await Promise.all([...fixes.children].map((im) => { im.src = im.dataset.src; return im.decode().catch(() => {}); }));
    window.__toutPret = true; return;
  }
  approcher();
}
const montrerImages = () => {
  if (!fixes.children.length) for (const r of CARTE) { const im = new Image(); im.alt = ''; im.dataset.src = `${IMG}${r.id}.webp`; fixes.append(im); }
  canvas.hidden = true; fixes.hidden = false; if (g) cadrer();
};

/* ---------- ce qui reste en mémoire : la pizza courante et ses voisines ---------- */
const PORTEE = tactile ? 2 : Math.min(4, N); // sur téléphone, deux de chaque côté ; sur ordinateur, quatre
const ecart = (i) => { const d = modulo(i - roue.cible); return Math.min(d, N - d); };
let charge = false, encore = false;
/** Charge les voisines, la plus proche d'abord, puis rend la mémoire des plus lointaines. */
async function approcher() {
  if (!moteur || moteur.perdu || pannes > 2) return; if (charge) { encore = true; return; } charge = true;
  do {
    encore = false; let rate = false;
    for (const i of [...Array(N).keys()].filter((i) => ecart(i) <= PORTEE).sort((a, b) => ecart(a) - ecart(b))) {
      if (moteur.pretes.has(CARTE[i].id)) continue;
      try { await moteur.charger(CARTE[i]); if (compo.cible && CARTE[i] === courante()) await recomposer(atelier.choix, true); } catch { if (moteur.perdu) break; rate = true; }
      if (secours && [-1, 0, 1].every((d) => moteur.pretes.has(CARTE[modulo(roue.cible + d)].id))) { secours = false; canvas.hidden = false; fixes.hidden = true; mesurer(); }
      if (style) { peindre(); reveiller(); } if (encore) break;
    }
    if (rate && !encore) { await new Promise((f) => setTimeout(f, 3000)); encore = true; } // le réseau hoquette
  } while (encore && !moteur.perdu);
  charge = false; if (moteur.perdu) return; if (encore) return approcher();
  window.__toutPret = true; if (!tourne) moteur.garder(CARTE.filter((_, i) => ecart(i) <= PORTEE).map((r) => r.id));
}
function enPanne() { pannes++; secours = true; dprMax = 1.5; window.__toutPret = false; montrerImages(); if (style && g) { mesurer(); peindre(); } }
const moteurPret = preparer();
let attente = 0;
addEventListener('resize', () => { cancelAnimationFrame(attente); attente = requestAnimationFrame(() => { if (!style || !g) return; mesurer(); peindre(); }); });
addEventListener('hashchange', router);
window.__carte = { approcher, compo, atelier, STYLES, roue, zoom, cadrer, avancer, peindre, get g() { return g; }, get moteur() { return moteur; }, get etat() { return { maree, leve, entree, pret, tourne, style: style?.id }; }, CARTE };
router();
