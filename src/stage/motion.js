// How each kind of topping falls and settles. Pure functions of time: the whole
// rain can be evaluated at any instant, forwards or backwards.
import * as THREE from 'three';
import { rng, TAU, smooth, clamp } from './util.js';

const KIND = {
  basil: 'leaf', arugula: 'leaf', parmesan: 'flake', truffle: 'flake',
  mozzarella: 'pool', gorgonzola: 'pool', goat_cheese: 'slab', tuna: 'thud', mushroom: 'thud', pepper: 'strip',
  salami: 'slap', zucchini: 'slap', eggplant: 'slap', ham: 'drape', prosciutto: 'drape',
  olive: 'bounce', caper: 'seed', cherry_tomato: 'bounce', chili: 'hoop', red_onion: 'ring',
};

// dur: fall time · h: drop height · spin: tumble in rad · hop: rebound height ·
// sq: squash at impact · sway: side drift · hit: kick given to the pizza
const FEEL = {
  leaf: { dur: 0.95, h: 1.75, spin: 2.6, hop: 0, sq: 0, sway: 0.24, hit: 0, end: 0.5 },
  flake: { dur: 0.68, h: 2.0, spin: 5, hop: 0.018, sq: 0, sway: 0.08, hit: 0, end: 0.4 },
  pool: { dur: 0.46, h: 2.4, spin: 0.5, hop: 0, sq: 1, sway: 0, hit: 0.5, end: 0.75 },
  thud: { dur: 0.46, h: 2.3, spin: 3.4, hop: 0.03, sq: 0.2, sway: 0.03, hit: 0.5, end: 0.5 },
  slap: { dur: 0.5, h: 2.4, spin: 3.8, hop: 0.016, sq: 0.16, sway: 0.02, hit: 0.9, end: 0.5 },
  drape: { dur: 0.62, h: 2.1, spin: 1.5, hop: 0, sq: 0.55, sway: 0.08, hit: 0.6, end: 0.7 },
  bounce: { dur: 0.42, h: 2.2, spin: 7, hop: 0.085, sq: 0.08, sway: 0.03, hit: 0.15, end: 0.6 },
  slab: { dur: 0.44, h: 2.4, spin: 1.5, hop: 0.012, sq: 0.24, sway: 0, hit: 1, end: 0.55 },       // round of goat cheese: heavy, soft, lands flat
  strip: { dur: 0.52, h: 2.2, spin: 2.8, hop: 0.012, sq: 0.38, sway: 0.05, hit: 0.35, end: 0.6 },  // roasted pepper: limp
  seed: { dur: 0.4, h: 2.1, spin: 8, hop: 0.055, sq: 0, sway: 0.02, hit: 0, end: 0.5 },
  hoop: { dur: 0.46, h: 2.1, spin: 6, hop: 0.04, sq: 0.06, sway: 0.05, hit: 0.05, end: 0.5 },
  ring: { dur: 0.6, h: 2.0, spin: 5.5, hop: 0.03, sq: 0.1, sway: 0.08, hit: 0.1, end: 0.5 },
};

/** Seconds between the first and the last landing. */
export const RAIN_SPAN = 1.42;
/** The rain clock runs from RAIN_START to RAIN_END; first landing near 0. */
export const RAIN_START = -0.95;
export const RAIN_END = RAIN_SPAN + 0.8;

/** An extra falls on its own clock, faster: the first piece lands EXTRA_SPAN before the last. */
export const EXTRA_SPAN = 0.55; export const EXTRA_START = -0.5; export const EXTRA_END = EXTRA_SPAN + 0.8;

export function motionFor(item, model, seed, extra = false) {
  const r = rng(seed);
  const f = FEEL[KIND[model] ?? 'thud'];
  const a = r() * TAU;
  return {
    f,
    land: clamp(item.t ?? 0.5) * (extra ? EXTRA_SPAN : RAIN_SPAN) + (r() - 0.5) * 0.09,
    dur: f.dur * (0.9 + r() * 0.2) * (extra ? 0.8 : 1),
    h: f.h * (0.88 + r() * 0.24) * (extra ? 0.6 : 1),
    axis: new THREE.Vector3(Math.cos(a), (r() - 0.5) * 0.8, Math.sin(a)).normalize(),
    spin: f.spin * (0.6 + r() * 0.8) * (r() < 0.5 ? -1 : 1),
    dir: r() * TAU,
    ph: r() * TAU,
    hop: f.hop * (0.5 + r()),
  };
}

const POSE = { y: 0, dx: 0, dz: 0, ang: 0, sx: 1, sy: 1, seen: 1, ao: 1 };

/** Offsets from the resting pose at rain time `clock`. Returns a shared object. */
export function poseAt(m, clock) {
  const o = POSE;
  const { f } = m;
  const t = clock - m.land;
  o.y = o.dx = o.dz = o.ang = 0; o.sx = o.sy = 1; o.seen = 1; o.ao = smooth(-0.06, 0.13, t);
  if (t >= f.end) return o;
  if (t < 0) {
    const u = clamp(1 + t / m.dur);
    const left = 1 - u;
    const leaf = f.sway > 0.2;
    o.y = leaf ? m.h * Math.pow(left, 1.2) : m.h * (1 - u * u);
    const sway = Math.sin(u * 7.5 + m.ph) * f.sway * Math.sqrt(left) * smooth(0, 0.25, left);
    o.dx = Math.cos(m.dir) * sway; o.dz = Math.sin(m.dir) * sway;
    o.ang = m.spin * Math.pow(left, 1.15) + (leaf ? Math.cos(u * 7.5 + m.ph) * 0.75 * smooth(0, 0.4, left) : 0);
    o.seen = smooth(0, 0.16, u);
    if (f.sq === 1) { o.sx = 0.66; o.sy = 1.7; }
    return o;
  }
  // landed
  if (f.sq === 1) {
    // melted cheese: a blob that spreads, overshoots, relaxes
    const k = 1 - Math.exp(-7.5 * t) * Math.cos(13 * t);
    o.sx = 0.66 + 0.34 * k;
    o.sy = 1 + 0.7 * Math.exp(-16 * t) - 0.35 * Math.exp(-5 * t) * Math.sin(Math.min(Math.PI, 9 * t));
    return o;
  }
  if (m.hop > 0) {
    const d1 = 0.09 + Math.sqrt(m.hop) * 0.55; const d2 = d1 * 0.55;
    const x = t < d1 ? t / d1 : t < d1 + d2 ? (t - d1) / d2 : 1;
    const arc = 4 * x * (1 - x) * (t < d1 ? 1 : 0.28);
    o.y = m.hop * arc;
    o.ang = m.hop * 5 * arc * Math.sign(m.spin);
  }
  if (f.sway > 0.2) {
    o.ang = Math.sin(t * 15) * 0.16 * Math.exp(-8 * t) * Math.sign(m.spin);
  } else if (f.sq) {
    const w = f.sq * Math.exp(-11 * t) * Math.cos(26 * t);
    o.sy = 1 - w * (t < 0.02 ? t / 0.02 : 1);
    o.sx = 1 + w * 0.3;
  }
  const fade = smooth(f.end, f.end * 0.75, t); // land exactly on the rest pose
  o.y *= fade; o.ang *= fade; o.sx = 1 + (o.sx - 1) * fade; o.sy = 1 + (o.sy - 1) * fade;
  return o;
}
