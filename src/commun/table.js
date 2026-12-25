// « Sur ma table » : mène à table.html, où la caméra pose le plat devant soi. table.json dit quels plats ont leur modèle (public/ar, fait par scripts/ar.sh).
import VERSIONS from './table.json';
const force = typeof location !== 'undefined' && new URLSearchParams(location.search).has('table'); // ?table=1 montre le bouton sur ordinateur, pour les contrôles
/** Un téléphone ou une tablette, avec une caméra que la page a le droit d'ouvrir. */
export const TELEPHONE = force || (typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && (/iPad|iPhone|iPod|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)));

/** base : le chemin de la racine du site. Rend { el, montrer(id, nom) } ; el reste caché là où ça ne sert à rien. */
export function surTable(base) {
  const el = document.createElement('a'); el.className = 'ar'; el.hidden = true;
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5.500A1.500 1.500 0 0 1 5.500 4H8M16 4h2.500A1.500 1.500 0 0 1 20 5.500V8M20 16v2.500a1.500 1.500 0 0 1-1.500 1.500H16M8 20H5.500A1.500 1.500 0 0 1 4 18.500V16M12 7.500l4 2.200v4.600l-4 2.200-4-2.200V9.700zM8 9.700l4 2.200 4-2.200M12 11.900v4.600" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg><b>Sur ma table</b>';
  return { el, montrer(id, nom) { el.hidden = !TELEPHONE || !VERSIONS[id]; if (el.hidden) return; el.href = new URL(`${base}table.html?plat=${id}`, document.baseURI).href; el.setAttribute('aria-label', `Voir ${nom} sur ma table, avec la caméra`); } };
}
