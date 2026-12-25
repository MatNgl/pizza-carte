// En démo, le nom du restaurant est imprimé sur le couvercle du carton, dans les lettres du style. On repeint une copie de la texture ; le modèle de la banque ne change pas.
import { RESTO } from './resto.js';
// en 495es de la texture : zones à effacer [x, y, l, h] ; lignes : [centre x, ligne de base, largeur au plus, taille au plus]
const DESSINS = {
  box: { police: (t) => `800 ${t}px 'Anybody Variable'`, encre: '#7c2015', majuscules: true, effacer: [[26, 216, 250, 54], [26, 398, 250, 74]], fond: [10, 144, 280, 40], deux: [[151, 264, 236, 50], [151, 443, 236, 50]], une: [151, 443, 236, 50], lieu: [151, 463, 236, 15] },
  box_nerofumo: { police: (t) => `400 ${t}px Forum`, encre: '#a59d8e', majuscules: true, effacer: [[46, 324, 210, 64]], fond: [10, 146, 280, 36], une: [151, 357, 196, 34], lieu: [151, 382, 196, 12] },
  box_corso: { police: (t) => `400 ${t}px Limelight`, encre: '#1f5a42', effacer: [[52, 374, 198, 76]], fond: [10, 146, 280, 36], une: [151, 420, 190, 50], lieu: [151, 441, 190, 14] },
  box_giro: { police: (t) => `400 ${t}px 'Bagel Fat One'`, encre: '#4a1c38', effacer: [[88, 303, 128, 74]], fond: [10, 148, 280, 32], une: [152, 353, 112, 40], deux: [[152, 336, 122, 32], [152, 368, 122, 32]], long: 9 },
};
/** image -> canevas repeint, ou null s'il n'y a rien à imprimer */
export async function imprimer(nom, image) {
  const d = RESTO && DESSINS[nom]; if (!d) return null; await document.fonts?.load(d.police(40), RESTO.nom).catch(() => {});
  const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; const x = c.getContext('2d'), k = c.width / 495; x.drawImage(image, 0, 0); x.scale(k, k);
  for (const [a, b, l, h] of d.effacer) { // du carton propre par-dessus l'ancien nom, fondu sur les bords
    const t = document.createElement('canvas'); t.width = Math.round(l * k); t.height = Math.round(h * k); const y = t.getContext('2d'), [fx, fy, fl, fh] = d.fond; y.drawImage(image, fx * k, fy * k, Math.min(l, fl) * k, fh * k, 0, 0, t.width, t.height); const m = document.createElement('canvas'); m.width = t.width; m.height = t.height; const z = m.getContext('2d'); z.shadowColor = '#000'; z.shadowBlur = 5 * k; z.shadowOffsetX = 9999; z.fillRect(5 * k - 9999, 5 * k, m.width - 10 * k, m.height - 10 * k); /* une ombre seule : Safari ne sait pas flouter un canevas */ y.globalCompositeOperation = 'destination-in'; y.drawImage(m, 0, 0); x.drawImage(t, a, b, l, h);
  }
  const ecrire = (t, [cx, base, large, haut]) => { x.font = d.police(haut); const taille = Math.min(haut, haut * large / x.measureText(t).width); x.font = d.police(taille); x.fillText(t, cx, base - (haut - taille) * 0.36); };
  x.fillStyle = d.encre; x.globalAlpha = 0.92; x.textAlign = 'center'; const nomEcrit = d.majuscules ? RESTO.nom.toUpperCase() : RESTO.nom, mots = nomEcrit.split(' ');
  if (d.deux && mots.length > 1 && nomEcrit.length > (d.long ?? 0)) { const m = mots.reduce((a, _, i) => (i && Math.abs(mots.slice(0, i).join(' ').length - mots.slice(i).join(' ').length) < Math.abs(mots.slice(0, a).join(' ').length - mots.slice(a).join(' ').length) ? i : a), 1); ecrire(mots.slice(0, m).join(' '), d.deux[0]); ecrire(mots.slice(m).join(' '), d.deux[1]); } else ecrire(nomEcrit, d.une);
  if (RESTO.lieu && d.lieu) ecrire(RESTO.lieu, d.lieu); return c;
}
