// Ce qui porte chaque pizza, vu de haut : le soleil, la rosace, le parasol, la porcelaine, la majolique, l'assiette du diner.
// Un seul dessin sert à l'image du catalogue et au plateau 3D de la vue détaillée. 100 = rayon de la pizza, le dessin va jusqu'à 150.
import { CARTE } from './carte.js';
const pt = (r, a) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
const courbe = (r, tours = 1, n = 720) => `M${Array.from({ length: n }, (_, i) => { const a = i / n * tours * 2 * Math.PI; return pt(r(a), a); }).join('L')}Z`;
const rond = (r, c) => `<circle r="${r}" fill="${c}"/>`;
const anneau = (r, l, c, plus = '') => `<circle r="${r}" fill="none" stroke="${c}" stroke-width="${l}" ${plus}/>`;
const ombre = (id, r, dx, dy, force, doux) => `<radialGradient id="${id}"><stop offset="${1 - doux}" stop-color="#000" stop-opacity="${force}"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><circle cx="${dx}" cy="${dy}" r="${r}" fill="url(#${id})"/>`;
const sousPizza = ombre('p', 112, 4, 5, 0.42, 0.16);

const DESSINS = {
  controra: (t) => [150, 141.5, 133, 125, 117, 109].map((r, i) => rond(r, t[5 - i])).join('') + sousPizza,
  ruzzola: (t) => `<g fill="none" stroke="${t[1]}" stroke-width="1.3"><path d="${courbe((a) => 127 + 18 * Math.cos(a * 4.5), 2, 1440)}"/><path d="${courbe((a) => 127 - 18 * Math.cos(a * 4.5), 2, 1440)}" opacity=".45"/></g>${[0, 1, 2].map((i) => { const a = 0.7 + i * 2.7925; return `<circle cx="${pt(127 + 18 * Math.cos(a * 4.5), a).replace(' ', '" cy="')}" r="4" fill="${t[1]}"/>`; }).join('')}`,
  lido: (t) => { const n = 16, s = 2 * Math.PI / n, L = [-0.5, -0.86]; let o = ombre('o', 143, 5, 7, 0.3, 0.06);
    for (let i = 0; i < n; i++) { const a = i * s, m = a + s / 2, clair = (Math.cos(m) * L[0] + Math.sin(m) * L[1]) * 0.13; const d = `M0 0L${pt(143, a)}Q${pt(136.5, m)} ${pt(143, a + s)}Z`; o += `<path d="${d}" fill="${t[i % 2]}"/><path d="${d}" fill="${clair > 0 ? '#fff' : '#000'}" opacity="${Math.abs(clair).toFixed(3)}"/><path d="M0 0L${pt(143, a)}" stroke="#000" stroke-opacity=".14" stroke-width=".7"/>`; } return o + sousPizza; },
  lume: () => '', // rien : la pizza seule sur le noir
  nebbia: (t) => `${ombre('o', 148, 9, 12, 0.13, 0.3)}<linearGradient id="g" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="${t[0]}"/></linearGradient>${rond(118, 'url(#g)')}${anneau(117.6, 0.8, '#fff')}${anneau(108, 0.7, t[1], 'opacity=".55"')}${ombre('p', 111, 4, 5, 0.26, 0.14)}`,
  tovaglia: () => `${ombre('o', 130, 6, 8, 0.36, 0.14)}${rond(116, '#fbf8ef')}${anneau(115.2, 1.2, '#1d3f9e')}<path d="${courbe((a) => 111 + 2.1 * Math.cos(a * 24))}" fill="none" stroke="#1d3f9e" stroke-width="1.3"/>${Array.from({ length: 12 }, (_, i) => `<circle cx="${pt(107, i * Math.PI / 6).replace(' ', '" cy="')}" r="2.6" fill="#f5b81c"/>`).join('')}${ombre('p', 110, 3, 4, 0.34, 0.12)}`,
  flipper: () => { const c = 2 * Math.PI * 110 / 72, d = 2 * Math.PI * 113.6 / 72; return `${ombre('o', 134, 6, 8, 0.5, 0.14)}<linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".3" stop-color="#8b888a"/><stop offset=".5" stop-color="#e9e6e4"/><stop offset=".74" stop-color="#6d6a6c"/><stop offset="1" stop-color="#d9d5d3"/></linearGradient>${rond(119, 'url(#c)')}${rond(115.4, '#f4ecdb')}${anneau(110, 3.6, '#141012', `stroke-dasharray="${c} ${c}"`)}${anneau(113.6, 3.6, '#141012', `stroke-dasharray="${d} ${d}" stroke-dashoffset="${d}"`)}${ombre('p', 110, 3, 4, 0.36, 0.12)}`; },
};
/** Un verre ne remplit pas le cercle : l'ombre d'une pizza n'a rien à faire sous lui. */
const dessin = (style, id) => { const d = DESSINS[style.id](style.tons[id]); return CARTE.find((r) => r.id === id)?.forme === 'verre' ? d.replace(/<radialGradient id="p">.*?<\/radialGradient><circle[^>]*fill="url\(#p\)"\/>/g, '') : d; };
const cache = new Map();
/** Adresse d'image de l'assiette d'un style pour une pizza. */
export function assiette(style, id) {
  const cle = `${style.id}/${id}`;
  if (!cache.has(cle)) cache.set(cle, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -150 300 300" width="1024" height="1024">${dessin(style, id)}</svg>`)}`);
  return cache.get(cle);
}
