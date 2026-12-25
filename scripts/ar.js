// Dans la page de développement (stage-dev.html) : le produit affiché, figé en un seul objet, à taille réelle, pour la réalité augmentée.
// Les garnitures sont fusionnées par matière et l'ombre de contact est peinte dans la pâte, car un visionneur ne connaît ni nos copies ni nos effets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const METRE = 0.16; // une unité de la scène = 16 cm : une pizza fait 32 cm
const plain = (g) => { // positions, normales et UV en flottants : la quantification ne survit pas aux visionneurs
  const o = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = g.attributes[name]; if (!a) continue; const f = new Float32Array(a.count * size); for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) f[i * size + k] = a.getComponent(i, k); o.setAttribute(name, new THREE.BufferAttribute(f, size)); }
  if (!o.attributes.uv) o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const n = g.index?.count ?? g.attributes.position.count, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = g.index ? g.index.getX(i) : i; o.setIndex(new THREE.BufferAttribute(idx, 1)); return o;
};
/** Une copie de la texture, réduite, éventuellement multipliée par l'ombre de contact. */
function redraw(t, max, shade) {
  const { width: w, height: h } = t.image, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(t.image, 0, 0, c.width, c.height);
  if (shade) { x.globalCompositeOperation = 'multiply'; x.drawImage(shade.image, 0, 0, c.width, c.height); }
  const o = new THREE.CanvasTexture(c); o.flipY = t.flipY; o.wrapS = t.wrapS; o.wrapT = t.wrapT; o.colorSpace = t.colorSpace; o.channel = t.channel; o.repeat.copy(t.repeat); o.offset.copy(t.offset); return o;
}
export function freeze({ colour = 2048, data = 1024, topping = 1024 } = {}) {
  const { actor } = window.__stage.core, root = new THREE.Group(), byMaterial = new Map(), inv = new THREE.Matrix4(), m = new THREE.Matrix4();
  actor.spin.updateMatrixWorld(true); inv.copy(actor.spin.matrixWorld).invert();
  actor.spin.traverse((o) => {
    if (!o.isMesh || !o.visible) return; if (!byMaterial.has(o.material)) byMaterial.set(o.material, { geometries: [], main: o === actor.base || actor.parts.includes(o) }); const list = byMaterial.get(o.material).geometries, g = plain(o.geometry);
    if (!o.isInstancedMesh) { g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); list.push(g); return; }
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); if (Math.abs(m.determinant()) < 1e-9) continue; m.premultiply(o.matrixWorld).premultiply(inv); list.push(g.clone().applyMatrix4(m)); }
  });
  let triangles = 0;
  for (const [src, { geometries, main }] of byMaterial) {
    if (!geometries.length) continue; const g = mergeGeometries(geometries); g.scale(METRE, METRE, METRE); triangles += g.index.count / 3;
    const mat = new THREE.MeshStandardMaterial({ color: src.color, roughness: src.roughness, metalness: 0, transparent: src.transparent, opacity: src.opacity, side: src.side, alphaTest: src.alphaTest });
    if (src.map) { mat.map = redraw(src.map, main ? colour : topping, src === actor.base.material ? actor.bundle.contact : null); if (!src.transparent && !src.alphaTest) mat.map.userData.mimeType = 'image/jpeg'; }
    for (const k of ['normalMap', 'roughnessMap']) if (src[k]) { mat[k] = redraw(src[k], main ? data : topping / 2); mat[k].userData.mimeType = 'image/jpeg'; }
    if (src.normalMap) mat.normalScale.copy(src.normalScale); const mesh = new THREE.Mesh(g, mat); mesh.name = src.name || 'piece'; root.add(mesh);
  }
  return { root, triangles };
}
const base64 = (buf) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(new Blob([buf])); });
export async function exportAR(options) {
  const { root, triangles } = freeze(options), toBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (cb, type, q) { return toBlob.call(this, cb, type, q ?? 0.84); }; // l'exporteur ne laisse pas choisir la qualité
  const usdz = await new USDZExporter().parseAsync(root, { quickLookCompatible: true, maxTextureSize: 4096 });
  const glb = await new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: 4096 });
  HTMLCanvasElement.prototype.toBlob = toBlob; return { usdz: await base64(usdz), glb: await base64(glb), triangles };
}
