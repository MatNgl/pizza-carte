// « Sur ma table » : la caméra s'ouvre dans la page et le plat se pose sur la table. Rien n'est enregistré ni envoyé.
import '@fontsource-variable/hanken-grotesk/wght.css';
import './table.css';
import { itemById, PREMIER } from '../data/carte.js';
import { photoUrl } from '../data/files.js';
import VERSIONS from '../commun/table.json';
import { RESTO } from '../commun/resto.js';
import { h } from '../ui/format.js';
import { creerSuivi, mul, tourner } from './suivi.js';

const p = itemById(new URLSearchParams(location.search).get('plat')) ?? PREMIER, reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
const svg = (d) => { const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; return s; };
document.title = `${p.name} sur ma table${RESTO ? ` | ${RESTO.nom}` : ''}`;

/* ---------- la page ---------- */
const canvas = h('canvas', { 'aria-label': `${p.name}, posé sur ce que montre la caméra` }), aide = h('p', { class: 'aide', role: 'status' }), message = h('p', { class: 'message', role: 'alert' });
const ouvrir = h('button', { type: 'button', class: 'ouvrir', onclick: () => demarrer() }, 'Ouvrir la caméra');
const retour = h('a', { class: 'rond retour', href: './index.html', 'aria-label': 'Revenir à la carte', onclick: (e) => { if (document.referrer.startsWith(location.origin) && history.length > 1) { e.preventDefault(); history.back(); } } }, svg('M20 12H4.5M11 5l-7 7 7 7'));
const accueil = h('section', { class: 'accueil' }, h('img', { src: photoUrl(p), alt: '', width: 720, height: 720 }), h('h1', {}, p.name, h('small', {}, 'sur votre table')), h('p', {}, 'Le plat se pose sur votre table, à sa vraie taille. Rien n’est enregistré ni envoyé.'), ouvrir, message);
const reposer = h('button', { type: 'button', class: 'reposer', hidden: true, 'aria-label': 'Reposer le plat ailleurs', onclick: () => viser() }, svg('M4 12a8 8 0 1 0 2.600-5.900M4 4.500V9h4.500'), 'Reposer');
const jauge = h('div', { class: 'jauge', hidden: true, 'aria-hidden': 'true' }), taille = h('button', { type: 'button', class: 'taille', hidden: true, 'aria-label': 'Montrer la règle', onclick: () => { regleJusqua = performance.now() + 7000; } }); jauge.innerHTML = '<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="54"/><circle cx="60" cy="60" r="54" pathLength="100"/></svg><i></i>';
document.getElementById('app').replaceWith(h('main', {}, canvas, jauge, retour, aide, h('div', { class: 'bas' }, taille, reposer), accueil));

