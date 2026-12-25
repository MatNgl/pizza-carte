// Une pizza garnie : la pâte, ses ingrédients en instances, l'ombre de contact, et l'inertie des herbes.
import * as THREE from 'three';

const HERBES = { basil: 1, arugula: 0.8 };
// Lumière qui diffuse dans la matière : force, teinte prise dans l'ombre.
const CHAIR = {
  pate: [0.3, '#ffdcb4'], mozzarella: [0.35, '#fff0dc'], gorgonzola: [0.3, '#fff0dc'], goat_cheese: [0.35, '#fff3e0'], parmesan: [0.4, '#ffdf9f'],
  basil: [0.4, '#c4e46a'], arugula: [0.45, '#c4e46a'], cherry_tomato: [0.35, '#ff6b40'], ham: [0.4, '#ffb8a4'], prosciutto: [0.4, '#ff9c86'],
  mushroom: [0.35, '#ffe4c0'], chili: [0.3, '#ff6a48'], salami: [0.25, '#ff8460'], olive: [0.08, '#c9a08c'],
  tuna: [0.35, '#ffd2b8'], red_onion: [0.45, '#f29cc0'], caper: [0.2, '#c8d08a'], zucchini: [0.4, '#dbe68a'], eggplant: [0.35, '#f0d8a8'], pepper: [0.45, '#ff8a4a'], truffle: [0.12, '#d8b48c'],
};

const ENTETE = 'uniform float uChair; uniform vec3 uTeinte;\n';
const DIFFUSION = /* glsl */`#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
{ // la lumière déborde un peu dans l'ombre propre, teintée par la matière
  float nl = dot( geometryNormal, directionalLights[ 0 ].direction );
  float enroule = max( 0., ( nl + uChair ) / ( 1. + uChair ) ) - max( 0., nl );
  reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * uTeinte * enroule * .3;
}
#endif`;

