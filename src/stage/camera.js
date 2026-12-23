// Camera framing: finds the distance and the lens shift that put the subject,
// seen from a given pitch, right in the part of the screen the UI leaves free.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, TAU } from './util.js';

export const FOV = 27;
const DEG = Math.PI / 180;
export const PITCH_MIN = 9 * DEG; export const PITCH_MAX = 87 * DEG;
export const ZOOM_MIN = 0.85; export const ZOOM_MAX = 2.6;

const ring = (r, y, n = 20) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, y, Math.sin((i / n) * TAU) * r]);

function subject({ mode, exploded, layers, box }) {
  const floor = mode === 'box' ? box?.floor ?? 0.03 : 0;
  if (exploded) return { points: [...ring(1.0, floor), ...ring(0.8, 0.34 + 0.33 * layers + floor)], lookAt: 0.15 + 0.17 * layers };
  if (mode === 'closed-box') { // the reveal of the printed lid
    const w = (box?.width ?? 2.25) / 2; const h = box?.height ?? 0.3; const d = (box?.depth ?? 2.25) / 2;
    return { points: [[-w, 0, d], [w, 0, d], [-w, h, -d], [w, h, -d], [-w, h, d], [w, h, d]], lookAt: 0.06 };
  }
  return { points: [...ring(1.0, floor), ...ring(0.97, 0.16 + floor)], lookAt: 0.06 + floor };
}

export function solveFrame(view, insets, what) {
  const { w, h } = view;
  const L = clamp(insets.left, 0, w * 0.8); const R = clamp(insets.right, 0, w * 0.8 - L);
  const T = clamp(insets.top, 0, h * 0.8); const B = clamp(insets.bottom, 0, h * 0.8 - T);
  const fw = Math.max(80, w - L - R); const fh = Math.max(80, h - T - B);
  const aspect = fw / fh;
  const wide = clamp((aspect - 0.8) / 0.7);
  const box = what.mode !== 'table';
  // Tall free areas are seen from higher up, so that the disc fills them better.
  let pitch = (aspect < 0.8 ? lerp(60, 53, clamp((aspect - 0.5) / 0.3)) : lerp(53, 39, wide)) * DEG;
  if (box) pitch += lerp(0, 4, wide) * DEG; // look into the box rather than at its front
  if (what.exploded) pitch = lerp(34, 24, wide) * DEG;
  // The box is only a setting: the pizza keeps the size it has on the table, the cardboard bleeds.
  const fillW = 0.965; const fillH = 0.92;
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
    rx: (m.x1 - m.x0) / 2, ry: (m.y1 - m.y0) / 2, // half size of the subject on screen
    ox: L + fw / 2 - w / 2 - (m.x0 + m.x1) / 2,
    oy: T + fh / 2 - h / 2 + (m.y0 + m.y1) / 2,
  };
}

/** Half width of the world visible at the subject, on the wider side: where "off screen" begins. */
export function offscreen(view, frame) {
  const F = view.h / 2 / Math.tan((FOV * DEG) / 2);
  return ((view.w / 2 + Math.abs(frame.ox)) / F) * frame.dist;
}

/** Rubber band: free inside the limits, more and more resistance beyond. */
const band = (v, lo, hi, give) => (v > hi ? hi + give * (1 - Math.exp((hi - v) / (give * 2))) : v < lo ? lo - give * (1 - Math.exp((v - lo) / (give * 2))) : v);