/* ---------- le téléphone : son sens, son image ---------- */
const DROIT = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]; let gyro = null, corpsTel = null; // l'écran regarde vers nous, la caméra à l'opposé
const orienter = (e) => {
  if (e.beta === null || e.alpha === null) return; const r = Math.PI / 360, [a, b, c] = [e.beta * r, e.alpha * r, -e.gamma * r], [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  const q = [sa * cb * cc + ca * sb * sc, ca * sb * cc - sa * cb * sc, ca * cb * sc - sa * sb * cc, ca * cb * cc + sa * sb * sc], o = -(screen.orientation?.angle ?? window.orientation ?? 0) * r; corpsTel = mul(q, DROIT); gyro = mul(corpsTel, [0, 0, Math.sin(o), Math.cos(o)]); suivi?.capter(e.timeStamp / 1000, gyro);
};
const secouer = ({ acceleration: a, timeStamp: t }) => { if (a && a.x !== null && corpsTel) suivi?.accelerer(t / 1000, tourner(corpsTel, [a.x, a.y, a.z])); };
const video = h('video', { playsinline: true, muted: true }); video.muted = true; video.playsInline = true;
const petit = document.createElement('canvas'), crayon = petit.getContext('2d', { willReadFrequently: true }); 
let scene = null, suivi = null, gris = null, clarte = 130, pose = false, chute = 1, regleJusqua = 0, depart = 0, lisse = 0, place = null; const main0 = () => ({ cap: 0, pente: 0, versPente: 0, elan: 0, axe: [1, 0], k: 1 }); let tenue = main0();

async function demarrer() {
  message.textContent = ''; ouvrir.disabled = true; ouvrir.textContent = 'Un instant…';
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Absent' });
    const permis = globalThis.DeviceOrientationEvent?.requestPermission?.().catch(() => 'denied'); // l'iPhone ne le demande que pendant un toucher
    const chargement = import('./scene.js').then(async ({ creerScene }) => { scene ??= creerScene(canvas); if (!scene.corps) await scene.charger(`${import.meta.env.BASE_URL}ar/${p.id}.glb?v=${VERSIONS[p.id]}`); });
    await permis; addEventListener('deviceorientation', orienter); addEventListener('devicemotion', secouer);
    video.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    await Promise.all([video.play(), chargement]); await new Promise((f) => setTimeout(f, 250)); // le temps d'une première mesure
    scene.fond(video); suivi = creerSuivi(); depart = performance.now(); dimensionner(); accueil.hidden = true; document.documentElement.classList.add('is-live'); viser(); suivant();
  } catch (e) {
    console.warn('Sur ma table', e?.name, e?.message); eteindre(); ouvrir.disabled = false; ouvrir.textContent = 'Réessayer';
    message.textContent = e?.name === 'NotAllowedError' ? 'La caméra est bloquée pour ce site. Autorisez-la dans les réglages du navigateur, puis réessayez.' : ['NotFoundError', 'OverconstrainedError', 'Absent'].includes(e?.name) ? 'Aucune caméra n’est disponible ici.' : e?.name === 'NotReadableError' ? 'La caméra est déjà utilisée par une autre application.' : 'Le plat n’a pas pu se charger. Vérifiez la connexion, puis réessayez.';
  }
}
const eteindre = () => { video.srcObject?.getTracks().forEach((t) => t.stop()); video.srcObject = null; removeEventListener('deviceorientation', orienter); removeEventListener('devicemotion', secouer); };
function dimensionner() { // au départ, et quand on tourne le téléphone
  if (!scene || !video.videoWidth) return; const L = innerWidth, H = innerHeight, k = 320 / Math.max(video.videoWidth, video.videoHeight), l = Math.round(video.videoWidth * k), haut = Math.round(video.videoHeight * k);
  if (petit.width !== l || petit.height !== haut) { petit.width = l; petit.height = haut; gris = new Float32Array(l * haut); } scene.taille(L, H);
}
/** Un pixel de l'écran, dans la petite image suivie : elle couvre l'écran et déborde d'un côté. */
const versImage = (x, y) => { const k = Math.max(innerWidth / petit.width, innerHeight / petit.height); return [petit.width / 2 + (x - innerWidth / 2) / k, petit.height / 2 + (y - innerHeight / 2) / k]; };

/* ---------- une image de la caméra ---------- */
const suivant = () => { if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(image); else requestAnimationFrame(image); };
let avant = 0;
function image(t) {
  if (!video.srcObject) return; const dt = Math.min(0.1, (t - avant) / 1000 || 0.03); avant = t; if (!petit.width || video.videoWidth / video.videoHeight > 1 !== petit.width > petit.height) { scene.fond(video); dimensionner(); }
  crayon.drawImage(video, 0, 0, petit.width, petit.height); const { data } = crayon.getImageData(0, 0, petit.width, petit.height); let somme = 0; for (let i = 0, j = 0; i < gris.length; i++, j += 4) somme += gris[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]; clarte = somme / gris.length;
  const vue = suivi.avancer(gris.slice(), petit.width, petit.height, t / 1000), g = scene.plat, { p, q } = vue; scene.cadrer(suivi.focale.f, petit.width, petit.height);
  if (!pose) { // on mesure la distance à la table, puis le plat se pose là où l'on vise
    const attente = performance.now() - depart, connue = suivi.mesure, X = suivi.surTable(...versImage(innerWidth / 2, innerHeight * 0.5), 3); jauge.style.setProperty('--fait', connue ? 1 : Math.min(0.95, suivi.avancee));
    if (deja) { g.visible = !!X; if (X) { place = X; const k = 1 - Math.exp(-14 * dt); for (const i of ['x', 'z']) g.position[i] += (X[i === 'x' ? 0 : 2] - g.position[i]) * k; } }
    else if (X && attente > 900 && ((connue && suivi.qualite > 24) || attente > 14000 || (!corpsTel && attente > 1500))) { place = X; g.position.set(...X); g.visible = true; const d = tourner(q, [1, 0, 0]), n = Math.hypot(d[0], d[2]) || 1; tenue = { ...main0(), axe: [d[0] / n, d[2] / n], cap: Math.atan2(p[0] - X[0], p[2] - X[2]) }; deja = true; poser(); }
  } else { const k = 1 - Math.exp(-16 * dt); g.position.x += (place[0] - g.position.x) * k; g.position.z += (place[2] - g.position.z) * k; }
  if (!doigts.size) { tenue.cap += tenue.elan * dt; tenue.elan *= Math.exp(-2.6 * dt); } tenue.pente += (tenue.versPente - tenue.pente) * (1 - Math.exp(-18 * dt)); chute = Math.min(1, chute + dt / 0.42);
  scene.tenir({ ...tenue, leve: 0.10 * (1 - chute * chute) }); scene.montrerRegle(pose && performance.now() < regleJusqua && Math.abs(tenue.pente) < 0.2 ? 1 : 0, Math.atan2(p[0] - g.position.x, p[2] - g.position.z));
  lisse = suivi.qualite < 10 ? lisse + dt : Math.max(0, lisse - dt * 2); dire(); scene.dessiner(vue, clarte); suivant();
}
let dit = ''; const dire = () => { const t = !pose && deja ? 'Visez, puis touchez pour poser' : !pose ? (lisse > 1.5 ? 'Visez un endroit avec du relief : couverts, bois, bord d’assiette' : 'Visez la table et bougez doucement, de gauche à droite') : lisse > 2.5 ? 'Table très lisse : bougez peu le téléphone' : performance.now() - posee < 6500 ? 'Un doigt pour tourner et incliner, deux pour déplacer' : ''; if (t !== dit) { dit = t; if (t) aide.textContent = t; aide.classList.toggle('est-la', !!t); } };
let posee = 0, exacte = false, deja = false;
const viser = () => { pose = false; depart = performance.now(); tenue.versPente = tenue.elan = 0; reposer.hidden = taille.hidden = true; jauge.hidden = deja; };
function poser() {
  pose = true; posee = performance.now(); regleJusqua = posee + 7000; chute = reduit ? 1 : 0; reposer.hidden = taille.hidden = false; jauge.hidden = true; exacte = !!suivi.mesure; const { x, y, z } = scene.boite, large = Math.max(x, z), n = `${Math.round((y > large ? y : large) * 100)} cm`;
  taille.textContent = exacte ? (y > large ? `${n} de haut` : `${n}, taille réelle`) : 'Taille approximative'; if (large > 0.15 && !taille.dataset.regle) { taille.dataset.regle = 1; scene.mesurer(`${Math.round(large * 100)} cm`); } navigator.vibrate?.(12);
}

