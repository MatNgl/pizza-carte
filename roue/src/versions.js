// Chaque pizza existe en plusieurs dispositions dans la banque : la référence (regina), puis ses alternatives (regina_2, regina_3…).
// Les images et la commande montrent la référence. La pizza en 3D prend une version au hasard à l'arrivée, gardée pendant toute la visite :
// la même dans la roue et le catalogue, et après un rechargement. Une nouvelle visite tire de nouveau.
// ?version=1 impose la référence, ?version=3 la troisième, pour les contrôles et les captures.
import { sorties } from '../aliments.json';
import { CARTE } from './carte.js';

const CLE = 'pizza-carte/visite', DOSSIER = 'models/layouts/';
const poses = Object.keys(sorties).filter((f) => f.startsWith(DOSSIER)).map((f) => f.slice(DOSSIER.length, -5));
/** Les dispositions d'une pizza présentes sur le site, la référence d'abord. */
export const versions = (r) => [r.pose, ...poses.filter((n) => n.startsWith(`${r.pose}_`) && /^\d+$/.test(n.slice(r.pose.length + 1))).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))];

/** Choisit la version de chaque pizza pour cette visite. */
export function tirer(params) {
  const voulue = Number(params.get('version')) || (params.has('essai') ? 1 : 0); let garde = {};
  try { garde = JSON.parse(sessionStorage.getItem(CLE)) ?? {}; } catch { /* navigation privée */ }
  for (const r of CARTE) {
    const V = versions(r); // une version retirée de la banque depuis est tirée de nouveau
    r.version = voulue ? V[Math.min(voulue, V.length) - 1] : V.includes(garde[r.id]) ? garde[r.id] : V[Math.floor(Math.random() * V.length)];
  }
  if (!voulue) try { sessionStorage.setItem(CLE, JSON.stringify(Object.fromEntries(CARTE.map((r) => [r.id, r.version])))); } catch { /* navigation privée */ }
}
