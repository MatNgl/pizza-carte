// Le lavage : la nouvelle couleur s’ouvre comme une pâte depuis le geste et recouvre l’écran.
// - `sheets` (sous le canvas 3D) : fonds panneau + scène + nom géant, une feuille par pizza en cours.
// - `front` (au-dessus) : les commandes posées sur la scène. L’ancien état est un clone figé, découpé
//   par l’extérieur du contour ; le vrai est découpé par l’intérieur. Le texte change donc de couleur
//   exactement au passage du bord, et chaque encre reste sur son propre fond.
import { gsap } from 'gsap';
import { clamp, h, lerp } from './format.js';
import { doughPath, fitWdth, emWidth, fontMetrics, splitName, stretch, WMIN } from './dough.js';
import { setTokens } from './palette.js';

const BIG_W = 800;
let seed = 1;

export function createWash({ sheets, frontRoot, front, geometry, reduced }) {
  let current = null; // feuille en place (ou en train de s’ouvrir)
  let live = [];      // lavages en cours, du plus ancien au plus récent

  /* ---------- feuilles ---------- */
  function makeSheet(pizza) {
    const lines = splitName(pizza, geometry().wide).map((t) => h('span', { class: 'big' }, h('b', {}, t)));
    const el = h('div', { class: 'sheet' },
      h('div', { class: 'sheet__rim' }),
      h('div', { class: 'sheet__in' }, h('div', { class: 'sheet__panel' }), h('div', { class: 'sheet__panel sheet__panel--top' }), h('div', { class: 'sheet__stage' }, ...lines)));
    setTokens(el, pizza.id);
    const s = { pizza, el, lines, rim: el.firstChild, inner: el.lastChild, k: 1, target: [] };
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
      el.firstChild.style.transform = `scale(${f.sx.toFixed(3)},${f.sy.toFixed(3)})`;
      s.target[i] = f.wdth;
    });
    pull(s, s.k);
  }
  const fit = (s) => apply(s, solve(s, geometry()));
  // k = 0 : pâte tassée ; k = 1 : étirée à fond
  function pull(s, k) {
    s.k = k;
    s.lines.forEach((el, i) => stretch(el, lerp(WMIN, s.target[i], k), lerp(500, BIG_W, k)));
  }
  function enter(s) {
    if (reduced()) return pull(s, 1);
    pull(s, 0);
    gsap.to(s, { k: 1, duration: 1.7, ease: 'elastic.out(1,0.55)', delay: 0.12, onUpdate: () => pull(s, s.k) });
    gsap.fromTo(s.lines, { yPercent: (i) => (i ? 26 : -26) }, { yPercent: 0, duration: 1.1, ease: 'expo.out', delay: 0.1 });
  }

  /* ---------- contour ---------- */
  const clip = (d) => `path("${d}")`;
  const anti = (d, W, H) => `path(evenodd,"M-9 -9H${W + 9}V${H + 9}H-9Z${d}")`;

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
    const w = {
      sheet, old, wrap, inside: [front], p: 0, seed: seed++, done: false,
      draw() {
        if (reduced()) {
          sheet.el.style.opacity = w.p; wrap.style.opacity = 1 - w.p;
          w.inside.forEach((el) => { el.style.opacity = w.p; });
          return;
        }
        const wob = 0.085 * (1 - w.p * 0.45);
        const o = { seed: w.seed, wobble: wob, turn: w.p * 1.4 };
        const r = w.p * reach;
        const lead = Math.min(r * 0.3, Math.max(W, H) * 0.045) * Math.sin(Math.min(1, w.p * 1.15) * Math.PI) ** 0.5 || 0;
        const inner = doughPath(x, y, r, o);
        const outer = doughPath(x, y, r + Math.max(0, lead), { ...o, seed: o.seed + 0.12 });
        sheet.inner.style.clipPath = clip(inner);
        sheet.rim.style.clipPath = clip(outer);
        w.inside.forEach((el) => { el.style.clipPath = clip(inner); });
        wrap.style.clipPath = anti(outer, W, H);
      },
      finish() {
        if (w.done) return;
        w.done = true; w.tween?.kill();
        live = live.filter((v) => v !== w);
        wrap.remove();
        w.inside.forEach((el) => { el.style.clipPath = ''; el.style.opacity = ''; });
        sheet.inner.style.clipPath = ''; sheet.rim.remove(); sheet.el.style.opacity = '';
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
        front.style.clipPath = ''; front.style.opacity = '';
        sheet.el.remove(); current = old;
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
