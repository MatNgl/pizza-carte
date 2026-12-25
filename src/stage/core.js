// The stage itself: renderer, clock, one current pizza, and the choreography.
//
// Rules that keep it interruptible:
//  - each show() / setMode() call gets a run number; anything that resumes after
//    an await checks it is still the current run and cleans up after itself if not;
//  - every value on screen belongs to a named Director channel, so starting a new
//    move on a channel always takes over from the current value;
//  - a pizza that leaves becomes its own actor with its own 'exit' channel, and
//    frees everything it holds when that channel ends.
import * as THREE from 'three';
import { familyOf, itemById } from '../data/carte.js';
import { Assets } from './assets.js';
import { PizzaActor } from './actor.js';
import { Table } from './table.js';
import { Director } from './director.js';
import { Lighting } from './light.js';
import { Peel, BLADE, PEEL_ANGLE } from './peel.js';
import { Ground, Steam, Flour, Fade, noiseTexture } from './fx.js';
import { FOV, Rig, solveFrame, offscreen, PITCH_MIN, PITCH_MAX, ZOOM_MAX } from './camera.js';
import { Controls } from './controls.js';
import { RAIN_START, RAIN_END, EXTRA_START, EXTRA_END } from './motion.js';
import { TAU, clamp, damp, idle, nextFrame, smooth } from './util.js';

const DEG = Math.PI / 180;
const LID_OPEN = 112 * DEG;
const BOX_FRONT = 0.24; // the box rests slightly turned, three-quarter view
const SWING = 0.92; // seconds for one step of the tray
const SKY = import.meta.env.BASE_URL + 'hdri/apartment.webp';
const DPR_STEPS = [1, 0.85, 0.72, 0.6];

export async function createCore(canvas, opts, emit) {
  const core = new Core(canvas, opts, emit);
  try { await core.init(); } catch (e) { core.dispose(); throw e; }
  return core;
}

class Core {
  constructor(canvas, opts, emit) {
    this.canvas = canvas; this.emit = emit;
    // change: how one pizza replaces another. drop: the peel takes it, the next falls from above ;
    // serve: the peel takes it and comes back with the next ; swing: both ride a big turning tray ;
    // quick: no show at all, the pizza is simply there (ordering).
    this.change = opts.change ?? 'drop'; this.look = opts.look ?? {}; this.names = { peel: 'peel', ...opts.props };
    this.recipe = { without: [], plus: [] }; this.garnished = opts.garnished ?? this.change !== 'drop'; // toppings already in place on arrival
    this.manual = !!opts.manual;
    this.reduced = !!opts.reducedMotion;
    const coarse = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
    const weak = (navigator.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency ?? 8) <= 3;
    const q = opts.quality ?? 'auto';
    this.low = q === 'low' || (q === 'auto' && coarse && weak);
    this.mobile = coarse;
    this.dprCap = q === 'low' ? 1.25 : coarse ? 1.75 : 2;
    this.dprStep = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.setClearColor(0x000000, 0);
    // Khronos Neutral keeps tomato red and basil green where ACES shifts and AgX greys them.
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = this.look.exposure ?? 0.9;
    r.shadowMap.enabled = true;

    this.scene = new THREE.Scene();
    this.rig = new Rig(); this.rig.fit = (pitch) => this.#fit(pitch);
    this.director = new Director();
    this.assets = new Assets({
      budgetMB: coarse ? 130 : 420,
      // Phones: a base weighs 64 MB with its three 2048 maps. Colour carries the look, the others are halved.
      limits: coarse || this.low
        ? { base: { color: 2048, data: 1024 }, dish: { color: 1536, data: 1024 }, prop: { color: 1024, data: 1024 }, topping: { color: 1024, data: 1024 } }
        : { base: { color: 4096, data: 4096 }, dish: { color: 4096, data: 4096 }, prop: { color: 4096, data: 4096 }, topping: { color: 4096, data: 4096 } },
      box: this.names.box, layoutOf: opts.layoutOf,
      anisotropy: Math.min(8, r.capabilities.getMaxAnisotropy()),
    });
    this.light = new Lighting(r, this.scene, { shadowSize: this.low ? 1024 : coarse ? 1536 : 2048, look: this.look }); // sets the kind of shadow map
    this.noise = noiseTexture();
    this.ground = new Ground(); this.steam = new Steam(this.noise, this.low ? 4 : 7);
    this.flour = new Flour(this.noise); this.fade = new Fade();
    this.scene.add(this.ground.mesh, this.steam.mesh, this.flour.mesh, this.fade.mesh);

    // Stage-wide animated values
    this.fx = { steam: 0, flour: -1, side: 0, fade: 1 };
    this.tint = new THREE.Color(this.look.tint ?? '#b8321f');
    this.lean = 0; this.leanTo = 0; // the visitor's finger on the tray
    this.actor = null; this.leaving = new Set();
    this.mode = 'table'; this.exploded = false; this.focused = null;
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this.run = 0; this.time = 0; this.clearAt = 0;
    this.yaw = 0; this.yawWas = 0; this.yawVel = 0; this.pitchVel = 0; this.idleAmount = 0; this.calm = 0;
    this.wanted = null; this.playing = null;
    this.paused = false; this.lost = false; this.dirty = true;
  }

  async init() {
    this.resize();
    await this.light.load(SKY);
    const { canvas } = this;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
    this.controls = new Controls(canvas, {
      grab: () => { this.calm = 0; this.yawVel = 0; this.pitchVel = 0; },
      drag: (dx, dy) => { this.calm = 0; this.yaw += dx; this.#tilt(dy); this.#viewChanged(); },
      release: (vx, vy) => { this.yawVel = this.reduced ? 0 : vx; this.pitchVel = this.reduced ? 0 : vy; },
      pinch: (k, x, y, dx, dy) => { this.calm = 0; this.rig.lens.pinch(k, x, y, dx, dy); this.#viewChanged(); },
      pinchEnd: () => { this.rig.lens.settle(); this.#viewChanged(); },
      wheel: (k, x, y) => { this.calm = 0; const { lens } = this.rig; lens.zoomTo(lens.to.z * k, x, y, 18); this.#viewChanged(); },
      doubleTap: (x, y) => {
        this.calm = 0; const { lens } = this.rig;
        if (lens.to.z > 1.08 || lens.to.z < 0.95) return this.resetView();
        lens.zoomTo(2.4, x, y, this.reduced ? 1e3 : 8); this.#viewChanged();
      },
      hover: (e) => { this.hoverAt = e ? { x: e.clientX, y: e.clientY } : null; this.hoverDirty = true; },
      parallax: (x, y) => { if (this.reduced) return; this.rig.drift.tx = x; this.rig.drift.ty = y; this.wake(); },
    });
    this.onLost = (e) => { e.preventDefault(); this.lost = true; this.emit('error', { code: 'context-lost', message: 'Contexte WebGL perdu' }); };
    this.onBack = () => {
      this.#recover().catch((e) => this.emit('error', { code: 'webgl', message: String(e?.message ?? e) }));
    };
    this.onVis = () => { this.last = 0; };
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onBack);
    document.addEventListener('visibilitychange', this.onVis);
    this.peelReady = this.#fetchPeel();
    if (this.names.table) this.tableReady = this.#fetchTable();
    if (!this.manual) this.renderer.setAnimationLoop((t) => this.loop(t));
  }

  /** The graphics card was reset (a phone short of memory): nothing it held can be trusted. Read everything again, lighter, and show the same dish. */
  async #recover() {
    const { wanted, recipe } = this;
    this.clear(); this.recipe = recipe; // the pizza being composed comes back as it was
    this.peel?.group.removeFromParent(); this.peel = null; this.table?.dispose(); this.table = null;
    this.assets.forget(); this.dprCap = Math.min(this.dprCap, 1.5); this.resize();
    await this.light.load(SKY);
    if (this.disposed) return;
    this.lost = false; this.last = 0;
    this.peelReady = this.#fetchPeel(); if (this.names.table) this.tableReady = this.#fetchTable();
    this.recovering = true; // 'restored' is sent when the dish is back, the page shows its picture until then
    const again = this.wanted ?? wanted; this.wanted = null;
    if (again) await this.#start(itemById(again.id), again.mode, { quick: again.mode === 'table' });
  }

  /** Kept for the whole visit. Without it, pizzas slide away on their own. */
  async #fetchPeel() {
    if (this.reduced || this.change === 'swing' || this.change === 'quick') return;
    try {
      const prop = await this.assets.take('prop:' + this.names.peel);
      if (prop.missing || this.disposed) return;
      const peel = new Peel(prop);
      this.scene.add(peel.group);
      this.renderer.compile(peel.group, this.rig.camera, this.scene);
      for (const t of peel.textures) { if (!this.manual) await nextFrame(); if (this.disposed) return; this.renderer.initTexture(t); }
      this.peel = peel;
    } catch { /* same as missing */ }
  }

  async #fetchTable() {
    try {
      const prop = await this.assets.take('prop:' + this.names.table);
      if (prop.missing || this.disposed) return;
      this.table = new Table(prop); this.scene.add(this.table.group);
      this.ground.u.uEdge.value = this.table.radius;
      this.dirty = true;
    } catch { /* the pizza rests on the page */ }
  }

