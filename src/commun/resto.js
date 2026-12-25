// Le mode démo : la carte au nom d'un vrai restaurant. Tout tient dans l'adresse (?resto=Chez+Marco&lieu=…&couleur=17463a&prix=regina.12&sans=spritz),
// donc un lien suffit à le montrer, et sans ces mots les styles restent ceux d'origine. La page demo.html écrit ce lien.
const ici = typeof location === 'undefined' ? '' : location.search; // vite lit aussi ce fichier, sans navigateur
const q = new URLSearchParams(ici), CLES = ['resto', 'lieu', 'couleur', 'prix', 'sans'];
const propre = (t, n) => (t ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const NOM_MAX = 26, LIEU_MAX = 60;

/** { nom, lieu, couleur, prix: { id: euros }, sans: [id] }, ou null hors démo */
export const lireResto = (p) => {
  const nom = propre(p.get('resto'), NOM_MAX); if (!nom) return null;
  const prix = {}; for (const m of (p.get('prix') ?? '').split(',')) { const [, id, v] = /^([a-z_]+)\.(\d{1,3}(?:\.\d{1,2})?)$/.exec(m) ?? []; if (id) prix[id] = Number(v); }
  return { nom, lieu: propre(p.get('lieu'), LIEU_MAX), couleur: /^[0-9a-f]{6}$/i.test(p.get('couleur') ?? '') ? `#${p.get('couleur').toLowerCase()}` : null, prix, sans: (p.get('sans') ?? '').split(',').filter((x) => /^[a-z_]+$/.test(x)) };
};
export const RESTO = lireResto(q);
/** le nom à afficher : celui du restaurant, sinon celui du style */
export const nomDe = (style) => RESTO?.nom ?? style;
export const MENTION = RESTO ? `Démonstration préparée pour ${RESTO.nom}.` : 'Restaurant fictif, projet de démonstration.';
export const servi = (id) => !RESTO?.sans.includes(id);

/* ---------- sa couleur, déclinée ---------- */
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const vers = (c, but, face, mini) => { let o = c; for (let k = 0; k <= 1 && contraste(o, face) < mini; k += 0.02) o = c.map((v, i) => v + (but[i] - v) * k); return o; };
const BLANC = [255, 255, 255], NOIR = [11, 10, 9];
/** Toujours lisible, quelle que soit la couleur choisie : on la fonce ou on l'éclaircit jusqu'au contraste voulu. */
export function decliner(couleur) {
  const c = rgb(couleur), fonce = vers(c, NOIR, [245, 239, 225], 7), encre = vers(c, NOIR, BLANC, 14.5);
  return { fonce: hex(fonce), encre: hex(encre), nuit: hex(encre.map((v) => v * 0.62)), clair: hex(vers(c, BLANC, encre, 8.6)), pale: hex(vers(c, BLANC, encre, 12)), vif: hex(vers(c, BLANC, NOIR, 9)) };
}
if (RESTO && typeof document !== 'undefined') {
  const r = document.documentElement; r.classList.add('is-demo');
  if (RESTO.couleur) { const d = decliner(RESTO.couleur); for (const k in d) { r.style.setProperty(`--m-${k}`, d[k]); r.style.setProperty(`--m-${k}-rgb`, rgb(d[k]).join(' ')); } r.classList.add('is-marque'); }
  // les liens du site emmènent la démo avec eux
  const suivre = (e) => { const a = e.target.closest?.('a[href]'); if (!a || a.origin !== location.origin) return; const u = new URL(a.href); for (const k of CLES) if (q.has(k)) u.searchParams.set(k, q.get(k)); if (u.href !== a.href) a.href = u.href; };
  for (const t of ['pointerdown', 'keydown', 'click']) document.addEventListener(t, suivre, true);
}

/** Un texte sur deux lignes garde toute la largeur permise : on la ramène à celle des mots, pour que la plaque les entoure et qu'ils y soient centrés. */
function serrer(el) {
  const r = document.createRange(), s = getComputedStyle(el); r.selectNodeContents(el.firstChild); const L = [...r.getClientRects()].filter((x) => x.width), petit = el.querySelector('small'); if (!L.length) return;
  const mots = Math.max(...L.map((x) => x.right)) - Math.min(...L.map((x) => x.left)); el.style.width = `${Math.ceil(Math.max(mots, petit?.scrollWidth ?? 0) + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight)) + 1}px`; el.style.textAlign = 'center'; if (petit) petit.style.marginInline = 'auto';
}
/** Un nom de restaurant peut être long : on le réduit jusqu'à ce qu'il tienne. Sans effet hors démo. dispo() : la largeur, en px ; haut() : la hauteur, si le nom peut passer à la ligne. */
export function ajuster(el, dispo, { haut = null, mini = 11 } = {}) {
  if (!RESTO) return;
  const faire = () => { el.style.fontSize = ''; const place = dispo(); if (haut) { el.style.width = ''; el.style.maxWidth = `${place}px`; } let px = parseFloat(getComputedStyle(el).fontSize); const trop = () => el.scrollWidth > place + 1 || el.getBoundingClientRect().width > place + 1 || (haut && el.offsetHeight > haut()); while (px > mini && place > 0 && trop()) { px *= 0.95; el.style.fontSize = `${px}px`; } if (haut) serrer(el); };
  requestAnimationFrame(faire); document.fonts?.ready.then(faire); setTimeout(faire, 1500); addEventListener('resize', faire);
}
