// Pointer input: yaw with inertia, clamped pitch, light pinch zoom, hover, parallax.
// No wheel listener on purpose: the page keeps its scroll. On touch screens
// vertical pans stay with the browser (touch-action: pan-y).
import { clamp } from './util.js';

export class Controls {
  constructor(canvas, h) {
    this.canvas = canvas; this.h = h;
    this.pointers = new Map();
    this.dragging = false;
    this.fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    this.prevTouch = canvas.style.touchAction;
    canvas.style.touchAction = 'pan-y';
    this.off = [];
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); this.off.push(() => t.removeEventListener(e, f, o)); };
    on(canvas, 'pointerdown', (e) => this.down(e));
    on(canvas, 'pointermove', (e) => this.move(e));
    for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) on(canvas, e, (ev) => this.up(ev));
    on(canvas, 'pointerleave', () => h.hover(null));
    if (this.fine) on(window, 'pointermove', (e) => { if (e.pointerType === 'mouse') h.parallax((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); }, { passive: true });
  }
  down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    this.vx = 0; this.span = 0;
    this.dragging = true;
    this.h.grab();
    if (this.fine) this.canvas.style.cursor = 'grabbing';
  }
  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') this.h.hover(e); return; }
    const dx = e.clientX - p.x; const dy = e.clientY - p.y;
    const dt = Math.max(1, e.timeStamp - p.t);
    p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const span = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.span) this.h.zoom(span / this.span);
      this.span = span;
      return;
    }
    const k = 5.2 / Math.min(this.canvas.clientWidth, 900);
    this.vx = this.vx * 0.6 + ((dx * k) / dt) * 1000 * 0.4;
    this.last = e.timeStamp;
    this.h.drag(dx * k, dy * 0.0042);
  }
  up(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    this.span = 0;
    if (this.pointers.size) return;
    this.dragging = false;
    this.canvas.style.cursor = '';
    const still = e.timeStamp - (this.last ?? 0) > 90;
    this.h.release(still ? 0 : clamp(this.vx, -9, 9));
  }
  dispose() { this.off.forEach((f) => f()); this.canvas.style.touchAction = this.prevTouch; this.canvas.style.cursor = ''; }
}