/* ---------- les doigts : un seul fait tourner et penche le plat, deux le font glisser sur la table ---------- */
const doigts = new Map(); let milieu = null, ecart = 0;
const centre = () => { const [a, b] = [...doigts.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }, large = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
canvas.addEventListener('pointerdown', (e) => { if (!pose) { if (deja && scene.plat.visible) poser(); return; } if (doigts.size > 1) return; doigts.set(e.pointerId, [e.clientX, e.clientY, e.timeStamp]); try { canvas.setPointerCapture(e.pointerId); } catch { /* doigt déjà parti */ } tenue.elan = 0; if (doigts.size === 2) { const X = suivi.surTable(...versImage(...centre()), 4); milieu = X && [place[0] - X[0], place[2] - X[2]]; ecart = large(); }
  else if (Math.abs(tenue.pente) < 0.03) { const d = tourner(suivi.pose.q, [1, 0, 0]), n = Math.hypot(d[0], d[2]) || 1; tenue.axe = [d[0] / n, d[2] / n]; } });
canvas.addEventListener('pointermove', (e) => {
  const d = doigts.get(e.pointerId); if (!d) return; const dx = e.clientX - d[0], dy = e.clientY - d[1], dt = Math.max(4, e.timeStamp - d[2]) / 1000; d[0] = e.clientX; d[1] = e.clientY; d[2] = e.timeStamp;
  if (doigts.size === 2) { const X = milieu && suivi.surTable(...versImage(...centre()), 4); if (X) place = [X[0] + milieu[0], 0, X[2] + milieu[1]]; if (!exacte) { const l = large(); tenue.k = Math.min(2, Math.max(0.5, tenue.k * l / (ecart || l))); ecart = l; } return; } // la taille mesurée ne se change pas : c'est la vraie
  const a = dx * 0.0105; tenue.cap += a; tenue.elan = tenue.elan * 0.5 + (a / dt) * 0.5; tenue.versPente = Math.min(1.45, Math.max(-0.75, tenue.versPente - dy * 0.0085));
});
const lacher = (e) => { const d = doigts.get(e.pointerId); if (!d) return; doigts.delete(e.pointerId); milieu = null; if (e.timeStamp - d[2] > 80) tenue.elan = 0; tenue.elan = reduit ? 0 : Math.max(-7, Math.min(7, tenue.elan)); if (Math.abs(tenue.versPente) < 0.12) tenue.versPente = 0; };
canvas.addEventListener('pointerup', lacher); canvas.addEventListener('pointercancel', lacher);
for (const t of ['touchmove', 'gesturestart']) document.addEventListener(t, (e) => { if (e.cancelable && suivi) e.preventDefault(); }, { passive: false });
addEventListener('resize', () => setTimeout(dimensionner, 60)); addEventListener('pagehide', () => { eteindre(); scene?.jeter(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
if (import.meta.env.DEV || new URLSearchParams(location.search).has('essai')) window.__table = { get suivi() { return suivi; }, get scene() { return scene; }, get pose() { return pose; }, get tenue() { return tenue; }, get place() { return place; }, petit };
