// One pizza on stage (plus its box when there is one). Owns its instanced
// toppings, its materials and its asset references; dispose() frees them all.
import * as THREE from 'three';
import { baseMaterial, toppingMaterial, ContactSplat } from './materials.js';
import { motionFor, poseAt, RAIN_START, EXTRA_END } from './motion.js';
import { clamp, hash, smooth, rng, TAU } from './util.js';

const _m = new THREE.Matrix4(); const _p = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _s = new THREE.Vector3();
const _qt = new THREE.Quaternion(); const _d = new THREE.Matrix4();
let uid = 0;

export class PizzaActor {
  constructor(bundle, { maxInstances = Infinity } = {}) {
    this.uid = ++uid;
    this.bundle = bundle;
    this.pizza = bundle.pizza;
    // Animated by timelines. Everything else is derived from it.
    this.s = {
      x: 0, y: 0, z: 0, yaw: 0, tiltX: 0, tiltZ: 0, scale: 1, squash: 0, visible: 1,
      rain: RAIN_START, explode: 0, inBox: 0, ground: 1,
      turn: 0,              // angle on the big tray (style « swing »), see place()
      boxX: 0, boxY: 0, boxZ: 0, boxYaw: 0, boxVisible: 0, lid: 0, lidFlex: 0,
    };
    this.focus = new Map(); // ingredient -> { lift, dim, glow, off }; off: taken off the pizza by the visitor
    this.yaw = 0;           // turntable yaw, copied every frame while on stage
    this.fold = 0;          // 1 = lid lying flat behind the box

    this.root = new THREE.Group();
    this.spin = new THREE.Group();
    this.root.add(this.spin);
    this.#buildToppings(maxInstances);
    this.splat = new ContactSplat(this.items);
    this.#fillSplat();
    this.base = new THREE.Mesh(bundle.base.geometry, baseMaterial(bundle.base.material, bundle.base.matrix, this.splat.target.texture, bundle.contact));
    this.base.matrixAutoUpdate = false;
    this.base.matrix.copy(bundle.base.matrix);
    this.base.castShadow = this.base.receiveShadow = true;
    this.base.frustumCulled = false;
    this.spin.add(this.base);
    this.parts = []; // the other pieces of a dish: plate, glass...
    for (const { geometry, material, matrix } of (bundle.base.parts ?? []).slice(1)) {
      const mesh = new THREE.Mesh(geometry, material); // shared, never altered
      mesh.matrixAutoUpdate = false; mesh.matrix.copy(matrix); mesh.frustumCulled = false;
      mesh.castShadow = !material.transparent; mesh.receiveShadow = true;
      this.spin.add(mesh); this.parts.push(mesh);
    }
    this.focus.set('base', { lift: 0, dim: 0, glow: 0, off: 0 });
    this.box = null;
    if (bundle.box) this.attachBox(bundle.box);
    this.dirty = true;
  }

