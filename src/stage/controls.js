// Pointer input. One finger or the mouse: turn (yaw free, pitch clamped, both with inertia).
// Two fingers: zoom around the point between them, and pan. Double tap or double click:
// zoom in there, or reset. The second finger may land beside the pizza, on the panel: it counts.
// Trackpad pinch and ctrl + wheel zoom too; a plain wheel is
// left to the page. The browser's own page zoom is kept away from the canvas.
import { clamp } from './util.js';

const TAP_MOVE = 10; const TAP_TIME = 320;

export class Controls {
  constructor(canvas, h) {
    this.canvas = canvas; this.h = h;
    this.pointers = new Map();
    this.dragging = false; this.pinching = false;
    this.vx = this.vy = 0;
    this.fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    this.prevTouch = canvas.style.touchAction;
    canvas.style.touchAction = 'none';
    this.off = [];
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); this.off.push(() => t.removeEventListener(e, f, o)); };
    const active = { passive: false };
    on(canvas, 'pointerdown', (e) => this.down(e));
    on(canvas, 'pointermove', (e) => this.move(e));
    for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) on(canvas, e, (ev) => this.up(ev));
    on(canvas, 'pointerleave', () => h.hover(null));
    on(canvas, 'wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const d = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      h.wheel(Math.exp(clamp(-d * 0.01, -0.3, 0.3)), ...this.at(e));
    }, active);
    // Safari: these come with the pointer events on a phone, alone with a Mac trackpad
    on(canvas, 'gesturestart', (e) => { e.preventDefault(); this.scale = 1; }, active);
    on(canvas, 'gesturechange', (e) => {
      e.preventDefault();
      if (!this.pointers.size) h.wheel(e.scale / (this.scale || 1), ...this.at(e));
      this.scale = e.scale;
    }, active);
    on(canvas, 'gestureend', (e) => e.preventDefault(), active);
    on(canvas, 'touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, active);
    const beside = { capture: true, passive: true }; // a finger that is not on the canvas
    on(window, 'pointerdown', (e) => {
      if (e.pointerType !== 'touch' || e.target === canvas) return;
      if (this.pointers.size === 1) this.down(e); else this.beside = { pointerId: e.pointerId, target: e.target, pointerType: 'touch', button: 0, clientX: e.clientX, clientY: e.clientY, timeStamp: e.timeStamp };
    }, beside);
    on(window, 'pointermove', (e) => { if (this.beside?.pointerId === e.pointerId) Object.assign(this.beside, { clientX: e.clientX, clientY: e.clientY, timeStamp: e.timeStamp }); }, beside);
    for (const t of ['pointerup', 'pointercancel']) on(window, t, (e) => { if (e.isTrusted && this.beside?.pointerId === e.pointerId) this.beside = null; }, beside);
    on(document, 'gesturestart', (e) => { if (this.pointers.size) e.preventDefault(); }, active); // Safari would zoom the whole page
    if (this.fine) on(window, 'pointermove', (e) => { if (e.pointerType === 'mouse') h.parallax((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); }, { passive: true });
  }
  at(p) { const r = this.canvas.getBoundingClientRect(); return [(p.clientX ?? p.x) - r.left, (p.clientY ?? p.y) - r.top]; }

  down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.pointers.size >= 2) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    this.vx = this.vy = 0; this.pair = null;
    this.tap = this.pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    this.dragging = true;
    if (this.pointers.size === 2) this.pinching = true;
    this.h.grab();
    const other = e.target === this.canvas && this.pointers.size === 1 ? this.beside : null; // the first finger was beside: the page lets go of it, both now zoom
    if (other) { this.beside = null; other.target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: other.pointerId, isPrimary: true, bubbles: true })); this.down(other); }
    if (this.fine) this.canvas.style.cursor = 'grabbing';
  }
  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') this.h.hover(e); return; }
    const dx = e.clientX - p.x; const dy = e.clientY - p.y;
    const dt = Math.max(1, e.timeStamp - p.t);
    p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp;
    if (this.tap && Math.hypot(p.x - this.tap.x, p.y - this.tap.y) > TAP_MOVE) this.tap = null;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const pair = { span: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const q = this.pair; this.pair = pair;
      if (q) this.h.pinch(pair.span / q.span, ...this.at(pair), pair.x - q.x, pair.y - q.y);
      return;
    }
    const k = 5.2 / Math.min(this.canvas.clientWidth, 900);
    this.vx = this.vx * 0.6 + ((dx * k) / dt) * 1000 * 0.4;
    this.vy = this.vy * 0.6 + ((dy * 0.0042) / dt) * 1000 * 0.4;
    this.last = e.timeStamp;
    this.h.drag(dx * k, dy * 0.0042);
  }
  up(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    this.pair = null;
    if (this.pinching) { this.pinching = false; this.h.pinchEnd(); }
    if (this.pointers.size) { this.vx = this.vy = 0; return; } // the finger left keeps turning the pizza
    this.dragging = false;
    this.canvas.style.cursor = '';
    const still = e.timeStamp - (this.last ?? 0) > 90;
    this.h.release(still ? 0 : clamp(this.vx, -9, 9), still ? 0 : clamp(this.vy, -5, 5));
    const { tap, prev } = this; this.tap = null; this.prev = null;
    if (e.type !== 'pointerup' || !tap || e.timeStamp - tap.t > TAP_TIME) return;
    if (prev && tap.t - prev.t < TAP_TIME && Math.hypot(tap.x - prev.x, tap.y - prev.y) < 34) this.h.doubleTap(...this.at(tap));
    else this.prev = { x: tap.x, y: tap.y, t: e.timeStamp };
  }
  dispose() { this.off.forEach((f) => f()); this.canvas.style.touchAction = this.prevTouch; this.canvas.style.cursor = ''; }
}