/** The visitor's zoom z and pan x, y (pixels: how far the pizza's centre moved on screen). */
class Lens {
  constructor(rig) {
    this.rig = rig;
    this.z = 1; this.x = 0; this.y = 0;
    this.to = { z: 1, x: 0, y: 0 }; this.rate = 9;
    this.raw = null; // during a pinch: values before the rubber band
  }
  /** Pan allowed at zoom z: the crust can come to the middle of the free area, not the void. */
  limit(z) {
    const { rx, ry } = this.rig.frame; const k = z <= 1 ? 0 : z - 1 + 0.55 * smooth(1, 1.5, z);
    return [rx * k, ry * k];
  }
  hold(x, y, z, soft) {
    const [lx, ly] = this.limit(z); const n = Math.hypot(x / Math.max(lx, 1), y / Math.max(ly, 1));
    if (n <= 1) return [x, y];
    const give = soft ? 46 / Math.max(lx, ly, 46) : 0;
    const k = (soft ? band(n, 0, 1, give) : 1) / n;
    return [x * k, y * k];
  }
  /** Shift that keeps the screen point (px, py) in place while the zoom is multiplied by k. */
  anchor(px, py, k, x, y) {
    const { view, frame } = this.rig;
    return [x + (px - view.w / 2 - frame.ox - x) * (1 - k), y + (py - view.h / 2 - frame.oy - y) * (1 - k)];
  }
  pinch(k, px, py, dx, dy) {
    const r = this.raw ??= { z: this.z, x: this.x, y: this.y };
    r.z = clamp(r.z * k, 0.3, 8);
    const z = band(r.z, ZOOM_MIN, ZOOM_MAX, r.z > 1 ? 0.45 : 0.14);
    [r.x, r.y] = this.anchor(px, py, z / this.z, r.x, r.y);
    r.x += dx; r.y += dy;
    this.z = z; [this.x, this.y] = this.hold(r.x, r.y, z, true);
    Object.assign(this.to, { z, x: this.x, y: this.y });
  }
  /** Back inside the limits after a pinch. */
  settle() {
    this.raw = null;
    const z = clamp(this.z, ZOOM_MIN, ZOOM_MAX); const [x, y] = this.hold(this.x, this.y, z);
    this.to = { z, x, y }; this.rate = 11;
  }
  zoomTo(z, px, py, rate) {
    const t = this.to; z = clamp(z, ZOOM_MIN, ZOOM_MAX);
    const [x, y] = this.anchor(px, py, z / t.z, t.x, t.y); const [hx, hy] = this.hold(x, y, z);
    this.to = { z, x: hx, y: hy }; this.rate = rate; this.raw = null;
  }
  reset(rate = 7) { this.to = { z: 1, x: 0, y: 0 }; this.rate = rate; this.raw = null; }
  follow(dt) {
    if (this.raw) return;
    const k = damp(this.rate, dt); const { to } = this;
    this.z += (to.z - this.z) * k; this.x += (to.x - this.x) * k; this.y += (to.y - this.y) * k;
    if (!this.moving) { this.z = to.z; this.x = to.x; this.y = to.y; }
  }
  get moving() { return Math.abs(this.z - this.to.z) > 0.0008 || Math.abs(this.x - this.to.x) + Math.abs(this.y - this.to.y) > 0.15; }
}

export class Rig {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);
    this.frame = { pitch: 0.7, dist: 6, lookAt: 0.06, ox: 0, oy: 0, rx: 100, ry: 100 }; // where the shot rests, follows goal
    this.goal = { ...this.frame };
    this.speed = { pitch: 0, dist: 0, lookAt: 0, ox: 0, oy: 0, rx: 0, ry: 0 };
    this.omega = 8; this.omegaGoal = 8;
    this.cine = { pitch: 0, zoom: 1, yaw: 0, roll: 0, lift: 0 };       // camera moves of the entrances
    this.user = { pitch: 0 };
    this.lens = new Lens(this);
    this.drift = { x: 0, y: 0, tx: 0, ty: 0 };                        // pointer parallax
    this.view = { w: 1, h: 1 };
  }
  /** Critically damped spring towards goal: can be retargeted at every frame, keeps its velocity. */
  follow(dt) {
    this.omega += (this.omegaGoal - this.omega) * damp(30, dt);
    const w = this.omega; const e = Math.exp(-w * dt);
    for (const k in this.goal) {
      const x = this.frame[k] - this.goal[k]; const v = this.speed[k]; const c = v + w * x;
      this.frame[k] = this.goal[k] + (x + c * dt) * e;
      this.speed[k] = (v - w * c * dt) * e;
    }
  }
  snap() { Object.assign(this.frame, this.goal); for (const k in this.speed) this.speed[k] = 0; }
  get moving() {
    const { frame: f, goal: g } = this;
    return Math.abs(f.dist - g.dist) > 0.002 || Math.abs(f.ox - g.ox) + Math.abs(f.oy - g.oy) > 0.3 || Math.abs(f.pitch - g.pitch) > 0.0005;
  }
  apply() {
    const { camera: c, frame: f, cine, user, drift, view } = this;
    const pitch = clamp(f.pitch + cine.pitch + user.pitch + drift.y * 0.045, PITCH_MIN, PITCH_MAX);
    const yaw = cine.yaw + drift.x * 0.075;
    const dist = f.dist * cine.zoom;
    const cp = Math.cos(pitch);
    const y = f.lookAt + cine.lift;
    c.position.set(Math.sin(yaw) * cp * dist, y + Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist);
    c.up.set(Math.sin(cine.roll), Math.cos(cine.roll), 0);
    c.lookAt(0, y, 0);
    c.aspect = view.w / view.h;
    // Lens shift and zoom are done on the picture plane: the point under the fingers stays there.
    const z = this.lens.z;
    c.setViewOffset(view.w, view.h, view.w / 2 - (view.w / 2 + f.ox + this.lens.x) / z, view.h / 2 - (view.h / 2 + f.oy + this.lens.y) / z, view.w / z, view.h / z); // also updates the projection
  }
}