  // ---------------------------------------------------------------- clock

  loop(now) {
    if (this.paused || this.lost || document.hidden) { this.last = 0; return; }
    const raw = this.last ? now - this.last : 16.7;
    this.last = now;
    this.watchSpeed(raw);
    if (!this.awake()) { this.sharpen(true); return; }
    this.sharpen(false);
    // A slow frame slows the scene down instead of jumping.
    this.step(Math.min(raw, 90) / 1000);
    this.render();
  }

  awake() {
    if (Math.abs(this.leanTo - this.lean) > 0.0005) return true;
    if (this.dirty || this.director.busy() || this.controls.dragging || this.hoverDirty) return true;
    const d = this.rig.drift;
    if (this.rig.moving || this.rig.lens.moving || this.untilt || Math.abs(this.pitchVel) > 0.002) return true;
    if (Math.abs(this.yawVel) > 0.001 || Math.abs(d.tx - d.x) + Math.abs(d.ty - d.y) > 0.002) return true;
    return this.idleAmount > 0.01 || this.idleTarget() > 0;
  }
  wake() { this.dirty = true; }

  /** At rest nothing is drawn any more, so the last picture can afford more pixels. */
  sharpen(on) {
    if (!!this.sharp === on || (on && (!this.actor || this.low))) return;
    this.sharp = on;
    this.resize();
    if (on) { this.render(); this.dirty = false; }
  }

  // ---------------------------------------------------------------- the visitor's own view