export function matiere(source, nom, contact, jour) {
  const m = source.clone();
  const [chair, teinte] = CHAIR[nom] ?? [0.2, '#ffe0c0'];
  m.onBeforeCompile = (s) => {
    s.uniforms.uChair = { value: chair }; s.uniforms.uTeinte = { value: new THREE.Color(teinte) };
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${ENTETE}void main() {`).replace('#include <lights_fragment_begin>', DIFFUSION);
    s.uniforms.uJour = jour;
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uJour;\nvoid main() {').replace('#include <opaque_fragment>', 'outgoingLight *= uJour;\n#include <opaque_fragment>');
    if (!contact) return;
    // fromage fondu : clair et peu coloré, donc plus lisse et plus brillant que la pâte
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ float h = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ); float b = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );
  roughnessFactor *= 1. - .38 * smoothstep( .50, .72, h ) * smoothstep( .42, .60, b / h ); }`);
    s.uniforms.uContact = contact;
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D uContact;\nvoid main() {')
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
{ // jamais de noir pur : la carte s'arrête à 0,30 et l'ombre garde la chaleur de la pâte
  float c = texture2D( uContact, vMapUv ).r;
  vec3 k = pow( vec3( c ), vec3( .8, 1.05, 1.15 ) );
  reflectedLight.indirectDiffuse *= k; reflectedLight.directDiffuse *= mix( vec3( 1. ), k, .45 );
  reflectedLight.indirectSpecular *= c; reflectedLight.directSpecular *= c;
}`);
  };
  m.customProgramCacheKey = () => (contact ? 'pate' : 'garniture');
  return m;
}

const _m = new THREE.Matrix4(); const _p = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _s = new THREE.Vector3(); const _r = new THREE.Quaternion();
const _axe = new THREE.Vector3(), _v = new THREE.Vector3();

/** recette.version : la disposition tirée pour cette visite ; à défaut, la référence. preparer(objet) : envoie ses textures et le compile avant qu'on le voie. */
export async function creerPizza(modeles, recette, preparer) {
  const version = recette.version ?? recette.pose;
  const [pate, pose, contact, ...garnitures] = await Promise.all([
    modeles.modele('base', recette.pate), modeles.disposition(version), modeles.contact(version),
    ...recette.garnitures.map((n) => modeles.modele('toppings', n)),
  ]);
  const groupe = new THREE.Group(); const jour = { value: 1 }, ombre = { value: contact };
  const [croute] = pate.values();
  const base = new THREE.Mesh(croute.geometry, matiere(croute.material, 'pate', ombre, jour));
  base.matrixAutoUpdate = false; base.matrix.copy(croute.matrix);
  groupe.add(base);

  const pieces = [], matieres = new Map(); // une pièce : sa forme, sa place, sa présence (0 absente, 1 posée)
  /** Pose des éléments, un lot par forme. num : leur numéro, celui de la pose puis des suppléments. */
  const garnir = (elements, num, modele, la) => {
    const variantes = new Map(), lots = new Map(), neufs = [];
    for (const [nom, formes] of modele) for (const [v, piece] of formes) variantes.set(v, { ...piece, nom });
    elements.forEach((it, i) => { if (!lots.has(it.n)) lots.set(it.n, []); lots.get(it.n).push([it, num + i]); });
    for (const [n, liste] of lots) {
      const v = variantes.get(n);
      if (!v) throw new Error(`variante inconnue : ${n}`);
      if (!matieres.has(v.material)) matieres.set(v.material, matiere(v.material, v.nom, null, jour));
      const mesh = new THREE.InstancedMesh(v.geometry, matieres.get(v.material), liste.length); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      liste.forEach(([it, numero], i) => {
        const p = new THREE.Vector3(...it.p), q = new THREE.Quaternion(...it.q).normalize(), herbe = HERBES[v.nom] ?? 0, h = pieces.filter((x) => x.herbe).length;
        const x = { mesh, i, numero, ing: it.ing, p, q, s: it.s, matrice: v.matrix, repos: [p.clone(), q.clone()], vers: [p.clone(), q.clone()], la: la ? 1 : 0, but: la ? 1 : 0, delai: 0,
          herbe: herbe && herbe * (0.7 + 0.6 * ((i * 0.618 + it.s) % 1)), voix: (i + h) % 3 };
        pieces.push(x); ecrire(x);
      });
      groupe.add(mesh); neufs.push(mesh);
    }
    return neufs;
  };
  /** Une pièce qui arrive tombe de haut ; une pièce qui part refait le chemin à l'envers. */
  const ecrire = (x, p = x.p, q = x.q) => {
    if (x.la <= 0) _m.makeScale(0, 0, 0); else { _p.copy(p); _p.y += 0.7 * (1 - x.la * x.la); _m.compose(_p, q, _s.setScalar(x.s * Math.min(1, x.la * 4))).multiply(x.matrice); }
    x.mesh.setMatrixAt(x.i, _m); x.mesh.instanceMatrix.needsUpdate = true;
  };
  garnir(pose.items, 0, recette.garnitures.map((nom, i) => [nom, garnitures[i]]), true);
  base.castShadow = base.receiveShadow = true; base.frustumCulled = false;

  /* ---------- à la carte ---------- */
  let donnees = null, choix = { sans: new Set(), plus: new Set() }, vivantes = false, toile = null, ombreDans = null; const servis = new Map(); // supplément -> ses lots
  const ombrer = () => { // l'ombre complète tant que rien ne manque ; sinon celles de chaque ingrédient présent, multipliées
    if (!choix.sans.size && !choix.plus.size) { ombre.value = contact; return; }
    if (!toile) { const c = document.createElement('canvas'); c.width = c.height = 512; toile = new THREE.CanvasTexture(c); toile.flipY = false; toile.anisotropy = 4; }
    const c = toile.image.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 512); c.globalCompositeOperation = 'multiply';
    if (!choix.sans.size) c.drawImage(contact.image, 0, 0, 512, 512);
    donnees.ombres.forEach((ing, i) => { if (choix.plus.has(ing) || (choix.sans.size && recette.retirables.some((x) => x.id === ing) && !choix.sans.has(ing))) c.drawImage(donnees.im, 512 * i, 0, 512, 512, 0, 0, 512, 512); });
    c.globalCompositeOperation = 'lighten'; c.fillStyle = 'rgb(77 77 77)'; c.fillRect(0, 0, 512, 512); toile.needsUpdate = true; ombre.value = toile; // jamais plus noir que 0,30
  };
  const viser = () => {
    let rang = 0;
    for (const x of pieces) {
      const but = choix.sans.has(x.ing) || (x.numero >= pose.items.length && !choix.plus.has(x.ing)) ? 0 : 1; if (but !== x.but) { x.but = but; x.delai = Math.min(0.4, rang++ * 0.028); }
      let [p, q] = x.repos; for (const ing of choix.sans) { const v = donnees?.sans[ing]?.[x.numero]; if (v && v[1] < p.y) { p = new THREE.Vector3(v[0], v[1], v[2]); q = new THREE.Quaternion(v[3], v[4], v[5], v[6]).normalize(); } }
      if (x.la <= 0) { x.p.copy(p); x.q.copy(q); } else if (x.vers[0] !== p && x.but === x.la) x.delai = 0.1; x.vers = [p, q]; // elle attend un instant que ce qui la portait s'en aille
    }
    ombreDans = 0.12; vivantes = true;
  };

  // Trois ressorts de souplesses différentes, entraînés par l'accélération de la roue.
  const voix = [[15, 7], [19, 8], [24, 9.5]].map(([w, c]) => ({ w, c, x: 0, v: 0 }));
  let pliee = false;
  return {
    id: recette.id, groupe, matieres, jour, pieces,
    /** Les fichiers dont elle a besoin, au nom que leur donne modeles.js. */
    get cles() { return [`base/${recette.pate}`, `contact/${version}`, ...recette.garnitures.map((n) => `toppings/${n}`), ...[...servis.keys()].map((i) => `toppings/${recette.supplements.find((x) => x.id === i).model}`), ...(donnees ? [`perso/${version}`] : [])]; },
    jeter() { groupe.removeFromParent(); groupe.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.isMesh) o.material.dispose(); }); toile?.dispose(); },
    /** Recompose la pizza : { sans, plus }, des ensembles d'ingrédients. Un supplément n'est chargé que si on le demande. */
    async composer(voulu) {
      choix = { sans: new Set(voulu.sans), plus: new Set(voulu.plus) }; if (!donnees && !choix.sans.size && !choix.plus.size) return; donnees ??= await modeles.perso(version);
      for (const ing of choix.plus) {
        if (servis.has(ing)) continue; const { model } = recette.supplements.find((x) => x.id === ing), formes = await modeles.modele('toppings', model); if (servis.has(ing)) continue;
        const debut = donnees.plus.findIndex((x) => x.ing === ing), lots = garnir(donnees.plus.filter((x) => x.ing === ing), pose.items.length + debut, [[model, formes]], false); servis.set(ing, lots);
        for (const l of lots) await preparer?.(l);
      }
      viser(); // le dernier choix demandé, même s'il a changé pendant un chargement
    },
    /** Tout de suite dans son état final : pour la photo, ou sans animation. */
    finir() { for (const x of pieces) { x.la = x.but; x.p.copy(x.vers[0]); x.q.copy(x.vers[1]); ecrire(x); } if (ombreDans !== null) { ombreDans = null; ombrer(); } vivantes = false; },
    /** Rend vrai tant que des pièces tombent, partent ou redescendent. */
    bouger(dt) {
      if (!vivantes) return false; let encore = false;
      if (ombreDans !== null && (ombreDans -= dt) <= 0) { ombreDans = null; ombrer(); } if (ombreDans !== null) encore = true;
      for (const x of pieces) {
        const loin = x.p.distanceToSquared(x.vers[0]) > 1e-8; if (x.la === x.but && !loin) continue; encore = true;
        if ((x.delai -= dt) > 0) continue; x.la = x.but ? Math.min(1, x.la + dt / 0.34) : Math.max(0, x.la - dt / 0.3);
        if (loin) { const k = 1 - Math.exp(-11 * dt); x.p.lerp(x.vers[0], k); x.q.slerp(x.vers[1], k); if (x.p.distanceToSquared(x.vers[0]) < 1e-7) { x.p.copy(x.vers[0]); x.q.copy(x.vers[1]); } }
        ecrire(x);
      }
      vivantes = encore; return encore;
    },
    /** acc : accélération angulaire (rad/s²). Rend vrai tant que les herbes bougent. */
    herbes(acc, dt) {
      let vif = 0;
      for (const o of voix) {
        const n = Math.max(1, Math.ceil(dt / 0.008)); const h = dt / n;
        for (let k = 0; k < n; k++) { o.v += (-o.w * o.w * o.x - o.c * o.v - acc) * h; o.x += o.v * h; }
        o.x = Math.max(-0.5, Math.min(0.5, o.x));
        vif = Math.max(vif, Math.abs(o.x) + Math.abs(o.v) / o.w);
      }
      const bouge = vif > 0.004;
      if (!bouge && !pliee) return false;
      if (!bouge) voix.forEach((o) => { o.x = o.v = 0; });
      pliee = bouge;
      for (const f of pieces) {
        if (!f.herbe || f.la < 1) continue; const x = voix[f.voix].x * f.herbe;
        _q.copy(f.q).multiply(_r.setFromAxisAngle(_axe.set(0, 1, 0), x * 0.5)).multiply(_r.setFromAxisAngle(_axe.set(0, 0, 1), x * 0.22));
        _v.copy(f.p); _v.y += Math.abs(x) * 0.035; ecrire(f, _v, _q);
      }
      return bouge;
    },
  };
}