  #buildToppings(maxInstances) {
    const { toppings, layout, pizza } = this.bundle;
    this.items = []; this.meshes = []; this.materials = [];
    const order = pizza.ing.filter((i) => i.model);
    this.layers = order.length;
    for (const [layer, ing] of order.entries()) {
      const mine = layout.items.map((it, num) => ({ ...it, num })).filter((i) => i.ing === ing.id && i.p?.length === 3).slice(0, maxInstances);
      this.focus.set(ing.id, { lift: 0, dim: 0, glow: 0, off: 0 });
      this.#lay(ing, toppings.get(ing.model), mine, layer);
    }
    this.#stack();
    this.lastLanding = this.items.reduce((a, i) => Math.max(a, i.m.land), 0);
  }

  /** Instances of one ingredient, one mesh per shape. */
  #lay(ing, asset, mine, layer, extra = false) {
    const materials = new Map(); // one per source material: some files hold several
    const materialFor = (source) => {
      if (!materials.has(source)) {
        const material = toppingMaterial(source, ing.model);
        materials.set(source, material);
        this.materials.push({ ing: ing.id, material });
      }
      return materials.get(source);
    };
    const byVariant = new Map(); const added = [];
    mine.forEach((it) => {
      // A layout may name a variant this file does not have: any other one does, always the same.
      let v = asset.variants.findIndex((x) => x.name === it.n);
      if (v < 0) v = hash(`${it.n}/${it.p}`) % asset.variants.length;
      if (!byVariant.has(v)) byVariant.set(v, []);
      byVariant.get(v).push(it);
    });
    for (const [v, list] of byVariant) {
      const variant = asset.variants[v];
      const parts = variant.parts.map((part) => {
        const mesh = new THREE.InstancedMesh(part.geometry, materialFor(part.material), list.length);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 4);
        mesh.userData.ing = ing;
        this.spin.add(mesh);
        this.meshes.push(mesh); added.push(mesh);
        return { mesh, matrix: part.matrix };
      });
      list.forEach((it, i) => {
        const seed = `${this.pizza.id}/${ing.id}/${v}/${i}`;
        const r = rng(seed + 'x');
        this.items.push({
          parts, i, variant, layer, ing: ing.id, num: it.num, extra, on: new Set(), drop: 0,
          p: new THREE.Vector3(...it.p), q: new THREE.Quaternion(...(it.q ?? [0, 0, 0, 1])).normalize(), sc: it.s ?? 1,
          m: motionFor(it, ing.model, seed, extra), ph: r() * TAU, delay: r(),
        });
      });
    }
    return added;
  }

  /** The pizza can now be composed: the bank says where each piece settles when what carried it is gone. */
  learn(perso) { this.perso = perso; const seat = (v) => ({ p: new THREE.Vector3(v[0], v[1], v[2]), q: new THREE.Quaternion(v[3], v[4], v[5], v[6]).normalize() });
    this.seats = Object.fromEntries(Object.entries(perso.sans).map(([ing, all]) => [ing, Object.fromEntries(Object.entries(all).map(([num, v]) => [num, seat(v)]))])); // by piece number: the layout, then `plus`
  }
  /** An extra, ready to fall. Returns its meshes, still to be compiled. */
  serve(ing, asset) {
    const first = this.bundle.layout.items.length; const all = this.perso.plus.map((it, i) => ({ ...it, num: first + i })).filter((it) => it.ing === ing.id);
    this.focus.set(ing.id, { lift: 0, dim: 0, glow: 0, off: 1, rain: EXTRA_END });
    const meshes = this.#lay(ing, asset, all.map((it, i) => ({ ...it, t: i / all.length })), this.layers, true);
    const old = this.splat; this.splat = new ContactSplat(this.items); this.#fillSplat(); old.dispose();
    this.base.material.userData.u.uSplat.value = this.splat.target.texture; this.dirty = true;
    return meshes;
  }
  /** The contact shadows of what is on the pizza: the full picture as long as nothing changed, else one cell per ingredient, multiplied. */
  shade(without, plus) {
    const u = this.base.material.userData.u; const { contact } = this.bundle;
    if (!this.perso || !contact) return;
    if (!without.length && !plus.length) { u.uContact.value = contact; return; }
    if (!this.cloth) { const c = document.createElement('canvas'); c.width = c.height = 512; this.cloth = new THREE.CanvasTexture(c); this.cloth.flipY = false; this.cloth.anisotropy = 4; }
    const g = this.cloth.image.getContext('2d'); const own = this.pizza.ing.map((i) => i.id);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.globalCompositeOperation = 'multiply';
    if (!without.length) g.drawImage(contact.image, 0, 0, 512, 512);
    this.perso.ombres.forEach((ing, i) => { if (plus.includes(ing) || (without.length && own.includes(ing) && !without.includes(ing))) g.drawImage(this.perso.image, 512 * i, 0, 512, 512, 0, 0, 512, 512); });
    g.globalCompositeOperation = 'lighten'; g.fillStyle = 'rgb(77 77 77)'; g.fillRect(0, 0, 512, 512); // never darker than 0.30
    this.cloth.needsUpdate = true; u.uContact.value = this.cloth;
  }

  /** What lies on what: when the ham is taken off, the mushrooms that were on it come down. */
  #stack() {
    const lowest = new Map();
    for (const it of this.items) lowest.set(it.ing, Math.min(lowest.get(it.ing) ?? 9, it.p.y));
    for (const it of this.items) {
      it.drop = (it.p.y - lowest.get(it.ing)) * 0.85;
      if (it.drop < 0.004) continue;
      for (const o of this.items) {
        if (o.ing === it.ing || o.p.y >= it.p.y) continue;
        if (Math.hypot(o.p.x - it.p.x, o.p.z - it.p.z) < Math.max(...o.variant.half) * o.sc) it.on.add(o.ing);
      }
    }
  }

  #fillSplat() {
    const { a, b } = this.splat; const e = new THREE.Euler();
    this.items.forEach((it, k) => {
      const yaw = e.setFromQuaternion(it.q, 'YXZ').y; const v = it.variant; const c = Math.cos(yaw); const s = Math.sin(yaw);
      const [cx, cz] = v.centre;
      a.setXYZW(k, it.p.x + (c * cx + s * cz) * it.sc, it.p.z + (-s * cx + c * cz) * it.sc, v.half[0] * it.sc, v.half[1] * it.sc);
      b.setXY(k, yaw, 0);
    });
  }

  /** Real reach of the crust from the axis, for the framing. */
  get radius() {
    this.reach ??= this.bundle.base.reach; // measured once per dough
    if (!this.reach) {
      const p = this.base.geometry.attributes.position; const v = new THREE.Vector3(); let r = 0;
      for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(this.base.matrix); r = Math.max(r, Math.hypot(v.x, v.z)); }
      this.reach = this.bundle.base.reach = clamp(r, 0.9, 1.2);
    }
    return this.reach;
  }

  attachBox(prop) {
    if (this.box) return;
    const scene = prop.scene.clone(true);
    scene.updateMatrixWorld(true);
    const group = new THREE.Group(); const turn = new THREE.Group();
    const base = scene.getObjectByName('box_base'); const lid = scene.getObjectByName('box_lid');
    turn.add(scene); group.add(turn);
    scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
    // The hinge: node origin, or the back edge when quantisation moved the origin.
    const lb = new THREE.Box3().setFromObject(lid); const bb = new THREE.Box3().setFromObject(base);
    const mid = lb.getCenter(new THREE.Vector3());
    const hinge = new THREE.Vector3(); lid.getWorldPosition(hinge);
    const depth = lb.max.z - lb.min.z;
    if (Math.abs(Math.abs(hinge.z - mid.z) - depth / 2) > depth * 0.12) hinge.set(0, bb.max.y, Math.abs(bb.min.z) > 0 ? bb.min.z : lb.min.z);
    const side = Math.sign(mid.z - hinge.z) || 1; // where the lid extends from its hinge
    if (side < 0) turn.rotation.y = Math.PI;      // always put the hinge at the back
    const pivot = new THREE.Group();
    pivot.position.copy(hinge);
    scene.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.attach(lid);
    const ray = new THREE.Raycaster(new THREE.Vector3(0.02, 5, 0.03), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(base, true)[0];
    // Soft contact shadow of the pizza on the bottom of the box.
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(2.14, 2.14).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, spread: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float k,spread; varying vec2 p; void main(){ float d=max(length(p)-.92,0.);
        float a=(exp(-d*mix(16.,4.,spread))*.62+exp(-d*5.)*.2)*k*smoothstep(1.07,1.0,max(abs(p.x),abs(p.y)));
        gl_FragColor=vec4(.13,.06,.02,a); }`,
    }));
    shade.position.y = (hit ? hit.point.y : 0.03) + 0.004;
    shade.renderOrder = 1;
    group.add(shade);
    this.box = {
      shade, group, pivot, sign: -side, floor: hit ? hit.point.y : 0.03,
      width: bb.max.x - bb.min.x, depth: bb.max.z - bb.min.z, height: lb.max.y,
    };
    group.visible = false;
    this.root.parent?.add(group);
  }

  addTo(scene) { scene.add(this.root); if (this.box) scene.add(this.box.group); }

  get instanceTotal() { return this.items.length; }

  /** On the tray: a circle of radius R whose centre is in front of the pizza, towards the viewer. */
  place(R, lean) {
    const { s } = this; const a = s.turn + lean;
    if (!a && !this.tray) return; // off the tray: x and z belong to the other moves
    s.x = R * Math.sin(a); s.z = R - R * Math.cos(a); this.tray = -a;
  }

  update(time) {
    const { s } = this;
    this.root.visible = s.visible > 0.001;
    this.root.position.set(s.x, s.y + s.inBox * (this.box?.floor ?? 0), s.z);
    this.root.rotation.set(s.tiltX, 0, s.tiltZ);
    let kick = 0; let kx = 0; let kz = 0;
    const animated = s.rain !== this.lastRain || s.explode > 0 || this.wasMoving;
    let moving = s.explode > 0;
    for (const f of this.focus.values()) if (f.lift > 0.0005) moving = true;
    this.wasMoving = moving;
    if (animated || moving || this.dirty) {
      this.dirty = false; this.lastRain = s.rain;
      const n = this.items.length;
      for (let k = 0; k < n; k++) {
        const it = this.items[k];
        const f = this.focus.get(it.ing);
        const o = poseAt(it.m, it.extra ? f.rain : s.rain);
        const ex = s.explode > 0 ? smooth(0, 1, clamp(s.explode * 1.5 - it.delay * 0.5)) : 0;
        const lift = f.lift * (0.1 + 0.05 * it.delay) + ex * (0.28 + it.layer * 0.33);
        const bob = (f.lift * 0.012 + ex * 0.014) * Math.sin(time * 1.5 + it.ph);
        let down = 0; let seat = null; _q.copy(it.q); _p.copy(it.p);
        if (this.seats) { // the lowest place wins when several ingredients are gone
          for (const ing in this.seats) {
            const w = smooth(0.35, 1, this.focus.get(ing)?.off ?? 0); const to = w > 0 && this.seats[ing][it.num]; if (!to) continue;
            const y = it.p.y + (to.p.y - it.p.y) * w; if (seat && y >= _p.y) continue;
            seat = to; _p.lerpVectors(it.p, to.p, w); _q.slerpQuaternions(it.q, to.q, w);
          }
        } else for (const ing of it.on) down = Math.max(down, this.focus.get(ing).off);
        const up = o.y + lift + bob + f.off * (0.45 + 0.35 * it.delay) - down * it.drop;
        _p.x += o.dx; _p.y += up; _p.z += o.dz;
        if (o.ang) _q.premultiply(_qt.setFromAxisAngle(it.m.axis, o.ang));
        const sc = it.sc * Math.max(o.seen * (1 - smooth(0.35, 1, f.off)), 0.0001) * (1 + f.lift * 0.05);
        _s.set(sc * o.sx, sc * o.sy, sc * o.sx);
        _m.compose(_p, _q, _s);
        for (const part of it.parts) part.mesh.setMatrixAt(it.i, _d.multiplyMatrices(_m, part.matrix));
        this.splat.b.setY(k, o.ao * (1 - smooth(0, 0.3, f.off)) * Math.exp(-(up > 0.004 ? up : 0) * 9));
        // heavy landings push the pizza a little
        const t = s.rain - it.m.land;
        if (it.m.f.hit && t > 0 && t < 0.5) {
          const w = it.m.f.hit * Math.exp(-9 * t) * Math.sin(24 * t);
          kick += w; kx += w * it.p.z; kz -= w * it.p.x;
        }
      }
      for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
      this.splat.dirty = true;
    }
    this.spin.rotation.set(kx * 0.004, 0, kz * 0.004);
    this.spin.rotation.y = s.yaw + this.yaw + (this.tray ?? 0);
    this.spin.position.y = -Math.max(-0.006, kick * 0.004);
    const sq = s.squash;
    this.spin.scale.set(s.scale * (1 + sq * 0.35), s.scale * (1 - sq), s.scale * (1 + sq * 0.35));
    for (const { ing, material } of this.materials) {
      const f = this.focus.get(ing); material.userData.u.uDim.value = f.dim; material.userData.u.uGlow.value = f.glow;
    }
    const fb = this.focus.get('base'); const bu = this.base.material.userData.u;
    bu.uDim.value = fb.dim; bu.uGlow.value = fb.glow;
    if (this.box) {
      const { group, pivot, sign } = this.box;
      group.visible = s.boxVisible > 0.001;
      group.position.set(s.boxX, s.boxY, s.boxZ);
      group.rotation.y = s.boxYaw + this.yaw;
      const u = this.box.shade.material.uniforms;
      u.k.value = s.inBox * (s.visible > 0 ? 1 : 0) * Math.exp(-Math.max(0, s.y) * 2.6);
      u.spread.value = clamp(s.y * 2);
      const open = clamp(s.lid / 1.9);
      pivot.rotation.set(sign * (s.lid + s.lidFlex + this.fold * open * open * 1.27), 0, 0);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.box?.group.removeFromParent();
    this.box?.shade.geometry.dispose(); this.box?.shade.material.dispose();
    this.meshes.forEach((m) => m.dispose());
    this.materials.forEach(({ material }) => material.dispose());
    this.base.material.dispose();
    this.splat.dispose(); this.cloth?.dispose();
    this.bundle.release();
  }
}
