// « Sur ma table » : la caméra s'ouvre dans la page et le plat se pose sur la table. Rien n'est enregistré ni envoyé.
import '@fontsource-variable/hanken-grotesk/wght.css';
import './table.css';
import { itemById, PREMIER } from '../data/carte.js';
import { photoUrl } from '../data/files.js';
import VERSIONS from '../commun/table.json';
import { RESTO } from '../commun/resto.js';
import { h } from '../ui/format.js';
import { creerSuivi, mul } from './suivi.js';

const p = itemById(new URLSearchParams(location.search).get('plat')) ?? PREMIER, reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
const svg = (d) => { const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; return s; };
document.title = `${p.name} sur ma table${RESTO ? ` | ${RESTO.nom}` : ''}`;

/* ---------- la page ---------- */
const canvas = h('canvas', { 'aria-label': `${p.name}, posé sur ce que montre la caméra` }), aide = h('p', { class: 'aide', role: 'status' }), message = h('p', { class: 'message', role: 'alert' });
const ouvrir = h('button', { type: 'button', class: 'ouvrir', onclick: () => demarrer() }, 'Ouvrir la caméra');
const retour = h('a', { class: 'rond retour', href: './index.html', 'aria-label': 'Revenir à la carte', onclick: (e) => { if (document.referrer.startsWith(location.origin) && history.length > 1) { e.preventDefault(); history.back(); } } }, svg('M20 12H4.5M11 5l-7 7 7 7'));
const accueil = h('section', { class: 'accueil' }, h('img', { src: photoUrl(p), alt: '', width: 720, height: 720 }), h('h1', {}, p.name, h('small', {}, 'sur votre table')), h('p', {}, 'Visez la table, puis touchez l’écran : le plat s’y pose. Rien n’est enregistré ni envoyé.'), ouvrir, message);
const reposer = h('button', { type: 'button', class: 'reposer', hidden: true, 'aria-label': 'Reposer le plat ailleurs', onclick: () => viser() }, svg('M4 12a8 8 0 1 0 2.600-5.900M4 4.500V9h4.500'), 'Reposer');
document.getElementById('app').replaceWith(h('main', {}, canvas, retour, aide, reposer, accueil));

/* ---------- le téléphone : son sens, son image ---------- */
let gyro = null; const DROIT = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]; // l'écran regarde vers nous, la caméra à l'opposé
const orienter = (e) => {
  if (e.beta === null || e.alpha === null) return; const r = Math.PI / 360, [a, b, c] = [e.beta * r, e.alpha * r, -e.gamma * r], [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  const q = [sa * cb * cc + ca * sb * sc, ca * sb * cc - sa * cb * sc, ca * cb * sc - sa * sb * cc, ca * cb * cc + sa * sb * sc], o = -(screen.orientation?.angle ?? window.orientation ?? 0) * r; gyro = mul(mul(q, DROIT), [0, 0, Math.sin(o), Math.cos(o)]);
};
const video = h('video', { playsinline: true, muted: true }); video.muted = true; video.playsInline = true;
const petit = document.createElement('canvas'), crayon = petit.getContext('2d', { willReadFrequently: true }); const CHAMP = 1.09; // ce que voit le grand côté d'une vidéo de téléphone, environ 62°
let scene = null, suivi = null, gris = null, clarte = 130, pose = false, chute = 1, lisse = 0, echelle = 1, cap = 0, vers = null, voulu = 1;

async function demarrer() {
  message.textContent = ''; ouvrir.disabled = true; ouvrir.textContent = 'Un instant…';
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Absent' });
    const permis = globalThis.DeviceOrientationEvent?.requestPermission?.().catch(() => 'denied'); // l'iPhone ne le demande que pendant un toucher
    const chargement = import('./scene.js').then(async ({ creerScene }) => { scene ??= creerScene(canvas); if (!scene.corps) await scene.charger(`${import.meta.env.BASE_URL}ar/${p.id}.glb?v=${VERSIONS[p.id]}`); });
    await permis; addEventListener('deviceorientation', orienter);
    video.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    await Promise.all([video.play(), chargement]); await new Promise((f) => setTimeout(f, gyro ? 0 : 250)); // le temps d'une première mesure
    scene.fond(video); suivi = creerSuivi({ champ: CHAMP, hauteur: 0.5 }); dimensionner(); accueil.hidden = true; document.documentElement.classList.add('is-live'); viser(); suivant();
  } catch (e) {
    console.warn('Sur ma table', e?.name, e?.message); eteindre(); ouvrir.disabled = false; ouvrir.textContent = 'Réessayer';
    message.textContent = e?.name === 'NotAllowedError' ? 'La caméra est bloquée pour ce site. Autorisez-la dans les réglages du navigateur, puis réessayez.' : ['NotFoundError', 'OverconstrainedError', 'Absent'].includes(e?.name) ? 'Aucune caméra n’est disponible ici.' : e?.name === 'NotReadableError' ? 'La caméra est déjà utilisée par une autre application.' : 'Le plat n’a pas pu se charger. Vérifiez la connexion, puis réessayez.';
  }
}
const eteindre = () => { video.srcObject?.getTracks().forEach((t) => t.stop()); video.srcObject = null; removeEventListener('deviceorientation', orienter); };
function dimensionner() { // au départ, et quand on tourne le téléphone
  if (!scene || !video.videoWidth) return; const L = innerWidth, H = innerHeight, k = 320 / Math.max(video.videoWidth, video.videoHeight), l = Math.round(video.videoWidth * k), haut = Math.round(video.videoHeight * k);
  if (petit.width !== l || petit.height !== haut) { petit.width = l; petit.height = haut; gris = new Float32Array(l * haut); } scene.taille(L, H); scene.cadrer(Math.max(l, haut) / 2 / Math.tan(CHAMP / 2), l, haut);
}
/** Un pixel de l'écran, dans la petite image suivie : elle couvre l'écran et déborde d'un côté. */
const versImage = (x, y) => { const k = Math.max(innerWidth / petit.width, innerHeight / petit.height); return [petit.width / 2 + (x - innerWidth / 2) / k, petit.height / 2 + (y - innerHeight / 2) / k]; };

