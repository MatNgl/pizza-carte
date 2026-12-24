// Le lavage : la nouvelle couleur s’ouvre comme une pâte depuis le geste et recouvre l’écran.
// - `sheets` (sous le canvas 3D) : fonds panneau + scène + nom géant, une feuille par pizza en cours.
// - `front` (au-dessus) : les commandes posées sur la scène. L’ancien état est un clone figé qui s’efface à
//   l’arrivée du bord, le vrai se montre juste après son passage.
// Fluidité : la 3D emporte une pizza et prépare la suivante au même instant. Pendant un lavage, rien n’est donc
// redessiné ni remesuré : le contour est un découpage fixe que l’on agrandit, les lettres sont étirées par une
// transformation. La carte graphique ne fait que déplacer des calques déjà prêts.
import { gsap } from 'gsap';
import { clamp, h, lerp } from './format.js';
import { doughPath, fitWdth, emWidth, fontMetrics, splitName, stretch, WMIN } from './dough.js';
import { setTokens } from './palette.js';

const BIG_W = 800;
const root = document.documentElement;
const ramp = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
let seed = 1;

export function createWash({ sheets, frontRoot, front, geometry, reduced, plain = () => true }) {
  let current = null; // feuille en place (ou en train de s’ouvrir)
  let live = [];      // lavages en cours, du plus ancien au plus récent

  /* ---------- feuilles ---------- */
  function makeSheet(pizza) {
    const lines = splitName(pizza, geometry().wide).map((t) => h('span', { class: 'big' }, h('b', {}, t)));
    const el = h('div', { class: 'sheet' },
      h('div', { class: 'sheet__rim' }),
      h('div', { class: 'sheet__clip' }, h('div', { class: 'sheet__in' }, h('div', { class: 'sheet__panel' }), h('div', { class: 'sheet__panel sheet__panel--top' }), h('div', { class: 'sheet__stage' }, ...lines))));
    setTokens(el, pizza.id);
    const s = { pizza, el, lines, rim: el.firstChild, clip: el.lastChild, inner: el.lastChild.firstChild, k: 1, target: [] };
    fit(s);
    return s;
  }

  // des lignes de même hauteur, serrées, chacune d’un bord à l’autre et jamais au-delà : l’axe wdth fait
  // l’essentiel, un léger étirement (sx, sy) rattrape ce que ses bornes ne permettent pas
  function solve(s, g) {
    const m = fontMetrics(), n = s.lines.length;
    const edge = Math.max(10, g.stage.width * 0.026), W = g.stage.width - edge * 2;
    const { top, bottom } = g.big, gap = Math.max(6, (bottom - top) * 0.018);
    const cap = (bottom - top - gap * (n - 1)) / n;
    return s.lines.map((el, i) => {
      const text = el.textContent;
      const size = Math.min(cap / m.cap, W / emWidth(text, WMIN, BIG_W));
      const sy = clamp(cap / (m.cap * size), 1, 1.45);
      const wdth = fitWdth(text, size, BIG_W, W), sx = clamp(W / (emWidth(text, wdth, BIG_W) * size), 0.9, 1.35);
      const y = top + i * (cap + gap) + (cap - m.cap * size * sy) / 2;
      return { size, wdth, sx, sy, left: edge, top: y - (m.base - m.cap) * size * sy };
    });
  }
  function apply(s, fits) {
    fits.forEach((f, i) => {
      const el = s.lines[i];
      el.style.fontSize = f.size.toFixed(1) + 'px';
      el.style.left = f.left.toFixed(1) + 'px';
      el.style.top = f.top.toFixed(1) + 'px';
      stretch(el, f.wdth, BIG_W);
      // tassé : la largeur qu’aurait le mot à la chasse la plus étroite
      s.target[i] = { sx: f.sx, sy: f.sy, least: emWidth(el.textContent, WMIN, 500) / emWidth(el.textContent, f.wdth, BIG_W) };
    });
    pull(s, s.k);
  }
  const fit = (s) => apply(s, solve(s, geometry()));
  // k = 0 : pâte tassée ; k = 1 : étirée à fond
  function pull(s, k) {
    s.k = k;
    s.lines.forEach((el, i) => { const t = s.target[i]; el.firstChild.style.transform = `scale(${(t.sx * Math.min(1.12, lerp(t.least, 1, k))).toFixed(4)},${t.sy.toFixed(3)})`; });
  }
  function enter(s) {
    if (reduced()) return pull(s, 1);
    pull(s, 0);
    gsap.to(s, { k: 1, duration: 1.7, ease: 'elastic.out(1,0.55)', delay: 0.12, onUpdate: () => pull(s, s.k) });
    gsap.fromTo(s.lines, { yPercent: (i) => (i ? 26 : -26) }, { yPercent: 0, duration: 1.1, ease: 'expo.out', delay: 0.1 });
  }

  /* ---------- contour ---------- */
  const rest = () => { if (!live.length) root.classList.remove('is-washing'); };
  const clip = (d) => `path("${d}")`;

  function start(pizza, { x, y }) {
    const W = window.innerWidth, H = window.innerHeight;
    const old = current;
    const sheet = makeSheet(pizza);
    sheets.append(sheet.el);

    // clone figé de l’ancien avant-plan, et enveloppe qui emporte aussi les clones encore visibles
    const ghost = front.cloneNode(true);
    ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.classList.add('is-ghost');
    const wrap = h('div', { class: 'front-old' });
    wrap.append(...[...frontRoot.children].filter((n) => n !== front), ghost);
    frontRoot.prepend(wrap);
    live.forEach((w) => { const i = w.inside.indexOf(front); if (i >= 0) w.inside[i] = ghost; });

    const reach = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([a, b]) => Math.hypot(a - x, b - y))) * 1.09;
    const id = seed++, o = { seed: id, wobble: 0.06 }, R = reach * 1.1;
    sheet.clip.style.clipPath = clip(doughPath(x, y, reach, o));
    sheet.clip.style.transformOrigin = sheet.inner.style.transformOrigin = `${x}px ${y}px`;
    // le bourrelet : un disque de pâte à part, qui dépasse un peu et tourne
    Object.assign(sheet.rim.style, { inset: 'auto', left: x - R + 'px', top: y - R + 'px', width: 2 * R + 'px', height: 2 * R + 'px', clipPath: clip(doughPath(R, R, reach, o)) });
    // les textes changent d’encre quand le bord arrive sur eux
    const t = (front.querySelector('.info') ?? front.querySelector('.strip') ?? front).getBoundingClientRect();
    const at = clamp(Math.hypot(t.left + t.width / 2 - x, t.top + t.height / 2 - y) / reach, 0.2, 0.8);
    // sans pizza agrandie derrière lui, le verre dépoli ne se voit pas : on s’épargne le flou pendant le passage
    if (plain()) root.classList.add('is-washing');
    const w = {
      sheet, old, wrap, inside: [front], p: 0, done: false,
      draw() {
        if (reduced()) {
          sheet.el.style.opacity = w.p; wrap.style.opacity = 1 - w.p;
          w.inside.forEach((el) => { el.style.opacity = w.p; });
          return;
        }
        const k = Math.max(0.02, w.p);
        const lead = 0.05 * Math.sin(Math.min(1, w.p * 1.15) * Math.PI) ** 0.5 || 0;
        sheet.clip.style.transform = `scale(${k})`;
        sheet.inner.style.transform = `scale(${1 / k})`; // le contenu, lui, ne bouge pas
        sheet.rim.style.transform = `rotate(${0.12 + w.p * 0.5}rad) scale(${k + lead})`;
        wrap.style.opacity = 1 - ramp(w.p, at - 0.17, at);
        w.inside.forEach((el) => { el.style.opacity = ramp(w.p, at - 0.03, at + 0.15); });
      },
      finish() {
        if (w.done) return;
        w.done = true; w.tween?.kill();
        live = live.filter((v) => v !== w);
        wrap.remove();
        w.inside.forEach((el) => { el.style.opacity = ''; });
        sheet.clip.removeAttribute('style'); sheet.inner.removeAttribute('style'); sheet.rim.remove(); sheet.el.style.opacity = '';
        rest();
        // tout ce qui est dessous est désormais caché
        while (sheet.el.previousElementSibling) sheet.el.previousElementSibling.remove();
      },
      undo() { // geste annulé
        if (w.done) return;
        w.done = true; w.tween?.kill();
        live = live.filter((v) => v !== w);
        ghost.remove();
        frontRoot.prepend(...wrap.childNodes); wrap.remove();
        live.forEach((v) => { const i = v.inside.indexOf(ghost); if (i >= 0) v.inside[i] = front; });
        front.style.opacity = '';
        sheet.el.remove(); current = old; rest();
      },
    };
    live.push(w); current = sheet;
    w.draw();
    return w;
  }

  return {
    get current() { return current; },
    set(pizza) {
      current = makeSheet(pizza); current.rim.remove();
      sheets.replaceChildren(current.el);
      return current;
    },
    /** lavage complet */
    run(pizza, origin, paint, { enter: play = true } = {}) {
      // on presse un peu les lavages précédents : la carte reste vive aux flèches répétées
      live.forEach((w) => w.tween?.timeScale(2.4));
      const old = current;
      const w = start(pizza, origin); paint();
      if (old && !reduced()) { gsap.killTweensOf(old); gsap.to(old, { k: 0.25, duration: 0.7, ease: 'power2.in', onUpdate: () => pull(old, old.k) }); }
      if (play) enter(w.sheet);
      w.tween = gsap.to(w, { p: 1, duration: reduced() ? 0.3 : 1.15, ease: reduced() ? 'none' : 'power2.inOut', onUpdate: w.draw, onComplete: w.finish });
      return w;
    },
    /** lavage tenu par le doigt : set(p), puis commit() ou cancel() */
    grab(pizza, origin, paint) {
      const w = start(pizza, origin); paint();
      if (!reduced()) pull(w.sheet, 0);
      return {
        set(p) { w.p = p; w.draw(); if (!reduced()) pull(w.sheet, Math.min(1, p * 1.6)); },
        commit() {
          if (!reduced()) gsap.to(w.sheet, { k: 1, duration: 1.4, ease: 'elastic.out(1,0.6)', onUpdate: () => pull(w.sheet, w.sheet.k) });
          w.tween = gsap.to(w, { p: 1, duration: reduced() ? 0.2 : 0.7, ease: 'power2.out', onUpdate: w.draw, onComplete: w.finish });
        },
        cancel(repaint) {
          w.tween = gsap.to(w, { p: 0, duration: 0.28, ease: 'power2.out', onUpdate: w.draw, onComplete: () => { w.undo(); repaint(); } });
        },
        drop(repaint) { w.undo(); repaint(); },
      };
    },
    pull: (k) => current && pull(current, k),
    enter: () => current && enter(current),
    /** petit rebond des lettres quand la pâte touche la table */
    thud() {
      if (!current || reduced() || gsap.isTweening(current)) return;
      const s = current;
      gsap.timeline({ onUpdate: () => pull(s, s.k) }).to(s, { k: 0.9, duration: 0.09, ease: 'power2.out' }).to(s, { k: 1, duration: 0.9, ease: 'elastic.out(1,0.4)' });
    },
    /** lettres entre deux géométries (panneau tiré à la main) */
    blend(from, to, t) {
      if (!current) return;
      const s = current;
      if (s.blend?.from !== from || s.blend?.to !== to) s.blend = { from, to, a: solve(s, from), b: solve(s, to) };
      const { a, b } = s.blend;
      apply(s, a.map((f, i) => Object.fromEntries(Object.keys(f).map((k) => [k, lerp(f[k], b[i][k], t)]))));
    },
    settle() { [...live].forEach((w) => { w.tween?.progress(1); w.finish(); }); },
    refit() { this.settle(); if (current) { gsap.killTweensOf(current); current.k = 1; fit(current); } },
  };
}
