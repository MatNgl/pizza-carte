export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent damping factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

export function rng(seed) {
  let a = typeof seed === 'string' ? hash(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Tileable value-noise fbm on a size×size grid, 0..1 (used for textures and steam). */
export function tileNoise(size, cells, octaves, seed) {
  const r = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 1; let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const g = Float32Array.from({ length: n * n }, r);
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n; const y0 = fy | 0; const ty = fy - y0; const sy = ty * ty * (3 - 2 * ty);
      const a = y0 * n; const b = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n; const x0 = fx | 0; const tx = fx - x0; const sx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % n;
        out[y * size + x] += amp * lerp(lerp(g[a + x0], g[a + x1], sx), lerp(g[b + x0], g[b + x1], sx), sy);
      }
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

export const nextFrame = () => new Promise((r) => {
  let done = false; const go = () => { if (!done) { done = true; r(); } };
  requestAnimationFrame(go); setTimeout(go, 60);
});
export const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 400));
