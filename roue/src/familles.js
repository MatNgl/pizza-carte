// Le menu des familles, commun à la roue et à la vue de haut : une pastille qui dit où l'on est, et qui mène aux autres.
import { FAMILLES } from './carte.js';

/** aller(famille) : la page s'y rend. Rend { el, montrer(id) }. */
export function creerFamilles(aller) {
  const el = document.createElement('nav'); el.className = 'familles'; el.setAttribute('aria-label', 'Les familles de la carte'); el.hidden = FAMILLES.length < 2; let ici = null;
  const boutons = new Map(FAMILLES.map((f) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.famille = f.id; b.textContent = f.nom; b.onclick = () => aller(f); el.append(b); return [f.id, b]; }));
  return { el,
    montrer(id) { if (id === ici) return; boutons.get(ici)?.removeAttribute('aria-current'); ici = id; const b = boutons.get(id); b.setAttribute('aria-current', 'true'); el.scrollTo?.({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); } };
}
