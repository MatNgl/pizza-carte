// Code-made stand-ins, used only when a GLB is missing. Same shape as the real
// assets: bases have radial UV0, toppings expose variants <name>_a, _b, _c.
import * as THREE from 'three';
import { rng, TAU, tileNoise, smooth, lerp } from './util.js';

function canvasTexture(size, paint, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  paint(img.data, size);
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  return t;
}

const BASES = {
  margherita: { a: [158, 34, 14], b: [242, 226, 196], cover: 0.66 },
  rosso: { a: [168, 44, 18], b: [240, 206, 140], cover: 0.44 },
  bianco: { a: [238, 219, 178], b: [250, 238, 212], cover: 0.5 },
};

export function placeholderBase(name) {
  const spec = BASES[name] ?? BASES.rosso;
  const N = 256;
  const n1 = tileNoise(N, 5, 5, name + 'n1');
  const n2 = tileNoise(N, 14, 4, name + 'n2');
  const at = (n, x, y) => n[(((y * N) | 0) & (N - 1)) * N + (((x * N) | 0) & (N - 1))];

  // Profile: r, y. The arc length drives the UV radius.
  const prof = [[0, 0.05], [0.2, 0.052], [0.4, 0.05], [0.6, 0.052], [0.74, 0.055], [0.8, 0.075], [0.85, 0.12],
    [0.9, 0.158], [0.95, 0.155], [0.99, 0.12], [1.01, 0.07], [0.99, 0.02], [0.95, 0]];
  const curve = new THREE.CatmullRomCurve3(prof.map(([r, y]) => new THREE.Vector3(r, y, 0)));
  const rings = 56; const seg = 160;
  const pos = []; const uv = []; const idx = [];
  for (let i = 0; i <= rings; i++) {
    const p = curve.getPointAt(i / rings);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU; const c = Math.cos(a); const s = Math.sin(a);
      const k = smooth(0.78, 0.95, p.x);
      const wob = 1 + k * 0.05 * (at(n1, 0.5 + c * 0.2, 0.5 + s * 0.2) - 0.5);
      const lump = (at(n1, 0.5 + p.x * c * 0.4, 0.5 + p.x * s * 0.4) - 0.5) * (0.018 + 0.09 * k);
      pos.push(p.x * wob * c, Math.max(0, p.y + (p.y > 0.03 ? lump : 0)), p.x * wob * s);
      const ur = (i / rings) * 0.49;
      uv.push(0.5 + c * ur, 0.5 + s * ur);
      if (i < rings && j < seg) {
        const q = i * (seg + 1) + j;
        idx.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();

  const S = 1024;
  const field = (px, py) => {
    const u = px / S; const v = py / S;
    const r = Math.hypot(u - 0.5, v - 0.5) / 0.49;
    const crust = smooth(0.68, 0.76, r + (at(n2, u, v) - 0.5) * 0.06);
    const cheese = smooth(spec.cover, spec.cover + 0.05, at(n1, u, v) + (at(n2, u, v) - 0.5) * 0.25);
    return { u, v, r, crust, cheese };
  };
  const map = canvasTexture(S, (d) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const f = field(x, y); const o = (y * S + x) * 4;
      const n = at(n2, f.u, f.v); const m = at(n1, f.v, f.u);
      const char = smooth(0.6, 0.72, m * 0.6 + n * 0.45) * smooth(0.72, 0.85, f.r);
      const toast = smooth(0.52, 0.72, n) * f.cheese;
      for (let k = 0; k < 3; k++) {
        let c = lerp(spec.a[k], spec.b[k], f.cheese) * (0.82 + n * 0.36);
        c = lerp(c, [196, 116, 44][k], toast * 0.55);
        c = lerp(c, lerp([226, 170, 100][k], [176, 98, 40][k], n), f.crust);
        c = lerp(c, [44, 24, 16][k], char * 0.85);
        d[o + k] = c;
      }
      d[o + 3] = 255;
    }
  });
  const orm = canvasTexture(S / 2, (d, s) => {
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const f = field(x * 2, y * 2); const o = (y * s + x) * 4;
      d[o] = 255; d[o + 1] = 255 * lerp(lerp(0.3, 0.42, f.cheese), 0.82, f.crust); d[o + 2] = 0; d[o + 3] = 255;
    }
  }, false);
  const material = new THREE.MeshPhysicalMaterial({ map, roughnessMap: orm, metalness: 0, roughness: 1 });
  return { geometry, material, matrix: new THREE.Matrix4(), placeholder: true };
}