  #tilt(d) {
    const { user, frame } = this.rig;
    // with an open box, stay high enough to see over its front
    const low = this.mode === 'box' ? 24 * DEG : PITCH_MIN;
    user.pitch = clamp(user.pitch + d, low - frame.pitch, PITCH_MAX - frame.pitch);
    this.untilt = false;
    if (this.rig.lens.z !== 1 && !this.rig.lens.raw) this.rig.lens.settle();
  }
  get zoomed() { return this.rig.lens.to.z > 1.25; }
  #viewChanged() {
    const { lens } = this.rig; const { insets, rig: { view } } = this;
    this.viewArea = (view.w - insets.left - insets.right) * (view.h - insets.top - insets.bottom);
    const zoom = Math.round(lens.to.z * 100) / 100;
    if (zoom === this.zoomSent) return;
    this.zoomSent = zoom;
    this.emit('zoom', { zoom, zoomed: this.zoomed });
  }
  /** Back to the framing of the page, smoothly. */
  resetView() {
    this.rig.lens.reset(this.reduced ? 1e3 : 7);
    this.untilt = true; this.pitchVel = 0; this.dirty = true;
    this.#viewChanged();
  }

  /** Phones rest after a while: rotation and steam fade out, then rendering stops. */
  idleTarget() {
    if (!this.actor || this.reduced) return 0;
    if (this.zoomed && !this.director.busy('main')) return 0; // inspecting: hold still, no steam in the way
    return this.mobile && this.calm > 25 ? 0 : 1;
  }

  watchSpeed(raw) {
    if (raw > 400 || this.warming) { this.slow = 0; return; }
    this.avg = (this.avg ?? 16.7) * 0.94 + raw * 0.06;
    if (this.avg > 23) this.slow = (this.slow ?? 0) + 1; else this.slow = Math.max(0, (this.slow ?? 0) - 1);
    if (this.slow > 30 && this.dprStep < DPR_STEPS.length - 1) {
      this.dprStep++; this.slow = 0; this.avg = 16.7; this.resize();
    }
  }

  /** Advance everything by dt seconds. No other place moves the scene. */
  step(dt) {
    this.time += dt; this.calm += dt;
    this.director.tick(dt);
    const { rig, fx } = this;
    rig.follow(dt); rig.lens.follow(dt);
    this.lean += (this.leanTo - this.lean) * damp(16, dt);
    if (!this.leanTo && Math.abs(this.lean) < 0.0008) this.lean = 0;
    this.idleAmount += (this.idleTarget() - this.idleAmount) * damp(this.zoomed ? 3.5 : 1.2, dt);
    if (!this.controls?.dragging) {
      if (!this.director.busy('yaw')) {
        if (this.mode === 'box' && !this.reduced) {
          // the lid is at the back: come back to the front and sway
          const front = Math.round(this.yaw / TAU) * TAU + BOX_FRONT + Math.sin(this.time * 0.32) * 0.16 * this.idleAmount;
          const pull = this.calm > 8 && !this.zoomed ? 1 : 0;
          this.yawVel += (pull * (front - this.yaw) * 1.1 - this.yawVel) * damp(2.2, dt);
        } else {
          this.yawVel += ((this.reduced ? 0 : 0.1 * this.idleAmount) - this.yawVel) * damp(2.4, dt);
        }
        this.yaw += this.yawVel * dt;
      }
      if (Math.abs(this.pitchVel) > 0.002) { this.#tilt(this.pitchVel * dt); this.pitchVel *= 1 - damp(4.5, dt); }
      if (this.untilt) { rig.user.pitch -= rig.user.pitch * damp(this.reduced ? 1e3 : 5, dt); if (Math.abs(rig.user.pitch) < 0.0008) { rig.user.pitch = 0; this.untilt = false; } }
    }
    const d = rig.drift; const k = damp(3.5, dt);
    d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k;
    if (this.table) this.table.top.rotation.y += this.yaw - this.yawWas; // what turns the pizza turns the table under it
    this.yawWas = this.yaw;
    if (this.actor) {
      this.actor.yaw = this.yaw;
      // Seen from behind, the open lid folds flat instead of standing between the camera and the pizza.
      const turned = Math.abs(this.yaw - Math.round(this.yaw / TAU) * TAU);
      this.actor.fold += (smooth(0.75, 1.7, turned) - this.actor.fold) * damp(9, dt);
    }
    if (fx.flour >= 0) { fx.flour += dt; if (fx.flour > 2) fx.flour = -1; }
    if (this.hoverDirty && !this.controls.dragging) this.hover();
  }

  render() {
    if (this.lost) return;
    const { renderer: r, scene, rig, fx, light } = this;
    this.dirty = false;
    const actors = [this.actor, ...this.leaving].filter(Boolean);
    if (this.change === 'swing') { const R = this.#tray().R; for (const a of actors) a.place(R, a === this.actor && this.mode === 'table' ? this.lean : 0); }
    for (const a of actors) a.update(this.time);
    light.setSide(fx.side, Math.round((1.5 + 0.95 * (this.peel?.s.visible ? 1 : Math.min(1, fx.side * 4))) * 20) / 20); // the open lid needs a wider shadow map
    light.bounce.groundColor.copy(this.tint);
    this.ground.setLight(light.key);
    this.ground.u.uTint.value.copy(this.tint).multiplyScalar(0.1).convertLinearToSRGB();
    this.peel?.update();
    this.ground.update(actors, this.peel, this.tint);
    const s = this.actor?.s;
    const at = this.steamAt ??= new THREE.Vector3();
    if (s) at.set(s.x, s.y + s.inBox * (this.actor.box?.floor ?? 0), s.z);
    this.steam.update(this.time, this.reduced ? 0 : fx.steam * (0.25 + 0.75 * this.idleAmount), at);
    this.flour.update(fx.flour);
    this.fade.set(fx.fade);
    rig.apply();
    for (const a of actors) a.splat.render(r);
    r.render(scene, rig.camera);
  }

  /** Deterministic clock (manual mode): advance by fixed steps, then draw once. */
  advance(seconds, fps = 60) {
    const n = Math.max(1, Math.round(seconds * fps));
    for (let i = 0; i < n; i++) this.step(seconds / n);
    this.render();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth; const h = this.canvas.clientHeight || innerHeight;
    let dpr = Math.min(devicePixelRatio || 1, this.dprCap) * DPR_STEPS[this.dprStep];
    if (this.sharp) dpr = Math.max(dpr, Math.min(clamp(devicePixelRatio || 1, 2, 3), Math.sqrt(7e6 / (w * h))));
    const v = this.rig.view; const moved = v.w !== w || v.h !== h;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    v.w = w; v.h = h;
    if (moved) this.reframe(this.actor ? 0.35 : 0);
    this.dirty = true;
    if (!this.manual && this.actor && !this.lost && !this.paused && !this.sharp) this.render(); // setSize clears the canvas
  }

  // ---------------------------------------------------------------- framing

  frameFor(mode = this.mode, exploded = this.exploded) {
    return solveFrame(this.rig.view, this.insets, this.#subject(mode, exploded));
  }
  #subject(mode, exploded) { return { mode, exploded, layers: this.actor?.layers ?? 3, box: this.actor?.box, radius: this.actor?.radius ?? 1, height: this.actor?.bundle.base.height, outline: this.actor?.bundle.base.outline, fill: this.look.fill }; }
  /** Correction of the framing for a tilt of `pitch` from the resting one: distance factor and shift. */
  #fit(pitch) {
    if (Math.abs(pitch) < 1e-4 || !this.rig.goal.fw) return null;
    const { goal } = this.rig; const c = this.fitted;
    if (c && c.goal === goal && c.pitch === pitch) return c;
    const f = solveFrame(this.rig.view, this.insets, this.#subject(this.mode, this.exploded), { pitch: goal.pitch + pitch, dist: goal.dist });
    return this.fitted = { goal, pitch, k: f.dist / goal.dist, ox: f.ox - goal.ox, oy: f.oy - goal.oy };
  }
  /** Largest zoom allowed to the visitor (ZOOM_MAX by default). Can be called at any time. */
  setZoomLimit(max = ZOOM_MAX) {
    if (!Number.isFinite(+max)) return;
    this.rig.lens.setMax(+max); this.dirty = true; this.#viewChanged();
  }
  /** duration 0 = cut. Otherwise a spring that settles in about that time. */
  reframe(duration = 0.9) {
    const { rig } = this;
    rig.goal = this.frameFor();
    if (!duration || this.reduced) rig.snap(); else rig.omegaGoal = 6 / duration;
    this.dirty = true;
  }
  setInsets(i = {}) {
    const n = { top: 0, right: 0, bottom: 0, left: 0, ...i };
    if (Object.keys(n).every((k) => Math.abs(n[k] - this.insets[k]) < 0.25)) return;
    this.insets = n;
    // The panel comes back over a zoomed pizza: return to the plain framing.
    const { view, lens } = this.rig; const area = (view.w - n.left - n.right) * (view.h - n.top - n.bottom);
    if (lens.to.z !== 1 && area < this.viewArea * 0.8) this.resetView();
    // A burst of calls is a panel being dragged: stick to it. A single call is a change of layout: glide.
    const now = performance.now(); const live = now - (this.insetsAt ?? -1e4) < 140;
    this.insetsAt = now;
    this.reframe(!this.actor && !this.leaving.size ? 0 : live ? 0.12 : 0.85);
  }

  // ---------------------------------------------------------------- show

  /** quick: take over from a picture seen from above, `from` px wide, centred on `at` in the canvas, once the promise `when` is kept. */
  show(id, { mode = this.mode, dir = 1, from = 0, quick = this.change === 'quick', when = null, at = null } = {}) {
    this.at = at; this.dir = dir; this.from = from;
    const pizza = itemById(id);
    if (!pizza) throw new Error('unknown pizza: ' + id);
    if (pizza.dish) mode = 'table'; // no box for a plate
    if (this.wanted?.id === id) {
      if (this.wanted.mode === mode) return this.playing;
      if (this.actor?.pizza === pizza) return this.setMode(mode);
    }
    return this.#start(pizza, mode, { quick, when });
  }
  replay() {
    if (!this.wanted) return 'idle';
    return this.#start(itemById(this.wanted.id), this.wanted.mode);
  }

  #start(pizza, mode, opts = {}) {
    this.wanted = { id: pizza.id, mode };
    this.playing = this.#show(pizza, mode, ++this.run, opts).catch((e) => {
      this.emit('error', { code: 'load', message: String(e?.message ?? e), id: pizza.id });
      if (this.wanted?.id === pizza.id) this.wanted = null; // the same click can retry
      return 'error';
    });
    return this.playing;
  }

  async #show(pizza, mode, run, { quick = this.change === 'quick', when = null }) {
    const stale = () => run !== this.run || this.disposed;
    const box = mode === 'box';
    this.director.stop('main');
    this.mode = mode; this.calm = 0;
    this.resetView();
    this.#clearFocus();

    const leave = () => { if (this.actor) this.clearAt = this.time + this.#retire(); };
    const swing = this.change === 'swing' && !box;
    if (!this.reduced && !this.look.tint) this.#recolour(pizza, 0.6); // shadows follow the page, which changes now
    if (!this.reduced && !swing) leave(); // the peel comes at once and covers the loading of the next one
    const loading = this.assets.bundle(pizza, box, (value) => { if (!stale()) this.emit('progress', { id: pizza.id, value }); });
    if (swing && !this.reduced && this.actor) {
      // Both pizzas ride the same tray: wait for the next one, unless it is long to come.
      const slow = Symbol('slow');
      const first = await Promise.race([loading.catch(() => null), new Promise((r) => setTimeout(r, 420, slow))]);
      if (first === slow && !stale()) leave();
    }
    const bundle = await loading;
    if (stale()) { bundle.release(); return 'interrupted'; }

    const actor = new PizzaActor(bundle, { maxInstances: this.low ? 24 : Infinity });
    actor.s.visible = 0;
    actor.addTo(this.scene);
    try { await this.#settle(actor, stale); if (stale()) { actor.dispose(); return 'interrupted'; } await this.#warm(actor); if (this.change === 'serve' && !quick) await this.peelReady; if (this.tableReady) await this.tableReady; if (when) await when; } catch (e) { actor.dispose(); throw e; }
    if (stale()) { actor.dispose(); return 'interrupted'; }

    if (this.reduced) return this.#crossfade(actor, mode);
    leave();
    this.actor = actor;
    if (pizza.extras?.length) this.compose(this.recipe); // what the visitor touched while it was loading
    this.yaw = this.yawWas = box ? BOX_FRONT : 0; this.yawVel = 0; // a new pizza starts from the front, the table stays as it was left
    const wait = Math.max(0, this.clearAt - this.time); // the previous pizza is still in the way
    const follows = this.clearAt > 0;
    this.reframe(follows ? 0.8 : 0);
    const end = quick ? this.#enterQuick(actor) : pizza.dish && !(swing && follows) ? this.#enterDish(actor, wait) : box ? this.#enterBox(actor, wait)
      : this.change === 'serve' && this.peel ? this.#enterServed(actor, wait)
        : swing && follows ? this.#enterSwing(actor) : this.#enterTable(actor, wait, follows);
    return this.#finish(end, actor, run);
  }

  async #finish(end, actor, run) {
    const how = await end;
    if (how !== 'settled' || run !== this.run) return 'interrupted';
    this.#steamDown();
    if (this.exploded) this.setExploded(true);
    this.emit('settled', { id: actor.pizza.id, mode: this.mode });
    this.#preload(actor.pizza);
    return 'settled';
  }

  /** Compile shaders and upload textures before the pizza moves, a little per frame. */
  async #warm(actor) {
    this.warming = true;
    try {
      actor.s.visible = 0; actor.s.boxVisible = 0; // compiling takes several frames: it must not show in the meantime
      actor.update(this.time);
      const { renderer: r, scene, rig } = this;
      if (this.manual || !r.extensions.has('KHR_parallel_shader_compile')) r.compile(actor.root, rig.camera, scene);
      else await Promise.race([r.compileAsync(actor.root, rig.camera, scene), new Promise((ok) => setTimeout(ok, 2500))]);
      for (const t of actor.bundle.textures) { if (this.disposed) return; r.initTexture(t); if (!this.manual) await nextFrame(); }
    } finally { this.warming = false; }
  }

  #recolour(pizza, duration) {
    const to = new THREE.Color(pizza.colors.stage);
    this.director.play('tint', (tl) => tl.to(this.tint, { r: to.r, g: to.g, b: to.b, duration, ease: 'power2.inOut' }));
  }
  #phase(name, actor) { if (this.recovering) { this.recovering = false; this.emit('restored', {}); } this.emit('phase', { phase: name, id: actor.pizza.id, mode: this.mode }); }

  /** The toppings run on their own channel so that other moves never cut the rain. */
  #rain(actor, delay = 0) {
    const s = actor.s;
    if (s.rain >= RAIN_END) return;
    this.director.play('rain', (tl) => tl.to(s, { rain: RAIN_END, duration: RAIN_END - s.rain, ease: 'none', onStart: () => this.#phase('toppings', actor) }, delay));
  }

  // ---------------------------------------------------------------- table

  #enterTable(actor, wait, follows) {
    const { s } = actor; const { cine } = this.rig; const { fx, director } = this;
    const hit = 0.66; // contact with the table
    Object.assign(s, { y: 2.5, z: -1.7, x: 0, yaw: -8.2, tiltX: 0.62, tiltZ: -0.2, scale: 0.97, squash: 0, visible: 0, ground: 1, inBox: 0, rain: RAIN_START, explode: 0 });
    this.#rain(actor, wait + 0.16);
    return director.play('main', (tl) => {
      tl.addLabel('in', wait)
        .set(s, { visible: 1 }, 'in')
        .call(() => this.#phase('base', actor), null, 'in')
        // flight: falls faster and faster, glides forward, keeps spinning after contact
        .to(s, { y: 0, duration: hit, ease: 'power2.in' }, 'in')
        .to(s, { z: 0, duration: hit + 0.12, ease: 'power2.out' }, 'in')
        .to(s, { yaw: 0, duration: 2.75, ease: 'expo.out' }, 'in')
        .to(s, { scale: 1, duration: hit }, 'in')
        .to(s, { tiltX: 0.05, tiltZ: -0.03, duration: hit, ease: 'power2.inOut' }, 'in')
        .to(s, { tiltX: 0, tiltZ: 0, duration: 0.75, ease: 'elastic.out(1,0.42)' }, `in+=${hit}`)
        .to(s, { squash: 0.13, duration: 0.07, ease: 'power2.out' }, `in+=${hit}`)
        .to(s, { squash: 0, duration: 0.62, ease: 'elastic.out(1,0.38)' }, `in+=${hit + 0.07}`)
        .call(() => { fx.flour = 0; }, null, `in+=${hit}`)
        .fromTo(cine, { pitch: follows ? cine.pitch : 30 * DEG, zoom: follows ? cine.zoom : 1.16, yaw: cine.yaw, roll: cine.roll, lift: cine.lift },
          { pitch: (follows ? 14 : 32) * DEG, zoom: follows ? 1.04 : 1.1, yaw: 0, roll: 0, lift: 0, x: 0, y: 0, duration: follows ? 0.5 : 0.34, ease: 'power2.out' }, 'in') // the camera holds still while the peel works
        .to(cine, { pitch: 0, duration: 2.1, ease: 'power3.inOut' }, `in+=${follows ? 0.5 : 0.3}`)
        .to(cine, { zoom: 1, duration: 2.4, ease: 'power2.inOut' }, `in+=${follows ? 0.5 : 0.3}`)
        .to(fx, { side: 0, duration: 0.6 }, 0)
        .to(fx, { steam: 0, duration: 0.3 }, 0)
        .call(() => this.#phase('steam', actor), null, 'in+=1.6')
        .to(fx, { steam: 1.25, duration: 1.3, ease: 'power2.inOut' }, 'in+=1.6');
    });
  }

  /** Camera move that shows the product exactly like its picture, `from` px wide, centred on `at`. */
  #above(actor, from, at) {
    const { goal, view } = this.rig;
    let zoom = 1; let x = 0; let y = 0; let pitch = 0;
    if (actor.bundle.base.outline?.tall) { // a drink: its picture is this very view (scripts/face.cjs), 96 % of it high
      const mid = goal.oy - goal.cy; if (from) zoom = clamp(goal.height / (from * 0.96), 0.3, 2.4);
      x = at ? at.x - view.w / 2 - goal.ox : 0; y = (at ? at.y - view.h / 2 - goal.cy : 0) + mid / zoom - mid;
    } else {
      const F = view.h / 2 / Math.tan((FOV * DEG) / 2); pitch = Math.PI / 2 - goal.pitch;
      const low = goal.lookAt - (actor.bundle.base.outline?.wideY ?? 0.06); // the rim, which makes the width of the picture, is lower than the point aimed at
      if (from) zoom = clamp(((2 * F * actor.radius) / (from * 0.993) - low) / goal.dist, 0.3, 2.4);
      if (at) { x = at.x - view.w / 2 - goal.ox; y = at.y - view.h / 2 - goal.oy - (F * low * Math.cos(PITCH_MAX)) / (goal.dist * zoom); }
    }
    return { pitch, zoom, x, y };
  }

  /** No show: the pizza is there, seen exactly like the picture it replaces, and the camera leans in. */
  #enterQuick(actor) {
    const { s } = actor; const { cine } = this.rig; const { fx } = this;
    const { pitch, zoom, x, y } = this.#above(actor, this.from, this.at);
    Object.assign(s, { x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 1, squash: 0, visible: 1, ground: 1, inBox: 0, rain: RAIN_END, explode: 0 });
    Object.assign(cine, { pitch, zoom, yaw: 0, roll: 0, lift: 0, x, y });
    this.#phase('base', actor);
    return this.director.play('main', (tl) => {
      tl.to(cine, { pitch: 0, zoom: 1, x: 0, y: 0, duration: 0.6, ease: 'power3.inOut' }, 0.06).call(() => this.#phase('served', actor), null, 0.3)
        .set(fx, { side: 0, steam: 0 }, 0).to(fx, { steam: actor.pizza.cold ? 0 : 1.1, duration: 0.8, ease: 'power2.inOut' }, 0.4);
    });
  }

  /** A plate is not thrown: it comes in at arm's height, is set down, and gives the table a tiny knock. */
  #enterDish(actor, wait) {
    const { s } = actor; const { cine } = this.rig; const { fx, director, dir } = this;
    const far = this.#offRight() + 1.2; const come = 0.72; const down = 0.3;
    Object.assign(s, { x: far * dir, y: 0.42, z: 0.12, yaw: -1.5 * dir, tiltX: 0.05, tiltZ: -0.07 * dir, scale: 1, squash: 0, visible: 1, ground: 1, inBox: 0, rain: RAIN_END, explode: 0 });
    const steam = actor.pizza.cold ? 0 : 1.1;
    return director.play('main', (tl) => {
      tl.addLabel('in', wait ? wait + 0.12 : 0).call(() => this.#phase('base', actor), null, 'in')
        .to(cine, { pitch: 0, zoom: 1, yaw: 0, roll: 0, lift: 0, x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }, 'in')
        .to(fx, { side: 0, duration: 0.4 }, 0).to(fx, { steam: 0, duration: 0.2 }, 0)
        .to(s, { x: 0, z: 0, tiltZ: 0.02 * dir, duration: come, ease: 'power3.out' }, 'in')
        .to(s, { yaw: 0, duration: come + 0.75, ease: 'power3.out' }, 'in')
        .to(s, { y: 0, duration: down, ease: 'power2.in' }, `in+=${come - 0.12}`)
        .to(s, { tiltX: 0, tiltZ: 0, duration: 0.42, ease: 'back.out(3)' }, `in+=${come + down - 0.16}`)
        .call(() => this.#phase('served', actor), null, `in+=${come + down - 0.14}`)
        .to(fx, { steam, duration: 1.1, ease: 'power2.inOut' }, `in+=${come + down + 0.1}`);
    });
  }

  /** The peel brings the pizza, straight from the oven and fully garnished, sets it down and leaves. */
  #enterServed(actor, wait) {
    const { s } = actor; const { cine } = this.rig; const { fx, director, peel } = this; const p = peel.s;
    const far = this.#offRight() + 1.5; const ux = Math.cos(PEEL_ANGLE); const uz = Math.sin(PEEL_ANGLE);
    const come = 0.74; const down = 0.3; const go = come + down + 0.06; const pull = 0.52;
    Object.assign(s, { x: far * ux, y: 0.17 + BLADE, z: far * uz, yaw: 0, tiltX: 0, tiltZ: 0, scale: 1, squash: 0, visible: 0, ground: 0.2, inBox: 0, rain: RAIN_END, explode: 0 });
    return director.play('main', (tl) => {
      tl.addLabel('in', wait)
        .call(() => { peel.owner = actor; Object.assign(p, { visible: 1, away: far, y: 0.17, tilt: 0 }); s.visible = 1; this.#phase('base', actor); }, null, 'in')
        .to(cine, { pitch: 0, zoom: 1, yaw: 0, roll: 0, lift: 0, x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }, 'in')
        .to(fx, { side: 0, duration: 0.6 }, 0).to(fx, { steam: 0, duration: 0.3 }, 0)
        .fromTo(p, { away: far }, { away: 0, duration: come, ease: 'power3.out', immediateRender: false }, 'in')
        .to(s, { x: 0, z: 0, duration: come, ease: 'power3.out' }, 'in')
        .fromTo(p, { y: 0.17 }, { y: 0, duration: down, ease: 'power2.inOut', immediateRender: false }, `in+=${come - 0.06}`)
        .to(s, { y: BLADE, duration: down, ease: 'power2.inOut' }, `in+=${come - 0.06}`)
        // the blade is drawn from under the pizza: a short tug, then it lies flat, far side first
        .to(p, { away: far, duration: pull, ease: 'power2.in' }, `in+=${go}`)
        .to(s, { x: 0.05 * ux, z: 0.05 * uz, duration: 0.16, ease: 'power2.out' }, `in+=${go}`)
        .to(s, { tiltZ: 0.045, y: 0.03, duration: 0.16, ease: 'power1.in' }, `in+=${go + 0.14}`)
        .to(s, { x: 0, z: 0, duration: 0.4, ease: 'power2.inOut' }, `in+=${go + 0.2}`)
        .to(s, { tiltZ: 0, y: 0, duration: 0.12, ease: 'power2.in' }, `in+=${go + 0.3}`)
        .to(s, { ground: 1, duration: 0.24 }, `in+=${go + 0.2}`)
        .to(s, { squash: 0.045, duration: 0.05 }, `in+=${go + 0.42}`).to(s, { squash: 0, duration: 0.45, ease: 'elastic.out(1,0.45)' }, `in+=${go + 0.47}`)
        .call(() => this.#phase('served', actor), null, `in+=${go + 0.26}`)
        .call(() => { p.visible = 0; peel.owner = null; }, null, `in+=${go + pull + 0.01}`)
        .call(() => this.#phase('steam', actor), null, `in+=${go + 0.3}`)
        .to(fx, { steam: 1.25, duration: 1.2, ease: 'power2.inOut' }, `in+=${go + 0.3}`);
    });
  }

  /** The tray: its radius, and the angle at which a pizza is out of the frame. */
  #tray() {
    const { view, goal } = this.rig; const out = 62 * DEG;
    if (this.trayFor !== goal || !this.trayMemo) { this.trayFor = goal; this.trayMemo = { R: goal?.fw ? (offscreen(view, goal) + 1.3) / Math.sin(out) : 4, out }; }
    return this.trayMemo;
  }
  #enterSwing(actor) {
    const { s } = actor; const { cine } = this.rig; const { fx, director } = this;
    // same start and same curve as the one that leaves: they are on the same tray
    Object.assign(s, { y: 0, tiltX: 0, tiltZ: 0, scale: 1, squash: 0, visible: 1, ground: 1, inBox: 0, rain: RAIN_END, explode: 0, yaw: 0, turn: this.dir * this.#tray().out });
    return director.play('main', (tl) => {
      tl.call(() => this.#phase('base', actor), null, 0)
        .to(cine, { pitch: 0, zoom: 1, yaw: 0, roll: 0, lift: 0, x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }, 0)
        .to(fx, { side: 0, duration: 0.4 }, 0).to(fx, { steam: 0, duration: 0.2 }, 0)
        .to(s, { turn: 0, duration: SWING, ease: 'back.out(1.15)' }, 0)
        .call(() => this.#phase('served', actor), null, SWING * 0.42)
        .to(fx, { steam: actor.pizza.cold ? 0 : 1.1, duration: 1.1, ease: 'power2.inOut' }, SWING);
    });
  }
  /** The visitor holds the tray: f = share of a step, negative or positive. */
  setLean(f) { this.leanTo = this.reduced ? 0 : clamp(f, -1, 1) * 0.3; this.calm = 0; }

  #steamDown() {
    this.director.play('steam', (tl) => tl.to(this.fx, { steam: this.actor?.pizza.cold ? 0 : 0.6, duration: 3.5, ease: 'sine.inOut' }));
  }

  // ---------------------------------------------------------------- box

  /** How much wider than the final framing the shot must be to hold the whole closed box. */
  #reveal(box) {
    const wide = solveFrame(this.rig.view, this.insets, { mode: 'closed-box', box });
    return Math.max(1, wide.dist / this.rig.goal.dist);
  }
  #offX(zoom = 1) { return offscreen(this.rig.view, this.rig.goal) * Math.max(zoom, this.rig.cine.zoom) + 1.7; }

  #enterBox(actor, wait) {
    const { s } = actor; const { cine } = this.rig; const { fx, director } = this;
    const drop = 0.9; const fall = 0.52; const hit = drop + fall; // enters the frame as the lid passes vertical, above its arc
    // Wide enough to show the whole printed lid, then the camera closes in on the pizza.
    const reveal = this.#reveal(actor.box);
    Object.assign(s, {
      boxVisible: 1, boxX: this.#offX(reveal), boxY: 0, boxZ: 0.2, boxYaw: 2.5, lid: 0, lidFlex: 0,
      visible: 0, x: 0, y: 3.6, z: 0, yaw: -4.6, tiltX: 0.3, tiltZ: 0.1, scale: 0.97, squash: 0, ground: 1, inBox: 1, rain: this.garnished ? RAIN_END : RAIN_START, explode: 0,
    });
    this.#rain(actor, wait + hit - 0.5);
    return director.play('main', (tl) => {
      tl.addLabel('in', wait)
        .fromTo(cine, { pitch: cine.pitch, zoom: cine.zoom, yaw: cine.yaw, roll: cine.roll, lift: cine.lift }, { pitch: 14 * DEG, zoom: reveal, yaw: 0, roll: 0, lift: 0, x: 0, y: 0, duration: 0.5, ease: 'power2.out' }, 0)
        .to(fx, { side: 1, duration: 0.5 }, 0)
        .to(fx, { steam: 0, duration: 0.25 }, 0)
        // the closed box slides in and turns to show its lid
        .to(s, { boxX: 0, boxZ: 0, duration: 1.0, ease: 'power3.out' }, 'in')
        .to(s, { boxYaw: 0, duration: 1.35, ease: 'power3.out' }, 'in');
      this.#openLid(tl, s, 'in+=0.86');
      tl.call(() => this.#phase('lid', actor), null, 'in+=0.86')
        .to(fx, { steam: 0.9, duration: 0.45, ease: 'power2.out' }, 'in+=1.15')
        .to(cine, { pitch: 0, duration: 1.7, ease: 'power3.inOut' }, 'in+=0.95')
        .to(cine, { zoom: 1, duration: 1.75, ease: 'power2.inOut' }, 'in+=1.05')
        .set(s, { visible: 1 }, `in+=${drop}`)
        .call(() => this.#phase('base', actor), null, `in+=${drop}`);
      this.#dropIn(tl, s, `in+=${drop}`, fall, 'power1.in');
      tl.to(s, { yaw: 0, duration: 2.3, ease: 'expo.out' }, `in+=${drop}`)
        .to(s, { scale: 1, duration: 0.5 }, `in+=${drop}`)
        .call(() => this.#phase('steam', actor), null, `in+=${hit + 0.9}`)
        .to(fx, { steam: 1.15, duration: 1.2, ease: 'power2.inOut' }, `in+=${hit + 0.9}`)
        .set({}, {}, `in+=${hit + 2.15}`);
    });
  }

  #openLid(tl, s, at) {
    // cardboard: it resists, gives way, overshoots, then trembles
    tl.to(s, { lid: 0.12, duration: 0.14, ease: 'power2.out' }, at)
      .to(s, { lid: LID_OPEN, duration: 0.62, ease: 'back.out(1.35)' }, '>')
      .to(s, { lidFlex: 0.07, duration: 0.12, ease: 'sine.out' }, '<0.3')
      .to(s, { lidFlex: 0, duration: 0.9, ease: 'elastic.out(1.1,0.22)' }, '>');
  }

  #dropIn(tl, s, at, d, ease = 'power2.in') {
    tl.addLabel('drop', at);
    const after = `drop+=${d}`;
    tl.to(s, { x: 0, z: 0, duration: d * 0.8, ease: 'power2.out' }, at)
      .to(s, { y: 0, duration: d, ease }, at)
      .to(s, { tiltX: 0, tiltZ: 0, duration: d, ease: 'power2.inOut' }, at)
      .to(s, { squash: 0.11, duration: 0.06, ease: 'power2.out' }, after)
      .to(s, { squash: 0, duration: 0.55, ease: 'elastic.out(1,0.4)' }, '>');
  }

  // ---------------------------------------------------------------- leaving

  /** The current pizza becomes a leaving actor; it frees itself at the end. */
  #retire() {
    const a = this.actor;
    if (!a) return 0;
    this.actor = null;
    this.director.stop('main'); this.director.stop('rain'); this.director.stop('focus'); this.director.stop('explode');
    const { s } = a; const boxed = s.boxVisible > 0; const off = this.#offX(boxed ? this.#reveal(a.box) : 1);
    if (!boxed && s.visible < 0.001) { a.dispose(); return Math.max(0, this.clearAt - this.time); } // it had not appeared yet
    this.leaving.add(a);
    // Never more pizzas in flight than the ground shader can shade.
    for (const old of this.leaving) { if (this.leaving.size < Ground.MAX) break; this.#gone(old); }
    this.#phase('exit', a);
    const dish = a.pizza.dish; const peel = !dish && !boxed && s.y <= 0.25 && this.peel && (!this.peel.owner || this.peel.owner === a) ? this.peel : null;
    if (peel) peel.owner = a;
    const swing = this.change === 'swing' && !boxed; const { dir } = this;
    this.director.play('steam', (tl) => tl.to(this.fx, { steam: 0, duration: 0.22 }));
    this.director.play('exit' + a.uid, (tl) => {
      if (s.rain < RAIN_END) tl.to(s, { rain: Math.min(RAIN_END, s.rain + 0.7), duration: 0.45, ease: 'none' }, 0);
      if (s.explode) tl.to(s, { explode: 0, duration: 0.2, ease: 'power2.in' }, 0);
      if (dish && !swing) { // picked up and carried off, the way the page moves
        tl.to(s, { y: 0.4, duration: 0.3, ease: 'power2.out' }, 0)
          .to(s, { tiltZ: 0.08 * dir, tiltX: 0, squash: 0, duration: 0.3, ease: 'power2.inOut' }, 0)
          .to(s, { x: -dir * (this.#offRight() + 1.4), yaw: s.yaw - 0.9 * dir, duration: 0.5, ease: 'power2.in' }, 0.06);
      } else if (swing) {
        tl.to(s, { turn: -dir * this.#tray().out, duration: SWING * 0.86, ease: 'power3.out' }, 0);
      } else if (!boxed && s.y > 0.25) {
        // caught in mid-air by the next choice: it goes back where it came from
        tl.to(s, { y: 3.2, z: -2.2, duration: 0.34, ease: 'power2.in' }, 0)
          .to(s, { tiltX: 0.5, squash: 0, duration: 0.34, ease: 'power1.in' }, 0);
      } else if (peel) {
        this.#fetch(tl, s, peel);
      } else if (!boxed) {
        tl.to(s, { x: off, duration: 0.46, ease: 'power2.in' }, 0)
          .to(s, { yaw: s.yaw + 4.2, duration: 0.46, ease: 'power1.in' }, 0)
          .to(s, { tiltZ: -0.24, duration: 0.46, ease: 'power2.in' }, 0)
          .to(s, { y: 0.3, duration: 0.46, ease: 'power2.in' }, 0)
          .to(s, { squash: 0, duration: 0.2 }, 0);
      } else {
        const inside = s.visible > 0 && s.inBox && s.y < 1.4;
        if (!inside) tl.set(s, { visible: 0 }, 0);
        tl.to(s, { y: 0, tiltX: 0, tiltZ: 0, squash: 0, duration: 0.18, ease: 'power2.in' }, 0)
          .to(s, { lid: 0, duration: 0.27, ease: 'power2.in' }, 0)
          .to(s, { lidFlex: 0, duration: 0.2 }, 0)
          .to(s, { boxX: -off, x: -off, duration: 0.42, ease: 'power2.in' }, 0.18)
          .to(s, { boxYaw: s.boxYaw + 0.5, yaw: s.yaw + 0.5, duration: 0.42, ease: 'power1.in' }, 0.18);
      }
    }).then(() => this.#gone(a));
    return boxed ? 0.42 : swing ? 0 : dish ? 0.34 : peel ? (this.change === 'serve' ? peel.left : 0.74) : 0.3; // when the next one may enter
  }

  /** The peel slides under the pizza, takes its weight, then pulls it out to the right. */
  #fetch(tl, s, peel) {
    const far = this.#offRight() + 1.5; // blade and pizza out of the frame
    const under = 0.48; const pull = 0.5; const go = 0.54;
    const p = peel.s; const ux = Math.cos(PEEL_ANGLE); const uz = Math.sin(PEEL_ANGLE);
    if (p.visible && Math.abs(s.y - p.y - BLADE) < 0.02 && Math.hypot(s.x - peel.x, s.z - peel.z) < 0.2) {
      // still on the blade that was bringing it: it simply goes back
      const back = 0.42; peel.left = back + 0.02;
      tl.to(p, { away: far, duration: back, ease: 'power2.in' }, 0).to(s, { x: far * ux, z: far * uz, duration: back, ease: 'power2.in' }, 0);
      return;
    }
    if (!p.visible) Object.assign(p, { visible: 1, away: far, y: 0, tilt: 0 });
    peel.left = go + pull + 0.02;
    tl.to(p, { away: 0, duration: under, ease: 'power1.out' }, 0)
      // the edge catches the crust, pushes it a little and lifts it, near side first
      .to(s, { x: -0.07 * ux, z: -0.07 * uz, duration: 0.2, ease: 'power2.out' }, under - 0.22)
      .to(s, { tiltZ: 0.075, y: BLADE + 0.03, duration: 0.1, ease: 'power2.out' }, under - 0.24)
      .to(s, { tiltZ: 0, tiltX: 0, y: BLADE, squash: 0, duration: 0.14, ease: 'power2.inOut' }, under - 0.14)
      .to(s, { ground: 0.2, duration: 0.2 }, under - 0.2)
      // up, then away in one accelerating pull; the pizza stays a hair behind
      .to(p, { y: 0.16, duration: 0.3, ease: 'power2.inOut' }, go - 0.05)
      .to(s, { y: 0.16 + BLADE, duration: 0.3, ease: 'power2.inOut' }, go - 0.05)
      .to(p, { away: far, duration: pull, ease: 'power2.in' }, go)
      .to(s, { x: (far - 0.1) * ux, z: (far - 0.1) * uz, duration: pull, ease: 'power2.in' }, go);
  }
  /** Width of the world visible to the right of the pizza. */
  #offRight() {
    const { view, goal, cine } = this.rig;
    return offscreen(view, goal) * ((view.w / 2 - goal.ox) / (view.w / 2 + Math.abs(goal.ox))) * Math.max(1, cine.zoom);
  }
  #gone(a) {
    if (!this.leaving.delete(a)) return;
    if (this.peel?.owner === a) { this.peel.owner = null; this.peel.s.visible = 0; }
    this.director.stop('exit' + a.uid);
    a.dispose();
    this.dirty = true;
  }

  // ---------------------------------------------------------------- table <-> box

  setMode(mode) {
    if (mode !== 'box' && mode !== 'table') throw new Error('unknown mode: ' + mode);
    if (!this.wanted) { this.mode = mode; return 'idle'; }
    if (this.wanted.mode === mode) return this.playing;
    const pizza = itemById(this.wanted.id);
    if (pizza.dish) return this.playing;
    if (this.actor?.pizza !== pizza || this.reduced) return this.#start(pizza, mode); // still loading, or no motion wanted
    this.wanted = { id: pizza.id, mode };
    this.playing = this.#transfer(this.actor, mode, ++this.run).catch((e) => {
      this.emit('error', { code: 'load', message: String(e?.message ?? e), id: pizza.id });
      return 'error';
    });
    return this.playing;
  }

  async #transfer(actor, mode, run) {
    if (mode === 'box' && !actor.box) {
      const prop = await this.assets.take(this.assets.boxKey);
      const release = actor.bundle.release;
      actor.bundle.release = () => { release(); this.assets.drop(this.assets.boxKey); };
      if (actor.disposed) { this.assets.drop(this.assets.boxKey); return 'interrupted'; }
      actor.attachBox(prop);
      if (actor.box.group.parent !== this.scene) this.scene.add(actor.box.group);
      if (run !== this.run) return 'interrupted';
    }
    this.mode = mode; this.calm = 0;
    this.resetView();
    this.director.stop('main');
    if (this.peel?.owner === actor) { // it was still being served: the empty peel leaves
      const { peel } = this;
      this.director.play('peel', (tl) => tl.to(peel.s, { away: this.#offRight() + 1.5, duration: 0.4, ease: 'power2.in' }))
        .then(() => { if (peel.owner === actor) { peel.owner = null; peel.s.visible = 0; } });
    }
    if (actor.s.turn) this.director.play('turn', (tl) => tl.to(actor.s, { turn: 0, duration: 0.4, ease: 'power2.out' }));
    const front = Math.round(this.yaw / TAU) * TAU + (mode === 'box' ? BOX_FRONT : 0);
    this.director.play('yaw', (tl) => tl.to(this, { yaw: front, duration: 0.9, ease: 'power2.inOut' }));
    this.yawVel = 0;
    this.reframe(1.1);
    return this.#finish(mode === 'box' ? this.#tableToBox(actor) : this.#boxToTable(actor), actor, run);
  }

  #lift(tl, s) {
    const d = s.visible < 0.5 ? 0 : 0.5;
    if (!d) { s.visible = 1; s.y = Math.max(s.y, 2.6); }
    // above the arc the lid describes when it moves
    tl.to(s, { y: 2.65, duration: d || 0.1, ease: 'power2.inOut' }, 0)
      .to(s, { x: 0, z: 0.3, squash: 0, scale: 1, duration: 0.4, ease: 'power2.out' }, 0)
      .to(s, { tiltX: 0.16, tiltZ: -0.05, duration: 0.5, ease: 'power2.inOut' }, 0)
      .to(s, { yaw: Math.round(s.yaw / TAU) * TAU, duration: 1.5, ease: 'power2.inOut' }, 0);
    return d;
  }
  /** Toppings still to come wait for the pizza to be down again. */
  #resumeRain(actor, after) {
    const s = actor.s;
    if (s.rain >= RAIN_END) return 0;
    const delay = s.rain < -0.3 ? Math.max(0, after - 0.6) : 0;
    this.#rain(actor, delay);
    return delay + (RAIN_END - s.rain);
  }

  #tableToBox(actor) {
    const { s } = actor; const { fx } = this; const { cine } = this.rig;
    const back = Math.max(1.2, this.#reveal(actor.box) * 1.08); // back off enough to see the box arrive
    if (s.boxVisible < 0.5) Object.assign(s, { boxVisible: 1, boxX: this.#offX(back), boxZ: 0, boxYaw: 1.7, lid: 0, lidFlex: 0 });
    const rain = this.#resumeRain(actor, 1.55);
    return this.director.play('main', (tl) => {
      this.#lift(tl, s);
      tl.to(cine, { pitch: 0, zoom: back, yaw: 0, roll: 0, lift: 0, x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }, 0)
        .to(cine, { zoom: 1, duration: 1.3, ease: 'power2.inOut' }, 0.95)
        .to(fx, { side: 1, duration: 0.9 }, 0).to(fx, { steam: 0.25, duration: 0.4 }, 0)
        .to(s, { boxX: 0, boxZ: 0, duration: 0.95, ease: 'power3.out' }, 0.18)
        .to(s, { boxYaw: 0, duration: 1.1, ease: 'power3.out' }, 0.18)
        .call(() => this.#phase('lid', actor), null, 0.8);
      this.#openLid(tl, s, 0.8);
      tl.set(s, { inBox: 1 }, 0.9).call(() => this.#phase('base', actor), null, 1.1);
      this.#dropIn(tl, s, 1.1, 0.46);
      tl.to(fx, { steam: 1.1, duration: 0.7, ease: 'power2.out' }, 1.5).set({}, {}, Math.max(2.4, rain));
    });
  }

  #boxToTable(actor) {
    const { s } = actor; const { fx } = this; const { cine } = this.rig; const off = -this.#offX(1.3);
    const rain = this.#resumeRain(actor, 1.5);
    return this.director.play('main', (tl) => {
      this.#lift(tl, s);
      tl.to(cine, { pitch: 0, zoom: 1.3, yaw: 0, roll: 0, lift: 0, x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }, 0)
        .to(cine, { zoom: 1, duration: 0.95, ease: 'power2.inOut' }, 0.95)
        .to(fx, { side: 0, duration: 1.0 }, 0.2).to(fx, { steam: 0.25, duration: 0.4 }, 0)
        .set(s, { inBox: 0 }, 0.5)
        .call(() => this.#phase('lid', actor), null, 0.4)
        .to(s, { lid: 0, duration: 0.42, ease: 'power2.in' }, 0.4)
        .to(s, { lidFlex: 0.03, duration: 0.05 }, 0.82).to(s, { lidFlex: 0, duration: 0.3, ease: 'elastic.out(1,0.3)' }, 0.87)
        .to(s, { boxX: off, duration: 0.6, ease: 'power2.in' }, 0.66)
        .to(s, { boxYaw: -0.9, duration: 0.6, ease: 'power1.in' }, 0.66)
        .set(s, { boxVisible: 0 }, 1.27)
        .call(() => this.#phase('base', actor), null, 1.04);
      this.#dropIn(tl, s, 1.04, 0.46);
      tl.call(() => { fx.flour = 0; }, null, 1.5)
        .to(fx, { steam: 1.1, duration: 0.7, ease: 'power2.out' }, 1.5).set({}, {}, Math.max(2.2, rain));
    });
  }

  // ---------------------------------------------------------------- reduced motion

  async #crossfade(actor, mode) {
    const run = this.run; const box = mode === 'box';
    if (this.actor) {
      const how = await this.director.play('fade', (tl) => tl.to(this.fx, { fade: 0, duration: 0.2, ease: 'none' }));
      if (how !== 'settled' || run !== this.run) { actor.dispose(); return 'interrupted'; }
      this.actor.dispose();
    }
    this.fx.fade = 0; this.actor = actor;
    Object.assign(actor.s, { visible: 1, y: 0, rain: RAIN_END, inBox: box ? 1 : 0, boxVisible: box ? 1 : 0, lid: LID_OPEN, explode: this.exploded ? 1 : 0 });
    this.yaw = this.yawWas = box ? BOX_FRONT : 0; this.fx.side = box ? 1 : 0;
    this.tint.set(this.look.tint ?? actor.pizza.colors.stage);
    this.reframe(0);
    const how = await this.director.play('fade', (tl) => tl.to(this.fx, { fade: 1, duration: 0.35, ease: 'none' }));
    if (run !== this.run) return 'interrupted';
    this.emit('settled', { id: actor.pizza.id, mode });
    this.#preload(actor.pizza);
    return how;
  }

  // ---------------------------------------------------------------- focus, exploded view, hover

  highlight(ing) {
    this.focused = ing ?? null; this.calm = 0;
    const a = this.actor;
    if (!a) return;
    const known = ing && a.pizza.ing.find((i) => i.id === ing);
    if (ing && !known) throw new Error('unknown ingredient: ' + ing);
    const target = known && !known.model ? 'base' : ing; // sauce, melted cheese... are part of the base
    const quick = this.reduced ? 0.01 : 1;
    this.director.play('focus', (tl) => {
      for (const [key, f] of a.focus) {
        const on = target === key;
        tl.to(f, { lift: on && key !== 'base' && !this.reduced ? 1 : 0, duration: (on ? 0.7 : 0.45) * quick, ease: on ? 'back.out(1.7)' : 'power2.inOut' }, 0)
          .to(f, { dim: !target || on ? 0 : 1, glow: on ? 0.1 : 0, duration: 0.4 * quick, ease: 'power2.out' }, 0);
      }
    });
  }
  // ---------------------------------------------------------------- the visitor's own recipe

  /** What the visitor takes off ({ without }) and adds ({ plus }), by ingredient. The last call wins, even while an extra is loading.
   *  ready: only fetch what composing will need. */
  compose({ without = [], plus = [], ready = false } = {}) {
    if (!ready) this.recipe = { without: [...without], plus: [...plus] };
    this.calm = 0; const a = this.actor; if (!a) return;
    const turn = ready ? this.turn : this.turn = (this.turn ?? 0) + 1; const { recipe } = this;
    const work = (async () => {
      await this.#serve(a, recipe.plus, () => this.turn !== turn);
      if (this.turn !== turn || a.disposed || this.lost) return 'interrupted';
      if (!ready) this.#change(a, recipe);
      return 'done';
    })();
    if (!ready) this.composing = work;
    return work;
  }
  /** The bank's places and shadows, then the model of each extra, only when it is asked for. */
  async #serve(a, plus, stale) {
    const { pizza } = a; if (!pizza.extras?.length) return;
    const take = async (key) => {
      const v = await this.assets.take(key);
      if (a.disposed) { this.assets.drop(key); return null; }
      const { release } = a.bundle; a.bundle.release = () => { release(); this.assets.drop(key); };
      return v;
    };
    a.learning ??= take('perso:' + this.assets.layoutOf(pizza)).then((p) => { if (p) a.learn(p); }).catch((e) => { a.learning = null; throw e; });
    await a.learning;
    for (const id of plus) {
      if (a.disposed || stale()) return;
      const ing = pizza.extras.find((x) => x.id === id); if (!ing || a.focus.has(id)) continue;
      const asset = await take('topping:' + ing.model); if (!asset || a.focus.has(id)) continue;
      const { renderer: r } = this;
      for (const t of asset.textures) { if (a.disposed || this.lost) return; r.initTexture(t); if (!this.manual) await nextFrame(); }
      if (a.disposed || a.focus.has(id)) continue;
      const meshes = a.serve(ing, asset); // all of them are still away: nothing shows while the shaders are being made
      a.update(this.time);
      if (this.manual || !r.extensions.has('KHR_parallel_shader_compile')) r.compile(a.root, this.rig.camera, this.scene);
      else { for (const m of meshes) m.visible = false; await Promise.race([r.compileAsync(a.root, this.rig.camera, this.scene), new Promise((ok) => setTimeout(ok, 1500))]); for (const m of meshes) m.visible = true; }
    }
  }
  /** From what is on the pizza now, whatever it is, to the recipe. */
  #change(a, { without, plus }) {
    const extra = new Set((a.pizza.extras ?? []).map((x) => x.id)); const quick = this.reduced; const touch = () => { a.dirty = true; this.dirty = true; };
    this.director.play('recipe', (tl) => {
      tl.call(() => a.shade(without, plus), null, 0.1);
      for (const [key, f] of a.focus) {
        if (key === 'base') continue;
        const off = extra.has(key) ? +!plus.includes(key) : +without.includes(key);
        if (extra.has(key) && !off) { // it falls, piece after piece ; already falling, it goes on
          if (f.off > 0) { f.off = 0; f.rain = EXTRA_START; }
          if (f.rain < EXTRA_END) tl.to(f, { rain: EXTRA_END, duration: quick ? 0.01 : EXTRA_END - f.rain, ease: 'none', onUpdate: touch }, 0);
        } else if (f.off !== off) tl.to(f, { off, duration: quick ? 0.01 : off ? 0.55 : 0.5, ease: off ? 'power2.in' : 'power2.out', onUpdate: touch }, 0);
      }
    });
    touch();
  }
  /** The recipe at once, without a show: a pizza that arrives already composed, or the end of a change. */
  async #settle(a, stale = () => false) {
    const { without, plus } = this.recipe;
    if (without.length || plus.length) await this.#serve(a, plus, stale);
    this.#finishRecipe(a);
  }
  #finishRecipe(a) {
    const { without, plus } = this.recipe; const extra = new Set((a.pizza.extras ?? []).map((x) => x.id)); this.director.stop('recipe');
    for (const [key, f] of a.focus) if (key !== 'base') { f.off = extra.has(key) ? +!plus.includes(key) : +without.includes(key); if (extra.has(key)) f.rain = EXTRA_END; }
    a.shade(without, plus); a.dirty = true; this.dirty = true;
  }
  /** The composed pizza from above, on nothing, `side` px wide: drawn and copied within one frame, then the view comes back. null without 3D. */
  async photo(side = 192) {
    const a = this.actor; if (!a || this.lost || this.mode !== 'table') return null;
    await Promise.race([this.composing, new Promise((ok) => setTimeout(ok, 1500))]).catch(() => {});
    if (this.actor !== a || a.disposed || this.lost) return null;
    this.director.stop('main'); this.#finishRecipe(a); a.s.rain = Math.max(a.s.rain, RAIN_END);
    const { rig, fx, ground, table } = this; const { view } = rig; const from = Math.min(view.w, view.h) * 0.9;
    const kept = { cine: { ...rig.cine }, user: { ...rig.user }, drift: { ...rig.drift }, lens: [rig.lens.z, rig.lens.x, rig.lens.y], frame: rig.frame, steam: fx.steam, yaw: this.yaw };
    Object.assign(rig.cine, this.#above(a, from, { x: view.w / 2, y: view.h / 2 }), { yaw: 0, roll: 0, lift: 0 }); Object.assign(rig.user, { pitch: 0 }); Object.assign(rig.drift, { x: 0, y: 0 }); rig.frame = { ...rig.goal };
    Object.assign(rig.lens, { z: 1, x: 0, y: 0 }); fx.steam = 0; this.yaw = 0; a.yaw = 0; ground.mesh.visible = false; if (table) table.group.visible = false;
    this.render();
    const c = document.createElement('canvas'); c.width = c.height = side; const g = c.getContext('2d', { willReadFrequently: true }); const k = this.canvas.width / view.w; g.imageSmoothingQuality = 'high';
    g.drawImage(this.canvas, (view.w / 2 - from / 2) * k, (view.h / 2 - from / 2) * k, from * k, from * k, 0, 0, side, side);
    Object.assign(rig.cine, { pitch: 0, zoom: 1, x: 0, y: 0, yaw: 0, roll: 0, lift: 0 }); Object.assign(rig.user, kept.user); Object.assign(rig.drift, kept.drift); Object.assign(rig.lens, { z: kept.lens[0], x: kept.lens[1], y: kept.lens[2] });
    rig.frame = kept.frame; fx.steam = kept.steam; this.yaw = kept.yaw; a.yaw = kept.yaw; ground.mesh.visible = true; if (table) table.group.visible = true;
    this.render();
    const d = g.getImageData(side / 2 - 8, side / 2 - 8, 16, 16).data; let lit = 0; for (let i = 0; i < d.length; i += 4) lit += (d[i] + d[i + 1] + d[i + 2]) * (d[i + 3] / 255);
    return lit / 256 > 60 ? c.toDataURL('image/webp', 0.86) : null; // a black or empty picture is worse than the usual one
  }

  /** Nothing left on stage, at once: the page that showed it is closed. */
  clear() {
    this.run++; this.wanted = null; this.playing = null;
    for (const c of ['main', 'rain', 'focus', 'explode', 'recipe', 'yaw']) this.director.stop(c);
    for (const a of [...this.leaving]) this.#gone(a);
    this.actor?.dispose(); this.actor = null; this.recipe = { without: [], plus: [] }; this.turn = (this.turn ?? 0) + 1; this.clearAt = 0; this.fx.steam = 0; this.resetView(); this.dirty = true;
  }
  #clearFocus() { if (this.focused) this.highlight(null); this.focused = null; }

  setExploded(on) {
    if (this.exploded !== !!on) this.resetView();
    this.exploded = !!on; this.calm = 0;
    if (!this.actor) return;
    this.reframe(1.1);
    if (this.director.busy('main') && on) return; // applied when the entrance settles
    const { s } = this.actor;
    if (this.reduced) { s.explode = on ? 1 : 0; this.dirty = true; return 'settled'; }
    return this.director.play('explode', (tl) => tl.to(s, { explode: on ? 1 : 0, duration: on ? 1.25 : 0.95, ease: on ? 'power3.out' : 'power2.inOut' }));
  }

  hover() {
    this.hoverDirty = false;
    let ing = null;
    if (this.hoverAt && this.actor && !this.director.busy('main')) {
      const r = this.canvas.getBoundingClientRect(); const { rig } = this;
      const ray = this.ray ??= new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((this.hoverAt.x - r.left) / r.width) * 2 - 1, 1 - ((this.hoverAt.y - r.top) / r.height) * 2), rig.camera);
      const hit = ray.intersectObjects(this.actor.meshes, false)[0];
      ing = hit?.object.userData.ing ?? null;
    }
    if (ing?.id === this.hovered) return;
    this.hovered = ing?.id;
    this.emit('hover', ing ? { ingredient: ing.id, label: ing.label, x: this.hoverAt.x, y: this.hoverAt.y } : null);
  }

  // ---------------------------------------------------------------- housekeeping

  /** Neighbours in the menu, one file at a time, when the browser has nothing better to do. */
  #preload(pizza) {
    if (this.manual || navigator.connection?.saveData) return;
    const run = this.run; const list = familyOf(pizza).items; const i = list.indexOf(pizza); const n = list.length;
    const box = this.mode === 'box';
    const keys = [list[(i + 1) % n], list[(i + n - 1) % n]].flatMap((p) => this.assets.keysFor(p, box)).filter((k) => !this.assets.has(k));
    this.#ahead(keys, () => run === this.run && !this.disposed, () => { // then the files of all the others, nearest first
      const near = (p) => { const d = Math.abs(list.indexOf(p) - i); return Math.min(d, n - d); };
      this.assets.fetchAhead([...list].sort((a, b) => near(a) - near(b)), () => run === this.run && !this.disposed);
    });
  }
  #ahead(keys, alive, after) {
    const next = () => idle(async () => {
      const k = keys.shift();
      if (!alive()) return;
      if (!k) return after?.();
      let v; try { v = await this.assets.take(k); } catch { return; }
      // On the graphics card already, one texture per quiet moment: nothing is left to send during the change itself.
      const textures = this.low ? [] : [...(v.textures ?? (v.texture ? [v.texture] : []))];
      const upload = () => {
        if (!alive() || this.lost || !textures.length) { this.assets.drop(k); return next(); }
        if (!this.director.busy('main')) this.renderer.initTexture(textures.shift());
        idle(upload);
      };
      upload();
    });
    next();
  }

  /** Before the first pizza is asked for: every file on its way, so that it opens at once. */
  prefetch(ids) {
    if (navigator.connection?.saveData) return;
    this.assets.fetchAhead(ids.map(itemById), () => !this.disposed);
  }
  /** The likely next ones (one per family), decoded and on the graphics card as far as the memory budget allows, so that they appear at once. */
  prepare(ids) {
    if (this.manual || navigator.connection?.saveData) return;
    const run = this.run; const here = () => run === this.run && !this.disposed; const { assets } = this;
    const keys = [...new Set(ids.map(itemById).flatMap((p) => assets.keysFor(p, false)))].filter((k) => !assets.has(k));
    this.#ahead(keys, () => here() && assets.bytes < assets.budget * 0.5);
    assets.fetchAhead(ids.map(itemById), here);
  }
  pause() { this.paused = true; }
  resume() { this.paused = false; this.last = 0; this.dirty = true; }

  /** Dev: what is on stage and what it costs. */
  stats() {
    const i = this.renderer.info;
    return {
      actors: (this.actor ? 1 : 0) + this.leaving.size, channels: [...this.director.channels.keys()], children: this.scene.children.length,
      geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length, calls: i.render.calls, triangles: i.render.triangles,
      refs: Object.fromEntries([...this.assets.entries].map(([k, e]) => [k, e.refs])), mb: Math.round([...this.assets.entries.values()].reduce((a, e) => a + e.bytes, 0) / 1048576),
      dprStep: this.dprStep, placeholders: [...this.assets.entries].filter(([, e]) => e.value?.placeholder || e.value?.missing).map(([k]) => k),
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true; this.run++;
    this.renderer.setAnimationLoop(null);
    this.director.clear();
    this.ro?.disconnect(); this.controls?.dispose();
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onBack);
    document.removeEventListener('visibilitychange', this.onVis);
    for (const a of [this.actor, ...this.leaving]) a?.dispose();
    this.actor = null; this.leaving.clear();
    this.assets.dispose();
    this.peel?.dispose(); this.table?.dispose();
    for (const f of [this.ground, this.steam, this.flour, this.fade, this.light]) f.dispose();
    this.noise.dispose();
    this.renderer.dispose();
  }
}
