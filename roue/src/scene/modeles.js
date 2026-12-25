// Chargement des pâtes et des ingrédients. Chaque fichier n'est demandé qu'une fois et reste en mémoire :
// les textures compressées (KTX2) le restent sur la carte graphique, et leur copie est rendue au téléphone dès l'envoi. Après une panne graphique,
// tout est donc relu depuis les fichiers : iOS vide ce qui était décodé, et une texture renvoyée depuis la mémoire serait noire.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { sorties } from '../../aliments.json'; // l'empreinte de chaque fichier pris dans la banque

const RACINE = new URL(import.meta.env.BASE_URL, location.href).href;
/** L'adresse change quand le fichier change : un navigateur ne peut pas garder l'ancien modèle avec la nouvelle pose. */
export const adresse = (f) => RACINE + f + (sorties[f] ? `?v=${sorties[f]}` : '');

/** plafond : côté maximal des textures, en px. */
export function creerModeles(renderer, { plafond = 4096 } = {}) {
  const ktx = new KTX2Loader().setTranscoderPath(adresse('basis/')).setWorkerLimit(3).detectSupport(renderer);
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
  const cache = new Map();
  const finesse = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // Le réseau d'un téléphone hoquette : deux nouveaux essais avant d'abandonner.
  const tenter = async (faire, essais = 3) => {
    for (let i = 1; ; i++) {
      try { return await faire(); } catch (e) { if (i >= essais) throw e; await new Promise((r) => setTimeout(r, 500 * i)); }
    }
  };
  const garder = (cle, faire) => {
    if (!cache.has(cle)) cache.set(cle, tenter(faire).catch((e) => { cache.delete(cle); throw e; }));
    return cache.get(cle);
  };

  /** Un fichier KTX2 contient déjà ses versions réduites : pour une texture plus petite, on n'envoie pas les plus grandes. */
  const alleger = (t, max) => {
    if (!t.isCompressedTexture || t.userData.poids) return;
    while (t.mipmaps.length > 1 && t.mipmaps[0].width > max) t.mipmaps.shift();
    const [{ width, height }] = t.mipmaps; t.image.width = width; t.image.height = height;
    t.userData.poids = t.mipmaps.reduce((a, m) => a + m.data.byteLength, 0);
    t.onUpdate = () => { for (const m of t.mipmaps) m.data = null; t.onUpdate = null; };
  };
  const cartes = (m) => [m.map, m.normalMap, m.roughnessMap, m.aoMap].filter(Boolean);

  const modele = (dossier, nom) => garder(`${dossier}/${nom}`, async () => {
    const { scene } = await gltf.loadAsync(adresse(`models/${dossier}/${nom}.glb`));
    scene.updateMatrixWorld(true);
    const pieces = new Map(); // variante -> { geometry, material, matrix }
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const cle = o.name || o.parent.name;
      pieces.set(cle, { geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() });
      for (const t of cartes(o.material)) { t.anisotropy = finesse; alleger(t, dossier === 'plats' && t === o.material.map ? plafond * 1.5 : plafond); } // un plat tient dans une seule image : on la garde plus fine
    });
    return pieces;
  });
  const disposition = (id) => garder(`pose/${id}`, async () => {
    const r = await fetch(adresse(`models/layouts/${id}.json`));
    if (!r.ok) throw new Error(`disposition ${id} : ${r.status}`);
    return r.json();
  });
  const contact = (id) => garder(`contact/${id}`, async () => {
    const t = await new THREE.TextureLoader().loadAsync(adresse(`contact/${id}.webp`));
    t.flipY = false; t.anisotropy = 4;
    return t;
  });

  /** Pizza à la carte : la place des suppléments, l'assise des pièces quand un ingrédient manque, et l'ombre de chacun. */
  const perso = (id) => garder(`perso/${id}`, async () => {
    const im = new Image(); im.src = adresse(`contact/perso/${id}.webp`);
    const [r] = await Promise.all([fetch(adresse(`models/perso/${id}.json`)), im.decode()]); if (!r.ok) throw new Error(`à la carte ${id} : ${r.status}`);
    return { ...await r.json(), im };
  });

  /** Mémoire graphique occupée par les textures et la géométrie, en Mo. */
  const poids = async () => {
    let n = 0; const vus = new Set();
    for (const p of cache.values()) {
      const v = await p.catch(() => null);
      const textures = v?.isTexture ? [v] : v instanceof Map ? [...v.values()].flatMap((x) => cartes(x.material)) : [];
      for (const t of textures) {
        if (!t || vus.has(t.source)) continue; vus.add(t.source);
        n += t.isCompressedTexture ? t.userData.poids : t.image.width * t.image.height * 5.33;
      }
      if (v instanceof Map) for (const x of v.values()) for (const a of [...Object.values(x.geometry.attributes), x.geometry.index]) {
        const b = a?.data?.array ?? a?.array; if (b && !vus.has(b)) { vus.add(b); n += b.byteLength; }
      }
    }
    return n / 1048576;
  };
  /** Rend la mémoire de tout ce qu'aucune des clés gardées ne demande. */
  const trier = (utiles) => {
    for (const [cle, p] of cache) {
      if (utiles.has(cle) || cle.startsWith('pose/')) continue; cache.delete(cle); if (cle.startsWith('perso/')) continue;
      p.then((v) => { if (v.isTexture) v.dispose(); else for (const x of v.values()) { x.geometry.dispose(); cartes(x.material).forEach((t) => t.dispose()); x.material.dispose(); } }, () => {});
    }
  };
  /** Panne graphique : rien de ce qui est en mémoire ne doit resservir. On relira les fichiers, en plus petit. */
  const oublier = () => { cache.clear(); plafond = Math.min(plafond, 1024); };
  return { modele, disposition, contact, perso, poids, trier, oublier };
}