function bend(geometry, fn) {
  const p = geometry.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.translate(0, -geometry.boundingBox.min.y, 0);
  return geometry;
}
const disc = (r, h, seg = 28) => new THREE.CylinderGeometry(r, r * 0.97, h, seg, 2);
const sheet = (w, d, amp, k, seed) => bend(new THREE.BoxGeometry(w, 0.014, d, 18, 1, 14), (v) => {
  const e = 1 - 0.22 * Math.abs(Math.sin(v.x * 9 + seed));
  v.z *= e; v.y += amp * Math.sin(v.x * k + seed) * Math.cos(v.z * k * 0.7 + seed * 2);
});
const lump = (r, sq, seed) => {
  const f = rng(seed + 'l'); const a = f() * 9;
  return bend(new THREE.IcosahedronGeometry(r, 4), (v) => {
    const n = 1 + 0.22 * Math.sin(v.x * 17 + a) * Math.cos(v.z * 14 + a) + 0.1 * Math.sin(v.y * 40 + a);
    v.multiplyScalar(n); v.y *= sq;
  });
};

const TOPPINGS = {
  mozzarella: { c: '#f7eedd', r: 0.34, make: (i) => lump(0.17 - i * 0.02, 0.24, 'moz' + i) },
  basil: { c: '#2f6b1f', r: 0.5, make: (i) => bend(new THREE.SphereGeometry(0.15 - i * 0.015, 24, 14), (v) => {
    const t = v.x / 0.15; v.z *= 0.62 * (1 - 0.35 * t); v.y = v.y * 0.04 + 0.3 * v.z * v.z / 0.15 + 0.05 * t * t;
  }) },
  tuna: { c: '#c69b78', r: 0.62, make: (i) => lump(0.1 - i * 0.015, 0.55, 'tuna' + i) },
  red_onion: { c: '#8d3560', r: 0.35, make: (i) => new THREE.TorusGeometry(0.13 - i * 0.02, 0.011, 8, 40, i === 2 ? 3 : TAU).rotateX(Math.PI / 2).translate(0, 0.011, 0) },
  olive: { c: '#231a20', r: 0.25, make: (i) => new THREE.TorusGeometry(0.042, 0.021, 12, 26).scale(1, 1, 1.2).rotateX(Math.PI / 2 + i * 0.1).translate(0, 0.026, 0) },
  caper: { c: '#56652c', r: 0.4, make: (i) => new THREE.SphereGeometry(0.026 - i * 0.003, 14, 10).translate(0, 0.024, 0) },
  ham: { c: '#e59a94', r: 0.42, make: (i) => sheet(0.42 - i * 0.05, 0.32, 0.035, 11, i) },
  prosciutto: { c: '#b8483f', r: 0.4, make: (i) => sheet(0.56 - i * 0.05, 0.28, 0.055, 13, i + 3) },
  mushroom: { c: '#d9c3a0', r: 0.6, make: (i) => bend(disc(0.12 - i * 0.012, 0.024), (v) => { if (v.z > 0.03) v.x *= 0.45; }) },
  gorgonzola: { c: '#e9e2c6', r: 0.5, make: (i) => lump(0.1 - i * 0.01, 0.42, 'gor' + i) },
  goat_cheese: { c: '#fbf6ea', r: 0.7, make: (i) => bend(disc(0.13 - i * 0.012, 0.045), (v) => { v.y *= 1 - 2.5 * (v.x * v.x + v.z * v.z); }) },
  parmesan: { c: '#ecd08c', r: 0.55, make: (i) => sheet(0.22 - i * 0.04, 0.11, 0.022, 14, i + 7) },
  salami: { c: '#a5281b', r: 0.36, make: (i) => bend(disc(0.165 - i * 0.012, 0.016, 36), (v) => { v.y += 1.6 * (v.x * v.x + v.z * v.z); }) },
  chili: { c: '#c21a10', r: 0.25, make: (i) => new THREE.TorusGeometry(0.036, 0.011, 8, 22, i === 2 ? 4 : TAU).rotateX(Math.PI / 2).translate(0, 0.012, 0) },
  zucchini: { c: '#a9b45c', r: 0.45, make: (i) => bend(disc(0.13 - i * 0.012, 0.022), (v) => { v.x *= 1.25; }) },
  eggplant: { c: '#5a3a3c', r: 0.45, make: (i) => bend(disc(0.16 - i * 0.012, 0.022), (v) => { v.x *= 1.2; }) },
  pepper: { c: '#d8451a', r: 0.3, make: (i) => sheet(0.3 - i * 0.04, 0.075, 0.03, 9, i + 1) },
  cherry_tomato: { c: '#cf2413', r: 0.22, make: () => new THREE.SphereGeometry(0.075, 24, 12, 0, TAU, 0, Math.PI / 2) },
  truffle: { c: '#3b2c23', r: 0.7, make: (i) => bend(disc(0.1 - i * 0.012, 0.009), (v) => { v.y += 0.02 * Math.sin(v.x * 25); }) },
  arugula: { c: '#3d7424', r: 0.5, make: (i) => bend(new THREE.BoxGeometry(0.34 - i * 0.03, 0.006, 0.1, 24, 1, 6), (v) => {
    v.z *= 0.25 + Math.abs(Math.sin(v.x * 26 + 1)) * (0.6 + v.x * 1.6); v.y += 0.5 * v.x * v.x + 0.02 * Math.sin(v.x * 20);
  }) },
};