/* ---------- une image de la caméra ---------- */
const suivant = () => { if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(image); else requestAnimationFrame(image); };
let avant = 0;
function image(t) {
  if (!video.srcObject) return; const dt = Math.min(0.1, (t - avant) / 1000 || 0.03); avant = t; if (!petit.width || video.videoWidth / video.videoHeight > 1 !== petit.width > petit.height) { scene.fond(video); dimensionner(); }
  crayon.drawImage(video, 0, 0, petit.width, petit.height); const { data } = crayon.getImageData(0, 0, petit.width, petit.height); let somme = 0; for (let i = 0, j = 0; i < gris.length; i++, j += 4) somme += gris[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]; clarte = somme / gris.length;
  const vue = suivi.avancer(gris.slice(), petit.width, petit.height, gyro), g = scene.plat;
  if (!pose) { const X = suivi.surTable(...versImage(innerWidth / 2, innerHeight * 0.52), 3); if (X) { if (!g.visible) { g.visible = true; g.position.set(X[0], 0, X[2]); } else { const k = 1 - Math.exp(-9 * dt); g.position.x += (X[0] - g.position.x) * k; g.position.z += (X[2] - g.position.z) * k; } const [a, , b] = [vue.p[0] - g.position.x, 0, vue.p[2] - g.position.z]; cap = Math.atan2(a, b); } }
  else if (vers) { const k = 1 - Math.exp(-16 * dt); g.position.x += (vers[0] - g.position.x) * k; g.position.z += (vers[2] - g.position.z) * k; }
  echelle += (voulu - echelle) * (1 - Math.exp(-18 * dt)); chute = Math.min(1, chute + dt / 0.42); const c = scene.corps; g.rotation.y = cap; c.scale.setScalar(echelle); c.position.y = pose ? 0.10 * (1 - chute * chute) : 0.012;
  lisse = suivi.qualite < 10 ? lisse + dt : Math.max(0, lisse - dt * 2); dire(); scene.dessiner(vue, clarte); suivant();
}
let dit = ''; const dire = () => { const t = !scene.plat.visible ? 'Visez votre table' : !pose ? 'Touchez pour poser le plat' : lisse > 2.5 ? 'Table très lisse : bougez peu le téléphone' : posee && performance.now() - posee < 6000 ? 'Un doigt pour déplacer, deux pour agrandir' : ''; if (t !== dit) { dit = t; if (t) aide.textContent = t; aide.classList.toggle('est-la', !!t); } };
let posee = 0;
const viser = () => { pose = false; vers = null; reposer.hidden = true; }, poser = () => { if (!scene?.plat.visible) return; pose = true; posee = performance.now(); chute = reduit ? 1 : 0; reposer.hidden = false; navigator.vibrate?.(12); };

/* ---------- les doigts ---------- */
const doigts = new Map(); let bouge = 0, saisie = null, paire = null;
canvas.addEventListener('pointerdown', (e) => { if (!suivi || doigts.size > 1) return; doigts.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); paire = null; if (doigts.size === 1) { bouge = 0; const X = suivi.surTable(...versImage(e.clientX, e.clientY), 4), g = scene.plat.position; saisie = pose && X ? [g.x - X[0], g.z - X[2]] : null; } else saisie = null; });
canvas.addEventListener('pointermove', (e) => {
  const d = doigts.get(e.pointerId); if (!d) return; bouge += Math.hypot(e.clientX - d[0], e.clientY - d[1]); d[0] = e.clientX; d[1] = e.clientY;
  if (doigts.size === 2) { const [a, b] = [...doigts.values()], n = { l: Math.hypot(a[0] - b[0], a[1] - b[1]), r: Math.atan2(b[1] - a[1], b[0] - a[0]) }; if (paire) { voulu = Math.min(2.2, Math.max(0.5, voulu * n.l / paire.l)); if (pose) cap -= Math.atan2(Math.sin(n.r - paire.r), Math.cos(n.r - paire.r)); } paire = n; return; }
  if (saisie && bouge > 8) { const X = suivi.surTable(...versImage(e.clientX, e.clientY), 4); if (X) vers = [X[0] + saisie[0], 0, X[2] + saisie[1]]; }
});
const lacher = (e) => { if (!doigts.delete(e.pointerId)) return; paire = null; if (!doigts.size && e.type === 'pointerup' && bouge < 10 && !pose) poser(); if (!doigts.size) { saisie = null; } else bouge = 99; };
canvas.addEventListener('pointerup', lacher); canvas.addEventListener('pointercancel', lacher);
for (const t of ['touchmove', 'gesturestart']) document.addEventListener(t, (e) => { if (e.cancelable && suivi) e.preventDefault(); }, { passive: false });

addEventListener('resize', () => setTimeout(dimensionner, 60)); addEventListener('pagehide', () => { eteindre(); scene?.jeter(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
if (import.meta.env.DEV || new URLSearchParams(location.search).has('essai')) window.__table = { get suivi() { return suivi; }, get scene() { return scene; }, get pose() { return pose; }, petit };
