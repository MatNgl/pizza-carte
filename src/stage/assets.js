// Loading, reference-counted cache, LRU eviction and missing-file fallback.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { placeholderBase, placeholderBox, placeholderTopping } from './placeholders.js';
import { proceduralLayout } from './layout.js';

import { fileUrl } from '../data/files.js';
import { imprimer } from '../commun/carton.js';
const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'emissiveMap', 'transmissionMap',
  'thicknessMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'specularColorMap', 'specularIntensityMap'];

export function texturesOf(material) {
  return [...new Set(TEX_SLOTS.map((k) => material[k]).filter(Boolean))];
}

/** Replaces the image of a texture source by a smaller one and frees the original. */
async function shrink(source, max) {
  const im = source.data;
  if (!im?.width || Math.max(im.width, im.height) <= max) return;
  const k = max / Math.max(im.width, im.height);
  const w = Math.round(im.width * k); const h = Math.round(im.height * k);
  let small = null;
  try {
    small = await createImageBitmap(im, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  } catch { /* resize options not supported */ }
  if (small?.width !== w) {
    small?.close?.();
    small = document.createElement('canvas'); small.width = w; small.height = h;
    const g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
  }
  source.data = small; source.needsUpdate = true;
  im.close?.();
}

class Missing extends Error {}

/** Fetch that tells "not there" (404, or an HTML fallback page) from a network failure. */
async function fetchFile(path, kind) {
  const res = await fetch(fileUrl(path));
  if (res.status === 404) throw new Missing(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  if ((res.headers.get('content-type') ?? '').includes('text/html')) throw new Missing(path);
  return kind === 'json' ? res.json() : kind === 'blob' ? res.blob() : res.arrayBuffer();
}
async function withRetry(fn) {
  try { return await fn(); } catch (e) {
    if (e instanceof Missing) throw e;
    await new Promise((r) => setTimeout(r, 700));
    return fn();
  }
}

/** What the shadow on the table needs to know of a dish (see Ground): its foot, its widest circle, and for a glass the circles of the bowl. */
function outline(seen, wide, height, full) {
  const H = 24; const at = new Float32Array(H); let foot = 0; let wideY = 0;
  for (let i = 0; i < seen.length; i += 2) {
    const y = seen[i]; const d = seen[i + 1]; const k = Math.min(H - 1, Math.max(0, Math.floor((y / height) * H)));
    if (d > at[k]) at[k] = d;
    if (y < 0.012 && d > foot) foot = d;
    if (d === wide) wideY = y;
  }
  const tall = height > 0.8;
  const stem = tall && at[Math.floor(0.2 * H)] < foot * 0.4 ? 0.4 * height : 0; // a glass stands on one, a bottle does not
  const cast = (tall ? (stem ? [0.4, 0.52, 0.64, 0.8, 0.98] : [0.06, 0.26, 0.46, 0.68, 0.94]).map((t) => { const y = t * height; return [y, at[Math.floor(t * H)], y > full ? 0.3 : 1]; })
    : [0.35, 0.7, 1, 1, 1].map((t) => [wideY * t, foot + (wide - foot) * t, 1]));
  return { foot: foot || wide * 0.6, wide, wideY, tall, stem, cast };
}

export class Assets {
  entries = new Map();
  constructor({ budgetMB, limits, anisotropy, box = 'box', layoutOf = (pizza) => pizza.id }) {
    this.layoutOf = layoutOf; // which arrangement of the toppings to show
    this.boxKey = 'prop:' + box; // each style has its own printed box
    this.budget = budgetMB * 1048576;
    this.limits = limits;
    this.anisotropy = anisotropy;
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  }

  /** Get an entry and take a reference on it. */
  async take(key) {
    let e = this.entries.get(key);
    if (!e) {
      e = { key, refs: 0, used: 0, bytes: 0, value: null };
      e.promise = this.#load(key).then((v) => { e.value = v; e.bytes = v.bytes ?? 0; return v; });
      this.entries.set(key, e);
      e.promise.catch(() => { if (this.entries.get(key) === e) this.entries.delete(key); });
    }
    e.refs++;
    e.used = performance.now();
    try { return await e.promise; } catch (err) { e.refs--; throw err; }
  }
  drop(key) {
    const e = this.entries.get(key);
    if (!e) return;
    e.refs = Math.max(0, e.refs - 1);
    e.used = performance.now();
    this.trim();
  }
  /** Bring the files of these pizzas into the browser's cache, one by one, without decoding anything. */
  async fetchAhead(pizzas, alive) {
    const seen = this.ahead ??= new Set();
    const get = (path) => fetch(fileUrl(path), { priority: 'low' });
    const folder = { base: 'base', topping: 'toppings', prop: 'props', dish: 'plats' };
    for (const p of pizzas) for (const key of this.keysFor(p, false)) {
      if (seen.has(key) || this.entries.has(key)) continue;
      if (!alive()) return;
      seen.add(key);
      const [kind, name] = key.split(':');
      try {
        if (kind !== 'layout') { await (await get(`models/${folder[kind]}/${name}.glb`)).arrayBuffer(); continue; }
        const { contact } = await (await get(`models/layouts/${name}.json`)).json();
        if (contact) await (await get(contact)).arrayBuffer();
      } catch { seen.delete(key); return; }
    }
  }
  get bytes() { let n = 0; for (const e of this.entries.values()) n += e.bytes; return n; }
  has(key) { return !!this.entries.get(key)?.value; }

  trim() {
    let total = 0;
    for (const e of this.entries.values()) total += e.bytes;
    if (total <= this.budget) return;
    const free = [...this.entries.values()].filter((e) => e.refs === 0 && e.value).sort((a, b) => a.used - b.used);
    for (const e of free) {
      if (total <= this.budget) break;
      total -= e.bytes;
      this.entries.delete(e.key);
      e.value.dispose?.();
    }
  }
  /** After a graphics reset the decoded pictures may be empty (iOS keeps them on the card): everything is read again, smaller from now on. */
  forget() {
    this.dispose();
    this.budget *= 0.6;
    this.limits = Object.fromEntries(Object.entries(this.limits).map(([k, l]) => [k, { color: Math.min(1024, l.color), data: Math.min(1024, l.data) }]));
  }
  dispose() {
    for (const e of this.entries.values()) e.promise.then((v) => v.dispose?.(), () => {});
    this.entries.clear();
  }

  #load(key) {
    const [kind, name] = key.split(':');
    if (kind === 'topping') return this.#topping(name);
    if (kind === 'base') return this.#base(name);
    if (kind === 'dish') return this.#dish(name);
    if (kind === 'prop') return this.#prop(name);
    if (kind === 'layout') return withRetry(() => fetchFile(`models/layouts/${name}.json`, 'json')).catch((e) => { if (e instanceof Missing) return { missing: true }; throw e; });
    if (kind === 'tex') return this.#texture(name);
    if (kind === 'perso') return this.#perso(name);
    return Promise.reject(new Error('unknown asset ' + key));
  }

  async #gltf(path) {
    const buf = await withRetry(() => fetchFile(path));
    const gltf = await this.loader.parseAsync(buf, '');
    gltf.scene.updateMatrixWorld(true);
    return gltf.scene;
  }

  /** limit: largest side in pixels, { color, data } (data = normal, roughness, occlusion...). */
  async #finish(value, geometries, materials, limit = this.limits.topping) {
    const textures = new Set(); const sources = new Map(); // some textures share one image
    let bytes = 0;
    for (const m of materials) for (const t of texturesOf(m)) {
      textures.add(t);
      const max = t === m.map ? limit.color : limit.data;
      sources.set(t.source, Math.max(max, sources.get(t.source) ?? 0));
    }
    await Promise.all([...sources].map(([s, max]) => shrink(s, max)));
    for (const t of textures) { t.anisotropy = this.anisotropy; t.needsUpdate = true; }
    for (const { data: im } of sources.keys()) if (im?.width) bytes += im.width * im.height * 5.34;
    for (const g of geometries) for (const a of Object.values(g.attributes)) bytes += a.array.byteLength;
    return Object.assign(value, {
      bytes,
      textures: [...textures],
      dispose() {
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        textures.forEach((t) => { t.dispose(); t.image?.close?.(); });
      },
    });
  }

  async #base(name) {
    try {
      const scene = await this.#gltf(`models/base/${name}.glb`);
      let mesh = null;
      scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
      return this.#finish({ geometry: mesh.geometry, material: mesh.material, matrix: mesh.matrixWorld.clone() }, [mesh.geometry], [mesh.material], this.limits.base);
    } catch (e) {
      if (!(e instanceof Missing)) throw e;
      const p = placeholderBase(name);
      return this.#finish(p, [p.geometry], [p.material]);
    }
  }

  /** A dish on its plate, or a drink: every mesh of the file, kept as it is. */
  async #dish(name) {
    const scene = await this.#gltf(`models/plats/${name}.glb`);
    const parts = []; const box = new THREE.Box3(); const v = new THREE.Vector3(); let r = 0; const seen = []; let full = 0;
    scene.traverse((o) => { if (o.isMesh) parts.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() }); });
    if (!parts.length) throw new Error(`${name}.glb is empty`);
    parts.sort((a, b) => a.material.transparent - b.material.transparent); // food and plate first, glass last
    for (const { geometry: g, matrix, material } of parts) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(matrix); box.expandByPoint(v); const d = Math.hypot(v.x, v.z); r = Math.max(r, d); seen.push(v.y, d); if (!material.transparent) full = Math.max(full, v.y); }
    }
    return this.#finish({ ...parts[0], parts, reach: r, height: box.max.y, outline: outline(seen, r, box.max.y, full) }, parts.map((p) => p.geometry), [...new Set(parts.map((p) => p.material))], this.limits.dish);
  }

  async #topping(name) {
    let value;
    try {
      const scene = await this.#gltf(`models/toppings/${name}.glb`);
      // One variant per named node. A node with several materials is loaded as a group of meshes.
      const found = new Map();
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const node = o.parent && o.parent !== scene && o.parent.name ? o.parent : o;
        if (!found.has(node.name)) found.set(node.name, []);
        found.get(node.name).push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() }); // the matrix undoes quantisation
      });
      if (!found.size) throw new Error(`${name}.glb is empty`);
      value = { variants: [...found].map(([n, parts]) => ({ name: n, parts })) };
    } catch (e) {
      if (!(e instanceof Missing)) throw e;
      const p = placeholderTopping(name);
      value = { placeholder: true, variants: p.variants.map((v) => ({ name: v.name, parts: [{ geometry: v.geometry, material: p.material, matrix: v.matrix }] })) };
    }
    for (const v of value.variants) {
      const b = new THREE.Box3();
      for (const { geometry, matrix } of v.parts) { geometry.computeBoundingBox(); b.union(geometry.boundingBox.clone().applyMatrix4(matrix)); }
      const s = b.getSize(new THREE.Vector3());
      v.height = s.y;
      v.half = [s.x / 2, s.z / 2];
      v.centre = [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2];
      v.radius = Math.max(0.012, (s.x + s.z) / 4);
    }
    const parts = value.variants.flatMap((v) => v.parts);
    return this.#finish(value, parts.map((p) => p.geometry), [...new Set(parts.map((p) => p.material))]);
  }

  async #prop(name) {
    let scene; let placeholder = false;
    try { scene = await this.#gltf(`models/props/${name}.glb`); } catch (e) {
      if (!(e instanceof Missing)) throw e;
      if ('prop:' + name !== this.boxKey) return { missing: true };
      scene = placeholderBox().scene; placeholder = true;
      scene.updateMatrixWorld(true);
    }
    const g = new Set(); const m = new Set();
    scene.traverse((o) => { if (o.isMesh) { g.add(o.geometry); m.add(o.material); } });
    for (const k of m) if (k.map?.image) { // demo: the restaurant's own name on the lid
      const c = await imprimer(name, k.map.image).catch(() => null); if (!c) continue;
      const t = new THREE.CanvasTexture(c); for (const f of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel']) t[f] = k.map[f]; k.map = t;
    }
    return this.#finish({ scene, placeholder }, [...g], [...m], this.limits.prop);
  }

  async #texture(path) {
    try {
      const blob = await withRetry(() => fetchFile(path, 'blob'));
      const image = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
      const t = new THREE.Texture(image);
      t.flipY = false; t.anisotropy = 4; t.needsUpdate = true;
      return { texture: t, bytes: image.width * image.height * 5.34, dispose() { t.dispose(); image.close(); } };
    } catch (e) {
      if (e instanceof Missing) return { missing: true };
      throw e;
    }
  }

  /** To compose a pizza: where the extras go, where the others settle when one is taken off (`sans`), and one contact shadow per ingredient. */
  async #perso(name) {
    const [data, blob] = await Promise.all([withRetry(() => fetchFile(`models/perso/${name}.json`, 'json')), withRetry(() => fetchFile(`textures/contact/perso/${name}.webp`, 'blob'))]);
    const image = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
    return { ...data, image, bytes: image.width * image.height * 4, dispose() { image.close(); } };
  }

  keysFor(pizza, withBox) {
    if (pizza.dish) return ['dish:' + pizza.dish]; // a plated dish is one model
    const keys = ['base:' + pizza.base, 'layout:' + this.layoutOf(pizza), ...new Set(pizza.ing.filter((i) => i.model).map((i) => 'topping:' + i.model))];
    if (withBox) keys.push(this.boxKey);
    return keys;
  }

  /** Everything needed to build one pizza. release() must be called once. */
  async bundle(pizza, withBox, onProgress) {
    const keys = this.keysFor(pizza, withBox);
    const held = [];
    let n = 0;
    const get = async (k) => {
      const v = await this.take(k);
      held.push(k);
      onProgress?.(++n / (keys.length + 1));
      return v;
    };
    const release = () => { while (held.length) this.drop(held.pop()); };
    const results = await Promise.allSettled(keys.map(get));
    const bad = results.find((r) => r.status === 'rejected');
    if (bad) { release(); throw bad.reason; }
    const by = new Map(keys.map((k, i) => [k, results[i].value]));
    const base = by.get(pizza.dish ? 'dish:' + pizza.dish : 'base:' + pizza.base);
    if (pizza.dish) { onProgress?.(1); return { pizza, base, toppings: new Map(), layout: { items: [] }, contact: null, box: null, textures: base.textures, release }; }
    const toppings = new Map(pizza.ing.filter((i) => i.model).map((i) => [i.model, by.get('topping:' + i.model)]));
    const layoutEntry = by.get('layout:' + this.layoutOf(pizza));
    let layout = layoutEntry;
    if (layoutEntry.missing) layout = (layoutEntry.fallback ??= proceduralLayout(pizza, base, toppings));
    let contact = null;
    if (layout.contact) contact = (await get('tex:' + layout.contact).catch(() => null))?.texture ?? null;
    onProgress?.(1);
    const textures = [...base.textures, ...[...toppings.values()].flatMap((t) => t.textures)];
    return { pizza, base, toppings, layout, contact, box: by.get(this.boxKey) ?? null, textures, release };
  }
}
