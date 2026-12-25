// « Sur ma table » : le plat à taille réelle, posé devant soi par l'appareil photo du téléphone. Sur iPhone le système ouvre le .usdz, sur Android le .glb.
// Les fichiers sont dans public/ar, faits par scripts/ar.sh ; table.json dit lesquels existent, et leur empreinte. C'est le plat de la carte, pas la pizza qu'on compose.
import VERSIONS from './table.json';
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent, force = typeof location !== 'undefined' && new URLSearchParams(location.search).get('table'); // ?table=iphone ou android, pour les contrôles
export const TELEPHONE = force || (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iphone' : /Android/.test(ua) ? 'android' : null);
const DESSIN = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>')}`;

/** base : le chemin de la racine du site. Rend { el, montrer(id, nom) } ; el reste caché là où ça ne sert à rien. */
export function surTable(base) {
  const el = document.createElement('span'); el.className = 'ar'; el.hidden = true;
  // l'iPhone n'ouvre directement l'appareil photo que si le lien ne contient qu'une image : le texte est donc à côté, sous un lien transparent
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5.500A1.500 1.500 0 0 1 5.500 4H8M16 4h2.500A1.500 1.500 0 0 1 20 5.500V8M20 16v2.500a1.500 1.500 0 0 1-1.500 1.500H16M8 20H5.500A1.500 1.500 0 0 1 4 18.500V16M12 7.500l4 2.200v4.600l-4 2.200-4-2.200V9.700zM8 9.700l4 2.200 4-2.200M12 11.900v4.600" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg><b aria-hidden="true">Sur ma table</b>';
  const a = document.createElement('a'), im = document.createElement('img'); im.alt = ''; im.src = DESSIN; a.append(im); el.append(a); if (TELEPHONE === 'iphone') a.rel = 'ar';
  return { el, montrer(id, nom) {
    el.hidden = !TELEPHONE || !VERSIONS[id]; if (el.hidden) return; const u = (ext) => new URL(`${base}ar/${id}.${ext}?v=${VERSIONS[id]}`, document.baseURI); a.setAttribute('aria-label', `Voir ${nom} sur ma table, avec l’appareil photo`);
    a.href = TELEPHONE === 'iphone' ? `${u('usdz').href}#allowsContentScaling=0`
      : `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(u('glb').href)}&mode=ar_preferred&resizable=false&title=${encodeURIComponent(nom)}#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(location.href)};end;`;
  } };
}
