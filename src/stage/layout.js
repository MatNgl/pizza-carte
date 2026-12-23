// Fallback layout: seeded scatter on the real relief of the base. Used when
// public/models/layouts/<id>.json does not exist. Same output as the JSON.
import * as THREE from 'three';
import { rng, TAU, clamp } from './util.js';

/** Top surface of a mesh, rasterised on a grid seen from above. */
export class HeightField {
  constructor(n = 128, half = 1.1) {
    this.n = n; this.half = half;
    this.h = new Float32Array(n * n).fill(-1);
  }
  static of(geometry, matrix) {
    const f = new HeightField();
    const { n, half, h } = f;
    const p = geometry.attributes.position; const ix = geometry.index;
    const pts = new Float32Array(p.count * 3); const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(pts, i * 3); }
    const g = (x) => ((x + half) / (2 * half)) * n - 0.5;
    const count = ix ? ix.count : p.count;
    for (let t = 0; t < count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => 3 * (ix ? ix.getX(t + k) : t + k));
      const ax = g(pts[a]); const az = g(pts[a + 2]); const bx = g(pts[b]); const bz = g(pts[b + 2]);
      const cx = g(pts[c]); const cz = g(pts[c + 2]);
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(det) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))); const x1 = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx)));
      const z0 = Math.max(0, Math.floor(Math.min(az, bz, cz))); const z1 = Math.min(n - 1, Math.ceil(Math.max(az, bz, cz)));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const l0 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det;
        const l1 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
        if (l0 < -0.02 || l1 < -0.02 || l0 + l1 > 1.02) continue;
        const y = l0 * pts[a + 1] + l1 * pts[b + 1] + (1 - l0 - l1) * pts[c + 1];
        if (y > h[z * n + x]) h[z * n + x] = y;
      }
    }
    return f;
  }
  at(x, z) {
    const { n, half } = this;
    const i = clamp(Math.round(((x + half) / (2 * half)) * n - 0.5), 0, n - 1);
    const j = clamp(Math.round(((z + half) / (2 * half)) * n - 0.5), 0, n - 1);
    return Math.max(0, this.h[j * n + i]);
  }
  /** Least-squares plane under a disc: mean height, high point, normal. */
  sample(x, z, r) {
    let s = 0; let sx = 0; let sz = 0; let max = 0; const N = 12;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU; const c = Math.cos(a) * r; const d = Math.sin(a) * r;
      const y = this.at(x + c, z + d); s += y; sx += y * c; sz += y * d; max = Math.max(max, y);
    }
    const k = 2 / (N * r * r);
    return { mean: s / N, max, normal: new THREE.Vector3(-sx * k, 1, -sz * k).normalize() };
  }
  stamp(x, z, r, top) {
    const { n, half, h } = this; const cell = (2 * half) / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const dx = (i + 0.5) * cell - half - x; const dz = (j + 0.5) * cell - half - z;
      if (dx * dx + dz * dz < r * r) h[j * n + i] = Math.max(h[j * n + i], top);
    }
  }
}

// count, outer radius for centres, random tilt, scale range, sink
const RULES = {
  mozzarella: [9, 0.62, 0.02, 0.85, 1.15, 0.006], basil: [8, 0.6, 0.3, 0.8, 1.1, 0], tuna: [15, 0.68, 0.3, 0.8, 1.2, 0.01],
  red_onion: [13, 0.66, 0.16, 0.75, 1.15, 0.004], olive: [14, 0.7, 0.3, 0.9, 1.1, 0.006], caper: [20, 0.7, 0.5, 0.85, 1.15, 0.004],
  ham: [8, 0.56, 0.12, 0.85, 1.1, 0.004], mushroom: [15, 0.68, 0.22, 0.85, 1.15, 0.004], gorgonzola: [12, 0.66, 0.2, 0.8, 1.15, 0.01],
  goat_cheese: [7, 0.6, 0.1, 0.9, 1.1, 0.01], parmesan: [14, 0.66, 0.4, 0.75, 1.15, 0], salami: [12, 0.66, 0.1, 0.92, 1.08, 0.004],
  chili: [16, 0.7, 0.3, 0.85, 1.15, 0.002], zucchini: [9, 0.64, 0.14, 0.9, 1.1, 0.004], eggplant: [6, 0.58, 0.12, 0.9, 1.08, 0.004],
  pepper: [11, 0.64, 0.25, 0.85, 1.15, 0.002], cherry_tomato: [9, 0.66, 0.35, 0.9, 1.1, 0.01], truffle: [15, 0.66, 0.24, 0.8, 1.15, 0],
  prosciutto: [6, 0.5, 0.12, 0.9, 1.08, 0], arugula: [22, 0.62, 0.45, 0.8, 1.15, 0],
};

export function proceduralLayout(pizza, base, toppings) {
  const rand = rng(pizza.id + '/layout');
  const field = HeightField.of(base.geometry, base.matrix);
  const layers = pizza.ing.filter((i) => i.model);
  const items = [];
  const up = new THREE.Vector3(0, 1, 0);
  layers.forEach((ing, layer) => {
    const [count, outer, tilt, s0, s1, sink] = RULES[ing.model] ?? [10, 0.65, 0.2, 0.9, 1.1, 0];
    const variants = toppings.get(ing.model).variants;
    const placed = [];
    for (let i = 0; i < count; i++) {
      const v = variants[i % variants.length];
      const s = s0 + rand() * (s1 - s0);
      const r = v.radius * s;
      // best candidate: far from its own kind, clear of the crust
      let best = null; let score = -1e9;
      for (let k = 0; k < 24; k++) {
        const a = rand() * TAU; const d = Math.sqrt(rand()) * Math.min(outer, Math.max(0.3, 0.84 - r * 0.72));
        const x = Math.cos(a) * d; const z = Math.sin(a) * d;
        let m = 1; for (const q of placed) m = Math.min(m, Math.hypot(q.x - x, q.z - z));
        const crowd = field.sample(x, z, r * 0.7).max;
        const sc = m - crowd * 1.4;
        if (sc > score) { score = sc; best = { x, z }; }
      }
      placed.push(best);
      const f = field.sample(best.x, best.z, r * 0.6);
      const q = new THREE.Quaternion().setFromUnitVectors(up, f.normal.lerp(up, 0.3).normalize());
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(i * 2.4), 0, Math.sin(i * 2.4)), (rand() - 0.5) * tilt));
      q.multiply(new THREE.Quaternion().setFromAxisAngle(up, rand() * TAU));
      const y = f.mean * 0.55 + f.max * 0.45 - sink;
      field.stamp(best.x, best.z, r * 0.6, y + v.height * s * 0.5);
      items.push({ n: v.name, ing: ing.id, p: [best.x, y, best.z], q: q.toArray(), s, t: (layer + (i + rand() * 0.6) / count) / layers.length });
    }
  });
  return { base: pizza.base, contact: null, items, procedural: true };
}