export function placeholderTopping(name) {
  const spec = TOPPINGS[name] ?? { c: '#cc8844', r: 0.5, make: (i) => lump(0.08, 0.6, name + i) };
  const map = canvasTexture(128, (d, s) => {
    const n = tileNoise(s, 6, 4, name); const c = new THREE.Color(spec.c).convertLinearToSRGB(); const rgb = [c.r, c.g, c.b];
    for (let i = 0; i < s * s; i++) {
      for (let k = 0; k < 3; k++) d[i * 4 + k] = 255 * rgb[k] * (0.72 + n[i] * 0.55);
      d[i * 4 + 3] = 255;
    }
  });
  const material = new THREE.MeshPhysicalMaterial({ map, roughness: spec.r, metalness: 0, side: THREE.DoubleSide });
  const variants = [0, 1, 2].map((i) => ({ name: `${name}_${'abc'[i]}`, geometry: spec.make(i), matrix: new THREE.Matrix4() }));
  return { variants, material, placeholder: true };
}

export function placeholderBox() {
  const mat = new THREE.MeshPhysicalMaterial({ color: '#c79a63', roughness: 0.9, side: THREE.DoubleSide });
  const W = 2.2; const H = 0.3; const T = 0.03;
  const slab = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  const base = new THREE.Group(); base.name = 'box_base';
  base.add(slab(W, T, W, 0, T / 2, 0), slab(W, H, T, 0, H / 2, W / 2), slab(W, H, T, 0, H / 2, -W / 2),
    slab(T, H, W, W / 2, H / 2, 0), slab(T, H, W, -W / 2, H / 2, 0));
  const lid = new THREE.Group(); lid.name = 'box_lid';
  lid.position.set(0, H, -W / 2);
  const print = new THREE.MeshPhysicalMaterial({ color: '#a92a18', roughness: 0.85 });
  const mark = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.05, 12, 60).rotateX(Math.PI / 2), print);
  mark.position.set(0, T, W / 2); mark.scale.y = 0.1;
  lid.add(slab(W + 0.05, T, W + 0.05, 0, T / 2, W / 2), slab(W + 0.05, 0.2, T, 0, -0.09, W + 0.02), mark);
  const g = new THREE.Group(); g.add(base, lid);
  return { scene: g, placeholder: true };
}
