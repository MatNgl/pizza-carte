// Camera framing: finds the distance and the lens shift that put the subject,
// seen from a given pitch, right in the part of the screen the UI leaves free.
import * as THREE from 'three';
import { clamp, lerp, TAU } from './util.js';

export const FOV = 27;
const DEG = Math.PI / 180;

const ring = (r, y, n = 20) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, y, Math.sin((i / n) * TAU) * r]);

function subject({ mode, exploded, layers, box }) {
  if (mode === 'box') {
    const w = (box?.width ?? 2.25) / 2; const h = box?.height ?? 0.3; const d = (box?.depth ?? 2.25) / 2;
    // corners of the box turned a little, and most of the open lid
    const yaw = 0.2; const c = Math.cos(yaw); const s = Math.sin(yaw);
    const pts = [[-w, 0, d], [w, 0, d], [-w, 0, -d], [w, 0, -d], [-w, h, d], [w, h, d], [-w * 0.92, h + 1.25, -d - 0.3], [w * 0.92, h + 1.25, -d - 0.3]];
    return { points: pts.map(([x, y, z]) => [c * x + s * z, y, -s * x + c * z]), lookAt: 0.3 };
  }
  if (exploded) return { points: [...ring(1.0, 0), ...ring(0.8, 0.45 + 0.4 * layers)], lookAt: 0.2 + 0.2 * layers };
  return { points: [...ring(1.0, 0.0), ...ring(0.97, 0.16)], lookAt: 0.06 };
}

export function solveFrame(view, insets, what) {
  const { w, h } = view;
  const L = clamp(insets.left, 0, w * 0.8); const R = clamp(insets.right, 0, w * 0.8 - L);
  const T = clamp(insets.top, 0, h * 0.8); const B = clamp(insets.bottom, 0, h * 0.8 - T);
  const fw = Math.max(80, w - L - R); const fh = Math.max(80, h - T - B);
  const aspect = fw / fh;
  const wide = clamp((aspect - 0.8) / 0.7);
  const box = what.mode === 'box';
  let pitch = lerp(box ? 47 : 53, box ? 41 : 39, wide) * DEG;
  if (what.exploded && !box) pitch = lerp(34, 24, wide) * DEG;
  // Generous: on wide screens the crust may slightly pass the free area.
  const fillW = box ? 1.02 : lerp(0.99, 1.04, wide); const fillH = box ? 0.98 : 0.94;
  const { points, lookAt } = subject(what);
  const F = h / 2 / Math.tan((FOV * DEG) / 2);
  const sp = Math.sin(pitch); const cp = Math.cos(pitch);
  const measure = (dist) => {
    let x0 = 1e9; let x1 = -1e9; let y0 = 1e9; let y1 = -1e9;
    for (const [x, y, z] of points) {
      const depth = dist - (y - lookAt) * sp - z * cp;
      const px = (F * x) / depth; const py = (F * ((y - lookAt) * cp - z * sp)) / depth;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { x0, x1, y0, y1 };
  };
  let lo = 2.6; let hi = 60;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2; const m = measure(mid);
    if (m.x1 - m.x0 > fw * fillW || m.y1 - m.y0 > fh * fillH) lo = mid; else hi = mid;
  }
  const m = measure(hi);
  return {
    pitch, dist: hi, lookAt,
    ox: L + fw / 2 - w / 2 - (m.x0 + m.x1) / 2,
    oy: T + fh / 2 - h / 2 + (m.y0 + m.y1) / 2,
  };
}

/** Half width of the world visible at the subject, on the wider side: where "off screen" begins. */
export function offscreen(view, frame) {
  const F = view.h / 2 / Math.tan((FOV * DEG) / 2);
  return ((view.w / 2 + Math.abs(frame.ox)) / F) * frame.dist;
}

export class Rig {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);
    this.frame = { pitch: 0.7, dist: 6, lookAt: 0.06, ox: 0, oy: 0 }; // where the shot rests (tweened)
    this.cine = { pitch: 0, zoom: 1, yaw: 0, roll: 0, lift: 0 };       // camera moves of the entrances
    this.user = { pitch: 0, zoom: 1 };
    this.drift = { x: 0, y: 0, tx: 0, ty: 0 };                        // pointer parallax
    this.view = { w: 1, h: 1 };
  }
  apply() {
    const { camera: c, frame: f, cine, user, drift, view } = this;
    const pitch = clamp(f.pitch + cine.pitch + user.pitch + drift.y * 0.045, 12 * DEG, 86 * DEG);
    const yaw = cine.yaw + drift.x * 0.075;
    const dist = (f.dist * cine.zoom) / user.zoom;
    const cp = Math.cos(pitch);
    const y = f.lookAt + cine.lift;
    c.position.set(Math.sin(yaw) * cp * dist, y + Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist);
    c.up.set(Math.sin(cine.roll), Math.cos(cine.roll), 0);
    c.lookAt(0, y, 0);
    c.aspect = view.w / view.h;
    c.setViewOffset(view.w, view.h, -f.ox, -f.oy, view.w, view.h); // also updates the projection
  }
}
