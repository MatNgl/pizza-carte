// Camera framing: finds the distance and the lens shift that put the subject,
// seen from a given pitch, right in the part of the screen the UI leaves free.
import * as THREE from 'three';
import { clamp, damp, lerp, TAU } from './util.js';

export const FOV = 27;
const DEG = Math.PI / 180;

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
    this.frame = { pitch: 0.7, dist: 6, lookAt: 0.06, ox: 0, oy: 0 }; // where the shot rests, follows goal
    this.goal = { ...this.frame };
    this.speed = { pitch: 0, dist: 0, lookAt: 0, ox: 0, oy: 0 };
    this.omega = 8; this.omegaGoal = 8;
    this.cine = { pitch: 0, zoom: 1, yaw: 0, roll: 0, lift: 0 };       // camera moves of the entrances
    this.user = { pitch: 0, zoom: 1 };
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
