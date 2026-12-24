// Du menu au plat sans coupure : l’image touchée dans l’écran des familles quitte sa bande, grandit et prend la place exacte du plat,
// que la scène 3D montre alors vu de dessus, à la même taille, avant de se pencher vers lui.
//   const vol = envol(img);  await vol.go({ x, y, d });  vol.release();   (cancel : comme si de rien n’était)
import './envol.css';
import { h } from './format.js';

const EASE = 'cubic-bezier(.55,0,.15,1)', TIME = 680;

export function envol(img) {
  const band = img.closest('button'), box = img.getBoundingClientRect(), edge = band.getBoundingClientRect();
  let turn = 0, k = 1; // l’image peut être penchée ou agrandie (survol de la souris)
  for (let e = img; e && e !== band.parentElement; e = e.parentElement) {
    const t = getComputedStyle(e).transform; if (t === 'none') continue;
    const m = new DOMMatrixReadOnly(t); turn += Math.atan2(m.b, m.a); k *= Math.hypot(m.a, m.b);
  }
  const size = img.offsetWidth * k, x0 = box.left + box.width / 2, y0 = box.top + box.height / 2;
  const el = h('div', { class: 'envol', 'aria-hidden': 'true' }, h('img', { src: img.currentSrc || img.src, alt: '', draggable: 'false' }));
  let gone = false;
  const drop = () => { gone = true; el.remove(); img.style.visibility = ''; };
  return {
    go({ x, y, d }) {
      Object.assign(el.style, { width: d + 'px', height: d + 'px', transform: `translate(${x - d / 2}px,${y - d / 2}px)` });
      document.body.append(el); img.style.visibility = 'hidden';
      el.animate([{ transform: `translate(${x0 - d / 2}px,${y0 - d / 2}px) rotate(${turn}rad) scale(${size / d})` }, { transform: `translate(${x - d / 2}px,${y - d / 2}px)` }], { duration: TIME, easing: EASE, fill: 'backwards' });
      if (getComputedStyle(band).overflow !== 'visible') { // elle dépassait du cadre de sa bande : elle en sort progressivement
        const part = (v) => `${Math.max(0, (v / size) * 100).toFixed(1)}%`, half = size / 2;
        const cut = `inset(${part(edge.top - (y0 - half))} ${part(x0 + half - Math.min(edge.right, innerWidth))} ${part(y0 + half - edge.bottom)} ${part(edge.left - (x0 - half))})`;
        el.firstChild.animate([{ clipPath: cut }, { clipPath: 'inset(-12%)' }], { duration: 300, easing: 'ease-out' });
      }
      requestAnimationFrame(() => el.classList.add('is-air'));
      return new Promise((ok) => setTimeout(ok, TIME));
    },
    /** la 3D est là, dessous et identique : l’image s’efface */
    release() { if (gone) return; gone = true; img.style.visibility = ''; el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: 90, fill: 'forwards' }).onfinish = () => el.remove(); },
    cancel: drop,
  };
}

/** où l’image doit se poser : au centre de la place laissée libre au plat */
export function target(insets) {
  const w = innerWidth - insets.left - insets.right, hh = innerHeight - insets.top - insets.bottom;
  return { x: insets.left + w / 2, y: insets.top + hh / 2, d: Math.min(w, hh) * 0.94 };
}

const root = document.documentElement;
/** la scène reste cachée jusqu’à ce qu’elle montre le même plat, au même endroit */
export const hideScene = () => { root.classList.remove('is-landed'); root.classList.add('is-landing'); };
export const showScene = () => { if (!root.classList.contains('is-landing')) return; root.classList.add('is-landed'); root.classList.remove('is-landing'); setTimeout(() => root.classList.remove('is-landed'), 400); };
