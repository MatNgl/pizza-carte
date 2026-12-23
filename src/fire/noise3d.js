import * as THREE from 'three';

// Bruit de gradient 3D périodique (64³, 4 canaux indépendants), base des flammes, braises et fumées.
export function makeNoise3D(size = 64, period = 8) {
  const data = new Uint8Array(size ** 3 * 4);
  let seed = 1337;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const channel = (c, per, amp, buf) => {
    const g = new Float32Array(per ** 3 * 3);
    for (let i = 0; i < per ** 3; i++) {
      const a = rand() * Math.PI * 2, z = rand() * 2 - 1, s = Math.sqrt(1 - z * z);
      g.set([Math.cos(a) * s, Math.sin(a) * s, z], i * 3);
    }
    const cell = size / per;
    const idx = new Int32Array(size), idn = new Int32Array(size), fr = new Float32Array(size), fd = new Float32Array(size);
    for (let i = 0; i < size; i++) { const p = i / cell; idx[i] = Math.floor(p); idn[i] = (idx[i] + 1) % per; fr[i] = p - idx[i]; fd[i] = fade(fr[i]); }
    let o = 0;
    for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++, o++) {
      const fx = fr[x], fy = fr[y], fz = fr[z]; let r = 0;
      for (let k = 0; k < 8; k++) {
        const i = k & 1, j = (k >> 1) & 1, l = k >> 2;
        const q = (((l ? idn[z] : idx[z]) * per + (j ? idn[y] : idx[y])) * per + (i ? idn[x] : idx[x])) * 3;
        const w = (i ? fd[x] : 1 - fd[x]) * (j ? fd[y] : 1 - fd[y]) * (l ? fd[z] : 1 - fd[z]);
        r += w * (g[q] * (fx - i) + g[q + 1] * (fy - j) + g[q + 2] * (fz - l));
      }
      buf[o] += r * amp;
    }
  };
  for (let c = 0; c < 4; c++) {
    const buf = new Float32Array(size ** 3);
    channel(c, period, 1, buf);
    channel(c, period * 2, c === 3 ? 0.55 : 0.28, buf);
    for (let i = 0; i < buf.length; i++) data[i * 4 + c] = Math.max(0, Math.min(255, 127.5 + buf[i] * 150));
  }
  const t = new THREE.Data3DTexture(data, size, size, size);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
