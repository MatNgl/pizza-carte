// Un plat, un dessert ou une boisson : un seul modèle, déjà dressé. Il répond aux mêmes demandes qu'une pizza (pizza.js), sans rien à composer.
// Une assiette ou une planche remplit le cercle. Un verre, non : un rond de la couleur du style se glisse dessous.
// Il est montré de face : vu de haut, on ne le reconnaît pas. Il tourne alors sur lui-même au lieu de rouler.
import * as THREE from 'three';
import { matiere } from './pizza.js';

const FACE = 0.2; // on regarde un verre de face, d'un rien plus haut (radians)
const rond = new THREE.CircleGeometry(1.02, 96);

export async function creerPlat(modeles, recette) {
  const pieces = await modeles.modele('plats', recette.plat); const verre = recette.forme === 'verre';
  const groupe = new THREE.Group(), corps = new THREE.Group(), jour = { value: 1 }, matieres = new Map(); groupe.add(corps);
  const boite = new THREE.Box3(), v = new THREE.Vector3(); let portee = 0;
  for (const { geometry, matrix } of pieces.values()) { const p = geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(matrix); boite.expandByPoint(v); portee = Math.max(portee, Math.hypot(v.x, v.z)); } }
  const haut = boite.max.y, k = verre ? 1.74 / haut : 1 / portee; corps.scale.setScalar(k);
  for (const [nom, { geometry, material, matrix }] of pieces) {
    if (!matieres.has(material)) { const m = matiere(material, `plat_${nom}`, null, jour); if (m.transparent) m.depthWrite = false; matieres.set(material, m); }
    const m = new THREE.Mesh(geometry, matieres.get(material)); m.matrixAutoUpdate = false; m.matrix.copy(matrix); if (verre) m.matrix.premultiply(new THREE.Matrix4().makeTranslation(0, -haut / 2, 0));
    m.castShadow = true; m.receiveShadow = !verre; /* sinon le verre assombrit sa propre boisson */ m.frustumCulled = false; if (material.transparent) m.renderOrder = 1; corps.add(m);
  }
  let fond = null, ombre = null;
  if (verre) { // le rond est dessiné avant tout le reste ; l'ombre, elle, passe derrière le verre
    fond = new THREE.Mesh(rond, new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, depthWrite: false })); fond.renderOrder = -50;
    ombre = new THREE.Mesh(rond, new THREE.ShadowMaterial({ opacity: 0.3, transparent: true, depthWrite: false })); ombre.renderOrder = -49; ombre.receiveShadow = true; ombre.position.y = -0.3;
    for (const m of [fond, ombre]) { m.rotation.x = -Math.PI / 2; m.visible = false; groupe.add(m); }
  }
  const teinte = new THREE.Color();
  return {
    id: recette.id, groupe, matieres, jour, pieces: [], cles: [`plats/${recette.plat}`],
    /** couleur : celle du rond ; sans couleur, pas de rond. pente : l'inclinaison de la caméra. */
    placer({ x, angle, jour: j = 1, couleur }, pente) {
      groupe.position.set(x, 0, 0); jour.value = j;
      if (verre) { const vue = Math.min(0.75, FACE + Math.max(0, pente - 0.66) * 0.9); corps.rotation.set(pente + vue - Math.PI / 2, 0, 0); corps.rotateY(angle); } else corps.rotation.y = angle;
      if (fond) { fond.visible = ombre.visible = !!couleur; if (couleur) fond.material.color.copy(teinte.set(couleur)).multiplyScalar(j); }
    },
    jeter() { groupe.removeFromParent(); for (const m of matieres.values()) m.dispose(); fond?.material.dispose(); ombre?.material.dispose(); },
    async composer() {}, finir() {}, bouger: () => false, herbes: () => false,
  };
}
